//! Bounded stdio for child processes. Raw messages and stderr stay private.
use crate::Result;
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Read, Write},
    os::unix::process::CommandExt,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, RecvTimeoutError},
    },
    thread,
    time::{Duration, Instant},
};

static CANCELLED: AtomicBool = AtomicBool::new(false);
pub const CANCEL: &str = "Cancelled";
pub const TIMEOUT: &str = "Claude Code timed out";
const LINE_BYTES: u64 = 3 * 1024 * 1024;

extern "C" fn cancel(_: libc::c_int) {
    CANCELLED.store(true, Ordering::Relaxed);
}

pub fn interrupts() {
    for signal in [libc::SIGINT, libc::SIGTERM, libc::SIGHUP] {
        // SAFETY: the handler only sets a lock-free flag and has static lifetime.
        unsafe {
            libc::signal(signal, cancel as *const () as libc::sighandler_t);
        }
    }
}

pub fn check(end: impl Into<Option<Instant>>) -> Result<()> {
    if CANCELLED.load(Ordering::Relaxed) {
        Err(CANCEL)
    } else if end
        .into()
        .is_some_and(|deadline| Instant::now() >= deadline)
    {
        Err(TIMEOUT)
    } else {
        Ok(())
    }
}

pub fn failure(reason: &'static str, fallback: &'static str) -> &'static str {
    match reason {
        CANCEL | TIMEOUT => reason,
        _ => fallback,
    }
}

pub struct Process {
    child: Child,
    lines: Receiver<Result<Vec<u8>>>,
    remaining: usize,
}

impl Process {
    pub fn spawn(cmd: &mut Command) -> Result<Self> {
        Self::spawn_bounded(cmd, LINE_BYTES, 12 * 1024 * 1024)
    }

    fn spawn_bounded(cmd: &mut Command, line_bytes: u64, limit: usize) -> Result<Self> {
        let mut child = cmd
            .process_group(0)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| "Cannot start the sandboxed process")?;
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        let (tx, lines) = mpsc::sync_channel(8);
        thread::spawn(move || {
            loop {
                let mut buf = vec![];
                match stdout
                    .by_ref()
                    .take(line_bytes + 1)
                    .read_until(b'\n', &mut buf)
                {
                    Ok(0) => break,
                    Ok(n) if n as u64 <= line_bytes => {
                        if tx.send(Ok(buf)).is_err() {
                            break;
                        }
                    }
                    _ => {
                        let _ = tx.send(Err("Invalid or oversized Claude Code output"));
                        break;
                    }
                }
            }
        });
        Ok(Self {
            child,
            lines,
            remaining: limit,
        })
    }

    pub fn send(&mut self, msg: Value) -> Result<()> {
        let input = self
            .child
            .stdin
            .as_mut()
            .ok_or("Claude Code input closed")?;
        writeln!(input, "{msg}").map_err(|_| "Could not send a message to Claude Code")
    }

    pub fn close(&mut self) {
        self.child.stdin.take();
    }

    pub fn line(&mut self, end: Instant) -> Result<Option<Vec<u8>>> {
        self.line_until(end, &CANCELLED)
    }

    fn line_until(&mut self, end: Instant, stop: &AtomicBool) -> Result<Option<Vec<u8>>> {
        loop {
            if stop.load(Ordering::Relaxed) {
                return Err(CANCEL);
            }
            check(end)?;
            match self.lines.recv_timeout(Duration::from_millis(80)) {
                Ok(line) => {
                    let bytes = line?;
                    self.remaining = self
                        .remaining
                        .checked_sub(bytes.len())
                        .ok_or("Claude Code transcript exceeded the size limit")?;
                    return Ok(Some(bytes));
                }
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => return Ok(None),
            }
        }
    }

    pub fn next(&mut self, end: Instant) -> Result<Option<Value>> {
        self.line(end)?
            .map(|b| serde_json::from_slice(&b).map_err(|_| "Invalid stream JSON from Claude Code"))
            .transpose()
    }

    pub fn wait(&mut self, end: Option<Instant>) -> Result<()> {
        self.wait_until(end, &CANCELLED)
    }

    fn wait_until(&mut self, end: Option<Instant>, stop: &AtomicBool) -> Result<()> {
        self.close();
        // A verifier often closes stdout just before exiting. Reap it promptly
        // without spinning or blocking cancellation on a stalled child.
        let mut interval = Duration::from_millis(1);
        loop {
            if stop.load(Ordering::Relaxed) {
                return Err(CANCEL);
            }
            check(end)?;
            if let Some(status) = self
                .child
                .try_wait()
                .map_err(|_| "Cannot wait for Claude Code")?
            {
                return if status.success() {
                    Ok(())
                } else {
                    Err("Sandboxed process exited unsuccessfully")
                };
            }
            thread::sleep(interval);
            interval = (interval * 2).min(Duration::from_millis(20));
        }
    }

    pub fn output(cmd: &mut Command) -> Result<Vec<u8>> {
        Self::output_until(cmd, &CANCELLED)
    }

    pub fn output_until(cmd: &mut Command, stop: &AtomicBool) -> Result<Vec<u8>> {
        if stop.load(Ordering::Relaxed) {
            return Err(CANCEL);
        }
        let end = Instant::now() + Duration::from_secs(12);
        Self::spawn(cmd)?.collect_until(end, stop)
    }

    // A GitHub tree can be one long JSON line. Keep the separate, smaller
    // Claude protocol line limit and enforce each download's total byte cap.
    pub fn download(cmd: &mut Command, limit: usize) -> Result<Vec<u8>> {
        check(None)?;
        let end = Instant::now() + Duration::from_secs(15);
        Self::spawn_bounded(cmd, limit as u64, limit)?.collect_until(end, &CANCELLED)
    }

    fn collect_until(mut self, end: Instant, stop: &AtomicBool) -> Result<Vec<u8>> {
        self.close();
        let mut data = vec![];
        while let Some(line) = self.line_until(end, stop)? {
            data.extend(line);
        }
        self.wait_until(Some(end), stop)?;
        Ok(data)
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        // This child leads its own process group. Never target a PID from a saved file.
        if matches!(self.child.try_wait(), Ok(None)) {
            let group = self.child.id() as libc::pid_t;
            // SAFETY: the group leader is our unreaped child.
            unsafe {
                libc::kill(-group, libc::SIGKILL);
            }
            let _ = self.child.wait();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn denial_reaps_a_verifier_even_after_it_closes_stdout() {
        let mut child =
            Process::spawn(Command::new("/bin/sh").args(["-c", "exec 1>&-; exec /bin/sleep 5"]))
                .unwrap();
        let pid = child.child.id();
        let deadline = Instant::now() + Duration::from_secs(2);
        assert!(child.line(deadline).unwrap().is_none());
        let stop = AtomicBool::new(true);
        assert_eq!(child.wait_until(Some(deadline), &stop), Err(CANCEL));
        drop(child);
        // SAFETY: signal zero only tests whether the PID exists.
        assert_eq!(unsafe { libc::kill(pid as i32, 0) }, -1);
    }

    #[test]
    fn download_preserves_bytes_and_bounds_total_and_single_line_sizes() {
        let read = |s: &str| Process::download(Command::new("/bin/echo").args(["-n", s]), 6);
        assert_eq!(read("ab\ncde").unwrap(), b"ab\ncde");
        assert!(read("abc\ndef").is_err());
        assert!(read("abcdefg").is_err());
        // A valid recursive tree may exceed the Claude per-line limit.
        let mut large = Command::new("/bin/dd");
        large.args(["if=/dev/zero", "bs=1000000", "count=4"]);
        assert_eq!(
            Process::download(&mut large, 4_000_000).unwrap().len(),
            4_000_000
        );
    }

    #[test]
    fn interrupted_download_reaps_the_child_while_waiting_for_bytes() {
        let child = Process::spawn_bounded(Command::new("/bin/sleep").arg("5"), 128, 128).unwrap();
        let pid = child.child.id();
        let stop = AtomicBool::new(false);
        let result = thread::scope(|scope| {
            scope.spawn(|| {
                thread::sleep(Duration::from_millis(10));
                stop.store(true, Ordering::Relaxed);
            });
            child.collect_until(Instant::now() + Duration::from_secs(2), &stop)
        });
        assert_eq!(result, Err(CANCEL));
        // SAFETY: signal zero only tests whether the PID exists.
        assert_eq!(unsafe { libc::kill(pid as i32, 0) }, -1);
    }

    #[test]
    fn unresponsive_child_is_reaped() {
        let mut p = Process::spawn(Command::new("/bin/sleep").arg("3")).unwrap();
        assert_eq!(
            p.line(Instant::now() + Duration::from_millis(20)),
            Err(TIMEOUT)
        );
        let pid = p.child.id();
        drop(p);
        // SAFETY: signal zero only tests whether the PID exists.
        assert_eq!(unsafe { libc::kill(pid as i32, 0) }, -1);
    }
}

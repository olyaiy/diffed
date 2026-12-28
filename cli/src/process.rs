//! Bounded stdio for Claude Code. Raw messages and stderr never go to the terminal or disk.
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
const LINE_BYTES: u64 = 512 * 1024;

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

pub fn check(end: Instant) -> Result<()> {
    if CANCELLED.load(Ordering::Relaxed) {
        Err(CANCEL)
    } else if Instant::now() >= end {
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
    bytes: usize,
}

impl Process {
    pub fn spawn(cmd: &mut Command) -> Result<Self> {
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
                    .take(LINE_BYTES + 1)
                    .read_until(b'\n', &mut buf)
                {
                    Ok(0) => break,
                    Ok(n) if n as u64 <= LINE_BYTES => {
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
            bytes: 0,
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
        loop {
            check(end)?;
            match self.lines.recv_timeout(Duration::from_millis(80)) {
                Ok(line) => {
                    let bytes = line?;
                    self.bytes += bytes.len();
                    if self.bytes > 4 * 1024 * 1024 {
                        return Err("Claude Code transcript exceeded the size limit");
                    }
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

    pub fn wait(&mut self, end: Instant) -> Result<()> {
        self.close();
        loop {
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
            thread::sleep(Duration::from_millis(20));
        }
    }

    pub fn output(cmd: &mut Command) -> Result<Vec<u8>> {
        let end = Instant::now() + Duration::from_secs(12);
        let mut process = Self::spawn(cmd)?;
        process.close();
        let mut data = vec![];
        while let Some(line) = process.line(end)? {
            data.extend(line);
        }
        process.wait(end)?;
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

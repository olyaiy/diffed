//! A detached, per-run loopback viewer. Only preassembled, verified pages can be served.
//! No file paths in HTTP requests, no raw HTML routes and no PID-based shutdown.
use crate::{Result, cli::Reporter, files, process, record::Content, run::Pair, transport};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Write},
    net::{TcpListener, TcpStream},
    os::unix::{fs::OpenOptionsExt, process::CommandExt},
    path::Path,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const STOPPED: &str = "This viewer is already stopped";
const START: &str = "Could not start the local viewer";
const IDLE: Duration = Duration::from_secs(60 * 60);
const CSP: &str = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; connect-src 'none'";

impl Content {
    fn policy(&self) -> String {
        if self.generation.javascript {
            CSP.replace(
                "script-src 'none'",
                "script-src 'unsafe-inline'; worker-src 'none'",
            )
        } else {
            CSP.to_owned()
        }
    }
    fn available(&self, which: usize) -> bool {
        if which == 0 {
            self.pages.iter().all(|s| !s.is_empty())
        } else {
            !self.pages[which - 1].is_empty()
        }
    }

    fn render(&self, base: &str, which: usize) -> String {
        if !self.available(which) {
            return String::new();
        }
        const NAV: [(&str, &str); 3] = [
            ("", "Side by side"),
            ("control", "Without Skill"),
            ("treatment", "With Skill"),
        ];
        let mut navigation = String::new();
        let mut panes = String::new();
        for (i, (path, label)) in NAV.iter().enumerate() {
            if !self.available(i) {
                continue;
            }
            let current = if which == i {
                r#" aria-current="page""#
            } else {
                ""
            };
            navigation.push_str(&format!(r#"<a href="{base}/{path}"{current}>{label}</a>"#));
            if i == 0 || (which != 0 && i != which) {
                continue;
            }
            let page = escape(&self.pages[i - 1]);
            let with_skill = format!("With {}", self.snapshot.name);
            let title = if i == 1 { "Without Skill" } else { &with_skill };
            let link = if which == 0 {
                format!(
                    r#"<a href="{base}/{path}" target="_blank" rel="noopener noreferrer">Open page ↗</a>"#
                )
            } else {
                String::new()
            };
            let sandbox = if self.generation.javascript {
                "allow-scripts"
            } else {
                ""
            };
            panes.push_str(&format!(r#"<section><h2>{title}{link}</h2><iframe title="{title}" sandbox="{sandbox}" credentialless referrerpolicy="no-referrer" srcdoc="{page}"></iframe></section>"#));
        }
        if !self.available(0) {
            navigation = "Incomplete pair · One verified page".into();
        }
        // Substitute untrusted text last, and only inside an escaped srcdoc attribute.
        include_str!("viewer.html")
            .replace(
                "{{home}}",
                &format!(
                    "{base}/{}",
                    if self.available(0) { "" } else { NAV[which].0 }
                ),
            )
            .replace("{{title}}", NAV[which].1)
            .replace("{{navigation}}", &navigation)
            .replace(
                "{{mode}}",
                if self.offline {
                    "Offline fixture · Simulated replies"
                } else {
                    self.generation.model
                },
            )
            .replace(
                "{{policy}}",
                if self.generation.javascript {
                    "Sandboxed · Inline JS on · Forms and external assets blocked"
                } else {
                    "Static · Scripts and form submissions blocked"
                },
            )
            .replace("{{scan}}", &self.scans.describe())
            .replace("{{panes}}", &panes)
    }
}

fn escape(html: &str) -> String {
    html.replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[derive(Deserialize)]
struct State {
    port: u16,
    token: String,
}

impl State {
    fn read(root: &Path) -> Result<Self> {
        let data = files::read(&root.join("viewer.json"), 512).map_err(|_| STOPPED)?;
        let state: Self = serde_json::from_slice(&data).map_err(|_| STOPPED)?;
        if !files::is_id(&state.token) || state.port == 0 {
            return Err(STOPPED);
        }
        Ok(state)
    }

    fn urls(&self) -> Value {
        let base = format!("http://127.0.0.1:{}/{}/", self.port, self.token);
        json!({"comparison":base,"control":format!("{base}control"),"treatment":format!("{base}treatment")})
    }

    fn marker(&self) -> String {
        format!("stop-{}", self.token)
    }
}

fn try_lock(path: &Path) -> Result<Option<File>> {
    let f = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)
        .map_err(|_| START)?;
    if !f.metadata().is_ok_and(|m| m.is_file()) {
        return Err(START);
    }
    match f.try_lock() {
        Ok(()) => Ok(Some(f)),
        Err(fs::TryLockError::WouldBlock) => Ok(None),
        Err(_) => Err(START),
    }
}

fn lock(root: &Path) -> Result<Option<File>> {
    try_lock(&root.join("viewer.lock"))
}

// Serialize overlapping view/stop commands. The detached viewer owns a separate
// lifetime lock, so a parent can wait for readiness without blocking the child.
fn control_lock(root: &Path) -> Result<File> {
    let end = Instant::now() + Duration::from_secs(5);
    loop {
        if let Some(file) = try_lock(&root.join("control.lock"))? {
            return Ok(file);
        }
        process::check(end).map_err(|e| if e == process::CANCEL { e } else { START })?;
        thread::sleep(Duration::from_millis(30));
    }
}

fn start(pair: &Pair) -> Result<State> {
    let _control = control_lock(&pair.root)?;
    if let Some(guard) = lock(&pair.root)? {
        let _ = fs::remove_file(pair.root.join("viewer.json"));
        let mut command = Command::new(std::env::current_exe().map_err(|_| START)?);
        command
            .arg("__serve")
            .arg(&pair.id)
            .current_dir("/")
            .env_clear()
            .env("HOME", files::home()?)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        // SAFETY: setsid is async-signal-safe. The child must survive the caller's terminal.
        unsafe {
            command.pre_exec(|| {
                if libc::setsid() == -1 {
                    Err(io::Error::last_os_error())
                } else {
                    Ok(())
                }
            });
        }
        drop(guard);
        let mut child = command.spawn().map_err(|_| START)?;
        let until = Instant::now() + Duration::from_secs(4);
        loop {
            if let Ok(state) = State::read(&pair.root)
                && lock(&pair.root)?.is_none()
            {
                return Ok(state);
            }
            if child.try_wait().map_err(|_| START)?.is_some() {
                break;
            }
            if let Err(reason) = process::check(until) {
                let _ = child.kill();
                let _ = child.wait();
                return Err(if reason == process::CANCEL {
                    reason
                } else {
                    START
                });
            }
            thread::sleep(Duration::from_millis(30));
        }
    }
    State::read(&pair.root)
}

pub fn stop(pair: &Pair, report: &Reporter) -> Result<()> {
    let _control = control_lock(&pair.root)?;
    if lock(&pair.root)?.is_some() {
        return Err(STOPPED);
    }
    let state = State::read(&pair.root)?;
    let marker = pair.root.join(state.marker());
    if !marker.exists() {
        files::write(&marker, b"")?
    }
    let end = Instant::now() + Duration::from_secs(4);
    while lock(&pair.root)?.is_none() {
        process::check(end).map_err(|_| "Could not confirm viewer shutdown")?;
        thread::sleep(Duration::from_millis(30));
    }
    report.emit(
        json!({"event":"stopped","id":pair.id}),
        "Viewer stopped. Saved files are unchanged.",
    )
}

pub fn finish(pair: &Pair, viewer: bool, open: bool, report: &Reporter) -> Result<()> {
    let content = Content::load(pair)?;
    let complete = content.available(0);
    let mut result = json!({"event":if complete{"complete"}else{"partial"},"id":pair.id,"paths":pair.paths(),
        "mode":if content.offline{"offline-fixture"}else{"native"}});
    content.scans.append(&mut result);
    let mut human = if complete {
        format!("Saved {}", pair.root.display())
    } else {
        format!(
            "Incomplete pair · One verified page in {}",
            pair.root.display()
        )
    };
    human.push_str(&format!("\n{}", content.scans.describe()));
    if !complete {
        let missing = if content.available(1) {
            "treatment"
        } else {
            "control"
        };
        result["paths"].as_object_mut().unwrap().remove(missing);
        let binary = std::env::current_exe()
            .ok()
            .and_then(|p| p.into_os_string().into_string().ok())
            .filter(|s| !s.chars().any(char::is_control))
            .unwrap_or_else(|| "diffed".into());
        let mut retry = vec![binary.as_str(), "retry", pair.id.as_str()];
        if content.offline {
            retry.push("--offline");
        }
        human.push_str(&format!(
            "\nRetry only the missing page: {}",
            format_args!(
                "'{}' {}",
                binary.replace('\'', "'\\''"),
                retry[1..].join(" ")
            )
        ));
        result["retry"] = json!(retry);
    }
    if viewer {
        let state = start(pair)?;
        let mut urls = state.urls();
        let mut target = "comparison";
        for (index, key, label) in [
            (1, "control", "Without Skill"),
            (2, "treatment", "With Skill"),
            (0, "comparison", "Side by side"),
        ] {
            if !content.available(index) {
                result["paths"].as_object_mut().unwrap().remove(key);
                urls.as_object_mut().unwrap().remove(key);
                continue;
            }
            target = key;
            human.push('\n');
            human.push_str(&report.link(label, urls[key].as_str().unwrap()));
        }
        if open
            && !Command::new("/usr/bin/open")
                .arg(urls[target].as_str().unwrap())
                .env_clear()
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .is_ok_and(|s| s.success())
        {
            human.push_str("\nCould not open the browser. Use the links above.")
        }
        human.push_str(&format!("\nStop with diffed stop {}", pair.id));
        result["urls"] = urls;
        result["stop"] = json!(["diffed", "stop", pair.id]);
    } else {
        human.push_str(&format!("\nOpen with diffed view {}", pair.id));
    }
    report.emit(result, &human)
}

fn route(request: &str, addr: &str, base: &str) -> Option<(usize, bool)> {
    let mut lines = request.split("\r\n");
    let mut fields = lines.next()?.split(' ');
    let head = match fields.next()? {
        "GET" => false,
        "HEAD" => true,
        _ => return None,
    };
    let path = fields.next()?.strip_prefix(base)?;
    if fields.next()? != "HTTP/1.1" || fields.next().is_some() {
        return None;
    }
    let mut host = false;
    for line in lines.take_while(|l| !l.is_empty()) {
        let (name, value) = line.split_once(':')?;
        if name.eq_ignore_ascii_case("Host") {
            if host || value.trim() != addr {
                return None;
            }
            host = true;
        }
    }
    let index = match path {
        "/" => 0,
        "/control" => 1,
        "/treatment" => 2,
        _ => return None,
    };
    host.then_some((index, head))
}

fn respond(
    mut s: TcpStream,
    addr: &str,
    base: &str,
    pages: &[String; 3],
    policy: &str,
) -> io::Result<bool> {
    // macOS can inherit nonblocking mode from the listener. A large page
    // must wait for socket buffer space instead of truncating on WouldBlock.
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_millis(350)))?;
    s.set_write_timeout(Some(Duration::from_secs(1)))?;
    let req = transport::header(&mut s)?;
    let Some((index, head)) = route(&req, addr, base).filter(|(i, _)| !pages[*i].is_empty()) else {
        s.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")?;
        return Ok(false);
    };
    let body = &pages[index];
    write!(
        s,
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Security-Policy: {policy}\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nX-DNS-Prefetch-Control: off\r\nCross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Resource-Policy: same-origin\r\nPermissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()\r\n\r\n",
        body.len()
    )?;
    if !head {
        s.write_all(body.as_bytes())?
    }
    Ok(true)
}

pub fn serve(id: &str) -> Result<()> {
    let pair = Pair::existing(id)?;
    let root = &pair.root;
    let _guard = lock(root)?.ok_or(START)?;
    let content = Content::load(&pair)?;
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|_| START)?;
    listener.set_nonblocking(true).map_err(|_| START)?;
    let address = listener.local_addr().map_err(|_| START)?;
    let state = State {
        port: address.port(),
        token: files::nonce()?,
    };
    let base = format!("/{}", state.token);
    let marker = root.join(state.marker());
    let policy = content.policy();
    let pages = std::array::from_fn(|index| content.render(&base, index));
    let ready = root.join("viewer.json");
    files::replace(
        &ready,
        json!({"port":state.port,"token":state.token})
            .to_string()
            .as_bytes(),
    )?;
    let mut end = Instant::now() + IDLE;
    while process::check(end).is_ok() && root.is_dir() && !marker.exists() {
        match listener.accept() {
            Ok((s, _)) => {
                if respond(s, &address.to_string(), &base, &pages, &policy).unwrap_or(false) {
                    end = Instant::now() + IDLE
                }
            }
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                thread::sleep(Duration::from_millis(50))
            }
            Err(_) => break,
        }
    }
    drop(listener);
    let _ = fs::remove_file(ready);
    let _ = fs::remove_file(marker);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_three_urls_on_the_expected_host() {
        let addr = "127.0.0.1:54289";
        for (path, index) in [("/", 0), ("/control", 1), ("/treatment", 2)] {
            for method in ["HEAD", "GET"] {
                let req = format!("{method} /token{path} HTTP/1.1\r\nHost: {addr}\r\n\r\n");
                assert_eq!(route(&req, addr, "/token"), Some((index, method == "HEAD")));
            }
        }
        for path in [
            "/",
            "/wrong/",
            "/token/../manifest.json",
            "/token/prompt.txt",
            "/token/%2e%2e/secret",
            "/token/control/index.html",
            "/token/?x",
        ] {
            assert!(
                route(
                    &format!("GET {path} HTTP/1.1\r\nHost: {addr}\r\n\r\n"),
                    addr,
                    "/token"
                )
                .is_none()
            );
        }
        for req in [
            "GET /token/ HTTP/1.1\r\nHost: evil.test\r\n",
            "POST /token/ HTTP/1.1\r\nHost: 127.0.0.1:54289\r\n",
            "GET /token/ HTTP/1.1\r\nHost: 127.0.0.1:54289\r\nHost: evil.test\r\n",
            "GET /token/ HTTP/1.1\r\n\r\n",
        ] {
            assert!(route(req, addr, "/token").is_none());
        }
    }

    #[test]
    fn html_is_inert_even_when_it_contains_an_iframe_end_or_placeholder() {
        let malicious = r#""></iframe><script>alert(1)</script>{{base}}&quot;"#;
        let content = Content {
            scans: Default::default(),
            generation: crate::generation::Generation::legacy(),
            snapshot: crate::skill::Snapshot::load().unwrap(),
            pages: [malicious.into(), "<b>safe</b>".into()],
            offline: true,
        };
        let html = content.render("/token", 0);
        assert!(!html.contains("<script>"));
        assert_eq!(html.matches("</iframe>").count(), 2);
        assert_eq!(html.matches("sandbox=\"\"").count(), 2);
        assert!(html.contains("{{base}}&amp;quot;"));
        assert!(!content.render("/token", 2).contains("alert("));
        assert!(CSP.contains("script-src 'none'") && CSP.contains("form-action 'none'"));
    }
}

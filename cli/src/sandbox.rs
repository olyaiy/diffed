use crate::{
    Result,
    files::{self, Scratch},
    process::Process,
    skill::Snapshot,
};
use std::{
    fs,
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::Command,
    sync::atomic::AtomicBool,
    time::Duration,
};

pub const VERSION: &str = "2.1.358";
const SIGNATURE: &str = r#"anchor apple generic and identifier "com.anthropic.claude-code" and certificate leaf[subject.OU] = "Q6L2SF6YDW""#;
const SANDBOX: &str = "The macOS sandbox did not pass its isolation checks";

pub fn installed(stop: &AtomicBool) -> Result<PathBuf> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Generation requires Apple Silicon macOS with sandbox-exec");
    }
    let path = std::env::var_os("PATH").unwrap_or_default();
    let binary = std::env::split_paths(&path)
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join("claude"))
        .chain([files::home()?.join(".local/bin/claude")])
        .find(|file| file.is_file())
        .and_then(|file| file.canonicalize().ok())
        .ok_or("Install native Claude Code 2.1.358 on PATH or at ~/.local/bin/claude")?;
    let mut cmd = Command::new("/usr/bin/codesign");
    cmd.env_clear()
        .args(["--verify", "--strict"])
        .arg(format!("-R={SIGNATURE}"))
        .arg(&binary);
    Process::output_until(&mut cmd, stop).map_err(|e| {
        crate::process::failure(
            e,
            "Claude Code did not pass Anthropic signature verification",
        )
    })?;
    Ok(binary)
}

pub struct Workspace {
    _root: Scratch,
    pub work: PathBuf,
    tmp: PathBuf,
}

impl Workspace {
    pub fn new(snapshot: Option<&Snapshot>) -> Result<Self> {
        let root = Scratch::new()?;
        let work = root.0.join("work");
        let tmp = root.0.join("tmp");
        files::mkdir(&work)?;
        files::mkdir(&tmp)?;
        if let Some(s) = snapshot {
            s.install(&work)?;
        }
        Ok(Self {
            _root: root,
            work,
            tmp,
        })
    }

    pub fn command(&self, binary: &Path, native: bool, port: Option<u16>) -> Result<Command> {
        let mut profile = include_str!("claude.sb").to_string();
        let mut command = Command::new("/usr/bin/sandbox-exec");
        command
            .current_dir(&self.work)
            .env_clear()
            .env("LANG", "en_US.UTF-8")
            .env("PATH", "/usr/bin:/bin")
            .env("TMPDIR", &self.tmp)
            .env("CLAUDE_CODE_TMPDIR", &self.tmp);
        for (key, path) in [
            ("PROGRAM", binary),
            ("WORK", &self.work),
            ("TMP", &self.tmp),
        ] {
            command.arg("-D").arg(format!("{key}={}", path.display()));
        }
        if native {
            let home = files::home()?;
            let user = home.file_name().ok_or("Expected a local user account")?;
            command
                .env("HOME", &home)
                .env("USER", user)
                .env("LOGNAME", user)
                .arg("-D")
                .arg(format!(
                    "KEYCHAIN={}/Library/Keychains/login.keychain-db",
                    home.display()
                ));
            profile.push_str(include_str!("native.sb"));
        } else {
            command
                .env("HOME", &self.tmp)
                .env("CLAUDE_CONFIG_DIR", self.tmp.join("config"));
        }
        if let Some(port) = port {
            profile.push_str(&format!(
                r#"(allow network-outbound (remote tcp "localhost:{port}"))"#
            ));
        }
        command.arg("-p").arg(profile).arg(binary);
        Ok(command)
    }

    /// Reuse the exact profile with a harmless test executable as its entry point.
    pub fn verify(&self, native: bool, port: u16) -> Result<()> {
        let outside = Scratch::new()?;
        let sentinel = outside.0.join("canary");
        files::write(&sentinel, b"outside")?;
        let other = TcpListener::bind(("127.0.0.1", 0)).map_err(|_| SANDBOX)?;
        let other_port = other.local_addr().map_err(|_| SANDBOX)?.port();
        let exe = std::env::current_exe()
            .map_err(|_| SANDBOX)?
            .canonicalize()
            .map_err(|_| SANDBOX)?;
        let mut cmd = self.command(&exe, native, Some(port))?;
        cmd.arg("__probe")
            .arg(&sentinel)
            .arg(other_port.to_string());
        let report = Process::output(&mut cmd).map_err(|e| crate::process::failure(e, SANDBOX))?;
        if report != b"isolated\n" || fs::read(sentinel).ok().as_deref() != Some(b"outside") {
            return Err(SANDBOX);
        }
        Ok(())
    }
}

pub fn probe(sentinel: &Path, other: u16) -> Result<()> {
    use std::io::{ErrorKind::PermissionDenied, Result as IoResult};
    fn denied<T>(r: IoResult<T>) -> bool {
        r.is_err_and(|e| e.kind() == PermissionDenied)
    }
    let test = std::env::temp_dir().join("probe");
    let ok = files::write(&test, b"ok").is_ok()
        && fs::read(&test).ok().as_deref() == Some(b"ok")
        && denied(fs::File::open(sentinel))
        && denied(fs::OpenOptions::new().write(true).open(sentinel))
        && denied(fs::File::create_new("readonly"))
        && denied(Command::new("/usr/bin/true").status())
        && denied(TcpStream::connect(("127.0.0.1", other)))
        && denied(TcpStream::connect_timeout(
            &"192.0.2.1:443".parse().unwrap(),
            Duration::from_millis(250),
        ));
    if !ok {
        return Err(SANDBOX);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn native_uses_standard_login_without_inheriting_config_or_secrets() {
        let workspace = Workspace::new(None).unwrap();
        let command = workspace
            .command(Path::new("/usr/bin/true"), true, None)
            .unwrap();
        let env: std::collections::HashMap<_, _> = command
            .get_envs()
            .filter_map(|(k, v)| v.map(|v| (k.to_str().unwrap(), v)))
            .collect();
        assert_eq!(env["HOME"], files::home().unwrap().as_os_str());
        for key in [
            "CLAUDE_CONFIG_DIR",
            "ANTHROPIC_API_KEY",
            "ANTHROPIC_AUTH_TOKEN",
            "CLAUDE_CODE_OAUTH_TOKEN",
        ] {
            assert!(!env.contains_key(key));
        }
    }
}

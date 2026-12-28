use crate::{Result, files, skill, trace::Arm};
use serde_json::{Value, json};
use std::{
    io::{self, IsTerminal, Write},
    path::{Path, PathBuf},
    sync::OnceLock,
    time::Instant,
};

const HELP: &str = r#"Diffed · Compare a design Skill in two fresh local Claude Code sessions

  diffed --skill frontend-design --prompt "Build a signup page for a neighborhood book club"
  diffed check [--offline]
  diffed retry <run-id> [--offline]  Regenerate only the missing page in a new run
  diffed verify <run-id>
  diffed view <run-id>
  diffed stop <run-id>

  --json       Emit one JSON object per line. Never open a browser.
  --offline    Exercise the signed CLI with scripted replies and no account or internet.
  --no-open    Print links without opening the comparison in your browser.
  --no-viewer  Save both websites and exit. Reopen with diffed view <run-id>.

Generation requires the pinned Frontend Design snapshot and native Claude Code 2.1.358
on Apple Silicon macOS. Live runs require native Max sign-in and usage credits off.
Check sends no generation prompt. Each viewer listens only on loopback."#;

pub enum Action {
    Run(String),
    Check,
    Retry(String),
    Verify(String),
    View(String),
    Stop(String),
    Help,
    Version,
}

pub struct Options {
    pub action: Action,
    pub offline: bool,
    pub open: bool,
    pub viewer: bool,
}

pub fn parse(args: &[String]) -> Result<Options> {
    let mut iter = args.iter().map(String::as_str).peekable();
    let mut json = iter.next_if_eq(&"--json").is_some();
    let command = if iter.peek().is_some_and(|s| !s.starts_with('-')) {
        iter.next()
    } else {
        None
    };
    let id = if matches!(command, Some("view" | "stop" | "verify" | "retry")) {
        Some(
            iter.next()
                .filter(|v| files::is_id(v))
                .ok_or("Expected a Diffed run ID")?,
        )
    } else {
        None
    };
    let (mut prompt, mut name) = (None, None);
    let (mut offline, mut no_open, mut no_viewer) = (false, false, false);
    while let Some(arg) = iter.next() {
        match arg {
            "-h" | "--help" => {
                return Ok(Options {
                    action: Action::Help,
                    offline: false,
                    open: false,
                    viewer: false,
                });
            }
            "-V" | "--version" => {
                return Ok(Options {
                    action: Action::Version,
                    offline: false,
                    open: false,
                    viewer: false,
                });
            }
            "--offline" if !offline => offline = true,
            "--no-open" if !no_open => no_open = true,
            "--no-viewer" if !no_viewer => no_viewer = true,
            "--json" if !json => json = true,
            "--skill" if name.is_none() => name = Some(iter.next().ok_or("Missing Skill name")?),
            "--prompt" if prompt.is_none() => {
                prompt = Some(
                    iter.next()
                        .filter(|s| !s.starts_with("--"))
                        .ok_or("Missing prompt")?,
                )
            }
            _ => return Err("Unknown or duplicate argument. See diffed --help"),
        }
    }
    if command.is_some()
        && (name.is_some() || prompt.is_some() || (no_viewer && command != Some("retry")))
        || (offline && id.is_some() && command != Some("retry"))
        || (no_open && matches!(command, Some("check" | "stop" | "verify")))
    {
        return Err("Unexpected option for this command");
    }
    let action = match command {
        None if args.is_empty() => Action::Help,
        None => {
            if name != Some(skill::NAME) {
                return Err("Use --skill frontend-design");
            }
            let p = prompt.ok_or("Use --prompt followed by the website prompt")?;
            validate_prompt(p)?;
            Action::Run(p.into())
        }
        Some("check") => Action::Check,
        Some("retry") => Action::Retry(id.unwrap().into()),
        Some("verify") => Action::Verify(id.unwrap().into()),
        Some("view") => Action::View(id.unwrap().into()),
        Some("stop") => Action::Stop(id.unwrap().into()),
        _ => return Err("Unknown command. See diffed --help"),
    };
    Ok(Options {
        action,
        offline,
        open: !no_open && !json && io::stdout().is_terminal(),
        viewer: !no_viewer,
    })
}

pub fn validate_prompt(p: &str) -> Result<()> {
    // A slash command, shell shortcut or file mention can change the CLI's input.
    if p.starts_with("--")
        || p.trim().is_empty()
        || p.len() > 8192
        || p.trim_start().starts_with(['/', '!'])
        || p.split_whitespace().any(|v| v.starts_with('@'))
        || p.chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\t'))
    {
        return Err(
            "Use a plain website prompt of at most 8192 bytes without CLI commands or file mentions",
        );
    }
    Ok(())
}

pub struct Reporter {
    pub json: bool,
    started: Instant,
    record: OnceLock<(String, PathBuf)>,
}

impl Reporter {
    pub fn new(json: bool) -> Self {
        Self {
            json,
            started: Instant::now(),
            record: OnceLock::new(),
        }
    }

    pub fn track(&self, id: &str, manifest: &Path) {
        let _ = self.record.set((id.to_owned(), manifest.to_owned()));
    }

    pub fn error(&self, message: &str) {
        if !self.json {
            eprintln!("diffed: {message}");
            return;
        }
        let mut event = json!({"event":"error","message":message});
        if let Some((id, file)) = self.record.get() {
            event["id"] = json!(id);
            event["manifest"] = json!(file);
        }
        let _ = self.emit(event, message);
    }

    pub fn failed(&self, arm: Arm, message: &str) {
        let _ = self.emit(
            json!({"event":"progress","arm":arm,"stage":"failed","message":message}),
            &format!("{:<15} Failed · {message}", arm.label()),
        );
    }

    pub fn emit(&self, mut event: Value, human: &str) -> Result<()> {
        let mut out = io::stdout().lock();
        event["elapsed_ms"] = json!(self.started.elapsed().as_millis());
        if self.json {
            writeln!(out, "{event}")
        } else {
            writeln!(out, "{human}")
        }
        .and_then(|_| out.flush())
        .map_err(|_| "Output stream closed")
    }

    pub fn info(&self, version: bool) -> Result<()> {
        let text = if version {
            env!("CARGO_PKG_VERSION")
        } else {
            HELP
        };
        self.emit(
            json!({"event":if version{"version"}else{"help"},"text":text}),
            text,
        )
    }

    pub fn stage(&self, arm: Arm, stage: &str) -> Result<()> {
        let name = match stage {
            "starting" => "Starting a fresh session",
            "ready" => "Sandbox and context verified",
            "generating" => "Generating",
            "skill_requested" => "Requested Frontend Design",
            "skill_applied" => "Loaded Frontend Design",
            "received" => "Checking the result",
            "complete" => "Complete",
            _ => stage,
        };
        let time = self.started.elapsed().as_secs();
        self.emit(
            json!({"event":"progress","arm":arm,"stage":stage}),
            &format!("{:<15} {name}  {time}s", arm.label()),
        )
    }

    pub fn link(&self, label: &str, url: &str) -> String {
        if !self.json
            && io::stdout().is_terminal()
            && std::env::var("TERM").as_deref() != Ok("dumb")
        {
            format!("\x1b]8;;{url}\x1b\\{label}\x1b]8;;\x1b\\  {url}")
        } else {
            format!("{label}  {url}")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn parse_line(args: &[&str]) -> Result<Options> {
        parse(&args.iter().map(|a| a.to_string()).collect::<Vec<_>>())
    }
    #[test]
    fn preserves_prompt_and_never_opens_in_json_mode() {
        let p = "Build a \"book club\"\npage with a signup";
        let opts = parse_line(&["--skill", "frontend-design", "--prompt", p, "--json"]).unwrap();
        assert!(matches!(opts.action,Action::Run(ref text) if text==p));
        assert!(!opts.open);
        assert!(!Reporter::new(true).link("link", "url").contains('\x1b'));
    }
    #[test]
    fn rejects_commands_paths_duplicates_and_conflicting_options() {
        for p in [
            "/login",
            "!ls",
            "--offline",
            "--json",
            "  @/tmp/anything",
            "\x1b",
            "",
        ] {
            assert!(parse_line(&["--skill", "frontend-design", "--prompt", p]).is_err());
        }
        for args in [
            &["view", "../../other"][..],
            &["--json", "--json"],
            &["check", "--prompt", "test"],
            &["--skill", "./folder", "--prompt", "test"],
        ] {
            assert!(parse_line(args).is_err());
        }
    }
}

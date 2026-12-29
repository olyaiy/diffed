use crate::generation::Generation;
use crate::{Result, files, security::Reason, trace::Arm};
use serde_json::{Value, json};
use std::{
    io::{self, IsTerminal, Write},
    path::{Path, PathBuf},
    sync::OnceLock,
    time::Instant,
};

const HELP: &str = r#"Diffed · Compare a design Skill in two fresh local Claude Code sessions

  diffed --skill frontend-design --prompt "Build a signup page for a neighborhood book club"
  diffed inspect --skill <source> [--json]  Scan without Claude Code or a login
  diffed check [--offline] [--skill <source>]
  --skill accepts frontend-design, a folder or https://github.com/OWNER/REPO/tree/REF/DIR.
  Bouncer scans only the staged files. Custom Skills contribute SKILL.md only.
  Pass and Info proceed. Review needs explicit terminal approval each time.
  Block and incomplete checks stop. JSON never prompts for approval.
  --reviewed-sha256 <hash>  Optional exact SKILL.md pin. Never approves a warning.
  Offline runs accept local folders and the bundled Skill.
  diffed retry <run-id> [--offline]  Regenerate only the missing page in a new run
  diffed verify <run-id>
  diffed view <run-id>
  diffed stop <run-id>

  --model claude-opus-4-6 (default) or claude-sonnet-4-6
  --effort low | medium (default) | high
  --timeout <seconds>         Optional per-session limit (1–7200, default off)
  --max-turns 50              Turns per session (3–64)
  --max-output-tokens 64000   Ceiling per response (1024–64000)
  --javascript (default) | --no-javascript   Inline scripts in sandboxed previews

  --json       Emit one JSON object per line. Never open a browser.
  --offline    Exercise the signed CLI with scripted replies and no account or internet.
  --no-open    Print links without opening the comparison in your browser.
  --no-viewer  Save both websites and exit. Reopen with diffed view <run-id>.

Frontend Design is bundled. Generation requires native Claude Code 2.1.358
on Apple Silicon macOS. Live runs require native Max sign-in and usage credits off.
Check sends no generation prompt. Each viewer listens only on loopback."#;

pub enum Action {
    Run(String),
    Check,
    Inspect,
    Retry(String),
    Verify(String),
    View(String),
    Stop(String),
    Help,
    Version,
}

pub struct Options {
    pub action: Action,
    pub generation: Generation,
    pub source: String,
    pub reviewed: Option<String>,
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
    let mut generation = Generation::default();
    let mut settings = std::collections::HashSet::new();
    let mut reviewed = None;
    let (mut prompt, mut name) = (None, None);
    let (mut offline, mut no_open, mut no_viewer) = (false, false, false);
    while let Some(arg) = iter.next() {
        match arg {
            "-h" | "--help" => {
                return Ok(Options {
                    action: Action::Help,
                    source: String::new(),
                    reviewed: None,
                    generation,
                    offline: false,
                    open: false,
                    viewer: false,
                });
            }
            "-V" | "--version" => {
                return Ok(Options {
                    action: Action::Version,
                    source: String::new(),
                    reviewed: None,
                    generation,
                    offline: false,
                    open: false,
                    viewer: false,
                });
            }
            "--model"
            | "--effort"
            | "--timeout"
            | "--max-turns"
            | "--max-output-tokens"
            | "--javascript"
            | "--no-javascript" => {
                if !matches!(command, None | Some("check")) {
                    return Err(
                        "Only run and check accept generation settings. Retry uses the saved settings",
                    );
                }
                let switch = matches!(arg, "--javascript" | "--no-javascript");
                if !settings.insert(if switch { "--javascript" } else { arg }) {
                    return Err("Duplicate or conflicting generation setting");
                }
                let value = if switch {
                    ""
                } else {
                    iter.next().ok_or("Missing generation setting value")?
                };
                generation.set(arg, value)?;
            }
            "--offline" if !offline => offline = true,
            "--no-open" if !no_open => no_open = true,
            "--no-viewer" if !no_viewer => no_viewer = true,
            "--json" if !json => json = true,
            "--reviewed-sha256" if reviewed.is_none() => {
                reviewed = Some(
                    iter.next()
                        .filter(|s| {
                            s.len() == 64
                                && s.bytes()
                                    .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
                        })
                        .ok_or("Expected a lowercase SHA-256 digest")?
                        .to_owned(),
                )
            }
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
        && ((name.is_some() && !matches!(command, Some("check" | "inspect")))
            || prompt.is_some()
            || (no_viewer && command != Some("retry")))
        || (offline && id.is_some() && command != Some("retry"))
        || (no_open && matches!(command, Some("check" | "stop" | "verify")))
    {
        return Err("Unexpected option for this command");
    }
    if reviewed.is_some() && !matches!(command, None | Some("retry" | "check" | "inspect")) {
        return Err("Unexpected reviewed digest");
    }
    if matches!(command, Some("inspect")) && name.is_none()
        || name.is_some_and(|s| s.is_empty() || s.starts_with("--"))
    {
        return Err("Specify a Skill source with --skill");
    }
    let action = match command {
        None if args.is_empty() => Action::Help,
        None => {
            if name.is_none() {
                return Err("Specify a Skill source with --skill");
            }
            let p = prompt.ok_or("Use --prompt followed by the website prompt")?;
            validate_prompt(p)?;
            Action::Run(p.into())
        }
        Some("check") => Action::Check,
        Some("inspect") => Action::Inspect,
        Some("retry") => Action::Retry(id.unwrap().into()),
        Some("verify") => Action::Verify(id.unwrap().into()),
        Some("view") => Action::View(id.unwrap().into()),
        Some("stop") => Action::Stop(id.unwrap().into()),
        _ => return Err("Unknown command. See diffed --help"),
    };
    Ok(Options {
        action,
        generation,
        source: name.unwrap_or(crate::skill::NAME).to_owned(),
        reviewed,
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
    denial: OnceLock<Reason>,
}

impl Reporter {
    pub fn new(json: bool) -> Self {
        Self {
            json,
            started: Instant::now(),
            record: OnceLock::new(),
            denial: OnceLock::new(),
        }
    }

    pub fn track(&self, id: &str, manifest: &Path) {
        let _ = self.record.set((id.to_owned(), manifest.to_owned()));
    }

    pub fn denied(&self, reason: Reason) {
        let _ = self.denial.set(reason);
    }

    pub fn error(&self, message: &str) {
        if !self.json {
            eprintln!("diffed: {message}");
            return;
        }
        let mut event = json!({"event":"error","message":message});
        if let Some(reason) = self.denial.get() {
            event["reason"] = json!(reason);
        }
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
            "skill_requested" => "Requested Skill",
            "skill_applied" => "Loaded Skill",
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
            &["--skill", "", "--prompt", "test"],
        ] {
            assert!(parse_line(args).is_err());
        }
    }
}

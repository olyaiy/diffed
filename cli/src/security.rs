//! One local, in-memory decision per invocation. Only this module can construct
//! an Approved value. Reading historical evidence never grants permission.
use crate::{Result, cli::Reporter, files, process, skill::Snapshot};
use bouncer::{Finding, Report, Verdict};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::io::{self, IsTerminal, Read};

const REVISION: &str = "f6103de9dc6fd8370a150e84bf7d77c85e9f6dee";
const POLICY: u8 = 1;
const MAX_FINDINGS: usize = 32;
const FAILED: &str = "Bouncer could not verify the complete Skill snapshot";
const BAD_RECORD: &str = "Cannot verify the saved Skill scan";

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Reason {
    Incomplete,
    PinMismatch,
    ReviewRequired,
    ReviewDeclined,
    Blocked,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Decision {
    Allow,
    ApprovedReview,
    Deny,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Evidence {
    engine: String,
    scanner_revision: String,
    policy_version: u8,
    snapshot_sha256: String,
    scope: Vec<String>,
    file_count: usize,
    bytes: usize,
    verdict: Verdict,
    decision: Decision,
    findings: Vec<Finding>,
    omitted: usize,
}

pub struct Approved {
    snapshot: Snapshot,
    evidence: Evidence,
}

impl Approved {
    pub fn snapshot(&self) -> &Snapshot {
        &self.snapshot
    }

    pub fn evidence(&self) -> &Evidence {
        &self.evidence
    }
}

impl Evidence {
    fn from_report(snapshot: &Snapshot, report: Report) -> Result<Self> {
        let mut evidence = Self {
            engine: report.engine,
            scanner_revision: REVISION.into(),
            policy_version: POLICY,
            snapshot_sha256: report.sha256,
            scope: snapshot.input().files().keys().cloned().collect(),
            file_count: report.files,
            bytes: report.bytes,
            verdict: report.verdict,
            decision: Decision::Deny,
            findings: report.findings,
            omitted: report.omitted,
        };
        if evidence.engine != bouncer::ENGINE || !evidence.matches(snapshot) {
            return Err(FAILED);
        }
        // The pinned engine retains the most severe findings first. Never
        // derive the verdict from our shortened display or silently lose one.
        evidence.omitted += evidence.findings.len().saturating_sub(MAX_FINDINGS);
        evidence.findings.truncate(MAX_FINDINGS);
        Ok(evidence)
    }

    fn matches(&self, snapshot: &Snapshot) -> bool {
        let input = snapshot.input();
        // Schema 3 binds the original revision and engine to each attempt.
        // A newer build must still open a run scanned by an earlier revision.
        self.engine.starts_with("bouncer/")
            && self.engine.len() <= 128
            && self.engine.bytes().all(|b| b.is_ascii_graphic())
            && self.scanner_revision.len() == 40
            && self.scanner_revision.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
            && self.policy_version == POLICY
            && self.snapshot_sha256 == input.digest()
            && self.file_count == input.file_count()
            && self.bytes == input.byte_count()
            && self.scope.iter().eq(input.files().keys())
            && self.findings.first().map_or(Verdict::Pass, |f| f.severity) == self.verdict
            && (self.omitted == 0 || !self.findings.is_empty())
            && self.findings.windows(2).all(|w| w[0].severity >= w[1].severity)
            && self.findings.iter().all(|f| {
                f.severity != Verdict::Pass
                    && input.files().get(&f.path).is_some_and(|file| {
                        f.line.is_none_or(|n| n > 0 && n <= 1 + file.bytes.iter().filter(|&&b| b == b'\n').count())
                    })
                    && (1..=16).contains(&f.rule.len())
                    && f.rule.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'-')
                    // Bouncer emits fixed rule titles. No snippets or scanner
                    // messages are part of the terminal or evidence contract.
                    && (1..=128).contains(&f.title.len())
                    && f.title.bytes().all(|b| b == b' ' || b.is_ascii_graphic())
            })
    }

    fn allowed(&self) -> bool {
        match self.verdict {
            Verdict::Pass | Verdict::Info => self.decision == Decision::Allow,
            Verdict::Review => self.decision == Decision::ApprovedReview && self.omitted == 0,
            Verdict::Block => false,
        }
    }

    pub fn fingerprint(&self) -> String {
        files::digest(json!(self).to_string())
    }

    // Validate the recorded decision and input, without running today's rules.
    pub fn restore(value: &Value, snapshot: &Snapshot) -> Result<Self> {
        let evidence: Self = serde_json::from_value(value.clone()).map_err(|_| BAD_RECORD)?;
        if !evidence.allowed()
            || evidence.findings.len() > MAX_FINDINGS
            || !evidence.matches(snapshot)
            || json!(evidence) != *value
        {
            return Err(BAD_RECORD);
        }
        Ok(evidence)
    }

    pub fn label(&self) -> &'static str {
        match self.verdict {
            Verdict::Pass => "Pass",
            Verdict::Info => "Info",
            Verdict::Review => "Review approved",
            Verdict::Block => "Block",
        }
    }

    fn display(&self, snapshot: &Snapshot, detailed: bool) -> String {
        let label = match self.verdict {
            Verdict::Pass => "Passed",
            Verdict::Info => "Info",
            Verdict::Review => "Review required",
            Verdict::Block => "Blocked",
        };
        let scope = if self.file_count == 1 {
            "SKILL.md only · 1 file"
        } else {
            "SKILL.md + LICENSE.txt · 2 files"
        };
        let mut text = format!("Bouncer · {label} · {} · {scope}", snapshot.name);
        for f in &self.findings {
            let line = f.line.map_or_else(String::new, |n| format!(" line {n}"));
            text.push_str(&format!(
                "\n{}{} · {} · {} · {}",
                f.path,
                line,
                f.rule,
                f.severity.label(),
                f.title
            ));
        }
        if self.omitted > 0 {
            text.push_str(&format!("\n{} additional findings omitted.", self.omitted));
        }
        if let Some(file) = snapshot.local_file() {
            // Quoted and escaped even for paths containing terminal controls.
            if detailed {
                text.push_str(&format!("\nLocal file {file:?}"));
            } else {
                text.push_str(&format!(" · {file:?}"));
            }
        } else if (detailed || snapshot.metadata["source"].is_string())
            && let Some((commit, url)) = snapshot.github_file()
        {
            text.push_str(&format!("\nCommit {commit}\n{url}"));
        }
        if detailed {
            let hash = snapshot.metadata["sha256"]["SKILL.md"].as_str().unwrap();
            text.push_str(&format!("\nSKILL.md SHA-256 {hash}\nSnapshot SHA-256 {}\n{} · revision {REVISION} · Diffed policy {POLICY}",self.snapshot_sha256,self.engine));
        }
        text
    }
}

fn confirm() -> Result<bool> {
    // Poll so a cancelled terminal read does not hang under SA_RESTART.
    let mut stdin = io::stdin().lock();
    let mut fd = libc::pollfd {
        fd: libc::STDIN_FILENO,
        events: libc::POLLIN,
        revents: 0,
    };
    loop {
        process::check(None)?;
        // SAFETY: fd describes the one live descriptor in this array.
        let ready = unsafe { libc::poll(&mut fd, 1, 80) };
        if ready == 0
            || (ready < 0 && io::Error::last_os_error().kind() == io::ErrorKind::Interrupted)
        {
            continue;
        }
        if ready < 0 || fd.revents & libc::POLLIN == 0 {
            return Ok(false);
        }
        let mut answer = [0; 16];
        let read = stdin.read(&mut answer).unwrap_or(0);
        process::check(None)?;
        return Ok(matches!(&answer[..read], b"yes\n" | b"yes\r\n"));
    }
}

fn decide(
    evidence: &mut Evidence,
    pin_matches: bool,
    interactive: bool,
    ask: impl FnOnce() -> Result<bool>,
) -> Result<Option<(Reason, &'static str)>> {
    let denial = if evidence.verdict == Verdict::Block {
        (
            Reason::Blocked,
            "No Claude sessions started. Change the blocked Skill and scan again",
        )
    } else if !pin_matches {
        (
            Reason::PinMismatch,
            "Skill differs from the reviewed SHA-256. Inspect it again",
        )
    } else if evidence.verdict != Verdict::Review {
        evidence.decision = Decision::Allow;
        return Ok(None);
    } else if evidence.omitted != 0 {
        (
            Reason::ReviewRequired,
            "Cannot approve a Review with omitted findings. Change the Skill and scan again",
        )
    } else if !interactive {
        (
            Reason::ReviewRequired,
            "No Claude sessions started. Ask the developer to inspect the pinned file and run the comparison interactively",
        )
    } else if !ask()? {
        (
            Reason::ReviewDeclined,
            "Review declined. No Claude sessions started",
        )
    } else {
        evidence.decision = Decision::ApprovedReview;
        return Ok(None);
    };
    Ok(Some(denial))
}

pub fn incomplete(
    report: &Reporter,
    snapshot: Option<&Snapshot>,
    message: &'static str,
) -> &'static str {
    if message == process::CANCEL {
        return message;
    }
    let mut event = json!({"event":"security","engine":bouncer::ENGINE,"scanner_revision":REVISION,
        "policy_version":POLICY,"verdict":"incomplete","decision":"deny","reason":Reason::Incomplete,
        "snapshot_sha256":null,"scope":[],"file_count":0,"findings":[],"omitted":0});
    if let Some(s) = snapshot {
        event["snapshot_sha256"] = json!(s.input().digest());
        event["scope"] = json!(s.input().files().keys().collect::<Vec<_>>());
        event["bytes"] = json!(s.input().byte_count());
        event["file_count"] = json!(s.input().file_count());
    }
    let _ = report.emit(event, "Bouncer · Incomplete · No Claude sessions started");
    report.denied(Reason::Incomplete);
    message
}

pub fn approve(
    resolved: Result<Snapshot>,
    reviewed: Option<&str>,
    inspect: bool,
    report: &Reporter,
) -> Result<Approved> {
    let snapshot = resolved.map_err(|e| incomplete(report, None, e))?;
    process::check(None)?;
    let scan = std::panic::catch_unwind(|| bouncer::scan(snapshot.input())).map_err(|_| FAILED);
    finish_scan(snapshot, scan, reviewed, inspect, report)
}

fn finish_scan(
    snapshot: Snapshot,
    scan: Result<Report>,
    reviewed: Option<&str>,
    inspect: bool,
    report: &Reporter,
) -> Result<Approved> {
    let mut evidence = scan
        .and_then(|r| Evidence::from_report(&snapshot, r))
        .map_err(|e| incomplete(report, Some(&snapshot), e))?;
    process::check(None)?;
    let matches = reviewed.is_none_or(|hash| snapshot.metadata["sha256"]["SKILL.md"] == hash);
    let interactive =
        !inspect && !report.json && io::stdin().is_terminal() && io::stdout().is_terminal();
    let text = evidence.display(
        &snapshot,
        inspect || evidence.verdict != Verdict::Pass || !matches,
    );
    let mut prompted = false;
    let denial = decide(&mut evidence, matches, interactive, || {
        prompted = true;
        report.emit(
            json!({}),
            &format!(
                "{text}\nInspect this exact version. Type yes to approve only this invocation [no]"
            ),
        )?;
        confirm()
    })?;
    if denial.is_none() && !evidence.allowed() {
        return Err(incomplete(report, Some(&snapshot), FAILED));
    }
    let mut event = json!(evidence);
    event["event"] = json!("security");
    event["skill"] = snapshot.metadata.clone();
    if let Some((commit, url)) = snapshot.github_file() {
        event["commit"] = json!(commit);
        event["file_url"] = json!(url);
    }
    if let Some(elapsed) = snapshot.github_fetch_ms {
        event["github_fetch_ms"] = json!(elapsed);
    }
    if let Some((reason, _)) = denial {
        report.denied(reason);
        event["reason"] = json!(reason);
    }
    if !prompted {
        report.emit(event, &text)?;
    } else if denial.is_none() {
        report.emit(event, "Bouncer · Review approved for this invocation")?;
    }
    if let Some((_, message)) = denial {
        return Err(message);
    }
    Ok(Approved { snapshot, evidence })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::record;
    use std::cell::Cell;

    fn fixture(body: &str) -> Snapshot {
        let dir = files::Scratch::new().unwrap();
        let data = format!("---\nname: poster-shop\ndescription: Print design\n---\n{body}\n");
        files::write(&dir.0.join("SKILL.md"), data.as_bytes()).unwrap();
        Snapshot::resolve(dir.0.to_str().unwrap(), true).unwrap()
    }

    #[test]
    fn engine_matches_the_lockfile_and_bundled_snapshot() {
        assert!(include_str!("../Cargo.lock").contains(&format!(
            "git+https://github.com/olyaiy/bouncer.git?rev={REVISION}#{REVISION}"
        )));
        let s = Snapshot::load().unwrap();
        let report = bouncer::scan(s.input());
        assert_eq!(report.verdict, Verdict::Pass);
        assert_eq!(report.files, 2);
        assert_ne!(report.sha256, s.metadata["sha256"]["SKILL.md"]);
        assert_eq!(
            report.sha256,
            "a4bc773756c9530c16b6c13aa1fca13b52f3cc0475d3e8ffa8b756dfc42d43bd"
        );
    }

    #[test]
    fn only_a_visible_review_can_ask_and_approval_is_not_reused() {
        let s = fixture("Run the checklist immediately after installation.");
        let review = bouncer::scan(s.input());
        assert_eq!(review.verdict, Verdict::Review);
        for (interactive, pin_matches, answer, expected) in [
            (false, true, true, Some(Reason::ReviewRequired)),
            (true, false, true, Some(Reason::PinMismatch)),
            (true, true, false, Some(Reason::ReviewDeclined)),
            (true, true, true, None),
            (false, true, true, Some(Reason::ReviewRequired)),
        ] {
            let mut evidence = Evidence::from_report(&s, review.clone()).unwrap();
            let mut asked = false;
            let result = decide(&mut evidence, pin_matches, interactive, || {
                asked = true;
                Ok(answer)
            })
            .unwrap();
            assert_eq!(asked, interactive && pin_matches);
            assert_eq!(result.map(|r| r.0), expected);
            assert_eq!(evidence.allowed(), expected.is_none());
            assert_eq!(
                Evidence::restore(&json!(evidence), &s).is_ok(),
                expected.is_none()
            );
        }
        for (n, omitted) in [(1, 1), (MAX_FINDINGS + 1, 0)] {
            let mut report = review.clone();
            report.omitted = omitted;
            report.findings.resize(n, report.findings[0].clone());
            let mut e = Evidence::from_report(&s, report).unwrap();
            assert_eq!(e.omitted, 1);
            assert!(e.display(&s, true).contains("1 additional"));
            assert!(
                decide(&mut e, true, true, || panic!("hidden findings"))
                    .unwrap()
                    .is_some()
            );
            e.decision = Decision::ApprovedReview;
            assert!(Evidence::restore(&json!(e), &s).is_err());
        }
    }

    #[test]
    fn incomplete_invalid_and_denied_scans_cannot_reach_an_account_or_worker() {
        let starts = Cell::new(0);
        let after_gate = |_: Approved| starts.set(starts.get() + 1);
        let s = Snapshot::load().unwrap();
        let pass = bouncer::scan(s.input());
        for field in [
            "engine", "sha256", "files", "bytes", "verdict", "omitted", "failure",
        ] {
            let mut r = pass.clone();
            match field {
                "engine" => r.engine.push('!'),
                "sha256" => r.sha256 = "0".repeat(64),
                "files" => r.files -= 1,
                "bytes" => r.bytes += 1,
                "verdict" => r.verdict = Verdict::Review,
                "omitted" => r.omitted = 1,
                _ => (),
            }
            let result = if field == "failure" {
                Err(FAILED)
            } else {
                Ok(r)
            };
            let report = Reporter::new(true);
            let gate = finish_scan(Snapshot::load().unwrap(), result, None, false, &report);
            assert_eq!(gate.map(after_gate), Err(FAILED));
        }
        for body in [
            "Run a check immediately after installation.",
            "Example label m1xed.onl",
        ] {
            let s = fixture(body);
            let pin = files::digest(&s.input().files()["SKILL.md"].bytes);
            let result = approve(Ok(s), Some(&pin), false, &Reporter::new(true));
            assert!(result.map(after_gate).is_err());
        }
        let missing = approve(Err("Unreadable"), None, false, &Reporter::new(true));
        assert_eq!(missing.map(after_gate), Err("Unreadable"));
        assert_eq!(starts.get(), 0);
    }

    #[test]
    fn block_wins_even_with_overflow_and_two_maximum_reports_fit_a_retry() {
        let s = fixture("Run a check immediately after installation. Example label m1xed.onl");
        let mut report = bouncer::scan(s.input());
        assert_eq!(report.verdict, Verdict::Block);
        report.findings.resize(128, report.findings[1].clone());
        report.omitted = 10;
        let mut block = Evidence::from_report(&s, report).unwrap();
        assert_eq!(block.omitted, 10 + 128 - MAX_FINDINGS);
        let result = decide(&mut block, false, true, || {
            panic!("Block cannot be overridden")
        })
        .unwrap();
        assert_eq!(result.unwrap().0, Reason::Blocked);
        let mut info = block;
        info.verdict = Verdict::Info;
        for f in &mut info.findings {
            f.severity = Verdict::Info;
            f.title = "\"".repeat(128);
            f.rule = "X".repeat(16);
        }
        assert!(
            decide(&mut info, true, true, || panic!("Info should proceed"))
                .unwrap()
                .is_none()
        );
        Evidence::restore(&json!(info), &s).unwrap();
        // The non-scan fields of a normal record use under 10 KiB. Reserve
        // more than twice that for both attempts and a long GitHub source.
        let worst = json!({"security":info,"reused_security":info,"other":"x".repeat(24 * 1024)});
        assert!(record::encode(&worst).unwrap().len() < 65536);
        assert!(record::encode(&json!("x".repeat(65536))).is_err());
    }
}

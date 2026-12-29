use crate::generation::Generation;
use crate::{
    Result,
    claude::{self, Session},
    cli::Reporter,
    files,
    fixture::{Fixture, Receipt},
    process, record, sandbox, security,
    skill::Snapshot,
    trace::{self, Arm, Evidence, Trace},
    transport::Endpoint,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn parallel<T: Send>(f: impl Fn(Arm) -> T + Sync) -> [T; 2] {
    thread::scope(|s| {
        let control = s.spawn(|| f(Arm::Control));
        let treatment = f(Arm::Treatment);
        [control.join().expect("control worker"), treatment]
    })
}

struct Worker<'a> {
    snapshot: &'a Snapshot,
    session: Session,
    receipt: Option<Arc<Mutex<Receipt>>>,
}

impl<'a> Worker<'a> {
    fn start(
        bin: &Path,
        snapshot: &'a Snapshot,
        generation: Generation,
        arm: Arm,
        offline: bool,
        prompt: &str,
        report: &Reporter,
    ) -> Result<Self> {
        report.stage(arm, "starting")?;
        let treatment = arm == Arm::Treatment;
        let (endpoint, key, receipt) = if offline {
            let fixture = Fixture::start(prompt, treatment, &snapshot.name, generation)?;
            (fixture.endpoint, Some(fixture.key), Some(fixture.receipt))
        } else {
            (Endpoint::native()?, None, None)
        };
        let session = Session::prepare(
            bin,
            snapshot,
            generation,
            treatment,
            endpoint,
            key.as_deref(),
        )?;
        report.stage(arm, "ready")?;
        Ok(Self {
            session,
            receipt,
            snapshot,
        })
    }

    fn generate(
        &mut self,
        attempt: &mut Attempt,
        prompt: &str,
        report: &Reporter,
    ) -> Result<String> {
        let end = self
            .session
            .generation
            .timeout_seconds
            .map(|seconds| Instant::now() + Duration::from_secs(seconds));
        let arm = attempt.arm;
        process::check(end)?;
        let mut trace = Trace::new(
            &mut attempt.evidence,
            prompt,
            arm,
            self.receipt.is_some(),
            &self.session.workspace.work,
            self.snapshot,
            self.session.generation,
        );
        let child = &mut self.session.process;
        child.send(
            json!({"type":"user","parent_tool_use_id":null,"session_id":"",
            "message":{"role":"user","content":prompt}}),
        )?;
        child.close();
        let mut tick = Instant::now() + Duration::from_secs(10);
        loop {
            match child.next(end.map_or(tick, |deadline| deadline.min(tick))) {
                Ok(Some(event)) => {
                    if let Some(progress) = trace.accept(&event)? {
                        report.stage(arm, progress)?;
                    }
                }
                Ok(None) => break,
                Err(process::TIMEOUT) if end.is_none_or(|deadline| tick < deadline) => {
                    report.stage(arm, "generating")?;
                    tick += Duration::from_secs(10);
                }
                Err(error) => return Err(error),
            }
        }
        child.wait(end)?;
        if let Some(receipt) = &self.receipt {
            let receipt = receipt.lock().map_err(|_| "Fixture verification failed")?;
            attempt.fixture_requests = Some(receipt.requests);
            if receipt.failed || receipt.requests != 1 + usize::from(arm == Arm::Treatment) {
                return Err("Offline request verification failed");
            }
        }
        trace.finish()
    }
}

#[derive(Serialize)]
struct Attempt {
    generation: Generation,
    arm: Arm,
    intervention: Option<String>,
    started_unix_ms: u64,
    elapsed_ms: u64,
    protocol: &'static str,
    website: &'static str,
    error: Option<&'static str>,
    evidence: Evidence,
    output_sha256: Option<String>,
    fixture_requests: Option<usize>,
}

fn attempt(mut worker: Worker, arm: Arm, dir: &Path, prompt: &str, report: &Reporter) -> Attempt {
    let started = Instant::now();
    let mut a = Attempt {
        generation: worker.session.generation,
        arm,
        intervention: arm.intervention(&worker.session.name),
        started_unix_ms: now(),
        elapsed_ms: 0,
        protocol: "failed",
        website: "missing",
        error: None,
        evidence: Evidence::default(),
        output_sha256: None,
        fixture_requests: None,
    };
    let result = worker.generate(&mut a, prompt, report).and_then(|text| {
        a.protocol = "verified";
        let page = trace::website(&text)?;
        files::write(&dir.join(arm.name()).join("index.html"), page.as_bytes())?;
        a.website = "saved";
        a.output_sha256 = Some(files::digest(page));
        Ok(())
    });
    a.elapsed_ms = started.elapsed().as_millis() as u64;
    a.error = result.err();
    if let Some(message) = a.error {
        report.failed(arm, message)
    } else {
        let _ = report.stage(arm, "complete");
    }
    a
}

// Both capabilities are required before any account access, workspace setup
// or prompt storage. Only the local code signature check overlaps the scan.
pub struct Verified {
    approval: security::Approved,
    bin: PathBuf,
}

pub fn authorize(
    resolve: impl FnOnce() -> Result<Snapshot>,
    reviewed: Option<&str>,
    report: &Reporter,
) -> Result<Verified> {
    let stop = AtomicBool::new(false);
    thread::scope(|scope| {
        let verifier = scope.spawn(|| sandbox::installed(&stop));
        let approval = security::approve(resolve(), reviewed, false, report);
        if approval.is_err() {
            stop.store(true, Ordering::Relaxed);
        }
        let bin = verifier.join().expect("signature verifier");
        process::check(None)?;
        Ok(Verified {
            approval: approval?,
            bin: bin?,
        })
    })
}

// The only prompt-free usage probe runs after authentication. A failed probe,
// failed worker or interrupt drops every worker before we return to the caller.
fn start_workers<W: Send>(
    offline: bool,
    skip: Option<Arm>,
    authenticate: impl FnOnce() -> Result<()>,
    start: impl Fn(Arm) -> Result<W> + Sync,
    usage: impl FnOnce() -> Result<()> + Send,
    confirm: impl Fn(&mut W) -> Result<()>,
) -> Result<[Option<W>; 2]> {
    process::check(None)?;
    if !offline {
        authenticate()?;
    }
    process::check(None)?;
    let ([a, b], probe) = thread::scope(|scope| {
        let probe = (!offline).then(|| scope.spawn(usage));
        let workers = parallel(|arm| (Some(arm) != skip).then(|| start(arm)).transpose());
        (workers, probe.map(|p| p.join().expect("usage probe")))
    });
    process::check(None)?;
    let mut workers = [a?, b?];
    if let Some(probe) = probe {
        probe?;
        for worker in workers.iter_mut().flatten() {
            process::check(None)?;
            confirm(worker)?;
        }
    }
    process::check(None)?;
    Ok(workers)
}

fn prepare<'a>(
    verified: &'a Verified,
    generation: Generation,
    offline: bool,
    prompt: &str,
    report: &Reporter,
    skip: Option<Arm>,
) -> Result<[Option<Worker<'a>>; 2]> {
    let bin = &verified.bin;
    let snapshot = verified.approval.snapshot();
    let workers = start_workers(
        offline,
        skip,
        || claude::authenticate(bin),
        |arm| {
            Worker::start(bin, snapshot, generation, arm, offline, prompt, report)
                .inspect_err(|e| report.failed(arm, e))
        },
        || {
            report.emit(
                json!({"event":"billing_check"}),
                "Checking included usage and usage credits",
            )?;
            Session::included_usage(bin)
        },
        |worker| worker.session.confirm_plan(),
    )?;
    // One barrier for the pair. No control prompt can race a failed treatment
    // check, even if the treatment was ready well before the usage probe.
    for worker in workers.iter().flatten() {
        let session = &worker.session;
        snapshot.verify_workspace(&session.workspace.work, session.treatment)?;
    }
    process::check(None)?;
    Ok(workers)
}

pub fn check(
    verified: Verified,
    generation: Generation,
    offline: bool,
    report: &Reporter,
) -> Result<()> {
    let _workers = prepare(&verified, generation, offline, "", report, None)?;
    report.emit(json!({"event":"checked","mode":mode(offline),"claude_code":sandbox::VERSION,
        "model":generation.model,"generation":generation,"skill":verified.approval.snapshot().name,"included_usage_verified":!offline,"prompts_sent":0}),
        if offline {"Offline checks passed. No prompt sent."}else{"Max sign-in verified. Included usage available and usage credits off. No prompt sent."})
}

pub fn mode(offline: bool) -> &'static str {
    if offline { "offline-fixture" } else { "native" }
}

pub struct Pair {
    pub id: String,
    pub root: PathBuf,
}

impl Pair {
    pub fn paths(&self) -> Value {
        json!({"manifest":self.root.join("manifest.json"),"control":self.root.join("control/index.html"),
            "treatment":self.root.join("treatment/index.html")})
    }

    pub fn existing(id: &str) -> Result<Self> {
        Ok(Self {
            id: id.into(),
            root: files::run_dir(id, false)?,
        })
    }
}

struct Reuse {
    parent: String,
    arm: Arm,
    page: String,
    attempt: Value,
    security: Option<security::Evidence>,
}

pub fn retry(
    id: &str,
    reviewed: Option<&str>,
    offline: bool,
    viewer: bool,
    report: &Reporter,
) -> Result<Pair> {
    let pair = Pair::existing(id)?;
    let (content, original) = record::Content::read(&pair, Some(report))?;
    if original["status"] == "complete" {
        return Err("Both pages already succeeded");
    }
    if content.offline != offline {
        return Err("Retry must use the original mode. Use --offline only for fixture runs");
    }
    let prompt = String::from_utf8(files::read(&pair.root.join("prompt.txt"), 8192)?)
        .map_err(|_| "Invalid saved prompt")?;
    if original["prompt_sha256"] != files::digest(&prompt) {
        return Err("Saved prompt changed");
    }
    crate::cli::validate_prompt(&prompt)?;
    let (i, arm) = if content.pages[0].is_empty() {
        (1, Arm::Treatment)
    } else {
        (0, Arm::Control)
    };
    let mut reuse = Reuse {
        parent: id.to_owned(),
        arm,
        page: content.pages[i].clone(),
        attempt: original["attempts"][i].clone(),
        security: content.scans.for_arm(arm).cloned(),
    };
    reuse.attempt["generation"] = json!(content.generation);
    let verified = authorize(|| Ok(content.snapshot), reviewed, report)?;
    run(
        verified,
        content.generation,
        offline,
        &prompt,
        Some(reuse),
        viewer,
        report,
    )
}

pub fn generate_pair(
    verified: Verified,
    generation: Generation,
    offline: bool,
    prompt: &str,
    viewer: bool,
    report: &Reporter,
) -> Result<Pair> {
    run(verified, generation, offline, prompt, None, viewer, report)
}

fn run(
    verified: Verified,
    generation: Generation,
    offline: bool,
    prompt: &str,
    reuse: Option<Reuse>,
    viewer: bool,
    report: &Reporter,
) -> Result<Pair> {
    let snapshot = verified.approval.snapshot();
    let security = verified.approval.evidence();
    let id = files::nonce()?;
    let root = files::run_dir(&id, true)?;
    let manifest = root.join("manifest.json");
    let start = Instant::now();
    let mut record = json!({
        "schema_version":3,"security":security,"diffed_version":env!("CARGO_PKG_VERSION"),"id":id,"mode":mode(offline),
        "started_unix_ms":now(),"status":"preflight","attempts":[],"prompt_sha256":files::digest(prompt),
        "skill":snapshot.metadata,"intervention":"explicit-native-request","quality":"not-evaluated",
        "config":record::config(offline,generation,false)});
    if let Some(previous) = &reuse {
        record["retry_of"] = json!(previous.parent);
        record["reused_arm"] = json!(previous.arm);
        record["reused_security"] = json!(previous.security);
    }
    let save = |value: &Value| files::replace(&manifest, &record::encode(value)?);
    save(&record)?;
    report.track(&id, &manifest);
    report.emit(
        json!({"event":"started","generation":generation,"skill":snapshot.metadata,"mode":mode(offline),"id":id,"manifest":manifest}),
        &format!(
            "Diffed · {} · {} · {}\n{}",
            mode(offline),snapshot.name,
            id,
            manifest.display()
        ),
    )?;
    let run_result = (|| {
        snapshot.save(&root)?;
        files::write(&root.join("prompt.txt"), prompt.as_bytes())?;
        for arm in [Arm::Control, Arm::Treatment] {
            files::mkdir(&root.join(arm.name()))?;
        }
        if let Some(previous) = &reuse {
            files::write(
                &root.join(previous.arm.name()).join("index.html"),
                previous.page.as_bytes(),
            )?;
            report.emit(
                json!({"event":"reused","arm":previous.arm,"from":previous.parent}),
                &format!(
                    "{} · Reused verified page from {}",
                    previous.arm.label(),
                    previous.parent
                ),
            )?;
        }
        let [control, treatment] = prepare(
            &verified,
            generation,
            offline,
            prompt,
            report,
            reuse.as_ref().map(|r| r.arm),
        )?;
        record["preflight"] = record::preflight(offline);
        record["status"] = json!("running");
        save(&record)?;
        let execute = |worker: Option<Worker>, arm| match worker {
            Some(worker) => {
                let result = attempt(worker, arm, &root, prompt, report);
                let mut row = json!(result);
                row["security_sha256"] = json!(security.fingerprint());
                (row, result.error)
            }
            None => (
                reuse
                    .as_ref()
                    .expect("only a verified arm can skip generation")
                    .attempt
                    .clone(),
                None,
            ),
        };
        let [(a, err_a), (b, err_b)] = thread::scope(|s| {
            let a = s.spawn(|| execute(control, Arm::Control));
            let b = execute(treatment, Arm::Treatment);
            [a.join().expect("control worker"), b]
        });
        record["attempts"] = json!([a, b]);
        if let Some(error) = err_a.or(err_b) {
            return Err(error);
        }
        if a["evidence"]["session_id"] == b["evidence"]["session_id"] {
            return Err("Claude Code reused a session");
        }
        Ok(())
    })();
    record["status"] = json!(match run_result {
        Ok(_) => "complete",
        Err(process::CANCEL) => "cancelled",
        Err(_) => "failed",
    });
    record["error"] = json!(run_result.err());
    record["elapsed_ms"] = json!(start.elapsed().as_millis());
    save(&record)?;
    let pair = Pair { id, root };
    if run_result.is_err()
        && record["attempts"]
            .as_array()
            .is_some_and(|rows| rows.iter().filter(|a| a["website"] == "saved").count() == 1)
    {
        // Keep the original error and exit status even if the viewer is unavailable.
        if let Err(error) = crate::viewer::finish(
            &pair,
            viewer && run_result != Err(process::CANCEL),
            false,
            report,
        ) {
            let _ = report.emit(json!({"event":"viewer_error","message":error}), error);
        }
    }
    run_result?;
    Ok(pair)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Barrier, atomic::AtomicUsize};

    struct FakeWorker<'a>(&'a AtomicUsize);

    impl Drop for FakeWorker<'_> {
        fn drop(&mut self) {
            self.0.fetch_sub(1, Ordering::SeqCst);
        }
    }

    #[test]
    fn usage_probe_overlaps_both_workers_after_auth_and_rechecks_both() {
        let authenticated = AtomicBool::new(false);
        let probed = AtomicBool::new(false);
        let live = AtomicUsize::new(0);
        let checked = AtomicUsize::new(0);
        let ready = Barrier::new(3);
        let workers = start_workers(
            false,
            None,
            || {
                authenticated.store(true, Ordering::SeqCst);
                Ok(())
            },
            |_| {
                assert!(authenticated.load(Ordering::SeqCst));
                live.fetch_add(1, Ordering::SeqCst);
                ready.wait();
                Ok(FakeWorker(&live))
            },
            || {
                assert!(authenticated.load(Ordering::SeqCst));
                ready.wait();
                assert_eq!(live.load(Ordering::SeqCst), 2);
                probed.store(true, Ordering::SeqCst);
                Ok(())
            },
            |_| {
                assert!(probed.load(Ordering::SeqCst));
                checked.fetch_add(1, Ordering::SeqCst);
                Ok(())
            },
        )
        .unwrap();
        assert_eq!(checked.load(Ordering::SeqCst), 2);
        drop(workers);
        assert_eq!(live.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn no_worker_survives_denial_partial_start_interrupt_or_failed_plan_recheck() {
        for failure in [
            "login",
            "probe",
            "control",
            "treatment",
            process::CANCEL,
            "recheck",
        ] {
            let live = AtomicUsize::new(0);
            let starts = AtomicUsize::new(0);
            let checked = AtomicUsize::new(0);
            let outcome = start_workers(
                false,
                None,
                || {
                    if failure == "login" {
                        Err(failure)
                    } else {
                        Ok(())
                    }
                },
                |arm| {
                    starts.fetch_add(1, Ordering::SeqCst);
                    live.fetch_add(1, Ordering::SeqCst);
                    let worker = FakeWorker(&live);
                    if arm.name() == failure
                        || (arm == Arm::Treatment && failure == process::CANCEL)
                    {
                        return Err(failure);
                    }
                    Ok(worker)
                },
                || {
                    if failure == "probe" {
                        Err(failure)
                    } else {
                        Ok(())
                    }
                },
                |_| {
                    if checked.fetch_add(1, Ordering::SeqCst) == 1 && failure == "recheck" {
                        return Err(failure);
                    }
                    Ok(())
                },
            );
            assert_eq!(outcome.err(), Some(failure));
            assert_eq!(
                starts.load(Ordering::SeqCst),
                if failure == "login" { 0 } else { 2 }
            );
            assert_eq!(
                checked.load(Ordering::SeqCst),
                if failure == "recheck" { 2 } else { 0 }
            );
            assert_eq!(live.load(Ordering::SeqCst), 0);
        }
    }

    #[test]
    fn offline_skips_account_calls_and_retry_rechecks_only_the_missing_arm() {
        for offline in [true, false] {
            let checks = AtomicUsize::new(0);
            let account = || {
                assert!(!offline);
                checks.fetch_add(1, Ordering::SeqCst);
                Ok(())
            };
            let workers = start_workers(offline, Some(Arm::Control), account, Ok, account, |_| {
                account()
            })
            .unwrap();
            assert_eq!(workers, [None, Some(Arm::Treatment)]);
            assert_eq!(checks.load(Ordering::SeqCst), if offline { 0 } else { 3 });
        }
    }
}

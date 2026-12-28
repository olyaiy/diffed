use crate::{
    Result,
    claude::{self, Session},
    cli::Reporter,
    files,
    fixture::{Fixture, Receipt},
    process, record, sandbox,
    skill::{self, Snapshot},
    trace::{self, Arm, Evidence, Trace},
    transport::Endpoint,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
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

struct Worker {
    session: Session,
    receipt: Option<Arc<Mutex<Receipt>>>,
}

impl Worker {
    fn start(
        bin: &Path,
        snapshot: &Snapshot,
        arm: Arm,
        offline: bool,
        prompt: &str,
        report: &Reporter,
    ) -> Result<Self> {
        report.stage(arm, "starting")?;
        let treatment = arm == Arm::Treatment;
        let (endpoint, key, receipt) = if offline {
            let fixture = Fixture::start(prompt, treatment)?;
            (fixture.endpoint, Some(fixture.key), Some(fixture.receipt))
        } else {
            (Endpoint::native()?, None, None)
        };
        let session =
            Session::prepare(bin, treatment.then_some(snapshot), endpoint, key.as_deref())?;
        report.stage(arm, "ready")?;
        Ok(Self { session, receipt })
    }

    fn generate(
        &mut self,
        attempt: &mut Attempt,
        prompt: &str,
        report: &Reporter,
    ) -> Result<String> {
        let end = Instant::now() + Duration::from_secs(claude::SECONDS);
        let arm = attempt.arm;
        process::check(end)?;
        let mut trace = Trace::new(
            &mut attempt.evidence,
            prompt,
            arm,
            self.receipt.is_some(),
            &self.session.workspace.work,
        );
        let child = &mut self.session.process;
        child.send(
            json!({"type":"user","parent_tool_use_id":null,"session_id":"",
            "message":{"role":"user","content":prompt}}),
        )?;
        child.close();
        let mut tick = Instant::now() + Duration::from_secs(10);
        loop {
            match child.next(end.min(tick)) {
                Ok(Some(event)) => {
                    if let Some(progress) = trace.accept(&event)? {
                        report.stage(arm, progress)?;
                    }
                }
                Ok(None) => break,
                Err(process::TIMEOUT) if tick < end => {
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
    arm: Arm,
    intervention: Option<&'static str>,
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
        arm,
        intervention: arm.intervention(),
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

fn prepare(
    offline: bool,
    prompt: &str,
    report: &Reporter,
    skip: Option<Arm>,
) -> Result<[Option<Worker>; 2]> {
    let snapshot = Snapshot::load()?;
    let bin = sandbox::installed()?;
    if !offline {
        claude::authenticate(&bin)?;
    }
    let [a, b] = parallel(|arm| {
        if Some(arm) == skip {
            return Ok(None);
        }
        Worker::start(&bin, &snapshot, arm, offline, prompt, report)
            .map(Some)
            .inspect_err(|e| report.failed(arm, e))
    });
    let mut workers = [a?, b?];
    if !offline {
        report.emit(
            json!({"event":"billing_check"}),
            "Checking included usage and usage credits",
        )?;
        Session::included_usage(&bin)?;
        for worker in workers.iter_mut().flatten() {
            worker.session.confirm_plan()?;
        }
    }
    Ok(workers)
}

pub fn check(offline: bool, report: &Reporter) -> Result<()> {
    let _workers = prepare(offline, "", report, None)?;
    report.emit(json!({"event":"checked","mode":mode(offline),"claude_code":sandbox::VERSION,
        "model":claude::MODEL,"skill":skill::NAME,"included_usage_verified":!offline,"prompts_sent":0}),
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
}

pub fn retry(id: &str, offline: bool, viewer: bool, report: &Reporter) -> Result<Pair> {
    let pair = Pair::existing(id)?;
    let (content, original) = record::Content::read(&pair)?;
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
    let reuse = Reuse {
        parent: id.to_owned(),
        arm,
        page: content.pages[i].clone(),
        attempt: original["attempts"][i].clone(),
    };
    run(offline, &prompt, Some(reuse), viewer, report)
}

pub fn generate_pair(offline: bool, prompt: &str, viewer: bool, report: &Reporter) -> Result<Pair> {
    run(offline, prompt, None, viewer, report)
}

fn run(
    offline: bool,
    prompt: &str,
    reuse: Option<Reuse>,
    viewer: bool,
    report: &Reporter,
) -> Result<Pair> {
    let id = files::nonce()?;
    let root = files::run_dir(&id, true)?;
    let manifest = root.join("manifest.json");
    let start = Instant::now();
    let mut record = json!({
        "schema_version":1,"diffed_version":env!("CARGO_PKG_VERSION"),"id":id,"mode":mode(offline),
        "started_unix_ms":now(),"status":"preflight","attempts":[],"prompt_sha256":files::digest(prompt),
        "skill":skill::provenance(),"intervention":"explicit-native-request","quality":"not-evaluated",
        "config":record::config(offline)});
    if let Some(previous) = &reuse {
        record["retry_of"] = json!(previous.parent);
        record["reused_arm"] = json!(previous.arm);
    }
    let save = |value: &Value| {
        files::replace(
            &manifest,
            &serde_json::to_vec_pretty(value).map_err(|_| "Cannot encode run record")?,
        )
    };
    save(&record)?;
    report.track(&id, &manifest);
    report.emit(
        json!({"event":"started","mode":mode(offline),"id":id,"manifest":manifest}),
        &format!(
            "Diffed · {} · {}\n{}",
            mode(offline),
            id,
            manifest.display()
        ),
    )?;
    let run_result = (|| {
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
        let [control, treatment] = prepare(offline, prompt, report, reuse.as_ref().map(|r| r.arm))?;
        record["preflight"] = record::preflight(offline);
        record["status"] = json!("running");
        save(&record)?;
        let execute = |worker: Option<Worker>, arm| match worker {
            Some(worker) => {
                let result = attempt(worker, arm, &root, prompt, report);
                (json!(result), result.error)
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

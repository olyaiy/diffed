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

fn prepare(offline: bool, prompt: &str, report: &Reporter) -> Result<[Worker; 2]> {
    let snapshot = Snapshot::load()?;
    let bin = sandbox::installed()?;
    if !offline {
        claude::authenticate(&bin)?;
    }
    let [a, b] = parallel(|arm| {
        Worker::start(&bin, &snapshot, arm, offline, prompt, report)
            .inspect_err(|e| report.failed(arm, e))
    });
    let mut workers = [a?, b?];
    if !offline {
        report.emit(
            json!({"event":"billing_check"}),
            "Checking included usage and usage credits",
        )?;
        Session::included_usage(&bin)?;
        for worker in &mut workers {
            worker.session.confirm_plan()?;
        }
    }
    Ok(workers)
}

pub fn check(offline: bool, report: &Reporter) -> Result<()> {
    let _workers = prepare(offline, "", report)?;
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

pub fn run(offline: bool, prompt: &str, report: &Reporter) -> Result<Pair> {
    let id = files::nonce()?;
    let root = files::run_dir(&id, true)?;
    let manifest = root.join("manifest.json");
    let start = Instant::now();
    let mut record = json!({
        "schema_version":1,"diffed_version":env!("CARGO_PKG_VERSION"),"id":id,"mode":mode(offline),
        "started_unix_ms":now(),"status":"preflight","attempts":[],"prompt_sha256":files::digest(prompt),
        "skill":skill::provenance(),"intervention":"explicit-native-request","quality":"not-evaluated",
        "config":record::config(offline)});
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
        let [control, treatment] = prepare(offline, prompt, report)?;
        record["preflight"] = record::preflight(offline);
        record["status"] = json!("running");
        save(&record)?;
        let [a, b] = thread::scope(|s| {
            let a = s.spawn(|| attempt(control, Arm::Control, &root, prompt, report));
            let b = attempt(treatment, Arm::Treatment, &root, prompt, report);
            [a.join().expect("control worker"), b]
        });
        record["attempts"] = json!([a, b]);
        if let Some(error) = a.error.or(b.error) {
            return Err(error);
        }
        if a.evidence.session_id == b.evidence.session_id {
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
    run_result?;
    Ok(Pair { id, root })
}

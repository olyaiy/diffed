//! Shared contract for recording and reopening paired runs.
//! This checks local consistency, not authorship of a manifest rewritten by its owner.
use crate::generation::Generation;
use crate::{
    Result, claude,
    cli::Reporter,
    files,
    run::{self, Pair},
    sandbox, security, skill,
    trace::{self, Arm},
};
use serde_json::{Value, json};

const BAD: &str = "Cannot verify the saved website against its Diffed run";

const MAX_RECORD: usize = 64 * 1024;

pub fn encode(value: &Value) -> Result<Vec<u8>> {
    let bytes = serde_json::to_vec_pretty(value).map_err(|_| "Cannot encode run record")?;
    if bytes.len() > MAX_RECORD {
        return Err("Run record exceeds 64 KiB");
    }
    Ok(bytes)
}

#[derive(Default)]
pub struct Scans {
    current: Option<security::Evidence>,
    // A retry of a retry must keep the scan from the page's first generation.
    // A reused schema 1/2 page has no historical evidence.
    reused: Option<(Arm, Option<security::Evidence>)>,
}

impl Scans {
    fn read(record: &Value, snapshot: &skill::Snapshot) -> Result<Self> {
        if record["schema_version"] != 3 {
            if record.get("security").is_some() || record.get("reused_security").is_some() {
                return Err(BAD);
            }
            return Ok(Self::default());
        }
        let current = Some(security::Evidence::restore(&record["security"], snapshot)?);
        let reused = match (
            record.get("retry_of"),
            record.get("reused_arm"),
            record.get("reused_security"),
        ) {
            (None, None, None) => None,
            (Some(id), Some(arm), Some(scan))
                if id.as_str().is_some_and(files::is_id) && *id != record["id"] =>
            {
                let arm = match arm.as_str() {
                    Some("control") => Arm::Control,
                    Some("treatment") => Arm::Treatment,
                    _ => return Err(BAD),
                };
                let prior = (!scan.is_null())
                    .then(|| security::Evidence::restore(scan, snapshot))
                    .transpose()?;
                Some((arm, prior))
            }
            _ => return Err(BAD),
        };
        Ok(Self { current, reused })
    }

    pub fn for_arm(&self, arm: Arm) -> Option<&security::Evidence> {
        match &self.reused {
            Some((saved, scan)) if *saved == arm => scan.as_ref(),
            _ => self.current.as_ref(),
        }
    }

    pub fn describe(&self) -> String {
        let label = |scan: &Option<security::Evidence>| {
            scan.as_ref().map_or("unscanned", security::Evidence::label)
        };
        let mut text = format!("Recorded Skill scan · {}", label(&self.current));
        if let Some((arm, prior)) = &self.reused {
            text.push_str(&format!(" · Reused {} · {}", arm.name(), label(prior)));
        }
        text
    }

    pub fn append(&self, event: &mut Value) {
        let historical = |scan: &Option<security::Evidence>| match scan {
            Some(evidence) => json!(evidence),
            None => json!({"verdict":"unscanned"}),
        };
        event["security"] = historical(&self.current);
        if let Some((arm, prior)) = &self.reused {
            event["reused_arm"] = json!(arm);
            event["reused_security"] = historical(prior);
        }
    }
}

pub fn config(offline: bool, generation: Generation, legacy: bool) -> Value {
    let mut cfg = json!({"claude_code":sandbox::VERSION,"model":generation.model,"tools":["Skill"],
            "settings":claude::settings(),"permission_mode":"dontAsk","effort":generation.effort,"max_turns":generation.max_turns,
            "max_output_tokens":generation.max_output_tokens,"timeout_seconds":generation.timeout_seconds,"system_prompt":generation.system(),
            "platform":"macos-aarch64","sandbox":"deny-default","network":if offline {"loopback fixture only"}else{"api.anthropic.com:443"},
            "authentication":if offline {"none"}else{"native Claude Max"}});
    if !legacy {
        cfg["javascript"] = json!(generation.javascript);
    }
    cfg
}

pub fn preflight(offline: bool) -> Value {
    json!({"signed_cli":true,"sandbox_probes":true,"no_memory_hooks_or_mcp":true,
            "usage_credits_disabled":(!offline).then_some(true),"included_usage_available":(!offline).then_some(true)})
}

pub struct Content {
    pub generation: Generation,
    pub snapshot: skill::Snapshot,
    pub pages: [String; 2],
    pub scans: Scans,
    pub offline: bool,
}

impl Content {
    pub fn load(pair: &Pair) -> Result<Self> {
        Self::read(pair, None).map(|(content, _)| content)
    }

    pub fn read(pair: &Pair, retry: Option<&Reporter>) -> Result<(Self, Value)> {
        let root = &pair.root;
        let record: Value =
            serde_json::from_slice(&files::read(&root.join("manifest.json"), MAX_RECORD)?)
                .map_err(|_| BAD)?;
        let offline = match record["mode"].as_str() {
            Some("offline-fixture") => true,
            Some("native") => false,
            _ => return Err(BAD),
        };
        let complete = match record["status"].as_str() {
            Some("complete") => true,
            Some("failed" | "cancelled") => false,
            _ => return Err("This run has no finished websites"),
        };
        let prompt = files::read(&root.join("prompt.txt"), 8192)?;
        let attempts = &record["attempts"];
        let legacy = record["schema_version"] == 1;
        let generation = if legacy {
            Generation::legacy()
        } else {
            Generation::from_record(&record["config"]).map_err(|_| BAD)?
        };
        if record["id"] != pair.id
            || (!legacy && record["schema_version"] != 2 && record["schema_version"] != 3)
            || record["config"] != config(offline, generation, legacy)
            || record["preflight"] != preflight(offline)
            || record["intervention"] != "explicit-native-request"
            || record["prompt_sha256"] != files::digest(&prompt)
            || attempts.as_array().map(Vec::len) != Some(2)
            || (complete
                && (!record["error"].is_null()
                    || attempts[0]["evidence"]["session_id"]
                        == attempts[1]["evidence"]["session_id"]))
        {
            return Err(BAD);
        }

        let snapshot = skill::Snapshot::restore(root, &record["skill"])
            .map_err(|e| retry.map_or(BAD, |report| security::incomplete(report, None, e)))?;
        let scans = Scans::read(&record, &snapshot)?;
        let load = |arm: Arm, attempt: &Value| -> Result<String> {
            let expected = scans.for_arm(arm).map(|e| json!(e.fingerprint()));
            if attempt.get("security_sha256") != expected.as_ref()
                || attempt["arm"] != arm.name()
                || (!legacy && attempt["generation"] != json!(generation))
            {
                return Err(BAD);
            }
            if !complete
                && attempt["website"] == "missing"
                && attempt["output_sha256"].is_null()
                && attempt["error"].is_string()
            {
                return Ok(String::new());
            }
            let evidence = &attempt["evidence"];
            if attempt["protocol"] != "verified"
                || attempt["website"] != "saved"
                || !attempt["error"].is_null()
                || attempt["intervention"] != json!(arm.intervention(&snapshot.name))
                || evidence["prompt_sha256"] != record["prompt_sha256"]
                || evidence["actual_model"] != generation.model
                || !evidence["session_id"]
                    .as_str()
                    .is_some_and(trace::valid_uuid)
                || !evidence["usage"]["turns"]
                    .as_u64()
                    .is_some_and(|t| (1..=generation.max_turns).contains(&t))
                || !valid_skill(arm, evidence, &snapshot.name)
                || attempt["fixture_requests"]
                    != json!(offline.then_some(if arm == Arm::Control { 1 } else { 2 }))
            {
                return Err(BAD);
            }
            let dir = root.join(arm.name());
            files::private_dir(&dir)?;
            let bytes = files::read(&dir.join("index.html"), trace::PAGE_BYTES)?;
            if attempt["output_sha256"] != files::digest(&bytes) {
                return Err(BAD);
            }
            let html = String::from_utf8(bytes).map_err(|_| BAD)?;
            if trace::website(&html)? != html {
                return Err(BAD);
            }
            Ok(html)
        };
        let pages = [
            load(Arm::Control, &attempts[0])?,
            load(Arm::Treatment, &attempts[1])?,
        ];
        if pages.iter().filter(|p| !p.is_empty()).count() != if complete { 2 } else { 1 } {
            return Err(BAD);
        }
        Ok((
            Self {
                pages,
                scans,
                generation,
                offline,
                snapshot,
            },
            record,
        ))
    }
}

fn valid_skill(arm: Arm, evidence: &Value, name: &str) -> bool {
    let mut names = [name, "plugin-authoring"];
    names.sort_unstable();
    match arm {
        Arm::Control => {
            evidence["discovered_skills"] == json!(["plugin-authoring"])
                && evidence["events"] == json!([])
                && evidence["invocation_id_sha256"].is_null()
        }
        Arm::Treatment => {
            evidence["discovered_skills"] == json!(names)
                && evidence["events"] == json!(["Skill.request", "Skill.success", "Skill.expanded"])
                && evidence["invocation_id_sha256"].as_str().is_some_and(|s| {
                    s.len() == 64
                        && s.bytes()
                            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
                })
        }
    }
}

pub fn verify(pair: &Pair, report: &Reporter) -> Result<()> {
    let (content, record) = Content::read(pair, None)?;
    if record["status"] != "complete" {
        return Err("Incomplete pair. Use diffed view to inspect the verified page");
    }
    let generation = content.generation;
    let mode = run::mode(content.offline);
    let attempts = &record["attempts"];
    let mut event = json!({"event":"verified","generation":generation,"id":pair.id,"mode":mode,"paths":pair.paths(),
            "model":generation.model,"skill":content.snapshot.name,"prompt_sha256":record["prompt_sha256"],
            "control":{"output_sha256":attempts[0]["output_sha256"],"events":[]},
            "treatment":{"output_sha256":attempts[1]["output_sha256"],"events":attempts[1]["evidence"]["events"]}});
    content.scans.append(&mut event);
    report.emit(
        event,
        &format!(
            "Verified {mode} pair {} · {} · {} invoked only in treatment\n{}",
            pair.id,
            generation.model,
            content.snapshot.name,
            content.scans.describe()
        ),
    )
}

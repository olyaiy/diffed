//! Shared contract for recording and reopening paired runs.
//! This checks local consistency, not authorship of a manifest rewritten by its owner.
use crate::{
    Result, claude,
    cli::Reporter,
    files,
    run::{self, Pair},
    sandbox, skill,
    trace::{self, Arm},
};
use serde_json::{Value, json};

const BAD: &str = "Cannot verify the saved website against its Diffed run";

pub fn config(offline: bool) -> Value {
    json!({"claude_code":sandbox::VERSION,"model":claude::MODEL,"tools":["Skill"],
            "settings":claude::settings(),"permission_mode":"dontAsk","effort":"medium","max_turns":claude::MAX_TURNS,
            "max_output_tokens":claude::OUTPUT_TOKENS,"timeout_seconds":claude::SECONDS,"system_prompt":claude::SYSTEM,
            "platform":"macos-aarch64","sandbox":"deny-default","network":if offline {"loopback fixture only"}else{"api.anthropic.com:443"},
            "authentication":if offline {"none"}else{"native Claude Max"}})
}

pub fn preflight(offline: bool) -> Value {
    json!({"signed_cli":true,"sandbox_probes":true,"no_memory_hooks_or_mcp":true,
            "usage_credits_disabled":(!offline).then_some(true),"included_usage_available":(!offline).then_some(true)})
}

pub struct Content {
    pub pages: [String; 2],
    pub offline: bool,
}

impl Content {
    pub fn load(pair: &Pair) -> Result<Self> {
        Self::read(pair).map(|(content, _)| content)
    }

    pub fn read(pair: &Pair) -> Result<(Self, Value)> {
        let root = &pair.root;
        let record: Value =
            serde_json::from_slice(&files::read(&root.join("manifest.json"), 64 * 1024)?)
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
        if record["id"] != pair.id
            || record["schema_version"] != 1
            || record["config"] != config(offline)
            || record["preflight"] != preflight(offline)
            || record["skill"] != skill::provenance()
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

        let load = |arm: Arm, attempt: &Value| -> Result<String> {
            if attempt["arm"] != arm.name() {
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
                || attempt["intervention"] != json!(arm.intervention())
                || evidence["prompt_sha256"] != record["prompt_sha256"]
                || evidence["actual_model"] != claude::MODEL
                || !evidence["session_id"]
                    .as_str()
                    .is_some_and(trace::valid_uuid)
                || !evidence["usage"]["turns"]
                    .as_u64()
                    .is_some_and(|t| (1..=claude::MAX_TURNS).contains(&t))
                || !valid_skill(arm, evidence)
                || attempt["fixture_requests"]
                    != json!(offline.then_some(if arm == Arm::Control { 1 } else { 2 }))
            {
                return Err(BAD);
            }
            let dir = root.join(arm.name());
            files::private_dir(&dir)?;
            let bytes = files::read(&dir.join("index.html"), 256_000)?;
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
        Ok((Self { pages, offline }, record))
    }
}

fn valid_skill(arm: Arm, evidence: &Value) -> bool {
    match arm {
        Arm::Control => {
            evidence["discovered_skills"] == json!(["plugin-authoring"])
                && evidence["events"] == json!([])
                && evidence["invocation_id_sha256"].is_null()
        }
        Arm::Treatment => {
            evidence["discovered_skills"] == json!([skill::NAME, "plugin-authoring"])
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
    let (content, record) = Content::read(pair)?;
    if record["status"] != "complete" {
        return Err("Incomplete pair. Use diffed view to inspect the verified page");
    }
    let mode = run::mode(content.offline);
    let attempts = &record["attempts"];
    report.emit(
        json!({"event":"verified","id":pair.id,"mode":mode,"paths":pair.paths(),
            "model":claude::MODEL,"skill":skill::NAME,"prompt_sha256":record["prompt_sha256"],
            "control":{"output_sha256":attempts[0]["output_sha256"],"events":[]},
            "treatment":{"output_sha256":attempts[1]["output_sha256"],"events":attempts[1]["evidence"]["events"]}}),
        &format!("Verified {mode} pair {} · {} · Frontend Design invoked only in treatment",pair.id,claude::MODEL),
    )
}

//! Validate the session, prompt echo, actual model and native invocation as separate facts.
use crate::{Result, claude, files, generation::Generation, sandbox, skill};
use serde::Serialize;
use serde_json::{Value, json};
use std::path::Path;

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Arm {
    Control,
    Treatment,
}

impl Arm {
    pub fn name(self) -> &'static str {
        if self == Self::Control {
            "control"
        } else {
            "treatment"
        }
    }
    pub fn label(self) -> &'static str {
        if self == Self::Control {
            "Without Skill"
        } else {
            "With Skill"
        }
    }
    pub fn intervention(self, name: &str) -> Option<String> {
        (self == Self::Treatment).then(|| claude::intervention(name))
    }
}

#[derive(Default, Serialize)]
pub struct Evidence {
    pub session_id: Option<String>,
    pub prompt_sha256: Option<String>,
    pub actual_model: Option<&'static str>,
    pub discovered_skills: Vec<String>,
    pub invocation_id_sha256: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rejected_event: Option<String>,
    pub events: Vec<&'static str>,
    pub usage: Option<Value>,
    pub progress_events: u32,
    pub limit_events: u32,
}

pub struct Trace<'a> {
    pub evidence: &'a mut Evidence,
    prompt: &'a str,
    arm: Arm,
    offline: bool,
    work: &'a Path,
    name: &'a str,
    snapshot: &'a skill::Snapshot,
    generation: Generation,
    tool_id: Option<String>,
    launched: bool,
    expanded: bool,
    user_receipts: Vec<String>,
    assistant: String,
    result: Option<String>,
}

const INCOMPLETE: &str = "Missing prompt, assistant message or complete result";
const BAD_MODEL: &str = "Claude Code returned a different or unverified model";

impl<'a> Trace<'a> {
    pub fn new(
        evidence: &'a mut Evidence,
        prompt: &'a str,
        arm: Arm,
        offline: bool,
        work: &'a Path,
        snapshot: &'a skill::Snapshot,
        generation: Generation,
    ) -> Self {
        Self {
            evidence,
            prompt,
            arm,
            offline,
            work,
            name: &snapshot.name,
            snapshot,
            generation,
            tool_id: None,
            launched: false,
            expanded: false,
            user_receipts: Vec::new(),
            assistant: String::new(),
            result: None,
        }
    }

    pub fn accept(&mut self, event: &Value) -> Result<Option<&'static str>> {
        let result = self.consume(event);
        if result.is_err() && self.evidence.rejected_event.is_none() {
            // Persist only a fixed label, never text, tool arguments or credentials.
            let label = match event["type"].as_str() {
                Some("assistant")
                    if event["message"]["content"]
                        .as_array()
                        .is_some_and(|v| v.iter().any(|b| b["type"] == "tool_use")) =>
                {
                    "assistant.tool_use"
                }
                Some("assistant") => "assistant",
                Some("user") if event["isReplay"] == true => "user.replay",
                Some("user") if event["message"]["content"][0]["type"] == "tool_result" => {
                    "user.tool_result"
                }
                Some("user") if event["isSynthetic"] == true => "user.synthetic",
                Some("user") => "user",
                Some("result") => "result",
                Some("system") => "system",
                Some("rate_limit_event") => "rate_limit_event",
                _ => "other",
            };
            self.evidence.rejected_event = Some(label.into());
        }
        result
    }

    fn consume(&mut self, event: &Value) -> Result<Option<&'static str>> {
        let kind = event["type"].as_str().ok_or("Missing event type")?;
        if kind == "system" && event["subtype"] == "ui_invalidate" {
            return Ok(None);
        }
        if self.result.is_some() {
            return Err("Unexpected event after the result");
        }
        let session = event["session_id"]
            .as_str()
            .ok_or("Missing Claude session ID")?;
        if let Some(id) = &self.evidence.session_id {
            if session != id || !event["parent_tool_use_id"].is_null() {
                return Err("Unexpected session or subagent");
            }
        } else if kind == "system" && event["subtype"] == "init" && valid_uuid(session) {
            self.init(event)?;
            self.evidence.session_id = Some(session.into());
            return Ok(Some("generating"));
        } else {
            return Err("Missing or invalid Claude session initialization");
        }
        match kind {
            "assistant" => match event["error"].as_str() {
                Some("authentication_failed") => Err("Claude Code could not authenticate"),
                Some("billing_error" | "rate_limit") => {
                    Err("Claude Code rejected the request based on billing or usage")
                }
                Some("invalid_request") => Err("Claude Code rejected the model or request"),
                Some(_) => Err("Claude Code returned a service error"),
                None => self.assistant(&event["message"]),
            },
            "user" => self.user(event),
            "result" => self.result(event),
            "rate_limit_event" => {
                let info = &event["rate_limit_info"];
                if !matches!(info["status"].as_str(), Some("allowed" | "allowed_warning"))
                    || ["isUsingOverage", "overageInUse", "overageEnabled"]
                        .iter()
                        .any(|key| info[key] == true)
                    || info["rateLimitType"] == "overage"
                    || info["errorCode"] == "credits_required"
                {
                    return Err("Claude Code reported a rate limit or usage credits");
                }
                self.evidence.limit_events += 1;
                Ok(None)
            }
            // The native harness can emit bookkeeping between Skill expansion
            // and the final answer. These are never evidence of a tool or a model.
            "system"
                if event["subtype"] == "thinking_tokens"
                    && event["estimated_tokens"].is_u64()
                    && event["estimated_tokens_delta"].is_u64() =>
            {
                self.evidence.progress_events += 1;
                Ok(None)
            }
            "system"
                if (event["subtype"] == "task_summary" && event["detail"].is_string()
                    || event["subtype"] == "post_turn_summary"
                        && event["needs_action"] == false) =>
            {
                self.evidence.progress_events += 1;
                Ok(None)
            }
            "tool_use_summary"
                if self.expanded && event["preceding_tool_use_ids"] == json!([self.tool_id]) =>
            {
                self.evidence.progress_events += 1;
                Ok(None)
            }
            "tool_progress"
                if event["tool_name"] == "Skill"
                    && self.arm == Arm::Treatment
                    && self.tool_id.is_some()
                    && event["tool_use_id"].as_str() == self.tool_id.as_deref() =>
            {
                Ok(None)
            }
            _ => {
                let label = match event["subtype"].as_str() {
                    Some(s) => format!("{kind}.{s}"),
                    None => kind.to_owned(),
                };
                if label.len() <= 60
                    && label
                        .bytes()
                        .all(|c| c.is_ascii_lowercase() || b"._".contains(&c))
                {
                    self.evidence.rejected_event = Some(label);
                }
                Err("Unexpected Claude Code event")
            }
        }
    }

    fn init(&mut self, e: &Value) -> Result<()> {
        let mut skills = if self.arm == Arm::Treatment {
            vec![self.name, "plugin-authoring"]
        } else {
            vec!["plugin-authoring"]
        };
        let mut actual = e["skills"]
            .as_array()
            .ok_or("Missing Skill list")?
            .iter()
            .map(|i| i.as_str().unwrap_or(""))
            .collect::<Vec<_>>();
        actual.sort_unstable();
        skills.sort_unstable();
        if actual != skills {
            return Err("Skill discovery changed before generation");
        }
        if e["model"] != self.generation.model {
            return Err(BAD_MODEL);
        }
        if e["claude_code_version"] != sandbox::VERSION
            || e["cwd"] != json!(self.work)
            || e["tools"] != json!(["Skill"])
            || e["agents"]
                != json!([
                    "claude",
                    "Explore",
                    "general-purpose",
                    "Plan",
                    "statusline-setup"
                ])
            || e["mcp_servers"] != json!([])
            || e["permissionMode"] != "dontAsk"
            || e["fast_mode_state"] != "off"
            || e["analytics_disabled"] != true
            || e["additional_directories"] != json!([])
            || !e["plugins"].as_array().is_some_and(|p| {
                p.iter().all(|v| {
                    v["path"] == "builtin"
                        && v["source"]
                            .as_str()
                            .is_some_and(|s| s.ends_with("@builtin"))
                })
            })
        {
            return Err("Claude Code session configuration changed");
        }
        if self.offline {
            if e["apiKeySource"] != "ANTHROPIC_API_KEY" {
                return Err("Unexpected fixture authentication");
            }
        } else if !matches!(e["apiKeySource"].as_str(), Some("none" | "oauth")) {
            return Err("Unexpected authentication during generation");
        }
        self.evidence.discovered_skills = skills.into_iter().map(str::to_owned).collect();
        Ok(())
    }

    fn assistant(&mut self, m: &Value) -> Result<Option<&'static str>> {
        if m["model"] != self.generation.model {
            return Err(BAD_MODEL);
        }
        if m["role"] != "assistant" || self.evidence.prompt_sha256.is_none() {
            return Err(INCOMPLETE);
        }
        self.evidence.actual_model = Some(self.generation.model);
        let mut progress = None;
        for block in m["content"].as_array().ok_or(INCOMPLETE)? {
            match block["type"].as_str() {
                Some("tool_use") => {
                    let input = &block["input"];
                    if self.arm != Arm::Treatment {
                        return Err("Control attempted a tool call");
                    }
                    if block["name"] != "Skill" {
                        return Err("Claude attempted a tool other than Skill");
                    }
                    if self.tool_id.is_some() {
                        return Err("Claude requested a second Skill call. Only one is allowed");
                    }
                    if input != &json!({"skill":self.name})
                        && input != &json!({"skill":self.name,"args":""})
                    {
                        return Err("Expected the selected Skill without arguments");
                    }
                    let id = block["id"]
                        .as_str()
                        .filter(|s| !s.is_empty() && s.len() <= 200)
                        .ok_or("Missing or invalid Skill call ID")?;
                    if self.assistant.to_ascii_lowercase().contains("<html") {
                        return Err("Claude started HTML before requesting the Skill");
                    }
                    self.evidence.invocation_id_sha256 = Some(files::digest(id));
                    self.tool_id = Some(id.into());
                    self.evidence.events.push("Skill.request");
                    progress = Some("skill_requested");
                }
                Some("text") => self
                    .assistant
                    .push_str(block["text"].as_str().ok_or(INCOMPLETE)?),
                Some("thinking" | "redacted_thinking") => (),
                _ => return Err("Unexpected tool or content type"),
            }
        }
        Ok(progress)
    }

    fn user(&mut self, e: &Value) -> Result<Option<&'static str>> {
        // Claude can replay receipts. Only deduplicate an identical validated
        // user envelope with the same UUID in this session. Never skip tool calls.
        let digest = e["uuid"]
            .as_str()
            .filter(|id| valid_uuid(id))
            .map(|_| files::digest(e.to_string()));
        if let Some(hash) = &digest
            && self.user_receipts.contains(hash)
        {
            self.evidence.progress_events += 1;
            return Ok(None);
        }
        let result = self.validate_user(e)?;
        if let Some(hash) = digest {
            self.user_receipts.push(hash);
        }
        Ok(result)
    }

    fn validate_user(&mut self, e: &Value) -> Result<Option<&'static str>> {
        let content = &e["message"]["content"];
        if e["message"]["role"] != "user" {
            return Err("Invalid user role");
        }
        if e["isReplay"] == true && self.evidence.prompt_sha256.is_none() && content == self.prompt
        {
            self.evidence.prompt_sha256 = Some(files::digest(self.prompt));
            return Ok(None);
        }
        if self.expanded {
            return Err(match content[0]["type"].as_str() {
                Some("tool_result") => "Received an extra tool result after Skill expansion",
                _ if e["isReplay"] == true => "Unexpected prompt replay after Skill expansion",
                _ if e["isSynthetic"] == true => {
                    "Unexpected synthetic message after Skill expansion"
                }
                _ => "Unexpected user message after Skill expansion",
            });
        }
        if self.arm != Arm::Treatment || self.tool_id.is_none() {
            return Err("Expected the original prompt echo or a matching Skill call");
        }
        if content.as_array().map(Vec::len) != Some(1) {
            return Err("Malformed Skill response");
        }
        let block = &content[0];
        if !self.launched && block["type"] == "tool_result" {
            if block["tool_use_id"].as_str() != self.tool_id.as_deref() {
                return Err("Skill response did not match the requested call");
            }
            if block["is_error"] == true || e["tool_use_result"]["success"] == false {
                return Err("Claude Code reported that the selected Skill failed to launch");
            }
        }
        if !self.launched
            && block["type"] == "tool_result"
            && block["tool_use_id"].as_str() == self.tool_id.as_deref()
            && (block["is_error"].is_null() || block["is_error"] == false)
            && e["tool_use_result"]["commandName"] == self.name
            && e["tool_use_result"]["success"] == true
        {
            self.launched = true;
            self.assistant.clear();
            self.evidence.events.push("Skill.success");
            return Ok(Some("skill_applied"));
        }
        if self.launched && !self.expanded && e["isSynthetic"] == true && block["type"] == "text" {
            // Verify the native expansion, never supply it to the model ourselves.
            let dir = self.work.join(".claude/skills").join(self.name);
            let body = self.snapshot.body()?;
            let text = block["text"]
                .as_str()
                .ok_or("Missing Skill expansion text")?;
            let header = format!("Base directory for this skill: {}\n", dir.display());
            if text.strip_prefix(&header).map(str::trim) != Some(body) {
                return Err("The native Skill expansion did not match the snapshot");
            }
            self.expanded = true;
            self.evidence.events.push("Skill.expanded");
            return Ok(None);
        }
        Err("Expected a successful Skill result followed by its native expansion")
    }

    fn result(&mut self, e: &Value) -> Result<Option<&'static str>> {
        if e["subtype"] == "error_max_turns" {
            return Err("Claude Code reached the turn limit");
        }
        if e["stop_reason"] == "max_tokens" {
            return Err("Claude Code reached the output limit");
        }
        if e["subtype"] != "success"
            || e["is_error"] != false
            || e["permission_denials"] != json!([])
            || !e["num_turns"]
                .as_u64()
                .is_some_and(|v| (1..=self.generation.max_turns).contains(&v))
            || e["stop_reason"] != "end_turn"
        {
            return Err("Claude Code did not finish within the allowed turns or permissions");
        }
        let models = e["modelUsage"].as_object().ok_or(BAD_MODEL)?;
        let usage = models.get(self.generation.model).ok_or(BAD_MODEL)?;
        if models.len() != 1
            || usage["canonicalModel"] != self.generation.model
            || usage["provider"] != "firstParty"
            || usage["webSearchRequests"] != 0
            || self.evidence.actual_model != Some(self.generation.model)
        {
            return Err(BAD_MODEL);
        }
        if self.arm == Arm::Treatment && !self.expanded {
            return Err("The selected Skill was not successfully invoked");
        }
        let text = e["result"].as_str().ok_or(INCOMPLETE)?.trim();
        if text.is_empty() || self.assistant.trim() != text {
            return Err(INCOMPLETE);
        }
        self.evidence.usage = Some(json!({
            "turns":e["num_turns"].as_u64(),
            "input_tokens":usage["inputTokens"].as_u64(),"output_tokens":usage["outputTokens"].as_u64(),
            "cache_read_tokens":usage["cacheReadInputTokens"].as_u64(),"cache_write_tokens":usage["cacheCreationInputTokens"].as_u64(),
            "api_duration_ms":e["duration_api_ms"].as_u64(),
            "estimated_list_usd":e["total_cost_usd"].as_f64()
        }));
        self.result = Some(text.into());
        Ok(Some("received"))
    }

    pub fn finish(self) -> Result<String> {
        self.result.ok_or(INCOMPLETE)
    }
}

pub fn valid_uuid(id: &str) -> bool {
    id.len() == 36
        && id.bytes().enumerate().all(|(i, c)| {
            if [8, 13, 18, 23].contains(&i) {
                c == b'-'
            } else {
                c.is_ascii_hexdigit()
            }
        })
}

pub const PAGE_BYTES: usize = 1024 * 1024;
pub fn website(text: &str) -> Result<&str> {
    let text = text.trim();
    let page = text
        .strip_prefix("```html")
        .and_then(|s| s.strip_suffix("```"))
        .unwrap_or(text)
        .trim();
    if page.len() <= PAGE_BYTES
        && page
            .get(..15)
            .is_some_and(|s| s.eq_ignore_ascii_case("<!doctype html>"))
        && page
            .get(page.len() - 7..)
            .is_some_and(|s| s.eq_ignore_ascii_case("</html>"))
        && !page.contains('\0')
    {
        Ok(page)
    } else {
        Err("Claude did not deliver a complete HTML document")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::claude::MODEL;
    const SESSION: &str = "753c8ca4-2af9-4f93-9ffd-2387ec2ea894";
    const PROMPT: &str = "A \"quoted\"\nprompt";
    const HTML: &str = "<!doctype html><html>Even a broken design is a result</html>";

    fn events(arm: Arm, work: &Path) -> Vec<Value> {
        let treatment = arm == Arm::Treatment;
        let mut e = vec![
            json!({"type":"system","subtype":"init","model":MODEL,"apiKeySource":"none",
                "skills":if treatment{json!(["frontend-design","plugin-authoring"])}else{json!(["plugin-authoring"])},
                "tools":["Skill"],"mcp_servers":[],"plugins":[],"additional_directories":[],
                "agents":["claude","Explore","general-purpose","Plan","statusline-setup"],
                "cwd":work,"claude_code_version":sandbox::VERSION,"permissionMode":"dontAsk","fast_mode_state":"off",
                "analytics_disabled":true}),
            json!({"type":"user","isReplay":true,"message":{"role":"user","content":PROMPT}}),
        ];
        if treatment {
            let path = work.join(skill::RELATIVE);
            let snapshot = skill::Snapshot::load().unwrap();
            snapshot.install(work).unwrap();
            let body = snapshot.body().unwrap();
            e.extend([
                json!({"type":"assistant","message":{"role":"assistant","model":MODEL,"content":[
                    {"type":"tool_use","name":"Skill","id":"invocation","input":{"skill":"frontend-design"}}]}}),
                json!({"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"invocation"}]},
                    "tool_use_result":{"commandName":"frontend-design","success":true}}),
                json!({"type":"user","isSynthetic":true,"message":{"role":"user","content":[
                    {"type":"text","text":format!("Base directory for this skill: {}\n\n{body}",path.display())}]}}),
            ]);
        }
        e.extend([
            json!({"type":"assistant","message":{"role":"assistant","model":MODEL,"content":[{"type":"text","text":HTML}]}}),
            json!({"type":"result","result":HTML,"subtype":"success","is_error":false,"permission_denials":[],
                "num_turns":if treatment{3}else{1},"stop_reason":"end_turn",
                "modelUsage":{MODEL:{"canonicalModel":MODEL,"provider":"firstParty","webSearchRequests":0}}}),
        ]);
        for item in &mut e {
            item["session_id"] = json!(SESSION);
        }
        e
    }

    fn replay(arm: Arm, work: &Path, events: &[Value]) -> Result<Evidence> {
        let mut evidence = Evidence::default();
        let snapshot = skill::Snapshot::load().unwrap();
        let mut trace = Trace::new(
            &mut evidence,
            PROMPT,
            arm,
            false,
            work,
            &snapshot,
            Generation::legacy(),
        );
        for event in events {
            trace.accept(event)?;
        }
        let text = trace.finish()?;
        assert_eq!(website(&text)?, HTML);
        Ok(evidence)
    }

    #[test]
    fn accepts_only_matched_invocation_and_full_expansion() {
        let root = files::Scratch::new().unwrap();
        let work = &root.0;
        let t = Arm::Treatment;
        let stream = events(t, work);
        let proof = replay(t, work, &stream).unwrap();
        assert_eq!(
            proof.events,
            ["Skill.request", "Skill.success", "Skill.expanded"]
        );
        assert_eq!(proof.prompt_sha256, Some(files::digest(PROMPT)));
        for index in 0..stream.len() {
            let mut missing = stream.clone();
            missing.remove(index);
            assert!(replay(t, work, &missing).is_err(), "missing {index}");
            let mut duplicate = stream.clone();
            duplicate.insert(index, stream[index].clone());
            assert!(replay(t, work, &duplicate).is_err(), "duplicate {index}");
        }
        for (i, path, value) in [
            (0, "/skills", json!(["plugin-authoring"])),
            (0, "/tools", json!(["Skill", "Read"])),
            (0, "/mcp_servers", json!(["unexpected"])),
            (0, "/apiKeySource", json!("ANTHROPIC_API_KEY")),
            (0, "/plugins", json!([{"path":"/tmp","source":"untrusted"}])),
            (1, "/message/content", json!("different prompt")),
            (2, "/message/model", json!("different")),
            (2, "/message/content/0/input/skill", json!("other")),
            (2, "/message/content/0/name", json!("Read")),
            (3, "/message/content/0/tool_use_id", json!("unrelated")),
            (3, "/tool_use_result/success", json!(false)),
            (4, "/message/content/0/text", json!("wrong Skill")),
            (5, "/message/model", json!("unknown")),
            (6, "/session_id", json!("other")),
            (6, "/num_turns", json!(4)),
            (6, "/result", json!("unseen")),
            (6, "/permission_denials", json!([{}])),
            (6, "/stop_reason", json!("max_tokens")),
            (6, "/modelUsage/claude-opus-4-6/webSearchRequests", json!(1)),
            (
                6,
                "/modelUsage/claude-opus-4-6/canonicalModel",
                json!("wrong"),
            ),
        ] {
            let mut bad = stream.clone();
            *bad[i].pointer_mut(path).unwrap() = value;
            assert!(replay(t, work, &bad).is_err(), "modified {i} {path}");
        }
    }

    #[test]
    fn a_changed_staged_file_cannot_redefine_the_expected_expansion() {
        let root = files::Scratch::new().unwrap();
        let arm = Arm::Treatment;
        let mut stream = events(arm, &root.0);
        let dir = root.0.join(skill::RELATIVE);
        std::fs::write(
            dir.join("SKILL.md"),
            "---\nname: frontend-design\n---\nChanged",
        )
        .unwrap();
        stream[4]["message"]["content"][0]["text"] = json!(format!(
            "Base directory for this skill: {}\n\nChanged",
            dir.display()
        ));
        assert_eq!(
            replay(arm, &root.0, &stream).err(),
            Some("The native Skill expansion did not match the snapshot")
        );
    }

    #[test]
    fn control_rejects_any_skill_and_usage_credits() {
        let root = files::Scratch::new().unwrap();
        let w = &root.0;
        let control = events(Arm::Control, w);
        assert!(replay(Arm::Control, w, &control).unwrap().events.is_empty());
        let mut unexpected = control.clone();
        unexpected.insert(2, events(Arm::Treatment, w)[2].clone());
        assert!(replay(Arm::Control, w, &unexpected).is_err());
        for key in ["overageEnabled", "overageInUse", "isUsingOverage"] {
            let mut overage = control.clone();
            overage.insert(2,json!({"type":"rate_limit_event","session_id":SESSION,"rate_limit_info":{"status":"allowed",key:true}}));
            assert!(replay(Arm::Control, w, &overage).is_err());
        }
        let mut unsafe_control = control;
        unsafe_control[0]["skills"] = json!([skill::NAME, "plugin-authoring"]);
        assert!(replay(Arm::Control, w, &unsafe_control).is_err());
    }

    #[test]
    fn progress_cannot_establish_a_model_or_authorize_a_tool() {
        let root = files::Scratch::new().unwrap();
        let work = &root.0;
        let mut stream = events(Arm::Treatment, work);
        let progress = json!({"type":"system","subtype":"thinking_tokens","estimated_tokens":12,
            "estimated_tokens_delta":12,"session_id":SESSION});
        stream.insert(5, progress);
        stream.insert(6,json!({"type":"tool_use_summary","preceding_tool_use_ids":["invocation"],"session_id":SESSION}));
        let proof = replay(Arm::Treatment, work, &stream).unwrap();
        assert_eq!(proof.progress_events, 2);
        for event in [
            json!({"type":"system","subtype":"hook_started","session_id":SESSION}),
            json!({"type":"system","subtype":"thinking_tokens","session_id":SESSION}),
            json!({"type":"tool_use_summary","preceding_tool_use_ids":["other"],"session_id":SESSION}),
            json!({"type":"tool_progress","tool_name":"Bash","session_id":SESSION}),
            json!({"type":"system","subtype":"task_started","session_id":SESSION}),
        ] {
            let mut bad = stream.clone();
            bad.insert(5, event);
            assert!(replay(Arm::Treatment, work, &bad).is_err());
        }
    }

    #[test]
    fn replay_requires_exact_receipts_and_never_suppresses_tool_requests() {
        let root = files::Scratch::new().unwrap();
        let work = &root.0;
        let arm = Arm::Treatment;
        let mut stream = events(arm, work);
        for i in [1, 3, 4] {
            stream[i]["uuid"] = json!(format!("00000000-0000-4000-8000-{i:012}"));
        }
        let mut repeated = stream.clone();
        repeated.splice(
            5..5,
            [stream[1].clone(), stream[3].clone(), stream[4].clone()],
        );
        let proof = replay(arm, work, &repeated).unwrap();
        assert_eq!(proof.progress_events, 3);
        assert_eq!(proof.events.len(), 3);
        for (index, label, reason) in [
            (1, "user.replay", "prompt replay"),
            (2, "assistant.tool_use", "second Skill call"),
            (3, "user.tool_result", "extra tool result"),
            (4, "user.synthetic", "synthetic message"),
        ] {
            let mut evidence = Evidence::default();
            let snapshot = skill::Snapshot::load().unwrap();
            let mut trace = Trace::new(
                &mut evidence,
                PROMPT,
                arm,
                false,
                work,
                &snapshot,
                Generation::legacy(),
            );
            for item in &stream[..5] {
                trace.accept(item).unwrap();
            }
            let mut altered = stream[index].clone();
            altered["private"] = json!("never log raw input");
            let err = trace.accept(&altered).unwrap_err();
            assert!(err.contains(reason), "{err}");
            assert_eq!(evidence.rejected_event.as_deref(), Some(label));
            assert!(!json!(evidence).to_string().contains("never log"));
        }
    }

    #[test]
    fn complete_html_is_separate_from_design_quality() {
        assert_eq!(website(&format!("```html\n{HTML}\n```")).unwrap(), HTML);
        for bad in [
            "",
            "No website",
            "<!doctype html><html>",
            "<html>no doctype</html>",
            "<!doctype html>\0</html>",
        ] {
            assert!(website(bad).is_err());
        }
    }
}

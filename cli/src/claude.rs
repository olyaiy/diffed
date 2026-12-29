//! Adapter for the installed CLI's stream-json control channel.
use crate::generation::Generation;
use crate::{
    Result, files,
    process::Process,
    sandbox::{self, Workspace},
    skill::{self, Snapshot},
    transport::Endpoint,
};
use serde_json::{Value, json};
use std::{
    path::Path,
    process::Command,
    time::{Duration, Instant},
};

pub const MODEL: &str = "claude-opus-4-6";
pub fn intervention(name: &str) -> String {
    format!(
        "Before designing, call the Skill tool exactly once with skill {name} and no arguments. Follow its guidance."
    )
}

pub fn settings() -> Value {
    json!({"disableAllHooks":true,"disableSkillShellExecution":true,"disableClaudeAiConnectors":true,
        "disableWorkflows":true,"fastMode":false})
}

fn clean(cmd: &mut Command, generation: Generation) {
    for key in [
        "CLAUDE_CODE_DISABLE_BUNDLED_SKILLS",
        "CLAUDE_CODE_DISABLE_AUTO_MEMORY",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC",
        "DISABLE_DOCTOR_COMMAND",
        "DISABLE_EXTRA_USAGE_COMMAND",
        "DISABLE_UPDATES",
        "CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY",
        "CLAUDE_CODE_DISABLE_FEATURE_FLAGS",
    ] {
        cmd.env(key, "1");
    }
    cmd.env("ENABLE_CLAUDEAI_MCP_SERVERS", "false")
        .env("CLAUDE_CODE_MAX_RETRIES", "0")
        .env(
            "CLAUDE_CODE_MAX_OUTPUT_TOKENS",
            generation.max_output_tokens.to_string(),
        );
}

pub fn authenticate(bin: &Path) -> Result<()> {
    const LOGIN: &str =
        "Run claude auth login with Claude Max using the default profile, then retry diffed check";
    let w = Workspace::new(None)?;
    let mut cmd = w.command(bin, true, None)?;
    clean(&mut cmd, Generation::default());
    // This status command has no user prompt, cannot reach a network and loads no customization.
    cmd.env("CLAUDE_CODE_SAFE_MODE", "1")
        .args(["auth", "status", "--json"]);
    let bytes = Process::output(&mut cmd).map_err(|e| crate::process::failure(e, LOGIN))?;
    let status: Value = serde_json::from_slice(&bytes).map_err(|_| LOGIN)?;
    if status["loggedIn"] != true
        || status["authMethod"] != "claude.ai"
        || status["apiProvider"] != "firstParty"
        || status["subscriptionType"] != "max"
        || !status["apiKeySource"].is_null()
    {
        return Err(LOGIN);
    }
    Ok(())
}

pub struct Session {
    pub process: Process,
    pub workspace: Workspace,
    _endpoint: Endpoint,
    pub treatment: bool,
    pub generation: Generation,
    pub name: String,
}

impl Session {
    pub fn prepare(
        bin: &Path,
        snapshot: &Snapshot,
        generation: Generation,
        treatment: bool,
        endpoint: Endpoint,
        fixture_key: Option<&str>,
    ) -> Result<Self> {
        Self::launch(
            bin,
            treatment.then_some(snapshot),
            endpoint,
            fixture_key,
            false,
            &snapshot.name,
            generation,
        )
    }

    fn launch(
        bin: &Path,
        skill: Option<&Snapshot>,
        endpoint: Endpoint,
        fixture_key: Option<&str>,
        meter: bool,
        name: &str,
        generation: Generation,
    ) -> Result<Self> {
        let treatment = skill.is_some();
        let native = fixture_key.is_none();
        let workspace = Workspace::new(skill)?;
        workspace.verify(native, endpoint.port)?;
        let mut cmd = workspace.command(bin, native, Some(endpoint.port))?;
        clean(&mut cmd, generation);
        if meter {
            // The CLI skips even an explicit get_usage with the umbrella switch on.
            // This separate, prompt-free process has no Skill and no user settings.
            cmd.env_remove("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC")
                .env("DISABLE_TELEMETRY", "1")
                .env("DISABLE_ERROR_REPORTING", "1")
                .env("DISABLE_AUTOUPDATER", "1");
        }
        match fixture_key {
            None => {
                cmd.env("HTTPS_PROXY", endpoint.url());
            }
            Some(key) => {
                cmd.env("ANTHROPIC_BASE_URL", endpoint.url())
                    .env("ANTHROPIC_API_KEY", key);
            }
        }
        let base = generation.system();
        let system = if treatment {
            format!("{base}\n{}", intervention(name))
        } else {
            base
        };
        cmd.args([
            "-p",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--verbose",
            "--replay-user-messages",
            "--no-session-persistence",
            "--system-prompt-snapshot",
            "off",
            "--setting-sources",
            "project",
            "--strict-mcp-config",
            "--no-chrome",
            "--include-hook-events",
            "--prompt-suggestions",
            "false",
            "--model",
            generation.model,
            "--effort",
            generation.effort,
            "--tools",
            "Skill",
            "--allowedTools",
            &format!("Skill({name})"),
            "--disallowedTools",
            "Skill(plugin-authoring)",
            "--permission-mode",
            "dontAsk",
            "--permission-prompts",
            "none",
            "--max-turns",
            &generation.max_turns.to_string(),
            "--system-prompt",
            &system,
            "--settings",
            &settings().to_string(),
        ]);
        let process = Process::spawn(&mut cmd)?;
        let mut session = Self {
            process,
            workspace,
            _endpoint: endpoint,
            treatment,
            generation,
            name: name.into(),
        };
        session.initialize(native)?;
        Ok(session)
    }

    fn request(&mut self, req: Value, end: Instant) -> Result<Value> {
        let id = files::nonce()?;
        self.process
            .send(json!({"type":"control_request","request_id":id,"request":req}))?;
        let response = loop {
            let event = self
                .process
                .next(end)?
                .ok_or("Claude Code closed its control channel")?;
            if event["type"] == "system" && event["subtype"] == "ui_invalidate" {
                continue;
            }
            break event;
        };
        if response["type"] != "control_response"
            || response["response"]["request_id"] != id
            || response["response"]["subtype"] != "success"
        {
            return Err("Claude Code rejected a preflight check");
        }
        Ok(response["response"]["response"].clone())
    }

    fn initialize(&mut self, native: bool) -> Result<()> {
        let end = Instant::now() + Duration::from_secs(30);
        let init = self.request(json!({"subtype":"initialize"}), end)?;
        if init["claude_code_version"] != sandbox::VERSION {
            return Err("Expected Claude Code 2.1.358");
        }
        let commands = init["commands"].as_array().ok_or("Missing command list")?;
        let mut expected = vec![
            "__remote-workflow",
            "agents",
            "auto-mode-setup",
            "autocompact",
            "clear",
            "color",
            "compact",
            "config",
            "context",
            "effort",
            "fast",
            "focus",
            "goal",
            "heapdump",
            "init",
            "insights",
            "list-agents",
            "mcp",
            "model",
            "output-style",
            "plugin-authoring",
            "recap",
            "reload-plugins",
            "reload-skills",
            "rename",
            "security-review",
            "team-onboarding",
            "usage",
            "workflow-launch-exec",
        ];
        if self.treatment {
            expected.push(&self.name);
        }
        expected.sort_unstable();
        let mut actual = commands
            .iter()
            .filter_map(|v| v["name"].as_str())
            .collect::<Vec<_>>();
        actual.sort_unstable();
        if actual != expected || actual.len() != commands.len() {
            return Err("Unexpected commands in the Claude Code project");
        }
        let agents = init["agents"]
            .as_array()
            .ok_or("Missing built-in agent list")?;
        let names: Vec<_> = agents.iter().map(|a| &a["name"]).collect();
        if names
            != [
                "claude",
                "Explore",
                "general-purpose",
                "Plan",
                "statusline-setup",
            ]
        {
            return Err("Unexpected agents in the Claude Code project");
        }
        let account = &init["account"];
        if account["apiProvider"] != "firstParty"
            || if native {
                account["subscriptionType"] != "Claude Max"
                    || !account["apiKeySource"].is_null()
                    || !account["tokenSource"].is_null()
            } else {
                account["apiKeySource"] != "ANTHROPIC_API_KEY"
                    || !account["subscriptionType"].is_null()
            }
        {
            return Err("Unexpected Claude Code authentication source");
        }
        if init["current_permission_mode"] != "dontAsk"
            || init["fast_mode_state"] != "off"
            || init["analytics_disabled"] != true
        {
            return Err("Unexpected Claude Code session settings");
        }
        let applied = self.request(json!({"subtype":"get_settings"}), end)?;
        if applied["effective"] != settings()
            || applied["sources"][0]["source"] != "flagSettings"
            || applied["sources"].as_array().map(Vec::len) != Some(1)
        {
            return Err("Unexpected settings source or policy");
        }
        let mcp = self.request(json!({"subtype":"mcp_status"}), end)?;
        if mcp["mcpServers"] != json!([]) {
            return Err("Unexpected MCP server");
        }
        let hooks = self.request(json!({"subtype":"get_hooks_listing"}), end)?;
        if hooks["hooks"] != json!([])
            || hooks["policy"]["allDisabled"] != true
            || hooks["policy"]["policyHookCount"] != 0
            || hooks["policy"]["policyUnreadable"] == true
        {
            return Err("Unverified hooks policy");
        }
        let context = self.request(
            json!({"subtype":"get_context_usage","detail":"summary"}),
            end,
        )?;
        if context["model"] != self.generation.model
            || context["memoryFiles"] != json!([])
            || context["mcpTools"] != json!([])
        {
            return Err("Unexpected model, memory or MCP tools");
        }
        let skills = &context["skills"];
        let list = skills["skillFrontmatter"]
            .as_array()
            .ok_or("Missing Skill provenance")?;
        let path = self
            .workspace
            .work
            .join(".claude/skills")
            .join(&self.name)
            .join("SKILL.md");
        if list.len() != 1 + usize::from(self.treatment)
            || skills["totalSkills"] != list.len()
            || skills["includedSkills"] != list.len()
            || list
                .iter()
                .filter(|s| s["name"] == "plugin-authoring" && s["source"] == "built-in")
                .count()
                != 1
            || (self.treatment
                && !list.iter().any(|s| {
                    s["name"] == self.name
                        && s["source"] == "projectSettings"
                        && s["path"] == json!(path)
                }))
        {
            return Err("Unexpected or missing project Skill");
        }
        Ok(())
    }

    fn usage_report(&mut self) -> Result<Value> {
        self.request(
            json!({"subtype":"get_usage","skip_behaviors":true}),
            Instant::now() + Duration::from_secs(20),
        )
    }

    pub fn confirm_plan(&mut self) -> Result<()> {
        // Recheck the actual generation process. Nonessential traffic stays disabled
        // in this process so it will not fetch rate limits or scan history.
        let status = self.usage_report()?;
        if status["subscription_type"] != "max"
            || status["rate_limits_available"] != true
            || status["session"]["total_cost_usd"].as_f64() != Some(0.0)
        {
            return Err("Claude Code could not re-confirm native Max sign-in. No prompt sent");
        }
        Ok(())
    }

    pub fn included_usage(bin: &Path) -> Result<()> {
        // A just-started CLI can return fresh limits with a null subscription type.
        // Only retry this read-only query, in a new validated process. A positive
        // credit flag, non-Max plan or absent meter must stop the run immediately.
        for attempt in 0..2 {
            let mut meter = Self::launch(
                bin,
                None,
                Endpoint::native()?,
                None,
                true,
                skill::NAME,
                Generation::default(),
            )?;
            // Allow asynchronous native account initialization to finish before
            // querying the plan. The CLI starts responding to control messages first.
            let end = Instant::now() + Duration::from_secs(3);
            for _ in 0..10 {
                crate::process::check(end)?;
                std::thread::sleep(Duration::from_millis(100));
            }
            let usage = meter.usage_report()?;
            if attempt == 0 && usage["subscription_type"].is_null() && verify_limits(&usage).is_ok()
            {
                continue;
            }
            return verify_usage(&usage);
        }
        unreachable!()
    }
}

fn verify_usage(usage: &Value) -> Result<()> {
    if usage["subscription_type"] != "max" {
        return Err("Claude's usage report could not confirm the Max plan. No prompt sent");
    }
    verify_limits(usage)
}

fn verify_limits(usage: &Value) -> Result<()> {
    const UNKNOWN: &str = "Could not verify included Claude Max usage. No prompt sent";
    let limits = &usage["rate_limits"];
    if usage["rate_limits_available"] != true
        || !limits.is_object()
        || usage["session"]["total_cost_usd"].as_f64() != Some(0.0)
    {
        return Err(UNKNOWN);
    }
    match limits["extra_usage"]["is_enabled"].as_bool() {
        Some(false) => (),
        Some(true) => return Err("Claude usage credits are enabled. No prompt sent"),
        None => return Err("Could not confirm that Claude usage credits are off. No prompt sent"),
    }
    // The fresh server rows are absent in cached or failed replies.
    let rows = limits["limits"].as_array().ok_or(UNKNOWN)?;
    for kind in ["session", "weekly_all"] {
        if !rows.iter().any(|r| r["kind"] == kind) {
            return Err(UNKNOWN);
        }
    }
    for row in rows {
        if !row["percent"]
            .as_f64()
            .is_some_and(|x| (0.0..100.0).contains(&x))
            || row["severity"] != "normal"
        {
            return Err("Claude reports limited included usage. No prompt sent");
        }
    }
    for window in [
        "five_hour",
        "seven_day",
        "seven_day_opus",
        "seven_day_oauth_apps",
    ] {
        if window.starts_with("seven_day_") && limits[window].is_null() {
            continue;
        }
        let used = limits[window]["utilization"].as_f64().ok_or(UNKNOWN)?;
        if !(0.0..100.0).contains(&used) {
            return Err("Included Claude usage is exhausted. No prompt sent");
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn metered() -> Value {
        json!({"subscription_type":"max","rate_limits_available":true,
            "session":{"total_cost_usd":0},
            "rate_limits":{"extra_usage":{"is_enabled":false},"five_hour":{"utilization":21},
                "seven_day":{"utilization":25},"seven_day_opus":null,
                "limits":[{"kind":"session","percent":21,"severity":"normal"},
                          {"kind":"weekly_all","percent":25,"severity":"normal"}]}})
    }

    #[test]
    fn usage_requires_fresh_plan_data_and_disabled_credits() {
        assert!(verify_usage(&metered()).is_ok());
        for (path, value) in [
            ("/subscription_type", json!("pro")),
            ("/session/total_cost_usd", json!(0.01)),
            ("/rate_limits_available", json!(false)),
            ("/rate_limits", Value::Null),
            ("/rate_limits/limits", Value::Null),
            ("/rate_limits/limits", json!([])),
            ("/rate_limits/extra_usage", Value::Null),
            ("/rate_limits/extra_usage/is_enabled", json!(true)),
            ("/rate_limits/extra_usage/is_enabled", json!("false")),
            ("/rate_limits/five_hour/utilization", json!(100)),
            ("/rate_limits/seven_day/utilization", Value::Null),
            ("/rate_limits/seven_day_opus", json!({"utilization":100})),
            ("/rate_limits/limits/0/percent", json!(100)),
            ("/rate_limits/limits/1/severity", json!("warning")),
        ] {
            let mut bad = metered();
            *bad.pointer_mut(path).unwrap() = value;
            assert!(verify_usage(&bad).is_err(), "{path}");
        }
    }

    #[test]
    fn no_key_or_user_context_in_native_environment() {
        let work = Workspace::new(None).unwrap();
        let mut cmd = work
            .command(Path::new("/usr/bin/true"), true, Some(31731))
            .unwrap();
        clean(&mut cmd, Generation::default());
        let keys: Vec<_> = cmd.get_envs().map(|(k, _)| k.to_string_lossy()).collect();
        assert!(
            keys.iter()
                .all(|k| !k.starts_with("ANTHROPIC_") && !k.contains("TOKEN")
                    || k == "CLAUDE_CODE_MAX_OUTPUT_TOKENS")
        );
        assert!(
            !keys
                .iter()
                .any(|k| k.contains("KEY") || k.contains("PROXY"))
        );
    }
}

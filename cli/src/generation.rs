//! One validated configuration shared by both workers and copied into every attempt.
use crate::Result;
use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
pub struct Generation {
    pub model: &'static str,
    pub effort: &'static str,
    pub timeout_seconds: Option<u64>,
    pub max_turns: u64,
    pub max_output_tokens: u64,
    pub javascript: bool,
}

impl Default for Generation {
    fn default() -> Self {
        Self {
            model: crate::claude::MODEL,
            effort: "medium",
            timeout_seconds: None,
            max_turns: 50,
            max_output_tokens: 64000,
            javascript: true,
        }
    }
}
impl Generation {
    pub fn legacy() -> Self {
        Self {
            timeout_seconds: Some(240),
            max_turns: 3,
            max_output_tokens: 12288,
            javascript: false,
            ..Self::default()
        }
    }

    pub fn set(&mut self, flag: &str, value: &str) -> Result<()> {
        match flag {
            "--model" => {
                self.model = match value {
                    crate::claude::MODEL => crate::claude::MODEL,
                    "claude-sonnet-4-6" => "claude-sonnet-4-6",
                    _ => return Err("Use claude-opus-4-6 or claude-sonnet-4-6"),
                }
            }
            "--effort" => {
                self.effort = match value {
                    "low" => "low",
                    "medium" => "medium",
                    "high" => "high",
                    _ => return Err("Use low, medium or high effort"),
                }
            }
            "--timeout" => {
                self.timeout_seconds = Some(
                    value
                        .parse()
                        .ok()
                        .filter(|v| (1..=7200).contains(v))
                        .ok_or("Use --timeout 1–7200 seconds")?,
                )
            }
            "--max-turns" => {
                self.max_turns =
                    value.parse().ok().filter(|v| (3..=64).contains(v)).ok_or(
                        "Use --max-turns 3–64. Skill invocation needs at least three turns",
                    )?
            }
            "--max-output-tokens" => {
                self.max_output_tokens = value
                    .parse()
                    .ok()
                    .filter(|v| (1024..=64000).contains(v))
                    .ok_or("Use --max-output-tokens 1024–64000")?
            }
            "--javascript" => self.javascript = true,
            "--no-javascript" => self.javascript = false,
            _ => return Err("Unknown generation setting"),
        }
        Ok(())
    }

    pub fn from_record(v: &Value) -> Result<Self> {
        let mut g = Self::default();
        for (key, flag) in [
            ("model", "--model"),
            ("effort", "--effort"),
            ("max_turns", "--max-turns"),
            ("max_output_tokens", "--max-output-tokens"),
        ] {
            let value = &v[key];
            g.set(flag, value.as_str().unwrap_or(&value.to_string()))?;
        }
        if !v["timeout_seconds"].is_null() {
            g.set("--timeout", &v["timeout_seconds"].to_string())?;
        }
        g.javascript = v["javascript"]
            .as_bool()
            .ok_or("Missing JavaScript setting")?;
        Ok(g)
    }

    pub fn system(self) -> String {
        let preview = if self.javascript {
            "Use inline JavaScript for working interactions where useful. Keep all state in memory. Handle forms locally without submitting or navigating. No external scripts, storage, eval or network access."
        } else {
            "The preview blocks JavaScript and form submissions. Keep all content visible and use native HTML and CSS for any interactive states."
        };
        format!(
            "Design and build the website described by the user. Make all decisions yourself. Deliver one complete, responsive, self-contained HTML document. Put all CSS inline. {preview} Do not request real personal information. Use system fonts and inline artwork. No external requests, imports, links to external sites, or remote assets. Do not write files. Your final response must contain only the HTML, starting with <!doctype html> and ending with </html>. No Markdown or commentary."
        )
    }
}

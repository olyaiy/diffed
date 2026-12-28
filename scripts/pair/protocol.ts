import { createHash, randomUUID } from "node:crypto";
import { readSkillFolder } from "../lib/skill-folder";
import { scanSkillFiles } from "../../src/lib/skills/scan";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";

export const sha = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");
export const skill = {
  name: "frontend-design",
  repo: "anthropics/skills",
  path: "skills/frontend-design",
  commit: "41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f",
  hashes: {
    "LICENSE.txt":
      "0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594",
    "SKILL.md":
      "d91970639e9f5c37682ac7ab60094d35f1c7c1f38d731bd56396563aee10c1d3",
  },
};
export function snapshot(dir: string) {
  const { files, links } = readSkillFolder(dir);
  if (
    links.length ||
    files.length !== 2 ||
    scanSkillFiles(files).length ||
    files.some(
      (f) =>
        sha(Buffer.from(f.bytes)) !==
        skill.hashes[f.path as keyof typeof skill.hashes],
    )
  )
    throw Error("Expected reviewed two-file frontend-design snapshot");
  return files;
}
export const settings = {
  model: "claude-opus-4-6",
  thinking: "disabled" as const,
  permissionMode: "dontAsk" as const,
  maxTurns: 3,
  maxCalls: 2,
  maxBudgetUsd: 1,
  timeoutMs: 180000,
  maxOutput: 8192,
  maxInput: 40000,
  tools: ["Skill"],
  system:
    "Return only a complete HTML document beginning with <!doctype html> and ending with </html>. No Markdown. Do not use external resources.",
  viewports: {
    desktop: { width: 1440, height: 900 },
    phone: { width: 390, height: 844 },
  },
};
export const brief =
  "Build a responsive landing page for Hookbench, a local webhook replay CLI for developers. Show the install command npm i -g hookbench and a terminal example with hookbench replay evt_42. Include a visible button named Replay event that changes a visible status from Ready to 200 OK when clicked. Deliver one self-contained HTML file with inline CSS and JavaScript.";
export type Arm = "control" | "treatment";
export function attempt(arm: Arm) {
  return {
    id: randomUUID(),
    arm,
    prompt: brief,
    promptHash: sha(brief),
    settings,
    skills: arm === "control" ? [] : [skill.name],
    instruction:
      arm === "control"
        ? ""
        : "Before designing, call the Skill tool once with skill frontend-design and follow its guidance.",
    requests: 0,
    session: "",
    models: [] as string[],
    events: [] as string[],
    issues: [] as string[],
    usage: null as null | Record<string, number | null>,
    hashes: {} as Record<string, string>,
    checks: {} as Record<string, unknown>,
    started: "",
    elapsedMs: 0,
    status: "scheduled",
  };
}
export type Attempt = ReturnType<typeof attempt>;
export function trace(a: Attempt) {
  let pending = "",
    html = "",
    done = false;
  return {
    accept(m: SDKMessage) {
      if (m.type === "system" && m.subtype === "init") {
        if (
          a.session ||
          !m.session_id ||
          m.model !== settings.model ||
          m.skills
            .filter((s) => !["doctor", "plugin-authoring"].includes(s))
            .join() !== a.skills.join() ||
          m.tools.join() !== "Skill" ||
          m.mcp_servers.length
        )
          a.issues.push("init-mismatch");
        a.session = /^[a-f0-9-]{36}$/i.test(m.session_id) ? m.session_id : "";
      }
      if (m.session_id !== a.session) a.issues.push("session-mismatch");
      if (m.type === "assistant") {
        if (!a.models.includes(m.message.model))
          a.models.push(
            /^claude-[a-z0-9.-]+$/.test(m.message.model)
              ? m.message.model
              : "unknown",
          );
        for (const b of m.message.content) {
          if (b.type === "tool_use") {
            if (
              a.arm !== "treatment" ||
              b.name !== "Skill" ||
              (b.input as { skill?: string }).skill !== skill.name ||
              a.events.length
            ) {
              a.issues.push("unexpected-tool");
              continue;
            }
            pending = b.id;
            a.events.push("Skill.request");
          }
          if (b.type === "text") html += b.text;
        }
      }
      if (m.type === "user" && Array.isArray(m.message.content))
        for (const b of m.message.content) {
          if (b.type === "tool_result") {
            if (!pending || b.tool_use_id !== pending || b.is_error)
              a.issues.push("tool-failure");
            else a.events.push("Skill.success");
            pending = "";
            html = "";
          }
        }
      if (m.type === "result") {
        done = true;
        const u = m.usage;
        a.usage = {
          input: u.input_tokens,
          output: u.output_tokens,
          cacheRead: u.cache_read_input_tokens,
          cacheWrite: u.cache_creation_input_tokens,
          estimatedUsd: m.total_cost_usd,
          turns: m.num_turns,
        };
        if (
          m.subtype !== "success" ||
          m.is_error ||
          m.num_turns > settings.maxTurns ||
          m.total_cost_usd > settings.maxBudgetUsd ||
          m.permission_denials.length
        )
          a.issues.push(m.subtype === "success" ? "result-error" : m.subtype);
        else html = m.result.trim();
      }
    },
    finish() {
      if (!done || !a.session) a.issues.push("incomplete");
      if (a.models.length !== 1 || a.models[0] !== settings.model)
        a.issues.push("model-mismatch");
      if (
        a.events.join() !==
        (a.arm === "control" ? "" : "Skill.request,Skill.success")
      )
        a.issues.push("invocation-mismatch");
      if (
        !/^<!doctype html>[\s\S]*<\/html>$/i.test(html) ||
        Buffer.byteLength(html) > 100000
      ) {
        a.issues.push("invalid-html");
        return "";
      }
      return html;
    },
  };
}
export function validPair(rows: Attempt[]) {
  return (
    rows.length === 2 &&
    rows[0].arm !== rows[1].arm &&
    rows[0].session !== rows[1].session &&
    rows.every(
      (a) =>
        a.session &&
        a.skills.join() === attempt(a.arm).skills.join() &&
        a.status === "ok" &&
        !a.issues.length &&
        a.prompt === brief &&
        sha(a.prompt) === a.promptHash &&
        JSON.stringify(a.settings) === JSON.stringify(settings) &&
        a.instruction === attempt(a.arm).instruction &&
        a.events.join() ===
          (a.arm === "control" ? "" : "Skill.request,Skill.success") &&
        a.models.join() === settings.model,
    )
  );
}

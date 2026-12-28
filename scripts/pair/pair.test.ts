import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { attempt, trace, validPair, sha, settings, type Arm } from "./protocol";
import { sample } from "./fixture";
import { fresh, probe, profile, sandbox } from "./isolate";
import { gateway } from "./gateway";

function replay(arm: Arm, invoke = arm === "treatment", failed = false) {
  const a = attempt(arm),
    session_id = randomUUID(),
    log = trace(a);
  function emit(event: object) {
    log.accept({ ...event, session_id } as SDKMessage);
  }
  const model = settings.model;
  emit({
    type: "system",
    subtype: "init",
    model,
    skills: a.skills,
    tools: ["Skill"],
    mcp_servers: [],
  });
  if (invoke) {
    emit({
      type: "assistant",
      message: {
        model,
        content: [
          {
            type: "tool_use",
            name: "Skill",
            input: { skill: "frontend-design" },
            id: "id",
          },
        ],
      },
    });
    emit({
      type: "user",
      message: {
        content: [{ type: "tool_result", tool_use_id: "id", is_error: failed }],
      },
    });
  }
  emit({
    type: "assistant",
    message: { model, content: [{ type: "text", text: sample }] },
  });
  emit({
    type: "result",
    subtype: "success",
    result: sample,
    usage: { input_tokens: 20, output_tokens: 30 },
    num_turns: 1,
    total_cost_usd: 0.01,
    permission_denials: [],
  });
  assert.equal(log.finish(), sample);
  a.status = a.issues.length ? "failed" : "ok";
  return a;
}
test("replay accepts matched traces and rejects changed prompts even if rehashed", () => {
  const rows = [replay("treatment"), replay("control")];
  assert.ok(validPair(rows));
  rows[0].prompt += "!";
  rows[0].promptHash = sha(rows[0].prompt);
  assert.ok(!validPair(rows));
});
test("missed, failed or control invocation invalidates the attempt", () => {
  assert.ok(replay("treatment", false).issues.includes("invocation-mismatch"));
  assert.ok(replay("treatment", true, true).issues.includes("tool-failure"));
  assert.ok(replay("control", true).issues.includes("unexpected-tool"));
});
test("reject model drift and session reuse", () => {
  const a = replay("control"),
    b = replay("treatment");
  b.models = ["different"];
  assert.ok(!validPair([a, b]));
  b.models = a.models;
  b.session = a.session;
  assert.ok(!validPair([a, b]));
});
test("gateway blocks unauthorized traffic and a third generation", async () => {
  let count = 0;
  const a = attempt("control");
  const proxy = await gateway(
    async () => {
      count++;
      return new Response("ok");
    },
    new AbortController().signal,
    a,
  );
  try {
    const post = (key: string) =>
      fetch("http://127.0.0.1:" + proxy.port + "/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key },
        body: JSON.stringify({
          model: settings.model,
          stream: true,
          tools: [{ name: "Skill" }],
          messages: [{ role: "user", content: a.prompt }],
        }),
      });
    assert.equal((await post("wrong")).status, 400);
    for (let i = 0; i < 3; i++)
      assert.equal((await post(proxy.token)).status, i === 2 ? 400 : 200);
    assert.equal(count, 2);
  } finally {
    proxy.close();
  }
});
test(
  "both sandbox profiles deny unrelated file and loopback access",
  { skip: process.platform !== "darwin" },
  async () => {
    await fresh(async (dir) => {
      for (const port of [undefined, 54321]) {
        const policy = profile(dir, "/bin/cat", port);
        probe(policy);
        const p = spawnSync(
          sandbox,
          ["-p", policy, "/usr/bin/nc", "-vz", "127.0.0.1", "54322"],
          { env: { NODE_ENV: "test" }, timeout: 2000 },
        );
        assert.match(p.stderr.toString(), /Operation not permitted/);
      }
    });
  },
);

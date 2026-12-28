import { mkdirSync, writeFileSync, readFileSync, renameSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { attempt, settings, skill, snapshot, validPair, sha } from "./protocol";
import { fresh } from "./isolate";
import { fixture, sample } from "./fixture";
import { generate } from "./generate";
import { anthropic } from "./gateway";
import { render } from "./render";

async function main() {
  const { values } = parseArgs({
    options: {
      live: { type: "boolean" },
      skill: { type: "string" },
      "budget-usd": { type: "string" },
    },
  });
  const live = !!values.live;
  if (process.platform !== "darwin" || process.arch !== "arm64")
    throw Error("Requires Apple Silicon macOS");
  if (live && (!process.env.ANTHROPIC_API_KEY || values["budget-usd"] !== "2"))
    throw Error("Live requires ANTHROPIC_API_KEY and --budget-usd 2");
  const files = snapshot(
    values.skill ??
      join(homedir(), "diffed-runs/shootout/skills/frontend-design"),
  );
  if (live) {
    const check = attempt("control");
    await fresh((dir) => render(check, sample, dir));
    if (check.issues.length) throw Error("Renderer preflight failed");
  }
  const attempts = [attempt("control"), attempt("treatment")];
  if (randomInt(2)) attempts.reverse();
  const pair = randomUUID();
  const root = join(".pairs", pair);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const sdk = JSON.parse(
    readFileSync(
      join(
        dirname(require.resolve("@anthropic-ai/claude-agent-sdk")),
        "package.json",
      ),
      "utf8",
    ),
  ).version;
  const manifest = {
    version: 1,
    study: "hookbench-smoke-v1",
    pair,
    mode: live ? "live" : "offline-fixture",
    intervention: "explicit-native-request",
    node: process.version,
    sdk,
    playwright: JSON.parse(
      readFileSync(require.resolve("playwright/package.json"), "utf8"),
    ).version,
    skill,
    settings,
    attempts,
    status: "running",
  };
  function save() {
    writeFileSync(join(root, "pending"), JSON.stringify(manifest, null, 2));
    renameSync(join(root, "pending"), join(root, "manifest.json"));
  }
  console.log(join(root, "manifest.json"));
  save();
  for (const a of attempts) {
    const out = join(root, a.arm);
    mkdirSync(out);
    a.started = new Date().toISOString();
    a.status = "running";
    save();
    const start = Date.now();
    try {
      const html = await generate(
        a,
        files,
        live
          ? anthropic(process.env.ANTHROPIC_API_KEY!)
          : fixture(a.arm === "treatment"),
      );
      a.elapsedMs = Date.now() - start;
      if (html) {
        writeFileSync(join(out, "index.html"), html);
        a.hashes["index.html"] = sha(html);
        await render(a, html, out);
      }
    } catch {
      a.issues.push(a.elapsedMs ? "render-error" : "generation-error");
    }
    a.elapsedMs ||= Date.now() - start;
    a.status = a.issues.length ? "failed" : "ok";
    console.log(a.arm, a.status, a.issues);
    save();
  }
  manifest.status = validPair(attempts) ? "ok" : "failed";
  save();
  if (manifest.status === "failed") process.exitCode = 1;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

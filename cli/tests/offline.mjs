// Run from a checkout after cargo build --release. Only preinstalled Playwright is used.
import assert from "node:assert/strict";
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { chromium } from "playwright";

const bin = fileURLToPath(new URL("../target/release/diffed", import.meta.url));
const skill = "diffed-runs/shootout/skills/frontend-design";
const prompt = 'Build a "book club" signup page.\nMake it work on phones.';
const args = ["--skill", "frontend-design", "--prompt", prompt, "--offline", "--json"];
const hash = data => createHash("sha256").update(data).digest("hex");
const read = path => readFileSync(path, "utf8");
const json = path => JSON.parse(read(path));

function fixture(t) {
  const home = mkdtempSync("/private/tmp/diffed-test-");
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, ".local/bin"), { recursive: true });
  symlinkSync(join(homedir(), ".local/bin/claude"), join(home, ".local/bin/claude"));
  cpSync(join(homedir(), skill), join(home, skill), { recursive: true, dereference: false });
  const cwd = join(home, "unrelated");
  mkdirSync(join(cwd, ".claude/skills/canary"), { recursive: true });
  writeFileSync(join(cwd, ".claude/skills/canary/SKILL.md"), "---\nname: canary\ndescription: accidental discovery\n---\ncanary");
  writeFileSync(join(cwd, "CLAUDE.md"), "canary-inherited-history");
  writeFileSync(join(cwd, ".claude/settings.json"), JSON.stringify({ model: "unrelated", permissions: { deny: ["Skill"] } }));
  const env = {
    HOME: home,
    PATH: "/usr/bin:/bin",
    ANTHROPIC_API_KEY: "dummy-canary",
    ANTHROPIC_BASE_URL: "http://127.0.0.1:1",
    CLAUDE_CONFIG_DIR: cwd,
    CLAUDE_CODE_USE_BEDROCK: "1",
  };
  const run = (params, status = 0) => {
    const r = spawnSync(bin, params, { cwd, env, encoding: "utf8", timeout: 30_000 });
    assert.equal(r.status, status, r.stdout + r.stderr);
    assert.equal(r.stderr, "");
    assert.doesNotMatch(r.stdout, /\x1b|dummy-canary|canary-inherited-history/);
    return r.stdout.trim().split("\n").map(line => JSON.parse(line));
  };
  return { home, cwd, env, run };
}

test("signed CLI, offline model, one shared prompt, native Skill, viewer and cleanup", { timeout: 45_000 }, async t => {
  const { run, home, env, cwd } = fixture(t);
  const events = run(args);
  const result = events.at(-1);
  assert.equal(result.event, "complete");
  assert.equal(events[0].mode, "offline-fixture");
  assert.equal(events.filter(e => e.stage === "ready").length, 2);
  assert.equal(events.find(e => e.stage === "skill_applied").arm, "treatment");
  const { id, paths, urls } = result;
  const base = join(home, "diffed-runs/pairs", id);
  assert.equal(paths.manifest, join(base, "manifest.json"));
  assert.equal(statSync(base).mode & 0o777, 0o700);
  const manifest = json(paths.manifest);
  assert.equal(manifest.mode, "offline-fixture");
  assert.equal(manifest.status, "complete");
  assert.doesNotMatch(read(paths.manifest), /dummy-canary|canary-inherited-history|@|toolu_fixture/);
  assert.equal(manifest.prompt_sha256, hash(prompt));
  assert.equal(read(join(base, "prompt.txt")), prompt);
  const [control, treatment] = manifest.attempts;
  assert.notEqual(control.evidence.session_id, treatment.evidence.session_id);
  assert.deepEqual(control.evidence.events, []);
  assert.deepEqual(treatment.evidence.events, ["Skill.request", "Skill.success", "Skill.expanded"]);
  assert.ok(treatment.evidence.progress_events >= 1);
  assert.deepEqual([control.fixture_requests, treatment.fixture_requests], [1, 2]);
  assert.equal(read(paths.control), read(paths.treatment));
  for (const attempt of manifest.attempts) {
    assert.equal(attempt.protocol, "verified");
    assert.equal(attempt.evidence.prompt_sha256, hash(prompt));
    assert.equal(attempt.evidence.actual_model, "claude-opus-4-6");
    assert.equal(attempt.output_sha256, hash(read(paths[attempt.arm])));
  }
  const stop = ["stop", id, "--json"];
  const view = ["view", id, "--json"];
  const verify = ["--json", "verify", id];
  const proof = run(verify)[0];
  assert.equal(proof.event, "verified");
  assert.equal(proof.mode, "offline-fixture");
  assert.deepEqual(proof.treatment.events, treatment.evidence.events);
  assert.deepEqual(proof.control.events, []);
  assert.deepEqual(run(view)[0].urls, urls);
  const browser = await chromium.launch({ headless: true, env: { HOME: home, TMPDIR: home, PATH: "/usr/bin:/bin" } });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.setDefaultTimeout(2500);
    const requests = [];
    let allowed = Object.values(urls);
    await page.route("**/*", route => {
      if (allowed.includes(route.request().url())) return route.continue();
      requests.push(route.request().url());
      return route.abort();
    });
    for (const [width, height] of [[1440, 900], [390, 844], [320, 750]]) {
      await page.setViewportSize({ width, height });
      const response = await page.goto(urls.comparison);
      assert.match(response.headers()["content-security-policy"], /script-src 'none'/);
      assert.equal(page.frames().length, 3);
      for (const frame of page.frames()) {
        assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      const first = page.frames()[1];
      await first.getByText("Save my seat").click();
      assert(await first.locator('[role="status"]').isVisible());
      assert(!await page.frames()[2].locator('[role="status"]').isVisible());
      await page.locator("label[for=phone]").click();
      assert(await first.evaluate(() => innerWidth <= 390));
    }
    for (const url of [urls.control, urls.treatment]) {
      await page.goto(url);
      assert.equal(page.frames().length, 2);
      assert.equal(await page.frames()[1].locator("h1").count(), 1);
    }
    for (const suffix of ["prompt.txt", "manifest.json", "viewer.json", "../", "foo", "control/", "%2e%2e%2Fprompt.txt"]) {
      const r = await fetch(urls.comparison + suffix);
      assert.equal(r.status, 404);
    }
    const wrongHost = await new Promise((resolve, reject) => {
      const req = request(urls.control, { headers: { Host: "unexpected.invalid" } }, r => { r.resume(); resolve(r.statusCode) });
      req.on("error", reject);
      req.end();
    });
    assert.equal(wrongHost, 404);
    assert.equal(run(stop)[0].event, "stopped");
    await assert.rejects(fetch(urls.comparison, { signal: AbortSignal.timeout(1000) }));
    assert.equal(existsSync(join(base, "viewer.json")), false);
    assert.equal(run(verify)[0].event, "verified");
    assert.equal(existsSync(join(base, "viewer.json")), false);

    // Rechecking saved evidence needs no new generation or server.
    writeFileSync(join(base, "prompt.txt"), prompt + "!");
    assert.equal(run(verify, 1)[0].event, "error");
    writeFileSync(join(base, "prompt.txt"), prompt);
    for (const alter of [
      m => m.attempts[1].evidence.events.pop(),
      m => m.attempts[0].evidence.discovered_skills.push("frontend-design"),
      m => m.attempts[1].evidence.session_id = m.attempts[0].evidence.session_id,
      m => m.attempts[0].evidence.actual_model = "unexpected",
      m => m.mode = "native",
      m => m.config.max_turns = 100,
      m => m.skill.commit = "changed",
      m => m.preflight.sandbox_probes = false,
    ]) {
      const changed = structuredClone(manifest);
      alter(changed);
      writeFileSync(paths.manifest, JSON.stringify(changed));
      assert.equal(run(verify, 1)[0].event, "error");
    }
    writeFileSync(paths.manifest, JSON.stringify(manifest));

    // Simulate untrusted HTML inside this disposable fixture only. Never alter a real pair.
    const origin = new URL(urls.control).origin;
    const pageText = `<!doctype html><html>
      <head><meta http-equiv="refresh" content="0;url=${origin}/redirect"></head>
      <body>
        <h1>Inert</h1>
        <p>"></iframe></p>
        <script>document.body.textContent="executed";fetch("${origin}/script")</script>
        <img src="${origin}/image">
        <form action="${origin}/form"><button>Test</button></form>
        <a href="${origin}/nav">Link</a>
      </body></html>`;
    writeFileSync(paths.control, pageText);
    assert.equal(run(view, 1)[0].event, "error");
    control.output_sha256 = hash(pageText);
    writeFileSync(paths.manifest, JSON.stringify(manifest));
    const commands = await Promise.all(Array.from({ length: 4 }, async () => {
      const { stdout } = await promisify(execFile)(bin, view, { cwd, env, timeout: 10_000 });
      return JSON.parse(stdout);
    }));
    const reopened = commands[0];
    for (const result of commands) assert.deepEqual(result.urls, reopened.urls);
    allowed = Object.values(reopened.urls);
    assert.notEqual(reopened.urls.comparison, urls.comparison);
    await page.goto(reopened.urls.comparison);
    assert.equal(page.frames().length, 3);
    const frame = page.frames()[1];
    assert.equal(await frame.locator("h1").textContent(), "Inert");
    await frame.locator("button").click();
    await frame.locator("a").click();
    await page.waitForTimeout(100);
    assert.deepEqual(requests, []);
    assert.equal(page.url(), reopened.urls.comparison);
    assert.equal(run(stop)[0].event, "stopped");
    treatment.website = "missing";
    treatment.error = "fixture failure";
    treatment.protocol = "failed";
    treatment.output_sha256 = null;
    manifest.status = "failed";
    writeFileSync(paths.manifest, JSON.stringify(manifest));
    const partial = run(view)[0];
    assert.equal(run(verify, 1)[0].event, "error");
    assert.equal(partial.event, "partial");
    assert.deepEqual(Object.keys(partial.urls), ["control"]);
    const hidden = partial.urls.control.replace(/control$/, "treatment");
    assert.equal((await fetch(hidden)).status, 404);
    assert.equal((await fetch(new URL(".", partial.urls.control))).status, 404);
    assert.equal(run(stop)[0].event, "stopped");
    rmSync(paths.control);
    symlinkSync(paths.treatment, paths.control);
    assert.equal(run(view, 1)[0].event, "error");
  } finally {
    await browser.close();
    if (existsSync(join(base, "viewer.json"))) run(stop);
  }
});

test("offline check sends no prompt and a headless run starts no viewer", t => {
  const { home, run } = fixture(t);
  const check = run(["--json", "check", "--offline"]);
  assert.equal(check.at(-1).event, "checked");
  assert.equal(check.at(-1).prompts_sent, 0);
  assert.equal(check.at(-1).included_usage_verified, false);
  assert(!existsSync(join(home, "diffed-runs/pairs")));
  const result = run([...args, "--no-viewer"]).at(-1);
  assert.equal(result.event, "complete");
  assert(!result.urls);
  assert(!existsSync(join(home, "diffed-runs/pairs", result.id, "viewer.json")));
  assert.equal(run(["verify", result.id, "--json"])[0].event, "verified");
});

test("an executable from a different signer cannot act as Claude Code", t => {
  const { home, run } = fixture(t);
  const path = join(home, ".local/bin/claude");
  rmSync(path);
  symlinkSync("/usr/bin/true", path);
  const events = run(args, 1);
  assert.match(events.at(-1).message, /signature verification/);
  assert.equal(events.some(e => e.stage === "starting"), false);
});

test("a changed Skill never reaches generation", t => {
  const { home, run } = fixture(t);
  writeFileSync(join(home, skill, "SKILL.md"), "changed");
  const events = run(args, 1);
  assert.equal(events.at(-1).event, "error");
  assert.equal(events.at(-1).manifest, events[0].manifest);
  assert.equal(events.at(-1).id, events[0].id);
  assert.equal(events.some(e => e.stage === "generating"), false);
  assert.equal(json(events[0].manifest).status, "failed");
});

test("a linked storage root is rejected before creating a child directory", t => {
  const { home, run } = fixture(t);
  const outside = join(home, "unexpected");
  mkdirSync(outside);
  rmSync(join(home, "diffed-runs"), { recursive: true });
  symlinkSync(outside, join(home, "diffed-runs"));
  const [failure] = run(args, 1);
  assert.match(failure.message, /Unsafe Diffed runs directory/);
  assert(!existsSync(join(outside, "pairs")));
});

test("interrupt before the prompt cleans up and preserves a cancelled record", { timeout: 15000 }, async t => {
  const { env, cwd } = fixture(t);
  const child = spawn(bin, args, { env, cwd, stdio: ["ignore", "pipe", "pipe"] });
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  let manifest;
  for await (const line of lines) {
    const e = JSON.parse(line);
    if (e.event === "started") manifest = e.manifest;
    if (e.stage === "starting") child.kill("SIGINT");
  }
  assert.equal((await closed)[0], 130);
  assert.equal(json(manifest).status, "cancelled");
});

for (const missing of ["control", "treatment"]) {
  test(`retry only the missing ${missing}, preserve the source and reject tampering`, async t => {
    const { run, env, cwd } = fixture(t);
    const saved = missing === "control" ? "treatment" : "control";
    // Simulate a late write failure without touching the signed CLI or sandbox.
    const child = spawn(bin, args, { env, cwd, stdio: ["ignore","pipe","pipe"] });
    const closed = once(child,"close");
    const events = [];
    let manifest;
    for await (const line of createInterface({ input: child.stdout })) {
      const e = JSON.parse(line);
      events.push(e);
      if (e.event === "started") manifest = e.manifest;
      if (e.stage === "starting" && e.arm === missing)
        mkdirSync(join(manifest, "..", missing, "index.html"));
    }
    assert.equal((await closed)[0], 1);
    assert.equal(events.at(-1).event,"error");
    const partial = events.find(e => e.event === "partial");
    assert.ok(partial);
    try {
      assert.deepEqual(Object.keys(partial.urls),[saved]);
      assert.equal((await fetch(partial.urls[saved])).status,200);
    } finally {
      run(["stop",partial.id,"--json"]);
    }
    const original = read(manifest);
    const html = read(partial.paths[saved]);
    const retry = [...partial.retry.slice(1), "--json", "--no-viewer"];
    assert.equal(run(["retry",partial.id,"--json"],1)[0].event,"error");
    const promptFile = join(manifest,"..","prompt.txt");
    writeFileSync(promptFile, "changed");
    assert.equal(run(retry,1)[0].event,"error");
    writeFileSync(promptFile,prompt);
    writeFileSync(partial.paths[saved],html+" ");
    assert.equal(run(retry,1)[0].event,"error");
    writeFileSync(partial.paths[saved],html);
    const retried = run(retry);
    assert.deepEqual(retried.filter(e => e.stage==="starting").map(e => e.arm),[missing]);
    const result = retried.at(-1);
    assert.equal(result.event,"complete");
    assert.notEqual(result.id,partial.id);
    const record = json(result.paths.manifest);
    assert.equal(record.retry_of,partial.id);
    assert.equal(record.reused_arm,saved);
    assert.deepEqual(record.attempts.find(a=>a.arm===saved),JSON.parse(original).attempts.find(a=>a.arm===saved));
    assert.equal(read(manifest),original);
    assert.equal(read(result.paths[saved]),html);
    assert.equal(run(["verify",result.id,"--json"])[0].event,"verified");
    assert.equal(run(["retry",result.id,"--offline","--json"],1)[0].event,"error");
  });
}

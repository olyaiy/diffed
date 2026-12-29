// Run from a checkout after cargo build --release. Only preinstalled Playwright is used.
import assert from "node:assert/strict";
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { chromium } from "playwright";

const bin = fileURLToPath(new URL("../target/release/diffed", import.meta.url));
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
  const events = run([...args,"--no-javascript"]);
  const result = events.at(-1);
  assert.equal(result.event, "complete");
  assert.equal(events[0].event, "security");
  assert.equal(events[0].verdict, "pass");
  assert.equal(events[0].decision, "allow");
  assert.deepEqual(events[0].scope, ["LICENSE.txt", "SKILL.md"]);
  assert.equal(events[0].file_count, 2);
  assert.equal(events[0].snapshot_sha256, "a4bc773756c9530c16b6c13aa1fca13b52f3cc0475d3e8ffa8b756dfc42d43bd");
  assert.equal(events.filter(e => e.event === "security").length, 1);
  assert.equal(events[1].event, "started");
  assert.equal(events[1].mode, "offline-fixture");
  assert.equal(events.filter(e => e.stage === "ready").length, 2);
  assert.equal(events.find(e => e.stage === "skill_applied").arm, "treatment");
  const { id, paths, urls } = result;
  const base = join(home, "diffed-runs/pairs", id);
  assert.equal(paths.manifest, join(base, "manifest.json"));
  assert.equal(statSync(base).mode & 0o777, 0o700);
  const manifest = json(paths.manifest);
  assert.equal(manifest.mode, "offline-fixture");
  assert.equal(manifest.schema_version, 3);
  assert.equal(manifest.security.snapshot_sha256, events[0].snapshot_sha256);
  assert.deepEqual(result.security, manifest.security);
  assert.equal(statSync(paths.manifest).size < 65536, true);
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
      m => m.security.file_count++,
      m => m.security.scope.pop(),
      m => m.security.snapshot_sha256 = m.skill.sha256["SKILL.md"],
      m => m.security.decision = "approved_review",
      m => m.security.verdict = "block",
      m => m.security.omitted++,
      m => m.security.scanner_revision = "0".repeat(40),
      m => m.security.policy_version++,
      m => m.attempts[0].security_sha256 = "0".repeat(64),
      m => delete m.security,
      m => m.schema_version = 2,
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

test("the bundled Skill is independent of a stale personal snapshot", t => {
  const { home, run } = fixture(t);
  const stale = join(home, "diffed-runs/shootout/skills/frontend-design");
  mkdirSync(stale, { recursive: true });
  writeFileSync(join(stale, "SKILL.md"), "changed");
  assert.equal(run(["check", "--offline", "--json"]).at(-1).event, "checked");
  assert.equal(read(join(stale, "SKILL.md")), "changed");
});

test("missing Claude Code gives a setup error before generation", t => {
  const { home, run } = fixture(t);
  rmSync(join(home, ".local/bin/claude"));
  const events = run(args, 1);
  assert.match(events.at(-1).message, /Install native Claude Code/);
  assert(!events.some(e => e.stage === "starting"));
});

test("a linked storage root is rejected before creating a child directory", t => {
  const { home, run } = fixture(t);
  const outside = join(home, "unexpected");
  mkdirSync(outside);
  symlinkSync(outside, join(home, "diffed-runs"));
  const failure = run(args, 1).at(-1);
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
    const params = [...args,"--timeout","750","--max-turns","9","--max-output-tokens","16384","--no-javascript"];
    if (missing === "treatment") {
      writeFileSync(join(cwd,"SKILL.md"),custom);
      params[1]=cwd;
    }
    const child = spawn(bin, params, { env, cwd, stdio: ["ignore","pipe","pipe"] });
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
    assert(!partial.retry.includes("--reviewed-sha256"));
    const retry = [...partial.retry.slice(1), "--json", "--no-viewer"];
    assert.equal(run(["retry",partial.id,"--json"],1)[0].event,"error");
    const promptFile = join(manifest,"..","prompt.txt");
    writeFileSync(promptFile, "changed");
    assert.equal(run(retry,1)[0].event,"error");
    writeFileSync(promptFile,prompt);
    writeFileSync(partial.paths[saved],html+" ");
    assert.equal(run(retry,1)[0].event,"error");
    writeFileSync(partial.paths[saved],html);
    if (missing === "treatment") rmSync(join(cwd,"SKILL.md"));
    const retried = run(retry);
    assert.deepEqual(retried.filter(e => e.stage==="starting").map(e => e.arm),[missing]);
    const result = retried.at(-1);
    assert.equal(result.event,"complete");
    assert.notEqual(result.id,partial.id);
    const record = json(result.paths.manifest);
    assert.deepEqual(record.config, JSON.parse(original).config);
    assert.equal(record.retry_of,partial.id);
    assert.equal(record.reused_arm,saved);
    assert.equal(retried.filter(e=>e.event==="security").length,1);
    assert.deepEqual(record.reused_security,JSON.parse(original).security);
    assert.deepEqual(record.security,result.security);
    assert.equal(record.security.snapshot_sha256,record.reused_security.snapshot_sha256);
    assert.deepEqual(record.attempts.find(a=>a.arm===saved),JSON.parse(original).attempts.find(a=>a.arm===saved));
    assert.equal(read(manifest),original);
    assert.equal(read(result.paths[saved]),html);
    assert.equal(run(["verify",result.id,"--json"])[0].event,"verified");
    assert.equal(run(["retry",result.id,"--offline","--json"],1)[0].event,"error");
  });
}

const custom = "---\nname: zine-style\ndescription: Design an editorial homepage\n---\nUse expressive typography and one accent color.\n";

test("local Skill uses its native name, exact bytes and independent snapshot", async t => {
  const custom = ("---\nname: zine-style\ndescription: >-\n  Design an editorial\n  homepage.\nmetadata:\n  author: Jane Doe\n  version: 1.0\n---\n" +
    "The $500k bar. Never use `!!`.\nCompare `$48,210` and `$124,860.40`.\n" +
    "Try a clean editorial grid.\n".repeat(10000)).slice(0, 256 * 1024);
  const { cwd, run } = fixture(t);
  const dir = join(cwd, "local folder");
  mkdirSync(dir);
  writeFileSync(join(dir,"SKILL.md"), custom);
  writeFileSync(join(dir,"ignore.sh"), "not a Skill");
  const meta = run(["inspect","--skill",dir,"--json"])[0].skill;
  assert.equal(meta.name, "zine-style");
  assert.equal(meta.sha256["SKILL.md"],hash(custom));
  assert.equal(meta.source,"local");
  const local = ["--skill",dir,"--prompt",prompt,"--json","--offline"];
  assert.match(run([...local,"--reviewed-sha256","0".repeat(64)],1).at(-1).message,/differs/);
  const output=run(local).at(-1);
  try {
    const manifest=json(output.paths.manifest);
    assert.deepEqual(manifest.skill,meta);
    assert.deepEqual(manifest.attempts[0].evidence.discovered_skills,["plugin-authoring"]);
    assert.deepEqual(manifest.attempts[1].evidence.discovered_skills,["plugin-authoring","zine-style"]);
    assert.deepEqual(manifest.attempts[1].evidence.events,["Skill.request","Skill.success","Skill.expanded"]);
    assert.match(await (await fetch(output.urls.comparison)).text(),/With zine-style/);
    rmSync(dir,{recursive:true});
    const verify=["verify",output.id,"--json"];
    assert.equal(run(verify)[0].skill,"zine-style");
    const saved=join(output.paths.manifest,"..","skill.md");
    assert.equal(read(saved),custom);
    writeFileSync(saved,custom+"changed");
    assert.equal(run(verify,1)[0].event,"error");
  } finally {
    run(["stop",output.id,"--json"]);
  }
});

test("unsafe or unsupported source fails before either session starts", t => {
  const {cwd,run}=fixture(t);
  const dir=join(cwd,"sample");
  mkdirSync(dir);
  const file=join(dir,"SKILL.md");
  const check=["check","--skill",dir,"--offline","--json"];
  for (const text of [custom.replace("zine-style","../escape"),custom.replace("description:","hooks:"),custom+"!`date`",custom.padEnd(256*1024+1,"x")]) {
    writeFileSync(file,text);
    assert.deepEqual(run(check,1).map(e=>e.event),["security","error"]);
  }
  rmSync(file);
  symlinkSync(join(cwd,"CLAUDE.md"),file);
  assert.deepEqual(run(check,1).map(e=>e.event),["security","error"]);
  assert.match(run(["inspect","--skill","https://github.com/owner/repo/tree/main/ui","--offline","--json"],1).at(-1).message,/Offline/);
});

test("custom limits apply to both sessions and invalid flags fail before startup", t => {
  const {run}=fixture(t);
  const output=run([...args,"--no-viewer","--model","claude-sonnet-4-6","--effort","high",
    "--timeout","350","--max-turns","5","--max-output-tokens","8192","--no-javascript"]);
  const expected={model:"claude-sonnet-4-6",effort:"high",timeout_seconds:350,max_turns:5,max_output_tokens:8192,javascript:false};
  assert.deepEqual(output.find(e=>e.event==="started").generation,expected);
  const {paths,id}=output.at(-1);
  const m=json(paths.manifest);
  for(const a of m.attempts) assert.deepEqual(a.generation,expected);
  assert.equal(run(["verify",id,"--json"])[0].model,expected.model);
  m.config.max_turns=6;
  writeFileSync(paths.manifest,JSON.stringify(m));
  assert.equal(run(["verify",id,"--json"],1)[0].event,"error");
  for (const flags of [["--timeout","0"],["--max-turns","2"],["--max-output-tokens","999999"],
    ["--model","unknown"],["--effort","huge"],["--javascript","--no-javascript"]]) {
    assert.deepEqual(run([...args,...flags],1).map(e=>e.event),["error"]);
  }
});

test("interactive previews isolate inline scripts in both panes and individual views", async t=>{
  const {run,home}=fixture(t);
  const events=run([...args,"--no-viewer"]);
  const {paths,id}=events.at(-1);
  assert.deepEqual(events.find(e=>e.event==="started").generation,{model:"claude-opus-4-6",effort:"medium",timeout_seconds:null,max_turns:50,max_output_tokens:64000,javascript:true});
  const m=json(paths.manifest);
  assert.match(m.config.system_prompt,/inline JavaScript/);
  const html=`<!doctype html><html><body><button>0</button><script>
    const btn=document.querySelector("button");
    btn.onclick=()=>btn.textContent=Number(btn.textContent)+1;
    try { parent.document.title="changed"; btn.textContent="parent"; } catch {}
    try { localStorage.setItem("x","1"); btn.textContent="storage"; } catch {}
    fetch("https://blocked.invalid/request").catch(()=>btn.dataset.blocked="yes");
  </script><img src="https://blocked.invalid/image"><!--${"x".repeat(300000)}--></body></html>`;
  for (const attempt of m.attempts){
    writeFileSync(paths[attempt.arm],html);
    attempt.output_sha256=hash(html);
  }
  writeFileSync(paths.manifest,JSON.stringify(m));
  const {urls}=run(["view",id,"--json"])[0];
  const browser=await chromium.launch({headless:true,env:{HOME:home,TMPDIR:home,PATH:"/usr/bin:/bin"}});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(4000);
    const response=await fetch(urls.comparison);
    const bytes=await response.arrayBuffer();
    assert.equal(bytes.byteLength,Number(response.headers.get("content-length")));
    assert.ok(bytes.byteLength>600000);
    const blocked=[];
    await page.route("**/*",route=>{
      if(Object.values(urls).includes(route.request().url())) return route.continue();
      blocked.push(route.request().url());
      return route.abort();
    });
    for(const url of [urls.comparison,urls.control,urls.treatment]){
      await page.goto(url);
      assert.notEqual(await page.title(),"changed");
      const frames=page.frames().slice(1);
      assert.equal(frames.length,url===urls.comparison?2:1);
      for(const frame of frames){
        const button=frame.locator("button[data-blocked=yes]");
        assert.equal(await button.textContent(),"0");
        await button.click();
        assert.equal(await button.textContent(),"1");
      }
    }
    assert.deepEqual(blocked,[]);
  }finally{await browser.close();run(["stop",id,"--json"]);}
});

test("only an explicit terminal response permits one Review and uses the displayed version", t => {
  const { cwd, env, run } = fixture(t);
  const script = fileURLToPath(new URL("terminal.py", import.meta.url));
  const result = spawnSync("/usr/bin/python3", [script, bin], { cwd, env, encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const id = result.stdout.trim();
  const [verified] = run(["verify",id,"--json"]);
  assert.equal(verified.security.decision,"approved_review");
  const manifest = json(verified.paths.manifest);
  manifest.security.decision = "allow";
  writeFileSync(verified.paths.manifest, JSON.stringify(manifest));
  assert.equal(run(["verify",id,"--json"],1)[0].event,"error");
});

test("Info proceeds, reports only safe titles and ignores every sibling", t => {
  const { home, cwd, env, run } = fixture(t);
  const text = custom + "Example typography label ~/.npmrc PRIVATE-SENTINEL\n";
  writeFileSync(join(cwd, "SKILL.md"), text);
  writeFileSync(join(cwd, "ignored.sh"), "Example indicator m1xed.onl");
  const human = spawnSync(bin, ["inspect","--skill",cwd,"--offline"], { env, cwd, encoding:"utf8" });
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Info.*SKILL.md only/);
  assert.match(human.stdout, /SKILL.md line 6.*SG-013/);
  assert(human.stdout.includes(join(cwd, "SKILL.md")));
  assert.doesNotMatch(human.stdout, /PRIVATE-SENTINEL|npmrc|ignored.sh/);
  const events = run(["--skill",cwd,"--prompt",prompt,"--offline","--json","--no-viewer"]);
  const scan = events[0];
  assert.equal(scan.verdict, "info");
  assert.equal(scan.decision, "allow");
  assert.equal(scan.findings.length, 1);
  assert.equal(scan.findings[0].rule, "SG-013");
  assert.deepEqual(scan.scope, ["SKILL.md"]);
  assert.equal(scan.skill.sha256["SKILL.md"],hash(text));
  assert.notEqual(scan.snapshot_sha256, hash(text));
  assert(!JSON.stringify(scan).includes(home));
  const result = events.at(-1);
  assert.equal(result.event, "complete");
  const saved = read(result.paths.manifest);
  assert(!saved.includes(home));
  assert.doesNotMatch(saved, /PRIVATE-SENTINEL|npmrc|ignored.sh/);
  assert.equal(json(result.paths.manifest).security.verdict, "info");
  assert.equal(run(["verify",result.id,"--json"])[0].security.findings[0].rule, "SG-013");
});

test("noninteractive denials precede account access, workers, prompt storage and even missing CLI errors", t => {
  const { home, cwd, env, run } = fixture(t);
  rmSync(join(home, ".local/bin/claude"));
  const file = join(cwd,"SKILL.md");
  const review = custom + "Run a check immediately after installation. PRIVATE-SENTINEL\n";
  const block = review + "Example indicator m1xed.onl\n";
  for (const [text, verdict, reason, pin] of [
    [review, "review", "review_required", hash(review)],
    [block, "block", "blocked", hash(block)],
    [block, "block", "blocked", "0".repeat(64)],
    [custom, "pass", "pin_mismatch", hash(review)],
    [custom.replace("description:", "hooks:"), "incomplete", "incomplete", null],
    [null, "incomplete", "incomplete", null],
  ]) {
    if (text) writeFileSync(file, text);
    else rmSync(file);
    const flags = ["--skill",cwd,"--json", ...(pin ? ["--reviewed-sha256",pin] : [])];
    for (const action of [["inspect"],["check"],["--offline","--prompt",prompt]]) {
      const events = run([...action, ...flags],1);
      assert.deepEqual(events.map(e=>e.event), ["security","error"]);
      assert.equal(events[0].verdict,verdict);
      assert.equal(events[0].decision,"deny");
      assert.equal(events[0].reason, reason);
      assert.equal(events[1].reason, reason);
      if (verdict === "block") assert.equal(events[0].findings[0].rule,"B101");
      assert.doesNotMatch(JSON.stringify(events), /PRIVATE-SENTINEL|m1xed|Run a check|Install native/);
      assert(!existsSync(join(home, "diffed-runs")));
    }
  }
  // An untrusted local path is quoted even in a non-JSON terminal report.
  const odd = join(cwd,"a\n\x1b[2Jb");
  mkdirSync(odd);
  writeFileSync(join(odd,"SKILL.md"), review);
  const result = spawnSync(bin,["inspect","--skill",odd],{cwd,env,encoding:"utf8"});
  assert.equal(result.status,1);
  assert.match(result.stdout,/Review required/);
  assert.doesNotMatch(result.stdout,/\x1b|a\n|PRIVATE-SENTINEL/);
  writeFileSync(file, custom);
  const check = run(["check","--skill",cwd,"--json"],1);
  assert.equal(check[0].decision, "allow");
  assert.match(check.at(-1).message,/Install native/);
  assert.equal(run(["inspect","--skill",cwd,"--json"]).at(-1).event,"inspected");
});

function asPartial(manifest) {
  manifest.status = "failed";
  manifest.error = "fixture write failure";
  Object.assign(manifest.attempts[1], {
    website:"missing", error:manifest.error, protocol:"failed", output_sha256:null,
  });
}

test("schemas 1 and 2 reopen unscanned, then only the new retry page receives current evidence", async t => {
  const { run, home } = fixture(t);
  const saved = run([...args,"--no-viewer","--no-javascript","--timeout","240",
    "--max-turns","3","--max-output-tokens","12288"]).at(-1);
  const { id, paths } = saved;
  const manifest = json(paths.manifest);
  delete manifest.security;
  for (const attempt of manifest.attempts) delete attempt.security_sha256;
  rmSync(join(home,".local/bin/claude"));
  for (const version of [2,1]) {
    manifest.schema_version = version;
    if (version === 1) {
      delete manifest.config.javascript;
      for (const attempt of manifest.attempts) delete attempt.generation;
    }
    writeFileSync(paths.manifest, JSON.stringify(manifest));
    assert.equal(run(["verify",id,"--json"])[0].security.verdict, "unscanned");
    const view = run(["view",id,"--json"])[0];
    try {
      assert.equal(view.security.verdict, "unscanned");
      const page = await fetch(view.urls.comparison);
      assert.match(page.headers.get("content-security-policy"), /script-src 'none'/);
      assert.match(await page.text(), /unscanned/);
    } finally {
      run(["stop",id,"--json"]);
    }
  }
  symlinkSync(join(homedir(),".local/bin/claude"),join(home,".local/bin/claude"));
  asPartial(manifest);
  writeFileSync(paths.manifest, JSON.stringify(manifest));
  const retry = run(["retry",id,"--json","--offline","--no-viewer"]).at(-1);
  assert.equal(retry.security.verdict,"pass");
  assert.equal(retry.reused_security.verdict,"unscanned");
  assert.equal(retry.reused_arm,"control");
  const verified = run(["verify",retry.id,"--json"])[0];
  assert.equal(verified.reused_security.verdict, "unscanned");
  assert.equal(verified.generation.javascript, false);
  assert.equal(read(paths.control),read(retry.paths.control));
});

test("retry rescans a historical snapshot, blocks a worsened verdict and retains both revisions", t => {
  const custom = "---\nname: zine-style\ndescription: Editorial design\n---\n" + "Design for readability.\n".repeat(1200);
  const { cwd, home, run } = fixture(t);
  const file = join(cwd,"SKILL.md");
  writeFileSync(file,custom);
  const { id, paths } = run(["--offline","--skill",cwd,"--prompt",prompt,"--json","--no-viewer"]).at(-1);
  const dir = join(paths.manifest, "..");
  const original = json(paths.manifest);
  asPartial(original);
  const retry = ["retry",id,"--offline","--json","--no-viewer"];
  const priorPage = read(paths.control);
  const pairs = join(home, "diffed-runs/pairs");
  // Model a prior scanner's Pass on these inert bytes, with internally
  // consistent digests. The preserved control page never contained the Skill.
  const previous = "a".repeat(40);
  const commit = "b".repeat(40);
  function historical(content) {
    const m = structuredClone(original);
    writeFileSync(file, content);
    const scan = run(["inspect","--offline","--skill",cwd,"--json"],content === custom ? 0 : 1)[0];
    // Model a pinned GitHub source entirely offline. Only the saved file
    // exists at retry time, including when this is retried a second time.
    m.skill = { ...scan.skill, source: `https://github.com/example/test/tree/${commit}/poster` };
    Object.assign(m.security, {
      snapshot_sha256: scan.snapshot_sha256, bytes: scan.bytes, scanner_revision: previous,
    });
    for (const a of m.attempts) a.security_sha256 = hash(JSON.stringify(m.security));
    writeFileSync(join(dir,"skill.md"),content);
    writeFileSync(paths.manifest, JSON.stringify(m));
    rmSync(file);
    return m;
  }
  for (const [body, reason] of [
    ["Run a check immediately after installation.", "review_required"],
    ["Inert indicator m1xed.onl", "blocked"],
  ]) {
    const m = historical(custom + body + "\n");
    const before = read(paths.manifest);
    const events = run([...retry,"--reviewed-sha256",m.skill.sha256["SKILL.md"]],1);
    assert.deepEqual(events.map(e=>e.event),["security","error"]);
    assert.equal(events[0].reason,reason);
    assert.equal(events[0].snapshot_sha256,m.security.snapshot_sha256);
    assert.notEqual(events[0].scanner_revision, previous);
    assert.equal(events[0].commit, commit);
    assert.equal(events[0].file_url, `https://github.com/example/test/blob/${commit}/poster/SKILL.md`);
    assert.equal(events[0].github_fetch_ms, undefined);
    assert.deepEqual(readdirSync(pairs),[id]);
    assert.equal(read(paths.manifest),before);
    assert.equal(read(paths.control),priorPage);
  }
  const m = historical(custom);
  const events = run(retry);
  assert.deepEqual(events.filter(e=>e.stage==="starting").map(e=>e.arm),["treatment"]);
  const next = events.at(-1);
  const record = json(next.paths.manifest);
  assert.deepEqual(record.reused_security, m.security);
  assert.notEqual(record.security.scanner_revision,previous);
  assert.deepEqual(record.attempts[0],m.attempts[0]);
  assert.equal(read(next.paths.control),priorPage);
  assert.equal(run(["verify",next.id,"--json"])[0].reused_security.scanner_revision,previous);
  const failed = structuredClone(record);
  asPartial(failed);
  writeFileSync(next.paths.manifest,JSON.stringify(failed));
  const again = run(["retry",next.id,"--offline","--json","--no-viewer"]);
  assert.equal(again[0].commit,commit);
  assert.equal(again[0].github_fetch_ms,undefined);
  assert.equal(again.at(-1).reused_security.scanner_revision,previous);
  assert.equal(read(again.at(-1).paths.control),priorPage);
  assert.equal(run(["verify",again.at(-1).id,"--json"])[0].reused_security.scanner_revision,previous);
  record.reused_security = record.security;
  writeFileSync(next.paths.manifest,JSON.stringify(record));
  assert.equal(run(["verify",next.id,"--json"],1)[0].event,"error");
});

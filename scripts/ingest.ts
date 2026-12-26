/**
 * Turns one AI-written React design into a run on the site.
 *
 *   npm run ingest -- --example fintech --skill impeccable --src ./out/index.html
 *   npm run ingest -- --example fintech --skill plain ...      (the no-skill run)
 *   npm run ingest -- ... --dry                                (build + screenshot only, nothing uploaded)
 *   npm run ingest -- ... --src ./out/index.html               (a finished page: skips the build)
 *   npm run ingest -- ... --command polish                     (the skill's /polish applied to the plain design)
 *
 * clean-run.sh saves two files next to the work folder: a log, which names the
 * model, and a record of the prompt and skill files. They're checked and saved
 * with the run. For a design made some other way, pass what's missing:
 * --model <id>, --prompt <file> and, with a skill, --skill-dir <folder>.
 *
 * --src is App.tsx, or a folder holding App.tsx plus any other files it
 * imports. An optional deps.json in that folder ({ "framer-motion": "^12" })
 * lists extra npm packages; they're added to the build template. It can also
 * be a self-contained .html file, which is screenshotted and uploaded as is.
 *
 * Steps: build with Vite into one index.html, screenshot it at the example's
 * viewport (first screen and whole page), upload them plus the source to R2 under runs/<hash>/, insert the
 * run in Neon as current, then refresh the site.
 */
import "./lib/env";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { findBaseRunId, findSkillCommit, insertCurrentRun } from "../src/db/runs";
import { examples, runs, skills, type SkillRow } from "../src/db/schema";
import { adminDb } from "./lib/db";
import { revalidateSite } from "./lib/revalidate";
import { modelsInLog, runLogFor } from "./lib/run-log";
import { makeRunRecord, readRunRecord, type RunRecord } from "./lib/run-record";

const TEMPLATE = resolve("ingest/template");

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function step(message: string) {
  console.log(`→ ${message}`);
}

const { values: args } = parseArgs({
  options: {
    example: { type: "string" },
    skill: { type: "string" },
    model: { type: "string" },
    src: { type: "string" },
    command: { type: "string" },
    prompt: { type: "string" },
    "skill-dir": { type: "string" },
    dry: { type: "boolean", default: false },
  },
});

async function main() {
  if (!args.example || !args.skill || !args.src) {
    fail("Usage: npm run ingest -- --example <id> --skill <id|plain> --src <App.tsx, folder or .html> [--command <name>] [--model <id>] [--prompt <file>] [--skill-dir <folder>] [--dry]");
  }
  if (!existsSync(join(TEMPLATE, "node_modules"))) {
    fail("Build template isn't installed. Run: npm --prefix ingest/template install && npx --prefix ingest/template playwright install chromium");
  }

  const src = resolve(args.src);
  if (!existsSync(src)) fail(`--src not found: ${src}`);
  const model = findModel(src);

  // 1. Check the example and skill exist.
  const [example] = await adminDb.select().from(examples).where(eq(examples.id, args.example));
  if (!example) fail(`No example "${args.example}". Add it to the database first.`);

  const skillId = args.skill === "plain" ? null : args.skill;
  const record = findRecord(src, skillId !== null);
  let version: { skillVersion: string | null; skillCommit: string | null } = { skillVersion: null, skillCommit: null };
  if (skillId) {
    const [skill] = await adminDb.select().from(skills).where(eq(skills.id, skillId));
    if (!skill) fail(`No skill "${skillId}". Add it to the database first.`);
    version = await findVersion(skill, record);
  }
  const command = args.command?.replace(/^\//, "").toLowerCase() || null;
  if (command && !skillId) fail("A command design must belong to a skill.");
  // A command changes an existing design; record the plain design it started from.
  const baseRunId = command ? await findBaseRunId(adminDb, example.id, model) : null;
  if (command && !baseRunId) fail(`No plain ${example.id} design by ${model} to compare with. Ingest that one first.`);

  // A skill is compared with the plain design, so both should have had the same prompt.
  if (skillId && !command) {
    const plainId = await findBaseRunId(adminDb, example.id, model);
    const [plain] = plainId ? await adminDb.select({ prompt: runs.prompt }).from(runs).where(eq(runs.id, plainId)) : [];
    if (plain?.prompt && plain.prompt !== record.prompt) {
      console.warn(`! This design's prompt differs from the plain ${example.id} design's, so the comparison isn't fair until one is redone.`);
    }
  }

  // 2. A finished .html page is used as is; anything else is built with Vite.
  const work = join(TEMPLATE, ".work", `${example.id}-${args.skill}${args.command ? `-${args.command}` : ""}-${Date.now()}`);
  mkdirSync(work, { recursive: true });
  const htmlPath = join(work, "dist/index.html");
  let appFile: string | undefined;
  if (src.endsWith(".html")) {
    mkdirSync(join(work, "dist"));
    cpSync(src, htmlPath);
  } else {
    appFile = buildDesign(src, work, `${example.label} · ${args.skill}`);
  }
  const html = readFileSync(htmlPath);

  // 5. Screenshot at the example's viewport.
  step(`Screenshotting at ${example.viewportWidth}×${example.viewportHeight}`);
  const posterPath = join(work, "poster.jpg");
  const fullPath = join(work, "full.jpg");
  try {
    execFileSync(
      process.execPath,
      [join(TEMPLATE, "screenshot.mjs"), htmlPath, posterPath, String(example.viewportWidth), String(example.viewportHeight), fullPath],
      { cwd: TEMPLATE, stdio: "inherit" },
    );
  } catch {
    fail(`Screenshot failed. The build folder is kept for debugging: ${work}`);
  }

  const hash = createHash("sha256").update(html).digest("hex").slice(0, 16);
  console.log(`  index.html ${(html.length / 1024).toFixed(0)} KB, hash ${hash}`);

  if (args.dry) {
    console.log(`\n✓ Dry run. Nothing uploaded.\n  Open: ${htmlPath}\n  Poster: ${posterPath}\n  Full page: ${fullPath}`);
    return;
  }

  // 6. Skip if this exact output is already a run.
  const [existing] = await adminDb.select({ id: runs.id }).from(runs).where(eq(runs.hash, hash));
  if (existing) {
    rmSync(work, { recursive: true, force: true });
    console.log(`\n✓ Already ingested as run ${existing.id}. Nothing to do.`);
    return;
  }

  // 7. Upload files. Loaded here so --dry works without R2 keys.
  step("Uploading to R2");
  const { putRunFile } = await import("./lib/r2");
  await Promise.all([
    putRunFile(hash, "index.html", html),
    putRunFile(hash, "poster.jpg", readFileSync(posterPath)),
    putRunFile(hash, "full.jpg", readFileSync(fullPath)),
    ...(appFile ? [putRunFile(hash, "App.tsx", readFileSync(appFile))] : []),
  ]);

  // 8. Record the run and make it current, in one atomic batch.
  step("Writing run to Neon");
  const runId = await insertCurrentRun(adminDb, { exampleId: example.id, skillId, ...version, prompt: record.prompt, model, hash, command, baseRunId });

  rmSync(work, { recursive: true, force: true });
  await revalidateSite();

  const base = process.env.NEXT_PUBLIC_OUTPUTS_URL?.replace(/\/$/, "");
  console.log(`\n✓ Run ${runId} is live.\n  ${base}/runs/${hash}/index.html\n  ${base}/runs/${hash}/poster.jpg`);
}

/** The model that made the design: what the run's log says, else --model. Stops if they disagree. */
function findModel(src: string): string {
  const log = runLogFor(src);
  if (!log) {
    if (!args.model) fail("There's no clean-run log next to this design, so say which model made it with --model <id>.");
    return args.model;
  }
  const models = modelsInLog(log);
  if (models.length === 0) fail(`The log names no model, so the run probably failed: ${log}`);
  if (models.length > 1) fail(`More than one model worked on this design (${models.join(", ")}): ${log}`);
  if (args.model && args.model !== models[0]) fail(`You passed --model ${args.model}, but the log says ${models[0]}: ${log}`);
  step(`Made by ${models[0]}, from its log`);
  return models[0];
}

/** What the run was given: clean-run's record, else --prompt and --skill-dir. */
function findRecord(src: string, withSkill: boolean): RunRecord {
  const saved = readRunRecord(src);
  if (saved && (args.prompt || args["skill-dir"])) fail("This design has a clean-run record, so leave out --prompt and --skill-dir.");
  if (!saved && !args.prompt) fail("There's no clean-run record next to this design, so pass the prompt it was given with --prompt <file>.");
  if (!saved && withSkill && !args["skill-dir"]) fail("There's no clean-run record next to this design, so pass the skill files it used with --skill-dir <folder>.");
  const record = saved ?? makeRunRecord(resolve(args.prompt!), withSkill ? resolve(args["skill-dir"]!) : undefined);
  if (withSkill && !record.skill) fail("The record says this design was made with no skill. Use --skill plain.");
  if (!withSkill && record.skill) fail("The record says this design was made with a skill, so it can't be the plain one.");
  return record;
}

/** Works out which imported version of the skill made the design, from the files it used. */
async function findVersion(skill: SkillRow, record: RunRecord): Promise<{ skillVersion: string; skillCommit: string | null }> {
  const match = await findSkillCommit(adminDb, skill.id, record.skill!.files);
  if (!match) {
    console.warn(`! ${skill.id} wasn't imported from GitHub, so its files can't be checked. Saving version ${skill.version}.`);
    return { skillVersion: skill.version, skillCommit: null };
  }
  if (match.commit === null) {
    const { commit, paths } = match.closest;
    fail(
      `The files this design used aren't any imported version of ${skill.id}. Closest is ${commit.slice(0, 7)}, where ${paths.length} differ: ${paths.slice(0, 5).join(", ")}${paths.length > 5 ? "…" : ""}`,
    );
  }
  const skillVersion = match.commit === skill.sourceCommit ? skill.version : (record.skill!.version ?? match.commit.slice(0, 7));
  step(`Made with ${skill.id} ${skillVersion} (${match.commit.slice(0, 7)}), all ${Object.keys(record.skill!.files).length} files match`);
  return { skillVersion, skillCommit: match.commit };
}

/** Builds a React design (App.tsx or a folder) into work/dist/index.html. Returns the App file. */
function buildDesign(src: string, work: string, title: string): string {
  // Lay out a fresh build folder: scaffold + the design's files in src/.
  cpSync(join(TEMPLATE, "scaffold"), work, { recursive: true });
  const srcDir = join(work, "src");
  if (statSync(src).isDirectory()) {
    cpSync(src, srcDir, { recursive: true });
  } else {
    mkdirSync(srcDir);
    cpSync(src, join(srcDir, `App${src.endsWith(".jsx") ? ".jsx" : ".tsx"}`));
  }
  const appFile = ["App.tsx", "App.jsx"].map((f) => join(srcDir, f)).find(existsSync);
  if (!appFile) fail("The design needs an App.tsx (or App.jsx) with a default export.");

  const indexPath = join(work, "index.html");
  writeFileSync(indexPath, readFileSync(indexPath, "utf8").replace("%DIFFED_TITLE%", title));

  // Extra packages the design imports.
  const depsFile = join(srcDir, "deps.json");
  if (existsSync(depsFile)) {
    const deps = Object.entries(JSON.parse(readFileSync(depsFile, "utf8")) as Record<string, string>);
    if (deps.length) {
      step(`Installing ${deps.map(([n]) => n).join(", ")}`);
      execFileSync("npm", ["install", "--no-audit", "--no-fund", ...deps.map(([n, v]) => `${n}@${v}`)], {
        cwd: TEMPLATE,
        stdio: "inherit",
      });
    }
  }

  // Build into one self-contained HTML file.
  step("Building");
  try {
    execFileSync(process.execPath, [join(TEMPLATE, "node_modules/vite/bin/vite.js"), "build"], { cwd: work, stdio: "inherit" });
  } catch {
    fail(`Build failed. The build folder is kept for debugging: ${work}`);
  }
  return appFile;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

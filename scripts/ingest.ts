/**
 * Turns one AI-written React design into a run on the site.
 *
 *   npm run ingest -- --example fintech --skill swiss-grid --model claude-opus-5-5 --src ./out/App.tsx
 *   npm run ingest -- --example fintech --skill plain ...      (the no-skill run)
 *   npm run ingest -- ... --dry                                (build + screenshot only, nothing uploaded)
 *
 * --src is App.tsx, or a folder holding App.tsx plus any other files it
 * imports. An optional deps.json in that folder ({ "framer-motion": "^12" })
 * lists extra npm packages; they're added to the build template.
 *
 * Steps: build with Vite into one index.html, screenshot it at the example's
 * viewport, upload both plus the source to R2 under runs/<hash>/, insert the
 * run in Neon as current, then refresh the site.
 */
import "./lib/env";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { insertCurrentRun } from "../src/db/runs";
import { examples, runs, skills } from "../src/db/schema";
import { adminDb } from "./lib/db";
import { revalidateSite } from "./lib/revalidate";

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
    dry: { type: "boolean", default: false },
  },
});

async function main() {
  if (!args.example || !args.skill || !args.model || !args.src) {
    fail("Usage: npm run ingest -- --example <id> --skill <id|plain> --model <model> --src <App.tsx or folder> [--dry]");
  }
  if (!existsSync(join(TEMPLATE, "node_modules"))) {
    fail("Build template isn't installed. Run: npm --prefix ingest/template install && npx --prefix ingest/template playwright install chromium");
  }

  // 1. Check the example and skill exist.
  const [example] = await adminDb.select().from(examples).where(eq(examples.id, args.example));
  if (!example) fail(`No example "${args.example}". Add it to the database first.`);

  const skillId = args.skill === "plain" ? null : args.skill;
  let skillVersion: string | null = null;
  if (skillId) {
    const [skill] = await adminDb.select().from(skills).where(eq(skills.id, skillId));
    if (!skill) fail(`No skill "${skillId}". Add it to the database first.`);
    skillVersion = skill.version;
  }

  // 2. Lay out a fresh build folder: scaffold + the design's files in src/.
  const src = resolve(args.src);
  if (!existsSync(src)) fail(`--src not found: ${src}`);
  const work = join(TEMPLATE, ".work", `${example.id}-${args.skill}-${Date.now()}`);
  mkdirSync(work, { recursive: true });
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

  const title = `${example.label} · ${args.skill}`;
  const indexPath = join(work, "index.html");
  writeFileSync(indexPath, readFileSync(indexPath, "utf8").replace("%DIFFED_TITLE%", title));

  // 3. Extra packages the design imports.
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

  // 4. Build into one self-contained HTML file.
  step("Building");
  try {
    execFileSync(process.execPath, [join(TEMPLATE, "node_modules/vite/bin/vite.js"), "build"], { cwd: work, stdio: "inherit" });
  } catch {
    fail(`Build failed. The build folder is kept for debugging: ${work}`);
  }
  const htmlPath = join(work, "dist/index.html");
  const html = readFileSync(htmlPath);

  // 5. Screenshot at the example's viewport.
  step(`Screenshotting at ${example.viewportWidth}×${example.viewportHeight}`);
  const posterPath = join(work, "poster.jpg");
  try {
    execFileSync(
      process.execPath,
      [join(TEMPLATE, "screenshot.mjs"), htmlPath, posterPath, String(example.viewportWidth), String(example.viewportHeight)],
      { cwd: TEMPLATE, stdio: "inherit" },
    );
  } catch {
    fail(`Screenshot failed. The build folder is kept for debugging: ${work}`);
  }

  const hash = createHash("sha256").update(html).digest("hex").slice(0, 16);
  console.log(`  index.html ${(html.length / 1024).toFixed(0)} KB, hash ${hash}`);

  if (args.dry) {
    console.log(`\n✓ Dry run. Nothing uploaded.\n  Open: ${htmlPath}\n  Poster: ${posterPath}`);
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
    putRunFile(hash, "App.tsx", readFileSync(appFile)),
  ]);

  // 8. Record the run and make it current, in one atomic batch.
  step("Writing run to Neon");
  const runId = await insertCurrentRun(adminDb, { exampleId: example.id, skillId, skillVersion, model: args.model, hash });

  rmSync(work, { recursive: true, force: true });
  await revalidateSite();

  const base = process.env.NEXT_PUBLIC_OUTPUTS_URL?.replace(/\/$/, "");
  console.log(`\n✓ Run ${runId} is live.\n  ${base}/runs/${hash}/index.html\n  ${base}/runs/${hash}/poster.jpg`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

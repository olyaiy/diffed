/**
 * Adds the whole-page screenshot (full.jpg) to runs made before ingest took one.
 *
 *   npm run capture-full              (every run without one)
 *   npm run capture-full -- --all     (redo them all)
 *
 * Reads each run's index.html from the public bucket, screenshots it at its
 * example's viewport and uploads full.jpg next to the poster.
 */
import "./lib/env";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { examples, runs } from "../src/db/schema";
import { adminDb } from "./lib/db";
import { putRunFile } from "./lib/r2";

const TEMPLATE = resolve("ingest/template");
const OUTPUTS = process.env.NEXT_PUBLIC_OUTPUTS_URL?.replace(/\/$/, "");
const runFileUrl = (hash: string, file: string) => `${OUTPUTS}/runs/${hash}/${file}`;
const { values: args } = parseArgs({ options: { all: { type: "boolean", default: false } } });

async function main() {
  if (!OUTPUTS) throw new Error("NEXT_PUBLIC_OUTPUTS_URL is not set.");
  const rows = await adminDb
    .select({ hash: runs.hash, width: examples.viewportWidth, height: examples.viewportHeight })
    .from(runs)
    .innerJoin(examples, eq(runs.exampleId, examples.id));
  const hashes = new Map(rows.map((r) => [r.hash, r]));
  const work = join(TEMPLATE, ".work", `capture-full-${Date.now()}`);
  mkdirSync(work, { recursive: true });
  let done = 0;
  for (const { hash, width, height } of hashes.values()) {
    if (!args.all && (await fetch(runFileUrl(hash, "full.jpg"), { method: "HEAD" })).ok) continue;
    const res = await fetch(runFileUrl(hash, "index.html"));
    if (!res.ok) {
      console.log(`  skip ${hash}: no index.html (${res.status})`);
      continue;
    }
    const html = join(work, `${hash}.html`);
    writeFileSync(html, await res.text());
    const poster = join(work, `${hash}-poster.jpg`);
    const full = join(work, `${hash}-full.jpg`);
    try {
      execFileSync(process.execPath, [join(TEMPLATE, "screenshot.mjs"), html, poster, String(width), String(height), full], { cwd: TEMPLATE, stdio: "inherit" });
    } catch {
      // A design that throws while rendering still gets its picture taken; the error is printed above.
    }
    await putRunFile(hash, "full.jpg", readFileSync(full));
    done++;
    console.log(`→ ${hash} full.jpg ${(readFileSync(full).length / 1024).toFixed(0)} KB`);
  }
  rmSync(work, { recursive: true, force: true });
  console.log(`\n✓ ${done} full-page screenshots uploaded.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

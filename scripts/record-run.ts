/**
 * Saves what a run is about to be given: its prompt and a hash of every skill
 * file. scripts/clean-run.sh calls this first; ingest reads it afterwards.
 *
 *   tsx scripts/record-run.ts <out.run.json> <prompt.txt> [skill-dir]
 */
import { writeFileSync } from "node:fs";
import { makeRunRecord } from "./lib/run-record";

const [out, prompt, skillDir] = process.argv.slice(2);
if (!out || !prompt) {
  console.error("Usage: tsx scripts/record-run.ts <out.run.json> <prompt.txt> [skill-dir]");
  process.exit(1);
}
writeFileSync(out, JSON.stringify(makeRunRecord(prompt, skillDir || undefined), null, 2));

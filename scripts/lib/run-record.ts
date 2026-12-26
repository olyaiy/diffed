import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "../../src/lib/skills/github";
import { workFolder } from "./run-log";
import { hashSkillFolder } from "./skill-folder";

/** What a run was given: saved by clean-run.sh as <workdir>.run.json before the run starts. */
export interface RunRecord {
  /** Exact prompt sent to the model. */
  prompt: string;
  /** Null for a plain run. */
  skill: { files: Record<string, string>; version: string | null } | null;
}

export function makeRunRecord(promptFile: string, skillDir?: string): RunRecord {
  return {
    // The shell drops trailing newlines from "$(cat file)", so the model never sees them.
    prompt: readFileSync(promptFile, "utf8").replace(/\n+$/, ""),
    skill: skillDir
      ? { files: hashSkillFolder(skillDir), version: parseFrontmatter(readFileSync(join(skillDir, "SKILL.md"), "utf8")).version || null }
      : null,
  };
}

export function readRunRecord(src: string): RunRecord | null {
  const file = `${workFolder(src)}.run.json`;
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as RunRecord) : null;
}

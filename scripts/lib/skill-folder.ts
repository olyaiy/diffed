import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Finding, SkillFile } from "../../src/lib/skills/scan";

/** Every file in a skill folder on this computer. Links are reported apart, since their contents can't be trusted. */
export function readSkillFolder(root: string): { files: SkillFile[]; links: Finding[] } {
  const files: SkillFile[] = [];
  const links: Finding[] = [];
  (function walk(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push({ path: relative(root, full), bytes: readFileSync(full) });
      else links.push({ path: relative(root, full), reason: "is a link or special file, so its contents can't be checked" });
    }
  })(root);
  return { files, links };
}

/** Git's own hash for a file, the same one skill_files stores. */
function blobSha(bytes: Uint8Array): string {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/** Path → git blob hash for a skill folder, to find which imported commit it is. */
export function hashSkillFolder(root: string): Record<string, string> {
  const { files } = readSkillFolder(root);
  // macOS adds .DS_Store to any folder opened in Finder; it's never part of a skill.
  return Object.fromEntries(files.filter((f) => !/(^|\/)\.DS_Store$/.test(f.path)).map((f) => [f.path, blobSha(f.bytes)]));
}

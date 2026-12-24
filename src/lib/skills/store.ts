import { putSkillFile, skillFileExists, skillFileType } from "@/lib/r2";
import { downloadSkillFile, type SkillSource } from "./github";
import type { SkillFile } from "./scan";

const MAX_TOTAL = 64 * 1024 * 1024;

async function pool<T>(items: T[], run: (item: T, index: number) => Promise<void>) {
  const queue = [...items.entries()];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await run(next[1], next[0]);
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

/** Download every file of a skill folder, in the order of `source.tree`, without storing anything. */
export async function downloadSkillFiles(source: SkillSource): Promise<SkillFile[]> {
  if (source.tree.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL) throw new Error("the folder is over 64 MB.");
  const files: SkillFile[] = new Array(source.tree.length);
  await pool(source.tree, async (file, i) => {
    files[i] = { path: file.path, bytes: await downloadSkillFile(source, file.path) };
  });
  return files;
}

/**
 * Copy the files of an imported skill folder into R2, from `downloadSkillFiles`.
 * Files already stored (same git blob) are skipped, so re-importing a new
 * commit only uploads what changed. Returns the rows for skill_files.
 */
export async function storeSkillFiles(skillId: string, source: SkillSource, files: SkillFile[]) {
  await pool(source.tree, async (file, i) => {
    if (await skillFileExists(file.sha)) return;
    await putSkillFile(file.sha, files[i].bytes, skillFileType(file.path));
  });
  return source.tree.map((f) => ({ skillId, commit: source.commit, path: f.path, blobSha: f.sha, size: f.size }));
}

import { putSkillFile, skillFileExists, skillFileType } from "@/lib/r2";
import { downloadSkillFile, type SkillSource } from "./github";

/**
 * Copy every file of an imported skill folder into R2. Files already stored
 * (same git blob) are skipped, so re-importing a new commit only uploads what
 * changed. Returns the rows for skill_files.
 */
export async function storeSkillFiles(skillId: string, source: SkillSource) {
  const queue = [...source.tree];
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      if (await skillFileExists(file.sha)) continue;
      await putSkillFile(file.sha, await downloadSkillFile(source, file.path), skillFileType(file.path));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return source.tree.map((f) => ({ skillId, commit: source.commit, path: f.path, blobSha: f.sha, size: f.size }));
}

/**
 * Checks a skill folder on this computer for signs of malware. Exits 1 if it
 * finds any. scripts/clean-run.sh calls this before running a skill.
 *
 *   npm run scan-skill -- ./path/to/skill
 */
import { scanSkillFiles } from "../src/lib/skills/scan";
import { readSkillFolder } from "./lib/skill-folder";

const root = process.argv[2];
if (!root) {
  console.error("Usage: npm run scan-skill -- <skill folder>");
  process.exit(1);
}

const { files, links } = readSkillFolder(root);

if (!files.some((f) => f.path === "SKILL.md")) {
  console.error(`✗ ${root} has no SKILL.md.`);
  process.exit(1);
}

const findings = [...links, ...scanSkillFiles(files)];
if (findings.length > 0) {
  console.error(`✗ ${root} shows signs of malware. Don't run it.`);
  for (const f of findings) console.error(`  ${f.path} ${f.reason}`);
  process.exit(1);
}
console.log(`✓ No signs of malware in ${files.length} files.`);

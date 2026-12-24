import { eq, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import { publishers, skillFiles, skills } from "@/db/schema";
import { fetchSkill } from "./github";
import { describeFindings, scanSkillFiles } from "./scan";
import { fetchStats } from "./stats";
import { downloadSkillFiles, storeSkillFiles } from "./store";

type Db = NeonHttpDatabase<typeof schema>;

export const CATEGORIES = ["Layout", "Typography", "Theme", "Style"] as const;
export type Category = (typeof CATEGORIES)[number];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Import a skill folder from GitHub, pinned to the last commit that touched it:
 * its files are checked for malware signs, then go to R2, its publisher is found or created from the repo owner,
 * and the skill row records the source. Shared by the admin form and
 * scripts/import-skill.ts. Throws with a readable message on any problem.
 */
export async function importSkillFromGitHub(db: Db, url: string, category: Category, idOverride?: string): Promise<string> {
  if (!CATEGORIES.includes(category)) throw new Error("Pick a category.");

  const source = await fetchSkill(url);
  const fm = source.frontmatter;
  const id = idOverride || fm.name || source.path.split("/").pop() || "";
  if (!SLUG.test(id)) throw new Error(`"${id}" can't be used as an ID. Enter one by hand, like frontend-design.`);
  if (!fm.description) throw new Error("That SKILL.md has no description in its header.");

  const [taken] = await db.select({ id: skills.id }).from(skills).where(eq(skills.id, id));
  if (taken) throw new Error(`A skill with the ID "${id}" already exists.`);

  // Before anything is saved: a flagged skill leaves no trace in R2 or the database.
  let files;
  try {
    files = await downloadSkillFiles(source);
  } catch (err) {
    throw new Error(`Couldn't download the skill's files: ${err instanceof Error ? err.message : "unknown error"}`);
  }
  const findings = scanSkillFiles(files);
  if (findings.length > 0) throw new Error(`Import blocked, this skill shows signs of malware: ${describeFindings(findings)}`);

  const owner = source.owner.toLowerCase();
  let [publisher] = await db.select().from(publishers).where(sql`lower(${publishers.githubOwner}) = ${owner}`);
  if (!publisher) {
    [publisher] = await db
      .insert(publishers)
      .values({ id: owner.replace(/[^a-z0-9-]/g, "-"), name: source.owner, githubOwner: owner, url: `https://github.com/${source.owner}` })
      .onConflictDoUpdate({ target: publishers.id, set: { githubOwner: owner } })
      .returning();
  }

  let fileRows;
  try {
    fileRows = await storeSkillFiles(id, source, files);
  } catch (err) {
    throw new Error(`Couldn't copy the skill's files: ${err instanceof Error ? err.message : "unknown error"}`);
  }
  const stats = await fetchStats(`${source.owner}/${source.repo}`, id);
  const insertSkill = db.insert(skills).values({
    id,
    // "frontend-design" reads as "Frontend Design"; the ID keeps the slug.
    name: (fm.name || id).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    author: publisher.name,
    category,
    // The skill's own version when its header has one, otherwise the commit.
    version: fm.version || source.commit.slice(0, 7),
    description: fm.description,
    sourceUrl: `https://github.com/${source.owner}/${source.repo}/tree/${source.commit}/${source.path}`,
    skillMd: source.skillMd,
    publisherId: publisher.id,
    sourceRepo: `${source.owner}/${source.repo}`,
    sourcePath: source.path,
    sourceCommit: source.commit,
    sourceCommitAt: source.commitAt,
    sourceFiles: source.files,
    license: fm.license || null,
    stars: stats.stars,
    installs: stats.installs,
    statsUpdatedAt: new Date(),
  });
  await db.batch([insertSkill, db.insert(skillFiles).values(fileRows)]);
  return id;
}

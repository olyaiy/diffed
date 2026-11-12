import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Style } from "@/lib/style";

/**
 * Who publishes skills. A skill is verified when it was imported from a repo
 * owned by a verified publisher (see `isVerified`). `verified` is set by hand.
 */
export const publishers = pgTable("publishers", {
  id: text().primaryKey(), // slug, e.g. "anthropic"
  name: text().notNull(),
  /** GitHub user or org that owns the publisher's repos, e.g. "anthropics". */
  githubOwner: text().unique(),
  url: text(),
  verified: boolean().notNull().default(false),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * A design skill. Added and edited by hand for now; the seed and ingest
 * scripts upsert these rows. Bump `version` whenever the skill text changes
 * so runs record which version made them.
 */
export const skills = pgTable("skills", {
  id: text().primaryKey(), // slug, e.g. "swiss-grid"
  name: text().notNull(),
  author: text().notNull(),
  category: text().$type<"Layout" | "Typography" | "Theme" | "Style">().notNull(),
  version: text().notNull(),
  description: text().notNull(),
  sourceUrl: text(),
  publisherId: text().references(() => publishers.id, { onDelete: "set null" }),
  /** Where an imported skill came from: "owner/repo", the folder in it, and the commit it was read at. */
  sourceRepo: text(),
  sourcePath: text(),
  sourceCommit: text(),
  sourceCommitAt: timestamp({ withTimezone: true }),
  /** Files in the skill's folder at that commit, e.g. ["SKILL.md", "LICENSE.txt"]. */
  sourceFiles: jsonb().$type<string[]>(),
  license: text(),
  /** Installs as counted by skills.sh, and stars on the source repo. Refreshed from the admin. */
  installs: integer(),
  stars: integer(),
  statsUpdatedAt: timestamp({ withTimezone: true }),
  /** Full SKILL.md, shown on the skill page. */
  skillMd: text(),
  /** Placeholder ranking numbers until real voting exists. */
  votes: integer().notNull().default(0),
  lift: integer().notNull().default(0),
  /** Mock preview tokens used by the current UI. Drop once real outputs replace them. */
  style: jsonb().$type<Style>(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** A page every skill is asked to make. Each skill gets one current run per example. */
export const examples = pgTable("examples", {
  id: text().primaryKey(), // slug, e.g. "fintech"
  label: text().notNull(),
  /** Exact prompt sent to the model. */
  prompt: text(),
  viewportWidth: integer().notNull().default(1600),
  viewportHeight: integer().notNull().default(1138),
  position: integer().notNull().default(0),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * One generated design. Rows never change after insert except `isCurrent`:
 * re-running a skill on an example inserts a new run and moves the flag.
 * Files live in R2 under runs/<hash>/ (index.html, poster.jpg, App.tsx).
 */
export const runs = pgTable(
  "runs",
  {
    id: uuid().primaryKey().defaultRandom(),
    exampleId: text()
      .notNull()
      .references(() => examples.id, { onDelete: "cascade" }),
    /** Null is the plain run, made with no skill. */
    skillId: text().references(() => skills.id, { onDelete: "cascade" }),
    skillVersion: text(),
    model: text().notNull(),
    hash: text().notNull().unique(),
    isCurrent: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // At most one current run per example, skill (plain included) and model.
    uniqueIndex("runs_one_current")
      .on(t.exampleId, sql`coalesce(${t.skillId}, '')`, t.model)
      .where(sql`${t.isCurrent}`),
    index("runs_skill_idx").on(t.skillId),
  ],
);

export type PublisherRow = typeof publishers.$inferSelect;
export type SkillRow = typeof skills.$inferSelect;
export type ExampleRow = typeof examples.$inferSelect;
export type RunRow = typeof runs.$inferSelect;

/** Verified means: the skill was read from a repo the verified publisher owns. */
export function isVerified(skill: Pick<SkillRow, "sourceRepo">, publisher: PublisherRow | null | undefined): boolean {
  if (!publisher?.verified || !publisher.githubOwner || !skill.sourceRepo) return false;
  return skill.sourceRepo.split("/")[0].toLowerCase() === publisher.githubOwner.toLowerCase();
}

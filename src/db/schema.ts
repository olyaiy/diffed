import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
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
  /** Publisher's own logo. Falls back to the GitHub avatar of `githubOwner`. */
  logoUrl: text(),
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
  /** When the skill was added. Real skills are listed in this order. */
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Every file in a skill's folder, per imported commit, so a design can always
 * be traced to the exact files that made it. Contents live in R2 under
 * skill-files/<blobSha>, keyed by git's own blob hash, so identical files
 * across commits and skills are stored once.
 */
export const skillFiles = pgTable(
  "skill_files",
  {
    skillId: text()
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    commit: text().notNull(),
    /** Path inside the skill folder, e.g. "reference/polish.md". */
    path: text().notNull(),
    blobSha: text().notNull(),
    size: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.skillId, t.commit, t.path] })],
);

/**
 * Commands a skill offers that change an existing design, e.g. Impeccable's
 * /polish or /bolder. Each one is shown on the skill's page as the plain
 * design next to the same design after running the command.
 */
export const skillCommands = pgTable(
  "skill_commands",
  {
    skillId: text()
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    /** As typed, without the slash, e.g. "bolder". */
    command: text().notNull(),
    description: text().notNull(),
    position: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.skillId, t.command] })],
);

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
    /** Null for a design made from the example's prompt; otherwise the command run on `baseRunId`. */
    command: text(),
    /** The design a command started from (the plain design at upload time). */
    baseRunId: uuid().references((): AnyPgColumn => runs.id, { onDelete: "set null" }),
    model: text().notNull(),
    hash: text().notNull().unique(),
    isCurrent: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // At most one current run per example, skill (plain included), command and model.
    uniqueIndex("runs_one_current")
      .on(t.exampleId, sql`coalesce(${t.skillId}, '')`, sql`coalesce(${t.command}, '')`, t.model)
      .where(sql`${t.isCurrent}`),
    index("runs_skill_idx").on(t.skillId),
  ],
);

export type PublisherRow = typeof publishers.$inferSelect;
export type SkillRow = typeof skills.$inferSelect;
export type ExampleRow = typeof examples.$inferSelect;
export type SkillFileRow = typeof skillFiles.$inferSelect;
export type SkillCommandRow = typeof skillCommands.$inferSelect;
export type RunRow = typeof runs.$inferSelect;

/** Verified means: the skill was read from a repo the verified publisher owns. */
export function isVerified(skill: Pick<SkillRow, "sourceRepo">, publisher: PublisherRow | null | undefined): boolean {
  if (!publisher?.verified || !publisher.githubOwner || !skill.sourceRepo) return false;
  return skill.sourceRepo.split("/")[0].toLowerCase() === publisher.githubOwner.toLowerCase();
}

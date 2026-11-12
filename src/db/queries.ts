import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "./client";
import { examples, publishers, runs, skills } from "./schema";

/**
 * Every read the site makes goes through here, cached under one tag.
 * The data only changes when you run a script, and each script ends by
 * calling the revalidate route, which marks CATALOG_TAG stale.
 */
export const CATALOG_TAG = "catalog";

const cached = <A extends unknown[], R>(key: string, fn: (...args: A) => Promise<R>) =>
  unstable_cache(fn, [key], { tags: [CATALOG_TAG] });

export const getSkills = cached("skills", () => db().select().from(skills).orderBy(desc(skills.lift)));

export const getSkill = cached("skill", async (id: string) => {
  const [row] = await db().select().from(skills).where(eq(skills.id, id));
  return row;
});

export const getExamples = cached("examples", () => db().select().from(examples).orderBy(asc(examples.position)));

export const getExample = cached("example", async (id: string) => {
  const [row] = await db().select().from(examples).where(eq(examples.id, id));
  return row;
});

/** Current runs for one skill, or the plain runs when skillId is null. */
export const getCurrentRuns = cached("current-runs", (skillId: string | null) =>
  db()
    .select()
    .from(runs)
    .where(and(eq(runs.isCurrent, true), skillId === null ? isNull(runs.skillId) : eq(runs.skillId, skillId))),
);

export const getPublishers = cached("publishers", () => db().select().from(publishers));

/** Every current run, newest first. */
export const getAllCurrentRuns = cached("all-current-runs", () =>
  db().select().from(runs).where(eq(runs.isCurrent, true)).orderBy(desc(runs.createdAt)),
);

/** Public URL of a run's file in R2, e.g. runFileUrl(run.hash, "poster.jpg"). */
export function runFileUrl(hash: string, file: "index.html" | "poster.jpg" | "App.tsx"): string {
  const base = process.env.NEXT_PUBLIC_OUTPUTS_URL;
  if (!base) throw new Error("NEXT_PUBLIC_OUTPUTS_URL is not set.");
  return `${base.replace(/\/$/, "")}/runs/${hash}/${file}`;
}

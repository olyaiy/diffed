import { and, desc, eq, isNull } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { runs, skillFiles } from "./schema";

type Db = NeonHttpDatabase<typeof schema>;

/** Runs in the same slot: one example, one skill (or plain), one command (or none), one model. */
function slot(exampleId: string, skillId: string | null, model: string, command: string | null = null) {
  return and(
    eq(runs.exampleId, exampleId),
    skillId === null ? isNull(runs.skillId) : eq(runs.skillId, skillId),
    command === null ? isNull(runs.command) : eq(runs.command, command),
    eq(runs.model, model),
  );
}

/**
 * The current plain design a command run started from. Only one made by the
 * same model counts, so the before and after differ by the command alone.
 */
export async function findBaseRunId(db: Db, exampleId: string, model: string): Promise<string | null> {
  const [base] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(and(slot(exampleId, null, model), eq(runs.isCurrent, true)))
    .orderBy(desc(runs.createdAt))
    .limit(1);
  return base?.id ?? null;
}

/**
 * Which imported commit of a skill these files are, given path → git blob hash.
 * Every file has to match. When none does, `closest` says what differs.
 * Null when the skill has no stored files (it was added by hand).
 */
export async function findSkillCommit(
  db: Db,
  skillId: string,
  files: Record<string, string>,
): Promise<{ commit: string } | { commit: null; closest: { commit: string; paths: string[] } } | null> {
  const rows = await db.select().from(skillFiles).where(eq(skillFiles.skillId, skillId));
  const byCommit = new Map<string, Map<string, string>>();
  for (const r of rows) byCommit.set(r.commit, (byCommit.get(r.commit) ?? new Map()).set(r.path, r.blobSha));

  let closest: { commit: string; paths: string[] } | null = null;
  for (const [commit, stored] of byCommit) {
    const paths = [...new Set([...stored.keys(), ...Object.keys(files)])].filter((p) => stored.get(p) !== files[p]);
    if (paths.length === 0) return { commit };
    if (!closest || paths.length < closest.paths.length) closest = { commit, paths };
  }
  return closest && { commit: null, closest };
}

/**
 * Insert a run and make it the current one for its slot, in one atomic batch.
 * Shared by the ingest script and the admin upload form.
 */
export async function insertCurrentRun(
  db: Db,
  values: {
    exampleId: string;
    skillId: string | null;
    skillVersion: string | null;
    skillCommit: string | null;
    prompt: string | null;
    model: string;
    hash: string;
    command?: string | null;
    baseRunId?: string | null;
  },
): Promise<string> {
  const [, [run]] = await db.batch([
    db.update(runs).set({ isCurrent: false }).where(and(slot(values.exampleId, values.skillId, values.model, values.command ?? null), eq(runs.isCurrent, true))),
    db.insert(runs).values({ ...values, isCurrent: true }).returning({ id: runs.id }),
  ]);
  return run.id;
}

/** Make an older run current again. */
export async function makeRunCurrent(db: Db, runId: string): Promise<void> {
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) throw new Error("Run not found.");
  await db.batch([
    db.update(runs).set({ isCurrent: false }).where(and(slot(run.exampleId, run.skillId, run.model, run.command), eq(runs.isCurrent, true))),
    db.update(runs).set({ isCurrent: true }).where(eq(runs.id, runId)),
  ]);
}

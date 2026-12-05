import { and, eq, isNull } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { runs } from "./schema";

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
 * Insert a run and make it the current one for its slot, in one atomic batch.
 * Shared by the ingest script and the admin upload form.
 */
export async function insertCurrentRun(
  db: Db,
  values: {
    exampleId: string;
    skillId: string | null;
    skillVersion: string | null;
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

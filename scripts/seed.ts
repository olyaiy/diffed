/**
 * Loads the examples into a new database. Safe to re-run: rows are upserted,
 * and prompts you've added are kept. Skills come from `npm run import-skill`.
 *
 *   npm run db:seed
 */
import "./lib/env";
import { sql } from "drizzle-orm";
import { examples as exampleList } from "../src/data/examples";
import { examples } from "../src/db/schema";
import { adminDb } from "./lib/db";
import { revalidateSite } from "./lib/revalidate";

async function main() {
  await adminDb
    .insert(examples)
    .values(exampleList.map((e, i) => ({ id: e.id, label: e.label, position: i })))
    .onConflictDoUpdate({
      target: examples.id,
      set: { label: sql`excluded.label`, position: sql`excluded.position` },
    });

  console.log(`Seeded ${exampleList.length} examples.`);
  await revalidateSite();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

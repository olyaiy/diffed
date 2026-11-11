/**
 * Loads the current mock skills and examples into Neon so the site keeps
 * working once it reads from the database. Safe to re-run: rows are upserted.
 *
 *   npm run db:seed
 */
import "./lib/env";
import { sql } from "drizzle-orm";
import { examples as mockExamples } from "../src/data/examples";
import { skills as mockSkills } from "../src/data/skills";
import { examples, skills } from "../src/db/schema";
import { adminDb } from "./lib/db";
import { revalidateSite } from "./lib/revalidate";

async function main() {
  const skillRows = mockSkills.map((s) => ({
    id: s.id,
    name: s.name,
    author: s.author,
    category: s.category,
    version: s.version,
    description: s.description,
    votes: s.votes,
    lift: s.lift,
    style: s.style,
  }));

  await adminDb
    .insert(skills)
    .values(skillRows)
    .onConflictDoUpdate({
      target: skills.id,
      set: {
        name: sql`excluded.name`,
        author: sql`excluded.author`,
        category: sql`excluded.category`,
        version: sql`excluded.version`,
        description: sql`excluded.description`,
        votes: sql`excluded.votes`,
        lift: sql`excluded.lift`,
        style: sql`excluded.style`,
        updatedAt: sql`now()`,
      },
    });

  const exampleRows = mockExamples.map((e, i) => ({ id: e.id, label: e.label, position: i }));

  await adminDb
    .insert(examples)
    .values(exampleRows)
    .onConflictDoUpdate({
      target: examples.id,
      set: { label: sql`excluded.label`, position: sql`excluded.position` },
    });

  console.log(`Seeded ${skillRows.length} skills and ${exampleRows.length} examples.`);
  await revalidateSite();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

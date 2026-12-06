/**
 * Imports a skill from GitHub, the same way the admin form does.
 *
 *   npm run import-skill -- --url https://github.com/owner/repo/tree/main/skills/name --category Style [--id name]
 */
import "./lib/env";
import { parseArgs } from "node:util";
import { importSkillFromGitHub, type Category } from "../src/lib/skills/import";
import { adminDb } from "./lib/db";
import { revalidateSite } from "./lib/revalidate";

const { values: args } = parseArgs({ options: { url: { type: "string" }, category: { type: "string" }, id: { type: "string" } } });
if (!args.url || !args.category) {
  console.error("Usage: npm run import-skill -- --url <github url> --category <Layout|Typography|Theme|Style> [--id <slug>]");
  process.exit(1);
}

importSkillFromGitHub(adminDb, args.url, args.category as Category, args.id)
  .then(async (id) => {
    console.log(`✓ Imported ${id}`);
    await revalidateSite();
  })
  .catch((err) => {
    console.error(`✗ ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  });

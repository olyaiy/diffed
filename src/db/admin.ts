import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Read-write database handle for /admin. Only call it from code that has
 * already passed requireAdmin(). The role can change rows but not the schema.
 */
function connect() {
  const url = process.env.DATABASE_URL_WRITER;
  if (!url) throw new Error("DATABASE_URL_WRITER is not set. See .env.example.");
  return drizzle({ client: neon(url), schema, casing: "snake_case" });
}

let instance: ReturnType<typeof connect> | undefined;

export function writerDb() {
  instance ??= connect();
  return instance;
}

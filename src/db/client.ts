import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * The web app's database handle. DATABASE_URL should be a read-only role:
 * the site never writes. Writes happen only in scripts/, with
 * DATABASE_URL_ADMIN, on your machine.
 */
function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  return drizzle({ client: neon(url), schema, casing: "snake_case" });
}

let instance: ReturnType<typeof connect> | undefined;

export function db() {
  instance ??= connect();
  return instance;
}

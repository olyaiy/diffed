import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../../src/db/schema";
import { requireEnv } from "./env";

/** Write access to the database. Scripts only; the web app never gets this URL. */
export const adminDb = drizzle({ client: neon(requireEnv("DATABASE_URL_ADMIN")), schema, casing: "snake_case" });

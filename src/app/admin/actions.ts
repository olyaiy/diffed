"use server";

import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { writerDb } from "@/db/admin";
import { CATALOG_TAG } from "@/db/queries";
import { insertCurrentRun, makeRunCurrent } from "@/db/runs";
import { examples, publishers, runs, skills } from "@/db/schema";
import { requireAdmin } from "@/lib/admin/auth";
import { createSessionToken, passwordMatches, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/admin/session";
import { deleteRunFiles, putRunFile } from "@/lib/r2";
import { fetchSkill } from "@/lib/skills/github";
import { fetchStats } from "@/lib/skills/stats";

export type FormState = { error?: string; ok?: string };

const CATEGORIES = ["Layout", "Typography", "Theme", "Style"] as const;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_HTML = 8 * 1024 * 1024;
const MAX_POSTER = 4 * 1024 * 1024;

/** Public pages read through a cache; expire it so they show the change on the next visit. */
function refreshSite() {
  revalidateTag(CATALOG_TAG, { expire: 0 });
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

// ---- Session ----

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!password || !secret) return { error: "Admin login isn't configured. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET." };

  if (!(await passwordMatches(text(form, "password"), password, secret))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return { error: "That password is wrong." };
  }

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/admin");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

// ---- Skills ----

export async function saveSkill(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();

  const originalId = text(form, "originalId");
  const values = {
    id: text(form, "id"),
    name: text(form, "name"),
    author: text(form, "author"),
    category: text(form, "category") as (typeof CATEGORIES)[number],
    version: text(form, "version"),
    description: text(form, "description"),
    sourceUrl: text(form, "sourceUrl") || null,
    skillMd: text(form, "skillMd") || null,
  };

  if (!SLUG.test(values.id)) return { error: "ID must be lowercase letters, numbers and hyphens, like swiss-grid." };
  if (!values.name || !values.author || !values.version || !values.description) {
    return { error: "Name, author, version and description are all required." };
  }
  if (!CATEGORIES.includes(values.category)) return { error: "Pick a category." };
  if (values.sourceUrl && !/^https?:\/\//.test(values.sourceUrl)) return { error: "Source URL must start with http:// or https://." };

  const db = writerDb();
  if (!originalId) {
    const [taken] = await db.select({ id: skills.id }).from(skills).where(eq(skills.id, values.id));
    if (taken) return { error: `A skill with the ID "${values.id}" already exists.` };
    await db.insert(skills).values(values);
  } else {
    if (values.id !== originalId) return { error: "The ID can't change after a skill is created." };
    await db
      .update(skills)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(skills.id, originalId));
  }

  refreshSite();
  if (!originalId) redirect(`/admin/skills/${values.id}`);
  return { ok: "Saved." };
}

/**
 * Import a skill from its GitHub folder (or skills.sh page), pinned to the last
 * commit that touched it. The publisher is matched by the repo's owner; an
 * unknown owner becomes a new, unverified publisher.
 */
export async function importSkill(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();

  const category = text(form, "category") as (typeof CATEGORIES)[number];
  if (!CATEGORIES.includes(category)) return { error: "Pick a category." };

  let source;
  try {
    source = await fetchSkill(text(form, "url"));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't read that skill." };
  }

  const fm = source.frontmatter;
  const id = text(form, "id") || fm.name || source.path.split("/").pop() || "";
  if (!SLUG.test(id)) return { error: `"${id}" can't be used as an ID. Enter one by hand, like frontend-design.` };
  if (!fm.description) return { error: "That SKILL.md has no description in its header." };

  const db = writerDb();
  const [taken] = await db.select({ id: skills.id }).from(skills).where(eq(skills.id, id));
  if (taken) return { error: `A skill with the ID "${id}" already exists.` };

  const owner = source.owner.toLowerCase();
  let [publisher] = await db.select().from(publishers).where(sql`lower(${publishers.githubOwner}) = ${owner}`);
  if (!publisher) {
    [publisher] = await db
      .insert(publishers)
      .values({ id: owner.replace(/[^a-z0-9-]/g, "-"), name: source.owner, githubOwner: owner, url: `https://github.com/${source.owner}` })
      .onConflictDoUpdate({ target: publishers.id, set: { githubOwner: owner } })
      .returning();
  }

  const stats = await fetchStats(`${source.owner}/${source.repo}`, id);
  await db.insert(skills).values({
    id,
    // "frontend-design" reads as "Frontend Design"; the ID keeps the slug.
    name: (fm.name || id).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    author: publisher.name,
    category,
    version: source.commit.slice(0, 7),
    description: fm.description,
    sourceUrl: `https://github.com/${source.owner}/${source.repo}/tree/${source.commit}/${source.path}`,
    skillMd: source.skillMd,
    publisherId: publisher.id,
    sourceRepo: `${source.owner}/${source.repo}`,
    sourcePath: source.path,
    sourceCommit: source.commit,
    sourceCommitAt: source.commitAt,
    sourceFiles: source.files,
    license: fm.license || null,
    stars: stats.stars,
    installs: stats.installs,
    statsUpdatedAt: new Date(),
  });

  refreshSite();
  redirect(`/admin/skills/${id}`);
}

/**
 * Installs and stars. "Fetch" pulls stars from GitHub and installs from
 * skills.sh (when reachable); "Save" stores what you typed. An empty field
 * clears that number.
 */
export async function saveStats(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(form, "id");
  const db = writerDb();
  const [skill] = await db.select().from(skills).where(eq(skills.id, id));
  if (!skill) return { error: "That skill doesn't exist." };

  const num = (name: string) => {
    const raw = text(form, name).replace(/[,\s]/g, "");
    return raw === "" ? null : Number(raw);
  };
  let installs = num("installs");
  let stars = num("stars");
  if ([installs, stars].some((n) => n !== null && (!Number.isInteger(n) || n < 0))) return { error: "Use whole numbers, like 1100000." };

  let note = "Saved.";
  if (form.get("intent") === "fetch") {
    if (!skill.sourceRepo) return { error: "Only skills imported from GitHub can fetch their numbers." };
    const fetched = await fetchStats(skill.sourceRepo, skill.id);
    stars = fetched.stars ?? stars;
    installs = fetched.installs ?? installs;
    note =
      fetched.installs === null
        ? "Fetched stars from GitHub. Installs need the skills.sh API, which only works once the site is on Vercel, so type them for now."
        : "Fetched stars and installs.";
  }

  await db.update(skills).set({ installs, stars, statsUpdatedAt: new Date() }).where(eq(skills.id, id));
  refreshSite();
  return { ok: note };
}

export async function deleteSkill(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(form, "id");
  if (text(form, "confirm") !== id) return { error: `Type ${id} to confirm.` };

  const db = writerDb();
  const skillRuns = await db.select({ hash: runs.hash }).from(runs).where(eq(runs.skillId, id));
  await db.delete(skills).where(eq(skills.id, id)); // runs cascade
  await deleteRunFiles(skillRuns.map((r) => r.hash));

  refreshSite();
  redirect("/admin");
}

// ---- Runs ----

/** Upload a finished design by hand: its index.html and a poster image. */
export async function uploadRun(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();

  const exampleId = text(form, "exampleId");
  const skillParam = text(form, "skillId");
  const skillId = skillParam === "plain" ? null : skillParam;
  const model = text(form, "model");
  const html = form.get("html");
  const poster = form.get("poster");

  if (!model) return { error: "Say which model made this design, or \"manual\"." };
  if (!(html instanceof File) || html.size === 0) return { error: "Choose the design's index.html." };
  if (!(poster instanceof File) || poster.size === 0) return { error: "Choose a poster image." };
  if (!html.name.endsWith(".html") || html.size > MAX_HTML) return { error: "The design must be an .html file under 8 MB." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(poster.type) || poster.size > MAX_POSTER) {
    return { error: "The poster must be a JPEG, PNG or WebP image under 4 MB." };
  }

  const db = writerDb();
  const [example] = await db.select().from(examples).where(eq(examples.id, exampleId));
  if (!example) return { error: "That example doesn't exist." };
  let skillVersion: string | null = null;
  if (skillId) {
    const [skill] = await db.select().from(skills).where(eq(skills.id, skillId));
    if (!skill) return { error: "That skill doesn't exist." };
    skillVersion = skill.version;
  }

  const htmlBytes = new Uint8Array(await html.arrayBuffer());
  const hash = createHash("sha256").update(htmlBytes).digest("hex").slice(0, 16);
  const [existing] = await db.select({ id: runs.id }).from(runs).where(eq(runs.hash, hash));
  if (existing) return { error: "This exact design is already uploaded. Use its history to make it current." };

  await Promise.all([
    putRunFile(hash, "index.html", htmlBytes),
    putRunFile(hash, "poster.jpg", new Uint8Array(await poster.arrayBuffer()), poster.type),
  ]);
  await insertCurrentRun(db, { exampleId, skillId, skillVersion, model, hash });

  refreshSite();
  return { ok: "Uploaded and made current." };
}

export async function setCurrentRun(form: FormData): Promise<void> {
  await requireAdmin();
  await makeRunCurrent(writerDb(), text(form, "runId"));
  refreshSite();
}

export async function deleteRun(form: FormData): Promise<void> {
  await requireAdmin();
  const runId = text(form, "runId");
  const db = writerDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) return;
  await db.delete(runs).where(eq(runs.id, runId));
  await deleteRunFiles([run.hash]);
  refreshSite();
}

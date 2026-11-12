import "server-only";
import { BASE_RATING, skills as mockSkills } from "@/data/skills";
import type { Style } from "@/lib/style";
import { getAllCurrentRuns, getExamples, getPublishers, getSkills, runFileUrl } from "./queries";
import { isVerified } from "./schema";

/** A skill as the public pages show it. */
export interface CatalogSkill {
  id: string;
  name: string;
  author: string;
  verified: boolean;
  /** Publisher's logo: its GitHub account avatar. Null for hand-added skills. */
  authorLogo: string | null;
  category: string;
  version: string;
  updated: string;
  description: string;
  sourceUrl: string | null;
  /** "owner/repo" and commit for skills imported from GitHub. */
  sourceRepo: string | null;
  sourceCommit: string | null;
  license: string | null;
  installs: number | null;
  stars: number | null;
  votes: number;
  lift: number;
  rating: number;
  /** Mock style tokens, only on the placeholder skills. */
  style: Style | null;
  /** True when at least one real design has been uploaded for it. */
  hasDesigns: boolean;
}

export interface CatalogExample {
  id: string;
  label: string;
}

export interface Output {
  /** Poster image for grids and cards. */
  poster: string;
  /** The live design, when one has been uploaded. Mock outputs have none. */
  live: string | null;
}

export interface Catalog {
  /** Skills that have at least one design, real ones first, then by rating. */
  skills: CatalogSkill[];
  examples: CatalogExample[];
  /** A skill's design for one example. */
  output(exampleId: string, skillId: string): Output | null;
  /**
   * The no-skill design to compare a skill against. A skill whose design on
   * this example is still a placeholder keeps the placeholder before as well,
   * so mock pairs stay mock pairs until you replace them.
   */
  before(exampleId: string, skillId: string): Output | null;
}

const MOCK_IDS = new Set(mockSkills.map((s) => s.id));

/**
 * Real uploads win. Until every slot has one, the placeholder screenshots in
 * public/mock fill the gaps for the original mock skills and the no-skill run,
 * so the site doesn't go blank. Delete the fallback when those are gone.
 */
export function mockPoster(exampleId: string, skillId?: string): string | null {
  if (skillId && !MOCK_IDS.has(skillId)) return null;
  return `/mock/${exampleId}/${skillId ?? "plain"}.jpg`;
}

function relative(date: Date): string {
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return date.toISOString().slice(0, 10);
}

export async function getCatalog(): Promise<Catalog> {
  const [skillRows, exampleRows, publisherRows, runRows] = await Promise.all([getSkills(), getExamples(), getPublishers(), getAllCurrentRuns()]);

  // Newest current run per slot wins when several models have one.
  const runs = new Map<string, string>();
  for (const run of runRows) {
    const key = `${run.exampleId}:${run.skillId ?? ""}`;
    if (!runs.has(key)) runs.set(key, run.hash);
  }
  const withDesigns = new Set(runRows.map((r) => r.skillId).filter(Boolean));
  const publisherById = new Map(publisherRows.map((p) => [p.id, p]));

  const skills = skillRows
    .map((s): CatalogSkill => {
      const publisher = s.publisherId ? publisherById.get(s.publisherId) : undefined;
      return {
        id: s.id,
        name: s.name,
        author: publisher?.name ?? s.author,
        verified: isVerified(s, publisher),
        authorLogo: publisher?.githubOwner ? `https://github.com/${publisher.githubOwner}.png?size=64` : null,
        category: s.category,
        version: s.version,
        // Cached rows come back through JSON, so dates arrive as strings.
        updated: relative(new Date(s.updatedAt)),
        description: s.description,
        sourceUrl: s.sourceUrl,
        sourceRepo: s.sourceRepo,
        sourceCommit: s.sourceCommit,
        license: s.license,
        installs: s.installs,
        stars: s.stars,
        votes: s.votes,
        lift: s.lift,
        rating: BASE_RATING + s.lift,
        style: s.style ?? null,
        hasDesigns: withDesigns.has(s.id),
      };
    })
    .sort((a, b) => Number(b.hasDesigns) - Number(a.hasDesigns) || b.lift - a.lift);

  function find(exampleId: string, skillId?: string): Output | null {
    const hash = runs.get(`${exampleId}:${skillId ?? ""}`);
    if (hash) return { poster: runFileUrl(hash, "poster.jpg"), live: runFileUrl(hash, "index.html") };
    const poster = mockPoster(exampleId, skillId);
    return poster ? { poster, live: null } : null;
  }

  const examples = exampleRows.map((e) => ({ id: e.id, label: e.label }));

  return {
    // A skill with nothing to show stays off the public site until it has a design.
    skills: skills.filter((s) => examples.some((e) => find(e.id, s.id))),
    examples,
    output: (exampleId, skillId) => find(exampleId, skillId),
    before(exampleId, skillId) {
      if (!runs.has(`${exampleId}:${skillId}`)) {
        const poster = mockPoster(exampleId);
        if (poster && MOCK_IDS.has(skillId)) return { poster, live: null };
      }
      return find(exampleId);
    },
  };
}

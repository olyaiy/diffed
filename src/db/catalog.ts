import "server-only";
import { BASE_RATING, skills as mockSkills } from "@/data/skills";
import type { Style } from "@/lib/style";
import { getAllCurrentRuns, getBaseRuns, getExamples, getPublishers, getSkillCommands, getSkills, runFileUrl } from "./queries";
import { isVerified } from "./schema";

/** A skill as the public pages show it. */
export interface CatalogSkill {
  id: string;
  name: string;
  author: string;
  verified: boolean;
  /** Publisher's own logo, else its GitHub avatar. Null for hand-added skills. */
  authorLogo: string | null;
  /** Where the publisher's name links: its own website, else its GitHub account. */
  authorUrl: string | null;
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
  /** When it was added, in ms. */
  createdAt: number;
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
  /** Screenshot of the whole page, top to bottom. Runs uploaded by hand may lack one. */
  full: string | null;
}

export interface Catalog {
  /** All skills: the ones you added first, in the order added, then the mock skills. */
  skills: CatalogSkill[];
  examples: CatalogExample[];
  /** Any skill by ID, including ones with no designs yet (their page shows empty frames). */
  skill(id: string): CatalogSkill | undefined;
  /** Commands a skill showcases, e.g. Impeccable's /polish, in order. */
  commands(skillId: string): { command: string; description: string }[];
  /** One command on one example: the plain design it started from, and the result. */
  commandPair(exampleId: string, skillId: string, command: string): { base: Output | null; result: Output | null };
  /** A skill's design for one example. */
  output(exampleId: string, skillId: string): Output | null;
  /** The design that stands for a skill in lists: its first example that has one. */
  cover(skillId: string): Output | null;
  /**
   * The no-skill design to compare a skill against, made by the same model as
   * the skill's design when there is one, so only the skill differs. A skill whose design on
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
  const [skillRows, exampleRows, publisherRows, runRows, commandRows, baseRows] = await Promise.all([
    getSkills(),
    getExamples(),
    getPublishers(),
    getAllCurrentRuns(),
    getSkillCommands(),
    getBaseRuns(),
  ]);

  // Newest current run per slot wins when several models have one. Command
  // runs are kept apart from the prompt-made designs.
  const runs = new Map<string, { hash: string; model: string }>();
  const plainByModel = new Map<string, string>();
  const commandRuns = new Map<string, { hash: string; baseRunId: string | null }>();
  for (const run of runRows) {
    if (run.command) {
      const key = `${run.exampleId}:${run.skillId}:${run.command}`;
      if (!commandRuns.has(key)) commandRuns.set(key, { hash: run.hash, baseRunId: run.baseRunId });
      continue;
    }
    const key = `${run.exampleId}:${run.skillId ?? ""}`;
    if (!runs.has(key)) runs.set(key, { hash: run.hash, model: run.model });
    if (!run.skillId) plainByModel.set(`${run.exampleId}:${run.model}`, run.hash);
  }
  const baseHashById = new Map(baseRows.map((r) => [r.id, r.hash]));
  const real = (hash: string): Output => ({ poster: runFileUrl(hash, "poster.jpg"), live: runFileUrl(hash, "index.html"), full: `${runFileUrl(hash, "full.jpg")}?v=2` });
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
        authorLogo: publisher?.logoUrl ?? (publisher?.githubOwner ? `https://github.com/${publisher.githubOwner}.png?size=64` : null),
        authorUrl: publisher?.url ?? (publisher?.githubOwner ? `https://github.com/${publisher.githubOwner}` : null),
        createdAt: new Date(s.createdAt).getTime(),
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
    // Skills you added come first, oldest first; the placeholder mock skills follow.
    .sort((a, b) => Number(MOCK_IDS.has(a.id)) - Number(MOCK_IDS.has(b.id)) || (MOCK_IDS.has(a.id) ? b.lift - a.lift : a.createdAt - b.createdAt));

  function find(exampleId: string, skillId?: string): Output | null {
    const run = runs.get(`${exampleId}:${skillId ?? ""}`);
    if (run) return real(run.hash);
    const poster = mockPoster(exampleId, skillId);
    return poster ? { poster, live: null, full: null } : null;
  }

  const examples = exampleRows.map((e) => ({ id: e.id, label: e.label }));

  return {
    // Every skill is listed; one without designs shows a grey placeholder.
    skills,
    examples,
    skill: (id) => skills.find((s) => s.id === id),
    commands: (skillId) => commandRows.filter((c) => c.skillId === skillId).map((c) => ({ command: c.command, description: c.description })),
    commandPair(exampleId, skillId, command) {
      const run = commandRuns.get(`${exampleId}:${skillId}:${command}`);
      const baseHash = run?.baseRunId ? baseHashById.get(run.baseRunId) : undefined;
      // Until a result is uploaded, both sides stay placeholders.
      if (!run) return { base: null, result: null };
      return { base: baseHash ? real(baseHash) : find(exampleId), result: real(run.hash) };
    },
    output: (exampleId, skillId) => find(exampleId, skillId),
    cover(skillId) {
      for (const e of examples) {
        const output = find(e.id, skillId);
        if (output) return output;
      }
      return null;
    },
    before(exampleId, skillId) {
      const run = runs.get(`${exampleId}:${skillId}`);
      if (!run) {
        const poster = mockPoster(exampleId);
        if (poster && MOCK_IDS.has(skillId)) return { poster, live: null, full: null };
      }
      const sameModel = run && plainByModel.get(`${exampleId}:${run.model}`);
      return sameModel ? real(sameModel) : find(exampleId);
    },
  };
}

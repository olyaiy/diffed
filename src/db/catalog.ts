import "server-only";
import { getAllCurrentRuns, getBaseRuns, getExamples, getPublishers, getSkillCommands, getSkills, runFileUrl } from "./queries";
import { isVerified, type RunRow } from "./schema";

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
  /** The live design. */
  live: string;
  /** Screenshot of the whole page, top to bottom. Runs uploaded by hand may lack one. */
  full: string;
  /** ID of the model that made it. */
  model: string;
  /** The skill version that made it, only when the skill has been updated since. */
  olderVersion: string | null;
}

export interface Catalog {
  /** All skills, in the order added. */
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
   * the skill's design, so only the skill differs. Null when that model has none.
   */
  before(exampleId: string, skillId: string): Output | null;
  /** The newest no-skill design for an example, by any model. */
  plain(exampleId: string): Output | null;
}

function relative(date: Date): string {
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? "a year ago" : `${years} years ago`;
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
  const runs = new Map<string, RunRow>();
  const plainByModel = new Map<string, RunRow>();
  const commandRuns = new Map<string, RunRow>();
  for (const run of runRows) {
    if (run.command) {
      const key = `${run.exampleId}:${run.skillId}:${run.command}`;
      if (!commandRuns.has(key)) commandRuns.set(key, run);
      continue;
    }
    const key = `${run.exampleId}:${run.skillId ?? ""}`;
    if (!runs.has(key)) runs.set(key, run);
    if (!run.skillId) plainByModel.set(`${run.exampleId}:${run.model}`, run);
  }
  const baseById = new Map(baseRows.map((r) => [r.id, r]));
  const commitBySkill = new Map(skillRows.map((s) => [s.id, s.sourceCommit]));
  const real = (run: RunRow): Output => ({
    poster: runFileUrl(run.hash, "poster.jpg"),
    live: runFileUrl(run.hash, "index.html"),
    full: `${runFileUrl(run.hash, "full.jpg")}?v=2`,
    model: run.model,
    olderVersion: run.skillId && run.skillCommit && run.skillCommit !== commitBySkill.get(run.skillId) ? run.skillVersion : null,
  });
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
        hasDesigns: withDesigns.has(s.id),
      };
    })
    .sort((a, b) => a.createdAt - b.createdAt);

  function find(exampleId: string, skillId?: string): Output | null {
    const run = runs.get(`${exampleId}:${skillId ?? ""}`);
    return run ? real(run) : null;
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
      // Until a result is uploaded, both sides stay placeholders.
      if (!run) return { base: null, result: null };
      // If the starting design was deleted, only another by the same model can stand in for it.
      const base = (run.baseRunId && baseById.get(run.baseRunId)) || plainByModel.get(`${exampleId}:${run.model}`);
      return { base: base ? real(base) : null, result: real(run) };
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
      if (!run) return find(exampleId);
      const sameModel = plainByModel.get(`${exampleId}:${run.model}`);
      return sameModel ? real(sameModel) : null;
    },
    plain: (exampleId) => find(exampleId),
  };
}

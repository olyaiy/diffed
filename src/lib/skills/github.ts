/**
 * Reads a skill folder from GitHub so it can be imported exactly as published.
 *
 * Accepts:
 *   https://github.com/<owner>/<repo>/tree/<ref>/<path>
 *   https://github.com/<owner>/<repo>/blob/<ref>/<path>/SKILL.md
 *   https://skills.sh/<owner>/<repo>/<skill>   (path found by searching the repo)
 *
 * Unauthenticated GitHub API calls are limited to 60 an hour; set GITHUB_TOKEN
 * to raise that. An import makes about four calls.
 */

export type SkillSource = {
  owner: string;
  repo: string;
  /** Folder that holds SKILL.md, e.g. "skills/frontend-design". */
  path: string;
  /** Last commit that touched the folder. Pinning to it makes the import reproducible. */
  commit: string;
  commitAt: Date;
  /** Top-level entries, e.g. ["LICENSE.txt", "SKILL.md", "reference/"]. */
  files: string[];
  /** Every file in the folder, recursively, with git's blob hash. */
  tree: SkillTreeFile[];
  skillMd: string;
  frontmatter: Record<string, string>;
};

export type SkillTreeFile = { path: string; sha: string; size: number };

type Location = { owner: string; repo: string; ref?: string; path?: string; skillName?: string };

export function parseSkillUrl(raw: string): Location | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const host = url.hostname.replace(/^www\./, "");

  if (host === "github.com" && parts.length >= 2) {
    const [owner, repo, kind, ref, ...rest] = parts;
    if (!kind) return { owner, repo };
    if ((kind === "tree" || kind === "blob") && ref) {
      let path = rest.join("/");
      if (path.endsWith("/SKILL.md") || path === "SKILL.md") path = path.replace(/\/?SKILL\.md$/, "");
      return { owner, repo, ref, path };
    }
    return null;
  }
  if (host === "skills.sh" && parts.length === 3) {
    const [owner, repo, skillName] = parts;
    return { owner, repo, skillName };
  }
  return null;
}

export async function gh<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "diffed-admin" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, cache: "no-store" });
  if (res.status === 404) throw new Error("GitHub couldn't find that repo or folder.");
  if (res.status === 403 || res.status === 429) throw new Error("GitHub's rate limit was hit. Try again in a while, or set GITHUB_TOKEN.");
  if (!res.ok) throw new Error(`GitHub returned ${res.status}.`);
  return res.json() as Promise<T>;
}

/** Find the folder whose SKILL.md belongs to `skillName`, for skills.sh links. */
async function findSkillPath(owner: string, repo: string, ref: string, skillName: string): Promise<string> {
  const tree = await gh<{ tree: { path: string; type: string }[] }>(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const candidates = tree.tree
    .filter((t) => t.type === "blob" && (t.path === `${skillName}/SKILL.md` || t.path.endsWith(`/${skillName}/SKILL.md`)))
    .map((t) => t.path.replace(/\/?SKILL\.md$/, ""))
    .sort((a, b) => a.length - b.length);
  if (candidates.length === 0) throw new Error(`No ${skillName}/SKILL.md in ${owner}/${repo}.`);
  return candidates[0];
}

/** Minimal YAML frontmatter reader: top-level `key: value` lines only. */
export function parseFrontmatter(md: string): Record<string, string> {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const out: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

export async function fetchSkill(raw: string): Promise<SkillSource> {
  const loc = parseSkillUrl(raw);
  if (!loc) throw new Error("Paste a GitHub folder link (…/tree/main/skills/name) or a skills.sh link.");
  const { owner, repo } = loc;

  const ref = loc.ref ?? (await gh<{ default_branch: string }>(`/repos/${owner}/${repo}`)).default_branch;
  const path = loc.path ?? (loc.skillName ? await findSkillPath(owner, repo, ref, loc.skillName) : "");

  const commits = await gh<{ sha: string; commit: { committer: { date: string } } }[]>(
    `/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(ref)}&path=${encodeURIComponent(path)}&per_page=1`,
  );
  if (commits.length === 0) throw new Error("That folder has no commits on this branch.");
  const commit = commits[0].sha;

  // The whole folder in one call: "<commit>:<path>" names the folder's tree at that commit.
  const treeRes = await gh<{ truncated: boolean; tree: { path: string; type: string; sha: string; size?: number }[] } | { type?: string }>(
    `/repos/${owner}/${repo}/git/trees/${commit}${path ? `:${encodeURIComponent(path).replace(/%2F/g, "/")}` : ""}?recursive=1`,
  );
  if (!("tree" in treeRes)) throw new Error("That link points to a file. Link to the skill's folder.");
  if (treeRes.truncated) throw new Error("That folder is too large to import.");
  const tree = treeRes.tree
    .filter((t) => t.type === "blob")
    .map((t) => ({ path: t.path, sha: t.sha, size: t.size ?? 0 }))
    .sort((a, b) => a.path.localeCompare(b.path));
  if (!tree.some((t) => t.path === "SKILL.md")) throw new Error("That folder has no SKILL.md.");
  const files = [...new Set(tree.map((t) => (t.path.includes("/") ? `${t.path.split("/")[0]}/` : t.path)))].sort();

  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${commit}/${path ? `${path}/` : ""}SKILL.md`;
  const res = await fetch(rawUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`Couldn't download SKILL.md (${res.status}).`);
  const skillMd = await res.text();

  return {
    owner,
    repo,
    path,
    commit,
    commitAt: new Date(commits[0].commit.committer.date),
    files,
    tree,
    skillMd,
    frontmatter: parseFrontmatter(skillMd),
  };
}

/** Download one file of a skill folder at its pinned commit. */
export async function downloadSkillFile(source: Pick<SkillSource, "owner" | "repo" | "commit" | "path">, file: string): Promise<Uint8Array> {
  const url = `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${source.commit}/${source.path ? `${source.path}/` : ""}${file}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Couldn't download ${file} (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

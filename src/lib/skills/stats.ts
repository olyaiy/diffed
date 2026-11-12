import { gh } from "./github";

export type SkillStats = { stars: number | null; installs: number | null };

/** Stars on the skill's source repo, from GitHub's public API. */
export async function fetchStars(repo: string): Promise<number | null> {
  const data = await gh<{ stargazers_count?: number }>(`/repos/${repo}`);
  return typeof data.stargazers_count === "number" ? data.stargazers_count : null;
}

/**
 * Installs as counted by skills.sh. Its API only answers apps deployed on
 * Vercel, using the project's OIDC token, so this returns null until the site
 * runs there (or VERCEL_OIDC_TOKEN is pulled locally with `vercel env pull`).
 */
export async function fetchInstalls(repo: string, skillId: string): Promise<number | null> {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token) return null;
  const res = await fetch(`https://skills.sh/api/v1/skills/${repo}/${skillId}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { installs?: number; data?: { installs?: number } };
  const installs = body.installs ?? body.data?.installs;
  return typeof installs === "number" ? installs : null;
}

/** Both numbers; either is null when its source can't be reached. */
export async function fetchStats(repo: string, skillId: string): Promise<SkillStats> {
  const [stars, installs] = await Promise.all([fetchStars(repo).catch(() => null), fetchInstalls(repo, skillId).catch(() => null)]);
  return { stars, installs };
}

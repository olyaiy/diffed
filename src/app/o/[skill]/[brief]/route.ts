import { getBrief } from "@/data/briefs";
import { baselineStyle, getSkill } from "@/data/skills";
import { renderOutput } from "@/lib/render-output";

/**
 * The raw output as its own document. In production this lives on a
 * separate origin; for now it is served here with a CSP that blocks
 * every outbound request and all script.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ skill: string; brief: string }> }) {
  const { skill: skillId, brief: briefId } = await ctx.params;
  const brief = getBrief(briefId);
  if (!brief) return new Response("Not found", { status: 404 });
  const style = skillId === "plain" ? baselineStyle : getSkill(skillId)?.style;
  if (!style) return new Response("Not found", { status: 404 });

  return new Response(renderOutput(brief, style), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
    },
  });
}

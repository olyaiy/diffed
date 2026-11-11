import { getExample } from "@/data/examples";
import { getSkill } from "@/data/skills";
import { outputSrc } from "@/data/outputs";

/**
 * The raw output as its own document. In production this lives on a
 * separate origin; for now it shows the placeholder screenshot at full
 * width, behind a CSP that blocks every outbound request and all script.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ skill: string; example: string }> }) {
  const { skill: skillId, example: exampleId } = await ctx.params;
  const example = getExample(exampleId);
  if (!example) return new Response("Not found", { status: 404 });
  const skill = skillId === "plain" ? undefined : getSkill(skillId);
  if (skillId !== "plain" && !skill) return new Response("Not found", { status: 404 });

  const title = `${example.label} — ${skill ? skill.name : "no skill"}`;
  const html = `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;background:#111}img{display:block;width:100%;height:auto}</style>
<img src="${outputSrc(example.id, skill?.id)}" alt="${title}">`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
    },
  });
}

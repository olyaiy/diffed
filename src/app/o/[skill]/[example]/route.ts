import { getCatalog } from "@/db/catalog";

/**
 * One output at full size. A real design redirects to its live HTML on the
 * outputs origin. A placeholder shows its screenshot full width, behind a
 * CSP that blocks every outbound request and all script.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ skill: string; example: string }> }) {
  const { skill: skillId, example: exampleId } = await ctx.params;
  const catalog = await getCatalog();
  const example = catalog.examples.find((e) => e.id === exampleId);
  if (!example) return new Response("Not found", { status: 404 });
  const skill = skillId === "plain" ? undefined : catalog.skills.find((s) => s.id === skillId);
  if (skillId !== "plain" && !skill) return new Response("Not found", { status: 404 });

  const output = skill ? catalog.output(example.id, skill.id) : catalog.before(example.id, "");
  if (!output) return new Response("Not found", { status: 404 });
  if (output.live) return Response.redirect(output.live, 302);

  const title = `${example.label} — ${skill ? skill.name : "no skill"}`;
  const html = `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;background:#111}img{display:block;width:100%;height:auto}</style>
<img src="${output.poster}" alt="${title}">`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
    },
  });
}

import { getCatalog } from "@/db/catalog";

/** A lasting link to one design: redirects to its current live HTML on the outputs origin. */
export async function GET(_req: Request, ctx: { params: Promise<{ skill: string; example: string }> }) {
  const { skill, example } = await ctx.params;
  const catalog = await getCatalog();
  const output = skill === "plain" ? catalog.plain(example) : catalog.output(example, skill);
  if (!output) return new Response("Not found", { status: 404 });
  return Response.redirect(output.live, 302);
}

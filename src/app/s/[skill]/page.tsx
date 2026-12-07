import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog } from "@/db/catalog";
import { baselineStyle } from "@/data/skills";
import { Publisher } from "@/components/publisher";
import { CuttingMat } from "@/components/cutting-mat";
import { OutputFrame } from "@/components/output-frame";
import { ScrollCompare } from "@/components/scroll-compare";
import { styleDiff } from "@/lib/style-diff";

export default async function SkillPage({
  params,
  searchParams,
}: {
  params: Promise<{ skill: string }>;
  searchParams: Promise<{ example?: string; command?: string }>;
}) {
  const { skill: id } = await params;
  const { example: exampleParam, command: commandParam } = await searchParams;
  const catalog = await getCatalog();
  const skill = catalog.skill(id);
  if (!skill || catalog.examples.length === 0) notFound();
  // Only the examples this skill has a design for, counting command results,
  // since some skills (like unslop) only change existing designs. With none
  // yet, show the first example with an empty frame rather than hiding the page.
  const commands = catalog.commands(skill.id);
  const withDesigns = catalog.examples.filter(
    (e) => catalog.output(e.id, skill.id) || commands.some((c) => catalog.commandPair(e.id, skill.id, c.command).result),
  );
  const examples = withDesigns.length > 0 ? withDesigns : catalog.examples.slice(0, 1);
  const focus = examples.find((e) => e.id === exampleParam) ?? examples[0];
  const activeCommand = commands.find((c) => c.command === commandParam) ?? commands[0];
  const commandPair = activeCommand ? catalog.commandPair(focus.id, skill.id, activeCommand.command) : null;
  const before = catalog.before(focus.id, skill.id);
  const after = catalog.output(focus.id, skill.id);
  const fullSize = after?.live ?? (after ? `/o/${skill.id}/${focus.id}` : null);
  const diff = skill.style ? styleDiff(baselineStyle, skill.style) : [];

  return (
    <main className="overflow-x-clip">
      {/* The same mat as the home page, holding the skill's name and its with/without pair. */}
      <div className="relative text-white">
        <div className="mat absolute inset-2 md:inset-3 rounded-[10px] overflow-hidden shadow-[0_24px_50px_-28px_rgba(20,40,30,0.6),0_2px_6px_rgba(20,40,30,0.2)]">
          <CuttingMat />
        </div>

        <div className="relative max-w-[1200px] mx-auto px-6 md:px-12 pt-[96px] pb-14 md:pb-16 flex flex-col gap-12">
          <header className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10 items-start">
            <div className="flex flex-col gap-3">
              <div className="label text-white/70">
                <Link href="/skills" className="hover:text-white">
                  All skills
                </Link>{" "}
                <span className="mx-1.5">/</span> {skill.category}
              </div>
              <h1 className="font-display text-[48px] md:text-[64px] leading-[1.02] tracking-[-0.02em]">{skill.name}</h1>
              <p className="text-white/80 text-[15px] leading-relaxed max-w-[560px]">{skill.description}</p>
              <div className="flex gap-2 items-center flex-wrap pt-1">
                <code className="inline-flex items-center h-9 px-3 border border-white/50 rounded-[3px] bg-black/15 font-mono text-[12px]">
                  {skill.sourceRepo ? `npx skills add https://github.com/${skill.sourceRepo} --skill ${skill.id}` : `npx skills add ${skill.author.split(" ")[0].toLowerCase()}/${skill.id}`}
                </code>
                <button type="button" className="h-9 px-3 rounded-[3px] bg-white text-ink text-[13px] font-semibold">
                  Copy
                </button>
                {skill.sourceUrl && (
                  <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="h-9 px-3 inline-flex items-center text-[13px] font-semibold hover:underline underline-offset-4">
                    Source →
                  </a>
                )}
              </div>
            </div>
            <div className="print !px-5 !py-4 text-ink">
              <div className="pb-3 border-b border-line">
                <div className="label text-ink-3 mb-2">Published by</div>
                <Publisher name={skill.author} logo={skill.authorLogo} verified={skill.verified} href={skill.authorUrl} size="lg" className="text-[17px]" />
                {skill.verified && skill.sourceRepo && (
                  <p className="mt-2 text-[12px] leading-snug text-ink-3">
                    Verified publisher. Imported from {skill.sourceRepo.split("/")[0]}&rsquo;s official GitHub repository.
                  </p>
                )}
              </div>
              {(skill.installs !== null || skill.stars !== null) && (
                <div className="grid grid-cols-2 gap-3 py-3 border-b border-line">
                  {skill.installs !== null && <Stat label="Installs" value={compact(skill.installs)} />}
                  {skill.stars !== null && <Stat label="GitHub stars" value={compact(skill.stars)} />}
                </div>
              )}
              <Row
                k="Version"
                v={
                  skill.sourceCommit && skill.version === skill.sourceCommit.slice(0, 7) ? (
                    <span className="font-mono">{skill.version}</span>
                  ) : (
                    <>
                      {skill.version}
                      {skill.sourceCommit && <span className="font-mono text-ink-3"> · {skill.sourceCommit.slice(0, 7)}</span>}
                    </>
                  )
                }
              />
              <Row k="Updated" v={skill.updated} />
              {skill.license && <Row k="License" v={skill.license.replace(/^Complete terms in /, "See ")} />}
              {skill.sourceUrl && (
                <Row
                  k="Source"
                  v={
                    <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                      {skill.sourceRepo ?? "View"}
                    </a>
                  }
                  last
                />
              )}
            </div>
          </header>

          <section className="flex flex-col gap-5">
            <div className="grid gap-6 md:gap-8 grid-cols-1 md:grid-cols-2">
              <figure className="flex flex-col gap-3">
                <div className="print md:rotate-[-0.6deg]">
                  <OutputFrame src={before?.poster ?? null} eager title="No skill" />
                </div>
                <figcaption className="label text-white/75">Without · no skill</figcaption>
              </figure>
              <figure className="flex flex-col gap-3">
                <div className="print md:rotate-[0.5deg]">
                  <OutputFrame src={after?.poster ?? null} eager title={skill.name} />
                </div>
                <figcaption className="label text-white flex justify-between gap-3">
                  <span>With {skill.name}</span>
                  {fullSize && (
                    <a href={fullSize} target="_blank" rel="noreferrer" className="text-white/75 hover:text-white">
                      {after?.live ? "Open live design ↗" : "Open full size ↗"}
                    </a>
                  )}
                </figcaption>
              </figure>
            </div>
            {examples.length > 1 && (
            <div className="flex gap-4 flex-wrap pt-3">
              {examples.map((e) => (
                <Link
                  key={e.id}
                  href={`/s/${skill.id}?example=${e.id}`}
                  scroll={false}
                  aria-current={e.id === focus.id ? "true" : undefined}
                  className="flex flex-col gap-2 w-[132px] md:w-[150px]"
                >
                  <div className={`print !p-1 ${e.id === focus.id ? "outline outline-2 outline-offset-2 outline-white" : "brightness-[0.8] hover:brightness-100"}`}>
                    <OutputFrame src={catalog.output(e.id, skill.id)?.poster ?? null} title={`${skill.name}, ${e.label}`} />
                  </div>
                  <span className={`label ${e.id === focus.id ? "text-white" : "text-white/70"}`}>{e.label}</span>
                </Link>
              ))}
            </div>
            )}
          </section>

          {activeCommand && commandPair && (
            <section className="flex flex-col gap-5 border-t border-white/25 pt-10" aria-labelledby="commands">
              <div className="flex flex-col gap-2">
                <h2 id="commands" className="font-display text-[30px] md:text-[36px] leading-tight tracking-[-0.01em]">
                  Commands
                </h2>
                <p className="text-white/80 text-[15px] max-w-[560px]">
                  {skill.name} also changes designs that already exist. Each command starts from the plain design on the left.
                </p>
              </div>
              <nav className="flex flex-wrap gap-2" aria-label="Commands">
                {commands.map((c) => (
                  <Link
                    key={c.command}
                    href={`/s/${skill.id}?example=${focus.id}&command=${c.command}#commands`}
                    scroll={false}
                    aria-current={c.command === activeCommand.command ? "true" : undefined}
                    className={`h-9 px-3 inline-flex items-center rounded-[3px] font-mono text-[13px] border ${
                      c.command === activeCommand.command ? "bg-white text-ink border-white" : "border-white/45 text-white hover:bg-white/10"
                    }`}
                  >
                    /{c.command}
                  </Link>
                ))}
              </nav>
              <p className="text-white/85 text-[15px]">
                {activeCommand.description}. <span className="text-white/60">Scroll either page; both move together.</span>
              </p>
              <ScrollCompare
                key={activeCommand.command}
                left={{
                  full: commandPair.base?.full ?? null,
                  poster: commandPair.base?.poster ?? null,
                  title: "Plain design",
                  caption: <figcaption className="label text-white/75">Starting design · no skill</figcaption>,
                }}
                right={{
                  full: commandPair.result?.full ?? null,
                  poster: commandPair.result?.poster ?? null,
                  title: `After /${activeCommand.command}`,
                  caption: (
                    <figcaption className="label text-white flex justify-between gap-3">
                      <span>After /{activeCommand.command}</span>
                      {commandPair.result?.live && (
                        <a href={commandPair.result.live} target="_blank" rel="noreferrer" className="text-white/75 hover:text-white">
                          Open live design ↗
                        </a>
                      )}
                    </figcaption>
                  ),
                }}
              />
            </section>
          )}
        </div>
      </div>

      {diff.length > 0 && (
      <div className="max-w-[1200px] mx-auto px-6 md:px-12 pt-14 pb-20">
      <section className="max-w-[640px]">
        <h2 className="font-display text-[30px] tracking-tight mb-2">What it changes</h2>
        <div className="text-ink-3 text-[13px] mb-1">Diffed from the style tokens of both outputs.</div>
        {diff.map((d, i) => (
          <div
            key={d.label}
            className={`grid grid-cols-[140px_1fr_1fr] gap-4 py-2.5 text-[13px] items-center ${
              i < diff.length - 1 ? "border-b border-line" : ""
            }`}
          >
            <span className="label text-ink-3">{d.label}</span>
            <span className="text-ink-2 flex items-center gap-2">
              {d.beforeSwatch && <Swatch c={d.beforeSwatch} />}
              {d.before}
            </span>
            <span className="font-medium flex items-center gap-2">
              {d.afterSwatch && <Swatch c={d.afterSwatch} />}
              {d.after}
            </span>
          </div>
        ))}
      </section>
      </div>
      )}
    </main>
  );
}

function Row({ k, v, accent = false, last = false }: { k: string; v: React.ReactNode; accent?: boolean; last?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-2.5 text-[13px] ${last ? "" : "border-b border-line"}`}>
      <span className="text-ink-3">{k}</span>
      <span className={`tabular-nums ${accent ? "font-semibold text-accent" : ""}`}>{v}</span>
    </div>
  );
}

function Swatch({ c }: { c: string }) {
  return <span className="inline-block w-4 h-4 rounded border border-black/10" style={{ background: c }} />;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label text-ink-3">{label}</div>
      <div className="font-display text-[28px] leading-tight tabular-nums mt-0.5">{value}</div>
    </div>
  );
}

/** 1100000 → "1.1M", 193100 → "193.1K", the way skills.sh shows them. */
function compact(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { examples, getExample } from "@/data/examples";
import { outputSrc } from "@/data/outputs";
import { baselineStyle, formatLift, formatNumber, getSkill, rating, skills, skillsByRating } from "@/data/skills";
import { CuttingMat } from "@/components/cutting-mat";
import { OutputFrame } from "@/components/output-frame";
import { styleDiff } from "@/lib/style-diff";

export function generateStaticParams() {
  return skills.map((s) => ({ skill: s.id }));
}

export default async function SkillPage({
  params,
  searchParams,
}: {
  params: Promise<{ skill: string }>;
  searchParams: Promise<{ example?: string }>;
}) {
  const { skill: id } = await params;
  const { example: exampleParam } = await searchParams;
  const skill = getSkill(id);
  if (!skill) notFound();
  const focus = (exampleParam && getExample(exampleParam)) || examples[0];
  const rank = skillsByRating().findIndex((s) => s.id === skill.id) + 1;
  const diff = styleDiff(baselineStyle, skill.style);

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
              <div className="text-white/80 text-[15px]">
                by <span className="font-medium text-white">{skill.author}</span> · v{skill.version} · updated {skill.updated}
              </div>
              <p className="text-white/80 text-[15px] leading-relaxed max-w-[560px]">{skill.description}</p>
              <div className="flex gap-2 items-center flex-wrap pt-1">
                <code className="inline-flex items-center h-9 px-3 border border-white/50 rounded-[3px] bg-black/15 font-mono text-[12px]">
                  npx skills add {skill.author.split(" ")[0].toLowerCase()}/{skill.id}
                </code>
                <button type="button" className="h-9 px-3 rounded-[3px] bg-white text-ink text-[13px] font-semibold">
                  Copy
                </button>
                <a href="#" className="h-9 px-3 inline-flex items-center text-[13px] font-semibold hover:underline underline-offset-4">
                  Source →
                </a>
              </div>
            </div>
            <div className="print !px-5 !py-4 text-ink">
              <div className="flex items-baseline gap-2.5 pb-2">
                <span className="font-display text-[44px] tracking-tight leading-none tabular-nums">{formatNumber(rating(skill))}</span>
                <span className="label text-ink-3">
                  No. {String(rank).padStart(2, "0")} of {skills.length}
                </span>
              </div>
              <Row k="Lift over no skill" v={formatLift(skill.lift)} accent />
              <Row k="Blind votes" v={formatNumber(skill.votes)} last />
            </div>
          </header>

          <section className="flex flex-col gap-5">
            <div className="grid gap-6 md:gap-8 grid-cols-1 md:grid-cols-2">
              <figure className="flex flex-col gap-3">
                <div className="print md:rotate-[-0.6deg]">
                  <OutputFrame src={outputSrc(focus.id)} eager title="No skill" />
                </div>
                <figcaption className="label text-white/75">Without · no skill</figcaption>
              </figure>
              <figure className="flex flex-col gap-3">
                <div className="print md:rotate-[0.5deg]">
                  <OutputFrame src={outputSrc(focus.id, skill.id)} eager title={skill.name} />
                </div>
                <figcaption className="label text-white flex justify-between gap-3">
                  <span>With {skill.name}</span>
                  <a href={`/o/${skill.id}/${focus.id}`} target="_blank" rel="noreferrer" className="text-white/75 hover:text-white">
                    Open full size ↗
                  </a>
                </figcaption>
              </figure>
            </div>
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
                    <OutputFrame src={outputSrc(e.id, skill.id)} title={`${skill.name}, ${e.label}`} />
                  </div>
                  <span className={`label ${e.id === focus.id ? "text-white" : "text-white/70"}`}>{e.label}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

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
    </main>
  );
}

function Row({ k, v, accent = false, last = false }: { k: string; v: string; accent?: boolean; last?: boolean }) {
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

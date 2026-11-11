import Link from "next/link";
import { notFound } from "next/navigation";
import { briefs, getBrief, type Brief } from "@/data/briefs";
import {
  baselineStyle,
  formatLift,
  formatNumber,
  getSkill,
  overallRating,
  ratingFor,
  skills,
  skillsByOverall,
  type Skill,
} from "@/data/skills";
import { renderOutput } from "@/lib/render-output";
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
  searchParams: Promise<{ brief?: string }>;
}) {
  const { skill: id } = await params;
  const { brief: briefParam } = await searchParams;
  const skill = getSkill(id);
  if (!skill) notFound();
  const focus = (briefParam && getBrief(briefParam)) || briefs[0];
  const rank = skillsByOverall().findIndex((s) => s.id === skill.id) + 1;
  const lifts = briefs.map((b) => ({ brief: b, lift: skill.lift[b.id] ?? 0 }));
  const best = [...lifts].sort((a, b) => b.lift - a.lift)[0];
  const worst = [...lifts].sort((a, b) => a.lift - b.lift)[0];
  const diff = styleDiff(baselineStyle, skill.style);

  return (
    <main className="max-w-[1200px] mx-auto px-6 pt-8 pb-20 flex flex-col gap-12">
      <header className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-12 items-start">
        <div className="flex flex-col gap-3">
          <div className="text-[13px] text-ink-3">
            <Link href="/skills" className="hover:text-ink">
              All skills
            </Link>{" "}
            <span className="mx-1.5">/</span> {skill.category}
          </div>
          <h1 className="text-[40px] leading-[1.05] tracking-tight font-bold">{skill.name}</h1>
          <div className="text-ink-2 text-[15px]">
            by <span className="font-medium text-ink">{skill.author}</span> · v{skill.version} · updated {skill.updated}
          </div>
          <p className="text-ink-2 leading-relaxed max-w-[560px]">{skill.description}</p>
          <div className="flex gap-2 items-center flex-wrap pt-1">
            <code className="inline-flex items-center h-9 px-3 border border-line rounded-md bg-ground-2 font-mono text-[12px]">
              npx skills add {skill.author.split(" ")[0].toLowerCase()}/{skill.id}
            </code>
            <button type="button" className="h-9 px-3 border border-line rounded-md bg-white text-[13px] font-medium hover:border-ink">
              Copy
            </button>
            <a href="#" className="h-9 px-3 inline-flex items-center text-[13px] text-accent font-semibold">
              Source →
            </a>
          </div>
        </div>
        <div className="border border-line rounded-xl px-5 py-4">
          <div className="flex items-baseline gap-2.5 pb-2">
            <span className="text-[36px] font-bold tracking-tight leading-none tabular-nums">
              {formatNumber(overallRating(skill))}
            </span>
            <span className="text-ink-3 text-[13px]">
              #{rank} of {skills.length} overall
            </span>
          </div>
          <Row k="Lift vs plain run" v={formatLift(overallRating(skill) - 1500)} accent />
          <Row k="Best brief" v={`${best.brief.title}, ${formatLift(best.lift)}`} />
          <Row k="Weakest brief" v={`${worst.brief.title}, ${formatLift(worst.lift)}`} />
          <Row k="Blind votes" v={formatNumber(skill.votes)} last />
        </div>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex justify-between items-baseline gap-4 flex-wrap">
          <h2 className="text-[18px] font-bold tracking-tight">On {focus.title.toLowerCase()}</h2>
          <div className="flex gap-2 flex-wrap">
            {briefs.map((b) => (
              <Link
                key={b.id}
                href={`/s/${skill.id}?brief=${b.id}`}
                className={`h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center ${
                  b.id === focus.id ? "bg-ink text-white" : "border border-line hover:border-ink"
                }`}
              >
                {b.short}
              </Link>
            ))}
          </div>
        </div>
        <div className={`grid gap-4 ${focus.kind === "mobile" ? "grid-cols-[200px_200px]" : "grid-cols-1 md:grid-cols-2"}`}>
          <div className="flex flex-col gap-2">
            <div className="text-[13px] text-ink-3">Plain run · 1,500</div>
            <OutputFrame
              html={renderOutput(focus, baselineStyle)}
              width={focus.width}
              height={focus.height}
              interactive
              title="Plain run"
              className="rounded-xl border border-line"
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-[13px] text-ink-3">
              With <span className="text-ink font-semibold">{skill.name}</span> ·{" "}
              <span className="tabular-nums">{formatNumber(ratingFor(skill, focus.id))}</span>{" "}
              <span className="text-accent font-semibold">{formatLift(skill.lift[focus.id] ?? 0)}</span>
            </div>
            <OutputFrame
              html={renderOutput(focus, skill.style)}
              width={focus.width}
              height={focus.height}
              interactive
              title={skill.name}
              className="rounded-xl border border-line"
            />
          </div>
        </div>
        <div className="text-[13px] text-ink-3">
          Both frames are live and scrollable.{" "}
          <a href={`/o/${skill.id}/${focus.id}`} target="_blank" rel="noreferrer" className="text-accent font-semibold">
            Open full size ↗
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex justify-between items-baseline gap-4 flex-wrap">
          <h2 className="text-[18px] font-bold tracking-tight">Across all five briefs</h2>
          <div className="text-[13px] text-ink-3">Top row is no skill, bottom row is {skill.name}.</div>
        </div>
        <div className="grid grid-cols-[84px_repeat(5,minmax(0,1fr))] gap-3 items-center text-[13px]">
          <div />
          {briefs.map((b) => (
            <div key={b.id} className="text-ink-3">
              {b.number} {b.short}
            </div>
          ))}
          <div className="text-ink-3">No skill</div>
          {briefs.map((b) => (
            <Cell key={b.id} brief={b} skillId={skill.id} />
          ))}
          <div className="font-semibold">{skill.name}</div>
          {briefs.map((b) => (
            <Cell key={b.id} brief={b} skill={skill} skillId={skill.id} />
          ))}
          <div />
          {briefs.map((b) => (
            <div key={b.id} className={`tabular-nums font-semibold ${skill.lift[b.id] < 0 ? "text-neg" : "text-accent"}`}>
              {formatLift(skill.lift[b.id] ?? 0)}
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        <div>
          <h2 className="text-[18px] font-bold tracking-tight mb-2">What it changes</h2>
          <div className="text-ink-3 text-[13px] mb-1">Diffed from the style tokens of both outputs.</div>
          {diff.map((d, i) => (
            <div
              key={d.label}
              className={`grid grid-cols-[140px_1fr_1fr] gap-4 py-2.5 text-[13px] items-center ${
                i < diff.length - 1 ? "border-b border-line" : ""
              }`}
            >
              <span className="text-ink-3">{d.label}</span>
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
        </div>
        <div>
          <h2 className="text-[18px] font-bold tracking-tight mb-2">Lift by brief</h2>
          <div className="text-ink-3 text-[13px] mb-1">Rating over the plain run on each brief.</div>
          {lifts.map(({ brief, lift }, i) => (
            <div
              key={brief.id}
              className={`grid grid-cols-[1fr_120px_60px] gap-3 py-3 text-[13px] items-center ${
                i < lifts.length - 1 ? "border-b border-line" : ""
              }`}
            >
              <Link href={`/s/${skill.id}?brief=${brief.id}`} className="hover:text-accent">
                {brief.title}
              </Link>
              <div className="h-1.5 bg-ground-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${lift < 0 ? "bg-neg" : "bg-accent"}`}
                  style={{ width: `${Math.min(100, (Math.abs(lift) / 170) * 100)}%` }}
                />
              </div>
              <span className={`text-right tabular-nums font-semibold ${lift < 0 ? "text-neg" : ""}`}>{formatLift(lift)}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

/** One cell of the briefs × {plain, skill} grid: every cell the same height, so the phone brief stays narrow. */
function Cell({ brief, skill, skillId }: { brief: Brief; skill?: Skill; skillId: string }) {
  const height = 140;
  const width = Math.round((height * brief.width) / brief.height);
  return (
    <Link href={`/s/${skillId}?brief=${brief.id}`} className="block" style={{ width, maxWidth: "100%" }}>
      <OutputFrame
        html={renderOutput(brief, skill ? skill.style : baselineStyle)}
        width={brief.width}
        height={brief.height}
        title={`${brief.title} — ${skill ? skill.name : "no skill"}`}
        className="rounded-lg border border-line bg-ground-2"
      />
    </Link>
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

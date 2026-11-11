import Link from "next/link";
import { notFound } from "next/navigation";
import { briefs, getBrief } from "@/data/briefs";
import { skillsForBrief } from "@/data/skills";
import { SkillCard } from "@/components/skill-card";

export function generateStaticParams() {
  return briefs.map((b) => ({ brief: b.id }));
}

export default async function BriefPage({ params }: { params: Promise<{ brief: string }> }) {
  const { brief: id } = await params;
  const brief = getBrief(id);
  if (!brief) notFound();
  const ranked = skillsForBrief(brief.id);
  const cols = brief.kind === "mobile" ? "grid-cols-3 md:grid-cols-5 lg:grid-cols-7" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

  return (
    <main className="max-w-[1200px] mx-auto px-6 pt-8 pb-20 flex flex-col gap-8">
      <div className="flex gap-2 flex-wrap">
        {briefs.map((b) => (
          <Link
            key={b.id}
            href={`/b/${b.id}`}
            className={`h-9 px-3.5 rounded-full text-[13px] font-medium inline-flex items-center ${
              b.id === brief.id ? "bg-ink text-white" : "border border-line hover:border-ink"
            }`}
          >
            {b.short}
          </Link>
        ))}
      </div>

      <header className="grid grid-cols-1 lg:grid-cols-[7fr_5fr] gap-10 items-end">
        <div className="flex flex-col gap-3">
          <div className="text-[13px] text-accent font-semibold">Brief {brief.number}</div>
          <h1 className="text-[36px] leading-[1.05] tracking-tight font-bold">
            {brief.title}, {ranked.length} ways
          </h1>
          <p className="text-ink-2 text-[15px] leading-relaxed max-w-[560px]">
            The first tile is what the prompt gives you on its own. Every tile after it is the same prompt with one
            skill loaded, sorted by rating on this brief.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-ground-2 p-5 flex flex-col gap-2">
          <div className="text-[12px] text-ink-3 flex justify-between">
            <span>The prompt every skill was given</span>
            <span>Claude Sonnet 5.5 · seed 41</span>
          </div>
          <p className="text-[15px] leading-relaxed">{brief.prompt}</p>
        </div>
      </header>

      <div className={`grid ${cols} gap-x-4 gap-y-6`}>
        <SkillCard brief={brief} />
        {ranked.map((s) => (
          <SkillCard key={s.id} brief={brief} skill={s} />
        ))}
      </div>
    </main>
  );
}

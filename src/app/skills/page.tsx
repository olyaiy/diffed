import Link from "next/link";
import { briefs } from "@/data/briefs";
import { formatLift, formatNumber, overallRating, skillsByOverall } from "@/data/skills";
import { outputSrc } from "@/data/outputs";
import { OutputFrame } from "@/components/output-frame";

export default function SkillsIndex() {
  const ranked = skillsByOverall();
  const hero = briefs[0];
  return (
    <main className="max-w-[1200px] mx-auto px-6 pt-8 pb-20 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] leading-[1.05] tracking-tight">All skills, ranked</h1>
        <p className="text-ink-2 text-[15px] max-w-[560px]">
          Overall rating is the mean lift across all {briefs.length} briefs. Open a skill to see it on each one.
        </p>
      </header>
      <div className="border-t border-line">
        <div className="grid grid-cols-[40px_1fr_140px_180px_90px_90px] gap-4 items-center py-2.5 px-2 text-[12px] text-ink-3 border-b border-line">
          <div>#</div>
          <div>Skill</div>
          <div>Category</div>
          <div>On {hero.short.toLowerCase()}</div>
          <div className="text-right">Rating</div>
          <div className="text-right">Lift</div>
        </div>
        {ranked.map((s, i) => (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            className="grid grid-cols-[40px_1fr_140px_180px_90px_90px] gap-4 items-center py-3 px-2 border-b border-line hover:bg-ground-2"
          >
            <div className="text-ink-3">{i + 1}</div>
            <div>
              <div className="font-medium">{s.name}</div>
              <div className="text-[12px] text-ink-3 mt-0.5">by {s.author}</div>
            </div>
            <div className="text-ink-2">{s.category}</div>
            <OutputFrame
              src={outputSrc(hero.id, s.id)}
              width={hero.width}
              height={hero.height}
              title={s.name}
              className="rounded-md border border-line w-[180px]"
            />
            <div className="text-right tabular-nums font-medium">{formatNumber(overallRating(s))}</div>
            <div className={`text-right tabular-nums ${overallRating(s) < 1500 ? "text-neg" : "text-accent"}`}>
              {formatLift(overallRating(s) - 1500)}
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}

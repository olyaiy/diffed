import Link from "next/link";
import { examples } from "@/data/examples";
import { outputSrc } from "@/data/outputs";
import { formatLift, formatNumber, rating, skillsByRating } from "@/data/skills";
import { OutputFrame } from "@/components/output-frame";

export default function SkillsIndex() {
  const ranked = skillsByRating();
  return (
    <main className="max-w-[1200px] mx-auto px-6 md:px-12 pt-10 pb-20 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] leading-[1.05] tracking-tight">All skills, ranked</h1>
        <p className="text-ink-2 text-[15px] max-w-[560px]">
          Rating is how much better the pages made with the skill were judged than the same pages made without it.
        </p>
      </header>
      <div className="border-t border-line">
        <div className="grid grid-cols-[40px_1fr_140px_180px_90px_90px] gap-4 items-center py-2.5 px-2 label text-ink-3 border-b border-line">
          <div>No.</div>
          <div>Skill</div>
          <div>Category</div>
          <div>Example</div>
          <div className="text-right">Rating</div>
          <div className="text-right">Lift</div>
        </div>
        {ranked.map((s, i) => (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            className="grid grid-cols-[40px_1fr_140px_180px_90px_90px] gap-4 items-center py-3 px-2 border-b border-line hover:bg-ground-2"
          >
            <div className="label text-ink-3">{String(i + 1).padStart(2, "0")}</div>
            <div>
              <div className="font-display text-[20px]">{s.name}</div>
              <div className="text-[12px] text-ink-3 mt-0.5">by {s.author}</div>
            </div>
            <div className="text-ink-2">{s.category}</div>
            <div className="print print-flat w-[180px] !p-1">
              <OutputFrame src={outputSrc(examples[0].id, s.id)} title={s.name} />
            </div>
            <div className="text-right tabular-nums font-medium">{formatNumber(rating(s))}</div>
            <div className={`text-right tabular-nums ${s.lift < 0 ? "text-neg" : "text-accent"}`}>{formatLift(s.lift)}</div>
          </Link>
        ))}
      </div>
    </main>
  );
}

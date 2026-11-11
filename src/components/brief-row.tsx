import Link from "next/link";
import type { Brief } from "@/data/briefs";
import { skillsForBrief } from "@/data/skills";
import { SkillCard } from "./skill-card";

interface Props {
  brief: Brief;
  limit?: number;
}

/** One brief: the plain run first, then every skill sorted by rating on that brief. */
export function BriefRow({ brief, limit = 6 }: Props) {
  const ranked = skillsForBrief(brief.id).slice(0, limit);
  const cardWidth = "w-[224px]";
  return (
    <section>
      <div className="flex justify-between items-baseline gap-4 mb-3">
        <h2 className="font-display text-[22px] tracking-tight flex items-baseline gap-3">
          <span className="label text-ink-3">{brief.number}</span>
          <Link href={`/b/${brief.id}`} className="hover:text-accent">
            {brief.title}
          </Link>
        </h2>
        <Link href={`/b/${brief.id}`} className="text-[13px] text-accent font-semibold">
          All {skillsForBrief(brief.id).length} →
        </Link>
      </div>
      <div className="strip flex gap-3 overflow-x-auto pb-1 -mx-6 px-6">
        <SkillCard brief={brief} className={`flex-none ${cardWidth}`} />
        {ranked.map((s) => (
          <SkillCard key={s.id} brief={brief} skill={s} className={`flex-none ${cardWidth}`} />
        ))}
        <Link
          href={`/b/${brief.id}`}
          className={`flex-none ${cardWidth} rounded-lg border border-line flex items-center justify-center text-[13px] text-ink-3 hover:text-accent`}
          style={{ aspectRatio: `${brief.width} / ${brief.height}` }}
        >
          + more
        </Link>
      </div>
    </section>
  );
}

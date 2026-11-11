import Link from "next/link";
import { examples } from "@/data/examples";
import { outputSrc } from "@/data/outputs";
import { formatLift, formatNumber, rating, type Skill } from "@/data/skills";
import { OutputFrame } from "./output-frame";

/** One skill as a print on the desk: its first example, captioned. */
export function SkillCard({ skill, rank }: { skill: Skill; rank: number }) {
  return (
    <Link href={`/s/${skill.id}`} className="group flex flex-col gap-3">
      <div className="print print-flat transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]">
        <OutputFrame src={outputSrc(examples[0].id, skill.id)} title={skill.name} />
      </div>
      <div className="flex justify-between items-baseline gap-3">
        <div className="min-w-0">
          <div className="font-display text-[22px] leading-tight group-hover:text-accent">{skill.name}</div>
          <div className="label text-ink-3 mt-1 truncate">
            No. {String(rank).padStart(2, "0")} · {skill.author}
          </div>
        </div>
        <div className="text-right flex-none">
          <div className="tabular-nums font-semibold">{formatNumber(rating(skill))}</div>
          <div className={`label mt-1 ${skill.lift < 0 ? "text-neg" : "text-accent"}`}>{formatLift(skill.lift)}</div>
        </div>
      </div>
    </Link>
  );
}

import Link from "next/link";
import type { Brief } from "@/data/briefs";
import { baselineStyle, formatNumber, ratingFor, type Skill } from "@/data/skills";
import { renderOutput } from "@/lib/render-output";
import { OutputFrame } from "./output-frame";

interface Props {
  brief: Brief;
  /** Omit for the plain run. */
  skill?: Skill;
  className?: string;
}

/** One output, captioned. The first card in every row is the plain run. */
export function SkillCard({ brief, skill, className = "" }: Props) {
  const html = renderOutput(brief, skill ? skill.style : baselineStyle);
  const frame = (
    <OutputFrame
      html={html}
      width={brief.width}
      height={brief.height}
      title={`${brief.title} — ${skill ? skill.name : "no skill"}`}
      className="rounded-lg border border-line bg-ground-2"
    />
  );

  if (!skill) {
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        {frame}
        <div className="flex justify-between items-baseline gap-2 text-[13px]">
          <span className="font-semibold text-accent">Plain run</span>
          <span className="text-ink-3 text-[12px]">no skill</span>
        </div>
      </div>
    );
  }

  return (
    <Link href={`/s/${skill.id}?brief=${brief.id}`} className={`flex flex-col gap-2 group ${className}`}>
      {frame}
      <div className="flex justify-between items-baseline gap-2 text-[13px]">
        <span className="font-semibold group-hover:text-accent">{skill.name}</span>
        <span className="text-ink-3 text-[12px] tabular-nums">{formatNumber(ratingFor(skill, brief.id))}</span>
      </div>
    </Link>
  );
}

import Link from "next/link";
import type { CatalogSkill } from "@/db/catalog";
import { OutputFrame } from "./output-frame";
import { Publisher } from "./publisher";

/** One skill as a print on the desk: its first example, captioned with its name and publisher. */
export function SkillCard({ skill, src }: { skill: CatalogSkill; src: string | null }) {
  return (
    <Link href={`/s/${skill.id}`} className="group flex flex-col gap-3">
      <div className="print print-flat transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]">
        <OutputFrame src={src} title={skill.name} />
      </div>
      <div className="min-w-0">
        <div className="font-display text-[22px] leading-tight group-hover:text-accent">{skill.name}</div>
        <Publisher name={skill.author} logo={skill.authorLogo} verified={skill.verified} className="mt-1.5 text-[13px] text-ink-2 max-w-full" />
      </div>
    </Link>
  );
}

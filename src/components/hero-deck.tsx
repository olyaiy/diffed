"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Brief } from "@/data/briefs";
import { formatNumber, type Skill } from "@/data/skills";
import { OutputFrame } from "./output-frame";

interface DeckItem {
  skill: Skill;
  src: string;
  rating: number;
  rank: number;
}

interface Props {
  brief: Brief;
  items: DeckItem[];
  /** Colour of the caption under the print: white on the mat, ink where it sits on paper. */
  captionTone?: "white" | "ink";
}

/**
 * The hero: outputs laid on the mat like prints. The one in the middle is
 * the current skill; the previous and next sit either side. Click one, or
 * use the arrow keys, to bring it forward.
 */
export function HeroDeck({ brief, items, captionTone = "white" }: Props) {
  const onPaper = captionTone === "ink";
  const [index, setIndex] = useState(0);
  const n = items.length;

  const next = useCallback(() => setIndex((i) => (i + 1) % n), [n]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + n) % n), [n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const current = items[index];
  const before = items[(index - 1 + n) % n];
  const after = items[(index + 1) % n];

  return (
    <div className="select-none">
      <div className="relative mx-auto w-full max-w-[640px]">
        <SidePrint brief={brief} item={before} side="left" onClick={prev} />
        <SidePrint brief={brief} item={after} side="right" onClick={next} />

        <div className="print relative z-10">
          <CropMarks />
          <OutputFrame src={current.src} width={brief.width} height={brief.height} title={current.skill.name} eager />
        </div>
      </div>

      <div className={`relative z-10 mx-auto mt-5 w-full max-w-[640px] flex justify-between items-center gap-3 flex-wrap ${onPaper ? "text-ink" : "text-white"}`}>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <Link href={`/s/${current.skill.id}?brief=${brief.id}`} className="font-display text-[20px] hover:underline underline-offset-4">
            {current.skill.name}
          </Link>
          <span className={`label truncate ${onPaper ? "text-ink-3" : "text-white/70"}`}>
            {current.skill.author} · {formatNumber(current.rating)} · #{current.rank}
          </span>
        </div>
      </div>
    </div>
  );
}

/** The neighbouring print, tucked half behind the current one. Click to bring it forward. */
function SidePrint({ brief, item, side, onClick }: { brief: Brief; item: DeckItem; side: "left" | "right"; onClick: () => void }) {
  const left = side === "left";
  return (
    <button
      type="button"
      aria-label={`${left ? "Previous" : "Next"} skill: ${item.skill.name}`}
      onClick={onClick}
      className="print absolute top-[6%] w-[78%] cursor-pointer brightness-[0.82] hover:brightness-100 transition-[filter]"
      style={{
        [left ? "right" : "left"]: "52%",
        transform: `rotate(${left ? -5 : 4}deg)`,
        transformOrigin: left ? "bottom right" : "bottom left",
      }}
    >
      <OutputFrame src={item.src} width={brief.width} height={brief.height} title={item.skill.name} eager />
    </button>
  );
}

/** Corner registration marks just outside the print. */
function CropMarks() {
  const mark = "absolute w-3 h-3 border-white/80 pointer-events-none";
  return (
    <>
      <span className={`${mark} -top-4 -left-4 border-r border-b`} />
      <span className={`${mark} -top-4 -right-4 border-l border-b`} />
      <span className={`${mark} -bottom-4 -left-4 border-r border-t`} />
      <span className={`${mark} -bottom-4 -right-4 border-l border-t`} />
    </>
  );
}

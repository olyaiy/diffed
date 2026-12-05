"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Publisher } from "./publisher";
import { OutputFrame } from "./output-frame";

interface DeckItem {
  skill: { id: string; name: string; author: string; authorLogo: string | null; authorUrl: string | null; verified: boolean };
  src: string | null;
}

interface Props {
  items: DeckItem[];
}

/**
 * Width of the main print. It shrinks on short screens so the headline, the
 * print and its caption all fit on the mat without scrolling.
 */
const PRINT_WIDTH = "min(680px, max(340px, (100svh - 440px) * 1.4))";

/**
 * The hero: outputs laid on the mat like prints. The one in the middle is
 * the current skill; the previous and next sit either side. Click one, or
 * use the arrow keys, to bring it forward.
 */
export function HeroDeck({ items }: Props) {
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
      <div className="relative mx-auto w-full" style={{ maxWidth: PRINT_WIDTH }}>
        <SidePrint item={before} side="left" onClick={prev} />
        <SidePrint item={after} side="right" onClick={next} />

        <div className="print relative z-10">
          <CropMarks />
          <OutputFrame src={current.src} title={current.skill.name} eager />
        </div>
      </div>

      <div style={{ maxWidth: PRINT_WIDTH }} className="relative z-10 mx-auto mt-5 w-full flex items-center gap-3 min-w-0">
        <Link href={`/s/${current.skill.id}`} className="font-display text-[20px] text-white hover:underline underline-offset-4">
          {current.skill.name}
        </Link>
        <Publisher name={current.skill.author} logo={current.skill.authorLogo} verified={current.skill.verified} href={current.skill.authorUrl} onDark className="text-[13px] text-white/80" />
      </div>
    </div>
  );
}

/** The neighbouring print, tucked half behind the current one. Click to bring it forward. */
function SidePrint({ item, side, onClick }: { item: DeckItem; side: "left" | "right"; onClick: () => void }) {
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
      <OutputFrame src={item.src} title={item.skill.name} eager />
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

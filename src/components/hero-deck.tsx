"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Brief } from "@/data/briefs";
import { formatNumber, type Skill } from "@/data/skills";
import { OutputFrame } from "./output-frame";

interface DeckItem {
  skill: Skill;
  html: string;
  rating: number;
  rank: number;
}

interface Props {
  brief: Brief;
  items: DeckItem[];
  baselineHtml: string;
}

const BACK = [
  { top: 0, inset: 24, rotate: -1.5, opacity: 0.55 },
  { top: 28, inset: 16, rotate: 1, opacity: 0.8 },
  { top: 56, inset: 8, rotate: -0.5, opacity: 0.92 },
];

/** The hero: a stack of outputs you flick through, the plain run underneath. */
export function HeroDeck({ brief, items, baselineHtml }: Props) {
  const [index, setIndex] = useState(0);
  const [showPlain, setShowPlain] = useState(false);
  const n = items.length;

  const next = useCallback(() => setIndex((i) => (i + 1) % n), [n]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + n) % n), [n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "b" || e.key === "B") setShowPlain((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const current = items[index];
  // The three cards behind the front one are the next three in the stack.
  const behind = BACK.map((pos, k) => ({ pos, item: items[(index + 3 - k) % n] }));

  return (
    <div className="relative h-[520px] select-none">
      {behind.map(({ pos, item }) => (
        <div
          key={item.skill.id}
          className="absolute rounded-xl overflow-hidden border border-line bg-white"
          style={{
            left: pos.inset,
            right: pos.inset,
            top: pos.top,
            height: 300 + (56 - pos.top),
            transform: `rotate(${pos.rotate}deg)`,
            opacity: pos.opacity,
          }}
        >
          <OutputFrame html={item.html} width={brief.width} height={brief.height} title={item.skill.name} />
        </div>
      ))}

      <div
        className="absolute left-0 right-0 rounded-xl overflow-hidden border border-line bg-white"
        style={{ top: 88, height: 360, boxShadow: "0 16px 40px rgba(0,0,0,0.12)" }}
      >
        <OutputFrame
          html={showPlain ? baselineHtml : current.html}
          width={brief.width}
          height={brief.height}
          title={showPlain ? "Plain run" : current.skill.name}
        />
      </div>

      <div className="absolute left-0 right-0 bottom-0 flex justify-between items-center gap-3 flex-wrap">
        <div className="flex items-baseline gap-2.5 min-w-0">
          {showPlain ? (
            <>
              <span className="font-bold text-[15px] text-accent">Plain run</span>
              <span className="text-ink-3 text-[13px]">no skill · rating 1,500 by definition</span>
            </>
          ) : (
            <>
              <Link href={`/s/${current.skill.id}?brief=${brief.id}`} className="font-bold text-[15px] hover:text-accent">
                {current.skill.name}
              </Link>
              <span className="text-ink-3 text-[13px] truncate">
                {current.skill.author} · {formatNumber(current.rating)} · #{current.rank}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 text-[13px] text-ink-3">
          <span className="tabular-nums">
            {index + 1} of {n}
          </span>
          <button
            type="button"
            aria-label="Previous skill"
            onClick={prev}
            className="w-9 h-9 rounded-full border border-line bg-white inline-flex items-center justify-center text-ink hover:border-ink"
          >
            <Chevron dir="left" />
          </button>
          <button
            type="button"
            aria-label="Next skill"
            onClick={next}
            className="w-9 h-9 rounded-full bg-ink text-white inline-flex items-center justify-center"
          >
            <Chevron dir="right" />
          </button>
          <button
            type="button"
            onClick={() => setShowPlain((v) => !v)}
            aria-pressed={showPlain}
            className={`h-9 px-3 rounded-full border text-[13px] ${
              showPlain ? "bg-accent border-accent text-white" : "border-line bg-white text-ink hover:border-ink"
            }`}
          >
            {showPlain ? "Showing plain run" : "Show plain run"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dir === "left" ? <path d="M10 3L5 8l5 5" /> : <path d="M6 3l5 5-5 5" />}
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { Sticker } from "@/lib/skills/stickers";
import "./skill-stickers.css";

/** One row of stickers saying what the skill does. When they don't all fit, the row scrolls sideways. */
export function SkillStickers({ stickers }: { stickers: Sticker[] }) {
  const row = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const scrolls = more.left || more.right;

  const measure = () => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setMore((old) => (old.left === left && old.right === right ? old : { left, right }));
  };

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    // The words change width when the font arrives, which doesn't resize the row itself.
    for (const item of el.children) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  const move = (direction: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: calm ? "auto" : "smooth" });
  };

  return (
    <div className="stickers">
      <ul
        ref={row}
        onScroll={measure}
        className="stickers-row"
        aria-label="What this skill does"
        tabIndex={scrolls ? 0 : undefined}
        data-left={more.left || undefined}
        data-right={more.right || undefined}
      >
        {stickers.map((s) => (
          <li key={s.label} className="sticker">
            <svg aria-hidden="true" width="18" height="18">
              <use href={`/skill-stickers.svg#${s.icon}`} />
            </svg>
            {s.label}
          </li>
        ))}
      </ul>
      {scrolls && (
        <div className="stickers-arrows">
          <Arrow label="Previous stickers" d="M10 3.5 5.5 8l4.5 4.5" off={!more.left} onClick={() => move(-1)} />
          <Arrow label="More stickers" d="M6 3.5 10.5 8 6 12.5" off={!more.right} onClick={() => move(1)} />
        </div>
      )}
    </div>
  );
}

/** Stays focusable at the end of the row, so keyboard focus isn't lost there. */
function Arrow({ label, d, off, onClick }: { label: string; d: string; off: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} aria-disabled={off} onClick={off ? undefined : onClick}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </button>
  );
}

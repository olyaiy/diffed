"use client";

import { useRef, useState } from "react";
import { FRAME } from "@/data/examples";

interface Side {
  /** Whole-page screenshot; falls back to the poster when there is none. */
  full: string | null;
  poster: string | null;
  title: string;
  caption: React.ReactNode;
}

/**
 * Two whole pages side by side in screen-sized windows that scroll together,
 * so a change far down the page lines up with the same spot in the other.
 * Pages of different lengths are matched by how far down they are, not by pixels.
 */
export function ScrollCompare({ left, right }: { left: Side; right: Side }) {
  const panes = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const leading = useRef<number | null>(null);

  function sync(from: number) {
    // Ignore the scroll event our own update causes in the other pane.
    if (leading.current !== null && leading.current !== from) return;
    leading.current = from;
    const a = panes[from].current;
    const b = panes[1 - from].current;
    if (a && b) {
      const ratio = a.scrollTop / Math.max(1, a.scrollHeight - a.clientHeight);
      b.scrollTop = ratio * (b.scrollHeight - b.clientHeight);
    }
    requestAnimationFrame(() => (leading.current = null));
  }

  return (
    <div className="grid gap-6 md:gap-8 grid-cols-1 md:grid-cols-2">
      {[left, right].map((side, i) => (
        <figure key={i} className="flex flex-col gap-3">
          <div className="print">
            <Pane side={side} paneRef={panes[i]} onScroll={() => sync(i)} />
          </div>
          {side.caption}
        </figure>
      ))}
    </div>
  );
}

function Pane({ side, paneRef, onScroll }: { side: Side; paneRef: React.RefObject<HTMLDivElement | null>; onScroll: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = side.full && !broken ? side.full : side.poster;
  return (
    <div
      ref={paneRef}
      onScroll={onScroll}
      tabIndex={0}
      aria-label={`${side.title}, whole page. Scroll to see more.`}
      className="relative overflow-y-auto overscroll-contain bg-[#f1f1ef] [scrollbar-width:thin]"
      style={{ aspectRatio: `${FRAME.width} / ${FRAME.height}` }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- screenshots live on the R2 origin
        <img src={src} alt={side.title} loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} className="block w-full h-auto" />
      )}
    </div>
  );
}

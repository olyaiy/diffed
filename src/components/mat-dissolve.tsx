"use client";

import { useEffect, useRef, useState } from "react";

/** Chance that a cell has gone to paper, by row counted up from the bottom edge. */
const GONE = [1, 0.82, 0.58, 0.32, 0.12];

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Stable pseudo-random number in [0, 1) for a cell, so the pattern doesn't change between renders. */
function noise(col: number, row: number): number {
  const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Breaks the bottom edge of the mat into grid squares: whole cells of the
 * grid drop away to paper, more of them the closer to the edge. Has to
 * measure the mat, because cells are counted from its top-left corner.
 */
export function MatDissolve() {
  const ref = useRef<HTMLDivElement>(null);
  const [cells, setCells] = useState<Cell[]>([]);

  useEffect(() => {
    const el = ref.current;
    const mat = el?.parentElement;
    if (!el || !mat) return;

    const layout = () => {
      const css = getComputedStyle(mat);
      const px = (name: string) => parseFloat(css.getPropertyValue(name));
      const inset = px("--mat-inset");
      const top = px("--mat-top");
      const size = px("--mat-major") / 2;
      const { width, height } = mat.getBoundingClientRect();

      const lastRow = Math.floor((height - top) / size);
      const cols = Math.ceil((width - inset) / size);
      const out: Cell[] = [];
      // The strip under the last whole row always goes, so the edge is never a straight green line.
      for (let r = 0; r < GONE.length; r++) {
        const row = lastRow - r;
        if (row < 0) break;
        for (let col = -1; col < cols; col++) {
          if (noise(col, row) >= GONE[r]) continue;
          const y = top + row * size;
          out.push({ x: inset + col * size, y, w: size, h: r === 0 ? height - y : size });
        }
      }
      setCells(out);
    };

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(mat);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="absolute inset-0 pointer-events-none">
      {cells.map((c) => (
        <span
          key={`${c.x}:${c.y}`}
          className="absolute bg-ground"
          style={{ left: c.x, top: c.y, width: c.w + 0.5, height: c.h + 0.5 }}
        />
      ))}
    </div>
  );
}

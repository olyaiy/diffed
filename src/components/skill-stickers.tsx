"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import type { Sticker } from "@/lib/skills/stickers";
import "./skill-stickers.css";

/** How far the mouse moves before a press counts as dragging the row. */
const DRAG = 4;
/** The row's own padding. With no more than this hidden, every sticker is in full view and nothing fades. */
const EDGE = 6;

/**
 * One row of stickers saying what the skill does, each with a note that explains
 * it. When they don't all fit, the row scrolls sideways or can be dragged.
 */
export function SkillStickers({ stickers }: { stickers: Sticker[] }) {
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const [active, setActive] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const id = useId();

  const measure = () => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > EDGE;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - EDGE;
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

  // The note hangs outside the row, which would cut it off, so it is placed under its sticker by hand.
  useEffect(() => {
    if (active === null) return;
    const place = () => {
      const box = root.current?.getBoundingClientRect();
      const sticker = row.current?.children[active]?.getBoundingClientRect();
      const el = note.current;
      if (!box || !sticker || !el) return;
      const middle = Math.min(Math.max(sticker.left + sticker.width / 2 - box.left, 18), box.width - 18);
      const left = Math.min(Math.max(middle - el.offsetWidth / 2, 0), box.width - el.offsetWidth);
      el.style.left = `${left}px`;
      el.style.setProperty("--point", `${middle - left}px`);
    };
    place();
    const list = row.current;
    const outside = (e: Event) => {
      if (!list?.contains(e.target as Node)) setActive(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null);
    };
    list?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      list?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [active]);

  const press = (e: PointerEvent<HTMLUListElement>) => {
    const el = e.currentTarget;
    if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
    drag.current = { x: e.clientX, from: el.scrollLeft, moved: false };
  };
  const pull = (e: PointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    if (!d) return;
    if (e.buttons === 0) return release();
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < DRAG) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      setActive(null);
    }
    e.currentTarget.scrollLeft = d.from - (e.clientX - d.x);
  };
  const release = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <div ref={root} className="stickers">
      <ul
        ref={row}
        className="stickers-row"
        aria-label="What this skill does"
        data-left={more.left || undefined}
        data-right={more.right || undefined}
        data-dragging={dragging || undefined}
        onScroll={measure}
        onPointerDown={press}
        onPointerMove={pull}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {stickers.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              className="sticker"
              data-color={s.color}
              aria-describedby={`${id}-${i}`}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse" && !drag.current?.moved) setActive(i);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setActive(null);
              }}
              onFocus={(e) => {
                if (!e.currentTarget.matches(":focus-visible")) return;
                // Browsers leave a half-hidden sticker where it is.
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                setActive(i);
              }}
              onBlur={() => setActive(null)}
              onClick={(e) => {
                // A drag ends in a click too, on the row rather than a sticker the mouse is resting on.
                if (e.currentTarget.matches(":hover, :focus-visible")) setActive(i);
              }}
            >
              <svg aria-hidden="true" width="15" height="15">
                <use href={`/skill-stickers.svg#${s.icon}`} />
              </svg>
              {s.label}
            </button>
            <span id={`${id}-${i}`} hidden>
              This skill emphasizes {s.emphasizes}
            </span>
          </li>
        ))}
      </ul>
      {active !== null && (
        <div ref={note} className="stickers-note" aria-hidden="true">
          This skill emphasizes {stickers[active].emphasizes}
        </div>
      )}
    </div>
  );
}

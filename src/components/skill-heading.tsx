"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { SkillStickers } from "@/components/skill-stickers";
import type { Sticker } from "@/lib/skills/stickers";

/** Room kept between the last line of text and where the grid starts again. */
const GAP = 24;
/** About three lines. Only a first guess, so the button doesn't pop in; the real check is measured. */
const LONG = 210;

/** Fades the end of the last line, where Read more sits, so the button doesn't add a line of its own. */
const FADE =
  "linear-gradient(#000 calc(100% - 1.55em), transparent 0), linear-gradient(90deg, #000 calc(100% - 150px), transparent calc(100% - 84px))";

/**
 * The skill's name and description, printed straight on the mat. It tells the
 * mat how many grid rows to leave blank behind it, and next to the tag it stays
 * inside the five blank columns (see .mat-clear). Descriptions can run past 100
 * words, so long ones are cut short until asked for.
 */
export function SkillHeading({
  name,
  category,
  description,
  stickers = [],
}: {
  name: string;
  category: string;
  description: string;
  stickers?: Sticker[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(description.length > LONG);
  const textId = useId();
  const cut = long && !open;

  useEffect(() => {
    const el = root.current;
    const scope = el?.closest<HTMLElement>(".mat-page");
    const grid = scope?.querySelector<HTMLElement>(".mat-grid");
    if (!el || !scope || !grid) return;
    const measure = () => {
      const p = text.current;
      if (p && !open) setLong(p.scrollHeight > p.clientHeight + 2);
      const row = parseFloat(getComputedStyle(grid).getPropertyValue("--mat-major"));
      const depth = el.getBoundingClientRect().bottom - grid.getBoundingClientRect().top + GAP;
      // Half rows are allowed: each is one number on the ruler.
      if (row > 0) scope.style.setProperty("--clear-rows", String(Math.max(1, Math.ceil((depth / row) * 2) / 2)));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (text.current) observer.observe(text.current);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div ref={root} className="min-w-0 self-start lg:max-w-[calc(5*var(--mat-major)-var(--pad))]">
      <div className="label !text-[12px] font-medium mb-3">
        <Link href="/skills" className="hover:underline underline-offset-4">
          All skills
        </Link>
        <span className="mx-2.5 text-white/70">/</span>
        {category}
      </div>
      <h1 className="font-display text-[44px] md:text-[64px] leading-[1.02] tracking-[-0.02em]">{name}</h1>
      <div className="relative mt-3.5 max-w-[576px]">
        <p
          ref={text}
          id={textId}
          className={`text-[16px] md:text-[17px] leading-[1.55] font-medium text-pretty ${open ? "" : "line-clamp-6 md:line-clamp-3"}`}
          style={cut ? { maskImage: FADE } : undefined}
        >
          {description}
        </p>
        {long && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={textId}
            onClick={() => setOpen(!open)}
            className={`text-[14px] leading-[26px] font-semibold underline underline-offset-4 decoration-1 hover:decoration-2 cursor-pointer ${open ? "mt-1.5" : "absolute right-0 bottom-0"}`}
          >
            {open ? "Show less" : "Read more"}
          </button>
        )}
      </div>
      {stickers.length > 0 && <SkillStickers stickers={stickers} />}
    </div>
  );
}

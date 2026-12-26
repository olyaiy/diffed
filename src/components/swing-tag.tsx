"use client";

import { useEffect, useRef, useState } from "react";
import { spring } from "@/lib/spring";
import { VerifiedSeal } from "./publisher";
import "./swing-tag.css";

interface Props {
  author: string;
  logo: string | null;
  verified: boolean;
  /** Publisher's website or GitHub account. */
  href: string | null;
  installs: number | null;
  stars: number | null;
  /** "6 weeks ago" */
  updated: string;
  sourceUrl: string | null;
  /** The command the button copies. Null hides the button. */
  install: string | null;
}

/** How far the tag and the one behind it hang from straight down, in degrees. Matches swing-tag.css. */
const REST = 1.5;
const REST_BEHIND = -6;
/** How long "Copied!" stays up. */
const COPIED_MS = 3200;

/**
 * A shop tag tied to the top of the mat: who made the skill and the proof it's
 * worth trying. It swings when dragged or brushed past, and Install copies the
 * command and spins the tag round to say so.
 */
export function SwingTag({ author, logo, verified, href, installs, stars, updated, sourceUrl, install }: Props) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const flipped = status !== "idle";
  const tag = useRef<HTMLDivElement>(null);
  const turner = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  const flip = useRef<((open: boolean) => void) | null>(null);

  useEffect(() => {
    const el = tag.current;
    const turnEl = turner.current;
    const behindEl = behind.current;
    if (!el || !turnEl || !behindEl) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // The tag behind trails the front one: each move of the front pushes it the other way.
    const trail = spring({ stiffness: 38, damping: 2.6, start: REST_BEHIND, still }, (a) => {
      behindEl.style.transform = `rotate(${a.toFixed(2)}deg)`;
    });
    let previous = REST;
    const swing = spring({ stiffness: 46, damping: 2.3, start: REST, still }, (a) => {
      el.style.transform = `rotate(${a.toFixed(2)}deg)`;
      trail.kick((previous - a) * 1.1);
      previous = a;
    });
    const turn = spring({ stiffness: 60, damping: 6.2, start: 0, still }, (a) => {
      turnEl.style.transform = `rotateY(${a.toFixed(2)}deg)`;
    });

    let open = false;
    let drag: { x: number; angle: number } | null = null;

    flip.current = (next) => {
      if (next === open) return;
      open = next;
      turn.to(open ? 180 : 0);
      swing.kick(open ? -10 : 8);
    };

    function down(e: PointerEvent) {
      if (e.button !== 0 || (e.target as Element).closest("button, a, code")) return;
      drag = { x: e.clientX, angle: swing.value };
      el!.setPointerCapture(e.pointerId);
      el!.dataset.dragging = "";
    }
    function move(e: PointerEvent) {
      if (drag) {
        swing.to(clamp(drag.angle - (e.clientX - drag.x) * 0.16, 16));
      } else if (e.pointerType === "mouse" && !still) {
        swing.kick(clamp(-e.movementX * 0.4, 5));
        if (!open) {
          const box = el!.getBoundingClientRect();
          turn.to(((e.clientX - box.left) / box.width - 0.5) * 22);
        }
      }
    }
    function up() {
      if (!drag) return;
      drag = null;
      delete el!.dataset.dragging;
      swing.to(REST);
    }
    function leave() {
      if (!open) turn.to(0);
    }

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    // A small sway on arrival, so it reads as something hanging.
    if (!still) swing.kick(24);

    return () => {
      flip.current = null;
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      trail.stop();
      swing.stop();
      turn.stop();
    };
  }, []);

  useEffect(() => {
    flip.current?.(flipped);
    // A failed copy stays up, since the command there is needed.
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), COPIED_MS);
    return () => clearTimeout(timer);
  }, [status, flipped]);

  async function copy() {
    if (!install) return;
    try {
      await navigator.clipboard.writeText(install);
      setStatus("copied");
    } catch {
      setStatus("failed"); // the browser blocked it; the back shows the command to copy by hand
    }
  }

  const facts = [
    installs !== null && { icon: <DownloadIcon />, text: <><b>{readable(installs)}</b> {installs === 1 ? "install" : "installs"}</> },
    stars !== null && { icon: <StarIcon />, text: <><b>{readable(stars)}</b> {stars === 1 ? "star" : "stars"} on GitHub</> },
    { icon: <ClockIcon />, text: <>Updated <b>{updated}</b></> },
  ].filter((f) => f !== false);
  const hasActions = install !== null || sourceUrl !== null;
  // The paper is drawn to fit: 31px a fact, 64px for the buttons.
  const height = 149 + facts.length * 31 + (hasActions ? 64 : 0);
  const Name = href ? "a" : "span";

  return (
    <div className="swing-tag-clip">
      <div ref={tag} className="swing-tag" style={{ height }}>
        <div ref={behind} className="swing-tag-behind">
          <Paper height={height} fill="#f0764a" ring="#d95f34" />
        </div>
        <div className="swing-tag-stage">
          <div ref={turner} className="swing-tag-turner">
            <div className="swing-tag-side swing-tag-front" inert={flipped}>
              <Paper height={height} fill="#fffefa" ring="#d9b98a" />
              <div className="text-[13px] text-ink-3">Made by</div>
              <Name
                {...(href ? { href, target: "_blank", rel: "noreferrer", draggable: false } : {})}
                title={author}
                className={`swing-tag-name ${href ? "hover:underline" : ""}`}
                style={{ fontSize: nameSize(author) }}
              >
                {logo && (
                  // eslint-disable-next-line @next/next/no-img-element -- publisher avatar from GitHub
                  <img src={logo} alt="" width={30} height={30} draggable={false} />
                )}
                <span className="truncate">{author}</span>
                {verified && <VerifiedSeal size={17} />}
              </Name>
              <ul className="swing-tag-facts">
                {facts.map((f, i) => (
                  <li key={i}>
                    {f.icon}
                    <span>{f.text}</span>
                  </li>
                ))}
              </ul>
              {hasActions && (
                <div className="swing-tag-actions">
                  {install && (
                    <button type="button" onClick={copy} className="swing-tag-install">
                      Install skill
                    </button>
                  )}
                  {sourceUrl && (
                    <a href={sourceUrl} target="_blank" rel="noreferrer" draggable={false} className="swing-tag-source">
                      <GitHubIcon />
                      Source
                    </a>
                  )}
                </div>
              )}
            </div>
            <div className="swing-tag-side swing-tag-back" inert={!flipped}>
              <Paper height={height} fill="#fffefa" ring="#d9b98a" />
              {status === "failed" ? (
                <>
                  <span>Your browser blocked the copy. Here&rsquo;s the command:</span>
                  <code>{install}</code>
                  <button type="button" onClick={() => setStatus("idle")} className="swing-tag-source">
                    Back
                  </button>
                </>
              ) : (
                <>
                  <strong>Copied!</strong>
                  <span>
                    Now paste it in
                    <br />
                    your terminal.
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <TagString />
      </div>
      <span className="sr-only" aria-live="polite">
        {status === "copied" ? "Copied. Now paste it in your terminal." : status === "failed" ? "The copy was blocked. The command is shown on the tag." : ""}
      </span>
    </div>
  );
}

function clamp(n: number, limit: number) {
  return Math.max(-limit, Math.min(limit, n));
}

/** 1100000 → "1.1 million", 193600 → "194K", 8432 → "8,432". */
function readable(n: number): string {
  if (n >= 1_000_000) return new Intl.NumberFormat("en-US", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 }).format(n);
  if (n >= 10_000) return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 0 }).format(n);
  return n.toLocaleString("en-US");
}

/** Longer names get smaller type, so they stay on the tag. */
function nameSize(name: string): number {
  if (name.length <= 10) return 30;
  if (name.length <= 13) return 24;
  return 19;
}

/** The tag's outline with its punched hole and the paper ring around it. */
function Paper({ height, fill, ring }: { height: number; fill: string; ring: string }) {
  const outline = `M50 1H206Q213 1 218 6L250 38Q255 43 255 50V${height - 9}Q255 ${height - 1} 247 ${height - 1}H9Q1 ${height - 1} 1 ${height - 9}V50Q1 43 6 38L38 6Q43 1 50 1Z`;
  return (
    <svg className="swing-tag-paper" viewBox={`0 0 256 ${height}`} aria-hidden="true">
      <path d={`${outline}M128 21a8 8 0 1 0 .01 0Z`} fill={fill} fillRule="evenodd" />
      <path d={outline} fill="none" stroke="rgba(23,32,27,0.1)" />
      <circle cx="128" cy="29" r="12.5" fill="none" stroke={ring} strokeWidth="8" />
    </svg>
  );
}

const STRANDS = "M40 166C31 150 33 130 39 112M40 166C49 150 47 130 41 112M39 112C36 70 38 30 36 -10M41 112C44 70 43 30 45 -10";

function TagString() {
  return (
    <svg className="swing-tag-string" viewBox="0 0 80 190" fill="none" strokeLinecap="round" aria-hidden="true">
      <path d={STRANDS} stroke="#0b3d29" strokeOpacity="0.3" strokeWidth="2.6" transform="translate(5 5)" />
      <path d={`${STRANDS}M39 112C30 120 25 126 22 136M41 112C50 118 56 122 61 131`} stroke="#f3ead4" strokeWidth="2.2" />
      <ellipse cx="40" cy="111" rx="5" ry="4.2" fill="#f3ead4" stroke="#cbbd9a" />
    </svg>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={19} height={19} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="flex-none text-accent" aria-hidden="true">
      {children}
    </svg>
  );
}

function DownloadIcon() {
  return (
    <Icon>
      <path d="M12 4v11M7.5 11 12 15.500 16.500 11M5 20h14" />
    </Icon>
  );
}

function StarIcon() {
  return (
    <Icon>
      <path d="m12 3 2.750 5.700 6.250.850-4.550 4.350 1.100 6.200L12 17.100l-5.550 3 1.100-6.200L3 9.550l6.250-.850z" />
    </Icon>
  );
}

function ClockIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.500V12l3 2" />
    </Icon>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" width={16} height={16} fill="currentColor" className="flex-none" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { HOLE_Y, TagPhysics, type Pose } from "@/lib/tag-physics";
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
  /** What the two cards on the back copy. Null hides the Install button. */
  install: { prompt: string; command: string } | null;
}

/** How the tag hangs before anything touches it. */
const REST = new TagPhysics().pose();
/** When the front faces the viewer mid-twirl, so the back can change unseen. */
const SWAP_MS = 200;
/** How long "Copied!" stays up. */
const COPIED_MS = 3400;
/** The back needs this much room for its two cards. */
const MIN_HEIGHT_WITH_BACK = 296;

const PASTE = { prompt: "Now paste it to your AI agent.", command: "Now paste it in your terminal." };

/**
 * A shop tag tied to the top of the mat: who made the skill and the proof it's
 * worth trying. It can be picked up and swung. Install turns it over to ask how,
 * and picking a card copies it and twirls the tag to say so.
 */
export function SwingTag({ author, logo, verified, href, installs, stars, updated, sourceUrl, install }: Props) {
  const [turned, setTurned] = useState(false);
  const [panel, setPanel] = useState<"choose" | "copied" | "failed">("choose");
  const [kind, setKind] = useState<"prompt" | "command">("prompt");

  const root = useRef<HTMLDivElement>(null);
  const papers = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const turner = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  const string = useRef<SVGGElement>(null);
  const installButton = useRef<HTMLButtonElement>(null);
  const promptButton = useRef<HTMLButtonElement>(null);
  const motion = useRef<{ turnBy: (halfTurns: number) => void } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const rootEl = root.current;
    const papersEl = papers.current;
    if (!rootEl || !papersEl) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tag = new TagPhysics();
    let halfTurns = 0;
    let frame = 0;
    let last = 0;

    function draw() {
      const pose = tag.pose();
      if (body.current) body.current.style.transform = bodyTransform(pose);
      if (behind.current) behind.current.style.transform = behindTransform(pose);
      if (turner.current) {
        turner.current.style.transform = turnerTransform(pose);
        turner.current.style.setProperty("--shade", (0.16 * Math.abs(Math.sin(pose.turn))).toFixed(3));
      }
      const [shadow, line, knot] = string.current?.children ?? [];
      shadow?.setAttribute("d", pose.string);
      line?.setAttribute("d", pose.string + pose.ends);
      knot?.setAttribute("transform", knotTransform(pose));
    }
    function step(now: number) {
      tag.advance((now - last) / 1000);
      last = now;
      draw();
      frame = tag.resting ? 0 : requestAnimationFrame(step);
    }
    /** Run until it comes to rest again. */
    function wake() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    }

    motion.current = {
      turnBy(n) {
        halfTurns += n;
        tag.lean = 0;
        tag.turnTo(halfTurns * Math.PI);
        if (still) {
          tag.settle();
          draw();
          return;
        }
        // A twirl hops up a little, as if flicked.
        tag.push(0, Math.abs(n) > 1 ? -420 : -140);
        wake();
      },
    };

    /** Where the pointer is, measured from the top middle of the tag at rest. */
    function at(e: PointerEvent) {
      const box = rootEl!.getBoundingClientRect();
      return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top };
    }
    function down(e: PointerEvent) {
      if (still || e.button !== 0 || (e.target as Element).closest("button, a, code")) return;
      const { x, y } = at(e);
      tag.lean = 0;
      tag.grab(x, y);
      papersEl!.setPointerCapture(e.pointerId);
      papersEl!.dataset.held = "";
      wake();
    }
    function move(e: PointerEvent) {
      if (still) return;
      const { x, y } = at(e);
      if (tag.held) {
        tag.moveHand(x, y);
      } else if (e.pointerType === "mouse") {
        // Brushing past nudges it, but it holds steady for someone aiming at a button.
        const front = halfTurns % 2 === 0;
        tag.calm = !front || (e.target as Element).closest("button, a, .swing-tag-actions") !== null;
        tag.lean = tag.calm ? 0 : clamp(x / 128, 1) * 0.19;
        if (!tag.calm) tag.push(clamp(e.movementX * 0.5, 16), 0);
      }
      wake();
    }
    function up() {
      if (!tag.held) return;
      tag.release();
      delete papersEl!.dataset.held;
      wake();
    }
    function leave() {
      tag.calm = false;
      tag.lean = 0;
      if (!still) wake();
    }

    papersEl.addEventListener("pointerdown", down);
    papersEl.addEventListener("pointermove", move);
    papersEl.addEventListener("pointerup", up);
    papersEl.addEventListener("pointercancel", up);
    papersEl.addEventListener("lostpointercapture", up);
    papersEl.addEventListener("pointerleave", leave);
    // A small sway on arrival, so it reads as something hanging.
    if (!still) {
      tag.push(170, 0);
      wake();
    }

    return () => {
      motion.current = null;
      cancelAnimationFrame(frame);
      papersEl.removeEventListener("pointerdown", down);
      papersEl.removeEventListener("pointermove", move);
      papersEl.removeEventListener("pointerup", up);
      papersEl.removeEventListener("pointercancel", up);
      papersEl.removeEventListener("lostpointercapture", up);
      papersEl.removeEventListener("pointerleave", leave);
    };
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  function later(run: () => void, ms: number) {
    timers.current.push(setTimeout(run, ms));
  }
  function cancelTimers() {
    timers.current.forEach(clearTimeout);
    timers.current.length = 0;
  }

  // Keyboard focus follows the side that's showing.
  const wasTurned = useRef(false);
  useEffect(() => {
    if (turned === wasTurned.current) return;
    wasTurned.current = turned;
    if (turned) {
      promptButton.current?.focus({ preventScroll: true });
    } else if (document.activeElement === document.body || root.current?.contains(document.activeElement)) {
      installButton.current?.focus({ preventScroll: true });
    }
  }, [turned]);

  function turnOver() {
    cancelTimers();
    setPanel("choose");
    setTurned(true);
    motion.current?.turnBy(1);
  }

  function turnBack() {
    cancelTimers();
    setTurned(false);
    motion.current?.turnBy(panel === "copied" ? 1 : -1);
  }

  async function copy(what: "prompt" | "command") {
    if (!install) return;
    setKind(what);
    try {
      await navigator.clipboard.writeText(install[what]);
    } catch {
      setPanel("failed"); // the browser blocked it; show the text to copy by hand, for as long as it's needed
      return;
    }
    cancelTimers();
    motion.current?.turnBy(2);
    later(() => setPanel("copied"), SWAP_MS);
    later(() => {
      setTurned(false);
      motion.current?.turnBy(1);
    }, COPIED_MS);
  }

  const facts = [
    installs !== null && { icon: <DownloadIcon />, text: <><b>{readable(installs)}</b> {installs === 1 ? "install" : "installs"}</> },
    stars !== null && { icon: <StarIcon />, text: <><b>{readable(stars)}</b> {stars === 1 ? "star" : "stars"} on GitHub</> },
    { icon: <ClockIcon />, text: <>Updated <b>{updated}</b></> },
  ].filter((f) => f !== false);
  const hasActions = install !== null || sourceUrl !== null;
  // The paper is drawn to fit: 31px a fact, 64px for the buttons.
  const height = Math.max(install ? MIN_HEIGHT_WITH_BACK : 0, 149 + facts.length * 31 + (hasActions ? 64 : 0));
  const Name = href ? "a" : "span";

  return (
    <div
      ref={root}
      className="swing-tag-clip"
      onKeyDown={(e) => {
        if (e.key === "Escape" && turned) turnBack();
      }}
    >
      <div className="swing-tag" style={{ height }}>
        <div ref={papers} className="swing-tag-papers">
          <div ref={behind} className="swing-tag-behind" style={{ transform: behindTransform(REST) }}>
            <Paper height={height} fill="#f0764a" ring="#d95f34" />
          </div>
          <div ref={body} className="swing-tag-body" style={{ transform: bodyTransform(REST) }}>
            <div ref={turner} className="swing-tag-turner">
              <div className="swing-tag-side swing-tag-front" inert={turned}>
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
                      <button ref={installButton} type="button" onClick={turnOver} className="swing-tag-install">
                        Install skill
                      </button>
                    )}
                    {sourceUrl && (
                      <a href={sourceUrl} target="_blank" rel="noreferrer" draggable={false} className="swing-tag-link">
                        <GitHubIcon />
                        Source
                      </a>
                    )}
                  </div>
                )}
              </div>
              {install && (
                <div className="swing-tag-side swing-tag-back" inert={!turned}>
                  <Paper height={height} fill="#fffefa" ring="#d9b98a" />
                  {panel === "choose" && (
                    <>
                      <h2>
                        How do you want
                        <br />
                        to install it?
                      </h2>
                      <button ref={promptButton} type="button" onClick={() => copy("prompt")} className="swing-tag-card swing-tag-card-main">
                        <span className="swing-tag-tile">
                          <AgentIcon />
                        </span>
                        <span>
                          <b>Copy prompt</b>
                          <small>For your AI agent</small>
                        </span>
                        <CopyIcon />
                      </button>
                      <button type="button" onClick={() => copy("command")} className="swing-tag-card">
                        <span className="swing-tag-tile">
                          <TerminalIcon />
                        </span>
                        <span>
                          <b>Copy command</b>
                          <small>For your terminal</small>
                        </span>
                        <CopyIcon />
                      </button>
                    </>
                  )}
                  {panel === "copied" && (
                    <div className="swing-tag-copied">
                      <CheckIcon />
                      <strong>Copied!</strong>
                      <p>{PASTE[kind]}</p>
                    </div>
                  )}
                  {panel === "failed" && (
                    <>
                      <p>Your browser blocked the copy. Here&rsquo;s the {kind}:</p>
                      <code tabIndex={0}>{install[kind]}</code>
                    </>
                  )}
                  {panel !== "copied" && (
                    <button type="button" onClick={turnBack} className="swing-tag-link swing-tag-return">
                      <BackIcon />
                      Back
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        <svg className="swing-tag-string" viewBox="-600 -150 1200 1000" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <g ref={string}>
            <path d={REST.string} stroke="#0b3d29" strokeOpacity="0.3" strokeWidth="2.6" transform="translate(5 5)" />
            <path d={REST.string + REST.ends} stroke="#f3ead4" strokeWidth="2.2" />
            <ellipse rx="5" ry="4.2" fill="#f3ead4" stroke="#cbbd9a" transform={knotTransform(REST)} />
          </g>
        </svg>
      </div>
      <span className="sr-only" aria-live="polite">
        {turned && panel === "copied" && `Copied. ${PASTE[kind]}`}
        {turned && panel === "failed" && `The copy was blocked. The ${kind} is shown on the tag.`}
      </span>
    </div>
  );
}

function bodyTransform(p: Pose) {
  return `translate(${p.x.toFixed(2)}px, ${(p.y - HOLE_Y).toFixed(2)}px) rotate(${p.angle.toFixed(4)}rad)`;
}

function behindTransform(p: Pose) {
  return `translate(${p.x.toFixed(2)}px, ${(p.y - HOLE_Y).toFixed(2)}px) rotate(${p.angleBehind.toFixed(4)}rad) perspective(900px) rotateY(${p.turnBehind.toFixed(4)}rad)`;
}

function turnerTransform(p: Pose) {
  return `rotateX(${p.lift.toFixed(4)}rad) rotateY(${p.turn.toFixed(4)}rad)`;
}

function knotTransform(p: Pose) {
  return `translate(${p.knot.x.toFixed(2)} ${p.knot.y.toFixed(2)}) rotate(${((p.knot.angle * 180) / Math.PI).toFixed(1)})`;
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
      <path className="swing-tag-shade" d={`${outline}M128 21a8 8 0 1 0 .01 0Z`} fill="#17201b" fillRule="evenodd" />
      <circle cx="128" cy="29" r="12.5" fill="none" stroke={ring} strokeWidth="8" />
    </svg>
  );
}

function Icon({ children, size = 19, className = "text-accent" }: { children: React.ReactNode; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${className}`} aria-hidden="true">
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

/** A speech bubble with a spark in it. */
function AgentIcon() {
  return (
    <Icon size={21} className="">
      <path d="M6 4h12a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 18 17h-6l-4.5 3.5V17H6a2.5 2.5 0 0 1-2.5-2.5v-8A2.5 2.5 0 0 1 6 4Z" />
      <path d="M12 7c.35 2.200 1.300 3.150 3.5 3.5-2.200.35-3.150 1.300-3.5 3.5-.35-2.200-1.300-3.150-3.5-3.5C10.700 10.150 11.650 9.200 12 7Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

function TerminalIcon() {
  return (
    <Icon size={21} className="">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="m7 9.5 3 2.5-3 2.5M12.5 15H17" />
    </Icon>
  );
}

function CopyIcon() {
  return (
    <Icon size={17} className="swing-tag-card-copy">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5.5 15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v.5" />
    </Icon>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 44 44" width={44} height={44} fill="none" aria-hidden="true">
      <circle cx="22" cy="22" r="22" fill="var(--color-accent)" />
      <path d="m13.5 22.5 6 6 11.5-12.5" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BackIcon() {
  return (
    <Icon size={15} className="">
      <path d="M15 5.5 8.5 12l6.5 6.5" />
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

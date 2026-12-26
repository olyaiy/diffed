"use client";

import { useState } from "react";
import { CuttingMat } from "./cutting-mat";
import "./method.css";

/** The method as one sentence. Each clause is a step, with a line of detail shown while it's active. */
const steps = [
  ["We write one brief,", "It says what the page is for and who will use it. How it looks is up to Claude."],
  ["have Claude build it twice,", "Two fresh sessions get the same model and the same brief. Only one gets the skill."],
  ["and lay the results side by side.", "Open the live pages, scroll around and judge them yourself."],
];

// Give both clip paths identical bounds, including the paperclip above the sheet.
function SweepBounds() {
  return <rect y="-24" width="330" height="264" fill="none" stroke="none" />;
}

type Comparison = { before: string; after: string; name: string } | null;

function Print({ src, label }: { src?: string; label: string }) {
  return (
    <>
      <g className="dm-window">
        <SweepBounds />
        {src ? (
          <image href={src} x="6" y="6" width="318" height="226" preserveAspectRatio="xMidYMin slice" />
        ) : (
          <text x="165" y="124" className="dm-brief" textAnchor="middle">{label}</text>
        )}
      </g>
      <text x="165" y="279" className="dm-caption" textAnchor="middle">{label}</text>
    </>
  );
}

function Brief() {
  return (
    <g className="dm-contents">
      <SweepBounds />
      <text x="26" y="33" className="dm-label">DESIGN BRIEF</text>
      <path stroke="#c4c9bf" d="M26 48H304" />
      <path d="M24 140l146 -2" stroke="#ceebac" strokeWidth="17" />
      <text x="26" y="85" className="dm-brief">
        Design a landing page for
        <tspan x="26" dy="30">a business account and</tspan>
        <tspan x="26" dy="30">corporate card for small</tspan>
        <tspan x="26" dy="30">companies.</tspan>
      </text>
      <path d="M282 7v32a8 8 0 0 0 16 0V-4a11 11 0 0 0-22 0v24" fill="none" stroke="#777e78" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  );
}

function Drawing({ step, comparison }: { step: number; comparison: Comparison }) {
  return (
    <div className="dm-stage mat" aria-hidden="true">
      <CuttingMat />
      <svg viewBox="0 0 540 352" data-step={step}>
        {["left", "right"].map(side => (
          <g key={side} className={`dm-sheet dm-${side}`}>
            <rect className="dm-paper" width="330" height="216" rx="2" fill="var(--paper)" />
            <Brief />
            {side === "right" && (
              <g className="dm-skill">
                <rect x="152" y="190" width="196" height="54" fill="#ffe49e" />
                <text x="250" y="224" textAnchor="middle" className="dm-label">+ Skill</text>
              </g>
            )}
            <Print
              src={side === "right" ? comparison?.after : comparison?.before}
              label={side === "left" ? "Without skill" : comparison ? `With ${comparison.name}` : "With skill"}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function Method({ comparison }: { comparison: Comparison }) {
  const [active, setActive] = useState(0);

  return (
    <section id="method" aria-label="How it works">
      <div className="dm-inner">
        <div>
          <h2>
            {steps.map(([clause], i) => (
              <span key={clause}>
                <button type="button" aria-current={active === i ? "step" : undefined} onClick={() => setActive(i)}>
                  <mark>{clause}</mark>
                </button>{" "}
              </span>
            ))}
          </h2>
          <p aria-live="polite">{steps[active][1]}</p>
        </div>
        <Drawing step={active} comparison={comparison} />
      </div>
    </section>
  );
}

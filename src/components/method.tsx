"use client";

import { useState } from "react";
import { CuttingMat } from "./cutting-mat";
import "./method.css";

/** One step is open at a time; the drawing shows the same step. */
const steps = [
  ["Write one brief", "We describe the page we want and who it’s for, but leave the design choices to the agent."],
  ["Build it twice", "The agent builds that page twice from scratch with the same model, but only uses the skill once."],
  ["Compare the results", "We show both pages next to each other, so you can open them and see what the skill changed."],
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
    <section id="method" aria-labelledby="method-title">
      <div className="dm-inner">
        <div>
          <h2 id="method-title">How we compare skills</h2>
          <ol>
            {steps.map(([title, detail], i) => (
              <li key={title} data-open={active === i || undefined}>
                <button type="button" aria-expanded={active === i} onClick={() => setActive(i)}>
                  <span aria-hidden="true">{i + 1}</span>
                  <mark>{title}</mark>
                </button>
                <div className="dm-detail"><p>{detail}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <Drawing step={active} comparison={comparison} />
      </div>
    </section>
  );
}

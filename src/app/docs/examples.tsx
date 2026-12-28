"use client";

import { useState } from "react";

export function Comparison({ plain, skill }: { plain: string; skill: string }) {
  const [blind, setBlind] = useState(false);
  return (
    <figure className="docs-pair">
      <figcaption>
        <span>Claude Opus 5.6 · Same prompt, separate sessions</span>
        <button onClick={() => setBlind(!blind)} aria-pressed={blind}>
          {blind ? "Show labels" : "Hide labels"}
        </button>
      </figcaption>
      <div>
        {[plain, skill].map((url, i) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            <span>{blind ? (i ? "Page B" : "Page A") : (i ? "With Huashu Design" : "Without a Skill")} <span aria-hidden="true">↗</span></span>
            {/* The original pilot posters live on the outputs origin. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} width={1600} height={1138} alt={i ? "Spindle with a stack of receipts" : "Matchbook with a row of matches"} />
          </a>
        ))}
      </div>
      <small>From our fintech pilot. Open either image to see it full size.</small>
    </figure>
  );
}

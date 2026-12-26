"use client";

import { useState } from "react";
import { modelLabel } from "@/lib/model";
import { input } from "./styles";

/** Which model made the design. Starts empty so nobody saves a default by accident. */
export function ModelField({ id, models }: { id: string; models: string[] }) {
  const [other, setOther] = useState(models.length === 0);
  return (
    <div className="grid gap-1 text-[12px] text-ink-2">
      <label htmlFor={id}>Model that made it</label>
      {models.length > 0 && (
        <select id={id} name={other ? undefined : "model"} required defaultValue="" onChange={(e) => setOther(e.target.value === "other")} className={`${input} py-1.5`}>
          <option value="" disabled>
            Choose a model
          </option>
          {models.map((m) => (
            <option key={m} value={m}>
              {modelLabel(m)}
            </option>
          ))}
          <option value="other">Another model…</option>
        </select>
      )}
      {other && (
        <input id={models.length > 0 ? `${id}-other` : id} name="model" required aria-label="Model ID" placeholder="Model ID, e.g. claude-opus-5-5" className={`${input} py-1.5`} />
      )}
    </div>
  );
}

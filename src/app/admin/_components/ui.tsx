"use client";

import { useFormStatus } from "react-dom";
import type { FormState } from "../actions";
import { buttonPrimary } from "./styles";

export function Submit({ children, className = buttonPrimary, pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="label text-ink-2">
        {label}
      </label>
      {children}
      {hint && <p className="text-[12px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function Message({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p role="alert" className="text-[13px] text-neg">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="text-[13px] text-accent">
        {state.ok}
      </p>
    );
  return null;
}

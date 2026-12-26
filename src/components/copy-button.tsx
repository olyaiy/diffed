"use client";

import { useEffect, useState } from "react";

/** Copies `text` and says so for a moment. */
export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed"); // the browser blocked it; the text can still be selected by hand
    }
  }

  return (
    <button type="button" onClick={copy} className={className}>
      <span aria-live="polite">{status === "copied" ? "Copied" : status === "failed" ? "Couldn’t copy" : "Copy"}</span>
    </button>
  );
}

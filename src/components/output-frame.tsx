"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  html: string;
  /** Viewport the document was written for. */
  width: number;
  height: number;
  /** Let the viewer scroll and hover inside the output. Off for thumbnails. */
  interactive?: boolean;
  className?: string;
  title: string;
}

/**
 * A sandboxed iframe scaled down to fit its container. The document runs
 * on an opaque origin (no allow-same-origin), so it cannot read cookies or
 * storage and cannot navigate the page.
 */
export function OutputFrame({ html, width, height, interactive = false, className = "", title }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setScale(entry.contentRect.width / width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div
      ref={box}
      className={`relative overflow-hidden ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {scale > 0 && (
        <iframe
          title={title}
          srcDoc={html}
          sandbox={interactive ? "allow-scripts" : ""}
          loading="lazy"
          tabIndex={-1}
          referrerPolicy="no-referrer"
          className="absolute top-0 left-0 border-0 bg-white"
          style={{
            width,
            height,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            pointerEvents: interactive ? "auto" : "none",
          }}
        />
      )}
    </div>
  );
}

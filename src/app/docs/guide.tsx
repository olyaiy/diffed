"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const pages = [
  { group: "Getting started", title: "How Diffed works", href: "/docs" },
  { group: "Getting started", title: "Try the prototype", href: "/docs/prototype" },
  { group: "Guides", title: "Use your own agent", href: "/docs/agents" },
  { group: "Guides", title: "Run a comparison", href: "/docs/run" },
  { group: "Guides", title: "Read the results", href: "/docs/results" },
  { group: "Reference", title: "CLI commands", href: "/docs/commands" },
];

export function Guide({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const current = pages.findIndex(page => page.href === path);
  const next = pages[current + 1];
  return (
    <main className="docs-guide">
      <div className="docs-shell">
        <nav aria-label="Documentation">
          <button aria-controls="docs-list" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Close menu −" : "☰  Documentation"}
          </button>
          <div id="docs-list" data-open={open}>
            {["Getting started", "Guides", "Reference"].map(group => (
              <div key={group}>
                <div className="label">{group}</div>
                {pages.filter(page => page.group === group).map(page => (
                  <Link key={page.href} href={page.href} aria-current={path === page.href ? "page" : undefined}
                    onClick={() => setOpen(false)}>{page.title}</Link>
                ))}
              </div>
            ))}
          </div>
        </nav>
        <article>
          <div className="label">{current > 1 ? "CLI preview · Proposed workflow" : "Diffed docs"}</div>
          <h1>{pages[current]?.title}</h1>
          {children}
          {next && <Link className="docs-next" href={next.href}>Next · {next.title} →</Link>}
        </article>
      </div>
    </main>
  );
}

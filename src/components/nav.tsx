"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  // On the home page the nav sits on the cutting mat, so it goes white-on-green.
  const path = usePathname();
  // The mat preview page shows the mat with nothing on it.
  if (path === "/mat") return null;
  const onMat = path === "/" || path.startsWith("/try/");
  const link = onMat ? "text-white/80 hover:text-white" : "text-ink-2 hover:text-accent";
  return (
    <nav className={onMat ? "absolute inset-x-0 top-0 z-20 text-white" : "border-b border-line"}>
      <div className="max-w-[1200px] mx-auto px-6 md:px-12 h-12 md:h-[50px] flex items-center justify-between gap-6">
        <Link href="/" className="font-display text-[20px] tracking-tight">
          Diffed
        </Link>
        <div className="flex gap-5 md:gap-6 items-center text-[13px]">
          <Link href="/#briefs" className={link}>
            Briefs
          </Link>
          <Link href="/skills" className={link}>
            Skills
          </Link>
          <Link href="/#method" className={`${link} hidden sm:inline`}>
            Method
          </Link>
          <a
            href="#"
            className={`inline-flex items-center h-8 px-3 rounded-[3px] font-semibold ${
              onMat ? "bg-white text-ink" : "bg-ink text-white"
            }`}
          >
            Submit a skill
          </a>
        </div>
      </div>
    </nav>
  );
}

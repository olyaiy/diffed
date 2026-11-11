"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  const path = usePathname();
  // The mat preview page shows the mat with nothing on it.
  if (path === "/mat") return null;
  // The home page and each skill page open on a cutting mat, so there the nav goes white-on-green.
  const onMat = path === "/" || path.startsWith("/s/");
  const link = onMat ? "text-white/80 hover:text-white" : "text-ink-2 hover:text-accent";
  return (
    // On the mat the nav is laid out against the mat itself: same outer inset, and its
    // ends line up with the ruled frame, in the strip above the top ruler.
    <nav className={onMat ? "absolute inset-x-2 md:inset-x-3 top-2 md:top-3 z-20 text-white" : "border-b border-line bg-ground"}>
      <div
        className={`flex items-center justify-between gap-6 ${
          onMat ? "h-[46px] px-3 md:px-7" : "max-w-[1200px] mx-auto px-6 md:px-12 h-14"
        }`}
      >
        <Link href="/" className="font-display text-[22px] leading-none tracking-tight">
          Diffed
        </Link>
        <div className="flex gap-5 md:gap-6 items-center text-[13px] leading-none">
          <Link href="/skills" className={link}>
            Skills
          </Link>
          <Link href="/#method" className={`${link} hidden sm:inline`}>
            Method
          </Link>
          <a
            href="#"
            className={`inline-flex items-center h-[30px] px-3 rounded-[3px] font-semibold ${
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

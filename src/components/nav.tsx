import Link from "next/link";

export function Nav() {
  return (
    <nav>
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-6 flex-wrap">
        <Link href="/" className="font-bold text-[16px] tracking-tight">
          Diffed
        </Link>
        <div className="flex gap-6 items-center">
          <Link href="/#briefs" className="text-ink-2 hover:text-accent">
            Briefs
          </Link>
          <Link href="/skills" className="text-ink-2 hover:text-accent">
            Skills
          </Link>
          <Link href="/#method" className="text-ink-2 hover:text-accent">
            Method
          </Link>
          <a
            href="#"
            className="inline-flex items-center h-[38px] px-4 rounded-full bg-ink text-white font-semibold"
          >
            Submit a skill
          </a>
        </div>
      </div>
    </nav>
  );
}

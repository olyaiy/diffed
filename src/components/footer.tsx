import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-line mt-auto">
      <div className="max-w-[1200px] mx-auto p-6 flex justify-between gap-4 flex-wrap text-[13px] text-ink-3">
        <span>Diffed · design skills, side by side</span>
        <div className="flex gap-5">
          <Link href="/skills" className="text-ink-3 hover:text-ink">
            Skills
          </Link>
          <Link href="/#method" className="text-ink-3 hover:text-ink">
            Method
          </Link>
        </div>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { TRIES } from "./tries";

export const metadata = { title: "Mat edge trials — Diffed", robots: { index: false } };

export default function TryIndex() {
  return (
    <main className="max-w-[720px] mx-auto px-6 pt-10 pb-20 flex flex-col gap-6">
      <h1 className="font-display text-[40px] tracking-tight">Mat edge trials</h1>
      <p className="text-ink-2">Each link is the full home page with a different bottom edge on the mat. The real home page is unchanged.</p>
      <div className="border-t border-line">
        {TRIES.map((t) => (
          <Link key={t.slug} href={`/try/${t.slug}`} className="flex flex-col gap-1 py-4 border-b border-line hover:bg-ground-2 px-2">
            <span className="font-display text-[22px]">{t.name}</span>
            <span className="text-ink-2">{t.note}</span>
          </Link>
        ))}
        <Link href="/" className="flex flex-col gap-1 py-4 border-b border-line hover:bg-ground-2 px-2">
          <span className="font-display text-[22px]">Current home page</span>
          <span className="text-ink-2">Edge to edge with a hard bottom edge.</span>
        </Link>
      </div>
    </main>
  );
}

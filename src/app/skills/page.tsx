import Link from "next/link";
import { getCatalog } from "@/db/catalog";
import { Publisher } from "@/components/publisher";
import { OutputFrame } from "@/components/output-frame";

export default async function SkillsIndex() {
  const catalog = await getCatalog();
  const ranked = catalog.skills;
  const first = catalog.examples[0]?.id ?? "";
  return (
    <main className="max-w-[1200px] mx-auto px-6 md:px-12 pt-10 pb-20 flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] leading-[1.05] tracking-tight">All skills</h1>
        <p className="text-ink-2 text-[15px] max-w-[560px]">
          Each skill is shown on the same pages as the run with no skill, so you can see what it changes.
        </p>
      </header>
      <div className="border-t border-line">
        <div className="grid grid-cols-[1fr_140px_180px] gap-4 items-center py-2.5 px-2 label text-ink-3 border-b border-line">
          <div>Skill</div>
          <div>Category</div>
          <div>Example</div>
        </div>
        {ranked.map((s) => (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            className="grid grid-cols-[1fr_140px_180px] gap-4 items-center py-3 px-2 border-b border-line hover:bg-ground-2"
          >
            <div>
              <div className="font-display text-[20px]">{s.name}</div>
              <Publisher name={s.author} logo={s.authorLogo} verified={s.verified} className="mt-1 text-[13px] text-ink-2" />
            </div>
            <div className="text-ink-2">{s.category}</div>
            <div className="print print-flat w-[180px] !p-1">
              <OutputFrame src={catalog.output(first, s.id)?.poster ?? null} title={s.name} />
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}

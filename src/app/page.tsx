import Link from "next/link";
import { getCatalog } from "@/db/catalog";
import { CuttingMat } from "@/components/cutting-mat";
import { HeroDeck } from "@/components/hero-deck";
import { SkillCard } from "@/components/skill-card";

export default async function Home() {
  const catalog = await getCatalog();
  const ranked = catalog.skills;
  const items = ranked.map((skill) => ({
    skill: { id: skill.id, name: skill.name, author: skill.author, authorLogo: skill.authorLogo, authorUrl: skill.authorUrl, verified: skill.verified },
    src: catalog.cover(skill.id)?.poster ?? null,
  }));

  return (
    <main className="overflow-x-clip">
      {/* The mat is an object lying on the page. It fills nearly the whole first screen, and the prints sit on it. */}
      <header className="relative text-white min-h-svh flex flex-col">
        <div className="mat absolute inset-2 md:inset-3 rounded-[10px] overflow-hidden shadow-[0_24px_50px_-28px_rgba(20,40,30,0.6),0_2px_6px_rgba(20,40,30,0.2)]">
          <CuttingMat />
        </div>
        <div className="relative w-full max-w-[1200px] mx-auto my-auto px-6 md:px-12 pt-[96px] pb-14 md:pb-16 flex flex-col items-center text-center">
          <h1 className="font-display text-[42px] md:text-[68px] leading-[1.02] tracking-[-0.02em]">
            Stop shipping the default.
          </h1>
          <p className="text-[15px] md:text-[16px] leading-relaxed text-white/80 max-w-[480px] mt-4">
            Design skills for AI, curated by people with taste.
          </p>
          <div className="flex gap-2.5 items-center flex-wrap justify-center mt-6">
            <Link href="#skills" className="inline-flex items-center h-10 px-4 rounded-[3px] bg-white text-ink font-semibold">
              Browse skills
            </Link>
            <Link href="#method" className="inline-flex items-center h-10 px-4 rounded-[3px] border border-white/60 font-semibold hover:bg-white/10">
              How it works
            </Link>
          </div>

          <div className="w-full mt-10 md:mt-12 text-left">
            <HeroDeck items={items} />
          </div>
        </div>
      </header>

      <section id="skills" className="max-w-[1200px] mx-auto px-6 md:px-12 pt-16 pb-20 flex flex-col gap-10">
        <h2 className="font-display text-[34px] tracking-tight">All {ranked.length} skills</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {ranked.map((s) => (
            <SkillCard key={s.id} skill={s} src={catalog.cover(s.id)?.poster ?? null} />
          ))}
        </div>
      </section>

      <section id="method" className="border-t border-line">
        <div className="max-w-[1200px] mx-auto px-6 md:px-12 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Only the skill changes</div>
            <div className="text-ink-2 leading-relaxed">
              Both pages come from the same prompt and the same model, in a clean Claude Code with nothing else installed.
              Each page is labeled with the model that made it, or says when we don&rsquo;t know.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Real pages, not mockups</div>
            <div className="text-ink-2 leading-relaxed">
              The pictures are screenshots of working HTML pages. Open the live design from any skill&rsquo;s page to scroll it,
              hover it and resize it.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Exact versions</div>
            <div className="text-ink-2 leading-relaxed">
              Skills are copied from their GitHub repository at one commit. If a skill has been updated since a page was made,
              the page says which version made it.
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

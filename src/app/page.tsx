import Link from "next/link";
import { briefs } from "@/data/briefs";
import { baselineStyle, formatNumber, ratingFor, skills, skillsForBrief } from "@/data/skills";
import { renderOutput } from "@/lib/render-output";
import { HeroDeck } from "@/components/hero-deck";
import { BriefRow } from "@/components/brief-row";

export default function Home() {
  const hero = briefs[0];
  const ranked = skillsForBrief(hero.id);
  const items = ranked.map((skill, i) => ({
    skill,
    html: renderOutput(hero, skill.style),
    rating: ratingFor(skill, hero.id),
    rank: i + 1,
  }));
  const totalOutputs = skills.length * briefs.length + briefs.length;

  return (
    <main>
      <header className="max-w-[1200px] mx-auto px-6 pt-10 pb-16 grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-14 items-center">
        <div className="flex flex-col gap-5">
          <h1 className="text-[44px] lg:text-[52px] leading-[1.02] tracking-[-0.035em] font-bold">
            One prompt.
            <br />
            {skills.length} design skills.
            <br />
            Flick through them.
          </h1>
          <p className="text-[17px] leading-relaxed text-ink-2 max-w-[440px]">
            Every skill in the directory is run on the same brief, with the same model and seed. The plain run sits
            at the bottom of the stack so you always know what the skill added.
          </p>
          <div className="flex gap-2.5 items-center flex-wrap">
            <Link href="#briefs" className="inline-flex items-center h-11 px-[18px] rounded-full bg-accent text-white font-semibold">
              Browse by brief
            </Link>
            <Link href="#method" className="inline-flex items-center h-11 px-[18px] rounded-full border border-line font-semibold">
              How it&rsquo;s measured
            </Link>
          </div>
          <div className="flex gap-[18px] text-[13px] text-ink-3 pt-1">
            <span>
              <b className="text-ink font-semibold">{formatNumber(totalOutputs)}</b> live outputs
            </span>
            <span>
              <b className="text-ink font-semibold">{briefs.length}</b> briefs
            </span>
            <span>
              <b className="text-ink font-semibold">1</b> model
            </span>
          </div>
        </div>
        <HeroDeck brief={hero} items={items} baselineHtml={renderOutput(hero, baselineStyle)} />
      </header>

      <div className="border-t border-line" />

      <section id="briefs" className="max-w-[1200px] mx-auto px-6 pt-12 pb-16 flex flex-col gap-11">
        <div className="flex justify-between items-baseline flex-wrap gap-3">
          <h2 className="text-[24px] font-bold tracking-tight">Five briefs, every skill on each</h2>
          <div className="text-[13px] text-ink-3">Claude Sonnet 5.5 · seed 41 · mock outputs for now</div>
        </div>
        {briefs.map((b) => (
          <BriefRow key={b.id} brief={b} />
        ))}
      </section>

      <section id="method" className="border-t border-line">
        <div className="max-w-[1200px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="flex flex-col gap-2">
            <div className="font-semibold">Fixed conditions</div>
            <div className="text-ink-2 leading-relaxed">
              One model, one temperature, one seed per run. The only variable is the skill file.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-semibold">Live output, not screenshots</div>
            <div className="text-ink-2 leading-relaxed">
              Every result is the real HTML in a sandboxed frame. Open one full size to resize it and hover it.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-semibold">Rated blind</div>
            <div className="text-ink-2 leading-relaxed">
              Pairs are shown unlabeled and voted on. The plain run is pinned at 1,500; a skill&rsquo;s rating is its lift
              over that, per brief.
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

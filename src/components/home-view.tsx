import Link from "next/link";
import { briefs } from "@/data/briefs";
import { ratingFor, skills, skillsForBrief } from "@/data/skills";
import { outputSrc } from "@/data/outputs";
import { HeroDeck } from "@/components/hero-deck";
import { CuttingMat } from "@/components/cutting-mat";
import { MatDissolve } from "@/components/mat-dissolve";
import { BriefRow } from "@/components/brief-row";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

function numberWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/**
 * How the mat meets the page below it.
 * - full:     edge to edge, hard bottom edge
 * - desk:     the mat is an object lying on the paper; the print hangs off its bottom edge
 * - ruled:    the green fades out and the grid carries on down the page in ink
 * - dissolve: the mat breaks up into grid squares along its bottom edge
 * - tail:     the green fades out first; the grid lines outlast it, then fade too
 */
export type HeroVariant = "full" | "desk" | "ruled" | "dissolve" | "tail";

export function HomeView({ variant = "full" }: { variant?: HeroVariant }) {
  const hero = briefs[0];
  const ranked = skillsForBrief(hero.id);
  const items = ranked.map((skill, i) => ({
    skill,
    src: outputSrc(hero.id, skill.id),
    rating: ratingFor(skill, hero.id),
    rank: i + 1,
  }));

  const bleeds = variant === "ruled" || variant === "dissolve" || variant === "tail";
  const fades = variant === "ruled" || variant === "tail";
  // Where the caption under the print ends up on paper, it is set in ink.
  const captionTone = variant === "full" ? "white" : "ink";

  const matLayer =
    variant === "desk"
      ? "mat absolute inset-x-2 md:inset-x-4 top-2 bottom-[150px] rounded-[10px] overflow-hidden shadow-[0_30px_60px_-30px_rgba(20,40,30,0.55),0_2px_6px_rgba(20,40,30,0.25)]"
      : `mat absolute inset-0 overflow-hidden ${bleeds ? "mat-bleed" : ""} ${fades ? "mat-fade" : ""}`;

  return (
    <main className="relative isolate overflow-x-clip">
      {/* One ruled surface: the ink grid runs behind the hero and the briefs. */}
      <div className="relative">
        {variant === "ruled" && <div aria-hidden="true" className="paper-grid" />}

        <header className="relative text-white">
          {variant === "tail" && <div aria-hidden="true" className="paper-grid paper-grid-tail" />}
          <div className={matLayer}>
            <CuttingMat />
            {variant === "dissolve" && <MatDissolve />}
          </div>
          <div
            className={`relative max-w-[1200px] mx-auto px-6 md:px-12 pt-[104px] flex flex-col items-center text-center ${
              variant === "full" ? "pb-16 md:pb-20" : variant === "desk" ? "pb-12" : "pb-6"
            }`}
          >
            <h1 className="font-display text-[42px] md:text-[68px] leading-[1.02] tracking-[-0.02em]">
              One brief, cut <em>{numberWord(skills.length)}</em> ways.
            </h1>
            <p className="text-[15px] md:text-[16px] leading-relaxed text-white/80 max-w-[520px] mt-4">
              Every design skill is run on the same prompt, with the same model and seed. The plain run stays on the
              table, so you can see exactly what each one added.
            </p>
            <div className="flex gap-2.5 items-center flex-wrap justify-center mt-6">
              <Link href="#briefs" className="inline-flex items-center h-10 px-4 rounded-[3px] bg-white text-ink font-semibold">
                Browse by brief
              </Link>
              <Link href="#method" className="inline-flex items-center h-10 px-4 rounded-[3px] border border-white/60 font-semibold hover:bg-white/10">
                How it&rsquo;s measured
              </Link>
            </div>

            <div className="w-full mt-12 md:mt-14 text-left">
              <HeroDeck brief={hero} items={items} captionTone={captionTone} />
            </div>
          </div>
        </header>

        <section id="briefs" className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 flex flex-col gap-11">
        <div className="flex justify-between items-baseline flex-wrap gap-3">
          <h2 className="font-display text-[30px] tracking-tight">{briefs.length} briefs, every skill on each</h2>
          <div className="label text-ink-3">Claude Sonnet 5.5 · seed 41 · mock outputs for now</div>
        </div>
        {briefs.map((b) => (
          <BriefRow key={b.id} brief={b} />
        ))}
        </section>
      </div>

      <section id="method" className="border-t border-line">
        <div className="max-w-[1200px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Fixed conditions</div>
            <div className="text-ink-2 leading-relaxed">
              One model, one temperature, one seed per run. The only variable is the skill file.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Live output, not screenshots</div>
            <div className="text-ink-2 leading-relaxed">
              Every result will be the real HTML in a sandboxed frame. For now these are placeholder screenshots.
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-display text-[20px]">Rated blind</div>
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

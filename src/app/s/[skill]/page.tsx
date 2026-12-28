import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog } from "@/db/catalog";
import { CuttingMat } from "@/components/cutting-mat";
import { FolderTab } from "@/components/folder-tab";
import { OutputFrame } from "@/components/output-frame";
import { ScrollCompare } from "@/components/scroll-compare";
import { SkillHeading } from "@/components/skill-heading";
import { SwingTag } from "@/components/swing-tag";
import { stickersFor } from "@/lib/skills/stickers";

export default async function SkillPage({
  params,
  searchParams,
}: {
  params: Promise<{ skill: string }>;
  searchParams: Promise<{ example?: string; command?: string }>;
}) {
  const { skill: id } = await params;
  const { example: exampleParam, command: commandParam } = await searchParams;
  const catalog = await getCatalog();
  const skill = catalog.skill(id);
  if (!skill || catalog.examples.length === 0) notFound();
  // Only the examples this skill has a design for, counting command results,
  // since some skills (like unslop) only change existing designs. With none
  // yet, show the first example with an empty frame rather than hiding the page.
  const commands = catalog.commands(skill.id);
  const withDesigns = catalog.examples.filter(
    (e) => catalog.output(e.id, skill.id) || commands.some((c) => catalog.commandPair(e.id, skill.id, c.command).result),
  );
  const examples = withDesigns.length > 0 ? withDesigns : catalog.examples.slice(0, 1);
  const focus = examples.find((e) => e.id === exampleParam) ?? examples[0];
  const activeCommand = commands.find((c) => c.command === commandParam) ?? commands[0];
  const commandPair = activeCommand ? catalog.commandPair(focus.id, skill.id, activeCommand.command) : null;
  const before = catalog.before(focus.id, skill.id);
  const after = catalog.output(focus.id, skill.id);
  const command = `npx skills add https://github.com/${skill.sourceRepo} --skill ${skill.id}`;
  const prompt = `Install the ${skill.name} skill by running this command:\n\n${command}\n\nThen read its SKILL.md and follow it for the design work I ask you to do.`;

  return (
    <main className="overflow-x-clip">
      {/* The same mat as the home page, holding the skill's name and its with/without pair. */}
      <div className="mat-page relative text-white">
        <div className="mat absolute inset-2 md:inset-3 rounded-[10px] overflow-hidden shadow-[0_24px_50px_-28px_rgba(20,40,30,0.6),0_2px_6px_rgba(20,40,30,0.2)]">
          <CuttingMat clearCorner />
        </div>

        <div className="mat-column relative pt-[92px] md:pt-[104px] pb-14 md:pb-16 flex flex-col gap-12">
          <header className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10 lg:gap-6 items-start">
            <SkillHeading key={skill.id} name={skill.name} category={skill.category} description={skill.description} stickers={stickersFor(skill.id)} />
            <SwingTag
              author={skill.author}
              logo={skill.authorLogo}
              verified={skill.verified}
              href={skill.authorUrl}
              installs={skill.installs}
              stars={skill.stars}
              updated={skill.updated}
              sourceUrl={skill.sourceUrl}
              install={skill.sourceRepo ? { prompt, command } : null}
            />
          </header>

          <section className="flex flex-col gap-5">
            <div className="grid gap-6 md:gap-8 grid-cols-1 md:grid-cols-2">
              <figure className="folder md:rotate-[-0.6deg]">
                <div className="print">
                  <OutputFrame src={before?.poster ?? null} eager title="No skill" />
                </div>
                <FolderTab title="No skill" output={before} plain />
              </figure>
              <figure className="folder md:rotate-[0.5deg]">
                <div className="print">
                  <OutputFrame src={after?.poster ?? null} eager title={skill.name} />
                </div>
                <FolderTab title={`With ${skill.name}`} output={after} />
              </figure>
            </div>
            {examples.length > 1 && (
            <div className="flex gap-4 flex-wrap pt-3">
              {examples.map((e) => (
                <Link
                  key={e.id}
                  href={`/s/${skill.id}?example=${e.id}`}
                  scroll={false}
                  aria-current={e.id === focus.id ? "true" : undefined}
                  className="flex flex-col gap-2 w-[132px] md:w-[150px]"
                >
                  <div className={`print !p-1 ${e.id === focus.id ? "outline outline-2 outline-offset-2 outline-white" : "brightness-[0.8] hover:brightness-100"}`}>
                    <OutputFrame src={catalog.output(e.id, skill.id)?.poster ?? null} title={`${skill.name}, ${e.label}`} />
                  </div>
                  <span className={`label ${e.id === focus.id ? "text-white" : "text-white/70"}`}>{e.label}</span>
                </Link>
              ))}
            </div>
            )}
          </section>

          {activeCommand && commandPair && (
            <section className="flex flex-col gap-5 border-t border-white/25 pt-10" aria-labelledby="commands">
              <div className="flex flex-col gap-2">
                <h2 id="commands" className="font-display text-[30px] md:text-[36px] leading-tight tracking-[-0.01em]">
                  Commands
                </h2>
                <p className="text-white/80 text-[15px] max-w-[560px]">
                  {skill.name} also changes designs that already exist. Each command starts from the plain design on the left.
                </p>
              </div>
              <nav className="flex flex-wrap gap-2" aria-label="Commands">
                {commands.map((c) => (
                  <Link
                    key={c.command}
                    href={`/s/${skill.id}?example=${focus.id}&command=${c.command}#commands`}
                    scroll={false}
                    aria-current={c.command === activeCommand.command ? "true" : undefined}
                    className={`h-9 px-3 inline-flex items-center rounded-[3px] font-mono text-[13px] border ${
                      c.command === activeCommand.command ? "bg-white text-ink border-white" : "border-white/45 text-white hover:bg-white/10"
                    }`}
                  >
                    /{c.command}
                  </Link>
                ))}
              </nav>
              <p className="text-white/85 text-[15px]">
                {activeCommand.description}. <span className="text-white/60">Scroll either page; both move together.</span>
              </p>
              <ScrollCompare
                key={activeCommand.command}
                left={{
                  full: commandPair.base?.full ?? null,
                  poster: commandPair.base?.poster ?? null,
                  title: "Plain design",
                  caption: <FolderTab title="Starting design" output={commandPair.base} plain />,
                }}
                right={{
                  full: commandPair.result?.full ?? null,
                  poster: commandPair.result?.poster ?? null,
                  title: `After /${activeCommand.command}`,
                  caption: <FolderTab title={`After /${activeCommand.command}`} output={commandPair.result} />,
                }}
              />
            </section>
          )}
        </div>
      </div>

    </main>
  );
}

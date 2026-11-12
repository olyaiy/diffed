import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, isNull, or } from "drizzle-orm";
import { writerDb } from "@/db/admin";
import { mockPoster } from "@/db/catalog";
import { runFileUrl } from "@/db/queries";
import { examples, isVerified, publishers, runs, skills, type PublisherRow, type RunRow, type SkillRow } from "@/db/schema";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteRun, setCurrentRun } from "../../../actions";
import { DeleteSkillForm } from "../../../_components/delete-skill-form";
import { SkillForm } from "../../../_components/skill-form";
import { StatsForm } from "../../../_components/stats-form";
import { buttonDanger, buttonQuiet } from "../../../_components/styles";
import { UploadRunForm } from "../../../_components/upload-run-form";

export default async function AdminSkillPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = writerDb();

  const [[skill], exampleRows, runRows] = await Promise.all([
    db.select().from(skills).where(eq(skills.id, id)),
    db.select().from(examples).orderBy(asc(examples.position)),
    db
      .select()
      .from(runs)
      .where(or(eq(runs.skillId, id), isNull(runs.skillId)))
      .orderBy(desc(runs.createdAt)),
  ]);
  if (!skill) notFound();
  const [publisher] = skill.publisherId ? await db.select().from(publishers).where(eq(publishers.id, skill.publisherId)) : [];

  return (
    <div className="grid gap-12">
      <div>
        <Link href="/admin" className="text-[13px] text-ink-3 hover:text-ink">
          ← Skills
        </Link>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-display text-[32px] leading-none tracking-tight">{skill.name}</h1>
          <Link href={`/s/${skill.id}`} className="text-[13px] text-accent hover:underline">
            View public page →
          </Link>
        </div>
      </div>

      <Source skill={skill} publisher={publisher} />

      <section className="grid gap-3" aria-labelledby="numbers">
        <div>
          <h2 id="numbers" className="text-[18px] font-semibold">
            Installs and stars
          </h2>
          <p className="mt-1 text-ink-2">
            Shown on the public skill page.
            {skill.statsUpdatedAt ? ` Last updated ${skill.statsUpdatedAt.toISOString().slice(0, 10)}.` : " Not set yet."}
          </p>
        </div>
        <StatsForm key={`${skill.installs}-${skill.stars}`} id={skill.id} installs={skill.installs} stars={skill.stars} canFetch={Boolean(skill.sourceRepo)} />
      </section>

      <section className="grid gap-5" aria-labelledby="designs">
        <div>
          <h2 id="designs" className="text-[18px] font-semibold">
            Before and after
          </h2>
          <p className="mt-1 text-ink-2 max-w-[70ch]">
            Each example has one before design, made with no skill and shared by every skill, and one after design made with this
            skill. Uploading a new design keeps the old one in its history.
          </p>
        </div>
        {exampleRows.map((example) => {
          const forExample = runRows.filter((r) => r.exampleId === example.id);
          return (
            <div key={example.id} className="border border-line bg-white">
              <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
                <h3 className="font-semibold">{example.label}</h3>
                <span className="label text-ink-3">
                  {example.id} · {example.viewportWidth}×{example.viewportHeight}
                </span>
              </div>
              <div className="grid md:grid-cols-2">
                <Slot
                  title="Before"
                  note="No skill. Shared by all skills."
                  runs={forExample.filter((r) => r.skillId === null)}
                  exampleId={example.id}
                  skillId="plain"
                  placeholder={mockPoster(example.id)}
                  aspect={`${example.viewportWidth} / ${example.viewportHeight}`}
                />
                <Slot
                  title="After"
                  note={`With ${skill.name}.`}
                  runs={forExample.filter((r) => r.skillId === skill.id)}
                  exampleId={example.id}
                  skillId={skill.id}
                  placeholder={mockPoster(example.id, skill.id)}
                  aspect={`${example.viewportWidth} / ${example.viewportHeight}`}
                  divider
                />
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid gap-5 max-w-[860px]" aria-labelledby="details">
        <h2 id="details" className="text-[18px] font-semibold">
          Details
        </h2>
        <SkillForm skill={skill} />
      </section>

      <section className="grid gap-4 border-t border-line pt-8" aria-labelledby="danger">
        <h2 id="danger" className="text-[18px] font-semibold text-neg">
          Delete skill
        </h2>
        <DeleteSkillForm id={skill.id} />
      </section>
    </div>
  );
}

function Source({ skill, publisher }: { skill: SkillRow; publisher?: PublisherRow }) {
  const verified = isVerified(skill, publisher);
  const rows: [string, React.ReactNode][] = [
    [
      "Publisher",
      publisher ? (
        <>
          {publisher.name}
          {verified ? (
            <span className="ml-2 text-accent">✓ Verified</span>
          ) : (
            <span className="ml-2 text-ink-3">Not verified</span>
          )}
        </>
      ) : (
        <span className="text-ink-3">None. Added by hand.</span>
      ),
    ],
  ];
  if (skill.sourceRepo) {
    rows.push(
      [
        "Source",
        <a key="src" href={skill.sourceUrl ?? undefined} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          {skill.sourceRepo}/{skill.sourcePath}
        </a>,
      ],
      [
        "Commit",
        <span key="c" className="font-mono">
          {skill.sourceCommit?.slice(0, 7)}
          {skill.sourceCommitAt ? <span className="font-sans text-ink-3"> on {skill.sourceCommitAt.toISOString().slice(0, 10)}</span> : null}
        </span>,
      ],
      ["Files", skill.sourceFiles?.join(", ") ?? ""],
      ["License", skill.license ?? <span className="text-ink-3">Not stated</span>],
    );
  } else if (skill.sourceUrl) {
    rows.push([
      "Source",
      <a key="src" href={skill.sourceUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
        {skill.sourceUrl}
      </a>,
    ]);
  }

  return (
    <section className="grid gap-3 max-w-[860px]" aria-labelledby="source">
      <h2 id="source" className="text-[18px] font-semibold">
        Where it comes from
      </h2>
      <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="text-ink break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Slot({
  title,
  note,
  runs: slotRuns,
  exampleId,
  skillId,
  aspect,
  placeholder,
  divider = false,
}: {
  title: string;
  note: string;
  runs: RunRow[];
  exampleId: string;
  skillId: string;
  aspect: string;
  /** Mock screenshot shown for reference until a real design is uploaded. */
  placeholder: string | null;
  divider?: boolean;
}) {
  const current = slotRuns.find((r) => r.isCurrent);
  const history = slotRuns.filter((r) => r !== current);
  const idPrefix = `${exampleId}-${skillId}`;

  return (
    <div className={`grid content-start gap-3 p-4 ${divider ? "border-t md:border-t-0 md:border-l border-line" : ""}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="label text-ink">{title}</span>
        <span className="text-[12px] text-ink-3">{note}</span>
      </div>

      {current ? (
        <>
          <a href={runFileUrl(current.hash, "index.html")} target="_blank" rel="noreferrer" className="block border border-line overflow-hidden" style={{ aspectRatio: aspect }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- poster lives on the R2 origin */}
            <img src={runFileUrl(current.hash, "poster.jpg")} alt={`${title} design`} className="w-full h-full object-cover object-top" loading="lazy" />
          </a>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-3">
            <span>
              {current.model}
              {current.skillVersion ? ` · v${current.skillVersion}` : ""} · {current.createdAt.toISOString().slice(0, 10)}
            </span>
            <a href={runFileUrl(current.hash, "index.html")} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Open live design ↗
            </a>
          </div>
        </>
      ) : placeholder ? (
        <>
          <div className="relative border border-dashed border-line overflow-hidden" style={{ aspectRatio: aspect }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local mock screenshot */}
            <img src={placeholder} alt={`${title} placeholder`} className="w-full h-full object-cover object-top opacity-70" loading="lazy" />
          </div>
          <p className="text-[12px] text-ink-3">Placeholder, shown on the site until you upload a real design.</p>
        </>
      ) : (
        <div className="grid place-items-center border border-dashed border-line bg-ground text-[13px] text-ink-3" style={{ aspectRatio: aspect }}>
          No design yet
        </div>
      )}

      <details className="group">
        <summary className="cursor-pointer text-[13px] text-ink-2 hover:text-ink">{current ? "Replace design" : "Upload design"}</summary>
        <UploadRunForm exampleId={exampleId} skillId={skillId} idPrefix={idPrefix} />
      </details>

      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer text-[13px] text-ink-2 hover:text-ink">History ({history.length})</summary>
          <ul className="mt-2 grid gap-2">
            {history.map((run) => (
              <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <a href={runFileUrl(run.hash, "index.html")} target="_blank" rel="noreferrer" className="text-ink-2 hover:text-accent">
                  {run.model} · {run.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  {run.isCurrent ? " · current (other model)" : ""}
                </a>
                <span className="flex gap-2">
                  {!run.isCurrent && (
                    <form action={setCurrentRun}>
                      <input type="hidden" name="runId" value={run.id} />
                      <button type="submit" className={buttonQuiet}>
                        Make current
                      </button>
                    </form>
                  )}
                  <details>
                    <summary className={`${buttonQuiet} cursor-pointer list-none`}>Delete</summary>
                    <form action={deleteRun} className="mt-1 flex items-center gap-2">
                      <input type="hidden" name="runId" value={run.id} />
                      <span className="text-ink-3">Deletes its files too.</span>
                      <button type="submit" className={buttonDanger}>
                        Confirm delete
                      </button>
                    </form>
                  </details>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

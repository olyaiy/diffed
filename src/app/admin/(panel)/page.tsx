import Link from "next/link";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { writerDb } from "@/db/admin";
import { examples, isVerified, publishers, runs, skills } from "@/db/schema";
import { requireAdmin } from "@/lib/admin/auth";
import { buttonPrimary } from "../_components/styles";

const SORTS = {
  name: skills.name,
  updated: skills.updatedAt,
} as const;
type SortKey = keyof typeof SORTS;
type Dir = "asc" | "desc";

export default async function AdminSkillsPage({ searchParams }: { searchParams: Promise<{ sort?: string; dir?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const sort: SortKey = params.sort === "updated" ? "updated" : "name";
  const dir: Dir = params.dir === "desc" ? "desc" : params.dir === "asc" ? "asc" : sort === "updated" ? "desc" : "asc";

  const db = writerDb();
  const order = dir === "asc" ? asc(SORTS[sort]) : desc(SORTS[sort]);
  const [skillRows, exampleRows, plainRuns] = await Promise.all([
    db.select({ skill: skills, publisher: publishers }).from(skills).leftJoin(publishers, eq(skills.publisherId, publishers.id)).orderBy(order, asc(skills.id)),
    db.select({ id: examples.id }).from(examples),
    db
      .select({ exampleId: runs.exampleId })
      .from(runs)
      .where(and(eq(runs.isCurrent, true), isNull(runs.skillId))),
  ]);

  const total = exampleRows.length;
  const plain = new Set(plainRuns.map((r) => r.exampleId)).size;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] leading-none tracking-tight">Skills</h1>
          <p className="mt-2 text-ink-2">
            {skillRows.length} skills · {total} examples · before designs for {plain} of {total} examples
          </p>
        </div>
        <Link href="/admin/skills/new" className={buttonPrimary}>
          Add skill
        </Link>
      </div>

      <div className="overflow-x-auto border border-line bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-line bg-ground-2">
            <tr>
              <SortHeader label="Skill" column="name" sort={sort} dir={dir} />
              <SortHeader label="Updated" column="updated" sort={sort} dir={dir} />
            </tr>
          </thead>
          <tbody>
            {skillRows.map(({ skill: s, publisher }) => (
              <tr key={s.id} className="border-b border-line last:border-0 hover:bg-ground">
                <td className="px-4 py-3">
                  <Link href={`/admin/skills/${s.id}`} className="font-semibold text-ink hover:text-accent">
                    {s.name}
                  </Link>
                  <div className="text-[12px] text-ink-3">
                    {publisher?.name ?? s.author}
                    {isVerified(s, publisher) && <span className="ml-1.5 text-accent">✓ Verified</span>}
                  </div>
                </td>
                <td className="px-4 py-3 text-ink-3 tabular-nums">{s.updatedAt.toISOString().slice(0, 10)}</td>
              </tr>
            ))}
            {skillRows.length === 0 && (
              <tr>
                <td colSpan={2} className="px-4 py-10 text-center text-ink-3">
                  No skills yet. Add the first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SortHeader({ label, column, sort, dir }: { label: string; column: SortKey; sort: SortKey; dir: Dir }) {
  const active = sort === column;
  // Clicking the active column flips it; clicking another starts at its natural order.
  const nextDir: Dir = active ? (dir === "asc" ? "desc" : "asc") : column === "updated" ? "desc" : "asc";
  return (
    <th className="label px-4 py-2.5 font-normal" aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <Link href={`/admin?sort=${column}&dir=${nextDir}`} scroll={false} className={`inline-flex items-center gap-1 hover:text-ink ${active ? "text-ink" : "text-ink-2"}`}>
        {label}
        <span aria-hidden className={active ? "" : "opacity-0"}>
          {dir === "asc" || !active ? "↑" : "↓"}
        </span>
      </Link>
    </th>
  );
}

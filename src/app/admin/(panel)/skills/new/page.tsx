import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { ImportSkillForm } from "../../../_components/import-skill-form";
import { SkillForm } from "../../../_components/skill-form";

export default async function NewSkillPage() {
  await requireAdmin();
  return (
    <div className="grid gap-10 max-w-[860px]">
      <div>
        <Link href="/admin" className="text-[13px] text-ink-3 hover:text-ink">
          ← Skills
        </Link>
        <h1 className="mt-2 font-display text-[32px] leading-none tracking-tight">Add a skill</h1>
        <p className="mt-2 text-ink-2">After saving, you can upload its after designs.</p>
      </div>

      <section className="grid gap-4" aria-labelledby="import">
        <div>
          <h2 id="import" className="text-[18px] font-semibold">
            Import from GitHub
          </h2>
          <p className="mt-1 text-ink-2">
            Saves the skill exactly as published, pinned to the commit it was read at, and records who publishes it.
          </p>
        </div>
        <ImportSkillForm />
      </section>

      <details className="border-t border-line pt-6">
        <summary className="cursor-pointer text-[18px] font-semibold">Or enter one by hand</summary>
        <div className="mt-5">
          <SkillForm />
        </div>
      </details>
    </div>
  );
}

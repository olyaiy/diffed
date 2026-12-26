"use client";

import { useActionState } from "react";
import type { SkillRow } from "@/db/schema";
import { saveSkill, type FormState } from "../actions";
import { input } from "./styles";
import { Field, Message, Submit } from "./ui";

const CATEGORIES = ["Layout", "Typography", "Theme", "Style"];

/** Create a skill (no `skill`) or edit one. */
export function SkillForm({ skill }: { skill?: SkillRow }) {
  const [state, action] = useActionState<FormState, FormData>(saveSkill, {});
  const editing = Boolean(skill);

  return (
    <form action={action} className="grid gap-5">
      {skill && <input type="hidden" name="originalId" value={skill.id} />}

      <div className="grid gap-5 md:grid-cols-2">
        <Field label="ID" htmlFor="id" hint={editing ? "Used in URLs. Can't change." : "Used in URLs, e.g. frontend-design."}>
          <input id="id" name="id" required defaultValue={skill?.id} readOnly={editing} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={`${input} ${editing ? "bg-ground-2 text-ink-3" : ""}`} />
        </Field>
        <Field label="Name" htmlFor="name">
          <input id="name" name="name" required defaultValue={skill?.name} className={input} />
        </Field>
        <Field label="Author" htmlFor="author">
          <input id="author" name="author" required defaultValue={skill?.author} className={input} />
        </Field>
        <div className="grid grid-cols-2 gap-5">
          <Field label="Category" htmlFor="category">
            <select id="category" name="category" required defaultValue={skill?.category ?? ""} className={input}>
              <option value="" disabled>
                Choose…
              </option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Version" htmlFor="version" hint="Bump when SKILL.md changes.">
            <input id="version" name="version" required defaultValue={skill?.version ?? "1.0"} className={input} />
          </Field>
        </div>
      </div>

      <Field label="Description" htmlFor="description" hint="One or two sentences on what the skill changes.">
        <textarea id="description" name="description" required rows={3} defaultValue={skill?.description} className={input} />
      </Field>

      <Field label="Source URL" htmlFor="sourceUrl" hint="Where the skill is published. Optional.">
        <input id="sourceUrl" name="sourceUrl" type="url" defaultValue={skill?.sourceUrl ?? ""} placeholder="https://" className={input} />
      </Field>

      <Field label="SKILL.md" htmlFor="skillMd" hint="The full skill file, exactly as the model will see it.">
        <textarea id="skillMd" name="skillMd" rows={16} defaultValue={skill?.skillMd ?? ""} className={`${input} font-mono text-[12.5px] leading-relaxed`} />
      </Field>

      <div className="flex items-center gap-4">
        <Submit>{editing ? "Save changes" : "Add skill"}</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { importSkill, type FormState } from "../actions";
import { input } from "./styles";
import { Field, Message, Submit } from "./ui";

const CATEGORIES = ["Layout", "Typography", "Theme", "Style"];

/** Paste a GitHub or skills.sh link; the skill is read and saved as published. */
export function ImportSkillForm() {
  const [state, action] = useActionState<FormState, FormData>(importSkill, {});

  return (
    <form action={action} className="grid gap-5">
      <Field label="Link" htmlFor="url" hint="A GitHub folder, like github.com/anthropics/skills/tree/main/skills/frontend-design, or its skills.sh page.">
        <input id="url" name="url" type="url" required placeholder="https://github.com/…" className={input} />
      </Field>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Category" htmlFor="import-category">
          <select id="import-category" name="category" required defaultValue="" className={input}>
            <option value="" disabled>
              Choose…
            </option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="ID" htmlFor="import-id" hint="Leave empty to use the skill's own name.">
          <input id="import-id" name="id" pattern="[a-z0-9]+(-[a-z0-9]+)*" className={input} />
        </Field>
      </div>
      <div className="flex items-center gap-4">
        <Submit pendingText="Reading from GitHub…">Import skill</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

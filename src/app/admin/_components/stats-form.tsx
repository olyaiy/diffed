"use client";

import { useActionState } from "react";
import { saveStats, type FormState } from "../actions";
import { buttonQuiet, input } from "./styles";
import { Field, Message, Submit } from "./ui";

/** Installs and GitHub stars: fetch them, or type them in. */
export function StatsForm({ id, installs, stars, canFetch }: { id: string; installs: number | null; stars: number | null; canFetch: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(saveStats, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-5 grid-cols-2 max-w-[520px]">
        <Field label="Installs" htmlFor="installs" hint="As shown on skills.sh.">
          <input id="installs" name="installs" inputMode="numeric" defaultValue={installs ?? ""} placeholder="e.g. 1100000" className={input} />
        </Field>
        <Field label="GitHub stars" htmlFor="stars" hint="Stars on the source repo.">
          <input id="stars" name="stars" inputMode="numeric" defaultValue={stars ?? ""} className={input} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Submit>Save numbers</Submit>
        {canFetch && (
          <button type="submit" name="intent" value="fetch" className={buttonQuiet}>
            Fetch latest
          </button>
        )}
        <Message state={state} />
      </div>
    </form>
  );
}

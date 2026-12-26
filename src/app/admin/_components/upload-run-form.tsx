"use client";

import { useActionState, useEffect, useRef } from "react";
import { uploadRun, type FormState } from "../actions";
import { ModelField } from "./model-field";
import { buttonPrimary, input } from "./styles";
import { Message, Submit } from "./ui";

export type SkillVersion = { commit: string; label: string };

/** Replace one slot's design by uploading a built index.html and a poster. */
export function UploadRunForm({
  exampleId,
  skillId,
  command,
  models,
  versions,
  idPrefix,
}: {
  exampleId: string;
  skillId: string;
  command?: string;
  models: string[];
  /** Imported versions of the skill. Empty for the plain design. */
  versions: SkillVersion[];
  idPrefix: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(uploadRun, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="grid gap-3 pt-3">
      <input type="hidden" name="exampleId" value={exampleId} />
      <input type="hidden" name="skillId" value={skillId} />
      {command && <input type="hidden" name="command" value={command} />}
      <label className="grid gap-1 text-[12px] text-ink-2" htmlFor={`${idPrefix}-html`}>
        Design (index.html, self-contained)
        <input id={`${idPrefix}-html`} name="html" type="file" accept=".html,text/html" required className="text-[12px]" />
      </label>
      <label className="grid gap-1 text-[12px] text-ink-2" htmlFor={`${idPrefix}-poster`}>
        Poster (JPEG, PNG or WebP)
        <input id={`${idPrefix}-poster`} name="poster" type="file" accept="image/jpeg,image/png,image/webp" required className="text-[12px]" />
      </label>
      <ModelField id={`${idPrefix}-model`} models={models} />
      {versions.length > 0 && (
        <label className="grid gap-1 text-[12px] text-ink-2" htmlFor={`${idPrefix}-version`}>
          Skill version that made it
          <select id={`${idPrefix}-version`} name="skillCommit" required defaultValue="" className={`${input} py-1.5`}>
            <option value="" disabled>
              Choose a version
            </option>
            {versions.map((v) => (
              <option key={v.commit} value={v.commit}>
                {v.label}
              </option>
            ))}
            <option value="unknown">I don&rsquo;t know</option>
          </select>
        </label>
      )}
      <label className="grid gap-1 text-[12px] text-ink-2" htmlFor={`${idPrefix}-prompt`}>
        Exact prompt it was given (leave empty if you don&rsquo;t know)
        <textarea id={`${idPrefix}-prompt`} name="prompt" rows={3} className={`${input} py-1.5`} />
      </label>
      <Message state={state} />
      <div>
        <Submit className={buttonPrimary} pendingText="Uploading…">
          Upload and make current
        </Submit>
      </div>
    </form>
  );
}

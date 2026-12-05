"use client";

import { useActionState, useEffect, useRef } from "react";
import { uploadRun, type FormState } from "../actions";
import { buttonPrimary, input } from "./styles";
import { Message, Submit } from "./ui";

/** Replace one slot's design by uploading a built index.html and a poster. */
export function UploadRunForm({ exampleId, skillId, command, idPrefix }: { exampleId: string; skillId: string; command?: string; idPrefix: string }) {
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
      <label className="grid gap-1 text-[12px] text-ink-2" htmlFor={`${idPrefix}-model`}>
        Model
        <input id={`${idPrefix}-model`} name="model" required defaultValue="manual" className={`${input} py-1.5`} />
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

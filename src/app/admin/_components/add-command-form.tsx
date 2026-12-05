"use client";

import { useActionState, useEffect, useRef } from "react";
import { addCommand, type FormState } from "../actions";
import { input } from "./styles";
import { Message, Submit } from "./ui";

export function AddCommandForm({ skillId }: { skillId: string }) {
  const [state, action] = useActionState<FormState, FormData>(addCommand, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="skillId" value={skillId} />
      <label className="grid gap-1 text-[12px] text-ink-2">
        Command
        <input name="command" required placeholder="polish" className={`${input} w-[160px]`} />
      </label>
      <label className="grid gap-1 text-[12px] text-ink-2 flex-1 min-w-[240px]">
        What it does
        <input name="description" required placeholder="Final quality pass before shipping" className={input} />
      </label>
      <Submit pendingText="Adding…">Add command</Submit>
      <Message state={state} />
    </form>
  );
}

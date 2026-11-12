"use client";

import { useActionState } from "react";
import { deleteSkill, type FormState } from "../actions";
import { buttonDanger, input } from "./styles";
import { Message, Submit } from "./ui";

export function DeleteSkillForm({ id }: { id: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteSkill, {});
  return (
    <form action={action} className="grid gap-3 max-w-[420px]">
      <input type="hidden" name="id" value={id} />
      <p className="text-[13px] text-ink-2">
        Deletes the skill and all of its designs, including their files. The shared before designs stay. This can&apos;t be undone.
      </p>
      <label htmlFor="confirm" className="text-[13px]">
        Type <code className="font-mono text-neg">{id}</code> to confirm
      </label>
      <input id="confirm" name="confirm" autoComplete="off" className={input} />
      <Message state={state} />
      <div>
        <Submit className={buttonDanger} pendingText="Deleting…">
          Delete skill
        </Submit>
      </div>
    </form>
  );
}

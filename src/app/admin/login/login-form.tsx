"use client";

import { useActionState } from "react";
import { login, type FormState } from "../actions";
import { input } from "../_components/styles";
import { Field, Message, Submit } from "../_components/ui";

export function LoginForm() {
  const [state, action] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className="mt-8 grid gap-4">
      <Field label="Password" htmlFor="password">
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className={input} />
      </Field>
      <Message state={state} />
      <Submit pendingText="Signing in…">Sign in</Submit>
    </form>
  );
}

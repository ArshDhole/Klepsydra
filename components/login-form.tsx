"use client";

import { useActionState } from "react";
import { loginAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/validation";
import { Field } from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <Field
        label="Passphrase"
        name="passphrase"
        type="password"
        autoComplete="current-password"
        placeholder="The words that open this watchtower"
        required
        autoFocus
      />

      {state.error && (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      )}

      <SubmitButton
        className="btn btn-primary w-full"
        pendingText="Opening the watchtower…"
      >
        Open the watchtower
      </SubmitButton>
    </form>
  );
}

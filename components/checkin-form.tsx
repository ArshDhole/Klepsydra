"use client";

import { useActionState } from "react";
import { checkInByTokenAction } from "@/lib/actions/switches";
import type { FormState } from "@/lib/validation";
import { FormFeedback } from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function CheckinForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(
    checkInByTokenAction,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormFeedback state={state} />
      <SubmitButton
        className="btn btn-primary btn-large w-full"
        pendingText="Resetting the sand…"
      >
        I&apos;m still here
      </SubmitButton>
      <p className="text-center text-[10.5px] leading-relaxed text-muted-2">
        This link is a private credential. Anyone who has it can check in for
        you. Do not forward it.
      </p>
    </form>
  );
}

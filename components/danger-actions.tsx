"use client";

import { useActionState } from "react";
import {
  releaseNowAction,
  testTriggerAction,
} from "@/lib/actions/switches";
import type { FormState } from "@/lib/validation";
import { Field, FormFeedback } from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function TestDeliveryForm({ switchId }: { switchId: string }) {
  const [state, formAction] = useActionState(testTriggerAction, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={switchId} />
      <SubmitButton
        className="btn btn-ghost btn-small"
        pendingText="Sending tests…"
      >
        Send test deliveries
      </SubmitButton>
      <FormFeedback state={state} />
    </form>
  );
}

export function ReleaseNowForm({
  switchId,
  watchName,
}: {
  switchId: string;
  watchName: string;
}) {
  const [state, formAction] = useActionState(releaseNowAction, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={switchId} />
      <Field
        label="Type the watch name to confirm"
        name="confirmation"
        placeholder={watchName}
        autoComplete="off"
        required
        hint="This cannot be undone. Recipients are emailed, webhooks fire, and the vault opens."
      />
      <FormFeedback state={state} />
      <SubmitButton className="btn btn-danger" pendingText="Releasing…">
        Release this watch now
      </SubmitButton>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { updateReleaseAction } from "@/lib/actions/switches";
import type { FormState } from "@/lib/validation";
import { CopyButton } from "./copy-button";
import { FormFeedback, TextareaField } from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function ReleaseForm({
  switchId,
  message,
  vaultUrl,
}: {
  switchId: string;
  message: string;
  vaultUrl: string;
}) {
  const [state, formAction] = useActionState(updateReleaseAction, initialState);

  return (
    <div>
      <div
        className="rounded-xl border p-4"
        style={{ borderColor: "var(--line)", background: "rgba(255,255,255,0.45)" }}
      >
        <p className="eyebrow text-[9px] text-muted-2">Private vault link</p>
        <p className="mono mt-2 break-all text-[11px] leading-relaxed text-forest">
          {vaultUrl}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <CopyButton value={vaultUrl} label="Copy vault link" />
          <span className="text-[10.5px] text-muted-2">
            Sealed until the watch is released.
          </span>
        </div>
      </div>

      <form action={formAction} className="mt-5 space-y-4">
        <input type="hidden" name="id" value={switchId} />
        <TextareaField
          label="Release message"
          name="message"
          defaultValue={message}
          rows={8}
          maxLength={20000}
          placeholder="Write the message that should open with the vault if you go silent."
          hint="Encrypted at rest. Shown only after the watch is released. Recipients receive their own messages by email."
        />
        <FormFeedback state={state} />
        <SubmitButton className="btn btn-ghost" pendingText="Sealing…">
          Save the release message
        </SubmitButton>
      </form>
    </div>
  );
}

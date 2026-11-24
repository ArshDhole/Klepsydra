"use client";

import { useActionState } from "react";
import {
  addRecipientAction,
  deleteRecipientAction,
  updateRecipientAction,
} from "@/lib/actions/recipients";
import { formatDateOnly } from "@/lib/domain";
import type { RecipientView } from "@/lib/types";
import type { FormState } from "@/lib/validation";
import { Field, FormFeedback, TextareaField } from "./forms";
import { ConfirmSubmit, SubmitButton } from "./submit-button";

const initialState: FormState = {};

function RecipientEditForm({
  recipient,
  returnTo,
}: {
  recipient: RecipientView;
  returnTo: string;
}) {
  const [state, formAction] = useActionState(
    updateRecipientAction,
    initialState,
  );

  return (
    <div className="mt-4">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="recipientId" value={recipient.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Name"
            name="name"
            defaultValue={recipient.name}
            required
            maxLength={80}
          />
          <Field
            label="Email"
            name="email"
            type="email"
            defaultValue={recipient.email}
            required
          />
        </div>
        <TextareaField
          label="Message"
          name="message"
          defaultValue={recipient.message}
          rows={5}
          required
          maxLength={20000}
          hint="Encrypted at rest. Sent only if this watch is released."
        />
        <FormFeedback state={state} />
        <SubmitButton className="btn btn-ghost btn-small" pendingText="Saving…">
          Save changes
        </SubmitButton>
      </form>

      <form action={deleteRecipientAction} className="mt-3">
        <input type="hidden" name="recipientId" value={recipient.id} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <ConfirmSubmit
          className="btn btn-danger btn-small"
          message={`Remove ${recipient.name} from this watch? Their pending deliveries will be cancelled.`}
          pendingText="Removing…"
        >
          Remove recipient
        </ConfirmSubmit>
      </form>
    </div>
  );
}

function AddRecipientForm({ switchId }: { switchId: string }) {
  const [state, formAction] = useActionState(addRecipientAction, initialState);

  return (
    <details className="group mt-5 rounded-xl border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[12.5px] text-ink">
        <span>Add a recipient</span>
        <span className="mono text-[10px] text-sand group-open:hidden">
          +
        </span>
        <span className="mono hidden text-[10px] text-sand group-open:inline">
          ×
        </span>
      </summary>
      <form
        action={formAction}
        className="space-y-4 border-t px-4 py-4"
        style={{ borderColor: "var(--line)" }}
      >
        <input type="hidden" name="switchId" value={switchId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Name"
            name="name"
            placeholder="Someone you trust"
            required
            maxLength={80}
          />
          <Field
            label="Email"
            name="email"
            type="email"
            placeholder="them@example.com"
            required
          />
        </div>
        <TextareaField
          label="Message"
          name="message"
          rows={5}
          placeholder="Write the message they should receive if you go silent."
          required
          maxLength={20000}
          hint="Encrypted with AES-256-GCM before it touches the database."
        />
        <FormFeedback state={state} />
        <SubmitButton className="btn btn-primary btn-small" pendingText="Adding…">
          Add recipient
        </SubmitButton>
      </form>
    </details>
  );
}

export function RecipientsPanel({
  switchId,
  recipients,
  timezone,
  returnTo,
}: {
  switchId: string;
  recipients: RecipientView[];
  timezone: string;
  returnTo: string;
}) {
  return (
    <div>
      {recipients.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          No one is on this watch yet. A watch can still open its vault and fire
          a webhook, but nobody will receive an email.
        </p>
      ) : (
        <ul className="space-y-3">
          {recipients.map((recipient) => (
            <li
              key={recipient.id}
              className="rounded-xl border p-4"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] text-ink">{recipient.name}</p>
                  <p className="mono mt-1 truncate text-[11px] text-muted-2">
                    {recipient.email}
                  </p>
                </div>
                <span className="mono text-[9.5px] uppercase tracking-[0.14em] text-muted-2">
                  added {formatDateOnly(recipient.createdAt, timezone)}
                </span>
              </div>

              <p className="mt-3 max-h-28 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-muted">
                {recipient.message}
              </p>

              <details className="mt-3 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                <summary className="cursor-pointer list-none text-[11.5px] text-sand">
                  Edit message
                </summary>
                <RecipientEditForm recipient={recipient} returnTo={returnTo} />
              </details>
            </li>
          ))}
        </ul>
      )}

      <AddRecipientForm switchId={switchId} />
    </div>
  );
}

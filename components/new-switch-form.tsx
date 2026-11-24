"use client";

import { useActionState } from "react";
import { createSwitchAction } from "@/lib/actions/switches";
import type { FormState } from "@/lib/validation";
import {
  Field,
  FormFeedback,
  SelectField,
  TextareaField,
} from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function NewSwitchForm() {
  const [state, formAction] = useActionState(createSwitchAction, initialState);

  return (
    <form action={formAction} className="space-y-6">
      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] tracking-[0.2em] text-muted-2">
            01
          </span>
          <p className="eyebrow">Name the watch</p>
        </div>

        <Field
          label="Watch name"
          name="name"
          placeholder="For my family"
          hint="Only you see this. Make it recognisable at a glance."
          required
          autoFocus
          maxLength={80}
        />

        <TextareaField
          label="Description"
          name="description"
          placeholder="What is this watch for? What should happen if it is released?"
          rows={3}
          maxLength={500}
          hint="Optional. A private note for future you."
        />
      </section>

      <div className="hairline" />

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] tracking-[0.2em] text-muted-2">
            02
          </span>
          <p className="eyebrow">Set the rhythm</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-[1fr_1.1fr] gap-2">
            <Field
              label="Check in every"
              name="intervalValue"
              type="number"
              min={1}
              max={8760}
              defaultValue={7}
              required
            />
            <SelectField
              label="Unit"
              name="intervalUnit"
              defaultValue="days"
              options={[
                { value: "hours", label: "Hours" },
                { value: "days", label: "Days" },
              ]}
            />
          </div>
          <div className="grid grid-cols-[1fr_1.1fr] gap-2">
            <Field
              label="Grace period"
              name="graceValue"
              type="number"
              min={1}
              max={43200}
              defaultValue={48}
              required
            />
            <SelectField
              label="Unit"
              name="graceUnit"
              defaultValue="hours"
              options={[
                { value: "minutes", label: "Minutes" },
                { value: "hours", label: "Hours" },
                { value: "days", label: "Days" },
              ]}
            />
          </div>
        </div>

        <p className="hint">
          When the interval ends, Klepsydra emails you a reminder. The grace
          period is the final window before the watch releases. The minimum
          interval is one hour; the minimum grace period is five minutes.
        </p>
      </section>

      <div className="hairline" />

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] tracking-[0.2em] text-muted-2">
            03
          </span>
          <p className="eyebrow">Optional webhook</p>
        </div>

        <Field
          label="Webhook URL"
          name="webhookUrl"
          type="url"
          placeholder="https://example.com/hooks/klepsydra"
          hint="Klepsydra POSTs a signed JSON payload when the watch becomes overdue, is released, or a test is sent. You can add this later."
          maxLength={2048}
        />
      </section>

      <FormFeedback state={state} />

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Starting the sand…">
          Create the watch
        </SubmitButton>
        <p className="text-[11px] text-muted-2">
          The clock starts immediately. Check in before the first deadline.
        </p>
      </div>
    </form>
  );
}

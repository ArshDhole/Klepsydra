"use client";

import { useActionState } from "react";
import { updateSwitchAction } from "@/lib/actions/switches";
import { splitGrace, splitInterval } from "@/lib/domain";
import type { SwitchSummary } from "@/lib/types";
import type { FormState } from "@/lib/validation";
import {
  Field,
  FormFeedback,
  SelectField,
  TextareaField,
} from "./forms";
import { SubmitButton } from "./submit-button";

const initialState: FormState = {};

export function SwitchSettingsForm({
  sw,
  webhookUrl,
}: {
  sw: SwitchSummary;
  webhookUrl: string;
}) {
  const [state, formAction] = useActionState(updateSwitchAction, initialState);
  const interval = splitInterval(sw.intervalSeconds);
  const grace = splitGrace(sw.graceSeconds);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="id" value={sw.id} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Watch name"
          name="name"
          defaultValue={sw.name}
          required
          maxLength={80}
        />
        <Field
          label="Webhook URL"
          name="webhookUrl"
          type="url"
          defaultValue={webhookUrl}
          placeholder="https://example.com/hooks/klepsydra"
          maxLength={2048}
          hint="Leave blank to disable webhooks."
        />
      </div>

      <TextareaField
        label="Description"
        name="description"
        defaultValue={sw.description}
        rows={2}
        maxLength={500}
        hint="Optional. Shown on the watch and in the dashboard."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-[1fr_1.1fr] gap-2">
          <Field
            label="Check in every"
            name="intervalValue"
            type="number"
            min={1}
            max={8760}
            defaultValue={interval.value}
            required
          />
          <SelectField
            label="Unit"
            name="intervalUnit"
            defaultValue={interval.unit}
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
            defaultValue={grace.value}
            required
          />
          <SelectField
            label="Unit"
            name="graceUnit"
            defaultValue={grace.unit}
            options={[
              { value: "minutes", label: "Minutes" },
              { value: "hours", label: "Hours" },
              { value: "days", label: "Days" },
            ]}
          />
        </div>
      </div>

      <p className="hint">
        Changing the rhythm of an active watch recalculates the next deadline
        from the last check-in. If the new deadline has already passed, the clock
        restarts from now.
      </p>

      <FormFeedback state={state} />

      <SubmitButton className="btn btn-ghost" pendingText="Saving…">
        Save the schedule
      </SubmitButton>
    </form>
  );
}

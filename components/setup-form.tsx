"use client";

import { useActionState } from "react";
import { setupAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/validation";
import { Field, SelectField } from "./forms";
import { SubmitButton } from "./submit-button";
import { TimezoneField } from "./timezone-field";

const initialState: FormState = {};

export function SetupForm() {
  const [state, formAction] = useActionState(setupAction, initialState);

  return (
    <form action={formAction} className="mt-7 space-y-7">
      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] tracking-[0.2em] text-muted-2">01</span>
          <p className="eyebrow">The keeper</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Your name"
            name="name"
            placeholder="Ada Lovelace"
            autoComplete="name"
            required
          />
          <Field
            label="Your email"
            name="email"
            type="email"
            placeholder="ada@example.com"
            autoComplete="email"
            required
          />
        </div>

        <div>
          <label className="label" htmlFor="timezone">
            Timezone
          </label>
          <TimezoneField detect />
          <p className="hint">
            Used to show deadlines and to timestamp the ledger. Detected from
            your browser when available.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Passphrase"
            name="passphrase"
            type="password"
            autoComplete="new-password"
            placeholder="At least 12 characters"
            hint="There is no password reset. Store it in a password manager."
            required
            minLength={12}
          />
          <Field
            label="Confirm passphrase"
            name="confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat the passphrase"
            required
            minLength={12}
          />
        </div>
      </section>

      <div className="hairline" />

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="mono text-[9px] tracking-[0.2em] text-muted-2">02</span>
          <p className="eyebrow">The first watch</p>
        </div>

        <Field
          label="Watch name"
          name="switchName"
          defaultValue="My first watch"
          placeholder="What is this watch for?"
          hint="A short name only you will see. You can add more watches later."
          required
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-[1fr_1.15fr] gap-2">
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
          <div className="grid grid-cols-[1fr_1.15fr] gap-2">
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
          At the deadline Klepsydra sends you a reminder. If you do not check in
          during the grace period, the watch is released.
        </p>
      </section>

      {state.error && (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      )}

      <SubmitButton
        className="btn btn-primary w-full"
        pendingText="Setting the watch…"
      >
        Set the watch
      </SubmitButton>

      <p className="text-center text-[10.5px] leading-relaxed text-muted-2">
        By continuing you become the only keeper of this instance. There is no
        sign-up, no analytics, and no outbound connection until you configure
        email or a webhook.
      </p>
    </form>
  );
}

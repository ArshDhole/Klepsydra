"use client";

import { useActionState } from "react";
import { changePassphraseAction } from "@/lib/actions/auth";
import {
  saveIdentityAction,
  saveMonitoringAction,
  saveSmtpAction,
  sendTestEmailAction,
} from "@/lib/actions/settings";
import type { SettingsView } from "@/lib/settings";
import type { FormState } from "@/lib/validation";
import { CheckboxField, Field, FormFeedback } from "./forms";
import { SubmitButton } from "./submit-button";
import { TimezoneField } from "./timezone-field";

const initialState: FormState = {};

export function IdentityForm({
  name,
  email,
  timezone,
}: {
  name: string;
  email: string;
  timezone: string;
}) {
  const [state, formAction] = useActionState(saveIdentityAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Your name"
          name="name"
          defaultValue={name}
          autoComplete="name"
          required
          maxLength={80}
        />
        <Field
          label="Your email"
          name="email"
          type="email"
          defaultValue={email}
          autoComplete="email"
          required
          hint="Reminders and release notices go here."
        />
      </div>

      <div>
        <label className="label" htmlFor="timezone">
          Timezone
        </label>
        <TimezoneField defaultValue={timezone} />
        <p className="hint">
          Deadlines, ledger entries, and emails use this timezone.
        </p>
      </div>

      <FormFeedback state={state} />
      <SubmitButton className="btn btn-ghost" pendingText="Saving…">
        Save details
      </SubmitButton>
    </form>
  );
}

export function SmtpForm({ view }: { view: SettingsView }) {
  const [state, formAction] = useActionState(saveSmtpAction, initialState);

  return (
    <div>
      {view.smtpFromEnvironment && (
        <p className="notice mb-5">
          SMTP is managed by environment variables on this instance. Edit
          <span className="mono"> SMTP_HOST</span>,{" "}
          <span className="mono">SMTP_PORT</span>,{" "}
          <span className="mono">SMTP_USER</span>, and{" "}
          <span className="mono">SMTP_PASS</span> on the server, then restart.
        </p>
      )}

      <form action={formAction} className="space-y-4">
        <fieldset
          disabled={view.smtpFromEnvironment}
          className="space-y-4 disabled:opacity-60"
        >
          <div className="grid gap-4 sm:grid-cols-[1.5fr_0.5fr]">
            <Field
              label="SMTP host"
              name="host"
              defaultValue={view.smtpHost}
              placeholder="smtp.example.com"
              autoComplete="off"
              maxLength={255}
            />
            <Field
              label="Port"
              name="port"
              type="number"
              min={1}
              max={65535}
              defaultValue={view.smtpPort}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Username"
              name="user"
              defaultValue={view.smtpUser}
              autoComplete="off"
              maxLength={255}
            />
            <Field
              label="Password"
              name="pass"
              type="password"
              placeholder={
                view.hasSmtpPassword
                  ? "Leave blank to keep the current password"
                  : "SMTP password or app password"
              }
              autoComplete="new-password"
              maxLength={500}
            />
          </div>

          <Field
            label="From address"
            name="from"
            type="email"
            defaultValue={view.smtpFrom}
            placeholder="klepsydra@example.com"
            maxLength={255}
            hint="Required when SMTP is configured. Use an address your provider allows."
          />

          <div className="flex flex-col gap-3">
            <CheckboxField
              name="secure"
              label="Use implicit TLS"
              hint="Usually on for port 465, off for port 587 with STARTTLS."
              defaultChecked={view.smtpSecure}
            />
            {view.hasSmtpPassword && (
              <CheckboxField
                name="clearPassword"
                label="Clear the stored password"
                hint="Leave unchecked to keep the password that is already saved."
              />
            )}
          </div>

          <FormFeedback state={state} />
          <SubmitButton className="btn btn-ghost" pendingText="Saving…">
            Save mail settings
          </SubmitButton>
        </fieldset>
      </form>

      {!view.smtpFromEnvironment && (
        <div
          className="mt-6 border-t pt-5"
          style={{ borderColor: "var(--line)" }}
        >
          <TestEmailForm />
        </div>
      )}
    </div>
  );
}

export function TestEmailForm() {
  const [state, formAction] = useActionState(sendTestEmailAction, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <p className="text-[13px] text-ink">Test the route</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted-2">
          Sends a test email to your address and records it in the outbox.
        </p>
      </div>
      <FormFeedback state={state} />
      <SubmitButton className="btn btn-ghost btn-small" pendingText="Sending…">
        Send test email
      </SubmitButton>
    </form>
  );
}

export function MonitoringForm({ view }: { view: SettingsView }) {
  const [state, formAction] = useActionState(
    saveMonitoringAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Public site URL"
        name="siteUrl"
        type="url"
        defaultValue={view.siteUrl}
        placeholder="https://switch.example.com"
        required
        hint="Used in reminder emails, check-in links, and vault links. Set SITE_URL in the environment to lock this."
        disabled={view.siteUrlFromEnvironment}
      />

      <Field
        label="Watchdog URL"
        name="watchdogUrl"
        type="url"
        defaultValue={view.watchdogUrl}
        placeholder="https://uptime.example.com/ping/klepsydra"
        hint="Klepsydra pings this URL every five minutes. Point it at an external monitor so a dead server is noticed."
      />

      {view.watchdogLastPingAt && (
        <p className="text-[11px] text-muted-2">
          Last watchdog ping recorded{" "}
          {new Date(view.watchdogLastPingAt).toISOString().replace("T", " ").slice(0, 19)} UTC.
          {view.watchdogLastError
            ? ` Last error: ${view.watchdogLastError}`
            : " No error."}
        </p>
      )}

      <FormFeedback state={state} />
      <SubmitButton className="btn btn-ghost" pendingText="Saving…">
        Save monitoring
      </SubmitButton>
    </form>
  );
}

export function PassphraseForm() {
  const [state, formAction] = useActionState(
    changePassphraseAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Current passphrase"
        name="current"
        type="password"
        autoComplete="current-password"
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="New passphrase"
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          hint="At least 12 characters."
        />
        <Field
          label="Confirm new passphrase"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </div>

      <FormFeedback state={state} />
      <SubmitButton className="btn btn-ghost" pendingText="Changing…">
        Change passphrase
      </SubmitButton>
      <p className="text-[11px] leading-relaxed text-muted-2">
        Changing the passphrase signs out every other session. Your current
        session stays open. There is still no recovery email.
      </p>
    </form>
  );
}

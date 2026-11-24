"use client";

import { useActionState, useState } from "react";
import {
  addChannelAction,
  deleteChannelAction,
  toggleChannelAction,
} from "@/lib/actions/channels";
import {
  CHANNEL_KINDS,
  channelKindDescription,
  channelKindHint,
  channelKindLabel,
} from "@/lib/channel-meta";
import type { ChannelKind, ChannelView } from "@/lib/types";
import type { FormState } from "@/lib/validation";
import { CheckboxField, Field, FormFeedback, SelectField } from "./forms";
import { ConfirmSubmit, SubmitButton } from "./submit-button";

const initialState: FormState = {};

const kindOptions = CHANNEL_KINDS.map((kind) => ({
  value: kind,
  label: channelKindLabel(kind),
}));

function KindFields({ kind }: { kind: ChannelKind }) {
  if (kind === "discord" || kind === "slack") {
    return (
      <Field
        label="Incoming webhook URL"
        name="url"
        type="url"
        placeholder={
          kind === "discord"
            ? "https://discord.com/api/webhooks/…"
            : "https://hooks.slack.com/services/…"
        }
        autoComplete="off"
        spellCheck={false}
        required
      />
    );
  }

  if (kind === "bridge") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Bridge URL"
          name="url"
          type="url"
          placeholder="https://hooks.zapier.com/…"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <Field
          label="Signing secret"
          name="secret"
          type="password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          hint="Used for the x-klepsydra-signature header."
          required
        />
      </div>
    );
  }

  if (kind === "telegram") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Bot token"
          name="botToken"
          type="password"
          placeholder="123456789:AA…"
          autoComplete="new-password"
          spellCheck={false}
          required
        />
        <Field
          label="Chat id"
          name="chatId"
          placeholder="-1001234567890"
          autoComplete="off"
          hint="A numeric chat id, or @channelusername."
          required
        />
      </div>
    );
  }

  if (kind === "whatsapp") {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Cloud API access token"
            name="accessToken"
            type="password"
            placeholder="EAAG…"
            autoComplete="new-password"
            spellCheck={false}
            required
          />
          <Field
            label="Phone number id"
            name="phoneNumberId"
            placeholder="123456789012345"
            autoComplete="off"
            required
          />
        </div>
        <Field
          label="Recipient phone number"
          name="to"
          placeholder="+1 555 123 4567"
          autoComplete="off"
          hint="International format. The recipient must have messaged your business within the last 24 hours, or you need an approved template."
          required
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Messaging API access token"
          name="accessToken"
          type="password"
          placeholder="EAAG…"
          autoComplete="new-password"
          spellCheck={false}
          required
        />
        <Field
          label="Instagram user id"
          name="igUserId"
          placeholder="17841400000000000"
          autoComplete="off"
          required
        />
      </div>
      <Field
        label="Recipient Instagram id"
        name="recipientId"
        placeholder="17841400000000000"
        autoComplete="off"
        hint="Instagram only allows replies inside a 24-hour window. For a release that may fire months from now, use a Bridge instead."
        required
      />
    </div>
  );
}

function AddChannelForm({ switchId }: { switchId: string }) {
  const [state, formAction] = useActionState(addChannelAction, initialState);
  const [kind, setKind] = useState<ChannelKind>("discord");

  return (
    <details
      className="mt-5 rounded-xl border"
      style={{ borderColor: "var(--line)" }}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
        <span className="text-[12.5px] text-ink">Add a channel</span>
        <span className="mono text-[9.5px] uppercase tracking-[0.16em] text-muted-2">
          Discord · Slack · Telegram · more
        </span>
      </summary>

      <form
        action={formAction}
        className="space-y-4 border-t p-4 sm:p-5"
        style={{ borderColor: "var(--line)" }}
      >
        <input type="hidden" name="switchId" value={switchId} />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Destination"
            name="kind"
            options={kindOptions}
            value={kind}
            onChange={(event) => setKind(event.target.value as ChannelKind)}
          />
          <Field
            label="Label (optional)"
            name="label"
            placeholder={`${channelKindLabel(kind)} — inner circle`}
            maxLength={80}
            autoComplete="off"
          />
        </div>

        <p className="text-[11.5px] leading-relaxed text-muted-2">
          {channelKindDescription(kind)}
        </p>

        <KindFields kind={kind} />

        <p className="hint">{channelKindHint(kind)}</p>

        <CheckboxField
          name="notifyOnOverdue"
          label="Also send a notice when this watch enters its grace period"
          hint="Without this, the channel only receives the release message."
          defaultChecked
        />

        <FormFeedback state={state} />

        <SubmitButton pendingText="Adding…">Add channel</SubmitButton>
      </form>
    </details>
  );
}

function ChannelCard({
  channel,
  returnTo,
}: {
  channel: ChannelView;
  returnTo: string;
}) {
  const name = channel.label || channelKindLabel(channel.kind);

  return (
    <li
      className="rounded-xl border p-4"
      style={{ borderColor: "var(--line)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-watching">
              <span className="dot" />
              {channelKindLabel(channel.kind)}
            </span>
            {!channel.enabled && <span className="pill pill-paused">Paused</span>}
          </div>
          <p className="mt-2 text-[13px] text-ink">{name}</p>
          <p className="mono mt-1 break-all text-[10px] text-muted-2">
            {channel.target}
          </p>
          <p className="mt-1.5 text-[11px] text-muted-2">
            {channel.notifyOnOverdue
              ? "Release message + grace notice"
              : "Release message only"}
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-2">
          <form action={toggleChannelAction}>
            <input type="hidden" name="channelId" value={channel.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <SubmitButton
              className="btn btn-ghost btn-small"
              pendingText="Saving…"
            >
              {channel.enabled ? "Pause" : "Enable"}
            </SubmitButton>
          </form>

          <form action={deleteChannelAction}>
            <input type="hidden" name="channelId" value={channel.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <ConfirmSubmit
              message={`Remove ${name}? Queued deliveries to this channel will be cancelled.`}
              pendingText="Removing…"
            >
              Remove
            </ConfirmSubmit>
          </form>
        </div>
      </div>
    </li>
  );
}

export function ChannelsPanel({
  switchId,
  channels,
  returnTo,
}: {
  switchId: string;
  channels: ChannelView[];
  returnTo: string;
}) {
  return (
    <div>
      {channels.length === 0 ? (
        <p className="text-[12px] leading-relaxed text-muted-2">
          No channels yet. Add Discord, Slack, Telegram, WhatsApp, Instagram, or
          a signed bridge and the release message will leave the inbox.
        </p>
      ) : (
        <ul className="space-y-3">
          {channels.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              returnTo={returnTo}
            />
          ))}
        </ul>
      )}

      <AddChannelForm switchId={switchId} />
    </div>
  );
}

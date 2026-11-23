"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "../auth";
import { channelKindLabel } from "../channel-meta";
import { encryptText } from "../crypto";
import { addEvent, getChannelRow, getSwitchRow } from "../data";
import { getDb } from "../db";
import { log } from "../log";
import type { ChannelConfig } from "../types";
import {
  channelSchema,
  firstError,
  formToObject,
  type ChannelInput,
  type FormState,
} from "../validation";

const MAX_CHANNELS = 20;

function idFrom(formData: FormData, key = "id"): string | null {
  const value = formData.get(key);
  return typeof value === "string" && value.length > 0 ? value : null;
}

function safeReturnTo(value: FormDataEntryValue | null, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}

function revalidate(switchId: string) {
  revalidatePath("/dashboard");
  revalidatePath("/activity");
  revalidatePath(`/switches/${switchId}`);
}

function configFrom(input: ChannelInput): ChannelConfig {
  switch (input.kind) {
    case "discord":
    case "slack":
      return { url: input.url };
    case "telegram":
      return { botToken: input.botToken, chatId: input.chatId };
    case "whatsapp":
      return {
        accessToken: input.accessToken,
        phoneNumberId: input.phoneNumberId,
        to: input.to.replace(/\D/g, ""),
      };
    case "instagram":
      return {
        accessToken: input.accessToken,
        igUserId: input.igUserId,
        recipientId: input.recipientId,
      };
    case "bridge":
      return { url: input.url, secret: input.secret };
  }
}

export async function addChannelAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData, "switchId");
  if (!switchId) return { error: "Missing watch id." };

  const parsed = channelSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) return { error: "That watch no longer exists." };

  const count = db
    .prepare("SELECT COUNT(*) AS count FROM channels WHERE switch_id = ?")
    .get(switchId) as { count: number };
  if (count.count >= MAX_CHANNELS) {
    return { error: `A watch can have at most ${MAX_CHANNELS} channels.` };
  }

  const now = Date.now();
  const name = parsed.data.label || channelKindLabel(parsed.data.kind);
  try {
    db.prepare(
      `INSERT INTO channels
        (id, switch_id, kind, label, config_enc, enabled, notify_on_overdue, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      switchId,
      parsed.data.kind,
      parsed.data.label,
      encryptText(JSON.stringify(configFrom(parsed.data))),
      parsed.data.notifyOnOverdue ? 1 : 0,
      now,
      now,
    );
    addEvent(db, {
      switchId,
      type: "channel.added",
      detail: { channelKind: parsed.data.kind, label: name },
      now,
    });
  } catch (error) {
    log("error", "channel.add_failed", {
      switchId,
      kind: parsed.data.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not add the channel. Please try again." };
  }

  revalidate(switchId);
  return {
    ok: `${name} will receive the release message when this watch is triggered.`,
  };
}

export async function toggleChannelAction(formData: FormData): Promise<void> {
  await requireOwner();
  const channelId = idFrom(formData, "channelId");
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!channelId) redirect(returnTo);

  const db = getDb();
  const channel = getChannelRow(db, channelId);
  if (!channel) redirect(returnTo);

  const enabled = channel.enabled === 1 ? 0 : 1;
  db.prepare("UPDATE channels SET enabled = ?, updated_at = ? WHERE id = ?").run(
    enabled,
    Date.now(),
    channelId,
  );
  addEvent(db, {
    switchId: channel.switch_id,
    type: enabled === 1 ? "channel.enabled" : "channel.disabled",
    detail: {
      channelKind: channel.kind,
      label: channel.label || channelKindLabel(channel.kind),
    },
  });

  revalidate(channel.switch_id);
  redirect(returnTo);
}

export async function deleteChannelAction(formData: FormData): Promise<void> {
  await requireOwner();
  const channelId = idFrom(formData, "channelId");
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!channelId) redirect(returnTo);

  const db = getDb();
  const channel = getChannelRow(db, channelId);
  if (!channel) redirect(returnTo);

  try {
    db.exec("BEGIN IMMEDIATE");
    db.prepare(
      `UPDATE deliveries
       SET status = 'cancelled', last_error = 'Channel removed by the operator.'
       WHERE channel_id = ? AND status IN ('pending', 'retrying')`,
    ).run(channelId);
    db.prepare("DELETE FROM channels WHERE id = ?").run(channelId);
    addEvent(db, {
      switchId: channel.switch_id,
      type: "channel.removed",
      detail: {
        channelKind: channel.kind,
        label: channel.label || channelKindLabel(channel.kind),
      },
    });
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore.
    }
    log("error", "channel.delete_failed", {
      channelId,
      error: error instanceof Error ? error.message : String(error),
    });
    redirect(`${returnTo}?error=channel-delete`);
  }

  revalidate(channel.switch_id);
  redirect(returnTo);
}

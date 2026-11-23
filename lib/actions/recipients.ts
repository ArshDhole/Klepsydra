"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "../auth";
import { encryptText } from "../crypto";
import { addEvent, getRecipientRow, getSwitchRow } from "../data";
import { getDb } from "../db";
import { log } from "../log";
import {
  firstError,
  formToObject,
  recipientSchema,
  type FormState,
} from "../validation";

const MAX_RECIPIENTS = 50;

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

export async function addRecipientAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData, "switchId");
  if (!switchId) return { error: "Missing watch id." };

  const parsed = recipientSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) return { error: "That watch no longer exists." };

  const count = db
    .prepare("SELECT COUNT(*) AS count FROM recipients WHERE switch_id = ?")
    .get(switchId) as { count: number };
  if (count.count >= MAX_RECIPIENTS) {
    return { error: `A watch can have at most ${MAX_RECIPIENTS} recipients.` };
  }

  const now = Date.now();
  try {
    db.prepare(
      `INSERT INTO recipients
        (id, switch_id, name, email, message_enc, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      switchId,
      parsed.data.name,
      parsed.data.email,
      encryptText(parsed.data.message),
      now,
      now,
    );
    addEvent(db, {
      switchId,
      type: "recipient.added",
      detail: { name: parsed.data.name },
      now,
    });
  } catch (error) {
    log("error", "recipient.add_failed", {
      switchId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not add the recipient. Please try again." };
  }

  revalidate(switchId);
  return { ok: `${parsed.data.name} will receive a message if the watch is released.` };
}

export async function updateRecipientAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const recipientId = idFrom(formData, "recipientId");
  if (!recipientId) return { error: "Missing recipient id." };

  const parsed = recipientSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const existing = getRecipientRow(db, recipientId);
  if (!existing) return { error: "That recipient no longer exists." };

  try {
    db.prepare(
      `UPDATE recipients
       SET name = ?, email = ?, message_enc = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      parsed.data.name,
      parsed.data.email,
      encryptText(parsed.data.message),
      Date.now(),
      recipientId,
    );
    addEvent(db, {
      switchId: existing.switch_id,
      type: "recipient.updated",
      detail: { name: parsed.data.name },
    });
  } catch (error) {
    log("error", "recipient.update_failed", {
      recipientId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not save the recipient. Please try again." };
  }

  revalidate(existing.switch_id);
  return { ok: "Recipient updated." };
}

export async function deleteRecipientAction(formData: FormData): Promise<void> {
  await requireOwner();
  const recipientId = idFrom(formData, "recipientId");
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!recipientId) redirect(returnTo);

  const db = getDb();
  const recipient = getRecipientRow(db, recipientId);
  if (!recipient) redirect(returnTo);

  try {
    db.exec("BEGIN IMMEDIATE");
    db.prepare(
      `UPDATE deliveries
       SET status = 'cancelled', last_error = 'Recipient removed by the operator.'
       WHERE recipient_id = ? AND status IN ('pending', 'retrying')`,
    ).run(recipientId);
    db.prepare("DELETE FROM recipients WHERE id = ?").run(recipientId);
    addEvent(db, {
      switchId: recipient.switch_id,
      type: "recipient.removed",
      detail: { name: recipient.name },
    });
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore.
    }
    log("error", "recipient.delete_failed", {
      recipientId,
      error: error instanceof Error ? error.message : String(error),
    });
    redirect(`${returnTo}?error=recipient-delete`);
  }

  revalidate(recipient.switch_id);
  redirect(returnTo);
}

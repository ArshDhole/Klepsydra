"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "../auth";
import {
  encryptText,
  randomToken,
  sha256,
} from "../crypto";
import {
  addEvent,
  findSwitchByHeartbeat,
  getSwitchRow,
} from "../data";
import { getDb } from "../db";
import { log } from "../log";
import {
  checkInSwitch,
  pauseSwitch,
  queueTestDeliveries,
  resumeSwitch,
  runTick,
  triggerSwitch,
} from "../scheduler";
import type { DeliveryRow } from "../types";
import {
  durationsFromInput,
  firstError,
  formToObject,
  releaseSchema,
  switchSchema,
  type FormState,
} from "../validation";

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

function revalidateSwitch(switchId: string) {
  revalidatePath("/dashboard");
  revalidatePath("/activity");
  revalidatePath(`/switches/${switchId}`);
  revalidatePath("/outbox");
}

export async function createSwitchAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = switchSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const data = parsed.data;
  const { intervalSeconds, graceSeconds } = durationsFromInput(
    data.intervalValue,
    data.intervalUnit,
    data.graceValue,
    data.graceUnit,
  );

  const now = Date.now();
  const id = crypto.randomUUID();
  const heartbeatToken = randomToken(32);
  const releaseToken = randomToken(24);
  const webhookSecret = data.webhookUrl ? randomToken(32) : null;
  const nextCheckInAt = now + intervalSeconds * 1000;
  const deadlineAt = nextCheckInAt + graceSeconds * 1000;

  try {
    db.prepare(
      `INSERT INTO switches
        (id, name, description, state, interval_seconds, grace_seconds,
         last_check_in_at, next_check_in_at, deadline_at, triggered_at,
         reminder_sent_at, heartbeat_hash, heartbeat_enc, webhook_url,
         webhook_secret_enc, release_message_enc, release_hash, release_enc,
         created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
    ).run(
      id,
      data.name,
      data.description ?? "",
      intervalSeconds,
      graceSeconds,
      now,
      nextCheckInAt,
      deadlineAt,
      sha256(heartbeatToken),
      encryptText(heartbeatToken),
      data.webhookUrl ?? "",
      webhookSecret ? encryptText(webhookSecret) : null,
      sha256(releaseToken),
      encryptText(releaseToken),
      now,
      now,
    );

    addEvent(db, {
      switchId: id,
      type: "switch.created",
      detail: {
        intervalSeconds,
        graceSeconds,
        webhook: Boolean(data.webhookUrl),
      },
      now,
    });
  } catch (error) {
    log("error", "switch.create_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not create the watch. Please try again." };
  }

  revalidateSwitch(id);
  redirect(`/switches/${id}?created=1`);
}

export async function updateSwitchAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) return { error: "Missing watch id." };

  const parsed = switchSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const existing = getSwitchRow(db, switchId);
  if (!existing) return { error: "That watch no longer exists." };

  const data = parsed.data;
  const { intervalSeconds, graceSeconds } = durationsFromInput(
    data.intervalValue,
    data.intervalUnit,
    data.graceValue,
    data.graceUnit,
  );

  const now = Date.now();
  const timingChanged =
    intervalSeconds !== existing.interval_seconds ||
    graceSeconds !== existing.grace_seconds;

  let lastCheckInAt = existing.last_check_in_at;
  let nextCheckInAt = existing.next_check_in_at;
  let deadlineAt = existing.deadline_at;
  let scheduleReset = false;

  if (existing.state === "active" && timingChanged) {
    nextCheckInAt = existing.last_check_in_at + intervalSeconds * 1000;
    deadlineAt = nextCheckInAt + graceSeconds * 1000;
    if (deadlineAt <= now) {
      lastCheckInAt = now;
      nextCheckInAt = now + intervalSeconds * 1000;
      deadlineAt = nextCheckInAt + graceSeconds * 1000;
      scheduleReset = true;
    }
  }

  let webhookSecretEnc = existing.webhook_secret_enc;
  if (!data.webhookUrl) {
    webhookSecretEnc = null;
  } else if (!webhookSecretEnc) {
    webhookSecretEnc = encryptText(randomToken(32));
  }

  try {
    db.prepare(
      `UPDATE switches
       SET name = ?, description = ?, interval_seconds = ?, grace_seconds = ?,
           last_check_in_at = ?, next_check_in_at = ?, deadline_at = ?,
           webhook_url = ?, webhook_secret_enc = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      data.name,
      data.description ?? "",
      intervalSeconds,
      graceSeconds,
      lastCheckInAt,
      nextCheckInAt,
      deadlineAt,
      data.webhookUrl ?? "",
      webhookSecretEnc,
      now,
      switchId,
    );

    addEvent(db, {
      switchId,
      type: "switch.updated",
      detail: {
        timingChanged: existing.state === "active" && timingChanged,
        scheduleReset,
        webhookChanged: data.webhookUrl !== existing.webhook_url,
      },
      now,
    });
  } catch (error) {
    log("error", "switch.update_failed", {
      switchId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not save the watch. Please try again." };
  }

  revalidateSwitch(switchId);
  return {
    ok: scheduleReset
      ? "Saved. The shortened schedule would already have passed, so the clock was restarted from now."
      : "Saved.",
  };
}

export async function checkInAction(formData: FormData): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!switchId) redirect(`${returnTo}?error=missing`);

  const db = getDb();
  const result = checkInSwitch(db, switchId, Date.now(), "dashboard");

  if (result.ok) {
    revalidateSwitch(switchId);
    redirect(`${returnTo}?checked=1`);
  }

  if (result.reason === "released") {
    triggerSwitch(db, switchId, Date.now(), { reason: "deadline" });
    await runTick(db);
    revalidateSwitch(switchId);
    redirect(`${returnTo}?released=1`);
  }

  revalidateSwitch(switchId);
  redirect(`${returnTo}?state=${result.reason}`);
}

export async function checkInByTokenAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = formData.get("token");
  if (typeof token !== "string" || token.length < 10) {
    return { error: "This check-in link is not valid." };
  }

  const db = getDb();
  const sw = findSwitchByHeartbeat(db, token);
  if (!sw) {
    return { error: "This check-in link is not valid. It may have been rotated." };
  }

  const result = checkInSwitch(db, sw.id, Date.now(), "link");

  if (result.ok) {
    revalidateSwitch(sw.id);
    redirect(`/checkin/${token}?done=1`);
  }

  if (result.reason === "released") {
    triggerSwitch(db, sw.id, Date.now(), { reason: "deadline" });
    await runTick(db);
    revalidateSwitch(sw.id);
    redirect(`/checkin/${token}?state=released`);
  }

  redirect(`/checkin/${token}?state=${result.reason}`);
}

export async function pauseSwitchAction(formData: FormData): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!switchId) redirect(returnTo);

  const db = getDb();
  pauseSwitch(db, switchId);
  revalidateSwitch(switchId);
  redirect(`${returnTo}?paused=1`);
}

export async function resumeSwitchAction(formData: FormData): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!switchId) redirect(returnTo);

  const db = getDb();
  resumeSwitch(db, switchId);
  revalidateSwitch(switchId);
  redirect(`${returnTo}?resumed=1`);
}

export async function releaseNowAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData);
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (!switchId) return { error: "Missing watch id." };

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) return { error: "That watch no longer exists." };
  if (confirmation !== sw.name) {
    return { error: "Type the watch name exactly to confirm the release." };
  }

  const result = triggerSwitch(db, switchId, Date.now(), {
    reason: "manual",
    allowPaused: true,
  });
  if (!result.ok) {
    return { error: "This watch has already been released." };
  }

  await runTick(db);
  revalidateSwitch(switchId);
  return {
    ok: "Release started. Deliveries are being sent now — check the outbox for results.",
  };
}

export async function testTriggerAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) return { error: "Missing watch id." };

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) return { error: "That watch no longer exists." };

  const result = await queueTestDeliveries(db, switchId, Date.now());
  if (result.error) return { error: result.error };

  revalidateSwitch(switchId);
  return {
    ok: `Queued ${result.queued} test deliver${result.queued === 1 ? "y" : "ies"}. They are marked TEST and do not release the watch. Check the outbox for results.`,
  };
}

export async function deleteSwitchAction(formData: FormData): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) redirect("/dashboard");

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) redirect("/dashboard");

  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (confirmation !== sw.name) {
    redirect(`/switches/${switchId}?error=confirmation`);
  }

  try {
    db.exec("BEGIN IMMEDIATE");
    addEvent(db, {
      switchId: null,
      type: "switch.deleted",
      detail: { name: sw.name, switchId: sw.id },
    });
    db.prepare("DELETE FROM switches WHERE id = ?").run(switchId);
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore.
    }
    log("error", "switch.delete_failed", {
      switchId,
      error: error instanceof Error ? error.message : String(error),
    });
    redirect(`/switches/${switchId}?error=delete`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/activity");
  redirect("/dashboard?deleted=1");
}

export async function rotateHeartbeatAction(formData: FormData): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) redirect("/dashboard");

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) redirect("/dashboard");

  const token = randomToken(32);
  db.prepare(
    `UPDATE switches SET heartbeat_hash = ?, heartbeat_enc = ?, updated_at = ?
     WHERE id = ?`,
  ).run(sha256(token), encryptText(token), Date.now(), switchId);

  addEvent(db, { switchId, type: "switch.heartbeat_rotated" });
  revalidateSwitch(switchId);
  redirect(`/switches/${switchId}?rotated=heartbeat`);
}

export async function rotateWebhookSecretAction(
  formData: FormData,
): Promise<void> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) redirect("/dashboard");

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) redirect("/dashboard");

  const secret = randomToken(32);
  db.prepare(
    `UPDATE switches SET webhook_secret_enc = ?, updated_at = ? WHERE id = ?`,
  ).run(encryptText(secret), Date.now(), switchId);

  addEvent(db, { switchId, type: "switch.webhook_rotated" });
  revalidateSwitch(switchId);
  redirect(`/switches/${switchId}?rotated=webhook`);
}

export async function updateReleaseAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const switchId = idFrom(formData);
  if (!switchId) return { error: "Missing watch id." };

  const parsed = releaseSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const sw = getSwitchRow(db, switchId);
  if (!sw) return { error: "That watch no longer exists." };

  const message = parsed.data.message ?? "";
  let releaseHash = sw.release_hash;
  let releaseEnc = sw.release_enc;

  if (!releaseHash || !releaseEnc) {
    const token = randomToken(24);
    releaseHash = sha256(token);
    releaseEnc = encryptText(token);
  }

  db.prepare(
    `UPDATE switches
     SET release_message_enc = ?, release_hash = ?, release_enc = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    message ? encryptText(message) : null,
    releaseHash,
    releaseEnc,
    Date.now(),
    switchId,
  );

  addEvent(db, {
    switchId,
    type: "switch.release_updated",
    detail: { active: message.length > 0, characters: message.length },
  });

  revalidateSwitch(switchId);
  return {
    ok: message
      ? "Release message saved. The vault link is live, sealed until the watch is released."
      : "Release message cleared. The vault link will stay sealed.",
  };
}

export async function retryDeliveryAction(formData: FormData): Promise<void> {
  await requireOwner();
  const deliveryId = idFrom(formData, "deliveryId");
  const returnTo = safeReturnTo(formData.get("returnTo"), "/dashboard");
  if (!deliveryId) redirect(returnTo);

  const db = getDb();
  const delivery = db
    .prepare("SELECT * FROM deliveries WHERE id = ?")
    .get(deliveryId) as DeliveryRow | undefined;
  if (!delivery) redirect(returnTo);

  db.prepare(
    `UPDATE deliveries
     SET status = 'pending', attempts = 0, next_attempt_at = ?, last_error = NULL
     WHERE id = ?`,
  ).run(Date.now(), deliveryId);

  addEvent(db, {
    switchId: delivery.switch_id,
    type: "delivery.retried",
    detail: { kind: delivery.kind },
  });

  await runTick(db);
  revalidateSwitch(delivery.switch_id);
  redirect(returnTo);
}

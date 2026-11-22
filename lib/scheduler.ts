import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  addEvent,
  getChannelConfig,
  getHeartbeatToken,
  getOwner,
  getReleaseMessage,
  getReleaseToken,
  getWebhookSecret,
  listEnabledChannels,
  listRecipients,
  purgeExpiredSessions,
} from "./data";
import { decryptText, encryptText } from "./crypto";
import { deliverEmail, renderRecipientEmail, renderReminderEmail } from "./email";
import { channelKindLabel } from "./channel-meta";
import {
  buildChannelMessage,
  sendChannel,
  type ChannelMessage,
} from "./channels";
import { getMailConfig, getSiteUrl, getWatchdogUrl, recordWatchdogPing } from "./settings";
import { log } from "./log";
import { getDb } from "./db";
import type {
  ChannelConfig,
  ChannelKind,
  ChannelRow,
  DeliveryKind,
  DeliveryRow,
  OwnerRow,
  SwitchRow,
} from "./types";
import {
  buildWebhookPayload,
  sendWebhook,
  type WebhookPayload,
} from "./webhook";

const RETRY_DELAYS_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
];
const MAX_ATTEMPTS = 5;
const WATCHDOG_INTERVAL_MS = 5 * 60_000;

type StoredEmailPayload = {
  channel: "email";
  to: string;
  subject: string;
  text: string;
  html: string;
  fromName?: string;
  replyTo?: string;
};

type StoredWebhookPayload = {
  channel: "webhook";
  url: string;
  secret: string;
  payload: WebhookPayload;
};

type StoredChannelPayload = {
  channel: "channel";
  channelId: string;
  kind: ChannelKind;
  config: ChannelConfig;
  message: ChannelMessage;
};

type StoredPayload =
  | StoredEmailPayload
  | StoredWebhookPayload
  | StoredChannelPayload;

export type TickResult = {
  skipped: boolean;
  triggered: number;
  reminders: number;
  sent: number;
  failed: number;
  retrying: number;
};

function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback failures; the original error is more useful.
    }
    throw error;
  }
}

function queueDelivery(
  db: DatabaseSync,
  input: {
    switchId: string;
    kind: DeliveryKind;
    recipientId?: string | null;
    channelId?: string | null;
    channelKind?: ChannelKind | null;
    channelLabel?: string | null;
    payload: StoredPayload;
    isTest: boolean;
    now: number;
  },
): void {
  db.prepare(
    `INSERT INTO deliveries
      (id, switch_id, kind, recipient_id, channel_id, channel_kind, channel_label,
       status, attempts, next_attempt_at, last_error, payload_enc, is_test,
       created_at, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, NULL, ?, ?, ?, NULL)`,
  ).run(
    crypto.randomUUID(),
    input.switchId,
    input.kind,
    input.recipientId ?? null,
    input.channelId ?? null,
    input.channelKind ?? null,
    input.channelLabel ?? null,
    input.now,
    encryptText(JSON.stringify(input.payload)),
    input.isTest ? 1 : 0,
    input.now,
  );
}

function channelName(channel: ChannelRow): string {
  return channel.label || channelKindLabel(channel.kind);
}

function queueChannelDelivery(
  db: DatabaseSync,
  input: {
    switchId: string;
    channel: ChannelRow;
    event: "switch.triggered" | "switch.overdue" | "switch.test";
    test: boolean;
    owner: OwnerRow;
    sw: SwitchRow;
    siteUrl: string;
    releaseMessage: string;
    vaultUrl: string | null;
    now: number;
  },
): boolean {
  const config = getChannelConfig(input.channel);
  if (!config) {
    addEvent(db, {
      switchId: input.switchId,
      type: "channel.skipped",
      detail: {
        channelKind: input.channel.kind,
        label: channelName(input.channel),
        reason: "Channel credentials could not be decrypted.",
      },
      now: input.now,
    });
    return false;
  }

  const message = buildChannelMessage({
    event: input.event,
    test: input.test,
    switchName: input.sw.name,
    ownerName: input.owner.name,
    ownerEmail: input.owner.email,
    releaseMessage: input.releaseMessage,
    triggeredAt: input.now,
    timezone: input.owner.timezone,
    siteUrl: input.siteUrl,
    vaultUrl: input.vaultUrl,
  });

  queueDelivery(db, {
    switchId: input.switchId,
    kind: "webhook",
    channelId: input.channel.id,
    channelKind: input.channel.kind,
    channelLabel: channelName(input.channel),
    isTest: input.test,
    now: input.now,
    payload: {
      channel: "channel",
      channelId: input.channel.id,
      kind: input.channel.kind,
      config,
      message,
    },
  });
  return true;
}

function cancelPendingDeliveries(
  db: DatabaseSync,
  switchId: string,
): void {
  db.prepare(
    `UPDATE deliveries
     SET status = 'cancelled', last_error = 'Cancelled because the switch was checked in or released.'
     WHERE switch_id = ? AND status IN ('pending', 'retrying')`,
  ).run(switchId);
}

/* ------------------------------------------------------------------ */
/* Check-in, pause, resume, trigger                                    */
/* ------------------------------------------------------------------ */

export type CheckInResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "paused" | "triggered" | "released" };

export function checkInSwitch(
  db: DatabaseSync,
  switchId: string,
  now = Date.now(),
  source: "dashboard" | "link" | "api" = "dashboard",
): CheckInResult {
  return transaction(db, () => {
    const existing = db
      .prepare("SELECT * FROM switches WHERE id = ?")
      .get(switchId) as SwitchRow | undefined;

    if (!existing) return { ok: false, reason: "not_found" };
    if (existing.state === "triggered") {
      return { ok: false, reason: "triggered" };
    }
    if (existing.state === "paused") {
      return { ok: false, reason: "paused" };
    }

    if (now >= existing.deadline_at) {
      // The deadline has passed but the scheduler has not run yet. Do not let
      // a late check-in cancel a release that is already due.
      return { ok: false, reason: "released" };
    }

    const nextCheckInAt = now + existing.interval_seconds * 1000;
    const deadlineAt = nextCheckInAt + existing.grace_seconds * 1000;

    const result = db
      .prepare(
        `UPDATE switches
         SET last_check_in_at = ?, next_check_in_at = ?, deadline_at = ?,
             reminder_sent_at = NULL, updated_at = ?
         WHERE id = ? AND state = 'active' AND deadline_at > ?`,
      )
      .run(now, nextCheckInAt, deadlineAt, now, switchId, now);

    if (result.changes === 0) {
      const latest = db
        .prepare("SELECT state FROM switches WHERE id = ?")
        .get(switchId) as { state: string } | undefined;
      return {
        ok: false,
        reason:
          latest?.state === "triggered"
            ? "triggered"
            : latest?.state === "paused"
              ? "paused"
              : "released",
      };
    }

    cancelPendingDeliveries(db, switchId);

    addEvent(db, {
      switchId,
      type:
        source === "dashboard"
          ? "switch.checked_in"
          : "switch.checked_in_token",
      detail: { source, wasOverdue: now >= existing.next_check_in_at },
      now,
    });

    return { ok: true };
  });
}

export function pauseSwitch(
  db: DatabaseSync,
  switchId: string,
  now = Date.now(),
): boolean {
  return transaction(db, () => {
    const result = db
      .prepare(
        `UPDATE switches SET state = 'paused', updated_at = ?
         WHERE id = ? AND state = 'active'`,
      )
      .run(now, switchId);
    if (result.changes === 0) return false;
    cancelPendingDeliveries(db, switchId);
    addEvent(db, { switchId, type: "switch.paused", now });
    return true;
  });
}

export function resumeSwitch(
  db: DatabaseSync,
  switchId: string,
  now = Date.now(),
): boolean {
  return transaction(db, () => {
    const sw = db
      .prepare("SELECT * FROM switches WHERE id = ?")
      .get(switchId) as SwitchRow | undefined;
    if (!sw || sw.state !== "paused") return false;

    const nextCheckInAt = now + sw.interval_seconds * 1000;
    const deadlineAt = nextCheckInAt + sw.grace_seconds * 1000;

    db.prepare(
      `UPDATE switches
       SET state = 'active', last_check_in_at = ?, next_check_in_at = ?,
           deadline_at = ?, reminder_sent_at = NULL, updated_at = ?
       WHERE id = ? AND state = 'paused'`,
    ).run(now, nextCheckInAt, deadlineAt, now, switchId);

    addEvent(db, { switchId, type: "switch.resumed", now });
    return true;
  });
}

export type TriggerResult = {
  ok: boolean;
  alreadyTriggered: boolean;
};

export function triggerSwitch(
  db: DatabaseSync,
  switchId: string,
  now = Date.now(),
  options: { reason: "deadline" | "manual"; allowPaused?: boolean } = {
    reason: "deadline",
  },
): TriggerResult {
  return transaction(db, () => {
    const allowedStates = options.allowPaused
      ? "('active', 'paused')"
      : "('active')";

    const result = db
      .prepare(
        `UPDATE switches SET state = 'triggered', triggered_at = ?, updated_at = ?
         WHERE id = ? AND state IN ${allowedStates}`,
      )
      .run(now, now, switchId);

    if (result.changes === 0) {
      return { ok: false, alreadyTriggered: true };
    }

    cancelPendingDeliveries(db, switchId);

    const sw = db
      .prepare("SELECT * FROM switches WHERE id = ?")
      .get(switchId) as SwitchRow;
    const owner = getOwner(db);
    const siteUrl = getSiteUrl(db);

    if (!owner) {
      addEvent(db, {
        switchId,
        type: "switch.triggered",
        detail: { reason: options.reason, warning: "No owner row found." },
        now,
      });
      return { ok: true, alreadyTriggered: false };
    }

    const mail = getMailConfig(db, owner);
    const recipients = listRecipients(db, switchId);

    for (const recipient of recipients) {
      const message =
        recipient.message ||
        "[This message could not be decrypted by this Klepsydra instance. The operator may have changed APP_SECRET.]";
      const rendered = renderRecipientEmail({
        ownerName: owner.name,
        ownerEmail: owner.email,
        switchName: sw.name,
        recipientName: recipient.name,
        message,
        triggeredAt: now,
        timezone: owner.timezone,
        isTest: false,
      });
      queueDelivery(db, {
        switchId,
        kind: "recipient_email",
        recipientId: recipient.id,
        isTest: false,
        now,
        payload: {
          channel: "email",
          to: recipient.email,
          ...rendered,
          fromName: `${owner.name} via Klepsydra`,
          replyTo: owner.email,
        },
      });
    }

    if (sw.webhook_url) {
      const secret = getWebhookSecret(sw);
      if (secret) {
        queueDelivery(db, {
          switchId,
          kind: "webhook",
          isTest: false,
          now,
          payload: {
            channel: "webhook",
            url: sw.webhook_url,
            secret,
            payload: buildWebhookPayload({
              event: "switch.triggered",
              test: false,
              switch: sw,
              now,
            }),
          },
        });
      }
    }

    const releaseMessage = getReleaseMessage(sw) ?? "";
    const releaseToken = getReleaseToken(sw);
    const vaultUrl = releaseToken ? `${siteUrl}/release/${releaseToken}` : null;
    const channels = listEnabledChannels(db, switchId);
    let channelsQueued = 0;

    for (const channel of channels) {
      if (
        queueChannelDelivery(db, {
          switchId,
          channel,
          event: "switch.triggered",
          test: false,
          owner,
          sw,
          siteUrl,
          releaseMessage,
          vaultUrl,
          now,
        })
      ) {
        channelsQueued += 1;
      }
    }

    addEvent(db, {
      switchId,
      type: "switch.triggered",
      detail: {
        reason: options.reason,
        recipients: recipients.length,
        webhook: Boolean(sw.webhook_url),
        channels: channelsQueued,
        mailConfigured: mail.configured,
        siteUrl,
      },
      now,
    });

    return { ok: true, alreadyTriggered: false };
  });
}

/* ------------------------------------------------------------------ */
/* Reminders                                                           */
/* ------------------------------------------------------------------ */

function queueReminder(db: DatabaseSync, sw: SwitchRow, now: number): boolean {
  return transaction(db, () => {
    const claimed = db
      .prepare(
        `UPDATE switches SET reminder_sent_at = ?
         WHERE id = ? AND state = 'active' AND reminder_sent_at IS NULL
           AND next_check_in_at <= ? AND deadline_at > ?`,
      )
      .run(now, sw.id, now, now);

    if (claimed.changes === 0) return false;

    const owner = getOwner(db);
    if (!owner) return false;

    const mail = getMailConfig(db, owner);
    const siteUrl = getSiteUrl(db);
    const token = getHeartbeatToken(sw);

    if (!token) {
      addEvent(db, {
        switchId: sw.id,
        type: "reminder.skipped",
        detail: { reason: "Heartbeat token could not be decrypted." },
        now,
      });
      return false;
    }

    const rendered = renderReminderEmail({
      ownerName: owner.name,
      switchName: sw.name,
      graceSeconds: sw.grace_seconds,
      nextCheckInAt: sw.next_check_in_at,
      deadlineAt: sw.deadline_at,
      timezone: owner.timezone,
      checkinUrl: `${siteUrl}/checkin/${token}`,
    });

    queueDelivery(db, {
      switchId: sw.id,
      kind: "owner_reminder",
      isTest: false,
      now,
      payload: {
        channel: "email",
        to: owner.email,
        ...rendered,
        fromName: "Klepsydra",
      },
    });

    if (sw.webhook_url) {
      const secret = getWebhookSecret(sw);
      if (secret) {
        queueDelivery(db, {
          switchId: sw.id,
          kind: "webhook",
          isTest: false,
          now,
          payload: {
            channel: "webhook",
            url: sw.webhook_url,
            secret,
            payload: buildWebhookPayload({
              event: "switch.overdue",
              test: false,
              switch: sw,
              now,
            }),
          },
        });
      }
    }

    const releaseMessage = getReleaseMessage(sw) ?? "";
    const releaseToken = getReleaseToken(sw);
    const vaultUrl = releaseToken ? `${siteUrl}/release/${releaseToken}` : null;
    const channels = listEnabledChannels(db, sw.id).filter(
      (channel) => channel.notify_on_overdue === 1,
    );
    let channelsQueued = 0;

    for (const channel of channels) {
      if (
        queueChannelDelivery(db, {
          switchId: sw.id,
          channel,
          event: "switch.overdue",
          test: false,
          owner,
          sw,
          siteUrl,
          releaseMessage,
          vaultUrl,
          now,
        })
      ) {
        channelsQueued += 1;
      }
    }

    addEvent(db, {
      switchId: sw.id,
      type: "reminder.queued",
      detail: {
        deadlineAt: sw.deadline_at,
        mailConfigured: mail.configured,
        webhook: Boolean(sw.webhook_url),
        channels: channelsQueued,
      },
      now,
    });

    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Delivery worker                                                     */
/* ------------------------------------------------------------------ */

function parseStoredPayload(value: string | null): StoredPayload | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as StoredPayload;
    if (
      parsed.channel === "email" ||
      parsed.channel === "webhook" ||
      parsed.channel === "channel"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function attemptDelivery(
  db: DatabaseSync,
  delivery: DeliveryRow,
  now: number,
): Promise<"sent" | "retrying" | "failed"> {
  const owner = getOwner(db);
  if (!owner) {
    db.prepare(
      `UPDATE deliveries SET status = 'failed', last_error = ?
       WHERE id = ?`,
    ).run("No owner is configured.", delivery.id);
    return "failed";
  }

  let decoded: StoredPayload | null = null;
  try {
    decoded = parseStoredPayload(
      delivery.payload_enc ? decryptText(delivery.payload_enc) : null,
    );
  } catch (error) {
    db.prepare(
      `UPDATE deliveries SET status = 'failed', last_error = ?
       WHERE id = ?`,
    ).run(
      error instanceof Error ? error.message : "Could not decrypt payload.",
      delivery.id,
    );
    addEvent(db, {
      switchId: delivery.switch_id,
      type: "delivery.failed",
      detail: {
        kind: delivery.kind,
        reason: "payload_decrypt_failed",
      },
      now,
    });
    return "failed";
  }

  if (!decoded) {
    db.prepare(
      `UPDATE deliveries SET status = 'failed', last_error = 'Delivery payload was empty or invalid.'
       WHERE id = ?`,
    ).run(delivery.id);
    return "failed";
  }

  let ok = false;
  let error: string | null = null;
  let permanent = false;

  if (decoded.channel === "email") {
    const mail = getMailConfig(db, owner);
    const result = await deliverEmail(db, mail, {
      to: decoded.to,
      subject: decoded.subject,
      text: decoded.text,
      html: decoded.html,
      isTest: delivery.is_test === 1,
      deliveryId: delivery.id,
      fromName: decoded.fromName,
      replyTo: decoded.replyTo,
    });
    ok = result.ok;
    error = result.error;
    if (!ok && error === "SMTP is not configured.") permanent = true;
  } else if (decoded.channel === "webhook") {
    const result = await sendWebhook({
      url: decoded.url,
      secret: decoded.secret,
      payload: decoded.payload,
      deliveryId: delivery.id,
    });
    ok = result.ok;
    error = result.error;
  } else {
    const result = await sendChannel({
      kind: decoded.kind,
      config: decoded.config,
      message: decoded.message,
    });
    ok = result.ok;
    error = result.error;
    permanent = result.permanent;
  }

  if (ok) {
    db.prepare(
      `UPDATE deliveries SET status = 'sent', sent_at = ?, last_error = NULL
       WHERE id = ?`,
    ).run(now, delivery.id);
    return "sent";
  }

  const attempts = delivery.attempts;
  if (permanent || attempts >= MAX_ATTEMPTS) {
    db.prepare(
      `UPDATE deliveries SET status = 'failed', last_error = ?
       WHERE id = ?`,
    ).run(error ?? "Delivery failed.", delivery.id);
    addEvent(db, {
      switchId: delivery.switch_id,
      type: "delivery.failed",
      detail: {
        kind: delivery.kind,
        attempts,
        error: (error ?? "Unknown error").slice(0, 500),
        isTest: delivery.is_test === 1,
      },
      now,
    });
    return "failed";
  }

  const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
  db.prepare(
    `UPDATE deliveries SET status = 'retrying', last_error = ?, next_attempt_at = ?
     WHERE id = ?`,
  ).run(error ?? "Delivery failed.", now + delay, delivery.id);
  return "retrying";
}

async function processDeliveries(
  db: DatabaseSync,
  now: number,
): Promise<{ sent: number; failed: number; retrying: number }> {
  const due = db
    .prepare(
      `SELECT * FROM deliveries
       WHERE status IN ('pending', 'retrying')
         AND next_attempt_at <= ?
         AND attempts < ?
       ORDER BY created_at ASC
       LIMIT 25`,
    )
    .all(now, MAX_ATTEMPTS) as unknown as DeliveryRow[];

  let sent = 0;
  let failed = 0;
  let retrying = 0;

  for (const delivery of due) {
    const claim = db
      .prepare(
        `UPDATE deliveries SET status = 'sending', attempts = attempts + 1
         WHERE id = ? AND status IN ('pending', 'retrying')`,
      )
      .run(delivery.id);

    if (claim.changes === 0) continue;

    const claimed = {
      ...delivery,
      attempts: delivery.attempts + 1,
    };

    try {
      const result = await attemptDelivery(db, claimed, now);
      if (result === "sent") sent += 1;
      else if (result === "failed") failed += 1;
      else retrying += 1;
    } catch (error) {
      log("error", "delivery.worker_error", {
        deliveryId: delivery.id,
        switchId: delivery.switch_id,
        error: error instanceof Error ? error.message : String(error),
      });
      db.prepare(
        `UPDATE deliveries SET status = 'retrying', last_error = ?, next_attempt_at = ?
         WHERE id = ?`,
      ).run(
        error instanceof Error ? error.message : "Unexpected delivery error.",
        now + RETRY_DELAYS_MS[0],
        delivery.id,
      );
      retrying += 1;
    }
  }

  return { sent, failed, retrying };
}

/* ------------------------------------------------------------------ */
/* Watchdog                                                            */
/* ------------------------------------------------------------------ */

async function pingWatchdog(db: DatabaseSync, now: number): Promise<void> {
  const url = getWatchdogUrl(db);
  if (!url) return;

  const lastPingRow = db
    .prepare("SELECT value FROM settings WHERE key = 'watchdog_last_ping_at'")
    .get() as { value: string } | undefined;
  const lastPing = Number(lastPingRow?.value ?? 0);
  if (now - lastPing < WATCHDOG_INTERVAL_MS) return;

  let error: string | null = null;
  try {
    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(5_000),
      headers: { "user-agent": "Klepsydra-Watchdog/0.1" },
    });
    if (!response.ok) error = `HTTP ${response.status}`;
    await response.body?.cancel().catch(() => undefined);
  } catch (fetchError) {
    error = fetchError instanceof Error ? fetchError.message : String(fetchError);
  }

  recordWatchdogPing(db, now, error);
  if (error) {
    addEvent(db, {
      switchId: null,
      type: "watchdog.failed",
      detail: { error: error.slice(0, 300) },
      now,
    });
  }
}

/* ------------------------------------------------------------------ */
/* Tick                                                                */
/* ------------------------------------------------------------------ */

const globalForTick = globalThis as unknown as {
  __klepsydraTickRunning?: boolean;
};

export async function runTick(
  db: DatabaseSync = getDb(),
  now = Date.now(),
): Promise<TickResult> {
  if (globalForTick.__klepsydraTickRunning) {
    return {
      skipped: true,
      triggered: 0,
      reminders: 0,
      sent: 0,
      failed: 0,
      retrying: 0,
    };
  }

  globalForTick.__klepsydraTickRunning = true;
  let triggered = 0;
  let reminders = 0;

  try {
    purgeExpiredSessions(db, now);

    const active = db
      .prepare("SELECT * FROM switches WHERE state = 'active'")
      .all() as unknown as SwitchRow[];

    for (const sw of active) {
      if (now >= sw.deadline_at) {
        const result = triggerSwitch(db, sw.id, now, { reason: "deadline" });
        if (result.ok) triggered += 1;
      } else if (now >= sw.next_check_in_at) {
        if (queueReminder(db, sw, now)) reminders += 1;
      }
    }

    const deliveries = await processDeliveries(db, now);
    await pingWatchdog(db, now);

    if (triggered || reminders || deliveries.sent || deliveries.failed) {
      log("info", "scheduler.tick", {
        triggered,
        reminders,
        ...deliveries,
      });
    }

    return {
      skipped: false,
      triggered,
      reminders,
      ...deliveries,
    };
  } finally {
    globalForTick.__klepsydraTickRunning = false;
  }
}

export async function queueTestDeliveries(
  db: DatabaseSync,
  switchId: string,
  now = Date.now(),
): Promise<{ queued: number; error?: string }> {
  const sw = db
    .prepare("SELECT * FROM switches WHERE id = ?")
    .get(switchId) as SwitchRow | undefined;
  if (!sw) return { queued: 0, error: "Switch not found." };

  const owner = getOwner(db);
  if (!owner) return { queued: 0, error: "Owner is not configured." };

  const recipients = listRecipients(db, switchId);
  let queued = 0;

  transaction(db, () => {
    for (const recipient of recipients) {
      const message =
        recipient.message ||
        "[This message could not be decrypted by this Klepsydra instance. The operator may have changed APP_SECRET.]";
      const rendered = renderRecipientEmail({
        ownerName: owner.name,
        ownerEmail: owner.email,
        switchName: sw.name,
        recipientName: recipient.name,
        message,
        triggeredAt: now,
        timezone: owner.timezone,
        isTest: true,
      });
      queueDelivery(db, {
        switchId,
        kind: "recipient_email",
        recipientId: recipient.id,
        isTest: true,
        now,
        payload: {
          channel: "email",
          to: recipient.email,
          ...rendered,
          fromName: `${owner.name} via Klepsydra`,
          replyTo: owner.email,
        },
      });
      queued += 1;
    }

    if (sw.webhook_url) {
      const secret = getWebhookSecret(sw);
      if (secret) {
        queueDelivery(db, {
          switchId,
          kind: "webhook",
          isTest: true,
          now,
          payload: {
            channel: "webhook",
            url: sw.webhook_url,
            secret,
            payload: buildWebhookPayload({
              event: "switch.test",
              test: true,
              switch: sw,
              now,
            }),
          },
        });
        queued += 1;
      }
    }

    const siteUrl = getSiteUrl(db);
    const releaseMessage = getReleaseMessage(sw) ?? "";
    const releaseToken = getReleaseToken(sw);
    const vaultUrl = releaseToken ? `${siteUrl}/release/${releaseToken}` : null;
    const channels = listEnabledChannels(db, switchId);

    for (const channel of channels) {
      if (
        queueChannelDelivery(db, {
          switchId,
          channel,
          event: "switch.test",
          test: true,
          owner,
          sw,
          siteUrl,
          releaseMessage,
          vaultUrl,
          now,
        })
      ) {
        queued += 1;
      }
    }

    if (queued > 0) {
      addEvent(db, {
        switchId,
        type: "test.queued",
        detail: { deliveries: queued, channels: channels.length },
        now,
      });
    }
  });

  if (queued === 0) {
    return {
      queued: 0,
      error: "Add a recipient, webhook, or channel before sending a test.",
    };
  }

  await runTick(db, now);
  return { queued };
}

/* ------------------------------------------------------------------ */
/* Background loop                                                     */
/* ------------------------------------------------------------------ */

type SchedulerState = {
  timer: ReturnType<typeof setInterval> | null;
  startedAt: number;
  lastTickAt: number | null;
  lastError: string | null;
  running: boolean;
};

const globalForScheduler = globalThis as unknown as {
  __klepsydraScheduler?: SchedulerState;
};

export function getSchedulerHealth(): {
  running: boolean;
  startedAt: number | null;
  lastTickAt: number | null;
  lastError: string | null;
} {
  const state = globalForScheduler.__klepsydraScheduler;
  return {
    running: Boolean(state?.timer),
    startedAt: state?.startedAt ?? null,
    lastTickAt: state?.lastTickAt ?? null,
    lastError: state?.lastError ?? null,
  };
}

export function startScheduler(): void {
  if (globalForScheduler.__klepsydraScheduler) return;

  const state: SchedulerState = {
    timer: null,
    startedAt: Date.now(),
    lastTickAt: null,
    lastError: null,
    running: false,
  };
  globalForScheduler.__klepsydraScheduler = state;

  const tick = async () => {
    if (state.running) return;
    state.running = true;
    try {
      await runTick(getDb());
      state.lastTickAt = Date.now();
      state.lastError = null;
    } catch (error) {
      state.lastError =
        error instanceof Error ? error.message : String(error);
      log("error", "scheduler.tick_failed", { error: state.lastError });
    } finally {
      state.running = false;
    }
  };

  state.timer = setInterval(tick, 15_000);
  setTimeout(tick, 2_000);

  const stop = () => {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
    log("info", "scheduler.stopped");
  };

  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);

  log("info", "scheduler.started", { intervalMs: 15_000 });
}

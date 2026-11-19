import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { channelTarget } from "./channels";
import { decryptText, hashToken } from "./crypto";
import type {
  ChannelConfig,
  ChannelRow,
  ChannelView,
  DeliveryRow,
  DeliveryView,
  EmailRow,
  EmailView,
  EventRow,
  EventView,
  OwnerRow,
  RecipientRow,
  RecipientView,
  SwitchRow,
  SwitchSummary,
} from "./types";

function tryDecrypt(value: string | null): string | null {
  if (!value) return null;
  try {
    return decryptText(value);
  } catch {
    return null;
  }
}

export function getOwner(db: DatabaseSync): OwnerRow | undefined {
  return db.prepare("SELECT * FROM owner WHERE id = 1").get() as
    | OwnerRow
    | undefined;
}

export function isSetupComplete(db: DatabaseSync): boolean {
  return Boolean(getOwner(db));
}

export function listSwitches(db: DatabaseSync): SwitchSummary[] {
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM recipients r WHERE r.switch_id = s.id) AS recipient_count,
        (SELECT COUNT(*) FROM channels c WHERE c.switch_id = s.id AND c.enabled = 1) AS channel_count
       FROM switches s
       ORDER BY
         CASE s.state WHEN 'triggered' THEN 2 WHEN 'paused' THEN 3 ELSE 1 END,
         s.deadline_at ASC`,
    )
    .all() as unknown as Array<
    SwitchRow & { recipient_count: number; channel_count: number }
  >;

  return rows.map(toSwitchSummary);
}

export function getSwitchRow(
  db: DatabaseSync,
  id: string,
): SwitchRow | undefined {
  return db.prepare("SELECT * FROM switches WHERE id = ?").get(id) as
    | SwitchRow
    | undefined;
}

export function getSwitchSummary(
  db: DatabaseSync,
  id: string,
): SwitchSummary | undefined {
  const row = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM recipients r WHERE r.switch_id = s.id) AS recipient_count,
        (SELECT COUNT(*) FROM channels c WHERE c.switch_id = s.id AND c.enabled = 1) AS channel_count
       FROM switches s WHERE s.id = ?`,
    )
    .get(id) as unknown as
    | (SwitchRow & { recipient_count: number; channel_count: number })
    | undefined;
  return row ? toSwitchSummary(row) : undefined;
}

export function findSwitchByHeartbeat(
  db: DatabaseSync,
  token: string,
): SwitchRow | undefined {
  return db
    .prepare("SELECT * FROM switches WHERE heartbeat_hash = ?")
    .get(hashToken(token)) as SwitchRow | undefined;
}

export function findSwitchByRelease(
  db: DatabaseSync,
  token: string,
): SwitchRow | undefined {
  return db
    .prepare("SELECT * FROM switches WHERE release_hash = ?")
    .get(hashToken(token)) as SwitchRow | undefined;
}

export function listRecipients(
  db: DatabaseSync,
  switchId: string,
): RecipientView[] {
  const rows = db
    .prepare(
      "SELECT * FROM recipients WHERE switch_id = ? ORDER BY created_at ASC",
    )
    .all(switchId) as unknown as RecipientRow[];
  return rows.map((row) => ({
    id: row.id,
    switchId: row.switch_id,
    name: row.name,
    email: row.email,
    message: tryDecrypt(row.message_enc) ?? "",
    createdAt: row.created_at,
  }));
}

export function getRecipientRow(
  db: DatabaseSync,
  id: string,
): RecipientRow | undefined {
  return db.prepare("SELECT * FROM recipients WHERE id = ?").get(id) as
    | RecipientRow
    | undefined;
}

export function listChannels(
  db: DatabaseSync,
  switchId: string,
): ChannelView[] {
  const rows = db
    .prepare(
      "SELECT * FROM channels WHERE switch_id = ? ORDER BY created_at ASC",
    )
    .all(switchId) as unknown as ChannelRow[];
  return rows.map(toChannelView);
}

export function listChannelRows(
  db: DatabaseSync,
  switchId: string,
): ChannelRow[] {
  return db
    .prepare("SELECT * FROM channels WHERE switch_id = ? ORDER BY created_at ASC")
    .all(switchId) as unknown as ChannelRow[];
}

export function listEnabledChannels(
  db: DatabaseSync,
  switchId: string,
): ChannelRow[] {
  return db
    .prepare(
      "SELECT * FROM channels WHERE switch_id = ? AND enabled = 1 ORDER BY created_at ASC",
    )
    .all(switchId) as unknown as ChannelRow[];
}

export function getChannelRow(
  db: DatabaseSync,
  id: string,
): ChannelRow | undefined {
  return db.prepare("SELECT * FROM channels WHERE id = ?").get(id) as
    | ChannelRow
    | undefined;
}

export function getChannelConfig(row: ChannelRow): ChannelConfig | null {
  const decoded = tryDecrypt(row.config_enc);
  if (!decoded) return null;
  try {
    return JSON.parse(decoded) as ChannelConfig;
  } catch {
    return null;
  }
}

export function listDeliveries(
  db: DatabaseSync,
  switchId: string,
  limit = 40,
): DeliveryView[] {
  const rows = db
    .prepare(
      "SELECT * FROM deliveries WHERE switch_id = ? ORDER BY created_at DESC LIMIT ?",
    )
    .all(switchId, limit) as unknown as DeliveryRow[];
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    channelKind: row.channel_kind,
    channelLabel: row.channel_label,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at,
    lastError: row.last_error,
    isTest: row.is_test === 1,
    createdAt: row.created_at,
    sentAt: row.sent_at,
  }));
}

export function listRecentEvents(db: DatabaseSync, limit = 60): EventView[] {
  const rows = db
    .prepare(
      `SELECT e.*, s.name AS switch_name
       FROM events e
       LEFT JOIN switches s ON s.id = e.switch_id
       ORDER BY e.created_at DESC
       LIMIT ?`,
    )
    .all(limit) as unknown as Array<EventRow & { switch_name: string | null }>;
  return rows.map(toEventView);
}

export function listSwitchEvents(
  db: DatabaseSync,
  switchId: string,
  limit = 40,
): EventView[] {
  const rows = db
    .prepare(
      `SELECT e.*, s.name AS switch_name
       FROM events e
       LEFT JOIN switches s ON s.id = e.switch_id
       WHERE e.switch_id = ?
       ORDER BY e.created_at DESC
       LIMIT ?`,
    )
    .all(switchId, limit) as unknown as Array<
    EventRow & { switch_name: string | null }
  >;
  return rows.map(toEventView);
}

export function listEmails(db: DatabaseSync, limit = 100): EmailView[] {
  const rows = db
    .prepare("SELECT * FROM emails ORDER BY created_at DESC LIMIT ?")
    .all(limit) as unknown as EmailRow[];
  return rows.map((row) => ({
    id: row.id,
    to: row.to_address,
    subject: row.subject,
    body: tryDecrypt(row.body_enc) ?? "[Unable to decrypt with this APP_SECRET]",
    status: row.status,
    error: row.error,
    isTest: row.is_test === 1,
    createdAt: row.created_at,
  }));
}

export function getHeartbeatToken(sw: SwitchRow): string | null {
  return tryDecrypt(sw.heartbeat_enc);
}

export function getReleaseToken(sw: SwitchRow): string | null {
  return tryDecrypt(sw.release_enc);
}

export function getWebhookSecret(sw: SwitchRow): string | null {
  return tryDecrypt(sw.webhook_secret_enc);
}

export function getReleaseMessage(sw: SwitchRow): string | null {
  return tryDecrypt(sw.release_message_enc);
}

export function getRecipientMessage(recipient: RecipientRow): string | null {
  return tryDecrypt(recipient.message_enc);
}

export function addEvent(
  db: DatabaseSync,
  input: {
    switchId: string | null;
    type: string;
    detail?: Record<string, unknown>;
    now?: number;
  },
): void {
  db.prepare(
    "INSERT INTO events (id, switch_id, type, detail, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(
    crypto.randomUUID(),
    input.switchId,
    input.type,
    JSON.stringify(input.detail ?? {}),
    input.now ?? Date.now(),
  );
}

export function getSetting(db: DatabaseSync, key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(db: DatabaseSync, key: string, value: string) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

export function deleteSetting(db: DatabaseSync, key: string) {
  db.prepare("DELETE FROM settings WHERE key = ?").run(key);
}

export function getDashboardStats(db: DatabaseSync) {
  const row = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM switches) AS total,
        (SELECT COUNT(*) FROM switches WHERE state = 'active') AS active,
        (SELECT COUNT(*) FROM switches WHERE state = 'triggered') AS triggered,
        (SELECT COUNT(*) FROM recipients) AS recipients,
        (SELECT COUNT(*) FROM channels WHERE enabled = 1) AS channels,
        (SELECT COUNT(*) FROM deliveries WHERE status IN ('pending', 'retrying', 'failed')) AS pending_deliveries`,
    )
    .get() as
    | {
        total: number;
        active: number;
        triggered: number;
        recipients: number;
        channels: number;
        pending_deliveries: number;
      }
    | undefined;

  return (
    row ?? {
      total: 0,
      active: 0,
      triggered: 0,
      recipients: 0,
      channels: 0,
      pending_deliveries: 0,
    }
  );
}

export function purgeExpiredSessions(db: DatabaseSync, now = Date.now()) {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
}

function toChannelView(row: ChannelRow): ChannelView {
  const config = getChannelConfig(row);
  return {
    id: row.id,
    switchId: row.switch_id,
    kind: row.kind,
    label: row.label,
    target: config
      ? channelTarget(row.kind, config)
      : "credentials could not be decrypted",
    enabled: row.enabled === 1,
    notifyOnOverdue: row.notify_on_overdue === 1,
    createdAt: row.created_at,
  };
}

function toSwitchSummary(
  row: SwitchRow & { recipient_count: number; channel_count: number },
): SwitchSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    state: row.state,
    intervalSeconds: row.interval_seconds,
    graceSeconds: row.grace_seconds,
    lastCheckInAt: row.last_check_in_at,
    nextCheckInAt: row.next_check_in_at,
    deadlineAt: row.deadline_at,
    triggeredAt: row.triggered_at,
    reminderSentAt: row.reminder_sent_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    recipientCount: row.recipient_count,
    channelCount: row.channel_count,
    hasWebhook: row.webhook_url !== "",
    hasReleaseMessage: Boolean(row.release_message_enc),
  };
}

function toEventView(
  row: EventRow & { switch_name: string | null },
): EventView {
  let detail: Record<string, unknown> = {};
  try {
    detail = JSON.parse(row.detail) as Record<string, unknown>;
  } catch {
    detail = {};
  }
  return {
    id: row.id,
    switchId: row.switch_id,
    switchName: row.switch_name,
    type: row.type,
    detail,
    createdAt: row.created_at,
  };
}

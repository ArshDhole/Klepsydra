import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import {
  getChannelConfig,
  getHeartbeatToken,
  getOwner,
  getReleaseMessage,
  getReleaseToken,
  getSetting,
  getWebhookSecret,
  listChannelRows,
  listEmails,
  listRecipients,
} from "@/lib/data";
import { getDb } from "@/lib/db";
import type { EventRow, SwitchRow } from "@/lib/types";
import { VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const owner = await requireOwnerApi(db);
  if (!owner) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const fullOwner = getOwner(db);
  const switches = db
    .prepare("SELECT * FROM switches ORDER BY created_at ASC")
    .all() as unknown as SwitchRow[];
  const events = db
    .prepare("SELECT * FROM events ORDER BY created_at ASC")
    .all() as unknown as EventRow[];

  const payload = {
    format: "klepsydra-export",
    version: 1,
    appVersion: VERSION,
    exportedAt: new Date().toISOString(),
    warning:
      "This export contains decrypted messages and live secrets (heartbeat tokens, release links, webhook secrets). Store it somewhere safe.",
    owner: fullOwner
      ? {
          name: fullOwner.name,
          email: fullOwner.email,
          timezone: fullOwner.timezone,
          createdAt: fullOwner.created_at,
        }
      : null,
    settings: {
      siteUrl: getSetting(db, "site_url"),
      watchdogUrl: getSetting(db, "watchdog_url"),
      smtpHost: getSetting(db, "smtp_host"),
      smtpPort: getSetting(db, "smtp_port"),
      smtpSecure: getSetting(db, "smtp_secure"),
      smtpUser: getSetting(db, "smtp_user"),
      smtpFrom: getSetting(db, "smtp_from"),
    },
    switches: switches.map((sw) => ({
      id: sw.id,
      name: sw.name,
      description: sw.description,
      state: sw.state,
      intervalSeconds: sw.interval_seconds,
      graceSeconds: sw.grace_seconds,
      lastCheckInAt: sw.last_check_in_at,
      nextCheckInAt: sw.next_check_in_at,
      deadlineAt: sw.deadline_at,
      triggeredAt: sw.triggered_at,
      reminderSentAt: sw.reminder_sent_at,
      webhookUrl: sw.webhook_url,
      heartbeatToken: getHeartbeatToken(sw),
      webhookSecret: getWebhookSecret(sw),
      releaseToken: getReleaseToken(sw),
      releaseMessage: getReleaseMessage(sw),
      recipients: listRecipients(db, sw.id),
      channels: listChannelRows(db, sw.id).map((channel) => ({
        id: channel.id,
        kind: channel.kind,
        label: channel.label,
        enabled: channel.enabled === 1,
        notifyOnOverdue: channel.notify_on_overdue === 1,
        config: getChannelConfig(channel),
        createdAt: channel.created_at,
        updatedAt: channel.updated_at,
      })),
      createdAt: sw.created_at,
      updatedAt: sw.updated_at,
    })),
    events,
    outbox: listEmails(db, 1000),
  };

  const date = new Date().toISOString().slice(0, 10);
  return NextResponse.json(payload, {
    headers: {
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="klepsydra-export-${date}.json"`,
    },
  });
}

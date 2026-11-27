import type { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "./db";
import { encryptText, hashToken } from "./crypto";
import { runTick, triggerSwitch } from "./scheduler";
import type { ChannelConfig, ChannelKind, DeliveryRow } from "./types";

const NOW = Date.UTC(2026, 10, 15, 12, 0, 0);
const SWITCH_ID = "11111111-1111-4111-8111-111111111111";
const CHANNEL_ID = "22222222-2222-4222-8222-222222222222";

let db: DatabaseSync | null = null;

function seed(input: {
  nextCheckInAt?: number;
  deadlineAt?: number;
  kind?: ChannelKind;
  config?: ChannelConfig;
  notifyOnOverdue?: boolean;
} = {}) {
  const database = createDatabase(":memory:");
  db = database;

  database
    .prepare(
      `INSERT INTO owner
        (id, name, email, timezone, passphrase_hash, created_at, updated_at)
       VALUES (1, ?, ?, 'UTC', 'scrypt$1$1$1$abc$def', ?, ?)`,
    )
    .run("Arsh Sharma", "arsh@example.com", NOW, NOW);

  const heartbeat = "heartbeat-token";
  const nextCheckInAt = input.nextCheckInAt ?? NOW + 60 * 60 * 1000;
  const deadlineAt = input.deadlineAt ?? nextCheckInAt + 5 * 60 * 1000;

  database
    .prepare(
      `INSERT INTO switches
        (id, name, description, state, interval_seconds, grace_seconds,
         last_check_in_at, next_check_in_at, deadline_at, triggered_at,
         reminder_sent_at, heartbeat_hash, heartbeat_enc, webhook_url,
         webhook_secret_enc, release_message_enc, release_hash, release_enc,
         created_at, updated_at)
       VALUES (?, ?, '', 'active', 3600, 300, ?, ?, ?, NULL, NULL, ?, ?, '',
         NULL, ?, NULL, ?, ?, ?)`,
    )
    .run(
      SWITCH_ID,
      "Test watch",
      NOW,
      nextCheckInAt,
      deadlineAt,
      hashToken(heartbeat),
      encryptText(heartbeat),
      encryptText("A last note for the people I love."),
      encryptText("release-token"),
      NOW,
      NOW,
    );

  database
    .prepare(
      `INSERT INTO channels
        (id, switch_id, kind, label, config_enc, enabled, notify_on_overdue,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    )
    .run(
      CHANNEL_ID,
      SWITCH_ID,
      input.kind ?? "discord",
      "Discord test",
      encryptText(
        JSON.stringify(
          input.config ?? {
            url: "https://discord.com/api/webhooks/123/abc",
          },
        ),
      ),
      input.notifyOnOverdue === false ? 0 : 1,
      NOW,
      NOW,
    );

  return database;
}

afterEach(() => {
  vi.unstubAllGlobals();
  db?.close();
  db = null;
});

describe("scheduler channel delivery", () => {
  it("queues the release message to an enabled channel and sends it", async () => {
    const database = seed();

    const result = triggerSwitch(database, SWITCH_ID, NOW, {
      reason: "manual",
    });
    expect(result.ok).toBe(true);

    const delivery = database
      .prepare("SELECT * FROM deliveries WHERE switch_id = ?")
      .get(SWITCH_ID) as unknown as DeliveryRow;

    expect(delivery.kind).toBe("webhook");
    expect(delivery.channel_kind).toBe("discord");
    expect(delivery.channel_label).toBe("Discord test");
    expect(delivery.channel_id).toBe(CHANNEL_ID);
    expect(delivery.status).toBe("pending");

    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const tick = await runTick(database, NOW + 1000);
    expect(tick.sent).toBe(1);

    const after = database
      .prepare("SELECT status, sent_at FROM deliveries WHERE id = ?")
      .get(delivery.id) as { status: string; sent_at: number | null };
    expect(after.status).toBe("sent");
    expect(after.sent_at).toBe(NOW + 1000);

    const body = JSON.parse(
      String(
        (
          fetchMock.mock.calls[0] as unknown as [string, RequestInit]
        )[1].body,
      ),
    ) as { embeds: Array<{ title: string; description: string }> };
    expect(body.embeds[0]?.title).toContain("has been released");
    expect(body.embeds[0]?.description).toContain(
      "A last note for the people I love.",
    );
  });

  it("queues a grace notice when notify_on_overdue is enabled", async () => {
    const database = seed({
      nextCheckInAt: NOW - 1000,
      deadlineAt: NOW + 5 * 60 * 1000,
    });

    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const tick = await runTick(database, NOW);
    expect(tick.reminders).toBe(1);
    expect(tick.sent).toBe(1);

    const channelDelivery = database
      .prepare(
        "SELECT * FROM deliveries WHERE switch_id = ? AND channel_id = ?",
      )
      .get(SWITCH_ID, CHANNEL_ID) as unknown as DeliveryRow;
    expect(channelDelivery.status).toBe("sent");

    const event = database
      .prepare(
        "SELECT detail FROM events WHERE switch_id = ? AND type = 'reminder.queued'",
      )
      .get(SWITCH_ID) as { detail: string };
    expect(JSON.parse(event.detail)).toMatchObject({ channels: 1 });
  });

  it("skips the grace notice when notify_on_overdue is disabled", async () => {
    const database = seed({
      nextCheckInAt: NOW - 1000,
      deadlineAt: NOW + 5 * 60 * 1000,
      notifyOnOverdue: false,
    });

    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await runTick(database, NOW);

    const channelDeliveries = database
      .prepare("SELECT COUNT(*) AS count FROM deliveries WHERE channel_id = ?")
      .get(CHANNEL_ID) as { count: number };
    expect(channelDeliveries.count).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

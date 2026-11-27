import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildChannelMessage,
  channelTarget,
  sendChannel,
  type ChannelMessage,
} from "./channels";
import type { ChannelConfig, ChannelKind } from "./types";

const base: ChannelMessage = {
  event: "switch.triggered",
  test: false,
  title: "",
  body: "",
  releaseMessage: "A last note for the people I love.",
  switchName: "Test watch",
  ownerName: "Arsh Sharma",
  ownerEmail: "arsh@example.com",
  triggeredAt: Date.UTC(2026, 10, 15, 12, 0, 0),
  timezone: "UTC",
  siteUrl: "https://klepsydra.test",
  vaultUrl: "https://klepsydra.test/release/token",
};

function message(overrides: Partial<ChannelMessage> = {}): ChannelMessage {
  return {
    ...buildChannelMessage({
      event: base.event,
      test: base.test,
      switchName: base.switchName,
      ownerName: base.ownerName,
      ownerEmail: base.ownerEmail,
      releaseMessage: base.releaseMessage,
      triggeredAt: base.triggeredAt,
      timezone: base.timezone,
      siteUrl: base.siteUrl,
      vaultUrl: base.vaultUrl,
    }),
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buildChannelMessage", () => {
  it("includes the release message and vault link on release", () => {
    const result = message();
    expect(result.title).toContain("has been released");
    expect(result.body).toContain("A last note for the people I love.");
    expect(result.body).toContain("https://klepsydra.test/release/token");
  });

  it("marks test deliveries and previews the message", () => {
    const result = buildChannelMessage({
      event: "switch.test",
      test: true,
      switchName: base.switchName,
      ownerName: base.ownerName,
      ownerEmail: base.ownerEmail,
      releaseMessage: base.releaseMessage,
      triggeredAt: base.triggeredAt,
      timezone: base.timezone,
      siteUrl: base.siteUrl,
      vaultUrl: base.vaultUrl,
    });
    expect(result.title).toContain("Test delivery");
    expect(result.body).toContain("Release message preview");
    expect(result.body).toContain("A last note for the people I love.");
  });

  it("keeps overdue notices separate from the release itself", () => {
    const result = buildChannelMessage({
      event: "switch.overdue",
      test: false,
      switchName: base.switchName,
      ownerName: base.ownerName,
      ownerEmail: base.ownerEmail,
      releaseMessage: base.releaseMessage,
      triggeredAt: base.triggeredAt,
      timezone: base.timezone,
      siteUrl: base.siteUrl,
      vaultUrl: base.vaultUrl,
    });
    expect(result.title).toContain("sand has run out");
    expect(result.body).toContain("grace period");
    expect(result.body).not.toContain("A last note for the people I love.");
  });
});

describe("channelTarget", () => {
  it("masks phone numbers", () => {
    expect(
      channelTarget("whatsapp", {
        accessToken: "token",
        phoneNumberId: "1",
        to: "+1 555 123 4567",
      }),
    ).toBe("+••••••4567");
  });

  it("uses the webhook host for Discord", () => {
    expect(
      channelTarget("discord", {
        url: "https://discord.com/api/webhooks/123/abc",
      }),
    ).toBe("discord.com");
  });

  it("masks Instagram recipient ids", () => {
    expect(
      channelTarget("instagram", {
        accessToken: "token",
        igUserId: "1",
        recipientId: "17841400000000000",
      }),
    ).toBe("recipient 1784…0000");
  });
});

describe("sendChannel", () => {
  it("posts a Discord embed and disables mentions", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendChannel({
      kind: "discord",
      config: { url: "https://discord.com/api/webhooks/123/abc" },
      message: message(),
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://discord.com/api/webhooks/123/abc");
    const body = JSON.parse(String(init.body)) as {
      allowed_mentions: { parse: string[] };
      embeds: Array<{ title: string; description: string; fields: unknown[] }>;
    };
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.embeds[0]?.title).toContain("has been released");
    expect(body.embeds[0]?.description).toContain(
      "A last note for the people I love.",
    );
  });

  it("signs bridge payloads with HMAC-SHA256", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendChannel({
      kind: "bridge",
      config: { url: "https://example.com/hook", secret: "test-secret-123" },
      message: message(),
    });

    expect(result.ok).toBe(true);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const headers = init.headers as Record<string, string>;
    const signature = headers["x-klepsydra-signature"];
    const match = signature?.match(/^t=(\d+),v1=([0-9a-f]{64})$/);
    expect(match).not.toBeNull();

    const expected = crypto
      .createHmac("sha256", "test-secret-123")
      .update(`${match?.[1]}.${String(init.body)}`, "utf8")
      .digest("hex");
    expect(match?.[2]).toBe(expected);
  });

  it("treats a 4xx response as permanent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 404 })),
    );

    const result = await sendChannel({
      kind: "telegram",
      config: { botToken: "token", chatId: "123" },
      message: message(),
    });

    expect(result.ok).toBe(false);
    expect(result.permanent).toBe(true);
    expect(result.statusCode).toBe(404);
  });
});

describe("channel config shapes", () => {
  it("accepts every supported kind", () => {
    const configs: Array<[ChannelKind, ChannelConfig]> = [
      ["discord", { url: "https://discord.com/api/webhooks/1/x" }],
      ["slack", { url: "https://hooks.slack.com/services/1" }],
      ["telegram", { botToken: "token", chatId: "123" }],
      [
        "whatsapp",
        { accessToken: "token", phoneNumberId: "1", to: "15551234567" },
      ],
      [
        "instagram",
        { accessToken: "token", igUserId: "1", recipientId: "2" },
      ],
      ["bridge", { url: "https://example.com/hook", secret: "secret-123" }],
    ];

    for (const [kind, config] of configs) {
      expect(channelTarget(kind, config)).toBeTruthy();
    }
  });
});

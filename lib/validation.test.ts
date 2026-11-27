import { describe, expect, it } from "vitest";
import { channelSchema } from "./validation";

function parse(input: Record<string, unknown>) {
  return channelSchema.safeParse(input);
}

describe("channelSchema", () => {
  it("accepts a Discord webhook", () => {
    const result = parse({
      kind: "discord",
      label: "Inner circle",
      notifyOnOverdue: "on",
      url: "https://discord.com/api/webhooks/123/abc",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.label).toBe("Inner circle");
      expect(result.data.notifyOnOverdue).toBe(true);
    }
  });

  it("requires a valid URL for Discord", () => {
    const result = parse({ kind: "discord", url: "not-a-url" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["url"]);
    }
  });

  it("requires a bot token and chat id for Telegram", () => {
    const result = parse({ kind: "telegram", botToken: "", chatId: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path[0]);
      expect(paths).toContain("botToken");
      expect(paths).toContain("chatId");
    }
  });

  it("requires an international phone number for WhatsApp", () => {
    const result = parse({
      kind: "whatsapp",
      accessToken: "token",
      phoneNumberId: "123",
      to: "12",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["to"]);
    }
  });

  it("requires a signing secret for a bridge", () => {
    const result = parse({
      kind: "bridge",
      url: "https://example.com/hook",
      secret: "short",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["secret"]);
    }
  });

  it("defaults notifyOnOverdue to false when unchecked", () => {
    const result = parse({
      kind: "slack",
      url: "https://hooks.slack.com/services/1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.notifyOnOverdue).toBe(false);
    }
  });
});

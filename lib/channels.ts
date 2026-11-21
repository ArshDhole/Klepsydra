import { webhookSignature } from "./crypto";
import { formatDateTime } from "./domain";
import type { ChannelConfig, ChannelKind } from "./types";

export type ChannelEvent = "switch.triggered" | "switch.overdue" | "switch.test";

export type ChannelMessage = {
  event: ChannelEvent;
  test: boolean;
  title: string;
  body: string;
  releaseMessage: string;
  switchName: string;
  ownerName: string;
  ownerEmail: string;
  triggeredAt: number | null;
  timezone: string;
  siteUrl: string;
  vaultUrl: string | null;
};

export type ChannelSendResult = {
  ok: boolean;
  statusCode: number | null;
  error: string | null;
  permanent: boolean;
};

export function channelTarget(kind: ChannelKind, config: ChannelConfig): string {
  if ("chatId" in config) {
    return `chat ${config.chatId}`;
  }
  if ("to" in config) {
    return maskPhone(config.to);
  }
  if ("recipientId" in config) {
    const id = config.recipientId;
    return id.length > 8
      ? `recipient ${id.slice(0, 4)}…${id.slice(-4)}`
      : `recipient ${id}`;
  }
  if ("url" in config) {
    try {
      return new URL(config.url).host;
    } catch {
      return "configured endpoint";
    }
  }
  return kind;
}

function maskPhone(value: string): string {
  const digits = value.replace(/[^\d]/g, "");
  if (digits.length <= 4) return value;
  return `+${"•".repeat(Math.min(6, digits.length - 4))}${digits.slice(-4)}`;
}

export function buildChannelMessage(input: {
  event: ChannelEvent;
  test: boolean;
  switchName: string;
  ownerName: string;
  ownerEmail: string;
  releaseMessage: string;
  triggeredAt: number | null;
  timezone: string;
  siteUrl: string;
  vaultUrl: string | null;
}): ChannelMessage {
  const when = formatDateTime(
    input.triggeredAt ?? Date.now(),
    input.timezone,
  );
  const test = input.test;
  const prefix = test ? "TEST — " : "";
  let title: string;
  let body: string;

  if (input.event === "switch.overdue") {
    title = `${prefix}The sand has run out for ${input.switchName}`;
    body = [
      `${input.switchName} has entered its grace period.`,
      "",
      `Release is due: ${when}`,
      `Keeper: ${input.ownerName}`,
      "",
      "The keeper has been notified. No action is needed from you.",
      "This is a Klepsydra notice, not the release itself.",
    ].join("\n");
  } else if (test) {
    title = `Test delivery — ${input.switchName}`;
    body = [
      "This is a test from Klepsydra. If this were a real release, the message below would be delivered.",
      "",
      `Watch: ${input.switchName}`,
      `Keeper: ${input.ownerName}`,
      `Time: ${when}`,
      "",
      "Release message preview:",
      input.releaseMessage || "No release message has been written yet.",
      ...(input.vaultUrl ? ["", `Vault: ${input.vaultUrl}`] : []),
    ].join("\n");
  } else {
    title = `${input.switchName} has been released`;
    body = [
      `${input.switchName} was released because its grace period ended without a check-in.`,
      "",
      `Keeper: ${input.ownerName}`,
      `Released: ${when}`,
      "",
      input.releaseMessage
        ? "A message left behind:"
        : "No release message was left in the vault.",
      ...(input.releaseMessage ? ["", input.releaseMessage] : []),
      ...(input.vaultUrl ? ["", `Open the sealed vault: ${input.vaultUrl}`] : []),
      "",
      "Sent by Klepsydra, a self-hosted dead man's switch.",
    ].join("\n");
  }

  return {
    event: input.event,
    test,
    title,
    body,
    releaseMessage: input.releaseMessage,
    switchName: input.switchName,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    triggeredAt: input.triggeredAt,
    timezone: input.timezone,
    siteUrl: input.siteUrl,
    vaultUrl: input.vaultUrl,
  };
}

export async function sendChannel(input: {
  kind: ChannelKind;
  config: ChannelConfig;
  message: ChannelMessage;
}): Promise<ChannelSendResult> {
  try {
    switch (input.kind) {
      case "discord":
        return await sendDiscord(input.config, input.message);
      case "slack":
        return await sendSlack(input.config, input.message);
      case "telegram":
        return await sendTelegram(input.config, input.message);
      case "whatsapp":
        return await sendWhatsApp(input.config, input.message);
      case "instagram":
        return await sendInstagram(input.config, input.message);
      case "bridge":
        return await sendBridge(input.config, input.message);
    }
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      error: error instanceof Error ? error.message : String(error),
      permanent: false,
    };
  }
}

async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "Klepsydra/0.1 (+https://github.com/klepsydra/klepsydra)",
      ...headers,
    },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return {
      ok: false,
      statusCode: response.status,
      error: `HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
    };
  }

  await response.body?.cancel().catch(() => undefined);
  return { ok: true, statusCode: response.status, error: null };
}

function permanentStatus(status: number | null): boolean {
  return status === 400 || status === 401 || status === 403 || status === 404;
}

async function sendDiscord(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("url" in config)) {
    return { ok: false, statusCode: null, error: "Missing Discord webhook URL.", permanent: true };
  }

  const description =
    message.event === "switch.overdue"
      ? message.body
      : message.releaseMessage || message.body;
  const fields = [
    { name: "Watch", value: truncate(message.switchName, 1024), inline: true },
    { name: "Keeper", value: truncate(message.ownerName, 1024), inline: true },
    {
      name: message.event === "switch.overdue" ? "Release due" : "Time",
      value: truncate(
        formatDateTime(message.triggeredAt ?? Date.now(), message.timezone),
        1024,
      ),
      inline: false,
    },
  ];
  if (message.vaultUrl && message.event !== "switch.overdue") {
    fields.push({ name: "Vault", value: truncate(message.vaultUrl, 1024), inline: false });
  }

  const result = await postJson(config.url, {
    username: "Klepsydra",
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: truncate(message.title, 250),
        description: truncate(description, 3900),
        color: message.test ? 0x8b6b3f : 0x2c523b,
        fields,
        footer: {
          text: message.test
            ? "Klepsydra · test delivery"
            : "Klepsydra · dead man's switch",
        },
        timestamp: new Date(message.triggeredAt ?? Date.now()).toISOString(),
      },
    ],
  });

  return { ...result, permanent: permanentStatus(result.statusCode) };
}

async function sendSlack(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("url" in config)) {
    return { ok: false, statusCode: null, error: "Missing Slack webhook URL.", permanent: true };
  }

  const text = truncate(message.body, 2900);
  const context = truncate(
    `*${escapeSlack(message.switchName)}* · ${escapeSlack(message.ownerName)} · ${escapeSlack(
      formatDateTime(message.triggeredAt ?? Date.now(), message.timezone),
    )}`,
    2900,
  );
  const result = await postJson(config.url, {
    text: truncate(`${message.title}\n\n${message.body}`, 3900),
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: truncate(message.title, 150) },
      },
      {
        type: "section",
        text: { type: "mrkdwn", text: escapeSlack(text) },
      },
      ...(message.vaultUrl && message.event !== "switch.overdue"
        ? [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `<${message.vaultUrl}|Open the sealed vault>`,
              },
            },
          ]
        : []),
      {
        type: "context",
        elements: [{ type: "mrkdwn", text: context }],
      },
    ],
  });

  return { ...result, permanent: permanentStatus(result.statusCode) };
}

async function sendTelegram(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("botToken" in config)) {
    return { ok: false, statusCode: null, error: "Missing Telegram bot token.", permanent: true };
  }

  const url = `https://api.telegram.org/bot${config.botToken}/sendMessage`;
  const text = `<b>${escapeHtml(message.title)}</b>\n\n${escapeHtml(message.body)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: config.chatId,
      text: truncate(text, 4096),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return {
      ok: false,
      statusCode: response.status,
      error: `HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
      permanent: permanentStatus(response.status),
    };
  }

  let payload: { ok?: boolean; description?: string } = {};
  try {
    payload = (await response.json()) as { ok?: boolean; description?: string };
  } catch {
    // Some compatible APIs return an empty body on success.
  }
  await response.body?.cancel().catch(() => undefined);
  if (payload.ok === false) {
    return {
      ok: false,
      statusCode: response.status,
      error: payload.description ?? "Telegram rejected the message.",
      permanent: true,
    };
  }
  return { ok: true, statusCode: response.status, error: null, permanent: false };
}

async function sendWhatsApp(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("phoneNumberId" in config)) {
    return {
      ok: false,
      statusCode: null,
      error: "Missing WhatsApp phone number id.",
      permanent: true,
    };
  }

  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(config.phoneNumberId)}/messages`;
  const result = await postJson(
    url,
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: config.to,
      type: "text",
      text: {
        preview_url: false,
        body: truncate(`${message.title}\n\n${message.body}`, 4096),
      },
    },
    { authorization: `Bearer ${config.accessToken}` },
  );

  return { ...result, permanent: permanentStatus(result.statusCode) };
}

async function sendInstagram(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("igUserId" in config)) {
    return {
      ok: false,
      statusCode: null,
      error: "Missing Instagram user id.",
      permanent: true,
    };
  }

  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(config.igUserId)}/messages`;
  const result = await postJson(
    url,
    {
      recipient: { id: config.recipientId },
      message: { text: truncate(`${message.title}\n\n${message.body}`, 1000) },
    },
    { authorization: `Bearer ${config.accessToken}` },
  );

  return { ...result, permanent: permanentStatus(result.statusCode) };
}

async function sendBridge(
  config: ChannelConfig,
  message: ChannelMessage,
): Promise<ChannelSendResult> {
  if (!("url" in config)) {
    return { ok: false, statusCode: null, error: "Missing bridge URL.", permanent: true };
  }

  const body = JSON.stringify({
    event: message.event,
    version: 1,
    test: message.test,
    source: "klepsydra",
    sentAt: new Date().toISOString(),
    title: message.title,
    text: message.body,
    message: message.releaseMessage,
    switch: { name: message.switchName },
    owner: { name: message.ownerName, email: message.ownerEmail },
    vaultUrl: message.vaultUrl,
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const secret = "secret" in config ? config.secret : "";
  const signature = secret
    ? webhookSignature(secret, timestamp, body)
    : null;

  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "Klepsydra/0.1 (+https://github.com/klepsydra/klepsydra)",
      "x-klepsydra-event": message.event,
      ...(signature
        ? { "x-klepsydra-signature": `t=${timestamp},v1=${signature}` }
        : {}),
    },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return {
      ok: false,
      statusCode: response.status,
      error: `HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
      permanent: permanentStatus(response.status),
    };
  }

  await response.body?.cancel().catch(() => undefined);
  return { ok: true, statusCode: response.status, error: null, permanent: false };
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeSlack(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

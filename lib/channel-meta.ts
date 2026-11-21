import type { ChannelKind } from "./types";

export const CHANNEL_KINDS: ChannelKind[] = [
  "discord",
  "slack",
  "telegram",
  "whatsapp",
  "instagram",
  "bridge",
];

const LABELS: Record<ChannelKind, string> = {
  discord: "Discord",
  slack: "Slack",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  bridge: "Bridge",
};

const DESCRIPTIONS: Record<ChannelKind, string> = {
  discord: "Post to a Discord channel through an incoming webhook.",
  slack: "Post to a Slack channel through an incoming webhook.",
  telegram: "Send a message with a Telegram bot.",
  whatsapp: "Send a WhatsApp text through the Cloud API.",
  instagram: "Send an Instagram DM through the Messaging API.",
  bridge:
    "Forward a signed JSON payload to Zapier, Make, n8n, or your own service.",
};

const HINTS: Record<ChannelKind, string> = {
  discord:
    "In Discord: Server settings → Integrations → Webhooks → New webhook, then copy the URL.",
  slack:
    "In Slack: create an Incoming Webhook app, choose a channel, then copy the URL.",
  telegram:
    "Create a bot with @BotFather, then send it a message so the bot can reply.",
  whatsapp:
    "Requires a WhatsApp Business account and a Cloud API access token. The recipient must have messaged you within the last 24 hours, or you need an approved template.",
  instagram:
    "Requires a professional Instagram account and the Messaging API. Instagram only allows replies inside a 24-hour window, so use a Bridge for durable delivery.",
  bridge:
    "Point this at Zapier, Make, n8n, or your own endpoint. The payload is signed with HMAC-SHA256 so the receiver can verify it.",
};

export function channelKindLabel(kind: ChannelKind): string {
  return LABELS[kind];
}

export function channelKindDescription(kind: ChannelKind): string {
  return DESCRIPTIONS[kind];
}

export function channelKindHint(kind: ChannelKind): string {
  return HINTS[kind];
}

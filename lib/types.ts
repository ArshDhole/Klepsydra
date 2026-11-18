export type SwitchState = "active" | "paused" | "triggered";

export type SwitchStatus = "watching" | "overdue" | "triggered" | "paused";

export type SwitchRow = {
  id: string;
  name: string;
  description: string;
  state: SwitchState;
  interval_seconds: number;
  grace_seconds: number;
  last_check_in_at: number;
  next_check_in_at: number;
  deadline_at: number;
  triggered_at: number | null;
  reminder_sent_at: number | null;
  heartbeat_hash: string;
  heartbeat_enc: string;
  webhook_url: string;
  webhook_secret_enc: string | null;
  release_message_enc: string | null;
  release_hash: string | null;
  release_enc: string | null;
  created_at: number;
  updated_at: number;
};

export type RecipientRow = {
  id: string;
  switch_id: string;
  name: string;
  email: string;
  message_enc: string;
  created_at: number;
  updated_at: number;
};

export type DeliveryKind = "recipient_email" | "owner_reminder" | "webhook";

export type ChannelKind =
  | "discord"
  | "slack"
  | "telegram"
  | "whatsapp"
  | "instagram"
  | "bridge";

export type ChannelConfig =
  | { url: string }
  | { botToken: string; chatId: string }
  | { accessToken: string; phoneNumberId: string; to: string }
  | { accessToken: string; igUserId: string; recipientId: string }
  | { url: string; secret: string };

export type ChannelRow = {
  id: string;
  switch_id: string;
  kind: ChannelKind;
  label: string;
  config_enc: string;
  enabled: number;
  notify_on_overdue: number;
  created_at: number;
  updated_at: number;
};

export type ChannelView = {
  id: string;
  switchId: string;
  kind: ChannelKind;
  label: string;
  target: string;
  enabled: boolean;
  notifyOnOverdue: boolean;
  createdAt: number;
};

export type DeliveryStatus =
  | "pending"
  | "sending"
  | "retrying"
  | "sent"
  | "failed"
  | "cancelled";

export type DeliveryRow = {
  id: string;
  switch_id: string;
  kind: DeliveryKind;
  recipient_id: string | null;
  channel_id: string | null;
  channel_kind: ChannelKind | null;
  channel_label: string | null;
  status: DeliveryStatus;
  attempts: number;
  next_attempt_at: number;
  last_error: string | null;
  payload_enc: string | null;
  is_test: number;
  created_at: number;
  sent_at: number | null;
};

export type EventRow = {
  id: string;
  switch_id: string | null;
  type: string;
  detail: string;
  created_at: number;
};

export type EmailRow = {
  id: string;
  to_address: string;
  subject: string;
  body_enc: string;
  status: "sent" | "failed" | "skipped";
  error: string | null;
  is_test: number;
  delivery_id: string | null;
  created_at: number;
};

export type OwnerRow = {
  id: number;
  name: string;
  email: string;
  timezone: string;
  passphrase_hash: string;
  created_at: number;
  updated_at: number;
};

export type SessionRow = {
  id: string;
  created_at: number;
  expires_at: number;
  last_seen_at: number;
  ip: string | null;
  user_agent: string | null;
};

export type SwitchSummary = {
  id: string;
  name: string;
  description: string;
  state: SwitchState;
  intervalSeconds: number;
  graceSeconds: number;
  lastCheckInAt: number;
  nextCheckInAt: number;
  deadlineAt: number;
  triggeredAt: number | null;
  reminderSentAt: number | null;
  createdAt: number;
  updatedAt: number;
  recipientCount: number;
  channelCount: number;
  hasWebhook: boolean;
  hasReleaseMessage: boolean;
};

export type RecipientView = {
  id: string;
  switchId: string;
  name: string;
  email: string;
  message: string;
  createdAt: number;
};

export type DeliveryView = {
  id: string;
  kind: DeliveryKind;
  channelKind: ChannelKind | null;
  channelLabel: string | null;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
  isTest: boolean;
  createdAt: number;
  sentAt: number | null;
};

export type EventView = {
  id: string;
  switchId: string | null;
  switchName: string | null;
  type: string;
  detail: Record<string, unknown>;
  createdAt: number;
};

export type EmailView = {
  id: string;
  to: string;
  subject: string;
  body: string;
  status: "sent" | "failed" | "skipped";
  error: string | null;
  isTest: boolean;
  createdAt: number;
};

import type {
  ChannelKind,
  DeliveryRow,
  EventRow,
  RecipientRow,
  SwitchRow,
  SwitchState,
  SwitchStatus,
} from "./types";

const channelKindNames: Record<ChannelKind, string> = {
  discord: "Discord",
  slack: "Slack",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  bridge: "Bridge",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function switchStatus(
  state: SwitchState,
  nextCheckInAt: number,
  now: number,
): SwitchStatus {
  if (state === "triggered") return "triggered";
  if (state === "paused") return "paused";
  return now >= nextCheckInAt ? "overdue" : "watching";
}

export function statusLabel(status: SwitchStatus): string {
  switch (status) {
    case "watching":
      return "Watching";
    case "overdue":
      return "Grace period";
    case "triggered":
      return "Released";
    case "paused":
      return "Paused";
  }
}

export function remainingMs(sw: Pick<SwitchRow, "next_check_in_at">, now: number) {
  return sw.next_check_in_at - now;
}

export function graceRemainingMs(
  sw: Pick<SwitchRow, "deadline_at">,
  now: number,
) {
  return sw.deadline_at - now;
}

/**
 * How much sand remains in the top bulb, 0..1.
 * 1 = freshly checked in, 0 = check-in is due.
 */
export function topSandProgress(
  sw: Pick<
    SwitchRow,
    "state" | "interval_seconds" | "next_check_in_at"
  >,
  now: number,
): number {
  if (sw.state === "triggered") return 0;
  const remaining = sw.next_check_in_at - now;
  return clamp(remaining / Math.max(1, sw.interval_seconds * 1000), 0, 1);
}

/**
 * How much of the grace period remains, 0..1.
 * Only meaningful when the switch is overdue.
 */
export function graceProgress(
  sw: Pick<SwitchRow, "deadline_at" | "next_check_in_at">,
  now: number,
): number {
  const total = Math.max(1, sw.deadline_at - sw.next_check_in_at);
  return clamp((sw.deadline_at - now) / total, 0, 1);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function formatDurationCompact(seconds: number): string {
  if (seconds % 86_400 === 0) {
    const days = seconds / 86_400;
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  if (seconds % 3_600 === 0) {
    const hours = seconds / 3_600;
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  if (seconds % 60 === 0) {
    const minutes = seconds / 60;
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${seconds} seconds`;
}

export function describeCadence(seconds: number): string {
  return `every ${formatDurationCompact(seconds)}`;
}

/**
 * Splits a stored interval into the largest whole unit the form offers.
 * Intervals are always created from hours or days, so seconds divide evenly.
 */
export function splitInterval(seconds: number): {
  value: number;
  unit: "hours" | "days";
} {
  if (seconds % 86_400 === 0) {
    return { value: seconds / 86_400, unit: "days" };
  }
  return { value: Math.max(1, Math.round(seconds / 3_600)), unit: "hours" };
}

/**
 * Splits a stored grace period into days, hours, or minutes for the form.
 */
export function splitGrace(seconds: number): {
  value: number;
  unit: "minutes" | "hours" | "days";
} {
  if (seconds % 86_400 === 0) {
    return { value: seconds / 86_400, unit: "days" };
  }
  if (seconds % 3_600 === 0) {
    return { value: seconds / 3_600, unit: "hours" };
  }
  return { value: Math.max(1, Math.round(seconds / 60)), unit: "minutes" };
}

export function describeGrace(seconds: number): string {
  return `${formatDurationCompact(seconds)} of grace`;
}

export type CountdownParts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
};

export function countdownParts(ms: number): CountdownParts {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
  };
}

export function formatDateTime(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
      timeZoneName: "short",
    }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
  }
}

export function formatDateOnly(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeZone,
    }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
      new Date(ms),
    );
  }
}

export function formatRelative(ms: number, now: number): string {
  const delta = now - ms;
  if (delta < 0) return "in the future";
  const seconds = Math.floor(delta / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function parseDuration(value: number, unit: string): number {
  switch (unit) {
    case "seconds":
      return value * 1000;
    case "minutes":
      return value * MINUTE;
    case "hours":
      return value * HOUR;
    case "days":
      return value * DAY;
    default:
      return Number.NaN;
  }
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export function summarizeSwitch(sw: SwitchRow) {
  return {
    id: sw.id,
    name: sw.name,
    state: sw.state,
    nextCheckInAt: sw.next_check_in_at,
    deadlineAt: sw.deadline_at,
  };
}

export function deliveryLabel(delivery: {
  kind: DeliveryRow["kind"];
  channelKind?: ChannelKind | null;
  channelLabel?: string | null;
  is_test?: number;
  isTest?: boolean;
}) {
  const channelName =
    delivery.channelLabel ||
    (delivery.channelKind ? channelKindNames[delivery.channelKind] : null);
  const test = delivery.isTest === true || delivery.is_test === 1;

  if (test) return channelName ? `${channelName} test` : "Test delivery";
  if (channelName) return channelName;

  switch (delivery.kind) {
    case "recipient_email":
      return "Recipient message";
    case "owner_reminder":
      return "Check-in reminder";
    case "webhook":
      return "Webhook";
  }
}

export function eventLabel(type: string): string {
  const labels: Record<string, string> = {
    "owner.created": "Watchtower established",
    "owner.passphrase_changed": "Passphrase changed",
    "owner.settings_updated": "Settings updated",
    "switch.created": "Watch created",
    "switch.updated": "Watch updated",
    "switch.checked_in": "Checked in",
    "switch.checked_in_token": "Checked in by link",
    "switch.paused": "Watch paused",
    "switch.resumed": "Watch resumed",
    "switch.triggered": "Watch released",
    "switch.deleted": "Watch deleted",
    "switch.heartbeat_rotated": "Heartbeat token rotated",
    "switch.webhook_rotated": "Webhook secret rotated",
    "switch.release_updated": "Release message updated",
    "recipient.added": "Recipient added",
    "recipient.updated": "Recipient updated",
    "recipient.removed": "Recipient removed",
    "channel.added": "Channel added",
    "channel.removed": "Channel removed",
    "channel.enabled": "Channel enabled",
    "channel.disabled": "Channel disabled",
    "channel.skipped": "Channel skipped",
    "reminder.queued": "Reminder queued",
    "reminder.skipped": "Reminder skipped",
    "delivery.sent": "Delivery sent",
    "delivery.failed": "Delivery failed",
    "delivery.retry_scheduled": "Delivery retry scheduled",
    "test.queued": "Test deliveries queued",
    "email.sent": "Email sent",
    "email.failed": "Email failed",
    "watchdog.pinged": "Watchdog pinged",
    "watchdog.failed": "Watchdog ping failed",
    "smtp.test": "Test email requested",
  };
  return labels[type] ?? type;
}

export function eventIcon(type: string): string {
  if (type.startsWith("switch.triggered")) return "release";
  if (type.startsWith("switch.checked_in")) return "check";
  if (type.startsWith("switch.paused") || type.startsWith("switch.resumed"))
    return "pause";
  if (type.startsWith("delivery") || type.startsWith("email")) return "mail";
  if (type.startsWith("channel")) return "signal";
  if (type.startsWith("recipient")) return "people";
  if (type.startsWith("watchdog")) return "pulse";
  return "dot";
}

export function isRecipientEmailDelivery(
  delivery: DeliveryRow,
): delivery is DeliveryRow & { recipient_id: string } {
  return delivery.kind === "recipient_email" && delivery.recipient_id !== null;
}

export function recipientName(
  recipients: RecipientRow[],
  id: string | null,
): string {
  if (!id) return "—";
  return recipients.find((r) => r.id === id)?.name ?? "Removed recipient";
}

export function countEventsByType(events: EventRow[], type: string): number {
  return events.filter((event) => event.type === type).length;
}

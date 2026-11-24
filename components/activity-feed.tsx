import Link from "next/link";
import { eventLabel, formatDateTime, formatRelative } from "@/lib/domain";
import { nowMs } from "@/lib/time";
import type { EventView } from "@/lib/types";
import { EventGlyph } from "./event-glyph";

function text(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "number") return String(value);
  return null;
}

function describeEvent(event: EventView, includeSwitchName: boolean): string {
  const parts: string[] = [];

  if (includeSwitchName) {
    const name = event.switchName ?? text(event.detail.name);
    if (name) parts.push(name);
  }

  const reason = text(event.detail.reason);
  if (reason) {
    parts.push(
      reason === "deadline"
        ? "deadline reached"
        : reason === "manual"
          ? "manual release"
          : reason.replaceAll("_", " "),
    );
  }

  const source = text(event.detail.source);
  if (source) parts.push(`via ${source}`);

  const recipients = text(event.detail.recipients);
  if (recipients) {
    parts.push(`${recipients} recipient${recipients === "1" ? "" : "s"}`);
  }

  const deliveries = text(event.detail.deliveries);
  if (deliveries) {
    parts.push(`${deliveries} deliver${deliveries === "1" ? "y" : "ies"}`);
  }

  const kind = text(event.detail.kind);
  if (kind) parts.push(kind.replaceAll("_", " "));

  const label = text(event.detail.label);
  if (label) parts.push(label);

  const channels = text(event.detail.channels);
  if (channels) {
    parts.push(`${channels} channel${channels === "1" ? "" : "s"}`);
  }

  const attempts = text(event.detail.attempts);
  if (attempts) parts.push(`after ${attempts} attempts`);

  const section = text(event.detail.section);
  if (section) parts.push(section);

  const characters = text(event.detail.characters);
  if (characters && characters !== "0") {
    parts.push(`${characters} characters`);
  }

  if (event.detail.scheduleReset === true) parts.push("clock restarted");
  if (event.detail.wasOverdue === true) parts.push("was in grace period");
  if (event.detail.webhook === true) parts.push("webhook queued");
  if (event.detail.webhook === false) parts.push("no webhook");
  if (event.detail.mailConfigured === false) parts.push("email not configured");
  if (event.detail.configured === true) parts.push("configured");
  if (event.detail.active === true) parts.push("vault active");
  if (event.detail.active === false) parts.push("vault empty");

  const error = text(event.detail.error);
  if (error) {
    parts.push(error.length > 140 ? `${error.slice(0, 140)}…` : error);
  }

  return parts.join(" · ");
}

export function ActivityFeed({
  events,
  timezone,
  compact = false,
  showSwitch = true,
}: {
  events: EventView[];
  timezone: string;
  compact?: boolean;
  showSwitch?: boolean;
}) {
  if (events.length === 0) {
    return (
      <p className="py-4 text-sm text-muted-2">
        Nothing has happened yet. The ledger will fill as the watch is tended.
      </p>
    );
  }

  return (
    <ul className="flex flex-col">
      {events.map((event) => {
        const linkable = Boolean(event.switchId && showSwitch);
        const detail = describeEvent(event, !linkable);
        return (
          <li
            key={event.id}
            className="flex items-start gap-3 border-b py-3.5 last:border-b-0"
            style={{ borderColor: "var(--line)" }}
          >
            <EventGlyph type={event.type} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-[13px] text-ink">
                  {eventLabel(event.type)}
                </p>
                <time
                  className="mono shrink-0 text-[10px] text-muted-2"
                  dateTime={new Date(event.createdAt).toISOString()}
                  title={formatDateTime(event.createdAt, timezone)}
                >
                  {compact
                    ? formatRelative(event.createdAt, nowMs())
                    : formatDateTime(event.createdAt, timezone)}
                </time>
              </div>
              {(linkable || detail) && (
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-2">
                  {linkable && (
                    <Link
                      href={`/switches/${event.switchId}`}
                      className="link"
                    >
                      {event.switchName ?? "Watch"}
                    </Link>
                  )}
                  {linkable && detail ? " · " : null}
                  {detail}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

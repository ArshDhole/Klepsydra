import Link from "next/link";
import {
  describeCadence,
  describeGrace,
  switchStatus,
} from "@/lib/domain";
import type { SwitchSummary } from "@/lib/types";
import { LiveSwitchVisual } from "./live-switch-visual";
import { StatusPill } from "./status-pill";

export function SwitchCard({
  sw,
  timezone,
  serverNow,
}: {
  sw: SwitchSummary;
  timezone: string;
  serverNow: number;
}) {
  const status = switchStatus(sw.state, sw.nextCheckInAt, serverNow);

  return (
    <Link
      href={`/switches/${sw.id}`}
      className="card card-hover flex min-h-[218px] flex-col p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="display truncate text-[1.35rem] text-ink">
            {sw.name}
          </h3>
          {sw.description ? (
            <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-2">
              {sw.description}
            </p>
          ) : (
            <p className="mt-1 text-[11.5px] text-muted-2">
              {describeGrace(sw.graceSeconds)}
            </p>
          )}
        </div>
        <StatusPill status={status} />
      </div>

      <div className="mt-5">
        <LiveSwitchVisual
          id={sw.id}
          state={sw.state}
          intervalSeconds={sw.intervalSeconds}
          nextCheckInAt={sw.nextCheckInAt}
          deadlineAt={sw.deadlineAt}
          triggeredAt={sw.triggeredAt}
          timezone={timezone}
          serverNow={serverNow}
        />
      </div>

      <div
        className="mt-auto flex items-center justify-between gap-2 border-t pt-4 text-[9.5px] uppercase tracking-[0.14em] text-muted-2"
        style={{ borderColor: "var(--line)" }}
      >
        <span>{describeCadence(sw.intervalSeconds)}</span>
        <span
          className={
            sw.recipientCount === 0 &&
            sw.channelCount === 0 &&
            sw.state !== "triggered"
              ? "text-ember-bright"
              : ""
          }
        >
          {sw.recipientCount === 0
            ? "no recipients"
            : `${sw.recipientCount} recipient${sw.recipientCount === 1 ? "" : "s"}`}
          {sw.channelCount > 0
            ? ` · ${sw.channelCount} channel${sw.channelCount === 1 ? "" : "s"}`
            : ""}
        </span>
      </div>
    </Link>
  );
}

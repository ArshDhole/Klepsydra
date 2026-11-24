"use client";

import { formatDateTime, formatDuration } from "@/lib/domain";
import type { SwitchState } from "@/lib/types";
import { Hourglass } from "./hourglass";
import { useSwitchClock } from "./use-switch-clock";

export function LiveSwitchVisual({
  id,
  state,
  intervalSeconds,
  nextCheckInAt,
  deadlineAt,
  triggeredAt,
  timezone,
  serverNow,
}: {
  id: string;
  state: SwitchState;
  intervalSeconds: number;
  nextCheckInAt: number;
  deadlineAt: number;
  triggeredAt: number | null;
  timezone: string;
  serverNow: number;
}) {
  const clock = useSwitchClock({
    state,
    intervalSeconds,
    nextCheckInAt,
    deadlineAt,
    serverNow,
  });

  let value: string;
  let label: string;
  let tone: string;

  if (clock.status === "triggered") {
    value = "Released";
    label = triggeredAt
      ? formatDateTime(triggeredAt, timezone)
      : "the watch has ended";
    tone = "text-ember-bright";
  } else if (clock.status === "paused") {
    value = "Paused";
    label = "the sand is held still";
    tone = "text-muted";
  } else if (clock.status === "overdue") {
    value = formatDuration(clock.deadlineRemaining);
    label = clock.deadlineRemaining <= 0 ? "release due" : "grace remaining";
    tone = "text-ember-bright";
  } else {
    value = formatDuration(clock.remaining);
    label = "until check-in";
    tone = "text-ink";
  }

  return (
    <div className="flex items-center gap-3">
      <div className="w-9 shrink-0 sm:w-10">
        <Hourglass
          id={`mini-${id}`}
          progress={clock.progress}
          status={clock.status}
        />
      </div>
      <div className="min-w-0">
        <p className={`mono tabular truncate text-[12.5px] ${tone}`}>
          {value}
        </p>
        <p className="mt-1 truncate text-[9.5px] uppercase tracking-[0.16em] text-muted-2">
          {label}
        </p>
      </div>
    </div>
  );
}

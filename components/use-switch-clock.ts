"use client";

import { useSyncExternalStore } from "react";
import { graceProgress, switchStatus, topSandProgress } from "@/lib/domain";
import type { SwitchState, SwitchStatus } from "@/lib/types";

export type SwitchClock = {
  now: number;
  status: SwitchStatus;
  progress: number;
  grace: number;
  remaining: number;
  deadlineRemaining: number;
};

/*
 * One shared one-second clock for every hourglass on the page. Using an
 * external store keeps the render pure and avoids a cascade of setState calls
 * from effects.
 */
let clockNow = 0;
let clockTimer: ReturnType<typeof setInterval> | null = null;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener);

  if (clockListeners.size === 1) {
    clockNow = Date.now();
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      for (const current of clockListeners) current();
    }, 1000);
  }

  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClockSnapshot(): number {
  return clockNow;
}

function getServerClockSnapshot(): number {
  return 0;
}

export function useSwitchClock(input: {
  state: SwitchState;
  intervalSeconds: number;
  nextCheckInAt: number;
  deadlineAt: number;
  serverNow: number;
}): SwitchClock {
  const clientNow = useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    getServerClockSnapshot,
  );
  const now = clientNow || input.serverNow;

  return {
    now,
    status: switchStatus(input.state, input.nextCheckInAt, now),
    progress: topSandProgress(
      {
        state: input.state,
        interval_seconds: input.intervalSeconds,
        next_check_in_at: input.nextCheckInAt,
      },
      now,
    ),
    grace: graceProgress(
      {
        deadline_at: input.deadlineAt,
        next_check_in_at: input.nextCheckInAt,
      },
      now,
    ),
    remaining: input.nextCheckInAt - now,
    deadlineRemaining: input.deadlineAt - now,
  };
}

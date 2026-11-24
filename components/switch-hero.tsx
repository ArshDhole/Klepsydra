"use client";

import Link from "next/link";
import {
  checkInAction,
  pauseSwitchAction,
  resumeSwitchAction,
} from "@/lib/actions/switches";
import {
  describeCadence,
  describeGrace,
  formatDateTime,
  formatDuration,
  formatDurationCompact,
  formatRelative,
} from "@/lib/domain";
import type { SwitchSummary } from "@/lib/types";
import { Hourglass } from "./hourglass";
import { StatusPill } from "./status-pill";
import { SubmitButton } from "./submit-button";
import { useSwitchClock } from "./use-switch-clock";

export function SwitchHero({
  sw,
  timezone,
  serverNow,
  returnTo = "/dashboard",
  showOpenLink = true,
}: {
  sw: SwitchSummary;
  timezone: string;
  serverNow: number;
  returnTo?: string;
  showOpenLink?: boolean;
}) {
  const clock = useSwitchClock({
    state: sw.state,
    intervalSeconds: sw.intervalSeconds,
    nextCheckInAt: sw.nextCheckInAt,
    deadlineAt: sw.deadlineAt,
    serverNow,
  });

  const status = clock.status;
  const releaseDue = status === "overdue" && clock.deadlineRemaining <= 0;
  const isWordState = status === "triggered" || status === "paused";

  let countdownValue: string;
  let countdownLabel: string;
  let countdownTone: string;

  if (status === "triggered") {
    countdownValue = "Released";
    countdownLabel = sw.triggeredAt
      ? `on ${formatDateTime(sw.triggeredAt, timezone)}`
      : "the watch has ended";
    countdownTone = "text-ember-bright";
  } else if (status === "paused") {
    countdownValue = "Paused";
    countdownLabel = "the sand is held still";
    countdownTone = "text-muted";
  } else if (status === "overdue") {
    countdownValue = formatDuration(clock.deadlineRemaining);
    countdownLabel = releaseDue ? "release is due" : "of grace remaining";
    countdownTone = "text-ember-bright";
  } else {
    countdownValue = formatDuration(clock.remaining);
    countdownLabel = "until the next check-in";
    countdownTone = "text-ink";
  }

  const ember = status === "overdue" || status === "triggered";

  return (
    <section
      className={`card hero-card relative overflow-hidden p-6 sm:p-9 ${ember ? "glow-ember" : ""}`}
      data-ember={ember}
    >
      <div className="hero-grid">
        <div className="scene relative mx-auto w-full max-w-[260px] sm:max-w-[300px]">
          <Hourglass
            id={`hero-${sw.id}`}
            progress={clock.progress}
            status={status}
            className="relative w-full drop-shadow-[0_28px_28px_rgba(36,48,38,0.18)]"
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill status={status} />
            <span className="eyebrow">{describeCadence(sw.intervalSeconds)}</span>
            <span className="eyebrow text-muted-2">
              {describeGrace(sw.graceSeconds)}
            </span>
          </div>

          <h1 className="display mt-4 text-[2.6rem] leading-[1.02] text-ink sm:text-[3.4rem]">
            {sw.name}
          </h1>

          {sw.description ? (
            <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-muted">
              {sw.description}
            </p>
          ) : (
            <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-muted">
              {status === "triggered"
                ? "This watch has been released. The messages are on their way."
                : "The watch is set. Check in before the sand runs out."}
            </p>
          )}

          <div className="mt-7" role="timer" aria-live="off">
            <p className="eyebrow">
              {status === "watching"
                ? "Time remaining"
                : status === "overdue"
                  ? "Grace period"
                  : status === "paused"
                    ? "Watch paused"
                    : "Watch released"}
            </p>
            <p
              className={`${isWordState ? "display" : "mono tabular"} mt-2 text-[2.5rem] leading-none sm:text-[3.15rem] ${countdownTone}`}
            >
              {countdownValue}
            </p>
            <p className="mt-2.5 text-[11.5px] text-muted-2">{countdownLabel}</p>

            {status === "overdue" && (
              <div
                className="mt-4 h-1 w-full max-w-sm overflow-hidden rounded-full"
                style={{ background: "rgba(23,35,27,0.08)" }}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-1000"
                  style={{
                    width: `${Math.max(0, Math.min(100, clock.grace * 100))}%`,
                    background: "linear-gradient(90deg, #8e3d26, #c46a4c)",
                  }}
                />
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            {status !== "triggered" && status !== "paused" && (
              <form action={checkInAction}>
                <input type="hidden" name="id" value={sw.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <SubmitButton
                  className="btn btn-primary btn-large"
                  pendingText="Resetting the sand…"
                >
                  <svg
                    viewBox="0 0 16 16"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 8.5l3.2 3.2L13 5" />
                  </svg>
                  I&apos;m still here
                </SubmitButton>
              </form>
            )}

            {status === "paused" && (
              <form action={resumeSwitchAction}>
                <input type="hidden" name="id" value={sw.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <SubmitButton
                  className="btn btn-primary btn-large"
                  pendingText="Resuming…"
                >
                  Resume the watch
                </SubmitButton>
              </form>
            )}

            {(status === "watching" || status === "overdue") && (
              <form action={pauseSwitchAction}>
                <input type="hidden" name="id" value={sw.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <SubmitButton
                  className="btn btn-ghost"
                  pendingText="Pausing…"
                >
                  Pause
                </SubmitButton>
              </form>
            )}

            {showOpenLink && (
              <Link href={`/switches/${sw.id}`} className="btn btn-ghost">
                Open the watch
              </Link>
            )}
          </div>

          <p className="mt-3 text-[11.5px] text-muted-2">
            {status === "watching"
              ? `Checking in resets the sand to ${formatDurationCompact(sw.intervalSeconds)} from now.`
              : status === "overdue"
                ? `Grace ends ${formatDateTime(sw.deadlineAt, timezone)}. A check-in still stops the release.`
                : status === "triggered"
                  ? "The release is final. Open the watch to see the delivery log."
                  : "Resume to restart the sand from now."}
          </p>

          {sw.recipientCount === 0 &&
            sw.channelCount === 0 &&
            status !== "triggered" && (
              <p className="mt-4 text-[12px] text-ember-bright">
                No destinations yet.{" "}
                <Link href={`/switches/${sw.id}`} className="link">
                  Add a recipient or a channel
                </Link>{" "}
                so this watch has somewhere to send.
              </p>
            )}

          <div
            className="mt-7 grid grid-cols-2 gap-x-5 gap-y-4 border-t pt-5 text-[11px] sm:grid-cols-5"
            style={{ borderColor: "var(--line)" }}
          >
            <div>
              <p className="eyebrow text-[9px] text-muted-2">Next check-in</p>
              <p className="mt-1.5 text-ink">
                {formatDateTime(sw.nextCheckInAt, timezone)}
              </p>
            </div>
            <div>
              <p className="eyebrow text-[9px] text-muted-2">Release at</p>
              <p className="mt-1.5 text-ink">
                {formatDateTime(sw.deadlineAt, timezone)}
              </p>
            </div>
            <div>
              <p className="eyebrow text-[9px] text-muted-2">Recipients</p>
              <p className="mt-1.5 text-ink">{sw.recipientCount}</p>
            </div>
            <div>
              <p className="eyebrow text-[9px] text-muted-2">Channels</p>
              <p className="mt-1.5 text-ink">{sw.channelCount}</p>
            </div>
            <div>
              <p className="eyebrow text-[9px] text-muted-2">Last check-in</p>
              <p className="mt-1.5 text-ink">
                {formatRelative(sw.lastCheckInAt, clock.now)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

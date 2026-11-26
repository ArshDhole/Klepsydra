import type { Metadata } from "next";
import Link from "next/link";
import { findSwitchByHeartbeat, getOwner } from "@/lib/data";
import { getDb } from "@/lib/db";
import {
  formatDateTime,
  formatDuration,
  switchStatus,
  topSandProgress,
} from "@/lib/domain";
import { flashFromParams } from "@/lib/flash";
import { nowMs } from "@/lib/time";
import { CheckinForm } from "@/components/checkin-form";
import { FlashMessage } from "@/components/flash-message";
import { Hourglass } from "@/components/hourglass";
import { Logo } from "@/components/logo";
import { StatusPill } from "@/components/status-pill";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Check in",
};

export default async function CheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const db = getDb();
  const sw =
    token.length >= 10 && token.length <= 200
      ? findSwitchByHeartbeat(db, token)
      : undefined;

  if (!sw) {
    return (
      <main className="shell flex min-h-screen flex-col items-center justify-center py-16 text-center">
        <div className="scene w-[130px] opacity-60">
          <Hourglass id="invalid-checkin" progress={0} status="paused" />
        </div>
        <p className="eyebrow mt-8">Invalid link</p>
        <h1 className="display mt-4 text-4xl text-ink">
          This check-in link is not valid.
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
          It may have been rotated, or the watch it belonged to was deleted.
          Open the watchtower and check in from there instead.
        </p>
        <Link href="/" className="btn btn-ghost mt-8">
          Open the watchtower
        </Link>
      </main>
    );
  }

  const now = nowMs();
  const owner = getOwner(db);
  const timezone = owner?.timezone ?? "UTC";
  const status = switchStatus(sw.state, sw.next_check_in_at, now);
  const progress = topSandProgress(sw, now);
  const flash = flashFromParams(await searchParams);
  const overdue = status === "overdue";
  const released = status === "triggered";
  const paused = status === "paused";

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background: released
            ? "rgba(163, 72, 47, 0.08)"
            : "rgba(168, 180, 154, 0.16)",
        }}
      />
      <div className="shell relative flex min-h-screen flex-col py-8">
        <div className="flex items-center justify-between">
          <Logo />
          <span className="mono text-[9px] uppercase tracking-[0.2em] text-muted-2">
            private check-in
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[520px]">
            <div className="card overflow-hidden p-6 sm:p-8">
              <div className="flex items-start gap-5">
                <div className="scene w-20 shrink-0 sm:w-24">
                  <Hourglass
                    id={`checkin-${sw.id}`}
                    progress={progress}
                    status={status}
                  />
                </div>
                <div className="min-w-0">
                  <StatusPill status={status} />
                  <h1 className="display mt-3 text-[2rem] leading-[1.05] text-ink">
                    {sw.name}
                  </h1>
                  <p className="mt-2 text-[12px] leading-relaxed text-muted">
                    {released
                      ? "This watch has already been released."
                      : paused
                        ? "This watch is paused."
                        : overdue
                          ? "The sand has run out. You are in the grace period."
                          : "The watch is still waiting for you."}
                  </p>
                </div>
              </div>

              <div
                className="mt-6 border-t pt-5"
                style={{ borderColor: "var(--line)" }}
              >
                {released ? (
                  <div className="space-y-4">
                    <p className="notice notice-error">
                      The grace period ended before this check-in. The release
                      is final.
                    </p>
                    <p className="text-[11.5px] leading-relaxed text-muted-2">
                      The messages were sent to the recipients and the release
                      vault is open.
                    </p>
                  </div>
                ) : paused ? (
                  <p className="notice">
                    The watch is paused, so the clock is not running. Resume it
                    from the watchtower if you want the schedule to continue.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-4 text-[11px]">
                      <div>
                        <p className="eyebrow text-[9px] text-muted-2">
                          {overdue ? "Release at" : "Next check-in"}
                        </p>
                        <p className="mt-1.5 text-ink">
                          {formatDateTime(
                            overdue ? sw.deadline_at : sw.next_check_in_at,
                            timezone,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="eyebrow text-[9px] text-muted-2">
                          {overdue ? "Grace remaining" : "Interval"}
                        </p>
                        <p className="mono mt-1.5 text-ink">
                          {overdue
                            ? formatDuration(sw.deadline_at - now)
                            : `${Math.round(sw.interval_seconds / 3600)}h`}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <FlashMessage flash={flash} />
                    </div>

                    <CheckinForm token={token} />
                  </>
                )}
              </div>
            </div>

            <p className="mt-5 text-center text-[10.5px] leading-relaxed text-muted-2">
              A check-in resets the hourglass from now. The deadline is shown in
              your configured timezone.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

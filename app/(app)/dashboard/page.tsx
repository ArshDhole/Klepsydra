import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { getDashboardStats, listRecentEvents, listSwitches } from "@/lib/data";
import { getDb } from "@/lib/db";
import { formatDateTime, switchStatus } from "@/lib/domain";
import { flashFromParams } from "@/lib/flash";
import { nowMs } from "@/lib/time";
import { ActivityFeed } from "@/components/activity-feed";
import { EmptyState } from "@/components/empty-state";
import { FlashMessage } from "@/components/flash-message";
import { PageHeader } from "@/components/page-header";
import { SwitchCard } from "@/components/switch-card";
import { SwitchHero } from "@/components/switch-hero";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "The watchtower",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const db = getDb();
  const switches = listSwitches(db);
  const stats = getDashboardStats(db);
  const events = listRecentEvents(db, 4);
  const params = await searchParams;
  const flash = flashFromParams(params);
  const serverNow = nowMs();

  const primary =
    switches.find((sw) => sw.state === "active") ??
    switches.find((sw) => sw.state === "paused") ??
    switches[0];

  const others = switches.filter((sw) => sw.id !== primary?.id);
  const primaryReady = Boolean(
    primary &&
      (primary.recipientCount > 0 ||
        primary.channelCount > 0 ||
        primary.hasWebhook),
  );

  let promiseBody =
    "No one is on this watch yet. Add a recipient, a channel, or a webhook so the release has somewhere to go.";
  if (primaryReady && primary) {
    if (primary.state === "triggered") {
      promiseBody =
        "This watch has been released. The vault and every delivery remain in the ledger.";
    } else if (primary.state === "paused") {
      promiseBody =
        "This watch is paused. Resume it when you are ready for the sand to move again.";
    } else {
      promiseBody = `Everything is in place. The next check-in is ${formatDateTime(
        primary.nextCheckInAt,
        owner.timezone,
      )}. If it passes, Klepsydra will speak for you.`;
    }
  }

  const anyOverdue = switches.some(
    (sw) => switchStatus(sw.state, sw.nextCheckInAt, serverNow) === "overdue",
  );
  const anyTriggered = switches.some((sw) => sw.state === "triggered");

  const heading = anyTriggered
    ? "A watch has been released."
    : anyOverdue
      ? "The sand is running low."
      : switches.length === 0
        ? "Set your first watch."
        : "All quiet.";

  const description =
    switches.length === 0
      ? "A watch is a promise with a deadline. Check in on your schedule; if you go silent, Klepsydra delivers what you left behind."
      : "The sand is moving. Check in before it runs out; if you do not, Klepsydra speaks for you.";

  return (
    <div>
      <PageHeader
        eyebrow="The watchtower"
        title={heading}
        description={description}
      >
        <Link href="/switches/new" className="btn btn-primary">
          New watch
        </Link>
      </PageHeader>

      <FlashMessage flash={flash} />

      {switches.length === 0 ? (
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <EmptyState
            title="Nothing is being watched yet."
            description="Create your first watch, add the people who should hear from you, and write the message they should receive. It takes about two minutes."
          >
            <Link href="/switches/new" className="btn btn-primary">
              Create a watch
            </Link>
            <Link href="/settings" className="btn btn-ghost">
              Configure email first
            </Link>
          </EmptyState>

          <aside className="card p-6">
            <p className="eyebrow">How it works</p>
            <ol className="mt-5 space-y-5">
              {[
                {
                  step: "01",
                  title: "Check in",
                  body: "One click from the dashboard, a link in your email, or a POST to your heartbeat URL.",
                },
                {
                  step: "02",
                  title: "Go quiet",
                  body: "At the deadline you get a reminder. The grace period is your last chance to stop it.",
                },
                {
                  step: "03",
                  title: "Release",
                  body: "Recipients receive their messages, webhooks fire, and the vault link opens.",
                },
              ].map((item) => (
                <li key={item.step} className="flex gap-4">
                  <span className="mono pt-0.5 text-[10px] text-sand-dim">
                    {item.step}
                  </span>
                  <div>
                    <p className="text-[13px] text-ink">{item.title}</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-2">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      ) : (
        <>
          {primary && (
            <div className="mt-8">
              <SwitchHero
                sw={primary}
                timezone={owner.timezone}
                serverNow={serverNow}
              />
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Active watches", value: stats.active },
              { label: "Recipients", value: stats.recipients },
              { label: "Watches released", value: stats.triggered },
              {
                label: "Open deliveries",
                value: stats.pending_deliveries,
                alert: stats.pending_deliveries > 0,
              },
            ].map((stat) => (
              <div key={stat.label} className="card-quiet px-4 py-3.5">
                <p className="eyebrow text-[8.5px] text-muted-2">{stat.label}</p>
                <p
                  className={`mono mt-1.5 text-xl ${
                    stat.alert ? "text-ember-bright" : "text-ink"
                  }`}
                >
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
            <div>
              {others.length > 0 ? (
                <>
                  <div className="mb-4 flex items-end justify-between">
                    <h2 className="display text-2xl text-ink">
                      Other watches
                    </h2>
                    <span className="eyebrow text-muted-2">
                      {others.length} more
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {others.map((sw) => (
                      <SwitchCard
                        key={sw.id}
                        sw={sw}
                        timezone={owner.timezone}
                        serverNow={serverNow}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="card flex h-full flex-col p-6">
                  <p className="eyebrow">The promise</p>
                  <p className="display mt-3 text-2xl leading-snug text-ink">
                    “The message is not the point. The point is that it arrives
                    when you cannot.”
                  </p>
                  <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
                    {promiseBody}
                  </p>
                  <div className="mt-auto pt-5">
                    <Link
                      href={`/switches/${primary?.id ?? ""}`}
                      className="btn btn-ghost"
                    >
                      Open the watch
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <aside className="card h-fit p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="display text-xl text-ink">Recent ledger</h2>
                <Link href="/activity" className="link text-[11px]">
                  View all
                </Link>
              </div>
              <div className="mt-2">
                <ActivityFeed
                  events={events}
                  timezone={owner.timezone}
                  compact
                />
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

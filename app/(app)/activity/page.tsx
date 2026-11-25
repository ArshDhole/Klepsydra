import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { listRecentEvents, listSwitches } from "@/lib/data";
import { getDb } from "@/lib/db";
import { ActivityFeed } from "@/components/activity-feed";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "The ledger",
};

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const db = getDb();
  const params = await searchParams;
  const selected =
    typeof params.switch === "string" ? params.switch : undefined;

  const switches = listSwitches(db);
  const allEvents = listRecentEvents(db, 300);
  const events = selected
    ? allEvents.filter((event) => event.switchId === selected)
    : allEvents;

  const selectedSwitch = selected
    ? switches.find((sw) => sw.id === selected)
    : undefined;

  const checkIns = events.filter((event) =>
    event.type.startsWith("switch.checked_in"),
  ).length;
  const releases = events.filter(
    (event) => event.type === "switch.triggered",
  ).length;
  const deliveryEvents = events.filter((event) =>
    event.type.startsWith("delivery."),
  ).length;

  return (
    <div>
      <PageHeader
        eyebrow="The ledger"
        title="Everything the sand has seen."
        description="A local, append-only record of check-ins, releases, recipient changes, deliveries, and settings. It never leaves this server unless you export it."
      >
        <Link href="/api/export" className="btn btn-ghost">
          Export JSON
        </Link>
      </PageHeader>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Entries shown", value: events.length },
          { label: "Check-ins", value: checkIns },
          { label: "Releases", value: releases },
          { label: "Delivery events", value: deliveryEvents },
        ].map((stat) => (
          <div key={stat.label} className="card-quiet px-4 py-3.5">
            <p className="eyebrow text-[8.5px] text-muted-2">{stat.label}</p>
            <p className="mono mt-1.5 text-xl text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.5fr_0.5fr]">
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">The record</p>
              <h2 className="display mt-2 text-2xl text-ink">
                {selectedSwitch ? selectedSwitch.name : "All watches"}
              </h2>
            </div>
            <span className="mono text-[10px] uppercase tracking-[0.16em] text-muted-2">
              {events.length} entries
            </span>
          </div>

          <div className="mt-5">
            <ActivityFeed
              events={events}
              timezone={owner.timezone}
              showSwitch={!selected}
            />
          </div>
        </section>

        <aside className="space-y-5">
          <div className="card p-5">
            <p className="eyebrow">Filter</p>
            <div className="mt-4 flex flex-col gap-1.5">
              <Link
                href="/activity"
                className="rounded-lg px-3 py-2 text-[12px] transition-colors"
                style={{
                  background: selected ? "transparent" : "rgba(30,58,42,0.08)",
                  color: selected ? "var(--muted)" : "var(--ink)",
                }}
              >
                All watches
              </Link>
              {switches.map((sw) => (
                <Link
                  key={sw.id}
                  href={`/activity?switch=${sw.id}`}
                  className="rounded-lg px-3 py-2 text-[12px] transition-colors"
                  style={{
                    background:
                      selected === sw.id
                        ? "rgba(30,58,42,0.08)"
                        : "transparent",
                    color:
                      selected === sw.id ? "var(--ink)" : "var(--muted)",
                  }}
                >
                  {sw.name}
                </Link>
              ))}
            </div>
          </div>

          {events.length === 0 && (
            <EmptyState
              title="The ledger is blank."
              description="Create a watch and check in once. The record will start here."
            >
              <Link href="/switches/new" className="btn btn-primary">
                New watch
              </Link>
            </EmptyState>
          )}

          <div className="card p-5">
            <p className="eyebrow">What is recorded</p>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-2">
              Event types and timestamps, never message bodies. Email contents
              live in the encrypted outbox. Recipient messages are decrypted
              only when a watch is released.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

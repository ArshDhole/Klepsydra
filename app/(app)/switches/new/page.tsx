import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getSettingsView } from "@/lib/settings";
import { NewSwitchForm } from "@/components/new-switch-form";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "New watch",
};

export default async function NewSwitchPage() {
  await requireOwner();
  const view = getSettingsView(getDb());
  const mailReady = view.smtpHost !== "";

  return (
    <div>
      <div className="mb-5">
        <Link
          href="/dashboard"
          className="mono text-[10px] uppercase tracking-[0.18em] text-muted-2 transition-colors hover:text-sand"
        >
          ← The watchtower
        </Link>
      </div>

      <PageHeader
        eyebrow="A new promise"
        title="Set another watch."
        description="Give the watch a name, a rhythm, and a grace period. You can add recipients and a release message as soon as it exists."
      />

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <section className="card p-6 sm:p-8">
          <NewSwitchForm />
        </section>

        <aside className="space-y-5">
          <div className="card p-6">
            <p className="eyebrow">Before you start</p>
            <ul className="mt-4 space-y-4 text-[12px] leading-relaxed text-muted">
              <li className="flex gap-3">
                <span className="mono pt-0.5 text-[9px] text-sand">01</span>
                <span>
                  A watch with no recipients still opens its vault and fires its
                  webhook, but nobody is emailed. Add at least one person.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mono pt-0.5 text-[9px] text-sand">02</span>
                <span>
                  The clock starts the moment you create the watch. Check in
                  before the first deadline.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mono pt-0.5 text-[9px] text-sand">03</span>
                <span>
                  Keep the interval longer than your longest likely absence.
                  The grace period is your last chance to stop a release.
                </span>
              </li>
            </ul>
          </div>

          {!mailReady && (
            <div className="card p-6">
              <p className="eyebrow" style={{ color: "var(--ember-bright)" }}>
                Email is not configured
              </p>
              <p className="mt-3 text-[12px] leading-relaxed text-muted">
                Reminders and final messages need SMTP. You can create the watch
                now and configure mail before the first deadline.
              </p>
              <Link href="/settings" className="btn btn-ghost mt-4">
                Open settings
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

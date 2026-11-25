import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/domain";
import { getSchedulerHealth } from "@/lib/scheduler";
import { getSettingsView } from "@/lib/settings";
import { VERSION } from "@/lib/version";
import {
  IdentityForm,
  MonitoringForm,
  PassphraseForm,
  SmtpForm,
} from "@/components/settings-forms";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const owner = await requireOwner();
  const db = getDb();
  const view = getSettingsView(db);
  const scheduler = getSchedulerHealth();

  return (
    <div>
      <PageHeader
        eyebrow="The keeper's table"
        title="Settings."
        description="Your identity, the mail route, the external watchdog, and the key that opens this instance. Everything stays local."
      >
        <Link href="/api/export" className="btn btn-ghost">
          Export data
        </Link>
      </PageHeader>

      <div className="settings-grid mt-8">
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The keeper</p>
            <h2 className="display mt-2 text-2xl text-ink">Identity</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Used in reminder emails, release messages, and every timestamp in
              the ledger.
            </p>
            <div className="mt-6">
              <IdentityForm
                name={owner.name}
                email={owner.email}
                timezone={owner.timezone}
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">The route</p>
                <h2 className="display mt-2 text-2xl text-ink">Email</h2>
              </div>
              <span
                className={`pill ${
                  view.smtpHost ? "pill-watching" : "pill-overdue"
                }`}
              >
                <span className="dot" />
                {view.smtpHost ? "configured" : "not configured"}
              </span>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              SMTP is the only way a watch can reach a recipient. Use an app
              password or a dedicated transactional provider.
            </p>
            <div className="mt-6">
              <SmtpForm view={view} />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The watchmen</p>
            <h2 className="display mt-2 text-2xl text-ink">Monitoring</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              A dead man&apos;s switch is only useful while the server is alive.
              Point the watchdog at an external uptime monitor.
            </p>
            <div className="mt-6">
              <MonitoringForm view={view} />
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The key</p>
            <h2 className="display mt-2 text-2xl text-ink">Passphrase</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              There is no username and no recovery email. If the passphrase is
              lost, the only way back in is a database restore.
            </p>
            <div className="mt-6">
              <PassphraseForm />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The vault</p>
            <h2 className="display mt-2 text-2xl text-ink">Data &amp; backup</h2>

            <div className="mt-4 space-y-3 text-[11.5px] leading-relaxed text-muted">
              <p>
                The database lives in <span className="mono">data/</span>. The
                encryption key lives beside it in{" "}
                <span className="mono">data/app-secret</span> unless you set{" "}
                <span className="mono">APP_SECRET</span>.
              </p>
              <p className="text-ember-bright">
                Back up the database and the secret together. Without the
                secret, every message and token is unreadable.
              </p>
              <p>
                Run <span className="mono">npm run backup</span> for a
                timestamped copy, or snapshot the entire{" "}
                <span className="mono">data/</span> directory while the app is
                stopped.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/api/export" className="btn btn-ghost btn-small">
                Export decrypted JSON
              </Link>
              <Link href="/outbox" className="btn btn-ghost btn-small">
                Open outbox
              </Link>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The engine</p>
            <h2 className="display mt-2 text-2xl text-ink">Instance</h2>

            <dl className="mt-4 space-y-3 text-[11.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-2">Version</dt>
                <dd className="mono text-ink">v{VERSION}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-2">Scheduler</dt>
                <dd
                  className={`mono ${
                    scheduler.running ? "text-sage" : "text-ember-bright"
                  }`}
                >
                  {scheduler.running ? "running" : "not running"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-2">Last tick</dt>
                <dd className="mono text-ink">
                  {scheduler.lastTickAt
                    ? formatDateTime(scheduler.lastTickAt, owner.timezone)
                    : "—"}
                </dd>
              </div>
              {scheduler.lastError && (
                <div>
                  <dt className="text-muted-2">Last error</dt>
                  <dd className="mt-1 break-words text-ember-bright">
                    {scheduler.lastError}
                  </dd>
                </div>
              )}
            </dl>

            <p className="mt-4 text-[10.5px] leading-relaxed text-muted-2">
              The in-process scheduler runs every 15 seconds. If you disable it,
              call <span className="mono">/api/cron</span> from an external cron
              with <span className="mono">CRON_SECRET</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

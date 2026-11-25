import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { listEmails } from "@/lib/data";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/domain";
import { flashFromParams } from "@/lib/flash";
import { getSettingsView } from "@/lib/settings";
import { clearOutboxAction } from "@/lib/actions/outbox";
import { ConfirmSubmit } from "@/components/submit-button";
import { EmptyState } from "@/components/empty-state";
import { FlashMessage } from "@/components/flash-message";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "The outbox",
};

const statusStyle: Record<"sent" | "failed" | "skipped", string> = {
  sent: "pill-watching",
  failed: "pill-triggered",
  skipped: "pill-paused",
};

export default async function OutboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const db = getDb();
  const emails = listEmails(db, 200);
  const view = getSettingsView(db);
  const flash = flashFromParams(await searchParams);

  const sent = emails.filter((email) => email.status === "sent").length;
  const failed = emails.filter((email) => email.status === "failed").length;
  const skipped = emails.filter((email) => email.status === "skipped").length;

  return (
    <div>
      <PageHeader
        eyebrow="The outbox"
        title="Every letter, kept local."
        description="Klepsydra records each email it sends or fails to send. Bodies are encrypted at rest and never leave this server."
      >
        {emails.length > 0 && (
          <form action={clearOutboxAction}>
            <ConfirmSubmit
              className="btn btn-danger btn-small"
              message="Clear the entire local outbox? This does not affect deliveries that are still pending."
              pendingText="Clearing…"
            >
              Clear outbox
            </ConfirmSubmit>
          </form>
        )}
      </PageHeader>

      <div className="mt-5">
        <FlashMessage flash={flash} />
      </div>

      {!view.smtpHost && (
        <p className="notice mb-6">
          SMTP is not configured, so queued emails are recorded as skipped.{" "}
          <Link href="/settings" className="link">
            Configure email
          </Link>{" "}
          to make reminders and releases reach the outside world.
        </p>
      )}

      <div className="mt-2 grid grid-cols-3 gap-3 sm:max-w-md">
        {[
          { label: "Sent", value: sent },
          { label: "Failed", value: failed },
          { label: "Skipped", value: skipped },
        ].map((stat) => (
          <div key={stat.label} className="card-quiet px-4 py-3.5">
            <p className="eyebrow text-[8.5px] text-muted-2">{stat.label}</p>
            <p className="mono mt-1.5 text-xl text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      {emails.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="The outbox is empty."
            description="No email has been attempted yet. Send a test from settings, or wait for a reminder or release."
          >
            <Link href="/settings" className="btn btn-ghost">
              Open settings
            </Link>
          </EmptyState>
        </div>
      ) : (
        <div className="mt-8 space-y-3">
          {emails.map((email) => (
            <details key={email.id} className="card group overflow-hidden">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13px] text-ink">
                      {email.subject}
                    </p>
                    {email.isTest && (
                      <span className="pill pill-paused">Test</span>
                    )}
                  </div>
                  <p className="mono mt-1 truncate text-[10.5px] text-muted-2">
                    to {email.to} · {formatDateTime(email.createdAt, owner.timezone)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`pill ${statusStyle[email.status]}`}>
                    <span className="dot" />
                    {email.status}
                  </span>
                  <span className="mono text-[10px] text-sand group-open:hidden">
                    open
                  </span>
                  <span className="mono hidden text-[10px] text-sand group-open:inline">
                    close
                  </span>
                </div>
              </summary>

              <div
                className="border-t p-4 sm:p-5"
                style={{ borderColor: "var(--line)" }}
              >
                {email.error && (
                  <p className="notice notice-error mb-4">{email.error}</p>
                )}
                <pre className="code max-h-[420px] overflow-auto whitespace-pre-wrap">
                  {email.body}
                </pre>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

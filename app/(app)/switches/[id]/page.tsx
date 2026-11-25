import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import {
  getHeartbeatToken,
  getReleaseMessage,
  getReleaseToken,
  getSwitchRow,
  getSwitchSummary,
  getWebhookSecret,
  listChannels,
  listDeliveries,
  listRecipients,
  listSwitchEvents,
} from "@/lib/data";
import { getDb } from "@/lib/db";
import {
  deliveryLabel,
  describeCadence,
  describeGrace,
  formatDateTime,
  formatRelative,
  switchStatus,
} from "@/lib/domain";
import { flashFromParams } from "@/lib/flash";
import { getSiteUrl } from "@/lib/settings";
import { nowMs } from "@/lib/time";
import type { DeliveryStatus } from "@/lib/types";
import { ActivityFeed } from "@/components/activity-feed";
import { ChannelsPanel } from "@/components/channels-panel";
import { CopyButton } from "@/components/copy-button";
import {
  ReleaseNowForm,
  TestDeliveryForm,
} from "@/components/danger-actions";
import { FlashMessage } from "@/components/flash-message";
import { Field } from "@/components/forms";
import { Hourglass } from "@/components/hourglass";
import { RecipientsPanel } from "@/components/recipients-panel";
import { ReleaseForm } from "@/components/release-form";
import { StatusPill } from "@/components/status-pill";
import { ConfirmSubmit, SubmitButton } from "@/components/submit-button";
import { SwitchHero } from "@/components/switch-hero";
import { SwitchSettingsForm } from "@/components/switch-settings-form";
import {
  deleteSwitchAction,
  pauseSwitchAction,
  resumeSwitchAction,
  retryDeliveryAction,
  rotateHeartbeatAction,
  rotateWebhookSecretAction,
} from "@/lib/actions/switches";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const sw = getSwitchSummary(getDb(), id);
  return { title: sw?.name ?? "Watch" };
}

const deliveryPill: Record<DeliveryStatus, string> = {
  pending: "pill-watching",
  sending: "pill-watching",
  retrying: "pill-overdue",
  sent: "pill-watching",
  failed: "pill-triggered",
  cancelled: "pill-paused",
};

export default async function SwitchDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const { id } = await params;
  const db = getDb();
  const sw = getSwitchRow(db, id);
  if (!sw) notFound();

  const summary = getSwitchSummary(db, id);
  if (!summary) notFound();

  const recipients = listRecipients(db, id);
  const channels = listChannels(db, id);
  const deliveries = listDeliveries(db, id, 30);
  const events = listSwitchEvents(db, id, 30);
  const paramsObject = await searchParams;
  const flash = flashFromParams(paramsObject);
  const siteUrl = getSiteUrl(db);
  const heartbeatToken = getHeartbeatToken(sw);
  const releaseToken = getReleaseToken(sw);
  const webhookSecret = getWebhookSecret(sw);
  const releaseMessage = getReleaseMessage(sw) ?? "";
  const now = nowMs();
  const status = switchStatus(sw.state, sw.next_check_in_at, now);
  const returnTo = `/switches/${sw.id}`;

  const heartbeatUrl = heartbeatToken
    ? `${siteUrl}/checkin/${heartbeatToken}`
    : null;
  const heartbeatApiUrl = heartbeatToken
    ? `${siteUrl}/api/heartbeat/${heartbeatToken}`
    : null;
  const vaultUrl = releaseToken ? `${siteUrl}/release/${releaseToken}` : null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="mono text-[10px] uppercase tracking-[0.18em] text-muted-2 transition-colors hover:text-sand"
        >
          ← The watchtower
        </Link>
        <Link
          href="/activity"
          className="mono text-[10px] uppercase tracking-[0.18em] text-muted-2 transition-colors hover:text-sand"
        >
          Full ledger
        </Link>
      </div>

      <SwitchHero
        sw={summary}
        timezone={owner.timezone}
        serverNow={now}
        returnTo={returnTo}
        showOpenLink={false}
      />

      <div className="mt-5">
        <FlashMessage flash={flash} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6" id="schedule">
            <p className="eyebrow">The rhythm</p>
            <h2 className="display mt-2 text-2xl text-ink">Schedule</h2>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted">
              {describeCadence(sw.interval_seconds)} ·{" "}
              {describeGrace(sw.grace_seconds)}. Next check-in{" "}
              {formatDateTime(sw.next_check_in_at, owner.timezone)}.
            </p>
            <div className="mt-6">
              <SwitchSettingsForm
                sw={summary}
                webhookUrl={sw.webhook_url}
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">The people</p>
                <h2 className="display mt-2 text-2xl text-ink">
                  Recipients
                </h2>
              </div>
              <span className="mono text-[10px] uppercase tracking-[0.16em] text-muted-2">
                {recipients.length} on this watch
              </span>
            </div>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted">
              Each person receives their own message when the watch is
              released. Messages are encrypted at rest and are never shown to
              the other recipients.
            </p>
            <div className="mt-5">
              <RecipientsPanel
                switchId={sw.id}
                recipients={recipients}
                timezone={owner.timezone}
                returnTo={returnTo}
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">The messengers</p>
                <h2 className="display mt-2 text-2xl text-ink">Channels</h2>
              </div>
              <span className="mono text-[10px] uppercase tracking-[0.16em] text-muted-2">
                {channels.filter((channel) => channel.enabled).length} active
              </span>
            </div>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted">
              Send the release message beyond email — to Discord, Slack,
              Telegram, WhatsApp, Instagram, or a signed bridge. Credentials are
              encrypted at rest and only leave this server when a message is
              delivered.
            </p>
            <div className="mt-5">
              <ChannelsPanel
                switchId={sw.id}
                channels={channels}
                returnTo={returnTo}
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <p className="eyebrow">The last word</p>
            <h2 className="display mt-2 text-2xl text-ink">
              Release vault
            </h2>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted">
              A private page that stays sealed while the watch is alive. If it
              is released, anyone with the link can open it.
            </p>
            <div className="mt-5">
              {vaultUrl ? (
                <ReleaseForm
                  switchId={sw.id}
                  message={releaseMessage}
                  vaultUrl={vaultUrl}
                />
              ) : (
                <p className="text-sm text-muted-2">
                  The vault token could not be decrypted. Save a release message
                  to create a new one.
                </p>
              )}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">The post</p>
                <h2 className="display mt-2 text-2xl text-ink">Deliveries</h2>
              </div>
              <TestDeliveryForm switchId={sw.id} />
            </div>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted">
              Every email, webhook, and channel attempt is recorded here. Tests
              are marked TEST and never release the watch.
            </p>

            {deliveries.length === 0 ? (
              <p className="mt-5 text-sm text-muted-2">
                Nothing has been queued yet. A delivery appears when the watch
                becomes overdue, is released, or a test is sent.
              </p>
            ) : (
              <ul className="mt-5 space-y-3">
                {deliveries.map((delivery) => (
                  <li
                    key={delivery.id}
                    className="rounded-xl border p-4"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[12.5px] text-ink">
                            {deliveryLabel(delivery)}
                          </p>
                          {delivery.isTest && (
                            <span className="pill pill-paused">Test</span>
                          )}
                        </div>
                        <p className="mono mt-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-2">
                          {formatRelative(delivery.createdAt, now)} ·{" "}
                          {delivery.attempts} attempt
                          {delivery.attempts === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span
                        className={`pill ${deliveryPill[delivery.status]}`}
                      >
                        <span className="dot" />
                        {delivery.status}
                      </span>
                    </div>

                    {delivery.lastError && (
                      <p className="mt-3 rounded-lg border border-line bg-[rgba(163,72,47,0.06)] p-2.5 text-[11px] leading-relaxed text-ember-bright">
                        {delivery.lastError}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p
                        className="mono text-[10px] text-muted-2"
                        title={formatDateTime(delivery.createdAt, owner.timezone)}
                      >
                        queued {formatDateTime(delivery.createdAt, owner.timezone)}
                      </p>
                      {(delivery.status === "failed" ||
                        delivery.status === "cancelled") && (
                        <form action={retryDeliveryAction}>
                          <input
                            type="hidden"
                            name="deliveryId"
                            value={delivery.id}
                          />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <SubmitButton
                            className="btn btn-ghost btn-small"
                            pendingText="Retrying…"
                          >
                            Retry
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">The pulse</p>
                <h2 className="display mt-2 text-xl text-ink">Check-in routes</h2>
              </div>
              <div className="w-11 shrink-0">
                <Hourglass
                  id={`detail-${sw.id}`}
                  progress={
                    status === "triggered"
                      ? 0
                      : Math.max(
                          0,
                          Math.min(
                            1,
                            (sw.next_check_in_at - now) /
                              Math.max(1, sw.interval_seconds * 1000),
                          ),
                        )
                  }
                  status={status}
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <StatusPill status={status} />
              <span className="mono text-[9.5px] uppercase tracking-[0.14em] text-muted-2">
                {sw.state}
              </span>
            </div>

            {heartbeatUrl && (
              <div className="mt-5">
                <p className="label">Private check-in page</p>
                <p className="mono break-all text-[10.5px] leading-relaxed text-forest">
                  {heartbeatUrl}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton value={heartbeatUrl} label="Copy link" />
                  <Link href={heartbeatUrl} className="btn btn-ghost btn-small">
                    Open page
                  </Link>
                </div>
              </div>
            )}

            {heartbeatApiUrl && (
              <div className="mt-5">
                <p className="label">Heartbeat API</p>
                <code className="code text-[10px]">
                  {`curl -X POST ${heartbeatApiUrl}`}
                </code>
                <div className="mt-2">
                  <CopyButton
                    value={`curl -X POST ${heartbeatApiUrl}`}
                    label="Copy curl"
                  />
                </div>
                <p className="hint">
                  A successful POST resets the clock. GET returns the current
                  state without checking in.
                </p>
              </div>
            )}

            <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--line)" }}>
              <p className="text-[11.5px] leading-relaxed text-muted-2">
                Rotating the heartbeat token invalidates the check-in page, the
                API URL, and every reminder link already sent.
              </p>
              <form action={rotateHeartbeatAction} className="mt-3">
                <input type="hidden" name="id" value={sw.id} />
                <ConfirmSubmit
                  className="btn btn-ghost btn-small"
                  message="Rotate the heartbeat token? Every existing check-in link and API URL will stop working."
                  pendingText="Rotating…"
                >
                  Rotate heartbeat token
                </ConfirmSubmit>
              </form>
            </div>
          </section>

          <section className="card p-5">
            <p className="eyebrow">The signal</p>
            <h2 className="display mt-2 text-xl text-ink">Webhook</h2>

            {sw.webhook_url ? (
              <>
                <p className="mono mt-3 break-all text-[10.5px] leading-relaxed text-forest">
                  {sw.webhook_url}
                </p>

                {webhookSecret && (
                  <div className="mt-4">
                    <p className="label">Signing secret</p>
                    <code className="code text-[10px]">{webhookSecret}</code>
                    <div className="mt-2">
                      <CopyButton value={webhookSecret} label="Copy secret" />
                    </div>
                  </div>
                )}

                <p className="mt-4 text-[11.5px] leading-relaxed text-muted-2">
                  Every request includes{" "}
                  <span className="mono">x-klepsydra-signature</span> in the form{" "}
                  <span className="mono">t=&lt;unix&gt;,v1=&lt;hmac&gt;</span>.
                  The HMAC is SHA-256 over{" "}
                  <span className="mono">timestamp.body</span>. Reject requests
                  older than five minutes.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <TestDeliveryForm switchId={sw.id} />
                  <form action={rotateWebhookSecretAction}>
                    <input type="hidden" name="id" value={sw.id} />
                    <ConfirmSubmit
                      className="btn btn-ghost btn-small"
                      message="Rotate the webhook secret? Update your receiver before the next delivery."
                      pendingText="Rotating…"
                    >
                      Rotate secret
                    </ConfirmSubmit>
                  </form>
                </div>
              </>
            ) : (
              <p className="mt-3 text-[12px] leading-relaxed text-muted-2">
                No webhook is configured. Add a URL in{" "}
                <a href="#schedule" className="link">
                  the schedule
                </a>{" "}
                to receive signed JSON when this watch becomes overdue or is
                released.
              </p>
            )}
          </section>

          <section className="card p-5">
            <p className="eyebrow">The ledger</p>
            <div className="flex items-center justify-between gap-3">
              <h2 className="display mt-2 text-xl text-ink">Recent activity</h2>
              <Link href="/activity" className="link text-[10.5px]">
                View all
              </Link>
            </div>
            <div className="mt-2">
              <ActivityFeed
                events={events.slice(0, 8)}
                timezone={owner.timezone}
                compact
                showSwitch={false}
              />
            </div>
          </section>

          <section
            className="card border p-5"
            style={{ borderColor: "rgba(163,72,47,0.24)" }}
          >
            <p className="eyebrow" style={{ color: "var(--ember-bright)" }}>
              The last resort
            </p>
            <h2 className="display mt-2 text-xl text-ink">Danger zone</h2>

            {sw.state === "active" && (
              <div className="mt-4 space-y-3">
                <p className="text-[11.5px] leading-relaxed text-muted-2">
                  Pause the watch to stop the clock without releasing it.
                </p>
                <form action={pauseSwitchAction}>
                  <input type="hidden" name="id" value={sw.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <SubmitButton
                    className="btn btn-ghost btn-small"
                    pendingText="Pausing…"
                  >
                    Pause this watch
                  </SubmitButton>
                </form>
              </div>
            )}

            {sw.state === "paused" && (
              <div className="mt-4 space-y-3">
                <p className="text-[11.5px] leading-relaxed text-muted-2">
                  The sand is held still. Resuming restarts the interval from
                  now.
                </p>
                <form action={resumeSwitchAction}>
                  <input type="hidden" name="id" value={sw.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <SubmitButton
                    className="btn btn-primary btn-small"
                    pendingText="Resuming…"
                  >
                    Resume this watch
                  </SubmitButton>
                </form>
              </div>
            )}

            {sw.state !== "triggered" && (
              <div
                className="mt-5 border-t pt-5"
                style={{ borderColor: "var(--line)" }}
              >
                <ReleaseNowForm switchId={sw.id} watchName={sw.name} />
              </div>
            )}

            {sw.state === "triggered" && sw.triggered_at && (
              <p className="mt-4 text-[11.5px] leading-relaxed text-muted-2">
                This watch was released on{" "}
                {formatDateTime(sw.triggered_at, owner.timezone)}. A release is
                final.
              </p>
            )}

            <div
              className="mt-5 border-t pt-5"
              style={{ borderColor: "var(--line)" }}
            >
              <form action={deleteSwitchAction} className="space-y-3">
                <input type="hidden" name="id" value={sw.id} />
                <Field
                  label="Delete this watch"
                  name="confirmation"
                  placeholder={`Type “${sw.name}” to delete`}
                  autoComplete="off"
                  hint="Deletes the schedule, recipients, deliveries, and tokens. The ledger keeps a deletion entry."
                  required
                />
                <ConfirmSubmit
                  className="btn btn-danger btn-small"
                  message={`Delete “${sw.name}” permanently? This removes every recipient message and cannot be undone.`}
                  pendingText="Deleting…"
                >
                  Delete permanently
                </ConfirmSubmit>
              </form>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

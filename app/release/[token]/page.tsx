import type { Metadata } from "next";
import Link from "next/link";
import {
  findSwitchByRelease,
  getOwner,
  getReleaseMessage,
} from "@/lib/data";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/domain";
import { Hourglass } from "@/components/hourglass";
import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "A sealed vault",
};

export default async function ReleasePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const db = getDb();
  const sw =
    token.length >= 10 && token.length <= 200
      ? findSwitchByRelease(db, token)
      : undefined;

  if (!sw) {
    return (
      <main className="shell flex min-h-screen flex-col items-center justify-center py-16 text-center">
        <div className="scene w-[130px] opacity-60">
          <Hourglass id="invalid-vault" progress={0} status="paused" />
        </div>
        <p className="eyebrow mt-8">Nothing here</p>
        <h1 className="display mt-4 text-4xl text-ink">
          This vault does not exist.
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
          The link may have been rotated, or the watch it belonged to was
          deleted. Nothing was released by opening it.
        </p>
        <Link href="/" className="btn btn-ghost mt-8">
          Open the watchtower
        </Link>
      </main>
    );
  }

  const owner = getOwner(db);
  const timezone = owner?.timezone ?? "UTC";
  const released = sw.state === "triggered";
  const message = released ? getReleaseMessage(sw) : null;

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute left-1/2 top-1/4 h-[560px] w-[560px] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background: released
            ? "rgba(168, 180, 154, 0.2)"
            : "rgba(168, 180, 154, 0.12)",
        }}
      />
      <div className="shell relative flex min-h-screen flex-col py-8">
        <div className="flex items-center justify-between">
          <Logo />
          <span className="mono text-[9px] uppercase tracking-[0.2em] text-muted-2">
            private vault
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          {released ? (
            <article className="w-full max-w-[680px]">
              <div className="text-center">
                <div className="scene mx-auto w-[92px] opacity-80">
                  <Hourglass
                    id={`vault-${sw.id}`}
                    progress={0}
                    status="triggered"
                  />
                </div>
                <p className="eyebrow mt-6" style={{ color: "var(--ember-bright)" }}>
                  Released
                </p>
                <h1 className="display mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-[3.2rem]">
                  The vault is open.
                </h1>
                <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                  {sw.name}
                  {sw.triggered_at
                    ? ` · released ${formatDateTime(sw.triggered_at, timezone)}`
                    : ""}
                </p>
              </div>

              {message ? (
                <div
                  className="mt-8 rounded-2xl border p-7 sm:p-10"
                  style={{
                    background:
                      "linear-gradient(160deg, #fffdf7 0%, #f6efe1 100%)",
                    borderColor: "rgba(23,35,27,0.12)",
                    color: "#17231b",
                    boxShadow:
                      "0 34px 80px -42px rgba(36,48,38,0.55), inset 0 1px 0 rgba(255,255,255,0.9)",
                  }}
                >
                  <p
                    className="mono text-[9px] uppercase tracking-[0.24em]"
                    style={{ color: "#6e5531" }}
                  >
                    A message left behind
                  </p>
                  <div
                    className="display mt-5 whitespace-pre-wrap text-[1.22rem] leading-[1.72]"
                    style={{ color: "#17231b" }}
                  >
                    {message}
                  </div>
                  <div
                    className="mt-8 border-t pt-5"
                    style={{ borderColor: "rgba(23,35,27,0.12)" }}
                  >
                    <p className="text-[13px]" style={{ color: "#576457" }}>
                      {owner?.name ?? "The keeper of this watch"}
                    </p>
                    {sw.triggered_at && (
                      <p
                        className="mono mt-1 text-[10px]"
                        style={{ color: "#7c867b" }}
                      >
                        {formatDateTime(sw.triggered_at, timezone)}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="card mt-8 p-7 text-center">
                  <p className="text-sm leading-relaxed text-muted">
                    This vault was released, but no release message was left in
                    it. The recipients still received their own messages by
                    email.
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <PrintButton />
                <Link href="/" className="btn btn-ghost btn-small">
                  Open the watchtower
                </Link>
              </div>

              <p className="mt-6 text-center text-[10px] leading-relaxed text-muted-2">
                This page was opened because the watch&apos;s grace period
                ended without a check-in, or the operator released it manually.
              </p>
            </article>
          ) : (
            <div className="w-full max-w-[480px] text-center">
              <div className="scene mx-auto w-[120px] opacity-70">
                <Hourglass
                  id={`vault-${sw.id}`}
                  progress={0.22}
                  status="paused"
                />
              </div>
              <p className="eyebrow mt-7">Sealed</p>
              <h1 className="display mt-3 text-[2.6rem] leading-[1.02] text-ink">
                This vault is still closed.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                {sw.name} is still being watched. This page will open only if
                the watch is released. Nothing is revealed by visiting it.
              </p>
              <div
                className="mx-auto mt-8 max-w-sm rounded-xl border p-4 text-[11px] leading-relaxed text-muted-2"
                style={{ borderColor: "var(--line)" }}
              >
                The message inside is encrypted at rest. It is decrypted only
                when the watch reaches its release state.
              </div>
              <Link href="/" className="btn btn-ghost mt-7">
                Open the watchtower
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

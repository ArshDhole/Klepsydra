import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionOwner } from "@/lib/auth";
import { isSetupComplete } from "@/lib/data";
import { getDb } from "@/lib/db";
import { Hourglass } from "@/components/hourglass";
import { Logo } from "@/components/logo";
import { SetupForm } from "@/components/setup-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Set up the watchtower",
};

export default async function SetupPage() {
  const db = getDb();
  if (isSetupComplete(db)) {
    const session = await getSessionOwner(db);
    redirect(session ? "/dashboard" : "/login");
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute -right-48 top-24 h-[620px] w-[620px] rounded-full blur-3xl"
        style={{ background: "rgba(168, 180, 154, 0.16)" }}
      />
      <div className="shell grid min-h-screen items-start gap-14 py-12 lg:grid-cols-[0.86fr_1.14fr]">
        <div className="hidden lg:sticky lg:top-16 lg:block">
          <div className="flex justify-center">
            <div className="scene w-[250px] opacity-95">
              <Hourglass id="setup" progress={1} status="watching" />
            </div>
          </div>
          <div className="mt-8 text-center">
            <p className="eyebrow">First run</p>
            <h1 className="display mt-4 text-[3.1rem] leading-[0.98] text-ink">
              Set the watch.
            </h1>
            <p className="mx-auto mt-5 max-w-sm text-sm leading-relaxed text-muted">
              One passphrase, one email, one deadline. You can add more watches,
              recipients, and delivery routes once the watchtower is yours.
            </p>
          </div>

          <div
            className="mx-auto mt-10 max-w-sm border-t pt-6 text-[11px] leading-relaxed text-muted-2"
            style={{ borderColor: "var(--line)" }}
          >
            <p>
              Klepsydra has no hosted service and no account system. This
              instance lives on your server, under your control.
            </p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[640px]">
          <div className="flex justify-center lg:justify-start">
            <Logo />
          </div>

          <div className="card mt-8 p-6 sm:p-8">
            <p className="eyebrow">The watchtower</p>
            <h2 className="display mt-3 text-[2rem] leading-tight text-ink">
              Establish the keeper.
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              This happens once. Afterward, the passphrase is the only way in.
            </p>

            <SetupForm />
          </div>
        </div>
      </div>
    </main>
  );
}

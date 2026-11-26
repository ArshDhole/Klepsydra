import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionOwner } from "@/lib/auth";
import { isSetupComplete } from "@/lib/data";
import { getDb } from "@/lib/db";
import { Hourglass } from "@/components/hourglass";
import { LoginForm } from "@/components/login-form";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

const features = [
  "Messages encrypted at rest with AES-256-GCM.",
  "Email, signed webhooks, and a sealed release vault.",
  "One owner. One server. No third-party account.",
];

export default async function LoginPage() {
  const db = getDb();
  if (!isSetupComplete(db)) redirect("/setup");
  const session = await getSessionOwner(db);
  if (session) redirect("/dashboard");

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute -left-40 top-1/3 h-[560px] w-[560px] rounded-full blur-3xl"
        style={{ background: "rgba(168, 180, 154, 0.18)" }}
      />
      <div className="shell grid min-h-screen items-center gap-14 py-12 lg:grid-cols-[1.02fr_0.98fr]">
        <div className="hidden lg:block">
          <div className="flex items-center gap-10">
            <div className="scene w-[230px] shrink-0 opacity-95">
              <Hourglass id="login" progress={0.64} status="watching" />
            </div>
            <div className="max-w-md">
              <p className="eyebrow">A dead man&apos;s switch</p>
              <h1 className="display mt-4 text-[3.4rem] leading-[0.98] text-ink">
                Your silence
                <br />
                has a deadline.
              </h1>
              <p className="mt-5 text-sm leading-relaxed text-muted">
                Klepsydra holds what should not disappear with you. Check in on
                your schedule. If you go quiet past the grace period, it
                releases your messages to the people who matter.
              </p>
            </div>
          </div>

          <ul className="mt-12 grid max-w-lg gap-3">
            {features.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-3 text-[12.5px] leading-relaxed text-muted"
              >
                <span
                  className="mt-[7px] h-1 w-1 shrink-0 rounded-full"
                  style={{ background: "var(--sand)" }}
                />
                {feature}
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-[430px]">
          <div className="flex justify-center lg:justify-start">
            <Logo />
          </div>

          <div className="card mt-8 p-7 sm:p-8">
            <p className="eyebrow">The watchtower</p>
            <h2 className="display mt-3 text-[2rem] leading-tight text-ink">
              Enter your passphrase.
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              One key. No username. No recovery email.
            </p>

            <LoginForm />
          </div>

          <p className="mt-5 text-center text-[10.5px] leading-relaxed text-muted-2">
            Self-hosted by design. Your messages, recipients, and schedule stay
            on this server.
          </p>
        </div>
      </div>
    </main>
  );
}

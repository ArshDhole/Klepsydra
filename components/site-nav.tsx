"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "./logo";

const links = [
  { href: "/dashboard", label: "Watch" },
  { href: "/activity", label: "Ledger" },
  { href: "/outbox", label: "Outbox" },
  { href: "/settings", label: "Settings" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/switches");
  }
  return pathname === href;
}

export function SiteNav({ ownerName }: { ownerName: string }) {
  const pathname = usePathname();
  const initial = ownerName.trim().charAt(0).toUpperCase() || "K";

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        borderColor: "var(--line)",
        background: "rgba(247, 242, 232, 0.82)",
        backdropFilter: "blur(18px)",
      }}
    >
      <div className="shell flex h-[70px] items-center justify-between gap-5">
        <Link href="/dashboard" aria-label="Klepsydra dashboard">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary">
          {links.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className="relative rounded-full px-3.5 py-2 text-[12.5px] transition-colors"
                style={{ color: active ? "var(--ink)" : "var(--muted)" }}
              >
                {link.label}
                {active && (
                  <span
                    className="absolute inset-x-3.5 -bottom-[1px] h-px"
                    style={{ background: "var(--forest)" }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-muted-2 md:flex">
            <span className="dot text-sage" />
            private
          </span>
          <span
            className="seal h-8 w-8 text-[11px] font-medium"
            title={ownerName}
            aria-hidden="true"
          >
            {initial}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="btn btn-ghost btn-small"
              title="Sign out"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>

      <nav
        className="shell flex gap-1 overflow-x-auto pb-2 sm:hidden"
        aria-label="Primary mobile"
      >
        {links.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-[12px]"
              style={{
                color: active ? "#f8f3e8" : "var(--muted)",
                background: active ? "var(--forest)" : "transparent",
              }}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

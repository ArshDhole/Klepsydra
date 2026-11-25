import { requireOwner } from "@/lib/auth";
import { VERSION } from "@/lib/version";
import { SiteNav } from "@/components/site-nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const owner = await requireOwner();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav ownerName={owner.name} />
      <main className="shell w-full flex-1 py-8 sm:py-10">{children}</main>
      <footer
        className="border-t py-6"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="shell flex flex-col items-center justify-between gap-3 text-[10px] uppercase tracking-[0.16em] text-muted-2 sm:flex-row">
          <span>Klepsydra · self-hosted dead man&apos;s switch</span>
          <span>
            v{VERSION} · your data stays on this server
          </span>
        </div>
      </footer>
    </div>
  );
}

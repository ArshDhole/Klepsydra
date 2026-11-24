import Link from "next/link";
import { Hourglass } from "@/components/hourglass";

export default function NotFound() {
  return (
    <main className="shell flex min-h-screen flex-col items-center justify-center py-20 text-center">
      <div className="w-[150px] opacity-80">
        <Hourglass id="not-found" progress={0.18} status="paused" />
      </div>
      <p className="eyebrow mt-8">Nothing here</p>
      <h1 className="display mt-4 text-4xl text-ink sm:text-5xl">
        The sand moved on.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        This page does not exist, or it was sealed away. Nothing was released by
        opening it.
      </p>
      <Link href="/" className="btn btn-ghost mt-8">
        Return to the watchtower
      </Link>
    </main>
  );
}

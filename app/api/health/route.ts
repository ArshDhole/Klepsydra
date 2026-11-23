import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSchedulerHealth } from "@/lib/scheduler";
import { VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();

  try {
    const db = getDb();
    db.prepare("SELECT 1 AS ok").get();
    const scheduler = getSchedulerHealth();

    return NextResponse.json(
      {
        status: "ok",
        version: VERSION,
        uptimeSeconds: Math.floor(process.uptime()),
        database: "ok",
        scheduler: {
          running: scheduler.running,
          lastTickAt: scheduler.lastTickAt,
        },
        responseTimeMs: Date.now() - startedAt,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { status: "error", version: VERSION },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}

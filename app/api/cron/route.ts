import { NextResponse } from "next/server";
import { constantTimeEqual } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { runTick } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const queryKey = new URL(request.url).searchParams.get("key") ?? "";
  const provided = bearer || queryKey;

  if (!provided || !constantTimeEqual(provided, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const result = await runTick(getDb());
    return NextResponse.json(
      { ok: true, ...result, ranAt: Date.now() },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Tick failed.",
      },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

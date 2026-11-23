import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { findSwitchByHeartbeat } from "@/lib/data";
import { getDb } from "@/lib/db";
import {
  checkInSwitch,
  getSchedulerHealth,
  runTick,
  triggerSwitch,
} from "@/lib/scheduler";

export const dynamic = "force-dynamic";

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

type RouteContext = { params: Promise<{ token: string }> };

function switchState(sw: {
  id: string;
  name: string;
  state: string;
  interval_seconds: number;
  grace_seconds: number;
  last_check_in_at: number;
  next_check_in_at: number;
  deadline_at: number;
}) {
  return {
    id: sw.id,
    name: sw.name,
    state: sw.state,
    intervalSeconds: sw.interval_seconds,
    graceSeconds: sw.grace_seconds,
    lastCheckInAt: sw.last_check_in_at,
    nextCheckInAt: sw.next_check_in_at,
    deadlineAt: sw.deadline_at,
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (token.length < 10 || token.length > 200) {
    return noStore({ ok: false, error: "not_found" }, 404);
  }

  const db = getDb();
  const sw = findSwitchByHeartbeat(db, token);
  if (!sw) return noStore({ ok: false, error: "not_found" }, 404);

  return noStore({
    ok: true,
    serverTime: Date.now(),
    scheduler: getSchedulerHealth(),
    switch: switchState(sw),
  });
}

export async function POST(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  if (token.length < 10 || token.length > 200) {
    return noStore({ ok: false, error: "not_found" }, 404);
  }

  const db = getDb();
  const sw = findSwitchByHeartbeat(db, token);
  if (!sw) return noStore({ ok: false, error: "not_found" }, 404);

  const result = checkInSwitch(db, sw.id, Date.now(), "api");

  if (result.ok) {
    const updated = findSwitchByHeartbeat(db, token);
    revalidatePath("/dashboard");
    revalidatePath("/activity");
    revalidatePath(`/switches/${sw.id}`);
    return noStore({
      ok: true,
      checkedInAt: Date.now(),
      switch: updated ? switchState(updated) : null,
    });
  }

  if (result.reason === "released") {
    triggerSwitch(db, sw.id, Date.now(), { reason: "deadline" });
    await runTick(db);
    revalidatePath("/dashboard");
    revalidatePath("/activity");
    revalidatePath(`/switches/${sw.id}`);
    return noStore(
      {
        ok: false,
        error: "deadline_passed",
        message: "The grace period has ended. The watch was released.",
      },
      409,
    );
  }

  return noStore(
    {
      ok: false,
      error: result.reason,
      message:
        result.reason === "paused"
          ? "This watch is paused. Resume it from the dashboard before checking in."
          : "This watch has already been released.",
    },
    409,
  );
}

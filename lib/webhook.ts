import { webhookSignature } from "./crypto";

export type WebhookPayload = {
  event: "switch.overdue" | "switch.triggered" | "switch.test";
  version: 1;
  test: boolean;
  sentAt: string;
  switch: {
    id: string;
    name: string;
    description: string;
    state: string;
    intervalSeconds: number;
    graceSeconds: number;
  };
  schedule: {
    nextCheckInAt: string;
    deadlineAt: string;
    triggeredAt: string | null;
  };
};

export function buildWebhookPayload(input: {
  event: WebhookPayload["event"];
  test: boolean;
  switch: {
    id: string;
    name: string;
    description: string;
    state: string;
    interval_seconds: number;
    grace_seconds: number;
    next_check_in_at: number;
    deadline_at: number;
    triggered_at: number | null;
  };
  now?: number;
}): WebhookPayload {
  const now = input.now ?? Date.now();
  return {
    event: input.event,
    version: 1,
    test: input.test,
    sentAt: new Date(now).toISOString(),
    switch: {
      id: input.switch.id,
      name: input.switch.name,
      description: input.switch.description,
      state: input.switch.state,
      intervalSeconds: input.switch.interval_seconds,
      graceSeconds: input.switch.grace_seconds,
    },
    schedule: {
      nextCheckInAt: new Date(input.switch.next_check_in_at).toISOString(),
      deadlineAt: new Date(input.switch.deadline_at).toISOString(),
      triggeredAt: input.switch.triggered_at
        ? new Date(input.switch.triggered_at).toISOString()
        : null,
    },
  };
}

export function verifyWebhookSignature(input: {
  secret: string;
  header: string;
  body: string;
  toleranceSeconds?: number;
  now?: number;
}): boolean {
  const parts = Object.fromEntries(
    input.header
      .split(",")
      .map((part) => part.trim().split("="))
      .filter((pair): pair is [string, string] => pair.length === 2),
  );

  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp)) return false;

  const tolerance = input.toleranceSeconds ?? 300;
  const nowSeconds = Math.floor((input.now ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestamp) > tolerance) return false;

  const expected = webhookSignature(input.secret, timestamp, input.body);
  const provided = parts.v1 ?? "";
  if (provided.length !== expected.length) return false;

  // Constant-time comparison without importing Node's crypto into docs examples.
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return mismatch === 0;
}

export type WebhookResult = {
  ok: boolean;
  statusCode: number | null;
  error: string | null;
};

export async function sendWebhook(input: {
  url: string;
  secret: string;
  payload: WebhookPayload;
  deliveryId: string;
}): Promise<WebhookResult> {
  const body = JSON.stringify(input.payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = webhookSignature(input.secret, timestamp, body);

  try {
    const response = await fetch(input.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Klepsydra/0.1 (+https://github.com/klepsydra/klepsydra)",
        "x-klepsydra-event": input.payload.event,
        "x-klepsydra-delivery": input.deliveryId,
        "x-klepsydra-signature": `t=${timestamp},v1=${signature}`,
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        statusCode: response.status,
        error: `HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
      };
    }

    await response.body?.cancel().catch(() => undefined);
    return { ok: true, statusCode: response.status, error: null };
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

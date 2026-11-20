import type { DatabaseSync } from "node:sqlite";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomToken, sha256 } from "./crypto";
import { getOwner, purgeExpiredSessions } from "./data";
import { getDb } from "./db";
import type { OwnerRow } from "./types";

export const SESSION_COOKIE = "klepsydra_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LAST_SEEN_WRITE_INTERVAL_MS = 60 * 60 * 1000;

export async function getClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return requestHeaders.get("x-real-ip") ?? "unknown";
}

async function requestIsHttps(): Promise<boolean> {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const requestHeaders = await headers();
  const proto = requestHeaders.get("x-forwarded-proto");
  return proto?.split(",")[0]?.trim() === "https";
}

export async function createSession(
  db: DatabaseSync,
  input: { ip: string; userAgent: string | null },
): Promise<void> {
  purgeExpiredSessions(db);

  const token = randomToken(32);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.prepare(
    `INSERT INTO sessions (id, created_at, expires_at, last_seen_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(sha256(token), now, expiresAt, now, input.ip, input.userAgent);

  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: await requestIsHttps(),
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function destroySession(db: DatabaseSync): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sha256(token));
  }
  cookieStore.delete(SESSION_COOKIE);
}

export type SessionOwner = {
  owner: OwnerRow;
  sessionId: string;
};

export async function getSessionOwner(
  db: DatabaseSync = getDb(),
): Promise<SessionOwner | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const sessionId = sha256(token);
  const now = Date.now();
  const session = db
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(sessionId) as
    | { id: string; expires_at: number; last_seen_at: number }
    | undefined;

  if (!session) return null;

  if (session.expires_at <= now) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return null;
  }

  const owner = getOwner(db);
  if (!owner) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return null;
  }

  if (now - session.last_seen_at > LAST_SEEN_WRITE_INTERVAL_MS) {
    db.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?").run(
      now,
      sessionId,
    );
  }

  return { owner, sessionId };
}

export async function requireOwner(): Promise<OwnerRow> {
  const session = await getSessionOwner();
  if (!session) redirect("/login");
  return session.owner;
}

export async function requireOwnerApi(
  db: DatabaseSync,
): Promise<OwnerRow | null> {
  const session = await getSessionOwner(db);
  return session?.owner ?? null;
}

/* ------------------------------------------------------------------ */
/* Login throttling                                                    */
/* ------------------------------------------------------------------ */

type Attempt = {
  count: number;
  windowStartedAt: number;
  blockedUntil: number;
};

const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

const globalForRateLimit = globalThis as unknown as {
  __klepsydraLoginAttempts?: Map<string, Attempt>;
};

function attempts(): Map<string, Attempt> {
  if (!globalForRateLimit.__klepsydraLoginAttempts) {
    globalForRateLimit.__klepsydraLoginAttempts = new Map();
  }
  return globalForRateLimit.__klepsydraLoginAttempts;
}

export function loginRateStatus(
  key: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSeconds: number } {
  const map = attempts();
  const attempt = map.get(key);
  if (!attempt) return { allowed: true, retryAfterSeconds: 0 };

  if (attempt.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((attempt.blockedUntil - now) / 1000),
    };
  }

  if (now - attempt.windowStartedAt > RATE_WINDOW_MS) {
    map.delete(key);
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const map = attempts();
  const existing = map.get(key);

  if (!existing || now - existing.windowStartedAt > RATE_WINDOW_MS) {
    map.set(key, {
      count: 1,
      windowStartedAt: now,
      blockedUntil: 0,
    });
    return;
  }

  existing.count += 1;
  if (existing.count >= MAX_FAILURES) {
    existing.blockedUntil = now + RATE_WINDOW_MS;
    existing.count = 0;
    existing.windowStartedAt = now;
  }
}

export function clearLoginFailures(key: string): void {
  attempts().delete(key);
}

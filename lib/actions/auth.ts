"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  clearLoginFailures,
  createSession,
  destroySession,
  getClientIp,
  loginRateStatus,
  recordLoginFailure,
  requireOwner,
} from "../auth";
import {
  encryptText,
  hashPassphrase,
  randomToken,
  sha256,
  verifyPassphrase,
} from "../crypto";
import { addEvent, getOwner } from "../data";
import { getDb } from "../db";
import { log } from "../log";
import {
  durationsFromInput,
  firstError,
  formToObject,
  loginSchema,
  passphraseChangeSchema,
  setupSchema,
  type FormState,
} from "../validation";

async function sessionContext() {
  const requestHeaders = await headers();
  return {
    ip: await getClientIp(),
    userAgent: requestHeaders.get("user-agent"),
  };
}

export async function setupAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = setupSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  if (getOwner(db)) {
    redirect("/login");
  }

  const data = parsed.data;
  const { intervalSeconds, graceSeconds } = durationsFromInput(
    data.intervalValue,
    data.intervalUnit,
    data.graceValue,
    data.graceUnit,
  );

  let passphraseHash: string;
  try {
    passphraseHash = await hashPassphrase(data.passphrase);
  } catch (error) {
    log("error", "setup.hash_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not secure the passphrase. Please try again." };
  }

  const now = Date.now();
  const switchId = crypto.randomUUID();
  const heartbeatToken = randomToken(32);
  const releaseToken = randomToken(24);
  const nextCheckInAt = now + intervalSeconds * 1000;
  const deadlineAt = nextCheckInAt + graceSeconds * 1000;

  try {
    db.exec("BEGIN IMMEDIATE");
    if (getOwner(db)) {
      db.exec("ROLLBACK");
      return { error: "This watchtower has already been set up." };
    }

    db.prepare(
      `INSERT INTO owner (id, name, email, timezone, passphrase_hash, created_at, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?)`,
    ).run(data.name, data.email, data.timezone, passphraseHash, now, now);

    db.prepare(
      `INSERT INTO switches
        (id, name, description, state, interval_seconds, grace_seconds,
         last_check_in_at, next_check_in_at, deadline_at, triggered_at,
         reminder_sent_at, heartbeat_hash, heartbeat_enc, webhook_url,
         webhook_secret_enc, release_message_enc, release_hash, release_enc,
         created_at, updated_at)
       VALUES (?, ?, '', 'active', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, '', NULL, NULL, ?, ?, ?, ?)`,
    ).run(
      switchId,
      data.switchName,
      intervalSeconds,
      graceSeconds,
      now,
      nextCheckInAt,
      deadlineAt,
      sha256(heartbeatToken),
      encryptText(heartbeatToken),
      sha256(releaseToken),
      encryptText(releaseToken),
      now,
      now,
    );

    addEvent(db, {
      switchId: null,
      type: "owner.created",
      detail: { timezone: data.timezone },
      now,
    });
    addEvent(db, {
      switchId,
      type: "switch.created",
      detail: {
        intervalSeconds,
        graceSeconds,
        via: "setup",
      },
      now,
    });

    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // The transaction may already be rolled back.
    }
    log("error", "setup.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not create the watchtower. Please try again." };
  }

  try {
    const context = await sessionContext();
    await createSession(db, context);
  } catch (error) {
    log("error", "setup.session_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/login");
  }

  redirect("/dashboard");
}

export async function loginAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const db = getDb();
  if (!getOwner(db)) redirect("/setup");

  const ip = await getClientIp();
  const rate = loginRateStatus(ip);
  if (!rate.allowed) {
    const minutes = Math.ceil(rate.retryAfterSeconds / 60);
    return {
      error: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  const parsed = loginSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const owner = getOwner(db);
  if (!owner) redirect("/setup");

  const valid = await verifyPassphrase(parsed.data.passphrase, owner.passphrase_hash);
  if (!valid) {
    recordLoginFailure(ip);
    return { error: "That passphrase does not open this watchtower." };
  }

  clearLoginFailures(ip);

  try {
    const context = await sessionContext();
    await createSession(db, context);
  } catch (error) {
    log("error", "login.session_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not start a session. Please try again." };
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  const db = getDb();
  await destroySession(db);
  redirect("/login");
}

export async function changePassphraseAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const owner = await requireOwner();
  const db = getDb();

  const parsed = passphraseChangeSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const valid = await verifyPassphrase(
    parsed.data.current,
    owner.passphrase_hash,
  );
  if (!valid) return { error: "The current passphrase is not correct." };

  let nextHash: string;
  try {
    nextHash = await hashPassphrase(parsed.data.next);
  } catch (error) {
    log("error", "passphrase.hash_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not secure the new passphrase. Please try again." };
  }

  const now = Date.now();
  try {
    db.exec("BEGIN IMMEDIATE");
    db.prepare(
      "UPDATE owner SET passphrase_hash = ?, updated_at = ? WHERE id = 1",
    ).run(nextHash, now);
    db.prepare("DELETE FROM sessions").run();
    addEvent(db, {
      switchId: null,
      type: "owner.passphrase_changed",
      now,
    });
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore.
    }
    log("error", "passphrase.update_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not change the passphrase. Please try again." };
  }

  try {
    const context = await sessionContext();
    await createSession(db, context);
  } catch (error) {
    log("error", "passphrase.session_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/login");
  }

  return {
    ok: "Passphrase changed. Every other session has been signed out.",
  };
}

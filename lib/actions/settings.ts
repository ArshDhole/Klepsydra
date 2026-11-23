"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "../auth";
import { encryptText } from "../crypto";
import { addEvent, deleteSetting, setSetting } from "../data";
import { getDb } from "../db";
import { deliverEmail, renderTestEmail } from "../email";
import { log } from "../log";
import { getMailConfig } from "../settings";
import {
  firstError,
  formToObject,
  identitySchema,
  monitoringSchema,
  smtpSchema,
  type FormState,
} from "../validation";

export async function saveIdentityAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = identitySchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  try {
    db.prepare(
      `UPDATE owner SET name = ?, email = ?, timezone = ?, updated_at = ?
       WHERE id = 1`,
    ).run(
      parsed.data.name,
      parsed.data.email,
      parsed.data.timezone,
      Date.now(),
    );
    addEvent(db, {
      switchId: null,
      type: "owner.settings_updated",
      detail: { section: "identity" },
    });
  } catch (error) {
    log("error", "settings.identity_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not save your details. Please try again." };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: "Your details were saved." };
}

export async function saveSmtpAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();

  if (process.env.SMTP_HOST) {
    return {
      error:
        "SMTP is managed by environment variables on this instance. Change SMTP_HOST to edit it here.",
    };
  }

  const parsed = smtpSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  const data = parsed.data;
  const clearPassword = formData.get("clearPassword") === "on";

  try {
    setSetting(db, "smtp_host", data.host ?? "");
    setSetting(db, "smtp_port", String(data.port));
    setSetting(db, "smtp_secure", data.secure ? "true" : "false");
    setSetting(db, "smtp_user", data.user ?? "");
    setSetting(db, "smtp_from", data.from ?? "");

    if (clearPassword) {
      deleteSetting(db, "smtp_pass_enc");
    } else if ((data.pass ?? "") !== "") {
      setSetting(db, "smtp_pass_enc", encryptText(data.pass ?? ""));
    }

    if (!data.host) {
      deleteSetting(db, "smtp_pass_enc");
    }

    addEvent(db, {
      switchId: null,
      type: "owner.settings_updated",
      detail: { section: "smtp", configured: Boolean(data.host) },
    });
  } catch (error) {
    log("error", "settings.smtp_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not save the mail settings. Please try again." };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return {
    ok: data.host
      ? "Mail settings saved. Send a test email to confirm the route."
      : "Mail settings cleared. Reminders and releases will not be emailed until SMTP is configured.",
  };
}

export async function saveMonitoringAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = monitoringSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = getDb();
  try {
    setSetting(db, "site_url", parsed.data.siteUrl);
    setSetting(db, "watchdog_url", parsed.data.watchdogUrl ?? "");
    addEvent(db, {
      switchId: null,
      type: "owner.settings_updated",
      detail: {
        section: "monitoring",
        watchdog: Boolean(parsed.data.watchdogUrl),
      },
    });
  } catch (error) {
    log("error", "settings.monitoring_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { error: "Could not save the monitoring settings. Please try again." };
  }

  revalidatePath("/settings");
  return {
    ok: parsed.data.watchdogUrl
      ? "Monitoring saved. Klepsydra will ping the watchdog every five minutes."
      : "Monitoring saved. Add a watchdog URL to monitor this instance from outside.",
  };
}

export async function sendTestEmailAction(
  _previous: FormState,
  _formData: FormData,
): Promise<FormState> {
  void _previous;
  void _formData;
  const owner = await requireOwner();
  const db = getDb();
  const mail = getMailConfig(db, owner);

  if (!mail.configured) {
    return { error: "Configure SMTP first, then send a test email." };
  }

  const rendered = renderTestEmail({
    ownerName: owner.name,
    timezone: owner.timezone,
  });

  const result = await deliverEmail(db, mail, {
    ...rendered,
    to: owner.email,
    isTest: true,
    fromName: "Klepsydra",
  });

  revalidatePath("/outbox");
  revalidatePath("/settings");

  if (result.ok) {
    return { ok: `Test email sent to ${owner.email}.` };
  }

  return {
    error: result.error
      ? `The test email failed: ${result.error}`
      : "The test email failed. Check the outbox for details.",
  };
}

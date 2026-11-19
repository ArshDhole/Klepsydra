import type { DatabaseSync } from "node:sqlite";
import { decryptText } from "./crypto";
import { getOwner, getSetting, setSetting } from "./data";
import { envSiteUrl } from "./env";
import type { OwnerRow } from "./types";

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  configured: boolean;
  fromEnvironment: boolean;
};

export type SettingsView = {
  siteUrl: string;
  siteUrlFromEnvironment: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpFrom: string;
  hasSmtpPassword: boolean;
  smtpFromEnvironment: boolean;
  watchdogUrl: string;
  watchdogLastPingAt: number | null;
  watchdogLastError: string | null;
};

function envBool(value: string | undefined): boolean | null {
  if (value === undefined) return null;
  return value === "1" || value.toLowerCase() === "true";
}

export function getSiteUrl(db: DatabaseSync): string {
  return (
    envSiteUrl ??
    getSetting(db, "site_url") ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

export function getMailConfig(
  db: DatabaseSync,
  owner: OwnerRow,
): MailConfig {
  const envHost = process.env.SMTP_HOST;

  if (envHost) {
    return {
      host: envHost,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: envBool(process.env.SMTP_SECURE) ?? false,
      user: process.env.SMTP_USER ?? "",
      pass: process.env.SMTP_PASS ?? "",
      from: process.env.MAIL_FROM ?? owner.email,
      configured: true,
      fromEnvironment: true,
    };
  }

  const encryptedPassword = getSetting(db, "smtp_pass_enc");
  let password = "";
  if (encryptedPassword) {
    try {
      password = decryptText(encryptedPassword);
    } catch {
      password = "";
    }
  }

  const host = getSetting(db, "smtp_host") ?? "";
  const from = getSetting(db, "smtp_from") ?? owner.email;

  return {
    host,
    port: Number(getSetting(db, "smtp_port") ?? 587),
    secure: getSetting(db, "smtp_secure") === "true",
    user: getSetting(db, "smtp_user") ?? "",
    pass: password,
    from,
    configured: host !== "" && from !== "",
    fromEnvironment: false,
  };
}

export function getWatchdogUrl(db: DatabaseSync): string {
  return getSetting(db, "watchdog_url") ?? "";
}

export function getWatchdogState(db: DatabaseSync): {
  lastPingAt: number | null;
  lastError: string | null;
} {
  const lastPingAt = getSetting(db, "watchdog_last_ping_at");
  return {
    lastPingAt: lastPingAt ? Number(lastPingAt) : null,
    lastError: getSetting(db, "watchdog_last_error"),
  };
}

export function getSettingsView(db: DatabaseSync): SettingsView {
  const owner = getOwner(db);
  const mail = owner
    ? getMailConfig(db, owner)
    : {
        host: "",
        port: 587,
        secure: false,
        user: "",
        from: "",
        fromEnvironment: false,
        configured: false,
        pass: "",
      };
  const watchdog = getWatchdogState(db);

  return {
    siteUrl: getSiteUrl(db),
    siteUrlFromEnvironment: Boolean(envSiteUrl),
    smtpHost: mail.host,
    smtpPort: mail.port,
    smtpSecure: mail.secure,
    smtpUser: mail.user,
    smtpFrom: mail.from,
    hasSmtpPassword: Boolean(getSetting(db, "smtp_pass_enc")),
    smtpFromEnvironment: mail.fromEnvironment,
    watchdogUrl: getWatchdogUrl(db),
    watchdogLastPingAt: watchdog.lastPingAt,
    watchdogLastError: watchdog.lastError,
  };
}

export function recordWatchdogPing(
  db: DatabaseSync,
  at: number,
  error: string | null,
) {
  setSetting(db, "watchdog_last_ping_at", String(at));
  if (error) setSetting(db, "watchdog_last_error", error);
  else setSetting(db, "watchdog_last_error", "");
}

import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import nodemailer from "nodemailer";
import { encryptText } from "./crypto";
import { formatDateTime } from "./domain";
import type { MailConfig } from "./settings";

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

export type DeliveryResult = {
  ok: boolean;
  status: "sent" | "failed" | "skipped";
  error: string | null;
};

const CREAM = "#f6f0e4";
const INK = "#1c1914";
const MUTED = "#7d7464";
const SAND = "#b98b45";
const LINE = "#e2d6c1";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function paragraphs(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br>");
}

function layout(input: {
  heading: string;
  intro: string;
  body: string;
  footer?: string;
}): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:${CREAM};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.intro)}</div>
    <div style="max-width:580px;margin:0 auto;padding:44px 26px 36px;background:${CREAM};color:${INK};">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:0.26em;text-transform:uppercase;color:${SAND};">
        Klepsydra &middot; dead man's switch
      </div>
      <h1 style="margin:18px 0 0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:31px;line-height:1.2;letter-spacing:-0.02em;color:${INK};">
        ${escapeHtml(input.heading)}
      </h1>
      <p style="margin:16px 0 0;font-family:Georgia,serif;font-size:16px;line-height:1.6;color:${MUTED};">
        ${escapeHtml(input.intro)}
      </p>
      <div style="margin-top:28px;padding-top:26px;border-top:1px solid ${LINE};font-family:Georgia,serif;font-size:16px;line-height:1.7;color:${INK};">
        ${input.body}
      </div>
      ${
        input.footer
          ? `<div style="margin-top:30px;padding-top:18px;border-top:1px solid ${LINE};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${MUTED};">${input.footer}</div>`
          : ""
      }
      <div style="margin-top:24px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:${MUTED};">
        Sent by Klepsydra, a self-hosted dead man's switch. This message was generated automatically.
      </div>
    </div>
  </body>
</html>`;
}

function button(url: string, label: string): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;margin:22px 0 4px;padding:14px 24px;background:${INK};color:${CREAM};font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a>`;
}

function detailRow(label: string, value: string): string {
  return `<tr>
    <td style="padding:7px 18px 7px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${MUTED};white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:7px 0;font-family:'Courier New',monospace;font-size:13px;color:${INK};vertical-align:top;">${escapeHtml(value)}</td>
  </tr>`;
}

export function renderReminderEmail(input: {
  ownerName: string;
  switchName: string;
  graceSeconds: number;
  nextCheckInAt: number;
  deadlineAt: number;
  timezone: string;
  checkinUrl: string;
}): RenderedEmail {
  const subject = `Still with us? Check in for “${input.switchName}”`;
  const deadline = formatDateTime(input.deadlineAt, input.timezone);
  const due = formatDateTime(input.nextCheckInAt, input.timezone);

  const text = [
    `${input.ownerName},`,
    "",
    `The sand for “${input.switchName}” ran out on ${due}.`,
    `You are now in the grace period. If you do not check in, the release happens on ${deadline}.`,
    "",
    `Check in here: ${input.checkinUrl}`,
    "",
    "If you are okay, reset the hourglass. If you are not, this is the last call.",
  ].join("\n");

  const html = layout({
    heading: "The sand is running low.",
    intro: `${input.ownerName}, the watch “${input.switchName}” is waiting for you.`,
    body: `
      <p style="margin:0 0 18px;">The check-in deadline passed on <strong>${escapeHtml(due)}</strong>. You are inside the grace period now.</p>
      <table style="border-collapse:collapse;margin:0 0 20px;">
        ${detailRow("Check-in was due", due)}
        ${detailRow("Release at", deadline)}
      </table>
      <p style="margin:0 0 4px;">If you are okay, open the link below and press the button. That resets the hourglass.</p>
      ${button(input.checkinUrl, "I'm still here")}
      <p style="margin:16px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:${MUTED};word-break:break-all;">${escapeHtml(input.checkinUrl)}</p>
      <p style="margin:22px 0 0;color:${MUTED};font-size:14px;">If you are not okay, this is the last call. Nothing else is required.</p>
    `,
  });

  return { subject, text, html };
}

export function renderRecipientEmail(input: {
  ownerName: string;
  ownerEmail: string;
  switchName: string;
  recipientName: string;
  message: string;
  triggeredAt: number;
  timezone: string;
  isTest: boolean;
}): RenderedEmail {
  const subject = input.isTest
    ? `[TEST] A message from ${input.ownerName}`
    : `A message from ${input.ownerName}`;

  const released = formatDateTime(input.triggeredAt, input.timezone);
  const intro = input.isTest
    ? `This is a test of the Klepsydra switch “${input.switchName}”. No real release has happened.`
    : `${input.ownerName} entrusted this message to Klepsydra and did not check in before the deadline. It is being released to you now.`;

  const text = [
    `${input.recipientName},`,
    "",
    input.isTest
      ? `This is a TEST for the switch “${input.switchName}”. No real release has happened.`
      : `${input.ownerName} entrusted this message to Klepsydra and did not check in before the deadline. It is being released to you now.`,
    "",
    "—",
    "",
    input.message,
    "",
    "—",
    "",
    `Released ${released}.`,
    input.isTest
      ? "This is only a test."
      : `If this seems wrong, please contact ${input.ownerName} at ${input.ownerEmail} directly.`,
  ].join("\n");

  const html = layout({
    heading: input.isTest ? "This is only a test." : "A message was left for you.",
    intro,
    body: `
      ${
        input.isTest
          ? `<p style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${SAND};">TEST DELIVERY &middot; NO SWITCH WAS RELEASED</p>`
          : ""
      }
      <div style="padding:22px 24px;background:#efe6d5;border-left:2px solid ${SAND};font-family:Georgia,serif;font-size:17px;line-height:1.75;color:${INK};">
        ${paragraphs(input.message)}
      </div>
      <table style="border-collapse:collapse;margin:24px 0 0;">
        ${detailRow("Switch", input.switchName)}
        ${detailRow(input.isTest ? "Test run" : "Released", released)}
      </table>
      <p style="margin:22px 0 0;font-size:14px;color:${MUTED};">
        ${
          input.isTest
            ? "This was a test. Nobody needs to act on it."
            : `If this seems wrong, please contact ${escapeHtml(input.ownerName)} at <a href="mailto:${escapeHtml(input.ownerEmail)}" style="color:${SAND};">${escapeHtml(input.ownerEmail)}</a> directly.`
        }
      </p>
    `,
    footer:
      "Klepsydra is a self-hosted tool. The operator of this instance is responsible for its uptime, configuration, and the accuracy of its schedule.",
  });

  return { subject, text, html };
}

export function renderTestEmail(input: {
  ownerName: string;
  timezone: string;
}): RenderedEmail {
  const now = formatDateTime(Date.now(), input.timezone);
  return {
    subject: "Klepsydra test email",
    text: `Your Klepsydra instance can send email.\n\nSent ${now}.\n\nIf you received this, SMTP is configured correctly.`,
    html: layout({
      heading: "The mail route works.",
      intro: `${input.ownerName}, your Klepsydra instance can reach the outside world.`,
      body: `<p style="margin:0;">This is a test email. SMTP is configured correctly. Reminders and final messages will use the same route.</p>
        <table style="border-collapse:collapse;margin:22px 0 0;">${detailRow("Sent", now)}</table>`,
    }),
  };
}

function fromHeader(from: string, displayName: string): string {
  if (from.includes("<")) return from;
  return `"${displayName.replaceAll('"', "")}" <${from}>`;
}

/**
 * Sends an email (or records a skipped/failed attempt) and writes it to the
 * local outbox. The outbox is encrypted at rest and never leaves this server.
 */
export async function deliverEmail(
  db: DatabaseSync,
  config: MailConfig,
  email: RenderedEmail & {
    to: string;
    isTest: boolean;
    deliveryId?: string | null;
    fromName?: string;
    replyTo?: string;
  },
): Promise<DeliveryResult> {
  let status: "sent" | "failed" | "skipped" = "failed";
  let error: string | null = null;

  if (!config.configured) {
    status = "skipped";
    error = "SMTP is not configured.";
  } else {
    try {
      const transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: config.user
          ? { user: config.user, pass: config.pass }
          : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        tls: { minVersion: "TLSv1.2" },
      });

      await transporter.sendMail({
        from: fromHeader(config.from, email.fromName ?? "Klepsydra"),
        to: email.to,
        replyTo: email.replyTo,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      status = "sent";
    } catch (sendError) {
      error =
        sendError instanceof Error ? sendError.message : String(sendError);
    }
  }

  db.prepare(
    `INSERT INTO emails
      (id, to_address, subject, body_enc, status, error, is_test, delivery_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    email.to,
    email.subject,
    encryptText(email.text),
    status,
    error,
    email.isTest ? 1 : 0,
    email.deliveryId ?? null,
    Date.now(),
  );

  return { ok: status === "sent", status, error };
}

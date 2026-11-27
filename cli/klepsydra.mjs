#!/usr/bin/env node
/**
 * Klepsydra command line helper.
 *
 *   npm run checkin -- checkin <heartbeat-token-or-url>
 *   npm run checkin -- status
 *   npm run checkin -- status <heartbeat-token>
 *   npm run checkin -- list
 *   npm run checkin -- tick
 *
 * `list` and `status` read the local SQLite database directly. `checkin` and
 * `tick` call the running instance so the scheduler stays authoritative.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const root = process.cwd();
const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(root, "data"));
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(dataDir, "klepsydra.db");

function argValue(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return null;
  return process.argv[index + 1] ?? null;
}

const siteUrl = (
  argValue("site") ??
  process.env.SITE_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

function fail(message) {
  console.error(`\n  ✗ ${message}\n`);
  process.exit(1);
}

function openDb() {
  if (!fs.existsSync(databasePath)) {
    fail(
      `No database at ${databasePath}. Start Klepsydra once, or set DATA_DIR / DATABASE_PATH.`,
    );
  }
  return new DatabaseSync(databasePath, { readOnly: true });
}

function duration(ms) {
  if (ms <= 0) return "now";
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function dateTime(ms, timezone) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone || "UTC",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

function stateOf(row, now) {
  if (row.state === "triggered") return "released";
  if (row.state === "paused") return "paused";
  if (now >= row.deadline_at) return "due";
  if (now >= row.next_check_in_at) return "grace";
  return "watching";
}

function printSwitch(row, now, timezone, detailed) {
  const state = stateOf(row, now);
  const marker =
    state === "watching"
      ? "●"
      : state === "grace"
        ? "◐"
        : state === "released"
          ? "×"
          : state === "paused"
            ? "‖"
            : "!";

  console.log(`  ${marker} ${row.name}`);
  if (state === "released") {
    console.log(
      `    released ${row.triggered_at ? dateTime(row.triggered_at, timezone) : ""}`.trimEnd(),
    );
  } else if (state === "paused") {
    console.log("    paused — check-ins are disabled until you resume");
  } else if (state === "grace") {
    console.log(
      `    grace period — release in ${duration(row.deadline_at - now)}`,
    );
  } else {
    console.log(
      `    next check-in in ${duration(row.next_check_in_at - now)} · release in ${duration(row.deadline_at - now)}`,
    );
  }

  if (detailed) {
    console.log(
      `    check-in ${dateTime(row.next_check_in_at, timezone)} · release ${dateTime(row.deadline_at, timezone)}`,
    );
    console.log(
      `    every ${duration(row.interval_seconds * 1000)} · ${duration(row.grace_seconds * 1000)} grace · id ${row.id}`,
    );
  }
}

function commandList() {
  const db = openDb();
  try {
    const owner = db.prepare("SELECT timezone FROM owner WHERE id = 1").get();
    const rows = db
      .prepare(
        `SELECT s.*,
          (SELECT COUNT(*) FROM recipients r WHERE r.switch_id = s.id) AS recipient_count,
          (SELECT COUNT(*) FROM channels c WHERE c.switch_id = s.id AND c.enabled = 1) AS channel_count
         FROM switches s
         ORDER BY CASE s.state WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
                  s.next_check_in_at ASC`,
      )
      .all();
    const now = Date.now();

    console.log(`\n  Klepsydra · ${rows.length} watch${rows.length === 1 ? "" : "es"}\n`);
    if (rows.length === 0) {
      console.log("  No watches yet. Create one in the dashboard.\n");
      return;
    }
    for (const row of rows) {
      printSwitch(row, now, owner?.timezone, false);
      console.log(
        `    ${row.recipient_count} recipient${row.recipient_count === 1 ? "" : "s"} · ${row.channel_count} channel${row.channel_count === 1 ? "" : "s"}`,
      );
      console.log("");
    }
  } finally {
    db.close();
  }
}

function commandStatus(token) {
  if (token) {
    return commandRemoteStatus(token);
  }

  const db = openDb();
  try {
    const owner = db.prepare("SELECT timezone FROM owner WHERE id = 1").get();
    const rows = db
      .prepare(
        "SELECT * FROM switches ORDER BY CASE state WHEN 'active' THEN 0 ELSE 1 END, next_check_in_at ASC",
      )
      .all();
    const now = Date.now();

    console.log(`\n  Klepsydra status\n`);
    if (rows.length === 0) {
      console.log("  No watches configured.\n");
      return;
    }
    for (const row of rows) {
      printSwitch(row, now, owner?.timezone, true);
      console.log("");
    }
    const pending = db
      .prepare(
        "SELECT COUNT(*) AS count FROM deliveries WHERE status IN ('pending', 'retrying', 'failed')",
      )
      .get();
    console.log(
      `  ${pending.count} deliver${pending.count === 1 ? "y" : "ies"} need attention · ${databasePath}\n`,
    );
  } finally {
    db.close();
  }
}

async function commandRemoteStatus(token) {
  const response = await request(`${siteUrl}/api/heartbeat/${encodeURIComponent(token)}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    fail(body.message || body.error || `HTTP ${response.status}`);
  }
  const sw = body.switch;
  console.log(`\n  ${sw.name}\n`);
  console.log(`  state       ${sw.state}`);
  console.log(`  check-in    ${dateTime(sw.nextCheckInAt, "UTC")} UTC`);
  console.log(`  release     ${dateTime(sw.deadlineAt, "UTC")} UTC`);
  console.log(
    `  scheduler   ${body.scheduler?.running ? "running" : "stopped"} · last tick ${body.scheduler?.lastTickAt ? dateTime(body.scheduler.lastTickAt, "UTC") : "never"}`,
  );
  console.log("");
}

async function request(url, init) {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        "user-agent": "Klepsydra-CLI/0.1",
        ...(init?.headers ?? {}),
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    fail(
      `Could not reach ${url}. Is Klepsydra running?\n    ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function tokenFrom(input) {
  const trimmed = input.trim();
  if (trimmed.includes("/")) {
    const parts = trimmed.split(/[?#]/)[0].split("/").filter(Boolean);
    return parts[parts.length - 1] ?? "";
  }
  return trimmed;
}

async function commandCheckin(input) {
  if (!input) fail("Usage: npm run checkin -- checkin <heartbeat-token-or-url>");
  const token = tokenFrom(input);
  if (token.length < 10) fail("That does not look like a heartbeat token.");

  const response = await request(
    `${siteUrl}/api/heartbeat/${encodeURIComponent(token)}`,
    { method: "POST" },
  );
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    fail(body.message || body.error || `HTTP ${response.status}`);
  }

  const sw = body.switch;
  console.log(`\n  ✓ Checked in: ${sw.name}`);
  console.log(`    next check-in ${dateTime(sw.nextCheckInAt, "UTC")} UTC`);
  console.log(`    release at    ${dateTime(sw.deadlineAt, "UTC")} UTC\n`);
}

async function commandTick() {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    fail("CRON_SECRET is not set. Add it to .env to use the tick command.");
  }

  const response = await request(`${siteUrl}/api/cron`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    fail(body.message || body.error || `HTTP ${response.status}`);
  }
  console.log(
    `\n  ✓ Tick complete · triggered ${body.triggered ?? 0} · reminders ${body.reminders ?? 0} · sent ${body.sent ?? 0} · failed ${body.failed ?? 0}\n`,
  );
}

function usage() {
  console.log(`
  Klepsydra CLI

    npm run checkin -- checkin <token|url>   Check in through the heartbeat API
    npm run checkin -- status [token]        Show local watches, or one remote watch
    npm run checkin -- list                  List watches with a short summary
    npm run checkin -- tick                  Run a scheduler tick (needs CRON_SECRET)

  Options
    --site <url>    Override SITE_URL for checkin, tick, and remote status
`);
}

const [command, ...rest] = process.argv.slice(2);

try {
  switch (command) {
    case "checkin":
      await commandCheckin(rest.find((value) => !value.startsWith("--")));
      break;
    case "status":
      await commandStatus(rest.find((value) => !value.startsWith("--")));
      break;
    case "list":
      commandList();
      break;
    case "tick":
      await commandTick();
      break;
    case "help":
    case "--help":
    case "-h":
    case undefined:
      usage();
      break;
    default:
      fail(`Unknown command "${command}". Try: npm run checkin -- help`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

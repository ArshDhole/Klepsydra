#!/usr/bin/env node
/**
 * Seeds a local Klepsydra database with a polished demo.
 *
 * Usage:
 *   1. Start the app once so it creates data/klepsydra.db.
 *   2. Stop the app.
 *   3. npm run seed:demo
 *   4. npm run dev
 *
 * The script never deletes anything outside the Klepsydra tables. It requires
 * the schema created by the app, so it cannot drift from the migrations.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const root = process.cwd();
const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(root, "data"));
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(dataDir, "klepsydra.db");
const siteUrl = (process.env.SITE_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);

const DEMO_PASSPHRASE = "klepsydra-demo-2026";
const DEMO_EMAIL = "arsh@example.com";
const DEMO_NAME = "Arsh Sharma";
const DEMO_TIMEZONE = "Asia/Kolkata";
const WATCH_ID = "6e78ee47-7f87-4fe0-be4a-236f386e8747";

const RELEASE_MESSAGE = `If you are reading this, the watch has opened and I am not there to explain. I am sorry. I hope the last thing I left you was not a silence.

The house is yours to keep or sell. The passwords are in the blue notebook, and the songs are in the playlist called “for the long way home.” Do not let the paperwork swallow the first month. Ask Maya for help; she is better at this than I ever was.

Do not hold the funeral in the church. Take everyone to the beach at the point, at sunset. Play the loud songs. Let the kids stay up too late. Tell the stories where I am ridiculous, not noble.

I loved you in every ordinary way I knew how. That was the whole of it.

— Arsh`;

const MAYA_MESSAGE = `Maya — if you are reading this, I did not make it back to the shore. Do not be sad for too long. Take the blue notebook from the desk, the one with the pressed fern inside. It has the words I could not say out loud. Look after everyone, and let yourself be looked after too.

With all my love,
Arsh`;

const DEV_MESSAGE = `Dev — you always said I owed you one more road trip. Consider this the rain check. Take the bike out on the coast road for me, stop at the place with the bad coffee, and do not rush back. Thank you for being the steadiest person I know.

Arsh`;

function fail(message) {
  console.error(`\n  ✗ ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(databasePath)) {
  fail(
    `No database at ${databasePath}.\n    Start the app once (npm run dev), open it, then stop it and run this script again.`,
  );
}

const secretPath = path.join(dataDir, "app-secret");
let secret = process.env.APP_SECRET;
if (!secret) {
  if (!fs.existsSync(secretPath)) {
    fail(
      `No APP_SECRET and no ${secretPath}. Start the app once so it can create one, or set APP_SECRET.`,
    );
  }
  secret = fs.readFileSync(secretPath, "utf8").trim();
}
if (Buffer.byteLength(secret, "utf8") < 32) {
  fail("APP_SECRET must be at least 32 characters.");
}

const key = Buffer.from(
  crypto.hkdfSync(
    "sha256",
    secret,
    "klepsydra",
    "klepsydra:content-encryption:v1",
    32,
  ),
);

function encryptText(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

function hashPassphrase(passphrase) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(passphrase.normalize("NFKC"), salt, 32, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 128 * 1024 * 1024,
  });
  return [
    "scrypt",
    "32768",
    "8",
    "1",
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

function token() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

const schema = db
  .prepare("SELECT value FROM meta WHERE key = 'schema_version'")
  .get();
if (!schema) {
  db.close();
  fail(
    "This database has no Klepsydra schema. Start the app once, then run this script again.",
  );
}

const now = Date.now();
const DAY = 86_400_000;
const lastCheckIn = now - 2 * DAY;
const nextCheckIn = lastCheckIn + 7 * DAY;
const deadline = nextCheckIn + 2 * DAY;

const heartbeatToken = token();
const releaseToken = token();

db.exec("BEGIN IMMEDIATE");
try {
  db.exec(`
    DELETE FROM emails;
    DELETE FROM deliveries;
    DELETE FROM events;
    DELETE FROM channels;
    DELETE FROM recipients;
    DELETE FROM switches;
    DELETE FROM sessions;
    DELETE FROM settings;
    DELETE FROM owner;
  `);

  db.prepare(
    `INSERT INTO owner
      (id, name, email, timezone, passphrase_hash, created_at, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?)`,
  ).run(
    DEMO_NAME,
    DEMO_EMAIL,
    DEMO_TIMEZONE,
    hashPassphrase(DEMO_PASSPHRASE),
    now - 5 * DAY,
    now,
  );

  db.prepare(
    `INSERT INTO switches
      (id, name, description, state, interval_seconds, grace_seconds,
       last_check_in_at, next_check_in_at, deadline_at, triggered_at,
       reminder_sent_at, heartbeat_hash, heartbeat_enc, webhook_url,
       webhook_secret_enc, release_message_enc, release_hash, release_enc,
       created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, '', NULL,
       ?, ?, ?, ?, ?)`,
  ).run(
    WATCH_ID,
    "Letters for the people I love",
    "For the people who would need to know, if I go quiet.",
    7 * 24 * 60 * 60,
    2 * 24 * 60 * 60,
    lastCheckIn,
    nextCheckIn,
    deadline,
    hashToken(heartbeatToken),
    encryptText(heartbeatToken),
    encryptText(RELEASE_MESSAGE),
    hashToken(releaseToken),
    encryptText(releaseToken),
    now - 5 * DAY,
    now,
  );

  const insertRecipient = db.prepare(
    `INSERT INTO recipients
      (id, switch_id, name, email, message_enc, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  insertRecipient.run(
    crypto.randomUUID(),
    WATCH_ID,
    "Maya Sharma",
    "maya@example.com",
    encryptText(MAYA_MESSAGE),
    now - 4 * DAY,
    now - 4 * DAY,
  );
  insertRecipient.run(
    crypto.randomUUID(),
    WATCH_ID,
    "Dev Patel",
    "dev@example.com",
    encryptText(DEV_MESSAGE),
    now - 4 * DAY,
    now - 4 * DAY,
  );

  const insertChannel = db.prepare(
    `INSERT INTO channels
      (id, switch_id, kind, label, config_enc, enabled, notify_on_overdue,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertChannel.run(
    crypto.randomUUID(),
    WATCH_ID,
    "discord",
    "Discord — inner circle",
    encryptText(
      JSON.stringify({
        url: "https://discord.com/api/webhooks/1234567890/demo-token",
      }),
    ),
    1,
    1,
    now - 2 * DAY,
    now - 2 * DAY,
  );
  insertChannel.run(
    crypto.randomUUID(),
    WATCH_ID,
    "bridge",
    "Zapier — archive",
    encryptText(
      JSON.stringify({
        url: "https://hooks.zapier.com/hooks/catch/1234567/demo",
        secret: "demo-bridge-secret-change-me",
      }),
    ),
    0,
    0,
    now - 2 * DAY,
    now - 2 * DAY,
  );

  const insertEvent = db.prepare(
    `INSERT INTO events (id, switch_id, type, detail, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  insertEvent.run(
    crypto.randomUUID(),
    null,
    "owner.created",
    JSON.stringify({ name: DEMO_NAME }),
    now - 5 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "switch.created",
    JSON.stringify({ webhook: false }),
    now - 5 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "recipient.added",
    JSON.stringify({ name: "Maya Sharma" }),
    now - 4 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "recipient.added",
    JSON.stringify({ name: "Dev Patel" }),
    now - 4 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "switch.release_updated",
    JSON.stringify({
      characters: RELEASE_MESSAGE.length,
      configured: true,
      active: true,
    }),
    now - 3 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "channel.added",
    JSON.stringify({
      channelKind: "discord",
      label: "Discord — inner circle",
    }),
    now - 2 * DAY,
  );
  insertEvent.run(
    crypto.randomUUID(),
    WATCH_ID,
    "channel.added",
    JSON.stringify({ channelKind: "bridge", label: "Zapier — archive" }),
    now - 2 * DAY,
  );

  db.prepare("INSERT INTO settings (key, value) VALUES ('site_url', ?)").run(
    siteUrl,
  );

  db.exec("COMMIT");
} catch (error) {
  try {
    db.exec("ROLLBACK");
  } catch {
    // Ignore.
  }
  db.close();
  fail(error instanceof Error ? error.message : String(error));
}

db.close();

console.log(`
  Klepsydra demo seeded.

  Passphrase   ${DEMO_PASSPHRASE}
  Owner        ${DEMO_NAME} <${DEMO_EMAIL}>
  Watch        Letters for the people I love
  Watch id     ${WATCH_ID}
  Check-in     ${siteUrl}/checkin/${heartbeatToken}
  Release      ${siteUrl}/release/${releaseToken}

  Start the app with: npm run dev
`);

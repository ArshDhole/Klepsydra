import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { databasePath } from "./env";

const migrations: Array<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: `
      CREATE TABLE owner (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        timezone TEXT NOT NULL,
        passphrase_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        ip TEXT,
        user_agent TEXT
      );
      CREATE INDEX sessions_expires ON sessions(expires_at);

      CREATE TABLE switches (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT 'active'
          CHECK (state IN ('active', 'paused', 'triggered')),
        interval_seconds INTEGER NOT NULL,
        grace_seconds INTEGER NOT NULL,
        last_check_in_at INTEGER NOT NULL,
        next_check_in_at INTEGER NOT NULL,
        deadline_at INTEGER NOT NULL,
        triggered_at INTEGER,
        reminder_sent_at INTEGER,
        heartbeat_hash TEXT NOT NULL,
        heartbeat_enc TEXT NOT NULL,
        webhook_url TEXT NOT NULL DEFAULT '',
        webhook_secret_enc TEXT,
        release_message_enc TEXT,
        release_hash TEXT,
        release_enc TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX switches_state ON switches(state);
      CREATE INDEX switches_deadline ON switches(deadline_at);

      CREATE TABLE recipients (
        id TEXT PRIMARY KEY,
        switch_id TEXT NOT NULL REFERENCES switches(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        message_enc TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX recipients_switch ON recipients(switch_id);

      CREATE TABLE deliveries (
        id TEXT PRIMARY KEY,
        switch_id TEXT NOT NULL REFERENCES switches(id) ON DELETE CASCADE,
        kind TEXT NOT NULL
          CHECK (kind IN ('recipient_email', 'owner_reminder', 'webhook')),
        recipient_id TEXT REFERENCES recipients(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'sending', 'retrying', 'sent', 'failed', 'cancelled')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL,
        last_error TEXT,
        payload_enc TEXT,
        is_test INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        sent_at INTEGER
      );
      CREATE INDEX deliveries_due ON deliveries(status, next_attempt_at);
      CREATE INDEX deliveries_switch ON deliveries(switch_id, created_at DESC);

      CREATE TABLE events (
        id TEXT PRIMARY KEY,
        switch_id TEXT REFERENCES switches(id) ON DELETE SET NULL,
        type TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL
      );
      CREATE INDEX events_created ON events(created_at DESC);
      CREATE INDEX events_switch ON events(switch_id, created_at DESC);

      CREATE TABLE emails (
        id TEXT PRIMARY KEY,
        to_address TEXT NOT NULL,
        subject TEXT NOT NULL,
        body_enc TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
        error TEXT,
        is_test INTEGER NOT NULL DEFAULT 0,
        delivery_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX emails_created ON emails(created_at DESC);

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE channels (
        id TEXT PRIMARY KEY,
        switch_id TEXT NOT NULL REFERENCES switches(id) ON DELETE CASCADE,
        kind TEXT NOT NULL
          CHECK (kind IN ('discord', 'slack', 'telegram', 'whatsapp', 'instagram', 'bridge')),
        label TEXT NOT NULL DEFAULT '',
        config_enc TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        notify_on_overdue INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX channels_switch ON channels(switch_id);

      ALTER TABLE deliveries ADD COLUMN channel_kind TEXT
        CHECK (channel_kind IN ('discord', 'slack', 'telegram', 'whatsapp', 'instagram', 'bridge'));
      ALTER TABLE deliveries ADD COLUMN channel_label TEXT;
    `,
  },
  {
    version: 3,
    sql: `
      ALTER TABLE deliveries ADD COLUMN channel_id TEXT;
      CREATE INDEX deliveries_channel ON deliveries(channel_id);
    `,
  },
];

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'schema_version'")
    .get() as { value: string } | undefined;

  let current = row ? Number(row.value) : 0;
  if (!Number.isInteger(current) || current < 0) {
    throw new Error("The database has an invalid schema version.");
  }

  const latest = migrations[migrations.length - 1]?.version ?? 0;
  if (current > latest) {
    throw new Error(
      `This database was created by a newer version of Klepsydra (schema ${current}, supported ${latest}). Upgrade the app before opening it.`,
    );
  }

  for (const migration of migrations) {
    if (migration.version <= current) continue;

    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare(
        `INSERT INTO meta (key, value) VALUES ('schema_version', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ).run(String(migration.version));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    current = migration.version;
  }
}

export function createDatabase(file: string): DatabaseSync {
  if (file !== ":memory:") {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  }

  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);

  migrate(db);

  if (file !== ":memory:") {
    try {
      fs.chmodSync(file, 0o600);
    } catch {
      // Windows and some filesystems do not support chmod. Best effort only.
    }
  }

  return db;
}

const globalForDb = globalThis as unknown as {
  __klepsydraDb?: DatabaseSync;
};

export function getDb(): DatabaseSync {
  if (!globalForDb.__klepsydraDb) {
    globalForDb.__klepsydraDb = createDatabase(databasePath);
  }
  return globalForDb.__klepsydraDb;
}

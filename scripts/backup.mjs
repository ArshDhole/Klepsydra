#!/usr/bin/env node
/**
 * Creates a consistent backup of a Klepsydra instance.
 *
 *   npm run backup
 *   npm run backup -- --out D:\backups\klepsydra
 *   npm run backup -- --out ./backups --keep 30
 *
 * The database is copied with SQLite's `VACUUM INTO`, so the snapshot is
 * consistent even while the app is writing. The app secret is copied next to
 * it because the database is unreadable without it.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const root = process.cwd();

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) return fallback;
  return value;
}

const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(root, "data"));
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(dataDir, "klepsydra.db");
const secretPath = path.join(dataDir, "app-secret");

const outDir = path.resolve(
  arg("out") ?? path.join(root, "backups"),
);
const keep = Number(arg("keep", "14"));

function fail(message) {
  console.error(`\n  ✗ ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(databasePath)) {
  fail(
    `No database at ${databasePath}. Start Klepsydra once, or set DATA_DIR / DATABASE_PATH.`,
  );
}
if (!Number.isInteger(keep) || keep < 1) {
  fail("--keep must be a positive integer.");
}

fs.mkdirSync(outDir, { recursive: true });

const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, "")
  .replace(/\.\d{3}Z$/, "Z")
  .replace("T", "-");
const base = `klepsydra-${stamp}`;
const dbCopy = path.join(outDir, `${base}.db`);
const secretCopy = path.join(outDir, `${base}.app-secret`);
const readmeCopy = path.join(outDir, `${base}.README.txt`);

const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  const check = db.prepare("PRAGMA integrity_check").get();
  const integrity = check ? Object.values(check)[0] : "unknown";
  if (integrity !== "ok") {
    fail(`SQLite integrity check failed: ${integrity}`);
  }

  const escaped = dbCopy.replaceAll("'", "''");
  db.exec(`VACUUM INTO '${escaped}'`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  db.close();
}

let secretNote;
if (process.env.APP_SECRET) {
  secretNote = "APP_SECRET is set in the environment and was NOT copied.";
  console.warn(
    "\n  ! APP_SECRET is set in the environment. Back it up separately; the database cannot be decrypted without it.",
  );
} else if (fs.existsSync(secretPath)) {
  fs.copyFileSync(secretPath, secretCopy);
  secretNote = "The app secret is included as " + path.basename(secretCopy) + ".";
} else {
  secretNote =
    "No app-secret file was found. The database may have been created with APP_SECRET.";
  console.warn(`\n  ! ${secretNote}`);
}

fs.writeFileSync(
  readmeCopy,
  [
    "Klepsydra backup",
    "",
    `Created:   ${new Date().toISOString()}`,
    `Database:  ${path.basename(dbCopy)}`,
    `Secret:    ${secretNote}`,
    "",
    "Restore:",
    "  1. Stop Klepsydra.",
    "  2. Copy the .db file to data/klepsydra.db (or point DATABASE_PATH at it).",
    "  3. Copy the .app-secret file to data/app-secret if it was included.",
    "  4. Start Klepsydra and check /api/health.",
    "",
    "Without the matching app secret, encrypted messages, tokens, and channel",
    "credentials cannot be recovered. Store this backup somewhere private.",
    "",
  ].join("\n"),
);

const old = fs
  .readdirSync(outDir)
  .filter((name) => name.startsWith("klepsydra-") && name.endsWith(".db"))
  .map((name) => ({
    name,
    time: fs.statSync(path.join(outDir, name)).mtimeMs,
  }))
  .sort((a, b) => b.time - a.time)
  .slice(keep);

for (const entry of old) {
  const prefix = entry.name.replace(/\.db$/, "");
  for (const suffix of [".db", ".app-secret", ".README.txt"]) {
    fs.rmSync(path.join(outDir, prefix + suffix), { force: true });
  }
}

const size = (fs.statSync(dbCopy).size / 1024).toFixed(1);
console.log(`
  Klepsydra backup complete.

  Folder    ${outDir}
  Database  ${path.basename(dbCopy)} (${size} KB)
  Secret    ${secretNote}
  Kept      the newest ${keep} database snapshot${keep === 1 ? "" : "s"}

  Store this somewhere private. The database and the secret belong together.
`);

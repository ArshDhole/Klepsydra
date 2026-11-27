#!/usr/bin/env node
/**
 * Removes runtime data that Turbopack may trace into the standalone build.
 *
 * The database, app secret, and backups are runtime state. They must never be
 * baked into a Docker image or a published build artifact.
 */
import fs from "node:fs";
import path from "node:path";

const standalone = path.join(process.cwd(), ".next", "standalone");
if (!fs.existsSync(standalone)) process.exit(0);

const removable = ["data", "backups"];
for (const name of removable) {
  fs.rmSync(path.join(standalone, name), { recursive: true, force: true });
}

// Environment files can contain APP_SECRET and SMTP credentials.
for (const name of fs.readdirSync(standalone)) {
  if (name === ".env" || name.startsWith(".env.")) {
    fs.rmSync(path.join(standalone, name), { force: true });
  }
}

console.log("Cleaned runtime data from .next/standalone.");

#!/usr/bin/env node
/**
 * Runs the standalone production build with local paths resolved from the
 * project root. `next start` refuses to run with `output: "standalone"`, so
 * this script prepares the standalone folder and starts its server directly.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const server = path.join(standalone, "server.js");

if (!fs.existsSync(server)) {
  console.error(
    "\n  No standalone build found. Run `npm run build` before `npm start`.\n",
  );
  process.exit(1);
}

const envFile = path.join(root, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envFile);
}

// The standalone server changes its working directory to .next/standalone.
// Resolve local state before that happens, or it would create a second
// database inside the build output.
if (process.env.DATA_DIR) {
  process.env.DATA_DIR = path.resolve(root, process.env.DATA_DIR);
} else {
  process.env.DATA_DIR = path.join(root, "data");
}
if (process.env.DATABASE_PATH) {
  process.env.DATABASE_PATH = path.resolve(root, process.env.DATABASE_PATH);
}

const staticSource = path.join(root, ".next", "static");
const staticTarget = path.join(standalone, ".next", "static");
if (fs.existsSync(staticSource)) {
  fs.rmSync(staticTarget, { recursive: true, force: true });
  fs.cpSync(staticSource, staticTarget, { recursive: true });
}

const publicSource = path.join(root, "public");
if (fs.existsSync(publicSource)) {
  fs.cpSync(publicSource, path.join(standalone, "public"), {
    recursive: true,
  });
}

process.chdir(standalone);
createRequire(import.meta.url)(server);

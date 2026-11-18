import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

// The database lives outside the build output. Without these hints, Turbopack
// traces the whole project into `.next/standalone`, including local data and
// backups. The container mounts `data/` at runtime instead.
export const dataDir = path.resolve(
  /* turbopackIgnore: true */ process.env.DATA_DIR ??
    path.join(root, "data"),
);

export const databasePath = process.env.DATABASE_PATH
  ? path.resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH)
  : path.join(dataDir, "klepsydra.db");

export const isProduction = process.env.NODE_ENV === "production";

export const envSiteUrl = process.env.SITE_URL?.replace(/\/+$/, "") || null;

let cachedSecret: Buffer | null = null;

/**
 * Returns the root secret used to derive encryption keys.
 *
 * Precedence:
 *  1. APP_SECRET environment variable (must be at least 32 characters).
 *  2. A generated key stored in `data/app-secret`, created on first run.
 *
 * Losing this secret makes every encrypted message and token unreadable.
 * Back it up together with the database.
 */
export function getAppSecret(): Buffer {
  if (cachedSecret) return cachedSecret;

  const fromEnv = process.env.APP_SECRET;
  if (fromEnv) {
    if (Buffer.byteLength(fromEnv, "utf8") < 32) {
      throw new Error(
        "APP_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32",
      );
    }
    cachedSecret = Buffer.from(fromEnv, "utf8");
    return cachedSecret;
  }

  const secretPath = path.join(dataDir, "app-secret");
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  try {
    const raw = fs.readFileSync(secretPath, "utf8").trim();
    if (raw.length < 32) {
      throw new Error(
        `The secret file at ${secretPath} is invalid. Restore a valid APP_SECRET or remove the file to generate a new one (existing encrypted data will become unreadable).`,
      );
    }
    cachedSecret = Buffer.from(raw, "utf8");
    return cachedSecret;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const generated = crypto.randomBytes(32).toString("base64url");
  fs.writeFileSync(secretPath, `${generated}\n`, { mode: 0o600 });
  cachedSecret = Buffer.from(generated, "utf8");
  console.warn(
    `[klepsydra] Generated a new APP_SECRET at ${secretPath}. Back it up: without it, encrypted messages cannot be recovered.`,
  );
  return cachedSecret;
}

type LogLevel = "info" | "warn" | "error";

type LogFields = Record<string, unknown>;

/**
 * Minimal structured logging. One JSON object per line so logs stay greppable
 * and can be shipped to any collector without a parser.
 */
export function log(level: LogLevel, event: string, fields: LogFields = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  });

  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

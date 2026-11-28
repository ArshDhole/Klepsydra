# API reference

Klepsydra exposes a small operational API. It is intentionally read-only
except for check-ins and scheduler ticks: watches, recipients, and channels are
managed through the web UI.

All responses use `cache-control: no-store`. Timestamps in JSON are Unix
milliseconds unless the field name ends in `At` and the example shows an ISO
string.

---

## `GET /api/health`

Public liveness endpoint for uptime monitors, Docker health checks, and
load balancers. It does not expose secrets or message contents.

```bash
curl http://localhost:3000/api/health
```

```json
{
  "status": "ok",
  "version": "0.1.0",
  "uptimeSeconds": 86400,
  "database": "ok",
  "scheduler": {
    "running": true,
    "lastTickAt": 1763185612199
  },
  "responseTimeMs": 3
}
```

Returns `500` with `{ "status": "error", "version": "0.1.0" }` if the
database cannot be opened.

---

## `GET|POST /api/cron`

Runs one scheduler tick: release overdue watches, queue reminders, process the
delivery outbox, purge expired sessions, and ping the watchdog. The in-process
scheduler runs every 15 seconds, so this endpoint is optional. It is useful for
external schedulers, serverless deployments, or a manual nudge.

**Auth:** set `CRON_SECRET`, then send it as a bearer token or a `key` query
parameter. If `CRON_SECRET` is not set, the endpoint returns `404`.

```bash
curl -X POST http://localhost:3000/api/cron \
  -H "Authorization: Bearer $CRON_SECRET"
```

```json
{
  "ok": true,
  "skipped": false,
  "triggered": 1,
  "reminders": 0,
  "sent": 4,
  "failed": 0,
  "retrying": 0,
  "ranAt": 1763185612199
}
```

- `skipped` is `true` when another tick is already running.
- `triggered` is the number of watches released by this tick.
- `reminders` is the number of grace-period notices queued.
- `sent`, `failed`, and `retrying` describe deliveries processed by this tick.

A tick is idempotent: a released watch is not released again, and a successful
delivery is not sent twice.

---

## `GET /api/heartbeat/:token`

Reads a watch's schedule without checking in. Useful for a status page or a
script that wants to confirm the token is valid before a check-in.

The token is the value in the private check-in URL:
`https://example.com/checkin/<token>`.

```bash
curl https://example.com/api/heartbeat/4oJTGN1Kh5oyCYiLxoyN_dWMHY_ULyY1w9OtP-ZEwog
```

```json
{
  "ok": true,
  "serverTime": 1763185612199,
  "scheduler": {
    "running": true,
    "lastTickAt": 1763185612199
  },
  "switch": {
    "id": "6e78ee47-7f87-4fe0-be4a-236f386e8747",
    "name": "Letters for the people I love",
    "state": "active",
    "intervalSeconds": 604800,
    "graceSeconds": 172800,
    "lastCheckInAt": 1763000000000,
    "nextCheckInAt": 1763604800000,
    "deadlineAt": 1763777600000
  }
}
```

Errors:

| Status | Body | Meaning |
| --- | --- | --- |
| `404` | `{ "ok": false, "error": "not_found" }` | The token is unknown or malformed. |

---

## `POST /api/heartbeat/:token`

Checks in for the watch. This is the same operation as pressing **I'm still
here** in the dashboard, and it appears in the activity ledger as `via api`.

```bash
curl -X POST https://example.com/api/heartbeat/4oJTGN1Kh5oyCYiLxoyN_dWMHY_ULyY1w9OtP-ZEwog
```

Success:

```json
{
  "ok": true,
  "checkedInAt": 1763185612199,
  "switch": {
    "id": "6e78ee47-7f87-4fe0-be4a-236f386e8747",
    "name": "Letters for the people I love",
    "state": "active",
    "intervalSeconds": 604800,
    "graceSeconds": 172800,
    "lastCheckInAt": 1763185612199,
    "nextCheckInAt": 1763790412199,
    "deadlineAt": 1763963212199
  }
}
```

Errors:

| Status | Body | Meaning |
| --- | --- | --- |
| `404` | `{ "ok": false, "error": "not_found" }` | The token is unknown or malformed. |
| `409` | `{ "ok": false, "error": "paused", ... }` | The watch is paused. Resume it first. |
| `409` | `{ "ok": false, "error": "released", ... }` | The watch has already been released. |
| `409` | `{ "ok": false, "error": "deadline_passed", ... }` | The grace period ended; the watch was released by this request. |

A check-in after the grace period does **not** resurrect the watch. The release
is final.

### Heartbeat script

A cron job or uptime monitor can keep a watch alive:

```bash
#!/usr/bin/env sh
set -eu
curl --fail --silent --show-error -X POST \
  "https://example.com/api/heartbeat/$KLEPSYDRA_HEARTBEAT_TOKEN" \
  > /dev/null
```

Store the token like a password. Anyone with it can postpone the release.

---

## `GET /api/export`

Downloads a JSON export of the instance. **Owner session required.**

```bash
curl -b cookies.txt https://example.com/api/export \
  -o klepsydra-export.json
```

The response includes:

- format and app version, export time;
- owner identity and timezone;
- settings (site URL, SMTP host/user/from, watchdog URL — never the SMTP
  password);
- every watch with its schedule, state, heartbeat token, release token,
  release message, webhook URL and secret, recipients, and channel configs;
- the event ledger;
- the last 1,000 email records.

> **This file contains live secrets and decrypted messages.** It is meant for
> migration and disaster recovery, not for sharing. Store it with the same care
> as the database and `APP_SECRET`. Anyone with the export can check in for a
> watch, read its vault, and post to its channels.

The response sets:

```text
content-disposition: attachment; filename="klepsydra-export-YYYY-MM-DD.json"
```

---

## Signed webhooks

A watch can have one webhook URL. Klepsydra sends `POST` requests for
`switch.overdue`, `switch.triggered`, and `switch.test`.

### Headers

```text
content-type: application/json
user-agent: Klepsydra/0.1 (+https://github.com/klepsydra/klepsydra)
x-klepsydra-event: switch.triggered
x-klepsydra-delivery: 4d0f0f0e-...
x-klepsydra-signature: t=1763185612,v1=<hex hmac>
```

### Payload

```json
{
  "event": "switch.triggered",
  "version": 1,
  "test": false,
  "sentAt": "2026-11-15T05:46:52.199Z",
  "switch": {
    "id": "6e78ee47-7f87-4fe0-be4a-236f386e8747",
    "name": "Letters for the people I love",
    "description": "For the people who would need to know, if I go quiet.",
    "state": "triggered",
    "intervalSeconds": 604800,
    "graceSeconds": 172800
  },
  "schedule": {
    "nextCheckInAt": "2026-11-22T22:12:00.000Z",
    "deadlineAt": "2026-11-24T22:12:00.000Z",
    "triggeredAt": "2026-11-15T05:46:52.199Z"
  }
}
```

The webhook payload intentionally does **not** contain the release message.
That stays in the vault. Use the release vault link or the Bridge channel when
the receiver needs the message itself.

### Verification

The signed string is `{timestamp}.{raw body}`. Use HMAC-SHA256 with the
webhook secret and compare in constant time. Reject timestamps more than five
minutes from your clock.

Node.js:

```js
import crypto from "node:crypto";

function verify(secret, header, rawBody, toleranceSeconds = 300) {
  const parts = Object.fromEntries(
    header.split(",").map((part) => part.trim().split("=")),
  );
  const timestamp = Number(parts.t);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > toleranceSeconds) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const provided = parts.v1 ?? "";
  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
  );
}
```

Read the raw body **before** JSON parsing. Re-serializing changes the bytes.

### Delivery behavior

- Timeout: 10 seconds.
- Redirects are rejected.
- Retries: 1 minute, 5 minutes, 15 minutes, 1 hour, 6 hours, up to five
  attempts.
- HTTP 400, 401, 403, and 404 are treated as permanent failures and are not
  retried.
- A receiver should be idempotent. A timeout can hide a request that actually
  arrived.

---

## Error format

API errors return JSON with a stable `error` field:

```json
{ "error": "unauthorized" }
```

Heartbeat errors also include `ok: false` and may include a human-readable
`message`. Clients should branch on the HTTP status and the `error` code, not
on the message text.

## Authentication summary

| Endpoint | Credential |
| --- | --- |
| `/api/health` | None |
| `/api/cron` | `CRON_SECRET` bearer token or `?key=` |
| `/api/heartbeat/:token` | Heartbeat token in the path |
| `/api/export` | Owner session cookie |

There is no public API for creating watches, changing schedules, or reading
messages. Those actions require the owner session and are intentionally
UI-only.

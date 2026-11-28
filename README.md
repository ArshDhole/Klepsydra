<div align="center">

# Klepsydra

**Your silence has a deadline.**

A self-hosted dead man's switch for the things that must not disappear with you.

[![License: MIT](https://img.shields.io/badge/license-MIT-1e3a2a?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A524-1e3a2a?style=flat-square)](package.json)
[![Next.js](https://img.shields.io/badge/Next.js-16-1e3a2a?style=flat-square)](https://nextjs.org)
[![Tests](https://img.shields.io/badge/tests-19%20passing-6f8668?style=flat-square)](lib)

</div>

![The Klepsydra dashboard](docs/screenshots/dashboard.png)

Klepsydra is named after the Greek water clock: a vessel that empties itself
whether or not anyone is watching. You check in while you can. If you go
silent past a grace period, Klepsydra releases what you left behind — private
letters to the people you love, a sealed vault, a signed webhook, or a message
in the places your people actually read.

It is a single-owner application designed to run on a small server you
control. No accounts, no analytics, no third-party dashboard holding your last
words.

## Why this exists

Most "digital legacy" tools ask you to trust a company with the most personal
message you will ever write, then hope that company outlives you. Klepsydra
takes the opposite position:

- **One owner, one passphrase.** There is no username, no recovery email, and
  no admin panel for someone else.
- **The server is the product.** Your messages, recipients, schedule, and
  channel credentials live in one SQLite file you can copy.
- **Silence is the signal.** A missed check-in starts a grace period. Only a
  second missed deadline releases the watch.
- **Nothing is sent early.** The release vault stays sealed until the watch is
  triggered. Tests are marked `TEST` and never release anything.
- **The release is not trapped in one inbox.** Email, signed webhooks, Discord,
  Slack, Telegram, WhatsApp, Instagram, or a bridge to Zapier / Make / n8n.

## What you get

| | |
| --- | --- |
| **Check-in routes** | Dashboard, a private check-in link you can bookmark, and a heartbeat API for scripts and uptime monitors. |
| **Two-stage release** | A check-in interval followed by a grace period. You get a reminder before the deadline; the release only happens after it. |
| **Per-recipient letters** | Each recipient receives their own encrypted message, not a generic announcement. |
| **Release vault** | A private page with a long release message and an unguessable link. Sealed while the watch is alive, printable after release. |
| **Signed webhooks** | HMAC-SHA256 signatures with a timestamp, so your automation can reject replays and forgeries. |
| **Outbound channels** | Discord and Slack incoming webhooks, Telegram Bot API, WhatsApp Cloud API, Instagram Messaging API, and a generic signed bridge. |
| **Delivery outbox** | Every attempt is recorded with its status, attempt count, error, and next retry. Failed deliveries retry with backoff. |
| **Activity ledger** | A human-readable history of check-ins, pauses, releases, recipient changes, channel changes, and deliveries. |
| **Encrypted at rest** | Messages, tokens, webhook secrets, and channel credentials are encrypted with AES-256-GCM under a key derived from `APP_SECRET`. |
| **Single-file storage** | SQLite through Node's built-in `node:sqlite`. No database server, no ORM, no migrations service. |
| **Deploy anywhere** | A standalone Next.js build, a Dockerfile, a Compose file, a health endpoint, and a cron endpoint. |
| **Export and backup** | A JSON export of everything, plus a consistent SQLite backup script that keeps the app secret with the database. |

## Screenshots

| The watch | The sealed vault |
| --- | --- |
| ![Watch detail](docs/screenshots/watch-detail.png) | ![Sealed vault](docs/screenshots/sealed-vault.png) |

## Quick start

### Docker Compose (recommended)

```bash
git clone https://github.com/ArshDhole/Klepsydra.git
cd klepsydra
cp .env.example .env
```

Set at least `APP_SECRET` and `SITE_URL` in `.env`:

```bash
# macOS / Linux
openssl rand -base64 32

# Windows PowerShell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Then start it:

```bash
docker compose up -d --build
```

Open <http://localhost:3000> and complete the one-time setup. The SQLite
database and the generated secret live in the `klepsydra-data` volume.

### Local development

Requirements: **Node.js 24 or newer** and npm.

```bash
git clone https://github.com/ArshDhole/Klepsydra.git
cd klepsydra
npm ci
cp .env.example .env      # Windows: Copy-Item .env.example .env
npm run dev
```

The first run creates `data/klepsydra.db` and `data/app-secret`. If you set
`APP_SECRET` explicitly, that file is not used.

### A clean demo

The repository includes a seeder that replaces the local database with a
readable demo watch, two recipients, and two channels:

```bash
# Run the app once so it creates the schema, then stop it.
npm run seed:demo
npm run dev
```

Demo passphrase: `klepsydra-demo-2026`.

## Configuration

Copy `.env.example` to `.env`. Everything except `APP_SECRET` has a sensible
default for local development.

| Variable | Required | Description |
| --- | --- | --- |
| `APP_SECRET` | In production | Root secret (32+ characters) used to derive the encryption key. Losing it makes encrypted data unrecoverable. |
| `SITE_URL` | Recommended | Public URL used in check-in links, vault links, webhook payloads, and channel messages. |
| `DATA_DIR` | No | Directory for the database and generated secret. Defaults to `./data`. |
| `DATABASE_PATH` | No | Explicit database path. Overrides `DATA_DIR/klepsydra.db`. |
| `SMTP_HOST` | No | SMTP host. Can also be configured in the UI; environment values win. |
| `SMTP_PORT` | No | SMTP port. Defaults to `587`. |
| `SMTP_SECURE` | No | `true` for implicit TLS (usually port 465). |
| `SMTP_USER` | No | SMTP username. |
| `SMTP_PASS` | No | SMTP password. Stored encrypted when set through the UI. |
| `MAIL_FROM` | No | From address. Defaults to the owner's email. |
| `CRON_SECRET` | No | Enables `/api/cron` for external schedulers. Send it as a bearer token. |
| `WATCHDOG_URL` | No | External uptime monitor pinged every five minutes. |
| `COOKIE_SECURE` | No | Force the session cookie's `Secure` flag. Defaults to on in production. |

> **Back up `APP_SECRET` with the database.** The database is ciphertext
> without it. `npm run backup` copies both together.

## How it works

```mermaid
flowchart LR
  A["You check in"] --> B{"Silence past<br/>the interval?"}
  B -- "No" --> A
  B -- "Yes" --> C["Grace period<br/>owner reminder"]
  C --> D{"Check in before<br/>the deadline?"}
  D -- "Yes" --> A
  D -- "No" --> E["Release"]
  E --> F["Email each recipient<br/>their own letter"]
  E --> G["Signed webhook"]
  E --> H["Discord / Slack / Telegram<br/>WhatsApp / Instagram / Bridge"]
  E --> I["Release vault<br/>becomes readable"]
```

Every tick is idempotent. A watch that has already been triggered will not
release twice, and a delivery that has already succeeded is not sent again.
The scheduler runs in-process every 15 seconds; `/api/cron` exists for
deployments that prefer an external scheduler or need a manual nudge.

### The two deadlines

1. **Check-in interval** — how often you promise to check in. When it passes,
   the watch becomes *overdue* and enters its grace period.
2. **Grace period** — a final window to prove you are still here. When it
   ends, the watch is released.

The release is final. There is no "undo" after the emails leave, which is why
the grace period exists.

### Delivery retries

Failed deliveries retry after 1 minute, 5 minutes, 15 minutes, 1 hour, and 6
hours, up to five attempts. A permanent rejection (400, 401, 403, 404) stops
early and is recorded with the provider's error. The outbox shows the next
retry time and lets you retry manually.

## Outbound channels

Channels live on each watch. Credentials are encrypted at rest and are never
returned to the browser; the UI only shows a masked target.

| Channel | How it sends | Notes |
| --- | --- | --- |
| **Discord** | Incoming webhook, rich embed | Mentions are disabled to avoid pinging a whole server. |
| **Slack** | Incoming webhook, Block Kit | Choose a channel when you create the webhook. |
| **Telegram** | Bot API `sendMessage` | Create a bot with `@BotFather`; the bot must be able to message the chat. |
| **WhatsApp** | Cloud API text message | Requires a WhatsApp Business account. The 24-hour customer-service window applies, or an approved template. |
| **Instagram** | Messaging API text message | Requires a professional account. Instagram only allows replies inside a 24-hour window. |
| **Bridge** | Signed JSON POST | For Zapier, Make, n8n, or your own service. Includes an HMAC-SHA256 signature. |

Each channel can also send a **grace-period notice** when the watch becomes
overdue. Without that toggle, it only receives the release message.

WhatsApp and Instagram are included because people ask for them, but both
platforms restrict unsolicited messages. For a release that may fire months
from now, use the **Bridge** channel and let Zapier, Make, n8n, or your own
service decide how to reach the recipient. See [docs/CHANNELS.md](docs/CHANNELS.md)
for setup steps, payloads, and caveats.

## Security model

Klepsydra is built for a trusted single owner on a server they control. The
short version:

- **Encryption:** AES-256-GCM for message bodies, tokens, webhook secrets, and
  channel credentials. The key is derived from `APP_SECRET` with HKDF-SHA256.
- **Passphrase:** hashed with scrypt (N=32768, r=8, p=1). The passphrase is
  never stored.
- **Sessions:** random server-side session IDs in `HttpOnly`, `SameSite=Lax`
  cookies. Sessions expire and are purged by the scheduler.
- **Tokens:** heartbeat and release tokens are random 256-bit values, stored
  hashed for lookup and encrypted for display. They can be rotated.
- **Webhooks and bridges:** HMAC-SHA256 over `timestamp.body`, with a
  five-minute tolerance on the receiving side.
- **Transport:** run behind HTTPS. Set `SITE_URL` to the public HTTPS URL and
  keep `COOKIE_SECURE` on.
- **Host access is total access.** Anyone with root on the host can read the
  database and `APP_SECRET`. Encrypt the disk and restrict SSH.

This is not a multi-tenant service, an escrow system, or a replacement for a
lawyer. Read [SECURITY.md](SECURITY.md) and
[docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) before trusting it with
irreplaceable words.

## API

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Liveness, version, database check, scheduler state. |
| `POST /api/cron` | `CRON_SECRET` bearer | Run one scheduler tick. |
| `GET /api/heartbeat/:token` | Heartbeat token | Read a watch's schedule without checking in. |
| `POST /api/heartbeat/:token` | Heartbeat token | Check in. |
| `GET /api/export` | Owner session | Download a JSON export of everything. |

Full request and response examples are in [docs/API.md](docs/API.md).

## Command line

```bash
npm run checkin -- list
npm run checkin -- status
npm run checkin -- status <heartbeat-token>
npm run checkin -- checkin <heartbeat-token-or-url>
npm run checkin -- tick          # requires CRON_SECRET
```

`list` and `status` read the local database directly. `checkin` and `tick`
call the running instance so the scheduler remains authoritative.

## Backups

```bash
npm run backup
npm run backup -- --out D:\backups\klepsydra --keep 30
```

The script uses SQLite's `VACUUM INTO` for a consistent snapshot, runs an
integrity check, copies `data/app-secret` next to the database, and writes a
short restore note. Treat the folder as sensitive: it contains the key to
every encrypted message.

## Development

```bash
npm run dev          # Next.js with Turbopack
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm test             # Vitest
npm run build        # standalone production build
npm run start        # run the standalone production server
```

The test suite covers channel payloads and signatures, channel validation,
and scheduler release/overdue delivery against an in-memory SQLite database.

`npm run build` strips `data/` and `backups/` from `.next/standalone`, so a
database, app secret, or local backup can never be baked into a published
artifact. `npm start` resolves `DATA_DIR` back to the project root before
starting the standalone server.

### Project layout

```
app/                 App Router pages, server actions, and API routes
components/          Server and client UI, including the CSS hourglass
lib/                 Domain logic, database, crypto, scheduler, channels
scripts/             Demo seeder, backup, and standalone build helpers
cli/                 Command line helper
docs/                Channel, API, and threat-model documentation
data/                Local database and app secret (gitignored)
```

The visual system lives in `app/globals.css`: warm ivory paper, forest ink,
sage accents, bronze details, and a sculpted hourglass built entirely in CSS.

## Contributing

Bug reports, accessibility fixes, new channels, and documentation improvements
are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and please read
[SECURITY.md](SECURITY.md) before reporting a vulnerability.

## License

[MIT](LICENSE) © 2026 Arsh Sharma and Klepsydra contributors.

---

<div align="center">

*Klepsydra does not replace a will, a lawyer, or a conversation. Tell someone
where the server is.*

</div>

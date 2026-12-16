# Changelog

All notable changes to Klepsydra are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The dashboard now shows a shorter recent-ledger preview in a wider sidebar,
  with the promise card filling the column so wide screens stay balanced.

## [0.1.0] — 2026-11-15

The first public release.

### Added

- Single-owner, self-hosted dead man's switch with a two-stage check-in
  interval and grace period.
- Check-in by dashboard, private check-in link, or heartbeat API.
- Email reminders and per-recipient release messages.
- Encrypted release vault with a private link and a printable released view.
- Signed webhooks for overdue and release events, with HMAC-SHA256 signatures
  and replay protection.
- Outbound channels: Discord, Slack, Telegram, WhatsApp, Instagram, and a
  signed bridge for Zapier, Make, n8n, or a custom endpoint.
- Per-channel grace-period notices with `notify_on_overdue`.
- Channel credentials encrypted at rest and never returned to the browser.
- Channel delivery metadata in the delivery log and activity ledger.
- SQLite storage using the built-in `node:sqlite` module, with versioned
  migrations.
- AES-256-GCM encryption for messages, tokens, and credentials, with a key
  derived from `APP_SECRET`.
- scrypt passphrase hashing and server-side sessions with `HttpOnly` cookies.
- Activity ledger, delivery outbox with retries and backoff, and JSON export.
- Scheduler with in-process ticks, a `/api/cron` endpoint, and a watchdog ping.
- Light editorial interface with a sculpted CSS hourglass and a responsive
  mobile layout.
- Dockerfile, Compose file, health endpoint, and a demo seeder.
- Standalone build and start scripts that keep the SQLite database, app secret,
  and backups out of the published build artifact.
- Backup script using `VACUUM INTO` that keeps the app secret with the
  database.
- Command line helper for `list`, `status`, `checkin`, and `tick`.
- Documentation for channels, the API, and the threat model.
- Tests for channel payloads, signatures, validation, and scheduler delivery.

### Changed

- ESLint updated to 10.15.0 so the remaining `minimatch` advisories no longer
  affect the development toolchain. Production dependencies audit clean.

### Security

- Strict Content-Security-Policy, `X-Frame-Options: DENY`, and a restrictive
  permissions policy. Development allows the Fast Refresh WebSocket; the
  production policy stays on `connect-src 'self'`.
- Webhook and bridge receivers are given constant-time signature verification
  examples.
- The release vault stays sealed until the watch is released; test deliveries
  never release a watch.

[0.1.0]: https://github.com/ArshDhole/Klepsydra/releases/tag/v0.1.0

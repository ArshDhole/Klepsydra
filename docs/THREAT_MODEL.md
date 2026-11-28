# Threat model

Klepsydra is a single-owner, self-hosted system that stores messages intended
to be read only after the owner dies or disappears. The threat model is
therefore unusual: the most sensitive data is *supposed* to be released
eventually, but only to the right people, at the right time, and without an
attacker learning it early.

This document describes the assets, trust boundaries, actors, threats, and
mitigations. It is a starting point for operators, not a guarantee.

## Assets

| Asset | Why it matters |
| --- | --- |
| Release messages and per-recipient letters | Private words that may cause harm if disclosed early. |
| Release vault tokens | Anyone with a token can read a released vault. |
| Heartbeat tokens | Anyone with a token can postpone a release indefinitely. |
| Webhook and bridge secrets | Anyone with a secret can forge delivery requests to a receiver. |
| Channel credentials | Bot tokens, Cloud API tokens, and webhook URLs can be abused to send messages or read metadata. |
| Owner passphrase hash | Offline guessing target if the database leaks. |
| `APP_SECRET` | Derives the encryption key. Without it the database is unreadable; with it, everything is readable. |
| SMTP credentials | Can be used to send mail as the owner. |
| Schedule and recipient list | Reveals who matters to the owner and when they might be contacted. |
| Delivery ledger | Reveals contact attempts, provider errors, and timing. |

## Trust boundaries

```text
┌──────────────────────────────────────────────────────────────┐
│ Host / container                                             │
│                                                              │
│  ┌──────────────┐    ┌───────────────────────────────────┐   │
│  │ Next.js app  │───▶│ data/klepsydra.db + app-secret    │   │
│  │ scheduler    │    │ (encrypted messages and secrets)  │   │
│  └──────┬───────┘    └───────────────────────────────────┘   │
│         │                                                    │
└─────────┼────────────────────────────────────────────────────┘
          │ HTTPS
          ▼
  Owner browser / heartbeat clients / webhook receivers
          │
          ▼
  Discord, Slack, Telegram, Meta, SMTP, bridge providers
```

1. **Owner browser ↔ app.** Authenticated by a session cookie. The browser is
   trusted to display decrypted messages to the owner, but it is not trusted
   with channel credentials.
2. **Heartbeat client ↔ app.** Authenticated by a bearer-like token in the
   URL. The client is trusted only to check in, not to read messages.
3. **App ↔ outbound providers.** The app holds credentials and sends messages.
   Providers are trusted to deliver, but not with more data than necessary.
4. **Host ↔ everything.** Root on the host can read the database and
   `APP_SECRET`. This boundary cannot be enforced by the application.
5. **Receiver ↔ bridge/webhook.** The receiver must verify signatures and
   reject replays.

## Actors

| Actor | Capability | Trust |
| --- | --- | --- |
| Owner | Full control of the app and host | Trusted |
| Recipient | Receives email or a channel message; may have a vault link | Semi-trusted |
| Heartbeat client | Holds a heartbeat token | Trusted for check-ins only |
| Host operator | Root or container access | Trusted, but a compromise is fatal |
| Network attacker | Can observe, block, or modify traffic without TLS | Untrusted |
| Web attacker | Can lure the owner to a malicious page | Untrusted |
| Provider | Discord, Slack, Telegram, Meta, SMTP, bridge | Honest-but-curious |
| Recipient's device | May be lost, shared, or compromised | Untrusted after delivery |

## Threats and mitigations

### 1. Database theft

**Threat:** An attacker copies `data/klepsydra.db` and reads every message,
token, and channel credential.

**Mitigations:**

- Message bodies, tokens, webhook secrets, and channel configs are encrypted
  with AES-256-GCM.
- The key is derived from `APP_SECRET` with HKDF-SHA256; the secret is stored
  separately in `data/app-secret` or supplied by the environment.
- Passphrases are hashed with scrypt (N=32768, r=8, p=1), not stored.
- Operators are told to encrypt the disk and restrict host access.

**Residual risk:** If the attacker also obtains `APP_SECRET`, encryption does
not help. Backups contain both by design, so a stolen backup is a full
compromise.

### 2. Early release or suppression

**Threat:** An attacker triggers a release early, or keeps a watch alive to
prevent one.

**Mitigations:**

- Releasing requires the owner session or the deadline scheduler; there is no
  public release endpoint.
- Heartbeat tokens are 256-bit random values and are stored hashed.
- The owner can rotate heartbeat and release tokens.
- The two-stage interval/grace design gives the owner a window to notice an
  unexpected reminder.
- The activity ledger records check-ins, pauses, releases, and token rotations.

**Residual risk:** Anyone with a heartbeat token can postpone a release. Treat
the check-in URL like a password. Anyone with the owner session can release a
watch; protect the passphrase and the browser.

### 3. Passphrase guessing

**Threat:** An attacker with the database guesses the owner passphrase offline.

**Mitigations:**

- scrypt with a per-owner salt and a high cost parameter.
- A minimum passphrase length of 12 characters.
- No username enumeration: there is one owner and no recovery email.

**Residual risk:** A weak or reused passphrase can still be guessed. Use a
password manager and a long, unique passphrase.

### 4. Session theft

**Threat:** An attacker steals the session cookie and acts as the owner.

**Mitigations:**

- Session IDs are random and stored server-side.
- Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- Sessions expire and are purged by the scheduler.
- A strict Content-Security-Policy limits script sources.
- `X-Frame-Options: DENY` and `frame-ancestors 'none'` block clickjacking.

**Residual risk:** Malware on the owner's device, a compromised browser
extension, or a reverse proxy that logs cookies can defeat these controls.

### 5. Webhook and bridge forgery or replay

**Threat:** An attacker sends a fake release notification to a receiver, or
replays a captured request.

**Mitigations:**

- HMAC-SHA256 over `timestamp.body`.
- A timestamp with a five-minute tolerance.
- A per-watch webhook secret and a per-channel bridge secret.
- Delivery IDs and event headers for idempotency.
- Receivers are told to compare signatures in constant time.

**Residual risk:** A receiver that skips verification, uses a weak secret, or
ignores the timestamp is vulnerable. The application cannot enforce receiver
behaviour.

### 6. Channel credential abuse

**Threat:** An attacker with database access uses a Discord webhook, Telegram
bot, or Meta token to send messages or enumerate metadata.

**Mitigations:**

- Channel configs are encrypted at rest.
- The UI never returns credentials; it shows a masked target.
- Removing a channel cancels its pending deliveries.
- Channel sends are recorded with the provider's status and error.

**Residual risk:** Credentials are decrypted in memory at send time. A host
compromise or memory dump exposes them. Rotate credentials at the provider if
you suspect a compromise.

### 7. Phishing and CSRF

**Threat:** A malicious site submits a form as the owner, or tricks the owner
into revealing the passphrase.

**Mitigations:**

- Next.js server actions use origin checks and action IDs.
- Session cookies are `SameSite=Lax`.
- The CSP restricts scripts and frames.
- The login page has no third-party content.

**Residual risk:** A convincing phishing page on another domain can still
collect the passphrase. Use a password manager and verify the URL.

### 8. Denial of service and server loss

**Threat:** The server is offline when the deadline passes, so no release
occurs. Or an attacker exhausts resources.

**Mitigations:**

- An external watchdog ping every five minutes lets an uptime monitor alert
  the owner when the instance is dark.
- SQLite and a single process keep the operational surface small.
- Docker health checks and `/api/health` support restart policies.
- Backups can be restored on another host.

**Residual risk:** A dead man's switch cannot release anything from a dead
server. Run it on reliable infrastructure, monitor it externally, and keep an
offline copy of the backup and `APP_SECRET`. Consider a second instance or a
manual fallback for critical messages.

### 9. Message disclosure to the wrong recipient

**Threat:** A release email or channel message reaches someone unintended.

**Mitigations:**

- Recipients are explicit and capped at 50 per watch.
- Each recipient has their own message.
- Channel targets are masked in the UI.
- Test deliveries are marked `TEST` and do not release the watch.

**Residual risk:** Email forwarding, shared inboxes, compromised recipient
accounts, and public Discord/Slack channels can expose a message after
delivery. Choose destinations carefully and warn recipients.

### 10. Platform restrictions

**Threat:** WhatsApp or Instagram refuses a message because it is outside the
24-hour window, so the release silently fails on that channel.

**Mitigations:**

- The UI and docs warn about the restriction.
- The delivery log records the provider error.
- A Bridge channel is recommended for durable delivery.
- Email and signed webhooks remain independent fallbacks.

**Residual risk:** A provider can change its rules or suspend an account. Do
not rely on a single channel for the only copy of an important message.

### 11. Supply chain and dependencies

**Threat:** A compromised npm package or GitHub Action executes in the build or
runtime.

**Mitigations:**

- A small dependency set: Next.js, React, Zod, Nodemailer, Tailwind, Vitest.
- `package-lock.json` is committed and CI uses `npm ci`.
- Dependabot groups minor and patch updates for review.
- The Docker image runs as a non-root user.

**Residual risk:** A malicious upstream release can still affect a build. Pin
versions, review lockfile changes, and rebuild deliberately.

### 12. Log leakage

**Threat:** Secrets or message contents end up in logs.

**Mitigations:**

- The logger records event names and metadata, not decrypted bodies.
- Provider errors are truncated to 300 characters.
- The export warning tells operators the export is sensitive.

**Residual risk:** An operator may enable verbose logging or paste logs into an
issue. The issue template asks for secrets to be removed.

## Operational checklist

- [ ] Serve Klepsydra over HTTPS and set `SITE_URL` to the public URL.
- [ ] Set a random `APP_SECRET` of at least 32 bytes.
- [ ] Back up the database **and** `APP_SECRET`; test a restore.
- [ ] Restrict SSH and the Docker socket to trusted operators.
- [ ] Encrypt the disk or volume that holds `data/`.
- [ ] Configure an external watchdog and alert on missed pings.
- [ ] Use a dedicated SMTP account with a unique password.
- [ ] Keep the check-in URL private; rotate the token if it leaks.
- [ ] Send a test delivery to every channel and verify the receiver.
- [ ] Review the recipient list and each recipient's message.
- [ ] Tell a trusted person where the server and backups live.
- [ ] Rehearse the release with a temporary watch, then delete it.

## Out of scope

- Attacks that require root or physical access to the host.
- Compromise of the owner's email account, browser, or device.
- Denial of service against a self-hosted instance.
- Platform-side outages or policy changes at Discord, Slack, Telegram, Meta,
  an SMTP provider, or a bridge provider.
- Legal or regulatory requirements for message retention or disclosure.
- Coercion of the owner or a recipient.

Klepsydra is a tool for leaving words behind, not a substitute for a will, an
estate plan, or a lawyer. Tell someone you trust that it exists.

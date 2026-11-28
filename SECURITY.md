# Security Policy

Klepsydra holds messages that may only be read after someone has died or
disappeared. Treat every deployment as sensitive infrastructure.

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
| Older | No |

## Reporting a vulnerability

Please **do not** open a public issue. Report it privately through GitHub's
private vulnerability reporting at
<https://github.com/ArshDhole/Klepsydra/security/advisories/new>.

Include:

- A description of the issue and the impact you believe it has
- Steps to reproduce, or a proof of concept
- The version, commit, and deployment details
- Whether you would like to be credited

We aim to acknowledge reports within 72 hours and to ship a fix or mitigation
as soon as is practical. Please give us a reasonable window before public
disclosure.

## Deployment hardening

- Run Klepsydra behind HTTPS. Set `SITE_URL` to the public HTTPS URL and keep
  `COOKIE_SECURE` on.
- Set a strong, random `APP_SECRET` (32+ bytes) and back it up **with** the
  database. Without it, encrypted messages and channel credentials cannot be
  recovered.
- Keep `data/` private. It contains the SQLite database, the app secret, and
  encrypted message bodies.
- Restrict access to the host and the Docker socket. Anyone with root on the
  host can read the database and the app secret.
- Configure an external watchdog. Klepsydra cannot warn anyone if the server
  itself is offline.
- Review outbound channels before relying on them. WhatsApp and Instagram
  impose 24-hour messaging windows and template rules; a signed bridge is the
  durable option for those platforms.
- Rotate heartbeat and release tokens if a link leaks. Rotate the webhook or
  channel secret if a receiver is compromised.
- Use a dedicated SMTP account. Do not reuse a personal mailbox password.

## Threat model

See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for assets, trust boundaries,
threats, and mitigations.

## Out of scope

- Denial of service against a self-hosted instance
- Attacks that require root or physical access to the host
- Compromise of the operator's email account, browser, or device
- Platform-side restrictions or outages at Discord, Slack, Telegram, Meta, or
  a bridge provider
- Legal or regulatory requirements for message retention or disclosure

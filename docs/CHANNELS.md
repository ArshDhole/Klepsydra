# Outbound channels

Klepsydra can deliver the release message beyond email. A channel belongs to a
single watch, and every channel can independently:

- receive the **release message** when the watch is triggered;
- receive a **grace-period notice** when the watch becomes overdue, if
  `notify_on_overdue` is enabled;
- receive **test deliveries** from the watch page, marked `TEST`.

Credentials are encrypted with AES-256-GCM under a key derived from
`APP_SECRET`. The UI only displays a masked target. Credentials are decrypted
in memory at send time and are never returned to the browser.

> **Platform reality check.** Discord, Slack, Telegram, and custom bridges are
> reliable for messages sent months after setup. WhatsApp and Instagram are
> constrained by Meta's 24-hour customer-service window and template rules.
> For durable delivery to those platforms, use a **Bridge** and let an
> automation provider handle the final leg.

## Adding a channel

1. Open a watch.
2. Find **Channels** and expand **Add a channel**.
3. Choose a destination, give it a label, and fill in the credentials.
4. Leave **Also send a notice when this watch enters its grace period** on if
   you want an overdue notice.
5. Save. Use **Send test deliveries** on the watch page to verify it.

A watch can have up to 20 channels. Removing a channel cancels its pending
deliveries.

---

## Discord

**What you need:** permission to manage webhooks in the target server.

1. Open **Server settings → Integrations → Webhooks**.
2. Choose **New webhook**, select a channel, and copy the webhook URL.
3. In Klepsydra, choose **Discord** and paste the URL.

Klepsydra sends one embed. Mentions are explicitly disabled with
`allowed_mentions: { "parse": [] }`, so a release cannot ping `@everyone`.
The release message is the embed description, and the watch name, keeper, time,
and vault link are fields.

Example request body:

```json
{
  "username": "Klepsydra",
  "allowed_mentions": { "parse": [] },
  "embeds": [
    {
      "title": "Letters for the people I love has been released",
      "description": "The release message…",
      "color": 2904635,
      "fields": [
        { "name": "Watch", "value": "Letters for the people I love", "inline": true },
        { "name": "Keeper", "value": "Arsh Sharma", "inline": true },
        { "name": "Time", "value": "15 Nov 2026, 11:16", "inline": false },
        { "name": "Vault", "value": "https://example.com/release/…", "inline": false }
      ]
    }
  ]
}
```

## Slack

**What you need:** permission to install an app in the workspace.

1. Create a Slack app at <https://api.slack.com/apps>.
2. Enable **Incoming Webhooks** and add one to the channel you want.
3. Copy the webhook URL.
4. In Klepsydra, choose **Slack** and paste the URL.

The message uses Block Kit: a header, the release text, an optional vault link,
and a context line with the watch, keeper, and time.

## Telegram

**What you need:** a Telegram account and a chat the bot can message.

1. Talk to [`@BotFather`](https://t.me/BotFather) and run `/newbot`.
2. Copy the bot token.
3. Send the bot a message (or add it to a group and send a message there), so
   the bot is allowed to reply.
4. Find the chat id:
   - For a private chat, call
     `https://api.telegram.org/bot<TOKEN>/getUpdates` after messaging the bot
     and read `message.chat.id`.
   - For a public channel, you can use `@channelusername`.
5. In Klepsydra, choose **Telegram** and enter the token and chat id.

Klepsydra sends HTML-formatted text with web-page previews disabled. Telegram
messages are truncated at 4096 characters.

> A bot cannot start a private conversation. The recipient must message the
> bot first, or the bot must be in a group where it can post.

## WhatsApp Cloud API

**What you need:** a Meta developer app with the WhatsApp product, a WhatsApp
Business account, a phone number id, and a permanent access token.

1. Create an app at <https://developers.facebook.com/apps> and add WhatsApp.
2. Note the **phone number id** from the API setup page.
3. Create a system-user or permanent access token with `whatsapp_business_messaging`.
4. In Klepsydra, choose **WhatsApp** and enter the access token, phone number
   id, and recipient number in international format.
5. Use **Send test deliveries** and check the outbox.

Klepsydra calls:

```text
POST https://graph.facebook.com/v21.0/{phone-number-id}/messages
Authorization: Bearer {access-token}
```

with a `type: "text"` message. The recipient must have messaged your business
within the last 24 hours, or you need an approved message template. A release
that fires months later will usually fall outside that window.

**Recommendation:** for durable WhatsApp delivery, use a Bridge to an
automation provider or your own service that owns an approved template and can
send it when the release arrives.

## Instagram Messaging API

**What you need:** a professional Instagram account, a Meta app with Instagram
Messaging, an Instagram user id, a recipient id, and an access token.

1. Convert the Instagram account to a professional account.
2. Create a Meta app and add the Instagram product.
3. Connect the Instagram account and generate an access token with messaging
   permissions.
4. Find the Instagram-scoped user id for the account and the recipient.
5. In Klepsydra, choose **Instagram** and enter the values.

Klepsydra calls:

```text
POST https://graph.facebook.com/v21.0/{ig-user-id}/messages
Authorization: Bearer {access-token}
```

with `recipient.id` and a text message. Instagram only allows replies inside a
24-hour window after the recipient's last message. It is not a durable channel
for a message that may be sent months later.

**Recommendation:** use a Bridge for Instagram unless you have a service that
can legally and reliably reach the recipient at release time.

## Bridge (Zapier, Make, n8n, custom)

A bridge is a signed JSON POST to any HTTPS endpoint you control. It is the
most flexible channel and the recommended escape hatch for platforms with
messaging restrictions.

1. Create a webhook in Zapier, Make, n8n, or your own service.
2. Choose a signing secret of at least 8 characters. A long random value is
   better.
3. In Klepsydra, choose **Bridge**, paste the URL, and enter the secret.
4. In the receiver, verify the signature before acting on the payload.

### Payload

```json
{
  "event": "switch.triggered",
  "version": 1,
  "test": false,
  "source": "klepsydra",
  "sentAt": "2026-11-15T05:46:52.199Z",
  "title": "Letters for the people I love has been released",
  "text": "The full message that would be emailed…",
  "message": "The release message from the vault…",
  "switch": { "name": "Letters for the people I love" },
  "owner": { "name": "Arsh Sharma", "email": "arsh@example.com" },
  "vaultUrl": "https://example.com/release/…"
}
```

`event` is one of `switch.triggered`, `switch.overdue`, or `switch.test`.
`test` is `true` for test deliveries. `vaultUrl` can be `null` if no release
message has been written yet.

### Signature

Every bridge request includes:

```text
x-klepsydra-event: switch.triggered
x-klepsydra-signature: t=1763185612,v1=<hex hmac>
```

The signed string is:

```text
{timestamp}.{raw request body}
```

with HMAC-SHA256 using the bridge secret. Reject requests whose timestamp is
more than five minutes away from your clock, and compare the signature in
constant time.

Node.js receiver:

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

Python receiver:

```python
import hashlib, hmac, time

def verify(secret: str, header: str, raw_body: bytes, tolerance: int = 300) -> bool:
    parts = dict(
        part.strip().split("=", 1)
        for part in header.split(",")
        if "=" in part
    )
    try:
        timestamp = int(parts["t"])
    except (KeyError, ValueError):
        return False
    if abs(int(time.time()) - timestamp) > tolerance:
        return False
    expected = hmac.new(
        secret.encode(),
        f"{timestamp}.".encode() + raw_body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, parts.get("v1", ""))
```

> Read the **raw** request body before parsing JSON. Re-serializing the JSON
> changes the bytes and invalidates the signature.

---

## Delivery and retries

Channel deliveries appear in the watch's **Deliveries** log with the channel
label, status, attempt count, and any provider error. They are queued in the
same outbox as email and signed webhooks.

| Attempt | Delay after the previous failure |
| --- | --- |
| 1 | immediate |
| 2 | 1 minute |
| 3 | 5 minutes |
| 4 | 15 minutes |
| 5 | 1 hour |
| — | 6 hours, then stop |

A permanent rejection (HTTP 400, 401, 403, or 404) stops retrying immediately.
Everything else keeps retrying until the fifth attempt. You can retry a failed
delivery manually from the outbox.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `401` / `403` from Discord or Slack | The webhook was deleted or the URL is wrong. |
| Telegram `400 chat not found` | The chat id is wrong, or the bot has never seen the chat. |
| Telegram `403 bot was blocked` | The recipient blocked the bot. |
| WhatsApp `131047` | Outside the 24-hour window. Use a template or a bridge. |
| Instagram `(#10)` | Missing permission, or outside the messaging window. |
| Bridge `401` at the receiver | Signature verification failed. Check the raw body and secret. |
| Nothing arrives, delivery says `pending` | The scheduler is not running. Check `/api/health`. |
| `SMTP is not configured` | Unrelated to channels: email deliveries need SMTP. Channels still send. |

## Security notes

- Treat channel credentials like passwords. They are encrypted at rest but
  readable by anyone with root on the host and `APP_SECRET`.
- Use a separate signing secret per bridge, and rotate it if the receiver is
  compromised.
- Do not put secrets in the bridge URL. Use the signature header.
- A bridge receiver should be idempotent: the same event may be retried after
  a timeout, even if the first request actually arrived.
- Test deliveries contain the real release message preview. Send them to a
  private channel, not a public one.

# Security notes

What protects this site today, and what does not. Read the last section before
you put anything genuinely sensitive in here.

## How logging in works

One password is shared by the whole team.

1. On first run you open the site with the setup code (`SETUP_CODE`) and choose
   the team password. It must be at least 10 characters.
2. The password is hashed with **scrypt** (N=16384, r=8, p=1) and a 16-byte
   random salt. The plain password is never stored and never logged.
3. A correct login sets `__Host-lvsession`, an HMAC-SHA256 signed cookie
   (`HttpOnly`, `Secure`, `SameSite=Lax`, path `/`). The signature covers the
   issue time and a `pwdVersion` counter.
4. Changing the team password bumps `pwdVersion`, which invalidates every
   session everywhere. That is what you do when somebody leaves.

Sessions last 30 days.

## Rate limiting

Login attempts are counted per IP: 8 failures in 10 minutes and that IP is
refused for 10 minutes. The counter is in memory, so it resets when the
function cold-starts — enough to stop casual guessing, not a determined
attacker. The 10-character minimum is doing most of the work here.

## CSRF

Every write requires the `X-Requested-With: fetch` header, which a cross-site
form post cannot set, and the `Origin` header must match the host. Both are
checked in `lib/app.js` before any handler runs.

## Content Security Policy

`default-src 'self'` with no `unsafe-inline` for scripts. This is why the theme
bootstrap lives in `public/boot.js` instead of an inline `<script>`. Note
rendering escapes HTML and only re-creates a small allowlist of elements, and a
test types `<img onerror=…>` into a note and asserts it is shown as text.

## Files

Uploads go to a **private** Vercel Blob store — the URLs are not public. The app
streams each file back through `/api/file/:id` only for a request that carries a
valid session cookie. Files under 1MB can fall back to the database when no blob
token is configured. Type and size are checked on the server, not just in the
browser.

## The AI feed link

The feed link (`/api/feed/<token>`) is the one route that works **without
logging in**. That is the point: you paste it into Claude or ChatGPT and it
reads your prompts.

- It serves prompt titles, bodies, tags and version labels. Nothing else — no
  money, no notes, no files, no older prompt versions.
- The token is 32 random URL-safe characters.
- "New link" rotates the token and the old one dies immediately.
- "Switch off" disables the route entirely.

Treat the link like a password. Anyone who has it can read your prompts, so keep
client names and credentials out of prompt bodies.

## Getting back in without the password

Three independent routes, set up in Settings. Full detail in `RECOVERY.md`.

| Route | Where the secret lives | Covers |
| --- | --- | --- |
| Owner key | `RECOVERY_KEY` env var on the host | Forgetting the password |
| One-time codes | Printed or in a password manager, scrypt-hashed here | Losing the hosting account too |
| Security question | scrypt-hashed here | Convenience; the weakest of the three |

`POST /api/recover` is public by necessity and is the tightest route in the
app: five attempts per IP per hour, a global slowdown under a burst, constant
time comparison for the key, and codes deleted on use. A successful recovery
bumps `pwdVersion`, so every device is signed out at once, and the date is
recorded and shown in Settings. That last part is the real protection — a
recovery nobody on the team performed is visible within minutes.

## What this does not do

- **No per-person accounts.** Everyone shares one password, so the app cannot
  tell who added a row. The audit trail shows *when*, never *who*.
- **No roles or permissions.** Anyone who can log in can edit or delete
  anything. The trash and undo are the safety net, not permissions.
- **No encryption at rest beyond what Neon and Vercel Blob provide.**
- **No two-factor authentication.**
- **The rate limiter is per instance**, not global.

Per-person accounts with an admin/employee permission matrix are the next
substantial piece of work; see the handover notes in `README.md`.

## If the password leaks

Settings → change the team password. That bumps `pwdVersion` and every existing
session, on every device, is logged out at once. Then rotate the AI feed link.

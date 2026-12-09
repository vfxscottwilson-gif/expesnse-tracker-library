# Locked out, and making sure it cannot happen again

## Part 1 — Getting back in today

Pick the first one that applies to you.

### A. You are still logged in somewhere

This is the easy case, and it is the one to check first. If any browser on any
device still has the site open and signed in:

1. Open **Settings → Safety copies → Download backup**. Save the file. Do this
   before anything else, whatever route you take afterwards.
2. **Settings → If you forget the password → Make 10 codes.** Save them.
3. Use one of those codes on the login screen of the site you are locked out of.

### B. You can open your Vercel dashboard

You almost certainly can, and this needs no database work.

1. Vercel → your project → **Settings → Environment Variables**.
2. Look for `RECOVERY_KEY`. If it is not there, add it:
   - Name: `RECOVERY_KEY`
   - Value: a long phrase only you know, for example
     `levelup-recovery-9-dec-2026-blue-harbour`
   - Tick all three environments.
   If `SETUP_CODE` is already there, this version accepts that as the key too,
   so you can skip straight to step 4 and paste its value.
3. **Deployments → the newest → the three dots → Redeploy.** Environment
   variables only reach the app on a fresh deploy.
4. Open the site, click **Forgot password?**, choose **Owner key**, paste the
   value, and set a new password.

You land signed in. Everyone else is signed out and will need the new password.

### C. Neither of the above

The database route, which always works:

1. Go to **neon.tech**, open the project connected to your Vercel app, and open
   the **SQL Editor**.
2. Run exactly this:
   ```sql
   DELETE FROM kv WHERE k = 'pwd';
   ```
   This removes only the password. Every row, note, picture, prompt and board
   is untouched — they live in a different table.
3. Open `https://your-site.vercel.app/#setup=YOUR_SETUP_CODE` and set a new
   password.

If you are not sure which Neon project belongs to which site, open Vercel →
the project → **Storage**; the database is named there.

---

## Part 2 — So it cannot happen again

Open **Settings → If you forget the password**. Three ways in, and each works on
its own, so losing one does not lock the team out. Set up at least two.

### The owner key — set this one

`RECOVERY_KEY` in your hosting environment variables. You can read it in the
Vercel dashboard any time, so as long as you can sign in to Vercel you can get
back into this app. Nothing to remember and nothing to lose.

It is only as private as your Vercel account, which is the right trade: whoever
controls the deployment can already replace the whole app, so they can already
get in. This just makes it quick instead of a database job.

**Rotate it** by editing the variable and redeploying. Do that when someone
leaves.

### One-time codes — set these too

Ten codes, generated in the app, shown once, each usable once. The same thing
GitHub and Google give you. They work even if you lose the Vercel account
entirely, which is exactly the case the owner key does not cover.

Save them somewhere that is not this site and not the same laptop — a password
manager, or printed and in a drawer. Making a new set cancels the old one.

### The security question — optional, and the weakest

You asked about this one, so it is built, but here is the honest version: a
security question is a second password that is usually easier to guess than the
first. "First pet", "mother's maiden name" and "first school" are on people's
social media or findable in ten minutes. For a tool that holds your company's
money, that is the weak link.

If you use it, treat the answer as a password: a phrase only you know, six
characters minimum, nothing anyone could look up. Capitals and spaces are
ignored, so it is easy to type back.

### What about email codes, or an authenticator app?

Both were considered. Neither is better here.

**Email reset** sounds obvious but adds a service to depend on — an email
provider, an API key, a verified sending domain — and a new way to fail: mail in
spam, a changed address, an expired key. It also does not fit the shape of this
app, where the team shares one password rather than having accounts.

**An authenticator app (TOTP)** is excellent as a second factor at login, but it
does not solve the question you asked. If you forget the password, the
authenticator does not give it back; and if you lose the phone you are locked
out the same way, just with an extra step.

The combination above gives you what both of those would, without the
dependencies: something you can always look up (the key) and something you hold
offline (the codes).

### Two more things the app already does

- **Daily copies.** Settings keeps the last 14, one per day the site was used.
- **Signing out everywhere.** Any password change, including a recovery,
  invalidates every session on every device. So if someone else ever used a
  recovery, the whole team is signed out at once and you find out immediately
  rather than months later. Settings also shows the date recovery was last used.

---

## Part 3 — How recovery is protected

Worth knowing, since it is a way past the password.

- **Five tries an hour per address**, and the whole site slows down if many
  wrong attempts arrive at once. Compare that with eight an hour for ordinary
  login — recovery is deliberately tighter.
- **Codes and answers are hashed with scrypt**, the same as the password. The
  database does not hold anything that can be read back and used.
- **A code is deleted the moment it works.** Reusing one fails.
- **The owner key is compared in constant time**, so the comparison cannot be
  timed to guess it character by character.
- **Every successful recovery is dated and shown in Settings**, and signs
  everyone out.

---

## One unrelated thing worth fixing

Your GitHub repository `expesnse-tracker-library` is **public**. No passwords or
keys are in the code — those live in Vercel's environment variables and in the
database — so this is not an emergency. But it is an internal company tool, and
a public repository means anyone can read how it works, including its security.

GitHub → the repository → **Settings** → scroll to the bottom → **Change
repository visibility** → **Private**. It takes ten seconds and changes nothing
about how Vercel deploys it.

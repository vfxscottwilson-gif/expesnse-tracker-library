# Getting it online

Three steps: put the code somewhere Vercel can read it, point Vercel at the
right folder, and give it a database. About ten minutes the first time, and
about thirty seconds for every change after that.

## 0. Unzip it

Unzip `expense-tracker.zip`. Inside is a folder called **`team-hub`**. Keep that
name — Vercel is configured to look for it.

## 1. Put the code on GitHub

This is the route worth taking, because after it every future change is one
push and Vercel redeploys on its own.

1. Go to **github.com/new**. Name the repository `expense-tracker`, keep it
   **Private**, and create it. Don't add a README.
2. On the page that appears, GitHub shows a box titled *"…or upload an existing
   file"* — click **uploading an existing file**.
3. Drag the **contents** of the `team-hub` folder into the box — not the folder
   itself. You should see `public`, `api`, `lib`, `package.json` and the rest at
   the top level.
4. Click **Commit changes**.

If you'd rather skip GitHub entirely, see *Deploying without GitHub* at the
bottom.

## 2. Point Vercel at it

1. Go to **vercel.com** → **Add New** → **Project**.
2. Pick the `expense-tracker` repository and click **Import**.
3. Before you click Deploy, open **Build and Output Settings**:
   - **Framework Preset:** Other
   - **Root Directory:** leave it empty if you uploaded the *contents* in step
     1.3. If you uploaded the whole `team-hub` folder instead, set it to
     `team-hub`. **Getting this wrong is what caused the 404 last time.**
   - **Build Command:** leave empty
   - **Output Directory:** leave empty
4. Click **Deploy**. It will finish in under a minute, and the site will load
   but say the database isn't connected. That's expected — step 3 fixes it.

## 3. Give it a database and a file store

Still in the Vercel project:

1. **Storage** tab → **Create Database** → **Neon** (Postgres) → connect it to
   this project. Vercel adds `DATABASE_URL` for you. Nothing to copy or paste.
2. **Storage** tab again → **Create** → **Blob** → connect it. This is where
   pictures and files go. Make sure it is **private**, not public. Vercel adds
   `BLOB_READ_WRITE_TOKEN`.
3. **Settings** → **Environment Variables** → add one of your own:
   - Name: `SETUP_CODE`
   - Value: any phrase only you know, for example `levelup-first-run-2026`
   - Environments: tick all three
4. **Deployments** tab → the three dots on the newest one → **Redeploy**. The
   new variables only reach the app on a fresh deploy.

## 4. First run

1. Open `https://your-project.vercel.app/#setup=levelup-first-run-2026`
   (your `SETUP_CODE` after the `=`).
2. Choose the team password — at least 10 characters. Everyone on the team uses
   this one password.
3. Type your name. You land on the dashboard.

That link only works once. After the password exists, the app ignores it.

Share the plain `https://your-project.vercel.app` address with your team, plus
the password, sent separately.

## 5. Every change after this

Push to GitHub and Vercel redeploys on its own, usually in about forty seconds.
Nothing in the database is touched by a deploy — your money, notes, files and
board all survive.

## Deploying without GitHub

If you want it online right now without touching GitHub:

```bash
npm i -g vercel        # once
cd team-hub
vercel --prod          # sign in when it asks, accept the defaults
```

Then do step 3 above in the dashboard and run `vercel --prod` once more. The
downside is that there's no copy of the code anywhere but your laptop, and each
change means running that command again by hand.

## If something is wrong

**404 on every page.** Root Directory is pointing at the wrong level. Settings →
General → Root Directory. It must be the folder that directly contains
`public/` and `api/`. Change it and redeploy.

**"Database not connected".** Either the Neon database is not attached to this
project, or you attached it after the last deploy. Check Storage, then redeploy.

**Pictures upload but don't appear.** The Blob store isn't attached, or it was
created as public. Small files fall back to the database, which is why some work
and some don't. Attach a private Blob store and redeploy.

**The setup link says the code is wrong.** `SETUP_CODE` was added after the last
deploy. Redeploy and try again.

**You forget the team password.** In the Neon console, SQL editor, run
`DELETE FROM kv WHERE k = 'pwd';` then open the setup link again. Nothing else
is lost.

## Running it on your own machine

```bash
cd team-hub
npm run dev        # http://localhost:3000, local file, no accounts needed
npm test           # the API tests
npm run test:ui    # the full browser suite: 44 checks and 30 benchmark items
```

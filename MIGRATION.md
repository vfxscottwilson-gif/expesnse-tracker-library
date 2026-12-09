# Moving to the new version without losing anything

## The one thing worth understanding

**Your data is not in the code.** Every row, note, prompt, budget and board
lives in the Neon Postgres database. Every picture and file lives in the Vercel
Blob store. Both are attached to your Vercel project and neither is touched when
you deploy.

That means replacing the code is safe by design. A deploy swaps the pages and
the one function behind `/api/*`; the database carries on exactly as it was.

So the real risk is not the deploy. It is **deleting the wrong thing**. The two
things to never delete are the **Neon database** and the **Blob store**.

```
  Vercel project  →  the code      →  safe to replace, redeploy, even delete
  Neon database   →  all your rows →  NEVER delete
  Blob store      →  your files    →  NEVER delete
```

---

## Step 0 — Take a copy first. Five minutes.

Even though nothing below should lose data, do this. It costs nothing.

1. Open your live site and log in.
2. **Settings → Safety copies → Download backup**.
3. Save the file somewhere you will find it again, for example
   `Desktop/expense-tracker-backup-2026-12-08.json`.

That file holds every row, note, prompt, budget and board. It does **not** hold
your pictures and files — those stay in the Blob store, which you are not going
to delete. The file can be loaded back in at any time from
**Settings → Safety copies → Bring back from a file**, and there is a test in
this project that proves it works: it edits a row, restores the backup, and
checks the original came back.

The app also keeps its own daily copies, the last 14 of them, in the same place.

---

## Route A — Keep the project, just update the code. **Recommended.**

This is the one to take. Nothing is deleted, the database and the file store
stay attached, and you are back online in under a minute.

### If your project is connected to GitHub

1. Unzip `expense-tracker.zip`. Inside is a folder called `team-hub`.
2. Open your repository on GitHub → **Add file → Upload files**.
3. Drag in the **contents** of `team-hub` — `public`, `api`, `lib`,
   `package.json` and the rest. Not the folder itself.
4. **Commit changes.**
5. Vercel notices and redeploys on its own. Watch the **Deployments** tab; it
   takes about forty seconds.
6. Open the site and hard-refresh once (**Ctrl+Shift+R**, or **Cmd+Shift+R** on
   a Mac) so the browser picks up the new files.

Done. Your password still works, every row is where you left it.

### If your project is not connected to GitHub

```bash
npm i -g vercel        # once
cd team-hub
vercel --prod
```

When it asks, link to the **existing** project rather than creating a new one.

---

## Route B — You want a clean, new project

Only do this if you really want a new URL or a fresh project. It takes longer
and there are two places to get it wrong, both marked below.

1. **Find your database first.** Vercel → your current project → **Storage**.
   Write down the name of the Neon database and the name of the Blob store.
   You are going to attach these same two to the new project.
2. **Create the new project.** Add New → Project → import the repository.
   - Framework Preset: **Other**
   - Build Command: **empty**
   - Root Directory: the folder that directly contains `public/` and `api/`.
     *Getting this wrong is what gave you the 404 last time.*
3. **Attach the same database.** In the new project: **Storage** → **Connect
   Store** → pick the **existing** Neon database from the list.
   **Do not create a new one.** Creating a new database gives you an empty app
   and your data will look like it has vanished — it has not, it is still in the
   old database, but you will have to come back here and attach the right one.
4. **Attach the same Blob store**, the same way. Connect the existing one, do
   not create a new one, or your pictures will not load.
5. **Copy `SETUP_CODE`** across under Settings → Environment Variables. You
   will not need it — the password already exists in the database — but keep it
   for the future.
6. **Redeploy.** Deployments → the newest → the three dots → **Redeploy**.
   Environment variables only reach the app on a fresh deploy.
7. **Open the new URL and log in with your existing team password.** If your
   rows are all there, the database is attached correctly. Open a picture to
   confirm the Blob store is too.
8. **Only now**, delete the old project: old project → Settings → scroll to the
   bottom → **Delete Project**.
   When it asks, it may offer to delete the connected stores as well.
   **Say no. Leave the database and the Blob store alone.** They are the ones
   your new project is now using.
9. Give your team the new URL.

---

## If something looks wrong

**"Everything is empty."** You are pointed at a new, empty database. Nothing is
lost. Vercel → Storage → disconnect the empty one, connect the original Neon
database, redeploy.

**"Database not connected."** No database is attached, or one was attached after
the last deploy. Attach it, then redeploy.

**Pictures do not load, but rows are fine.** The Blob store is not attached, or
a new empty one is. Connect the original and redeploy.

**The site looks like the old version.** The browser cached it. Hard-refresh:
Ctrl+Shift+R, or Cmd+Shift+R on a Mac.

**404 on every page.** Root Directory. Settings → General → Root Directory, set
it to the folder that directly contains `public/` and `api/`, then redeploy.

**You deleted the database by accident.** Neon keeps deleted projects for a
short window — check neon.tech first. If it is gone, make a new database,
attach it, open the app, run through the first-run setup, then
**Settings → Safety copies → Bring back from a file** with the backup from
Step 0. Rows, notes, prompts and boards all come back. Pictures only come back
if the Blob store still exists.

---

## After you are on the new version

Nothing to migrate and nothing to re-enter. The new version reads the same
records the old one wrote; the Board tab and prompt versions are new kinds of
record that simply did not exist before, so your existing rows are untouched.

One thing worth doing on day one: **Settings → Appearance** and pick your
accent colour. The logo, the buttons, the charts and the sign-in screen all
follow it.

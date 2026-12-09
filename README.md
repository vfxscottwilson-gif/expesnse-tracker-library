# Level Up VFX — Expense Tracker

A private, password-protected place for a small team to keep everything in one
searchable spot: money in, money out, budgets, what you plan to buy, a visual
board, notes, files and a reusable prompt library.

| Tab | What it holds |
| --- | --- |
| Home | Where this month stands in one screen: status strip, hero number, money in / out / to buy, 6-month flow, category breakdown, spending calendar, budget meters, what needs you, what is coming |
| Money in / Money out | Rows grouped by day with daily and monthly totals, categories, sorting, Excel (CSV) download |
| Budget | A monthly limit per category, what is left, and how much that is per day |
| Want to buy | Planned purchases by month with the benefit of each; "We bought it" copies the plan straight into Money out |
| Board | An infinite canvas — sticky notes, cards, frames, text, connectors, pasted images, links to rows in other tabs |
| Research & notes | Notes with links, lists and pasted screenshots |
| Pictures & files | Drag-and-drop / paste gallery, stored privately |
| AI prompts | Prompt library with version history and one link any AI assistant can read |
| Your own tabs | Add money tables, note boards or galleries of your own |

Also: search across everything, move things between tabs, trash with undo
(30 days), daily backups, dark mode, a phone layout with a bottom dock, and a
personal accent colour.

**Putting it online for the first time: `DEPLOY.md`.**
**Replacing a version that already has your data in it: `MIGRATION.md`.**

## Start here

- `PURPOSE.md` — the problem this solves and the three questions the home
  screen must answer in one glance
- `DASHBOARD.md` — every home-screen widget, what question it answers and why
  that chart type
- `docs/DESIGN_TOKENS.md` — colour, type, space, motion
- `docs/SECURITY_NOTES.md` — what protects this, and what does not
- `docs/REFERENCE_MATCH.md` — what was taken from each reference image
- `docs/CHANGELOG.md` — what changed in this rebuild
- `DEPLOY.md` — getting it online, step by step
- `MIGRATION.md` — replacing a live version without losing your data
- `RECOVERY.md` — getting back in when the password is forgotten, and the three ways to make sure you can

## How it is built

- `public/` — the site itself: plain HTML, CSS and ES modules, no build step.
  Source Sans 3 and Archivo Black are bundled under the SIL Open Font License.
- `api/index.js` + `lib/` — the backend, one Vercel Function serving `/api/*`
- Database: Postgres (Neon, via the Vercel Marketplace), `DATABASE_URL`
- Files: a **private** Vercel Blob store (falls back to the database for small
  files if no store is connected)

## Environment variables

Vercel → Project → Settings → Environment Variables.

| Name | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes — added automatically by the Neon integration | Postgres connection |
| `BLOB_READ_WRITE_TOKEN` | recommended — added automatically when a Blob store is connected | Picture and file storage |
| `SETUP_CODE` | yes, for first use | One-time code for creating the team password. Open `https://your-site/#setup=CODE` |

**Vercel project settings:** Root Directory must be `team-hub`, Framework
Preset *Other*, no build command. Getting this wrong is what causes a 404 on a
deploy that otherwise succeeded.

## Run and test on your computer

```
npm run dev     # http://localhost:3000, local SQLite file, no accounts needed
npm test        # API tests
npm run test:ui # the full browser suite: 44 checks + the 27-item benchmark
```

The browser suite seeds six months of realistic data, drives the real UI in
Chrome and asserts the things that are easy to regress: the page never scrolls,
nothing overflows at nine widths from 320px to 1920px, every card is at least
75% filled, every visible text pair passes contrast in both themes, touch
targets are 44px on phones, only transform and opacity are animated, and
reduced motion stops everything.

## Forgot the team password?

Click **Forgot password?** on the login screen. It accepts an owner key from
your hosting environment variables (`RECOVERY_KEY`, or `SETUP_CODE`), a
one-time recovery code, or a security question answer — whichever you set up in
**Settings → If you forget the password**.

If none is set up yet, `RECOVERY.md` has the way back in, including the database
route that always works.

## What is left

Honest list of what this does not do yet.

1. **Per-person accounts.** Everyone shares one password, so the app records
   *when* something changed but never *who* changed it. The v5 brief asks for
   an admin/employee permission matrix; building it means an email-and-password
   table, an invite flow and a migration that logs everyone out and resets the
   team password. That is a deliberate next step rather than something to slip
   in silently — see `docs/SECURITY_NOTES.md`.
2. **Roles and permissions.** Follows from the above. Right now anyone who can
   log in can edit or delete anything; trash and undo are the safety net.
3. **Attachments on money rows.** You can keep a receipt in Pictures & files,
   but you cannot yet pin it to the expense it belongs to.
4. **Recurring entries.** Rent and subscriptions are typed in each month.
5. **Multi-currency.** One currency symbol for the whole site, set in Settings.
6. **Board collaboration.** The board saves like any other record, so two people
   editing it at the same moment will overwrite each other's layout. Everything
   else uses revision checks and warns you instead.
7. **Export beyond CSV and the JSON backup.** No PDF or Excel formatting.
8. **Offline use.** The app needs a connection; it is not a PWA that works on a
   plane.

# Changelog

## V8 — the colours mean something, the board is a design tool

**Why the live app looked different from the preview.** The dashboard's biggest
card was painted dark red whenever money out was larger than money in. Your
December has Rs 0 of income typed in, so it went red; the preview had income in
it, so it stayed blue. Nothing was broken and no cache was stale — the rule was
simply wrong. Red is an alarm, and "income not entered yet" is not an alarm.
The hero card now stays in the accent whatever the numbers say, and there is a
check in the test suite that fails if it ever turns into an alarm colour again.

- The version running is printed in Settings → This install. If it does not
  match what you just deployed, the page is still the old one.
- Every script and stylesheet is version-stamped and served with a
  revalidation header, so a browser cannot hold half of an old build.
- Red is a real red now (#d32f2f light, #ff5f5f dark), not a maroon.
- The dashed budget rail is gone from the running-total chart, the area under
  the line fades out instead of ending in a cliff, and the gridlines are solid.
- Summary boxes carry a colour rail: accent by default, green when something is
  bought, red when something is overdue. Buying cards do too.
- "We bought it" is a green gradient button.
- Categories are a real list — Money out → Categories, or Budget → Categories.
  Add, rename and delete. Deleting clears the category off the rows that used
  it, so a stray "7000" cannot come back.
- Category colours fan away from purple instead of through it.

**The board.** Layers list down the left, design panel down the right, tools in
a pill at the bottom, zoom and shortcuts bottom-right: the same furniture Figma
has. Grips on all eight sides, shift-drag to keep the proportions, X/Y/W/H
typed in, size presets, opacity, corner radius, fill, text size with a stepper
and alignment, and front/back ordering. Shortcuts: V S R C F T L H, Space to
pan, Enter to edit, arrows to nudge (Shift for ten), Ctrl D/A/Z, Ctrl ] and [
for front and back, Ctrl +/−/0, Shift 1 to fit, Shift 2 to zoom to what is
picked, Delete, Esc.

## V7 — the board works like a design tool

### Fixed

- **You could not type on the board.** Every pointerdown pulled focus back to
  the canvas, including the click that was meant to place the caret, so the
  moment you clicked into a note the keyboard stopped reaching it. A click
  inside the note being edited is now left alone.
- **The colour swatches floated over the canvas**, covering whatever sat behind
  the selection. They were pinned above the node and clamped at the top of the
  screen, so near the top they landed on other work.

### Changed

- **Properties live in a panel at the right edge**, the way a design tool does
  it: position, width and height, fill, text size, duplicate and delete. It
  never overlaps the canvas content, and a test fails the build if it does.
- **Text size is adjustable per node** — 12 through 48.
- **Figma's keyboard shortcuts**, as close as makes sense here:

  | Key | Does |
  | --- | --- |
  | `V` | Move |
  | `S` | Sticky note |
  | `R` | Card |
  | `F` | Frame |
  | `T` | Text |
  | `L` | Line between two things |
  | `H` or hold `Space` | Pan |
  | `Enter` | Edit the selected thing |
  | `Esc` | Deselect |
  | Arrows / `Shift` + arrows | Nudge 1px / 10px |
  | `Ctrl/Cmd` `D` | Duplicate |
  | `Ctrl/Cmd` `A` | Select everything |
  | `Ctrl/Cmd` `Z` | Undo |
  | `Ctrl/Cmd` `+` / `-` / `0` | Zoom in, out, 100% |
  | `Shift` `1` | Fit everything |
  | `Shift` `2` | Zoom to selection |
  | `Delete` | Delete |

- The shortcut strip is on the board itself, so none of this has to be
  remembered.

### Tests

Three new: typing into a note and having it survive a click away and a reload;
the properties panel never covering a node; text size actually changing.
50 browser checks, 38 benchmark items, 29 API checks.

## V6 — black theme, 60/30/10

### Changed

- **The dark theme is a black theme.** A neutral near-black field, surfaces a
  subtle step above it, and the accent spent on four things only: the active
  nav item, the one hero card, the primary button, and the data in the charts.
  Sampled from the supplied reference — field `#191919`, surfaces `#222224`,
  accent in three places — and matched in proportion.
- **Gradients no longer bottom out in black.** The reference's hero runs
  `#8152c6` to `#2d2439`: the dark end is still a colour. Ours was falling
  almost to black, which made the ramp read as harsh and the card as a hole in
  the page. The fall is shallower and the floor stays well clear of black.
- **The accent stops coating the chrome.** Version badges, the current-version
  row and similar were filled with the accent; they are neutral now. That is
  what keeps the 10% meaningful.
- **Category colours are analogous to the accent**, not a fixed rainbow — the
  donut stayed blue when the accent was green. They are generated from the
  accent's hue rotated either side and stepped through lightness.
- **The ink ramp is derived, not fixed.** Lifting the surfaces off pure black
  costs contrast, so each ink step is raised until it clears its bar against
  the brightest surface it can sit on. Change the theme and the text follows.

### Added

- **Semantic collisions resolve themselves.** A green accent sat 9° from the
  green that means "money in" — two greens, neither carrying information. The
  app now detects that and moves the semantic colour out of the way until it is
  measurably a different value. It is a rule, so it holds for any accent.
- **V10 and V10b** replace a blunt earlier check. The accent must stay 25° clear
  of the *alarm* colours, where a collision would be dangerous; anything in its
  own family must be split by brightness instead.

### Fixed

- The dark-mode check previously demanded a *neutral grey* background, which
  enforced an instruction that had since been reversed. It now asserts what is
  actually wanted: one soft field, tinted rather than saturated, in a sane
  lightness band.

49 browser checks, 36 benchmark items, 29 API checks.

## V5 — the dark theme, fixed properly

The contrast tests up to now ran on six months of seeded demo data in light
mode — the friendliest case there is. Dark mode with one month of real,
lopsided data was never measured, and that is exactly where it fell apart.

### Fixed

- **A zero is no longer an alarm.** "Overdue Rs 0" was painted in alarm red and
  "Already bought Rs 0" in green. Colour was being applied by category rather
  than by meaning, so a page where nothing was wrong looked like four warnings.
  A figure of zero now stays in the ordinary ink.
- **The hero card was a billboard.** Its red ramp was tuned against white; on a
  near-black ground the same colours read as an emergency. Dark mode now has
  its own deep, low-contrast ramp.
- **The whole dark palette was pulled back.** The semantic colours were bright
  versions of the light ones; each is now a step down in chroma, so it still
  carries meaning without shouting across the page.
- **"We bought it" was the loudest thing on the page.** Four solid green
  buttons pulled the eye off the names and prices, which are what the page is
  about. The colour now lives on the icon and the fill only arrives on hover.
- **The area under the running-total line was a solid slab** with a hard edge,
  because `--accent-weak` is an opaque navy in dark mode. It is a translucent
  wash now, so the line stays the thing you read.
- **Cards were padded out to match their tallest neighbour.** One plan with a
  note left the three beside it with a block of empty card underneath.
- **The dashboard ended in a void** at the bottom right. The tall chart is now
  paired with two stacked cards instead of one short one.
- **A month with nothing in it looked like a broken chart.** Empty months get a
  baseline tick.
- **`--accent-line: #2b4karma`** — an invalid colour sitting in the dark theme.
  Browsers drop a bad value silently, which is why it survived.

### Added, so this cannot happen again

- **V13** — every hex colour in the stylesheet is parsed and must be valid.
- **V14** — the full contrast audit, re-run in **dark mode with thin, lopsided
  data**: one month of spending, no income. This is the case that broke.
- **V15** — any figure reading zero must not be in an alarm colour.
- **V16** — no card may be padded out to match a taller neighbour.

35 benchmark items, 49 browser checks, 29 API checks.

## v3.0 — a way back in

Until now, forgetting the team password meant a trip to the database. Three
ways back in, each working on its own, set up in **Settings → If you forget
the password**.

### Added

- **Owner key.** `RECOVERY_KEY` in the hosting environment variables (or the
  existing `SETUP_CODE`). Readable in the Vercel dashboard at any time, so
  whoever controls the deployment can always get in. Nothing to remember.
- **One-time codes.** Ten, generated in the app, shown once, downloadable, each
  usable once and deleted the moment it works. These cover the case the owner
  key does not: losing the hosting account itself.
- **Security question.** Optional and off by default. Built because it was
  asked for; the UI says plainly that it is the weakest of the three and why.
- **A real "Forgot password?" screen.** It used to be a dialog explaining that
  there was no way back. It now lists whichever methods are set up, takes one,
  and sets a new password.
- **`RECOVERY.md`** — getting back in today, what to set up, and why email
  resets and authenticator apps were not the answer to this particular problem.

### How it is protected

Five tries an hour per address against eight for ordinary login, and the site
slows globally under a burst. Codes and answers are scrypt-hashed like the
password. The owner key is compared in constant time. Every recovery is dated,
shown in Settings, and signs every device out — so a recovery you did not do is
visible within minutes.

### Tests

Four new ones, including the whole lockout: make codes, log out, reset with a
code, confirm the same code is refused a second time, and confirm the new
password works. 49 checks.

## v2.6 — smooth curves, and a tested way to move

### Changed

- **The line chart is a curve, not a zigzag.** It uses a Fritsch-Carlson
  monotone cubic rather than a plain spline: the corners go, but the line can
  never bulge above or dip below a total it has already passed, so it cannot
  draw money that was never spent. A naive smoothing would.
- Bars in the money-flow chart got a slightly softer top radius.

### Added

- **`MIGRATION.md`** — replacing a live version without losing data. The short
  version: the data is in Neon and the Blob store, not in the code, so a deploy
  cannot touch it; the only real risk is deleting the wrong thing, and the file
  marks exactly where that can happen.
- **A test for restoring a backup.** The suite now downloads a backup, edits a
  row, restores the file, and checks the original came back and the later edit
  is gone. That is the claim `MIGRATION.md` rests on, so it is now proven on
  every run rather than assumed. 45 checks.

## v2.5 — one line on the pace chart

### Changed

- **"How the month is running" draws this month only.** The grey comparison line
  for last month is gone, along with the flat stretch of it that ran along the
  bottom of the chart. Last month is still worked out — the line under the chart
  still says how far ahead or behind you are — but a second line crossing the
  whole width did not earn its space.
- With one series, the scale is set by this month alone, so the curve now fills
  the chart instead of being squashed by a bigger previous month.
- The legend is gone too: one series needs no key. It comes back only when the
  budget line is on the chart.

## v2.4 — no boxes, one colour, arrows that point somewhere

### Changed

- **The mark never sits in a box.** The rounded tile is gone from the sidebar,
  the tab sheet and the loading screen. The glyph sits directly on the surface
  and carries its own gradient — a light tint at the top left down to a deep
  shade at the bottom right — so it reads as a lit object rather than a flat
  silhouette. The app icons keep their tile, because that is what an icon is.
- **Both marks on the sign-in screen follow the accent.** The Level Up VFX mark
  is recoloured to the accent hue, keeping every stop's lightness and relative
  chroma, so its folded edge and its shadow survive the change. Pick a new
  accent and the two marks move together instead of clashing.
- **The sign-in arrow points the way you are going.** It was a diagonal
  up-and-right arrow, which conventionally means "opens somewhere else". Logging
  in does not take you off the site, so it is a plain right arrow now, smaller.
- **The "open this tab" buttons** on the dashboard cards used the same diagonal
  arrow. They move you to another tab inside the app, so they point right too.
- The link glyph between the two names is the horizontal chain link.

### Added

- **V12 benchmark check** — nothing in the app may put a background, image or
  border behind the mark. **V11** now also compares the two sign-in marks to
  each other and fails if their hues sit more than 20° apart. 31 items in total.

## v2.3 — the new app mark

### Added

- **The new Expense Tracker mark**: three figures, the middle one with its arms
  over the other two. Traced from the supplied artwork rather than redrawn by
  hand — at the original's size it matches **99% of the pixels**. One filled
  path, so it stays sharp at any size.
- The mark is filled with **tints, tones and shades of the current accent**: a
  four-stop ramp running at the same 22° the parent mark uses, so the two read
  as a pair. Change the accent in Settings and the logo changes with it.
- **`DEPLOY.md`** — getting it online step by step, including the Root Directory
  setting that caused the 404, and what to do when each thing goes wrong.

### Changed

- The old ledger mark is gone, replaced everywhere: sign-in lockup, sidebar,
  loading screen, browser tab, and the whole app-icon family including the
  maskable Android one.
- The loading screen's mark now arrives with one short scale and fade. The old
  stroke-by-stroke draw does not apply to a filled shape.
- **The link between the two names in the lockup** is now the horizontal chain
  link the reference uses, not a diagonal one.

## v2.2 — the group sign-in look

### Added

- **The Level Up VFX mark**, traced from the supplied artwork as a vector: two
  offset sheets, the front one with a folded edge along its leading sides and a
  soft shadow on the sheet behind. Measured against the original PNG pixel by
  pixel, the mean colour error is about 2%. It is drawn from paths and
  gradients, so it stays sharp at any size and can be recoloured.
- **V11 benchmark check** — the sign-in screen must pass contrast on every
  visible text pair, and both marks must be flat (no tile behind either).
  30 items in total.

### Changed

- **The sign-in screens now carry the group's look rather than the app's
  theme**: a dark canvas with a dot grid and an accent glow, the two-mark
  lockup, a bordered card, and the footer note — the same shell every Level Up
  VFX app uses, so they read as one family. Only the accent follows the app.
  This applies to all three entry points: first setup, log in, forgot password.
- **Both marks in the lockup are flat.** The rounded tile behind each one is
  gone; they sit directly on the canvas, the way the reference does it.
- **The app's own mark takes the accent colour** on the sign-in screen, as a
  gradient generated from whatever accent is set, so the two marks read as
  parent brand and app rather than as two unrelated logos.

### Fixed

- **The button label could fail contrast at the dark end of its gradient.**
  The accent ramp was checked only at its middle stop, so a mid-tone accent
  could end up with near-black text sitting on a stop that was too dark for it.
  Every stop of the button gradient is now held above 4.5:1 against the label:
  a light accent takes near-black text and the ramp is pulled up, anything else
  takes white and the ramp is pulled down.
- The sign-in inputs were inheriting the light theme's field colours on the
  dark canvas.
- The benchmark's own contrast maths could not read the `color(srgb …)` values
  that `color-mix()` computes to, and scored those colours as black.

## v2.1 — logo, a fuller dashboard, mobile fixes

### Added

- **New logo**, redrawn to the supplied reference: a fanning page stack with two
  rising arcs. Vector at every size — splash, sidebar, login lockup, favicon,
  app icons, maskable Android icon. Each stroke carries `pathLength="100"`, so
  the draw-in animation is exact and stays exact if a curve is ever adjusted.
- **How the month is running** — a line chart of the running total day by day,
  against the same stretch of last month and, when it is close enough to be
  useful, the budget line. The footer says how far ahead or behind you are.
- **What changed since last month** — the categories that moved most, as
  diverging bars, with the total swing underneath.
- **By the numbers** — average a day, entries this month, days with nothing
  spent, categories used.
- **M3 and M4 benchmark checks** — the dock must not move a pixel while the page
  scrolls, and every dock indicator must be centred on its icon. 29 items now.

### Changed

- **The sidebar is grouped**: Money (money in, money out, budget), Plan (want to
  buy, board), Library (notes, files, prompts), then your own tabs. One long
  list became three short ones.
- **The bottom dock's active indicator** is now a pill around the icon with the
  label beneath it, in place of a sliding block behind the whole button. It is
  centred by the layout itself, so there is no position to compute and nothing
  to drift.
- The daily average and the month projection are rounded, not shown to the
  paisa.

### Fixed

- **The dock drifted while scrolling on phones.** The shell was sized by the
  viewport (`100dvh`), so every time a mobile browser's address bar collapsed or
  reappeared the whole grid resized and the bars moved. The shell is now pinned
  with `position: fixed; inset: 0` and the page refuses overscroll, so only the
  middle column scrolls. A test scrolls to the bottom and back and fails if the
  dock moves even one pixel.
- **The dock indicator sat off-centre.** It was absolutely positioned against
  the bar's padding box while the buttons sat inside the padding, so it was
  10px taller and 5px up and left of what it was meant to highlight.
- The app mark vanished from the login lockup: its `mk app` class collided with
  the new `.app` shell rule. The lockup class was renamed.
- The spending-pace chart was being flattened by a budget many times larger than
  actual spending; the budget line now joins the scale only when it is within
  reach of it.

## v2 — the v5 prompt rebuild

### Added

- **Board tab** — an infinite canvas with sticky notes, cards, frames, text,
  connectors and pan. Marquee select, drag, resize, inline edit, colour palette,
  zoom and fit, duplicate, delete, undo. Paste an image straight onto it. Link a
  note to an existing row in any other tab. Saved like any other record, so it
  is in the backup and it survives a reload.
- **Prompt versioning** — every prompt carries a version badge you name
  yourself. Saving an edit as a new version pushes the current one into the
  history instead of overwriting it. A "*n* older" chip opens the history and
  each old version can be restored, which itself is recorded as a version, so
  you can go back again.
- **Accent colour** — Settings → Appearance. Pick one of eight, or type any hex.
  The whole ramp is generated in OKLCH so buttons, nav, charts, the logo and the
  hero gradient all repaint together and every pairing stays above 4.6:1. The
  screen reports the measured hue and contrast, and warns on purple.
- **Loading screen** — the app mark draws itself stroke by stroke over an
  indeterminate bar while data loads, then fades out. No layout shift behind it.
- **Login screen** — rebuilt to the Outreach reference, with the Level Up VFX
  lockup, on every entry point including mobile.
- **Vector logo** — the mark is an SVG at every size: splash, sidebar, login,
  favicon, app icons and the maskable Android icon.
- **Phone layout** — a bottom dock with a centre add button, a sheet-style tab
  menu, wide tables that become cards, and 44px touch targets throughout.
- `PURPOSE.md` and `DASHBOARD.md` — the questions the home screen has to answer
  and the widget-by-widget justification for how it answers them.

### Changed

- **The dashboard was rebuilt around three questions** (*where do I stand, what
  needs me, what is coming*). It now carries a status strip, a hero plus three
  KPIs, money flow, a category breakdown, a spending calendar, budget meters,
  a needs-you list, recent rows, what is coming and a plain-language insight
  line — all above or just below the fold at 1440px, no half-empty cards.
- **Typeface replaced.** The old face had proportional digits, so every money
  column in the deployed app was visibly ragged. Source Sans 3 has equal-width
  digits; Archivo Black carries the hero numbers.
- **Dark mode is neutral.** `--bg` is `#0b0c0e` with a 3-point channel spread
  instead of the previous blue-tinted grey.
- Tab names are sentence case: *Money in*, *Money out*, *Want to buy*.
- The app reopens the tab you were last on.
- Cards in the KPI row are tappable in full, not just via the corner arrow.
- The spending calendar stops at the end of the current week instead of drawing
  four empty future rows.
- Projections are rounded to the nearest hundred.

### Fixed

- Tables no longer overflow the viewport at 320px.
- Contrast failures in both themes: the faintest text, all four meaning
  colours, the outgoing flow bar and the negative hero gradient.
- Dashboard cards that were 47–73% empty now fill 99–100%.
- The board toolbar was swallowing its own clicks (the canvas captured the
  pointer first).
- The board kept being rebuilt on every re-render, losing your tool, selection
  and zoom.
- The board's empty-state text stayed visible behind real notes.
- A closing modal lingered long enough for the next click to hit it.
- Seed and sample data no longer create future-dated rows.

### Known gaps

Listed in `README.md` under *What is left*.

# Reference read, and what was matched

Nine reference images came with the brief, described as references rather than
rules. Here is what each one was read as, what was taken, and what was
deliberately not taken.

## 1. Outreach login ("Connect to …")

**Read as:** a centred card with a two-app lockup above it, a single field, a
full-width primary button, and one line of reassurance below.

**Taken:** the whole structure. The lockup is `[Level Up VFX mark] Level Up VFX
🔗 [app mark] Expense Tracker`. Heading reads *Connect to Level Up VFX*, the
sub-line reads *To open Expense Tracker, please log in:*, the button reads
*Log in →*. The same lockup is used on the setup and "forgot password" screens
so every entry point looks like one family. On phones the lockup stays at the
top of the card and the field and button go full width.

**Not taken:** the reference's OAuth scope list, which has no meaning here, and
its email field — this app still shares one team password, so there is nothing
to put in it.

**Revised in v2.2** after the real artwork arrived. The sign-in screens are now
a fixed dark canvas rather than following the app's light/dark setting, both
marks sit flat with no tile behind them, and the Level Up VFX logo is the real
one traced as a vector. The intent is that every app in the group shows the same
sign-in shell and differs only in the app mark and the accent.

## 2–5. Dashboard references (dark analytics, light SaaS, finance cards, metrics grid)

**Taken:**
- a hero number that is much larger than its neighbours — the hero is 40px
  against 25px for the other KPIs, a test enforces a 1.5× gap
- a KPI row across the top, chart row beneath, table row last
- a thin status strip above the cards for the facts that are one word long
- each card carries a footer with the one number the card implies but does not
  state — biggest single cost, heaviest weekday, total left, plans total
- the muted grey "compare" bar behind the coloured "current" bar in the money
  flow chart

**Not taken:**
- the dark-navy backgrounds. Dark mode here is neutral grey-black, as asked.
- the rainbow category palettes. Five chart colours, all tested for contrast,
  and the four meaning colours never change with the accent.
- sparkline-in-every-card. A sparkline that nobody reads is decoration.

## 6. Figma / FigJam board

**Read as:** an infinite canvas with sticky notes, cards, frames, connectors, a
floating tool bar at the bottom, and a colour palette that appears over the
selected note.

**Taken:** all of it, at a smaller scale — select / note / card / frame / text /
connector / pan, marquee select, drag, resize, inline edit, zoom and fit,
duplicate, delete, undo, paste an image straight onto the canvas, and link a
note to an existing item in another tab.

**Not taken:** multiplayer cursors, comments and components. Those need a
real-time backend; the board saves as an ordinary record like everything else.

## 7. Prompt library with versions

**Read as:** each prompt carries a small badge with its version name, and older
versions stay reachable.

**Taken:** the badge (`v5`, or whatever you type), a "*n* older" chip that opens
the history, and a restore button on each old version. Restoring does not
delete anything — the version you were on is pushed into the history first, so
you can always go back again. The AI feed publishes the current version only,
and says in its header how many older ones exist but are not included.

## 8–9. Mobile frames

**Taken:** a bottom dock with five destinations and a centre add button, a
sheet-style tab menu, cards instead of wide tables, and 44px touch targets
everywhere below 1024px.

**Not taken:** the blurred translucent bars. They cost contrast and the app has
to pass real measured contrast in both themes.

## Where this deviates on purpose

| Reference suggests | This app does | Why |
| --- | --- | --- |
| Equal-height cards in a row | Natural heights, `align-items: start` | Equal heights were what created the half-empty cards in the first place |
| Numbers written inside heat cells | Date and amount in the tooltip and screen-reader label | No single text colour can clear 4.5:1 across a five-step colour ramp |
| Purple/indigo accents | Blue default, purple warned about | Asked for |
| Skeleton loaders | One splash screen that covers the only real wait | After the first load the data is already in memory, so a skeleton would be a fake delay |

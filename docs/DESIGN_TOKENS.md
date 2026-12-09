# Design tokens

Everything visual comes from CSS custom properties declared at the top of
`public/style.css`. Change a token and the whole app follows — charts, the logo,
the board and the login screen all read the same variables.

## Colour

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--bg` | `#f4f6f9` | `#0b0c0e` | page behind everything |
| `--card` | `#ffffff` | `#17191d` | card and bar surfaces |
| `--inset` | `#eef1f6` | `#202329` | wells, inputs, empty heat cells |
| `--line` | `#e3e8ef` | `#2a2e35` | ordinary borders |
| `--line-soft` | `#edf0f5` | `#23262c` | row separators |
| `--ink` | `#0f1621` | `#f2f4f7` | primary text |
| `--ink-2` | `#36404f` | `#c3c9d2` | secondary text |
| `--muted` | `#5a6778` | `#98a1ad` | labels, captions |
| `--faint` | `#636c79` | `#7f8792` | the quietest text that still passes 4.5:1 |

Dark mode is deliberately neutral: `--bg #0b0c0e` has a red/green/blue spread of
3 points, so it reads as grey-black rather than navy. A test asserts this.

### Meaning colours

| Token | Value | Meaning |
| --- | --- | --- |
| `--pos` | `#0a7a57` | money in, under budget, saved |
| `--neg` | `#c02740` | money out, over budget |
| `--warn` | `#8f5600` | needs attention |
| `--info` | `#0b5f7f` | neutral information |

These four are fixed. They never follow the accent, because a green that turns
blue stops meaning "good". A test measures each one's hue distance from the
chosen accent and fails below 25°.

### Accent

`--accent` is the only colour the user picks. `accentVars()` in `public/core.js`
converts the chosen hex to OKLCH and generates the full ramp:

- `--accent` is darkened in 1% lightness steps until either white or near-black
  text on it clears **4.6:1**.
- `--accent-ink` is whichever of those two won.
- `--hero` is a gradient whose lightest stop is darkened until white text on it
  clears **5.2:1**, because the hero number is always white.
- `--accent-weak` / `--accent-soft` are low-chroma tints for chips and fills.

Purple is not blocked, but choosing a hue between 272° and 335° shows a warning
with the measured hue, because the brief asked for no purple.

## Type

Two self-hosted families, subset to the characters the app uses:

- **Source Sans 3** (`--font-ui`) — everything. Chosen because its digits are
  equal width, so money columns line up without `font-feature-settings`
  trickery. Every numeric cell also sets `font-variant-numeric: tabular-nums`.
- **Archivo Black** (`--font-display`) — hero numbers only.

| Role | Size | Weight |
| --- | --- | --- |
| Hero number | 40px (25px phone) | 400 display |
| `h1` | 23px (19px phone) | 650 |
| `h2` / card title | 15px | 650 |
| Body | 14px | 400 |
| KPI value | 25px | 650 |
| Label / caption | 12.5–13px | 600 / 400 |

## Space and shape

`--gap: 14px`, `--pad-card: 14px`, `--pad-page: 20px` (12px on phones).
Radii: `--r-card: 13px`, `--r-ctl: 9px`, `--r-pill: 999px`. A control is never
given the card radius; the difference is how you tell a surface from a button.

## Motion

| Token | Value | Used for |
| --- | --- | --- |
| `--ease` | `cubic-bezier(.22,.7,.2,1)` | everything that enters |
| `--fast` | `.14s` | hover, press |
| `--med` | `.22s` | modals, view changes |

Only `transform`, `opacity`, `stroke-dashoffset` and `box-shadow` are animated —
a test walks every keyframe rule and fails on anything else, because animating
width or background forces layout or paint on each frame. Under
`prefers-reduced-motion: reduce` every duration drops to 0.01ms and the logo
draws itself instantly; a test confirms nothing is still moving.

## The mark

An SVG of seven strokes — a left spine, three page lines, the curved top page,
and two arcs rising to the right — drawn on a 48×48 grid at 3 units wide with
round caps. It inherits `currentColor`, so it takes the accent anywhere it is
placed and reverses to white on the icon tile.

Every stroke sets `pathLength="100"`. That normalises each path to 100 units
whatever its real length, so the loading animation's
`stroke-dasharray: 100; stroke-dashoffset: 100` is exact for all seven without
measuring anything, and stays exact if a curve is ever redrawn.

## The app mark

Three figures, the middle one with its arms over the other two. It is a trace of
the supplied artwork, not a redraw: the bitmap was scaled up, traced, and the
result tuned until it matched 99% of the original's pixels at the original's
size. One filled path with `fill-rule: evenodd`, on a 47.3 x 61 grid, sized by
height everywhere it appears.

Two renderings:

- `logoMark()` fills it with `currentColor` — white on the accent tile in the
  sidebar, the loading screen and the app icons.
- `accentMark()` fills it with a four-stop ramp built from the current accent:
  a light tint, a tone, the accent itself, then a deeper shade, running at 22°.
  That is the same angle the parent mark uses, so side by side they read as a
  pair. This is the version on the sign-in screen.

Change the accent in Settings and the mark changes with it.

The mark is never given a tile anywhere inside the app — sidebar, tab sheet,
loading screen and sign-in all show it bare, and its own gradient is what lifts
it off the surface. Only the app icons (favicon, home screen, maskable) sit on
a rounded tile, because the operating system draws them in a square regardless.
A test fails the build if any `.mk` picks up a background or a border.

`lvMark(height, tinted)` does the same for the parent mark: with `tinted` it
recolours every stop to the accent hue, keeping each stop's lightness and its
chroma relative to the artwork, so the folded edge and the cast shadow survive
the change. That is what keeps the two marks looking like one set.

## The parent mark

`lvMark()` draws the Level Up VFX logo: two identical parallelograms on a
217 x 437 grid, the second offset 89 units right, corners rounded at 13.

- The **front sheet** carries a folded edge: the lit face is inset 12 units from
  the left and 8 from the top, and the band left showing uses the same colour
  ramp sampled 44 units further along, which is what makes it read as a fold
  rather than an outline.
- The ramp runs at about 22° below horizontal, from `#c4b8ff` through
  `#8870f9` to `#6a55cc`.
- The **back sheet** is a flatter ramp at about 41°, `#ded6ff` to `#af9eff`.
- The front sheet casts a blurred shadow clipped to the back sheet.

The geometry and all six stops were measured from the supplied PNG rather than
estimated; rendered against it, the mean per-pixel colour error is about 2%.

These purples are the parent brand's and do not follow the app accent — the app
is the blue mark beside it. `accentMark()` draws that one with a gradient
generated from whatever accent is set.

## Shell

`.app` is `position: fixed; inset: 0`, not `height: 100dvh`. A mobile browser's
address bar changes the viewport height as you scroll; sizing the shell by that
number makes the top bar and the bottom dock move with it. Pinning the shell to
the viewport and letting only `.app-main` scroll — with
`overscroll-behavior: none` on the page — keeps both bars still. A test scrolls
to the bottom and back and fails if the dock shifts by a pixel.

## Touch

Below 1024px every control is at least 44px tall: buttons, icon buttons, chips,
swatches, heat-map cells, checkboxes and dock items. Above that the UI goes
dense, because a dashboard read with a mouse wants more on screen at once.

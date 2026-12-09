# DASHBOARD.md — Home

Every widget answers a PURPOSE question. A widget with no question is deleted (cut test).

| # | Slot | Question | Data | Chart type (why) | Phone | Tablet | Desktop | States |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Header | — | greeting, clock, month | none | row | row | row ≤72px | — |
| 2 | Status strip | Q2 | month position, days left, budget use, attention count | 4 text cells | 2×2 | 2×2 | span 12 | zero=calm text |
| 3 | HERO KPI | Q1 | income − expense, this month | one number + split bar | full | full | span 4 | zero=“nothing yet” + add |
| 4 | Money in | Q1,Q3 | sum income | number + delta | 1/2 | 1/2 | span 2.67 | no-prior="no data yet" |
| 5 | Money out | Q1,Q3 | sum expense | number + delta | 1/2 | 1/2 | span 2.67 | same |
| 6 | To buy | Q2 | open plans | number + count | 1/2 | 1/2 | span 2.67 | zero=empty state |
| 7 | Money flow | Q3 | 6 months in/out | grouped bars (compare 2 series over time) | 170px | full | span 8 | <2 months w/ data → single-month compare bar |
| 8 | Where money went | Q3 | expense by category | donut ≤4 parts + ranked list w/ values | ranked list only | full | span 4 | zero=empty state |
| 9 | Spending calendar | Q3 | expense per day this month | heatmap (density over a month) | scroll row | full | span 4 | zero=flat grid |
| 10 | Budget use | Q2 | spend vs limit per category | horizontal meters (several bounded values — never rings) | top 3 + see all | full | span 4 | none set → set-a-budget action |
| 11 | Needs you | Q2 | over budget, overdue plans, unsaved | ranked list, severity dot | card 2 | full | span 4 | zero=“nothing needs you” |
| 12 | Recent money | Q1 | last 8 rows | table (desktop) / list (phone) | 5 rows | table | span 8 | zero=add-first |
| 13 | Upcoming to buy | Q2 | next plans by month | list + due pill | 3 rows | full | span 4 | zero=empty |
| 14 | Insight line | Q1,Q3 | computed sentence | text | full | full | span 12 | hidden if not computable |

## The 3 tests
- **Glance**: at 390 and 1440 the first viewport shows 2,3,4,5,6 + the top of 7 → Q1 and Q2 answered without scrolling; Q3 at the fold.
- **Squint**: one hero (3), then three clusters (KPI row, chart row, list row).
- **Once**: each quantity appears once. Month total lives in 3; 4/5 are its two sides; 12 is detail, not a re-total.

## Never on this dashboard
Gradient or glow on a card, accent-filled hero, legend boxes, concentric rings, three equally loud
cards, a floating action button over the dock, a "sample data" pill beside every title.

## Added in v2.1

| Slot | Question it answers | Data | Why this form |
| --- | --- | --- | --- |
| How the month is running | *Am I ahead or behind, and where will this land?* | Running total per day, this month | A line is the only honest shape for a value that accumulates. Last month is computed but not drawn — the comparison is one sentence under the chart, which carries it without a second line crossing the width. The budget joins the scale only when it is near enough to the real numbers to mean something. |
| What changed since last month | *What moved, and in which direction?* | Per-category difference, biggest six | Diverging bars from a shared baseline: length is the size of the change, colour is the direction. A table of two columns would make you do the subtraction yourself. |
| By the numbers | *What is the shape of my spending habit?* | Average a day, entry count, quiet days, categories used | Four counts that need no chart. Putting them in a grid rather than a chart is the point — a bar chart of four unrelated numbers is decoration. |

### Still deliberately not on this dashboard

A pie of income sources (two slices is not a chart), per-day budget burn-down
for every category at once (nine meters nobody reads), and any sparkline that
repeats a number already printed beside it.

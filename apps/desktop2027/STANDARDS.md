# Desktop 2.0 shared rules

One product, one answer to each question. If a page needs something different, change the shared part, not the page.

| Question | The one answer |
|---|---|
| Layout | The approved board for that page. A page is done when it sits beside its board and matches, or each difference is listed |
| Getting around | `src/data/nav.js` lists every main page, what it is for, its pages and where the work goes next. The header menus, the phone sheet and the phone bar all draw from it. `tests/nav.check.mjs` holds it to the real tabs |
| Header menus | `section_menu.js`. Resting the mouse, the down arrow or a first touch opens one; a click, Enter or second touch goes to the page. Nothing can be reached only from a menu |
| Phone bar | `phone_bar.js`: Home, Front Office, Game Day, Players, Menu. Menu carries the name of any other page you are in. It takes over when the header has no room for the destinations, by measure, not by width. Anything fixed to the bottom sits above `var(--ups-shell-bar)` |
| Page top | `PageHead`: title and one freshness line. No explanation above the content. One title size, `--ups-shell-page-title`, smaller on a phone; no page sets its own |
| What matters now | One line under the tabs (`season_line.js`) when the league calendar makes a page useful, and "Right now" in the header menus. Nothing is shown when nothing can be done |
| Colors, sizes, type | Tokens only. Light and dark both checked, plus larger text |
| Sections in a page | `SectionTabs` with `sectionFrom`: every section has an address, `#/area/section`, so links and Back work. A page keeps no private memory of the open section |
| Actions (lineup, cut, IR, taxi, extend, MYM, bid, add, trade) | `startAction({id,args,opener})` from `kit/act.js`; `actionNote(franchiseId)` under the buttons; `canStart(franchiseId)` for whether they work. Never a dead button, never your own dialog |
| Tables | `DataTable`. Text tables fill the page; number tables fit their columns. Sort, sticky header and keyboard scroll come with it |
| Wide tables on a phone | Give the columns a `phone` place (`lead`, `name`, `figure`, `under`) and the table becomes a list with a Sort menu. Never squeeze the desktop table |
| Rows of tabs or choices on a phone | `kit-tabs`, or `is-slide` on a row of choices: one line that slides, with a fade where there is more. Never a stack of rows. A row holding menus stays out of it |
| Second-level controls on a phone | Search and Filters stay in view; the rest waits behind "View options" |
| Position leaders | `player/leaders.js`: one closed line that follows the position and period in use, remembered open or closed, gone while the owner filters |
| Comparing players | Raw points and standing at his own position are separate parts when positions differ. "Highest" is marked only for the same season and position, or on a row set against his own position. Charts in a row share one scale and the same weeks or seasons; a missing one keeps its place |
| Player photos in lists | Off until the owner turns them on. Always shown in the profile, Quick look and Compare |
| Stars, comparison picks and their counts | `src/components/player/research.js`: `PickBox`, `PickTray`, `countTabs`. Anything that shows one calls `onResearch`, so it is right the moment the profile or another page changes it |
| Comparing several players | One lane each, one under another, on one scale and the same weeks or seasons (`compare_charts.js`). His name stays on screen while the rows scroll. “Highest” only within one position and one season; raw points across positions are never marked |
| A caution true of every row | Said once above the list. A row says only what is different about it |
| Player name | Always a button that calls `openPlayerProfile(playerId, opener)`. No other player pop-up exists |
| Team name | `FranchiseCell`. Teams, never owner names |
| Search | `openSiteSearch`, from the header or the `/` key |
| Season, week, brackets, results | `src/components/league/season_model.js` |
| Player facts and contract wording | `src/data/player_index.js`. No contract codes on screen |
| Cap room | `capRoom()` in `src/data/cap_room.js`, drawn by `CapLine`. No page adds salaries itself |
| Cut, extension and tag prices | `src/data/cap_cut.js`, `cap_extension.js` and the phone's own modules |
| Loading, stale, empty, failed, signed out | `FromRead` and `StatePanel`. Unknown never becomes 0, blank or "none" |
| Who is signed in, whose team | `src/live/session.js`. A chosen "view as" team is never a sign-in |
| League actions | `openAction`: review, send once, receipt. Outcomes: confirmed, not confirmed, refused, sending off |
| Words | Plain American English. No issue numbers, IDs, "verified", "snapshot", "tier" or build terms in page content |
| Samples | Never on a page that shows league data. Something with no data yet is left out and listed in the hand-over |

## Progress words

Report each page against all seven: visually implemented, connected to live data, authenticated, functionally complete, transaction-ready, tested, release-ready.

# Desktop 2.0 shared rules

One product, one answer to each question. If a page needs something different, change the shared part, not the page.

| Question | The one answer |
|---|---|
| Layout | The approved board for that page. A page is done when it sits beside its board and matches, or each difference is listed |
| Page top | `PageHead`: title and one freshness line. No explanation above the content |
| Colors, sizes, type | Tokens only. Light and dark both checked, plus larger text |
| Sections in a page | `SectionTabs` with `sectionFrom`: every section has an address, `#/area/section`, so links and Back work. A page keeps no private memory of the open section |
| Actions (lineup, cut, IR, taxi, extend, MYM, bid, add, trade) | `startAction({id,args,opener})` from `kit/act.js`; `actionNote(franchiseId)` under the buttons; `canStart(franchiseId)` for whether they work. Never a dead button, never your own dialog |
| Tables | `DataTable`. Text tables fill the page; number tables fit their columns. Sort, sticky header and keyboard scroll come with it |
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

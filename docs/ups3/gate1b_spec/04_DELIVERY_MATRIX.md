# Document 4 · Delivery and dependency matrix

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Read with [Document 2](02_PAGE_SPECIFICATIONS.md).

**Status:** planning only. Read from the code at `4c21c4dc` (one docs commit ahead of `main` `4788424e`), the Mobile 2.0 Beta at `6180ab9d`, and GitHub state on 2026-12-15. No D1, MFL, Worker or Discord calls were made. Nothing here authorizes a build, merge or deploy.

A fuller function-by-function inventory (with code line references) is kept with the private research notes. Items that touch sign-in or security are tracked only in the separate private security plan; they are not described here.

---

## Delivery categories

| Code | Meaning | How it is built | How it is tested and validated |
|---|---|---|---|
| **A** | Exists; reuse substantially unchanged | Call the existing route or module from the new page | Parity test: the new page shows the same values as today's page on recorded data |
| **B** | Exists; needs integration or redesign | Move or port from desktop, the phone app or Mobile 2.0 into the one Desktop 2.0 component | Parity test against the donor surface; phone preview on test data |
| **C** | Exists; needs a backend correction first | Reproduce the defect, change the smallest safe path, separate isolated PR | Offline safe test (`node scripts/safe_tests/run.mjs`) with fixtures; before/after on recorded data; Keith's go to merge and deploy |
| **D** | New; supported by existing validated data | New view on data already served and checked | Reconcile against the source (MFL export or the validated file) |
| **E** | New; needs new data, calculation or infrastructure | New route, table or job | D1 `rows_read` measured before shipping (`docs/D1_QUERY_RULES.md`); migration reviewed; writes only what changed |
| **F** | Needs Keith's decision | Decision record with options and a recommendation ([Document 6](06_DECISIONS.md)) | Ruling recorded in the decision register |
| **G** | Defer to a later release | — | — |

**Readiness labels** (as in Document 2): Ready · Integration · Backend fix first · Decision first · New build.

---

## 1. Work that must come before the screens

These items block more than one page. None of them is visual work. Until they are done, a page that depends on them would show a wrong number or an untruthful result.

| # | Item | Cat. | Pages blocked | Existing work |
|---|---|---|---|---|
| P1 | **One resolver** for current week, season and phase, and every deadline (today there are four ways to work out the current week, and the season is often taken from the calendar year) | C | Home, Game Day, Market, every countdown | #1648, #1649, #1652, #1653 (drafts), #1290, #1291, #1579, #1677/#1678, #1722 |
| P2 | **2027 league calendar entered** (contract deadline, auction, draft, trade deadline). Without it, owner extensions are refused and some screens treat the deadline as "still open" | F → C | Front Office, Calendar, Needs You, Auction, Draft | #1750, #1751 (draft, awaiting Keith's A/B/C choice) |
| P3 | **One cap module** (taxi excluded; adjustments; IR at 50%) used by every page | C | Home, Front Office, Market, Auction | BL-S03 (#250) |
| P4 | **Truthful contract outcomes**: Keith rules which contract kinds apply now and which go to the commissioner for 2027; desktop uses the existing owner extension route; owners can read their held requests; receipts get applied and declined status | F + C + E | Front Office, Home, Commissioner | #1749 (rookie option held as a receipt, CI green, release pending); owner routes `worker/src/owner_extension.js`, `worker/src/owner_mym.js`; `worker/src/contract_containment.js` |
| P5 | **Close the checks that let an action through when they cannot read their data**: Expired Rookie Auction no-drop rule; lineup week; blind-bid window; first-come kickoff lock and a server cap and roster check; trade lock; Round 6 IDP-only pick; auction eligibility | C | Front Office, Game Day, Market, Draft, Auction | #1654, #1655 (first-come); #1648/#1649 (lineup week) |
| P6 | **Sign-in decision**: Desktop 2.0 inside MFL's frame or as its own site; owner and commissioner sign-in | F | Every owner action; the whole Commissioner workspace if standalone | #1549, #1550, #1476 (drafts) |
| P7 | **Tag price in one place** (it is calculated in three) and the 2027 tag pipeline | C | Front Office, Cap Plan | #1714, #1716, #1717, #1719–#1723 (drafts) |
| P8 | **Maximum bid**: Keith's ruling, then a separate canon edit and a separate worker correction. **Not part of Desktop 2.0.** | F → C | Auction (display only) | [Document 6, Appendix A](06_DECISIONS.md#appendix-a--maximum-bid-160k-vs-161k) |

---

## 2. Page-by-page matrix

The category column shows the mix for that page's functions. "Donor" is the surface whose code is the best starting point.

### Utility bar and settings

| Item | Cat. | Donor and key files or endpoints | Issues / PRs | Readiness |
|---|---|---|---|---|
| Search | B + E | Mobile 2.0 rules search; `/api/players-search` (unused today). Franchise and feature index is new | — | Integration / New build |
| Needs You | B + E | Home Hub items (`site/team_operations/team_operations.js`); owner receipt read is new; notification store is new | P4 | Integration + New build |
| Calendar | C | One resolver (P1) and the 2027 entry (P2) | #1684 (Mobile 2.0 calendar draft), #1750, #1751 | Backend fix first |
| Rules & Help | B | Mobile 2.0 rules search and data (`site/m/data/rules.json`) | #1680, #1681 (rule-text drafts, each needs its own go) | Integration |
| Settings · theme | B | Mobile 2.0 has Light, Dark and High Contrast; desktop has light and dark only and resets each season | — | Integration |
| Settings · density, notifications | E | — | — | New build |
| Classic MFL link | F | Lite Mode (`docs/mfl_native/barebones_mode.md`); MFL pages still carry the UPS header | #1696 | Decision first |

### Home

| Function | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| Needs You, This week, League pulse | B | `site/team_operations/team_operations.js`; `site/shared/live_scoring.js`; Mobile 2.0 Home | #1682 (no Needs You when signed out) | Integration |
| Cap and lineup figures | C | Must come from P1 and P3, not a page sum | #1648–#1653 | Backend fix first |
| Phase spotlight | D | Calendar (P1) | — | New build |
| UPS Center card | D | `site/wire/` article index | — | New build |

### Front Office

| Tab or modal | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| Roster & Contracts | B | `site/rosters/v2/front_office.js`; `/roster-workbench` | #1698, #1699 (cut prices) | Integration |
| Cap Plan | B + C | Front Office Cap Planning; P3, P7 | BL-S03 | Integration, backend fix first |
| Contract Actions | C + F | P4 | #1749, #1573 (missing extension previews) | Backend fix first + Decision first |
| Draft Picks | B | MFL future picks; slots only from MFL draft results | — | Integration |
| Adjustments & Penalties | C | Penalty attribution ("Player Unknown"); older-season gaps | #1502, #1210, #1216, #1439 | Backend fix first |
| Activity & History | E | Contract log is commissioner-only today | #1702, #1703 (contract moves, Mobile 2.0 drafts) | New build |
| Extend | C | Move desktop to the owner route Mobile 2.0 already uses; correct the copy; add cap-after | P2, P4 | Backend fix first |
| Restructure, MYAC | F | Held by policy; owner receipt view | P4 | Decision first |
| Tag / Untag | C | P7 | #1714, #1721, #1722 | Backend fix first |
| MYM | A / B | Owner route (applies now) | — | Ready / Integration |
| Rookie option | C | Refused and not saved on desktop today | #1749 | Backend fix first |
| Drop | C | Expired Rookie Auction no-drop check (P5); one cut-price source | #1699, #1679 | Backend fix first |
| IR | A | `/roster-workbench/action` | #1700 | Ready |
| Taxi | B + C | Call-up record warns only; Game Day taxi tab is broken | — | Integration, backend fix first |

### Game Day

| Tab | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| My Matchups with inline lineup | B + C | Mobile 2.0 lineup (with read-back); `site/gameday/gameday.html`; P1 | #1648–#1653, #1693, #1692 | Backend fix first |
| Lineup (future weeks) | B | Only Mobile 2.0 sets future weeks; desktop week list hard-coded | — | Integration |
| Scoreboard | B | Mobile 2.0 All-Play table with live and projected | #1687, #1690 | Integration |
| Playoffs | C | Two bracket sources disagree; Mobile 2.0 week 15 "No games" unexplained | #1307, #1689 | Backend fix first |
| Offseason state | D | Standings, champions file | — | New build |
| Live refresh | B | Mobile 2.0 fix released 12-14 (#1744); desktop freeze (#1290) separate | #1290 | Integration |

### Players

| Item | Cat. | Donor | Issues / PRs | Readiness |
|---|---|---|---|---|
| Browse & Search | B | Players workbench (season and league hard-coded) | #1315 (read cost) | Integration |
| Player page | B + C | Mobile 2.0 player profile; Front Office player sheet | #1704–#1707, #1307, #1236 | Integration + Backend fix first |
| Compare | B | Statistics workbench compare | — | Integration |
| Shortlists | E + F | Nothing exists; local or synced (sign-in) | — | New build |
| News & Injuries | B + F | `/api/player-news`; source terms to check | #1683 | Decision first |

### Market

| Tab | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| Free Agents | B | Mobile 2.0 Market (desktop has none) | #1694, #1746 (released) | Integration |
| My Bids | B + C | Mobile 2.0 bid groups; server check is advisory | — | Integration, backend fix first |
| First-Come Adds | C | P5 | #1654, #1655 | Backend fix first |
| Trade War Room | B + C | `site/trades/trade_workbench.js`; Mobile 2.0 lineup impact; counter-offer leaves the original pending; trade lock (P5) | BL-S41 | Backend fix first |
| Trade Block | B | Writes MFL and posts to Discord; needs a warning | — | Integration |
| Trade History | F | #1636 not on `main`; valuation tabled | #1636, #1637, #1343 | Decision first |
| Waiver Results | E | MFL clears the bid plan after the run, so a snapshot is needed | — | New build |

### Rookie Draft

| Tab | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| Prep (pick grid, board, queue) | B + C | `site/rookies/rookie_draft_hub.js`; remove projected slots; fix the Round 6 shuffle odds; board generator into the repo | — | Backend fix first |
| Mock draft | F | Owner-keyed tendencies file needs a privacy review | — | Decision first |
| Draft Room | C | `/api/pick`: Round 6 check (P5); read-back after a pick | — | Backend fix first |
| Results | A / F | Facts ready; grades need a method ruling | #1639 | Ready / Decision first |
| Pick trading | B | Route to Market › Trade Builder | — | Integration |

### Free Agent Auction

| Tab | Cat. | Donor and key files | Issues / PRs | Readiness |
|---|---|---|---|---|
| Prep · spending power | F | `site/auction/auction_hub.js`; `/api` team budgets; P8 | — | Decision first |
| Prep · shortlist, needs, candidates | E + B | Shortlist store; candidate contract type | — | New build |
| Auction Room | B + C | Auction hub; nominate inside Desktop 2.0 (not MFL's page); eligibility check (P5) | — | Integration + Decision first |
| Results and MYAC hand-off | C | Notice to the owner; win → MYAC link; P2 | — | Backend fix first |
| Comparables | A | Precomputed file | #1632, #1386, #1387 | Ready |
| Expired Rookie Auction | C + D | No-drop check (P5); no board exists | — | Backend fix first |

### Statistics

| Tab | Cat. | Donor | Issues / PRs | Readiness |
|---|---|---|---|---|
| Research Table | A | `site/stats_workbench/stats_workbench.html`; Mobile 2.0 stats | — | Ready |
| Player drawer | C + E | About 84,000 rows read per open; needs a precompute | #1315 | Backend fix first |
| Leaders, Compare | B | Workbench; scoring-era guard is new | #1307 | Integration |
| Charts | A | Estimates labeled; xFP excluded | — | Ready |
| Methods & Glossary | D | Content | #1236 | New build |

### League

| Tab | Cat. | Donor | Issues / PRs | Readiness |
|---|---|---|---|---|
| Standings | A / C | `site/standings/mfl_hpm_standings_v2.html`; historical seeds | #1329, #1740 | Ready / Backend fix first |
| Scores & Schedule | B | Shared with Game Day | — | Integration |
| Playoff forecast | F | Forecast stale since week 11 | BL-S38, #1442 | Decision first |
| Franchises | E + F | No desktop page; attribution rulings | #1329, #1335, #1641–#1645 | New build |
| Transactions | B | Mobile 2.0 contract moves | #1702, #1703 | Integration |
| History | B + E + G | Head-to-head gaps (2010–11, 2013–19); contract ledger | #1355 | Integration / New build / Defer |
| Calendar | C | P1, P2 | #1750, #1751 | Backend fix first |

### Commissioner workspace

| Tab | Cat. | Donor | Readiness |
|---|---|---|---|
| Held Requests | F + B | Commish Settings "Owner requests held for you" (`site/commish/commish_settings.html`); applied and declined status is new | Decision first, then Integration |
| Contract Log | B | Commish Settings | Integration |
| Trade Review | B | Existing queue page (unlinked) | Integration |
| Calendar & Deadlines | C | P1, P2 | Backend fix first |
| Data Quality | E | GitHub Actions checks; no screen | New build |
| Rulings | B + E | Flags tab exists; lineup rulings and forfeits have no screen | Integration + New build |
| Franchise Appearance (admin) | F + E | [Document 2 §11](02_PAGE_SPECIFICATIONS.md#11-franchise-appearance-requirement-only-not-to-be-built-yet) | Decision first |
| Announcements | F + B | Discord routing; weekly UPS Center to #ups-wire only | Decision first / Integration |

---

## 3. Proposed sequence (no dates; each step needs its own approval)

1. **Decisions** ([Document 6](06_DECISIONS.md)): hosting and sign-in; held vs applied by contract kind; Classic MFL; franchise identity authority. Enter the 2027 league calendar.
2. **Backend corrections** P1, P3, P4, P5, P7, each as its own small PR with safe tests, before/after evidence on recorded data, and Keith's go to merge.
3. **Shared objects**: confirm modal with three outcomes, player and franchise slide-overs, deadline chip, Needs You. These are reused by every page.
4. **Pages, in the approval-register order** (Home, Front Office, Game Day, Players, Market, Rookie Draft, Free Agent Auction, Statistics, League, utility and commissioner), each with a phone-openable preview on test data.
5. **Owner usability test** with 3–4 owners outside the development sessions ([Document 5](05_OWNER_JOURNEYS_AND_ONBOARDING.md)).

**Testing rules that apply throughout**
- Tests run only through `node scripts/safe_tests/run.mjs` on a clean worktree; no production D1 by default.
- No real roster, cap, trade, contract or Discord write is used as a test. Test writes go to test league 25625 and each needs Keith's go.
- Missing tests to add with the backend corrections: auction eligibility and reserve (the 15 boundary cases in Appendix A), nomination slot claim, Round 6 pick check, Round 6 drawing odds, Lite Mode gate count, Home and Game Day lineup-count parity, taxi-excluded cap.
- Every UI change gets a phone-openable HTTPS preview on safe data plus 320 px and 375 px screenshots, and states what was not verified (signed-in MFL behavior, real Safari).

---

## 4. Deferred (G)

- Head-to-head history for the seasons with no data (2010–2011, 2013–2019).
- Contract ledger history before the D1 era.
- Pushing UPS franchise art back to MFL (Franchise Appearance phase 2).
- Trade valuation and grades (tabled).
- Synced shortlists and saved views (local first).

## 5. Not verified

Live D1 feature-flag overrides; the live Mobile 2.0 configuration; any signed-in behavior on desktop, the phone app or Mobile 2.0; real Safari; 2027 calendar values in D1; whether the deployed Worker equals `main` for every route named here.

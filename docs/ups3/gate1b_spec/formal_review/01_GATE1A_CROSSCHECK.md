# Gate 1A → Gate 1B capability cross-check (read-only audit, 2026-12-17)

Worktree: `pts-agst-review-dd212e`, branch `claude/ups-desktop2-gate1b-spec` @ `c3f13771`. No edits, no network.

**File keys.** 1A01 = `gate1a/01_FUNCTIONALITY_INVENTORY.md` · 1A04 = `gate1a/04_ANNUAL_LIFECYCLE.md` · 1A08 = `gate1a/08_COVERAGE_AND_MIGRATION_MATRIX.md` (Part B row *n* is on line 68+*n*) · Doc1 = `gate1b_spec/01_PRODUCT_MAP.md` · Doc2 = `gate1b_spec/02_PAGE_SPECIFICATIONS.md` · Doc5 = `gate1b_spec/05_OWNER_JOURNEYS_AND_ONBOARDING.md` · Doc10 = `gate1b_spec/10_FIRST_PASS_INVENTORY_AND_REVIEW_AGENDA.md` · AR00–AR10 = `gate1b_spec/area_reviews/NN_*.md`.

**Method.** All 50 Part B rows are listed first. Section 2 adds every ✓/◐ capability from 1A01 (desktop §2, Mobile 2.0 §3), 1A08 Part A and 1A04 that a Part B row does not already cover. A later area-review section overrides earlier text (for example AR03 §12 over Doc1 §3.3, AR06 §6 over Doc1 §3.5, AR10 §5 over Doc1 §4). "RETAINED" includes a move to a new, named owner with the same function.

**Legend.** RETAINED · IMPROVED · CONSOLIDATED · DEFERRED · REMOVED · NO HOME FOUND. No Gate 1A capability was explicitly REMOVED by a ruling.

## 1. Part B preservation/migration rows (1A08 lines 69–118)

| # | Capability | Today (desktop / mobile) | Gate 1B location | Classification | Note |
|---|---|---|---|---|---|
| B1 | MY HUB nav + Hotlinks bar | ✓ / — | Utility bar + nine fixed destinations: Doc1 §2–§3; AR00 §2, §5 (mapping table) | CONSOLIDATED | Accepted as the working baseline, AR00 "Ruling recorded" |
| B2 | Champion poster | ✓ / — | Home season-close spotlight (Doc2 §1 seasonal table, line 78); League › History › Champions (Doc1 §3.9; Doc2 §9) | IMPROVED | No longer a 430 px block |
| B3 | Home: Needs You | ◐ / ◐ (action items) | Home §1 + utility bar ◧ (Doc1 §2, §3.1; Doc2 §1; AR01 §11.1, §12) | IMPROVED | Adds contract/auction/draft items and three check states; held-request status waits on RR-07 |
| B4a | Home: KPI tiles | ✓ / — | Each page's header line + Home "My snapshot" (Doc2 §1 "Moves away", line 69; AR01 §11.4) | CONSOLIDATED | |
| B4b | Home: League Pulse | ✓ / — | Home › League pulse (AR01 §11.5, §13.4) → League › Transactions | IMPROVED | IR/taxi out of the default five (AR01 §12) |
| B4c | Home: calendar (next 7 days) | ✓ / — | Utility bar Calendar ◧, 30 days (Doc1 §2) + League › Calendar (Doc1 §3.9; AR09 §3) | IMPROVED | One deadline source; 2027 dates not configured |
| B5 | Home: submitted-lineup grid | ✓ / — | Home "lineup summary" (Doc2 §1 Keeps, line 68) + Needs You lineup item; editing in Game Day (AR03 §11.1) | CONSOLIDATED | One lineup count is a dependency (AR01 §9) |
| B6 | Endpoint-health footer | ✓ / — | Commissioner › Data Quality (Doc2 §10, line 398; AR10 §5) | RETAINED | Moved off the owner page |
| B7a | Game Day lineup, current week | ✓ / ✓ | Game Day › My Matchups (inline) + Lineup tab, one editor (AR03 §11 ruling 1, §11.1) | IMPROVED | Read-back after save; staged changes |
| B7b | ⚡ Optimal button | ✓ (1A01:69) / ✓ (1A01:168) | — | **NO HOME FOUND** | Not in AR03 §5 preserved list (AR03:54–59) or §11.1 editor spec. Only "MFL's optimal flags" for hindsight review (AR03:298) |
| B7c | Later-week lineups (ADD) | data-only / ✓ | Game Day › Lineup tab with week picker (Doc1 §3.3; AR03 §11.1) | IMPROVED | New on desktop |
| B7d | Byes solver (ADD) | — / ✓ (1A01:168) | — | **NO HOME FOUND** | AR03:59 links to Mobile 2.0's future-week lineups and the plan-only planner (#1519); the byes solver is not named |
| B8 | Game Day taxi tab | ✓ / — | Front Office promotion sheet, opened as an overlay on Game Day (AR03 §11 ruling 2, §11.2, §12.4) | CONSOLIDATED | Ruled 2026-12-16 |
| B9a | Live scoring, 2–3 opponents | ✓ / ✓ | Game Day › My Matchups, owner score once (AR03 §11.2, §12 Option B); Home spotlight (AR01 §11.2) | RETAINED | |
| B9b | Win probability | ✓ (1A01:72) / ? | — | **NO HOME FOUND** | Not mentioned in any Gate 1B file. Removal of split/All-Play bars (AR03:105) does not cover it |
| B9c | All-Play board (live) | ✓ / ✓ | Game Day › Scoreboard, one 12-row table + By game (AR03 §11.2, §12.7) | CONSOLIDATED | |
| B10a | Pre-kickoff lineup DM (Discord) | ✓ / — | — (on-site equivalent: Home Needs You lineup item, AR01 §11.1) | **NO HOME FOUND** | The DM and its Part B fixes (deep link, franchise names) are not mentioned anywhere in Gate 1B |
| B10b | Saturday injury report (Discord) | ✓ / — | Unchanged announcer; "No second poster" (AR07 §2, line 31; §4.3) | RETAINED | |
| B10c | Lineup rulings (commissioner) | ✓ Discord only / — | Commissioner › Rulings (Doc1 §4; Doc2 §10; AR07:31) | RETAINED | |
| B10d | Owner "my violations" view | — (Part B ADD) | — | **NO HOME FOUND** | Part B home "My Team › Activity". Front Office › Activity & History (Doc2:138) lists moves, contract history and receipts only |
| B11 | Forfeited picks | ✓ Discord only / — | Front Office › Draft Picks (AR02 §6, line 84; Doc2:136) | IMPROVED | Display still "needs a display" (Doc2:136) |
| B12 | FO rosters, filters, column sets | ✓ / ◐ | Front Office › Roster & Contracts (Doc2 §2.1; AR02 §3–§5, §12.1, §13) | RETAINED | Filters for loaded, FL/BL and years remaining (1A01:80) are not named (see ambiguous list) |
| B13 | Player slide-over (bio, actions, stats, game log, contract history, transactions, news) | ✓ / ✓ | Shared profile, slide-over + full page (AR04 §1–§2, §7.1, §8.2; Doc1 §3.4) | IMPROVED | Adds Performance tab. Transaction Log tab not named explicitly |
| B14 | Cap Planning | ✓ / ◐ | Front Office › Cap Plan (Doc2 §2.2; AR02 §12.2, §13.2, §13.5) | IMPROVED | Browser-saved scenarios kept (AR02 §12.2) |
| B15 | Extensions | ◐ / ✓ | FO › Contract Actions + Extend modal (Doc2 §2.3, §2.7, §2.8; AR02 §12.5) | IMPROVED | D3 open. Part B's "Events › Contract Offseason" does not exist in 1B |
| B16 | MYM | ✓ / ✓ | Front Office action sheet (Doc2 §2.7; AR02 §12.5) | RETAINED | Desktop wording fix recommended (AR02 §12.5) |
| B17 | MYAC | ◐ held / — | FO action sheet; FAA › Results link (Doc2 §7, line 313; AR08 §3 contract row) | IMPROVED | Link from auction win added |
| B18 | Restructures | ◐ held / — | FO Contract Actions + modal; "sent to commissioner" up front (Doc5 J5; AR02 §12.5) | IMPROVED | |
| B19 | Tagging / untag | ◐ held / — | FO modal (Doc2 §2.7, line 148; AR02 §10, §12.5) | IMPROVED | Tag-price fix (RR-05) first |
| B20 | Rookie option | ◐ refused / — | FO modal (Doc2:151; AR02 §12.5) | IMPROVED | After #1749 |
| B21 | Salary Adjustments ledger | ✓ / — | Front Office › Adjustments & Penalties (Doc2 §2.4–2.5) | RETAINED | "Player Unknown" backend fix first |
| B22 | Contract Log, Activity & Audit | ✓ (via /admin) / — | Commissioner › Contract Log (Doc1 §4); owner FO › Activity & History (Doc2 §2.6, new build) | IMPROVED | |
| B23 | Drop with penalty preview | ✓ / ✓ | Drop modal; "cut cost today" (Doc2 §2.7; Doc5 J6; AR02 §12.3) | RETAINED | |
| B24 | Bye planner | ✓ (1A01:80) / — | — | **NO HOME FOUND** | Not in AR02 §5 preserved list (AR02:60–70), Doc1 §3.2 or Doc2 §2.1 |
| B25 | FO glossary, rookie salary scale | ✓ / — | Rules & Help › Glossary (Doc1 §2; AR10 §2); salary scale via Rookie Calculations → Rules & Help (AR08:496) | RETAINED | |
| B26 | Legacy Roster Workbench (`?rwb=1`) | ✓ hidden / — | Front Office (Doc5:156; AR02:62) | CONSOLIDATED | Part B DECIDE "retire after parity": no retirement ruling recorded |
| B27 | Trade War Room (players, picks, salary, pre-trade ext, 3-way) | ✓ / ◐ | Market › Trade War Room (Doc1 §3.5; Doc2 §5; AR06 §6 "one engine, keeping every existing capability", §7.2) | IMPROVED | Scouting, four dimensions, closed-window planning |
| B28 | Trade-offer DMs with actions | ✓ / — | Discord DM linking to Offers (Doc5 J9, line 106) | RETAINED | |
| B29 | Trade block (O=133), OTB thread | ✓ / ◐ | Market › Trade War Room › Trade Block, one editor (AR06 §5.1, §6, §7.4) | IMPROVED | Merge + revision check; posts only on meaningful change |
| B30 | Waivers / FCFS | — (opens phone) / ✓ | Market › Free Agents (FCFS merged) + My Bids (AR06 §6, §7.1) | IMPROVED | Desktop writes DEFERRED until backend validations; read-only panel stays meanwhile (AR06 §6) |
| B31 | Transactions, waiver history | MFL native / ✓ | League › Transactions (Doc1 §3.9; AR09 §3); Market › Results (AR06 §5, §6.2) | IMPROVED | Contract-move coverage open (AR09 §6 Q3) |
| B32 | Rookie Draft Hub | ✓ / — | Rookie Draft page; three experiences (Doc1 §3.6; Doc2 §6; AR08 §14) | IMPROVED | Component rows in §2 below |
| B33 | Auction Hub (FA + ERA, budgets, nominate, bid) | ✓ seasonal / — | Free Agent Auction page (Doc1 §3.7; Doc2 §7; AR08 §3–4, §10, §12) | IMPROVED | Component rows in §2 below |
| B34 | Auction valuation tools (commissioner-only) | ✓ commish / — | Free Agent Auction › Commissioner (AR10 §5, line 29) | RETAINED | Owner display still unruled |
| B35a | Standings views (Full, Divisions, Playoff Picture, Weekly, Trends), past seasons | ✓ / ✓ | League › Standings; history → League › History (AR09 §2 line 11, §3) | RETAINED | |
| B35b | Standings Forecast (playoff odds) | ✓ stale / — | League › Standings › Playoff picture ⊕, collapsed (Doc2 §9 line 363; AR09 §5) | RETAINED | Keep-or-remove decision open (AR09 §6 Q1; Doc10 §3) |
| B36 | Hall of Champions, finishes, eras | ◐ / ◐ | League › History › Champions, Records (Doc2 §9; AR09 §3, §5) | IMPROVED | #1329 backend first |
| B37 | Head-to-head and All-Play history | ✓ / ◐ | League › History › Rivalries & H2H; Franchises (Doc1 §3.9; AR09 §3) | RETAINED | Part B "automate rebuilds" not addressed |
| B38 | Stats workbench | ✓ / ◐ | Statistics (Doc1 §3.8; AR05 §2, §8, §11–13) | IMPROVED | |
| B39 | xFP (2025 desktop) | ◐ / — held | Not shown; "Not available" (AR04 §4, §8.2; AR05 §11.2 #5) | DEFERRED | Until validated and approved (#1758) |
| B40 | PFF separation | ✓ licensing risk / — | Held (AR05 §4, §9 ruling) | DEFERRED | Until PFF rights confirmed |
| B41 | Player card (`/api/player-bundle`) | ✓ / ✓ | Shared profile (AR04 §1, §7.1) | IMPROVED | |
| B42 | UPS Center link | ✓ / — | Utility bar ↗, Home editorial section, footer (AR00 ruling; AR01 §11.3; AR07 §3) | IMPROVED | |
| B43 | Reports hub (unreachable) | ◐ / — | League › History › Contracts, Season by Season (AR09 §2, line 14) | CONSOLIDATED | |
| B44 | MCM voting, bug-report widget, cameos, options widget | dormant/off / held | — | **NO HOME FOUND** | Part B DECIDE; no Gate 1B mention and not on the Doc10 §3 decision list |
| B45 | Lite Mode | ✓ / — | Classic MFL ↗ in account menu and footer (Doc1 §2; AR00 §10–§11, D2 Option A) | RETAINED | D2 A approved for the transition |
| B46 | MFL Legacy Links | ✓ / — | Native pages + Classic MFL ↗ (AR00 §5) | CONSOLIDATED | |
| B47a | Commish Settings: Health, MFL Settings | ✓ / — | Commissioner › Data Quality; Settings (AR10 §5) | RETAINED | "Settings" tab is not in Doc1 §4 |
| B47b | Commish: League Calendar | ✓ / — | Commissioner › Calendar & Deadlines (Doc1 §4; AR10 §5) | RETAINED | |
| B47c | Commish: Discord Routing | ✓ / — | Commissioner › Announcements (AR10 §5) | RETAINED | |
| B47d | Commish: Missed Nominations | ✓ / — | Commissioner › Rulings (AR10 §5); FAA compliance groups (AR08 §10 #5) | RETAINED | |
| B47e | Commish: Kill Switches (31) | ✓ / — | Commissioner › Settings › Safety (AR10 §5) | RETAINED | |
| B47f | Commish: Contract Revert | ✓ / — | Commissioner › Contract Log (AR10 §5) | RETAINED | |
| B47g | Commish: owner requests held | ✓ / — | Commissioner › Held Requests (Doc1 §4; AR10 §5 "Requests") | RETAINED | D3 first |
| B47h | Trade review queue (unlinked) | ✓ / — | Commissioner › Trade Review (Doc1 §4; AR10 §5) | IMPROVED | Now linked |
| B47i | 122 admin routes (~16 with UI) | ◐ / — | Commissioner workspace + event consoles, existing routes only (AR08 §3, §6.8; AR10 §5) | RETAINED | Part B "screens for frequent curl operations": no list of which (see ambiguous list) |
| B48 | Rule proposals | ✓ Discord / — | Commissioner › Rulings › Proposals (AR10 §5, line 33) | RETAINED | Part B's owner read-only mirror in Rules & Help is absent (AR10 §2) |
| B49 | Rulebook | — / ✓ | Rules & Help (Doc1 §2; Doc2 §10; AR10 §2) | RETAINED | New on desktop |
| B50 | Page-view beacon | dormant / — | — | **NO HOME FOUND** | Part B DECIDE; no Gate 1B mention. Doc5 §5 owner tests do not replace it |

## 2. Other Gate 1A capabilities (✓/◐ in desktop or Mobile 2.0, Part A, lifecycle) not covered above

| # | Capability | Today (desktop / mobile) | Gate 1B location | Classification | Note |
|---|---|---|---|---|---|
| X1 | "Become Commish" nav item | ✓ (1A01:46) / — | — | **NO HOME FOUND** | AR00 §5 (lines 49–64) says everything in the header has a home but omits it |
| X2 | Franchise banner, record line, "2-game pod week" | ✓ / — | Home identity bar (Doc2:68; AR01 §5); record in My snapshot (AR01 §11.4) | RETAINED | |
| X3 | Home Player News panel | ✓ / ✓ (Market › News) | Players › News & Injuries; profile News (Doc1 §3.4; Doc2:232; AR04 §2) | DEFERRED | News source decision #1356. Home "news" is kept (Doc2:68) but no Home section owns it |
| X4 | Home On The Block panel/editor | ✓ / — | Market › Trade Block (Doc2:69; AR01 §5; AR06 §3.3) | CONSOLIDATED | |
| X5 | Home Waivers panel (read-only) | ✓ / — | Kept read-only until native desktop bidding (Doc2:68; AR06 §6) | RETAINED | No Home section owns it |
| X6 | Lineup "Clear all" | ✓ (1A01:69) / ? | — | **NO HOME FOUND** | Not in AR03 §11.1 editor spec |
| X7 | 3-way trades, Offer Review, Salary Reconciliation | ✓ / ◐ | Market › Trade War Room; Offers (AR06 §6, §7.2 #4, §7.3) | RETAINED | Offer Review and Salary Reconciliation covered only by "keeping every existing capability" (AR06 §6) |
| X8 | "Open in Trade Hub" from FO | ✓ / — | Builder with the player preselected (AR06 §3.6; Doc2 §2.1 Next steps) | IMPROVED | |
| X9 | Trade grader / valuation | held / — | Not shown until #1343/#1568/#1637 resolve (AR06 §3.4, §6) | DEFERRED | |
| X10 | ~6 trade builders | ✓ / ◐ | One engine; rookie dialog becomes an entry point (AR06 §3.2, §6) | CONSOLIDATED | |
| X11 | "Which of my bids won?" | Discord report / — | Market › Results (Doc1 §3.5; Doc2:260; AR06 §6.3) | IMPROVED | Loss reasons need a new snapshot decision |
| X12 | Rookie Live Draft board 6×12 with success/bust % | ✓ / — | Owner room, Commissioner Console, Presentation (AR08 §14, line 487); grades as "UPS research metric" (line 490) | IMPROVED | Variable round lengths |
| X13 | Rookie Historical Picks (1,007) | ✓ / — | League › History › Drafts (Doc1 §3.9; AR08:490) | RETAINED | |
| X14 | Rookie Team Tendencies | ✓ / — | History → Franchises (AR08:491) | RETAINED | |
| X15 | Rookie R6 Order Selection | ✓ / — | Commissioner Console → Readiness; History (AR08:495) | IMPROVED | Server-side seeded draw (backend) |
| X16 | Rookie Future Draft Picks | ✓ / — | Rookie My Draft; FO › Draft Picks (AR08:493; Doc2 §2.4) | RETAINED | |
| X17 | Rookie Calculations tab | ✓ / — | Rules & Help / methodology (AR08:496) | RETAINED | As documentation |
| X18 | Rookie Mock Draft Simulation | ✓ / — | Owner → Mock draft (AR08:497) | RETAINED | Doc2:291 still says "Decision first" (privacy); AR08 §14 keeps it explicitly |
| X19 | Rookie pick clock + queue auto-pick | ✓ client-side / — | Hidden until a league rule exists (AR08:498) | DEFERRED | Commissioner-only timer open (Doc10:41) |
| X20 | Rookie "Sync MFL" | ✓ (1A04:99) / — | Automatic MFL read-back in Console/Presentation (AR08 §14, line 479–480) | CONSOLIDATED | |
| X21 | Rookie on-the-clock DM toggle | ✓ (1A04:99) / — | — | **NO HOME FOUND** | Doc5:117 says "Needs You and Discord tell me", but the owner toggle has no home; Settings › Notifications scope is open (AR10 §9 Q2) |
| X22 | Rookie prospects (258) | ✓ / — | Rookie Draft Prospects + shared profile/Compare (AR08:488) | RETAINED | `zap_score` held |
| X23 | Auction Hub Summary / Players / Lots / History / Tracker | ✓ / — | FAA Prep · Auction Room · Results · Comparables (Doc2 §7; AR08 §3, §10) | CONSOLIDATED | The Tracker's league-wide "X/2 nominations per owner" view is not explicitly placed |
| X24 | Auction budgets + "Max Bid → 27 / 35-man" | ✓ / — | FAA Prep spending-power ledger; Room "Budgets now" ⊕ (Doc2 §7; AR08 §10 #1) | IMPROVED | D6 open |
| X25 | Auction nominate (link-out) and in-app bid modal | ◐ / — (1.0 in-app) | FAA Auction Room, in-app with the server phase (AR08 §3 live row) | IMPROVED | |
| X26 | ERA tab | ✓ seasonal / — | FAA › Expired Rookie Auction as a mode of the room (Doc1 §3.7; AR08 §4, §11–12) | IMPROVED | ERA money checks are a backend dependency |
| X27 | FO expiring-rookie marking + extension candidates (1A04 P6) | ✓ / — | FO: extension price vs "goes to the ERA" (AR08 §4 Preparation row) | IMPROVED | |
| X28 | Standings: Playoff Bracket, Historical Finishes, 3-Year Eras, Best/Worst ever | ✓ / ◐ | Standings Bracket; League › History (AR09 §2 line 11, §5) | RETAINED | |
| X29 | Standings details: seed badges, movement arrows, cut line, all-time AP rank, PF/week, franchise banners | ✓ / ◐ | League › Standings (AR09 §3 line 20) | RETAINED | Only All-Play, PF/PA, lineup efficiency named; the rest not enumerated |
| X30 | Workbench views: FPA, ADP, Vegas, Pace, Schedule | ✓ / ✓ | Statistics views (AR05 §2, §8.7) | RETAINED | Doc1 §3.8 tab list omits them; source licensing open (#1757) |
| X31 | Workbench position rail (incl. DL/LB/DB/Flex-IDP/PK/PN), presets, Filters, Scatter, Heat, CSV, Compare | ✓ / ◐ | Statistics Research Table, Charts, heat map, saved views, shared Compare (Doc1 §3.8; AR05 §2, §8.4, §8.6; AR04 §7) | IMPROVED | |
| X32 | Percentile bars (drawer; Reports) | ◐ / — | Positional percentile columns in the Research Table (AR05 §8.4, line 191) | CONSOLIDATED | |
| X33 | Workbench drawer By Week / By Season | ✓ / — | Statistics drill-down drawer + profile Performance (AR05 §2, §8.4) | RETAINED | |
| X34 | Mobile Home live scoring card | — / ✓ | Home spotlight, matchup template (AR01 §11.2, §13.1) | RETAINED | |
| X35 | Mobile freshness line | — / ✓ | "Updated 2:41 PM" (AR03 §3, §11.3); Needs You "checked …" (AR01 §11.1) | RETAINED | |
| X36 | Mobile Team › Performance (starter scoring by position vs all teams) | — / ✓ | — | **NO HOME FOUND** | Doc2:69 sends Home "matchup analytics (positional chart)" to Game Day, but AR03 never defines it and removes split/share bars (AR03:105; AR01:270) |
| X37 | Mobile Team › Contracts (counts, five sorts, "If cut now · 2026 · 2027 · 2028", usage counts, Extend/MYM) | — / ✓ | FO › Roster & Contracts header, column picker, Contract Actions (Doc2 §2.1; AR02 §3, §12.3) | RETAINED | Per-season "if cut now" columns not named; only a single "cut cost today" (AR02 §12.3) |
| X38 | Mobile Team › Trades | — / ◐ | Market › Trade War Room (AR06 §6) | RETAINED | |
| X39 | Mobile Market › Depth | — / ✓ | Profile News section after #1356 (AR07 §2, line 33) | DEFERRED | News source decision |
| X40 | Mobile League › Scores (NFL scoreboard, box scores, All-Play live & projected) | — / ✓ | Game Day › Scoreboard, NFL ticker, box-score slide-over (AR03 §4, §11.4, §12.7) | RETAINED | Box score needs nflverse weekly feed (AR03 §9) |
| X41 | Mobile League › Standings, Schedule | — / ✓ | League › Standings; Scores & Schedule (Doc1 §3.9; AR09 §3) | RETAINED | |
| X42 | Mobile real playoff bracket | — / ✓ | Game Day › Playoffs (AR03 §11.5, §12.6) | IMPROVED | Two bracket sources: backend first |
| X43 | Mobile player card: Contract, Performance, Career, Schedule, News | — / ✓ | Shared profile tabs (Doc1 §3.4; AR04 §7.1, §8.2) | RETAINED | News deferred (#1356) |
| X44 | Mobile player-card team-color hero | — / ✓ | — | **NO HOME FOUND** | Only the team-color *contrast function* is reused, for franchise colors (Doc2:429) |
| X45 | Mobile calendar with countdowns | — / ✓ | Calendar ◧ + League › Calendar + deadline chip (Doc1 §2, §5) | RETAINED | Nav cues have no countdowns (Doc1 §1); deadline chips do |
| X46 | Part A: saved views / custom columns | ◐ / — | Settings › Saved views (Doc1 §2); Statistics saved views (AR05 §11.1) | IMPROVED | |
| X47 | Part A: alerts that deep-link | ◐ trade DMs / — | Needs You items open the action (Doc1 §2); Settings › Notifications (AR10 §3) | IMPROVED | Notification scope open (AR10 §9 Q2) |
| X48 | Part A: franchise identity (logos, colors) | ◐ / ◐ | Existing MFL marks as placeholders (AR04 §8.8; AR01 §13.1); Franchise Appearance requirement only (Doc2 §11; AR10 §6) | RETAINED | Editor deferred to D4/D5 |
| X49 | CCC tag tracking (1A04 P3, P6) | ✓ / — | — | **NO HOME FOUND** | "CCC" appears nowhere in Gate 1B; the Gate 1A IA home "Events › Contract Offseason" (`gate1a/06_ARCHITECTURE_AND_IA.md:84`) was not carried into Doc1 |

## 3. Counts

Total rows: 118. Section 1 has 69 rows, because several of the 50 Part B items are split into sub-rows (for example B7a–d and B47a–i). Section 2 has 49 rows.

| Classification | Count |
|---|---|
| RETAINED | 47 |
| IMPROVED | 38 |
| CONSOLIDATED | 13 |
| DEFERRED | 6 |
| REMOVED | 0 |
| NO HOME FOUND | 14 |

## 4. NO HOME FOUND, with a suggested home

1. **⚡ Optimal lineup** (1A01:69; Mobile 1A01:168). Suggested: a button in the one lineup editor (AR03 §11.1) that only stages changes.
2. **Byes solver** (1A01:168; Part B #7, 1A08:75). Suggested: Game Day › Lineup tab, future weeks, or an explicit link to Mobile 2.0 if it is not rebuilt.
3. **Win probability** (1A01:72; Part B #9, 1A08:77). Suggested: My Matchups opponent rows, labeled as an estimate, or REMOVED by ruling.
4. **Pre-kickoff lineup DM, plus its deep-link and franchise-name fixes** (1A01:73; Part B #10). Suggested: record it in AR07 or AR10 §3 (Settings › Notifications), linking to Game Day › Lineup.
5. **Owner "my violations" view** (1A01:74; Part B #10 "My Team › Activity"). Suggested: Front Office › Activity & History, filter "Rulings".
6. **Bye planner** (1A01:80; Part B #24 "My Team › Roster"). Suggested: Game Day › Lineup (future weeks), or a Front Office roster view.
7. **MCM voting, bug-report widget, cameos, options widget** (Part B #44, DECIDE). Suggested: add a decision row to Doc10 §3, or record "retired" by ruling.
8. **Page-view beacon** (Part B #50, DECIDE; 1A01:50). Suggested: Doc10 §4 dependency or a D-decision; it is needed for post-release usage criteria.
9. **"Become Commish" nav item** (1A01:46; missing from AR00 §5 table, lines 51–64). Suggested: utility bar Commissioner entry, or Classic MFL.
10. **Lineup "Clear all"** (1A01:69). Suggested: lineup editor control (staged, discardable).
11. **Rookie on-the-clock DM toggle** (1A04:99). Suggested: Settings › Notifications.
12. **Mobile 2.0 Team › Performance** (positional scoring vs all teams; 1A01:168). Suggested: League › Franchises page, or the Front Office production view.
13. **Mobile 2.0 player-card team-color hero** (1A01:171). Suggested: shared profile header (AR04 §7.1), subject to the same contrast function.
14. **CCC tag tracking** (1A04:41, :44). Suggested: Front Office › Contract Actions (tags group), plus Commissioner › Held Requests.


## 5. Ambiguous items (a home exists, but it is weak, contradictory or incomplete)

- **Home "Keeps" items with no owning section.** Doc2:68 and AR01:59–68 keep "news", "waivers panel (read-only)" and "draft-pick note", but the five sections (AR01:26–32) own none of them. The draft-pick note is covered by the offseason snapshot's "Draft capital" (AR01 §11.4). News and the waivers panel are not. Suggested: drop them from "Keeps" with a pointer to Players › News and Market › My Bids, or name a section.
- **Waivers panel and news** are classified RETAINED (X5) and DEFERRED (X3) for their new owners, but their Home placement is the ambiguous part.
- **Front Office filters.** 1A01:80 lists filters for contract type, loaded, FL/BL, roster status, years remaining and action eligibility. Gate 1B names only All · Expiring · IR & taxi · Eligible + position (Doc2:105; AR02:67). Suggested: add contract-type, loaded and years-left filters to Doc2 §2.1.
- **Per-season "If cut now" columns** (Mobile 2.0 Contracts, 1A01:168). Gate 1B has a single "cut cost today" (AR02 §12.3). Suggested: FO column picker.
- **Standings details** (seed badges, movement arrows, cut line, all-time AP rank; 1A01:129). AR09:20 does not enumerate them. Suggested: list them in AR09 §3.
- **Forecast.** It is kept collapsed but may be removed (AR09 §6 Q1, Doc10:42). Status stays provisional until the ruling.
- **Auction Tracker** (every owner's X/2 nominations, 1A04:74). Room "Budgets now" (Doc2:312) shows room, max bid and spots, not nominations. The commissioner compliance view (AR08 §10 #5) shows counts. The owner-facing league view is unplaced.
- **Rule proposals: owner read-only mirror** (Part B #48 home "Rules & Help"). AR10 §2 (lines 9–14) has no proposals part.
- **Admin routes "screens for frequent curl operations"** (Part B #47). AR08 §6.8 and AR10 §5 promise existing routes only, with no list of which operations get screens.
- **Legacy Roster Workbench.** It is consolidated into Front Office (Doc5:156), but no retirement ruling is recorded (Part B #26 DECIDE).
- **Offer Review / Salary Reconciliation** (1A01:100). These are only implied by "keeping every existing capability" (AR06 §6) and §7.3.
- **Transaction Log tab of the slide-over** (1A01:81). It is not named in the profile tab list (Doc1 §3.4); presumably "History".
- **Commissioner tab list drift.** Doc1 §4 (lines 162–171) lacks the Settings, Overview and FAA › Commissioner tabs that AR10 §5 (lines 25–39) introduces. The later text governs, but Doc1 is stale.
- **Statistics tab list drift.** Doc1 §3.8 (lines 137–143) omits the FPA, ADP, Vegas, Pace and Schedule views that AR05 §8.7 keeps.
- **Part B "Events › Contract Offseason" home** (rows #15, #18, #19). There is no such page in Gate 1B. Its function is split across FO › Contract Actions and the Home "deadline checklist" spotlight (AR01 §11.2). That is acceptable, but it is not recorded as a deliberate change.
- **Projected slot.** Doc2:282 and AR08:156 say remove it everywhere. AR08:494 (later) says reuse it as an "estimate, not official" conditional order. AR02:84 and AR01 §11.4 forbid inferred slots. This internal conflict needs one ruling.
- **Mock draft.** Doc2:291 says "Decision first" (privacy review); AR08:497 says "kept explicitly". The privacy condition is not restated.

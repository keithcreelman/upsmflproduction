# 01 · Functionality inventory: what UPS owners can do today, and where

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

## How this was built

- **Code (read-only):** `main` at `4788424e` and the live Mobile 2.0 Beta source at `claude/beta-live-2027` `6180ab9d`, read on 2026-12-15.
- **Direct observation:** on 2026-12-15:
  - the desktop as an **owner** in test league 25625 (franchise 0008);
  - Mobile 2.0 signed out;
  - no write buttons pressed.
- **Not done:** no production D1, MFL write, Discord or Worker call.
- **Not verified:** the D1 kill-switch overrides that set some live behavior, the header MFL actually serves (it is pasted by hand), and signed-in Mobile 2.0.

**Status words:**
- **LIVE:** owners can use it now.
- **SEASONAL:** live, but only during its window.
- **HELD:** built but switched off or awaiting a ruling.
- **DATA-ONLY:** the Worker supports it but no desktop screen uses it.
- **IN DEVELOPMENT:** draft PRs.
- **PROPOSED:** documented only.
- **DORMANT:** looks live in code, does nothing.

---

## 1. The products owners touch

| Product | What it is | Reached from |
|---|---|---|
| **UPS desktop** (the functional baseline) | A header/footer injected into every MFL page, plus about 10 separately built hubs, each in its own embed | MFL league pages; "MY HUB" nav |
| **UPS Mobile 2.0 Beta** (the visual and usability baseline) | A separate phone app (`apps/mobile2027`), four tabs: Home, Team, Market, League | Its own URL; not linked from desktop |
| **Mobile 1.0** (`site/m/`) | The classic phone app; desktop's Add/Drop link opens it | Desktop Player Acquisition ▾ |
| **MFL native pages** | Lineup, add/drop, auction (`O=43`), draft room, trades (`O=05`), transactions | "MFL Legacy Links ▾"; hotlinks bar |
| **UPS Center / Wire** | Weekly editorial issue | Desktop nav; Discord #ups-wire |
| **Discord** | 21 channels; bot posts, DMs, votes, social | Outside the site |
| **Commissioner tools** | Commish Settings plus 122 admin routes (about 16 with a screen) | Commissioner only |

---

## 2. Desktop: capability by area

### 2.1 Shell and navigation

| Capability | Status | Notes |
|---|---|---|
| MY HUB nav: Home, Game Day, Front Office, Trade War Room, Rookie Draft Hub, Auction Hub, Standings, Stats, Player Acquisition ▾, MFL Legacy Links ▾, Become Commish, Lite Mode | LIVE | Wraps to two rows at 1348 px (observed). Event hubs keep the same weight all year. |
| UPS Hotlinks bar | LIVE | A second nav. "Submit Lineup" and "Scoreboard" go to MFL pages, not Game Day. |
| Champion poster on the home page | LIVE | About 430 px above all owner content (observed). Hand-built JSON. |
| Lite Mode (stock MFL fallback) | LIVE | Per-browser. |
| Page-view beacon | **DORMANT** | The header still sends it; the Worker answers `204` and stores nothing (`worker/src/write_door.js:85`, rule `quiet`). **There is no current usage data.** |

### 2.2 Owner home (Team Operations "Home Hub")

| Capability | Status | Notes |
|---|---|---|
| Franchise banner, record line, "2-game pod week" | LIVE | Observed |
| **NEEDS YOU** attention queue (roster minimum, illegal lineup, over cap, incoming offers, injured starters, deadlines within 7 days, auction countdown) | LIVE | The closest existing match to an action-first home. **No contract prompts** (extension due, tag window, MYAC pending). |
| KPI tiles: record, cap room with bar, roster counts, this week's opponents, All-Play | LIVE | Observed |
| "Your Submitted Lineup" slot grid | LIVE | **Disagrees with Game Day** on the same lineup (observed: Home "13 of 18 fillable" and "6/18 slots filled"; Game Day "0/18 starters set"). The panel admits "this panel is behind". |
| League Pulse (14 days of league moves) | LIVE | "All transactions" goes to MFL native |
| Calendar (next 7 days) | LIVE | Showed "No upcoming events" in the test league |
| Player News, On The Block, Waivers panels | LIVE | |
| Endpoint health footer | LIVE | Owner-facing "1 endpoint issue(s)" (observed) |

### 2.3 Game Day (lineups and live scoring)

| Capability | Status | Notes |
|---|---|---|
| Submit lineup (18 slots, ⚡ Optimal, Clear all) | LIVE (in season) | Current week only on desktop |
| Future-week lineups | DATA-ONLY | Worker supports it; only Mobile 2.0 uses it |
| Taxi squad moves | LIVE | One of four taxi/IR entry points |
| Live scoring with 2–3 opponents, win probability, All-Play board | LIVE | Near-copy of mobile scoring code |
| Pre-kickoff lineup DM (Discord) | LIVE | No link to fix the lineup; refers to "Team 0005" |
| Lineup violation rulings, forfeited picks | LIVE (Discord only) | No screen shows "my violations" |

### 2.4 Front Office (v2.2.2) and contracts

| Capability | Status | Notes |
|---|---|---|
| Rosters (Players, Bye planner) with filters for contract type, loaded, FL/BL, roster status, years remaining, action eligibility; Performance/Contract column sets | LIVE | Test league: no rows in 20 s (observed) |
| Player slide-over: Bio, Actions, Stats, Game Log, Contract History, Transaction Log, News | LIVE | |
| **Cap Planning:** current + 2 future seasons; "+Ext" deltas; restructure and MYAC previews; $300K ceiling and $260K floor | LIVE | Best existing planning tool. Previews actions the owner may then not be able to apply. |
| Extensions (eligible list, deadline per canon §C4) | LIVE view; **submit = held request on desktop** | Mobile applies the same extension through the Worker |
| MYM | LIVE, Worker-applied (since 12-07) | |
| MYAC (auction win → 2/3 years) | **Held request** | Since 2026-12-02, `contract_containment.js` holds it for commissioner entry |
| Restructure (≤3 per season) | **Held request** | |
| Tag / untag | **Held request**; tag data is the 2026 cycle | Tag price differs between surfaces (#1714). 2027 pipeline is in drafts #1716–#1723. |
| 1st-round rookie option | **Refused without a receipt** (code reading, not tested) | Request carries no recognized type |
| Salary Adjustments ledger | LIVE | 31 of 41 2026 cut charges read "Player Unknown" (#1502) |
| Contract Log | LIVE | Calls an `/admin/*` route for a read |
| Drop with cap-penalty preview | LIVE | |
| Legacy Roster Workbench (`?rwb=1`) | LIVE, hidden | A second desktop Front Office, still edited 12-09 |

**The fact that changes the design:** an owner pressing "Submit" on most desktop contract actions files a request for the commissioner. Nothing changes until he applies it, and the owner learns this from a browser alert. Desktop 2.0 must make "applied now" vs "request sent to the commissioner" visible before the owner submits.

### 2.5 Trades

| Capability | Status | Notes |
|---|---|---|
| Trade War Room: players, picks, traded salary, pre-trade extensions; 3-way trades; offers sent/received; Offer Review; Salary Reconciliation | LIVE | Observed. The server makes the cap check at accept (hard stop) |
| Trade-offer DMs with Accept / Decline / Counter / Open in War Room | LIVE | **The only notification that links to its action screen** |
| Trade block (MFL `O=133`), OTB Discord thread | LIVE | |
| "Open in Trade Hub" from Front Office | LIVE | New tab, player not preselected |
| Trade grader / valuation | HELD (defective #1343; tabled #1637) | |
| About 6 trade builders exist (War Room, MFL native, mobile 1.0, Rookie Hub dialog, FO draft, 2.0 draft) | — | Duplication |

### 2.6 Player acquisition (waivers, FCFS)

| Capability | Status | Notes |
|---|---|---|
| Blind bids (ranked bid groups), FCFS add/drop | **Not on desktop.** LIVE in Mobile 2.0 (and 1.0) | Desktop "Add/Drop" opens the phone app in a new tab |
| "Which of my bids won?" | Not built on any UPS screen | Discord waiver report only |
| Transactions and waiver history | MFL native only on desktop | Mobile 2.0 has full Transactions |

### 2.7 Event hubs

| Capability | Status | Notes |
|---|---|---|
| **Rookie Draft Hub** (v1.7.37): Live Draft board 6×12 with success/bust % per cell; Historical Picks (1,007); Team Tendencies; R6 Order Selection; Future Draft Picks; Calculations; Mock Draft Simulation | LIVE / SEASONAL | Strongest event experience (observed). Header showed the production league id inside the test league. Data generated 2026-04-20, hard-coded to 2026. |
| **Auction Hub** (v0.9.14): FA Auction and Expired Rookie tabs; Summary, Players, Lots, History, Tracker; budgets and "Max Bid"; nominate (a link out to MFL `O=43` on desktop); bid (in-app modal, flag-gated, else MFL) | SEASONAL | Stuck on "Loading the auction hub…" for 30+ s in December (observed). No link to the MYAC step after a win. |
| Auction valuation (War Room, FA Value, three-value board, Danger Board) | Commissioner-only (ruling 2026-07-13) | Owners get ADP only |
| Contract offseason hub | Not built | Spread across Front Office tabs and CCC |
| Trade deadline experience | Not built | Deadline is a reminder plus MFL's lock |

### 2.8 League, standings and history

| Capability | Status | Notes |
|---|---|---|
| Standings: Full League, Divisions, Playoff Picture, Forecast, Weekly, Trends; seed badges, movement arrows, cut line, All-Play, all-time AP rank, PF/week; franchise banners | LIVE | Observed. Forecast tab stops at Week 11 (A2). |
| Hall of Champions, finishes, eras | Partly hidden | Corrections pending (#1329) |
| Head-to-head and All-Play history | LIVE (hand-rebuilt files) | |
| Reports hub (contracts history, salary-adjustment audit) | **Unreachable from nav**; four placeholders | |

### 2.9 Statistics and research

| Capability | Status | Notes |
|---|---|---|
| **Player Stats workbench** (v6.22.0): Player Stats, Fantasy Points Against, ADP, Vegas, Pace, Schedule; position rail incl. DL/LB/DB/Flex-IDP/PK/PN; column presets Standard/Advanced/Analytics/Custom; Filters, Scatter, Heat, CSV, Compare | LIVE | Observed. Deep, but hard to find from a player decision. Empty in the test league for 2026. About 84k D1 rows read per drawer open (BL-I17). |
| Expected fantasy points (xFP) 2025 | LIVE on desktop workbench, unreviewed; 2026 weekly HELD | Offense only |
| PFF separation | LIVE, **licensing risk** | Manual export on a public site |
| Player card (`/api/player-bundle`) | LIVE | Earned-salary stints not reproducible (no builder in repo) |

### 2.10 Rules, help and governance

| Capability | Status | Notes |
|---|---|---|
| Rulebook (from canon topics) | LIVE in mobile; **no desktop rules page** | |
| Glossary, rookie salary scale | LIVE in Front Office Misc | |
| Rule proposals and votes | LIVE in Discord; the new proposal flow is HELD | Web UI removed 2026-05-08 |
| Report a bug | DORMANT on desktop, held in 2.0 | 7 reports on file, all March 2026 |

### 2.11 Commissioner

| Capability | Status | Notes |
|---|---|---|
| Commish Settings: Health, MFL Settings, Auction War Room, League Calendar, Discord Routing, Missed Nominations, Rule Proposals, Kill Switches (31), Contract Revert, owner requests held | LIVE | |
| 122 admin routes | LIVE, about 16 with UI | Daily operations run by curl and workflows |
| Trade review queue | LIVE, **unlinked** | |
| Commissioner AI desk | IN DEVELOPMENT (#1478, dark) | |

---

## 3. Mobile 2.0 Beta (baseline for identity and usability)

| Tab | Capabilities (LIVE in `6180ab9d`) |
|---|---|
| **Home** | Live scoring card, action items, freshness line |
| **Team** | Roster with lineup (later weeks, Optimal, byes solver); Performance (starter scoring by position vs all teams); **Contracts** (Active/Taxi/IR counts, cap space, five sorts, "If cut now · 2026 · 2027 · 2028" columns, usage counts, Extend and MYM through the Worker); Trades (signed-in) |
| **Market** | Find, Bids, News, Depth; free agents / all players; in-app add/drop and ranked bid groups with cap safeguards |
| **League** | Scores (NFL scoreboard, box scores, All-Play live and projected); Standings; Schedule; Transactions with contract moves; MFL's real playoff bracket |
| **Player card** | Contract, Performance, Career, Schedule, News; team-color hero from ESPN public colors (contrast-adjusted) |
| **Rules** | In-app rulebook, calendar with countdowns |

**Observed 2026-12-15 (signed out):**
- League › Scores read "No games this week" during playoff Week 15.
- The status line alternated between "Saved copy … updating" and "Offline · saved copy".

Neither was investigated further. Both are listed in [`08`](08_COVERAGE_AND_MIGRATION_MATRIX.md) as items to check.

**Desktop has, Mobile 2.0 lacks (must not be lost):**
- MYAC, restructure, tag and rookie-option paths; Cap Planning what-ifs; the salary adjustments history.
- Trade block, extension inside a trade, 3-team trade answers.
- The Auction and Rookie Draft hubs.
- Past-season standings, forecast and draft-order chances.
- The Stats workbench.
- UPS Center articles.
- All commissioner tools.

**Mobile 2.0 has, desktop lacks:**
- Later-week lineups; byes solver.
- In-app waivers and bids.
- Worker-applied extensions.
- NFL box scores; All-Play live table; schedule; full transactions; real playoff bracket.
- Player-card Career and Schedule tabs.
- In-app rules and calendar.

---

## 4. Strengths and weaknesses

### Strengths (keep and elevate)
1. **The data and rules engine is unusually deep for a 12-team league.** The ingredients for "best possible" already exist:
   - 16 seasons of standings and All-Play;
   - 1,007 graded rookie picks;
   - nflverse stats for every scored position (IDP, K and P included);
   - a backtested season simulation;
   - canon-exact contract and cap math in the Worker.
2. **Event experiences with character.** The Rookie Draft Hub (live board, mock simulator, history, team tendencies, a UPS voice) proves what a UPS event page can be.
3. **An action-first home already exists** ("NEEDS YOU"), with KPIs, League Pulse and a calendar.
4. **Front Office Cap Planning** projects three seasons and previews actions, the core dynasty-cap question.
5. **Mobile 2.0's shared vocabulary and safety wording:**
   - "Not available" instead of $0;
   - three-outcome write results;
   - one calculator per rule;
   - contrast floors.

   Desktop can inherit all of this directly.
6. **Trade-offer DMs link straight to the action.** This is the notification model to copy.

### Weaknesses (what Desktop 2.0 must fix)
1. **The same answer differs by screen.** Three lineup counts on one league (observed). Tag prices from three implementations. Cap math in several copies. Deadlines from four or more sources.
2. **One task, many places.** About 6 trade builders, 4 contract-action surfaces, 4 lineup surfaces, 4 taxi/IR entry points, 3 standings implementations.
3. **Desktop depends on other products for core tasks:**
   - waivers and bids (phone app);
   - scoreboard, transactions and waiver history (MFL native);
   - news and rulings (Discord).
4. **Hubs don't hand off.**
   - Auction win → contract step: no link.
   - Front Office → Trade War Room: no preselected player.
   - Rookie Hub → cap or Front Office: no link.
   - Discord alerts → screen: no link, except trade DMs.
5. **Contract actions are silently split** between "applied" and "request held for the commissioner".
6. **Season handling is brittle:**
   - pages take the season from the calendar year (Jan 1 risk, #1579);
   - hubs are hard-coded to 2026;
   - the 2027 deadline reminders have no calendar entry;
   - the Auction Hub hangs out of season.
7. **Identity is thin and inconsistent.**
   - The champion poster is the only celebratory element.
   - Franchise icons are wide banners that fit badly in tables.
   - There is no franchise color system, no NFL logo treatment and no event art.
8. **Owner-facing technical text:** league ids, Worker error strings, "§G3", "endpoint issue(s)", franchise numbers.
9. **No usage measurement.** The beacon is switched off, so nobody can rank journeys by real use.

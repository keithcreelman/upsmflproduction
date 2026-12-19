# 08 · Feature coverage matrix and feature preservation / migration matrix

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

---

## Part A: Feature coverage across products

**Legend:**
- ✓ = present;
- ◐ = partial (the note says why);
- — = absent;
- ? = not established by this research.

**Evidence:**
- UPS columns: code reading and direct observation (2026-12-15).
- Other columns: the research in [`03`](03_RESEARCH.md), where **D** = direct and **S** = secondary.

| Capability | UPS desktop | UPS Mobile 2.0 | ESPN / Yahoo | Sleeper | Fantrax | League Tycoon | KTC / Dynasty Daddy |
|---|---|---|---|---|---|---|---|
| Action / deadline queue home | ◐ Needs You, no contract items | ◐ action items | ✓ this week's tasks (PRIOR) | ? | ? | ? | — |
| 2–3 opponents per week, All-Play live | ✓ | ✓ | — | — | ? | ? | — |
| Lineup with SuperFlex + IDP + K + P | ✓ current week | ✓ + later weeks, byes solver | ◐ IDP varies | ◐ | ✓ | ? | — |
| Blind-bid groups (ranked) | — opens phone app | ✓ | ✓ FAAB | ✓ FAAB | ✓ | ? | — |
| Multi-year cap outlook | ✓ Cap Planning (3 seasons) | ◐ "If cut now · 3 yrs" | — | — (S) | ◐ contract fields (D) | ◐ cap impact before confirm (S) | — |
| Eligible contract actions with cost | ◐ five tabs; most submits held for the commissioner | ◐ Extend, MYM | — | — | ◐ clauses in commissioner free text (S) | ✓ list + cost + button (S) | — |
| Cut-penalty preview per player | ✓ | ✓ | — | — | ◐ | ✓ (S) | — |
| Auction with salary and contract years | ✓ Auction Hub + MYAC | — | — | ◐ auction; budget doesn't carry (S) | ✓ | ✓ salary × years (S) | — |
| Live rookie draft board with league history | ✓ Rookie Hub (6×12, hit/bust %, mock) | — | ◐ draft room, no league history (PRIOR) | ◐ | ? | ? | — |
| Trade builder with cap check | ✓ War Room; server hard stop at accept | ◐ trades tabled for 2.0 | — | ◐ no cap (S) | ◐ | ✓ (S) | — |
| Counter / revise offer with expiry | ◐ DMs with counter | ◐ | ? | ✓ countdown resets on change (S) | ? | ? | — |
| Trade valuation | held (#1343, #1637) | — | ◐ | ◐ | ? | ? | ✓ value + trade calc (D) |
| Player value history and trend | — | — | — | — | — | — | ✓ (D) |
| Stats for every scored position incl. IDP/K/P | ✓ workbench | ◐ player card | ◐ | ◐ | ◐ | ? | — offense only |
| Expected vs actual | ◐ xFP 2025, unreviewed | — (held) | — | — | — | — | — |
| Percentile / "not qualified" context | ◐ drawer percentile bars | — | — | — | — | — | — |
| League history: champions, H2H, records | ◐ standings history; champions hidden | ◐ | ◐ | ◐ | ◐ "Limited" (S) | ✓ Hall of Fame, H2H, trophies (S) | ◐ Wrapped recap (D) |
| Playoff odds / simulation | ✓ Forecast (stale since Week 11) | — | ✓ Playoff Machine (D) | ? | ? | ? | ✓ 10,000-season sims (S) |
| Alerts that deep-link to the action | ◐ trade DMs only | — | ✓ alert categories (S) | ✓ | ? | ? | — |
| Saved views / custom columns | ◐ column presets + Custom | — | — | — | ? | ? | ◐ settings |
| In-app rules and glossary | ◐ FO glossary | ✓ rulebook | ✓ | ✓ | ◐ | ? | — |
| Commissioner workspace | ◐ Settings + 122 routes (16 with UI) | — | ✓ | ✓ | ✓ commish-heavy (S) | ? | — |
| Franchise identity (logos, colors) | ◐ wide banner icons | ◐ team-color player hero | ✓ | ✓ avatars | ◐ | ? | — |

**What the matrix says:**
- UPS already leads on the dynasty-cap specifics: cap outlook, cut penalties, auction with years, rookie history, All-Play.
- UPS trails on:
  - integration (alerts, waivers on desktop, one trade flow);
  - presentation (identity, percentiles, history);
  - a single action surface for contracts.
- No product does contract × production × history together (03 §4).

---

## Part B: Preservation and migration matrix (current desktop → Desktop 2.0)

**Actions:**
- **KEEP:** carry as is.
- **IMPROVE:** carry, and fix a named gap.
- **MERGE:** fold duplicates into one.
- **MOVE:** carry to a new home.
- **ADD:** new on desktop, often a Mobile 2.0 parity item.
- **DECIDE:** fate needs Keith.

**Nothing is retired without a ruling.** The Desktop 2.0 home refers to the IA in [`06 §2`](06_ARCHITECTURE_AND_IA.md).

| # | Current capability | Action | Desktop 2.0 home | Gap to fix / dependency |
|---|---|---|---|---|
| 1 | MY HUB nav + Hotlinks bar | MERGE | One fixed primary nav + utility bar | Two navs today |
| 2 | Champion poster | MOVE + IMPROVE | League › History; season-close spotlight on Home | Takes about 430 px above owner content; hand-built JSON |
| 3 | Home: Needs You | KEEP + IMPROVE | Home | Add contract, bid and held-request items; one source per count |
| 4 | Home: KPI tiles, League Pulse, calendar | KEEP | Home | Calendar from one deadline resolver |
| 5 | Home: submitted-lineup grid | MERGE | My Team › Roster & Lineup (summary on Home) | Disagrees with Game Day today |
| 6 | Endpoint-health footer | MOVE | Commissioner workspace | Owner-facing technical text |
| 7 | Game Day: lineup (current week), Optimal | KEEP + ADD | My Team › Roster & Lineup | Add later weeks and byes solver (Mobile 2.0 parity) |
| 8 | Game Day: taxi tab | MERGE | My Team › Roster | One taxi/IR entry point; one taxi rule module |
| 9 | Live scoring, multi-opponent, win probability, All-Play board | KEEP | League › Scores; Home matchup card | One scoring module shared with mobile |
| 10 | Lineup DM, injury report, rulings | KEEP (Discord) + ADD | Home items; My Team › Activity (my violations) | Deep links; owner names, not numbers |
| 11 | Forfeited picks | KEEP + IMPROVE | My Team › Draft Picks | Show before trade time |
| 12 | Front Office rosters, filters, column sets | KEEP | My Team › Roster; Research › Stats tables | |
| 13 | Player slide-over (bio, actions, stats, game log, contract history, transactions, news) | IMPROVE | Universal player panel | Actions with cost and cap-after; same panel everywhere |
| 14 | Cap Planning (3 seasons, +Ext, restructure/MYAC previews) | KEEP + IMPROVE | My Team › Contracts & Cap | One cap module (BL-S03/S04); cap-after inside the action sheet |
| 15 | Extensions tab | IMPROVE | Contracts & Cap; Events › Contract Offseason | Desktop submits are held; Worker route exists. #1573 previews. |
| 16 | MYM tab | KEEP | Contracts & Cap | Plain-language sub-types |
| 17 | MYAC | IMPROVE | Events › FA Auction (results stage) + Contracts & Cap | Held request; link from auction win |
| 18 | Restructures | IMPROVE | Contracts & Cap; Contract Offseason | Held request; say so up front |
| 19 | Tagging | IMPROVE | Events › Contract Offseason | 2027 data pipeline (#1716–#1723); one price source (#1717) |
| 20 | Rookie option | IMPROVE | Contracts & Cap | **Request may be refused with no receipt** (code reading). Fix before reuse. |
| 21 | Salary Adjustments ledger | KEEP | Contracts & Cap › Adjustments | "Player Unknown" wording per ruling (#1502) |
| 22 | Contract Log, Activity & Audit | MOVE | My Team › Activity | Stop reading via `/admin/*` |
| 23 | Drop with penalty preview | KEEP | Player panel action | Worker number only |
| 24 | Bye planner | KEEP | My Team › Roster | Discoverability |
| 25 | FO glossary, rookie salary scale | MOVE | Rules & Help | |
| 26 | Legacy Roster Workbench (`?rwb=1`) | **DECIDE** (retire after parity) | — | Second desktop Front Office |
| 27 | Trade War Room (players, picks, salary, pre-trade extensions, 3-way) | KEEP + MERGE | Market › Trades | One builder; open with the player preselected from anywhere |
| 28 | Trade-offer DMs with actions | KEEP | Discord + Market › Trades | The model for all alerts |
| 29 | Trade block (MFL O=133), OTB thread | MOVE | Market › Trades › Block | Trade bait outside the 2.0 export allowlist |
| 30 | Waivers / FCFS (phone app today) | **ADD** | Market › Free Agents & Bids | Mobile 2.0 parity; bid results view |
| 31 | Transactions, waiver history (MFL native today) | **ADD** | League › Transactions; My Team › Activity | |
| 32 | Rookie Draft Hub: board, mock, history, tendencies, R6 order, future picks, calculations | KEEP + IMPROVE | Events › Rookie Draft; Research › Prospects | Season-agnostic data; roster needs and cap beside the board; pick trades in place; post-draft evaluation |
| 33 | Auction Hub: FA + ERA boards, budgets, nominate, bid | KEEP + IMPROVE | Events › FA Auction, ERA | Prep / results / history states; cap-after and max-legal bid; no hang out of season |
| 34 | Auction valuation tools | KEEP commissioner-only | Commissioner workspace | Owner display needs a ruling |
| 35 | Standings views (Full, Divisions, Playoff Picture, Forecast, Weekly, Trends), past seasons | KEEP | League › Standings | Forecast freshness; recorded seeds for history; new tiebreak ruling |
| 36 | Hall of Champions, finishes, eras | IMPROVE | League › History & Records | #1329 corrections; "Division cycles" naming |
| 37 | Head-to-head and All-Play history | KEEP + IMPROVE | League › History; franchise pages | Automate rebuilds |
| 38 | Stats workbench (all tabs, presets, Scatter, Heat, CSV, Compare) | KEEP + IMPROVE | Research › Stats tables / Compare | Read cost (BL-I17); definitions; saved views |
| 39 | xFP (2025 desktop) | **DECIDE** | Research (estimate-labeled) | 2026 held until activation ruling |
| 40 | PFF separation | **DECIDE** | — | Licensing review |
| 41 | Player card (`/api/player-bundle`) | IMPROVE | Research › Players + player panel | Stints builder recovery |
| 42 | UPS Center link | KEEP | Linked product; Home tile | |
| 43 | Reports hub (unreachable) | **DECIDE** | My Team › Activity / League › History | Four placeholders |
| 44 | MCM voting, bug-report widget, cameos, options widget | **DECIDE** | — | Dormant or switched off |
| 45 | Lite Mode | **DECIDE** (recommend Classic MFL link) | Utility bar | |
| 46 | MFL Legacy Links | KEEP (reduced) | Utility › Classic MFL | Most entries become native Desktop 2.0 pages |
| 47 | Commish Settings tabs, held requests, contract revert, flags, calendar, Discord routing | KEEP + IMPROVE | Commissioner workspace | Screens for frequent curl operations; link the trade review queue |
| 48 | Rule proposals | KEEP (Discord) | Rules & Help (read-only mirror) | |
| 49 | Rulebook (mobile only) | **ADD** | Rules & Help | Same generated data |
| 50 | Page-view beacon (switched off) | **DECIDE** | — | Needed for S4/S5 after release |

**Mobile 2.0 behaviors to verify before Gate 1C** (observed 12-15; not investigated):
- League › Scores showed "No games this week" in playoff Week 15.
- The status line alternated between "Saved copy … updating" and "Offline · saved copy".

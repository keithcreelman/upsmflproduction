# R06 · Statistics: formal review package

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** Gate 1C, Gate 2, implementation, merging and deployment are not authorized. PR #1754 stays unmerged.

**Settled baseline, applied and not reopened.** From [area review 05](../area_reviews/05_statistics.md):
- §8: Statistics accepted as the working foundation.
- §8.1: ranking (exact values, competition ties, Points rank and PPG rank, PPG minimum of half the weeks).
- §8.2: default period is the UPS regular season; season boundaries come from records.
- §8.3–§8.7: benchmarks, research journeys as saved views, salary measures, heat maps and Trends, and the six existing views.
- §9: Keith's source ruling.
- §11–§13: Movers lenses, opportunity measures, the "signals, not causes" wording, and games played (MFL score weeks now, verified participation later).

From the other formal reviews:
- R04 G4 and G5: win probability gates; starter scoring at League › Franchises.
- R05 PL1–PL7: Players vs Statistics; history periods; #1307.

**New evidence** (2026 MFL weekly scores and starters, Weeks 1–14):
- the league's actual starting demand by position;
- weekly-finish measures compared with today's Boom%/Bust%;
- a coverage matrix for all nine positions;
- a placement for every report family in the #1619 reporting catalog.

**Frames:** three private frames in `gate1b/formal_review/R06_statistics/`. The accepted V4 study (13 frames, 2026-12-16) stays the visual foundation, so no new design cycle is proposed.

## 1. Today
| Surface | What it does |
|---|---|
| Desktop Stats Workbench (`site/stats_workbench/`) | **Views:** Player Stats, Points Against, ADP, Vegas, Pace, Schedule.<br>**Position tabs:** 11, including Flex·O and Flex·IDP.<br>**Tools:** column groups, multi-season, filters, Compare bar, drill-down drawer, saved views, CSV |
| Mobile Stats (`site/m/views/stats.js`) | **Boards:** Players, Pts Agst, ADP, Vegas, Pace, Sched |
| Mobile 2.0 (6180ab9d) | Breakdown (season stats, game log, ranks), Search, position filters, Team › Performance |
| Desktop Reports (`site/reports/player_scoring/`) | Positional rank and percentile, 2024–2025; the archive is a placeholder |
| `/api/player-consistency` | Floor, ceiling, Boom%/Bust% (75th/25th percentile of weekly scores at the position), trend |

## 2. Recommendations

| # | Recommendation | Why |
|---|---|---|
| ST1 | **Architecture: the Workbench, evolved.**<br>**Views:** Player stats (the research table), Trends (with the approved Movers lenses), Value, Points against, ADP, Vegas, Pace, Schedule, **Records** (player records), **Methods**.<br>**Shared components:** position tabs including Flex·O and Flex·IDP; per-position column groups; saved views (Settings › Saved views); the drawer, opening the shared profile; the shared Compare; CSV.<br>**Boundaries:** Players Browse stays the scouting list. Statistics is for research across the full population, periods and seasons. Any action uses the PL1 contextual sheets | Keeps every existing capability, and adds nothing that duplicates Players |
| ST2 | **Periods and integrity.** Regular Season (default), UPS Playoffs, Full UPS Season, custom weeks, multiple seasons, and the same weeks across seasons. Boundaries come from each season's record.<br>- **Until #1307 is backfilled,** any period that includes playoff weeks for 2011–2025 shows "incomplete" and is never totaled as complete.<br>- **Scoring eras:** read from MFL's scoring rules export by season, never assumed.<br>- **Data joins:** stable IDs only | Applies R05 PL6 to every Statistics table |
| ST3 | **Historical reporting placement** (frame 1; answers P1 and P2).<br>- **Statistics owns player-level research:** multi-season tables, player records (top games, seasons and careers in UPS points), positional landscape by era, value vs contract, and xFP, consistency and elite weeks.<br>- **League (R10):** champions, archives, franchise cards, team records, rivalries, All-Play and luck, schedule strength, lineup efficiency, and starter scoring.<br>- **Front Office (R03, approved):** my contract ledger.<br>- **Rookie Draft and Auctions (R08, R09):** draft and auction history.<br>- **Commissioner (R11):** commissioner-only analytics.<br>- **Rule:** a player question goes to Statistics, a franchise or league question to League, my contracts to Front Office. One data layer; each report has one home and links elsewhere | One home per report; the remaining League placements are left to R10 as instructed |
| ST4 | **Weekly-finish measures replace Boom%/Bust%** (frame 3).<br>- **Starter line:** the number of players UPS actually started at the position, averaged per week that season.<br>- **Elite week:** a finish in the top third of that line.<br>- **Starter-level week:** a finish within the line.<br>- **Below line:** a week outside it.<br>- Also shown: median weekly finish, and the top-12 and top-24 counts already approved (§8.4).<br>Recomputed each season. Counted on MFL score weeks | Today's Boom% gives 100% to Amon-Ra St. Brown, Jahmyr Gibbs and Trey McBride alike. The proposed measures separate them: St. Brown 7 elite / 1 below line; Gibbs 9 / 0; McBride 7 / 0 |
| ST5 | **Advanced analytics: show only what is approved.**<br>- **xFP:** shown as Actual PPG \| xFP PPG \| Over Expectations, with "Not available" until #1758's test-build decision and its approval. RB, WR and TE first; QB N/A in release 1.<br>- **Value:** salary measures as approved (§8.5). Points per $1K is descriptive only, and PAR / meaningful valuation waits for #1759 Decision 1.<br>- **Starter scoring by position:** League › Franchises (R04 G5), linked from Statistics.<br>- **Opportunity vs production:** the Movers Opportunity lens.<br>- **Injury impact:** the Injury Luck Index is a franchise analytic, so League (R10), using its approved methods. Player availability history goes in the profile.<br>- **Matchups:** Points against stays descriptive (the 2019–2025 backtest shows 52–55% accuracy at best).<br>- **Win probability:** lives in Game Day, behind its gates | No second analytics engine, and nothing unvalidated is shown |
| ST6 | **Coverage, rights and defects** (frame 2). Every column header carries one state: Shown, Held, Not stored, Source review, or Not available. None is shown as 0.<br>- **#1757 at launch:** a source only ships once #1757 clears it.<br>- **Vegas, and the ADP sources other than FFC and MFL:** stay under source review.<br>- **PFR-compiled snaps and advanced stats:** stay under source review until provenance is verified.<br>- **PFF:** held.<br>- **Held metrics:** pressures and missed tackles (#1709); official punter net (a new play-by-play derivation); safeties and blocked kicks (`_ext`); routes (post-season only); the Tkl label (#1756) | Follows the source ruling, and shows each gap honestly |
| ST7 | **Desktop and Mobile consistency for Statistics.** The same definitions, ranks, periods and states on both devices.<br>- **Mobile Stats boards and Mobile 2.0 Breakdown:** kept unchanged.<br>- **Desktop-only:** the dense research table, Records and Methods.<br>- **Verified by:** a parity matrix and reference fixtures (P47) | The PL7 standard, applied to Statistics |

## 3. Evidence
- **Starter line, 2026** (average starters per week):
  - QB 22.4, RB 30.6, WR 38.7, TE 16.3, K 12, P 12, DL 25.6, LB 27.4, DB 31.1.
  - Counted from MFL weekly results, one count per franchise and player in multi-opponent weeks.
- **Weekly-finish examples** (elite / starter-level / below line; today's Boom%):

| Player | Elite / starter-level / below line | Today's Boom% |
|---|---|---|
| Amon-Ra St. Brown | 7 / 12 / 1 | 100% |
| Chris Olave | 7 / 11 / 2 | 77% |
| Nakobe Dean | 6 / 12 / 1 | 92% |
| Jahmyr Gibbs | 9 / 12 / 0 | 100% |
| Braden Mann | 3 / 9 / 4 | 54% |
| Trey McBride | 7 / 13 / 0 | 100% |

  Boom% here is a replication of the endpoint's rule, run on MFL weekly scores; the production endpoint reads `src_weekly`.
- **Coverage:** taken from AR05 §8.2 and §8.8 and the #1757 register; nothing new was fetched.

## 4. Alternatives
| Item | Alternative | Why not |
|---|---|---|
| ST1 | Merge Statistics into Players | Already ruled out (Option A, PL1) |
| ST3 | Put all history in League › History (the #1619 plan) | Player research would split from the Workbench it depends on. #1619 itself proposed one data layer with several entry points |
| ST4 | Keep Boom%/Bust% | It doesn't discriminate among starters |
| ST4 | Fixed thresholds (top-12 / top-24) for every position | K and P have 12 starters, so top-12 would be "every start". The starter line adapts by position |
| ST6 | Show Vegas and ADP as today | Their display rights are unresolved (#1757). Production stays unchanged; Desktop 2.0 waits |

## 5. Disagreements and constraints
1. **ST6 conflicts with "preserve existing functionality".** Today's desktop Workbench and Mobile Stats already show Vegas and several ADP sources. Desktop 2.0 would launch those views only after #1757 clears them, which could launch Statistics with fewer views than today.
   - **Recommendation:** hold them in Desktop 2.0 and leave production untouched, per the source ruling.
   - This is the one place R06 may knowingly ship less than today.
2. **ST3 departs from #1619's placement.** #1619 proposed one League › History library for everything. I recommend splitting by question instead.
3. **ST4 is a new methodology.** It needs Keith's approval and Advanced Analytics coordination (#1759) before it replaces the live Boom%/Bust%. Production is unchanged.
4. **Player records need #1307.** Records for playoff weeks need the #1307 backfill, a held production D1 write. Until then, Records covers the regular season only.
5. **The full-population research table needs a precomputed read model.** It must be measured for D1 rows_read, the same constraint as PL3.

## 6. Gate 1A capabilities assigned to Statistics
| Row | Capability | Disposition |
|---|---|---|
| B38 | Stats Workbench | Statistics (ST1) |
| B39 | xFP (2025 desktop) | Not available until approved (ST5) |
| B40 | PFF separation | Held (ST6) |
| X30 | FPA, ADP, Vegas, Pace, Schedule views | Kept. ADP and Vegas are subject to #1757 (ST6) |
| X31 | Position rail, presets, filters, scatter, heat map, CSV, Compare | Statistics, with the shared Compare (ST1) |
| X32 | Percentile bars | Percentile columns (ST1) |
| X33 | Drawer By Week / By Season | Drawer plus profile Performance (ST1) |
| X46 | Saved views and custom columns | Settings › Saved views (ST1) |

## 7. Questions for Keith (all together)
1. **ST1:** The Workbench evolved, with Records and Methods added, and Browse vs research as described?
2. **ST2:** Periods as listed, with playoff-inclusive periods marked incomplete until #1307?
3. **ST3:** Placing reports by question: players → Statistics, franchises and league → League (R10), my contracts → Front Office?
4. **ST4:** Weekly-finish measures (starter line, elite, below line) replacing Boom%/Bust% in Desktop 2.0?
5. **ST5:** Advanced analytics shown only when approved, with xFP, valuation and the injury index placed as described?
6. **ST6:** Desktop 2.0 Statistics launches only cleared sources, holding Vegas and the uncleared ADP sources even though today's product shows them?
7. **ST7:** The same definitions on both devices, Mobile boards kept, verified by a parity matrix and fixtures?

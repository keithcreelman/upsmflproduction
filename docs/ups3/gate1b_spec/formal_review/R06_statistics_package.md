# R06 · Statistics: formal review package (**fully approved and CLOSED 2026-12-17**, §8–§16)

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

## 7. Questions for Keith (answered 2026-12-17, §8)
1. **ST1:** The Workbench evolved, with Records and Methods added, and Browse vs research as described?
2. **ST2:** Periods as listed, with playoff-inclusive periods marked incomplete until #1307?
3. **ST3:** Placing reports by question: players → Statistics, franchises and league → League (R10), my contracts → Front Office?
4. **ST4:** Weekly-finish measures (starter line, elite, below line) replacing Boom%/Bust% in Desktop 2.0?
5. **ST5:** Advanced analytics shown only when approved, with xFP, valuation and the injury index placed as described?
6. **ST6:** Desktop 2.0 Statistics launches only cleared sources, holding Vegas and the uncleared ADP sources even though today's product shows them?
7. **ST7:** The same definitions on both devices, Mobile boards kept, verified by a parity matrix and fixtures?

## 8. Ruling (Keith, 2026-12-17): ST1–ST7 fully approved, with ChatGPT's refinements
These are the controlling R06 design requirements. They supersede conflicting preliminary recommendations, including parts of §2. **They do not authorize** implementation, production changes, merges, deployments, subscriptions, or final approval of any unvalidated methodology.

| Group | Ruling (summary; Keith's full text governs) |
|---|---|
| ST1 Architecture | **Statistics is the evolved Workbench, the UPS research environment.**<br>**Views:** Player Stats, Trends, Value, Points Against, ADP, Vegas, Pace, Schedule, Records and Methods, subject to source permissions; secondary destinations are grouped rather than crowded.<br>**Research tools:** all nine positions with position columns; configurable columns, order, size, sort, numeric filters and periods; standard presets plus **private, browser-local** saved configurations (sync is gated); fixed vs rolling periods kept distinct; research state preserved across profile, Compare and Watchlist; exports evaluated against permissions; curated Records with evidence and coverage.<br>**Methods** is the authoritative owner-facing explanation.<br>**Build:** ranks use the complete eligible population; reuse precomputed datasets and services; the V4 visual foundation stays |
| ST2 Periods and history | **Periods:** Regular Season, UPS Playoffs, Full UPS Season, Recent N games, Recent N weeks, custom ranges, selected seasons and equivalent-period comparisons.<br>**Measures:** games ≠ weeks; PPG uses the games denominator; points per week is separate. MFL score weeks stay the interim method. Zeros and negatives are preserved; missing ≠ zero or bye.<br>**#1307:** coverage is assessed per season and per metric; incomplete totals are marked; no definitive record claims when incomplete candidates could change the result; verified equivalent periods are compared. A complete backfill is not a launch requirement if the affected statistics are identified or withheld.<br>**Scoring:** historical scoring is authoritative (rules, eligibility, slots, boundaries, corrections). Normalized scoring is research only and never rewrites history. Age and career-stage work may be staged.<br>**Production splits:** total, while rostered, starting contribution, bench and unrostered are distinct; deduplicated across multiple opponents; correction traceability kept; no new reconciliation engine |
| ST3 Historical reporting | **"Distribute the reports, centralize their discovery."**<br>**Catalog:** League › History › Reports is the central searchable catalog (final navigation in R10).<br>**Canonical destinations:** player research and records → Statistics; individual history → Profile › History; franchise and league → League; personal contracts and cap → Front Office; league transactions → League; draft history → Rookie Draft; FAA and ERA → Auctions; acquisition efficiency → Statistics › Value.<br>**Rules:** one canonical implementation with contextual entry points; a lightweight report registry; the full #1619 inventory reconciled; no duplicate reports, engines or datasets; private owner research is never reported publicly.<br>P1/P2 direction is resolved; League details wait for R10 |
| ST4 Elite / starter / dud | **Approved as a direction and a validation requirement only. No live metric changes.**<br>**Tiers:** four exclusive tiers (Elite; Starter-level excluding elite; Below starter excluding duds; Dud) plus a cumulative starter-or-better measure. Narrowly missing the line ≠ a dud.<br>**Starting demand** (observed) is validated against slots, flex use, vacancies, history, eligibility, byes, deduplication and an optimal-allocation benchmark.<br>**Thresholds:** elite tests top-third vs top-25% and others; dud tests magnitude-based options; nothing is approved yet.<br>**Measures:** required, with exclusive vs cumulative kept distinct.<br>**Process:** route through Advanced Analytics, return with comparative results, then a separate ruling; shared services and fixtures follow approval |
| ST5 Advanced analytics | **A framework of six value dimensions; no composite score.**<br>- Points per $1K stays descriptive.<br>- PAR is validated under #1759 against alternative replacement benchmarks, at decision-point availability.<br>- Winning contribution: All-Play first; counterfactual ≠ predictive; non-additivity is handled.<br>- Contract economics come only from Front Office services.<br>- Acquisition ROI avoids hindsight.<br>- xFP stays unavailable until publication approval; no competing model.<br>- Injury Impact is approved as a descriptive direction; the Injury Luck Index is separately validated. Placement: Players / Statistics / League.<br>- Dynasty valuation reuses existing workstreams.<br>No final formulas are approved. Advanced Analytics must not block launch |
| ST6 Coverage and rights | Launch with cleared sources only.<br>**Statuses:** four internal attributes (availability, calculation integrity, source permission, publication decision); owners see simplified states, with detail in Methods and the registry. Missing ≠ 0.<br>**Coverage:** all nine positions; the inventory is a research target, not a launch commitment.<br>**Defects:** #1756 (four items), #1307, #1757, #1759, each fixed once at the source.<br>**Registry:** #1757 is extended (providers, channels, datasets, terms, storage, internal vs display vs public vs exports vs AI or Discord, derived outputs, surfaces, evidence and dates). No source is newly cleared.<br>**Existing product: no automatic grandfathering.** Functionality is preserved during review except where material exposure needs prompt escalation and containment planning. No silent removal; no known rights problem kept for parity. No cleanup, removal, purchase or subscription.<br>**Data integrity:** freshness shown; last verified snapshots with age; stale research never overrides transaction or lineup safeguards |
| ST7 Consistency | **Identical statistical truth, not identical layouts.**<br>- **Shared foundation:** scoring, games, periods, ranks, minimums, approved definitions, xFP version, financials, identity, corrections, missing data, permissions.<br>- **Mobile:** boards and workflows kept; every capability gets a disposition.<br>- **Testing:** independent fixtures, extended.<br>- **Performance:** validated against the real baseline, with no arbitrary targets.<br>- **Privacy:** browser-local saved research, isolated across commissioner franchise switching.<br>- **Visual:** V4 stays the foundation and goes to the consistency review |

## 9. Response: contradictions, feasibility and evidence
1. **ESCALATION: existing-product rights exposure (ST6), for commissioner review.**
   - The live desktop Workbench fetches `pff_separation_2025.json` (the "Route Separation (PFF '25)" column group, commit 0aa57b47) from the public GitHub Pages site. The file sits in this public repository.
   - The source ruling holds PFF-labeled data until rights are confirmed. #1757 item 8 already lists "the status of the existing PFF-labeled files" as Keith's decision.
   - Under ST6 ("no known rights problem kept for parity"; "material exposure requires prompt escalation and containment planning"), this is the case that ruling describes.
   - **Proposed resolution, for Keith:** TEST ENV prepares a containment plan through #1757 (options: stop displaying the column group, stop hosting the file, or confirm rights). Nothing is removed until Keith decides.
   - **Nothing was changed.**
2. **Study correction (ST4: "multiple bye designations").** The R06 frame 3 strip marked every week without an MFL score row as "B".
   - Jahmyr Gibbs showed "B" in Week 6 (Detroit's real bye) **and** Week 14. Week 14 is a week with no MFL score row, not a bye.
   - Corrected: "B" now comes only from the NFL bye week, and "—" means no MFL score row (neither a bye nor a zero). The frame and the private artifact were regenerated.
   - The elite, starter and dud counts were unaffected, because they only count weeks with a score.
   - This is the ST2 rule "missing ≠ bye" in practice, and P47 #35 covers it.
3. **The legacy Workbench shows xFP today.** It fetches `nfl_xfp_2025.json` and `xfp_reliability.json`. Desktop 2.0 withholds xFP until publication approval (ST5), so this is a **withheld** capability, not a removed one; production is unchanged. Its source (ffopportunity, GPL-3.0) was verified in #1757, but display is not approved.
4. **ST2 "production while rostered" and "starting contribution"** need historical roster and lineup records. #1307 notes that 2012–2019 `src_weekly` rows are all status `fa`, so the roster attribution is missing.
   - Franchise-contribution history for those seasons must come from MFL weekly results, which list starters per franchise, or be marked unavailable.
   - This is a feasibility constraint, not a conflict.
5. **ST3's central catalog vs one home per report:** compatible. The catalog is discovery only; each report keeps one canonical implementation. No conflict with #1619, which proposed one data layer.
6. **No other contradiction** with canon, approved decisions or the implementation was found.

## 10. P47: consolidated Statistics acceptance framework (46 checks)
**Classes:**
- **M** = mandatory launch foundation;
- **G** = separately gated (its own approval or dependency);
- **S** = may be staged.

These are acceptance requirements, not completed tests.

**A. Architecture and functionality**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 1 | Evolved Workbench | M | ST1; AR05 §1–2 |
| 2 | Configurable position-specific research | M | ST1; AR05 §8.4 |
| 3 | Shared Compare and profile services | M | R05 PL2, PL4 |
| 4 | Records and Methods | M (Methods) / S (Records beyond verified periods) | ST1, ST2 |
| 5 | Saved research configurations (browser-local) | M | ST1; R05 PL5 privacy |
| 6 | Legacy capability reconciliation | M | §11 |

**B. Historical scoring and reporting periods**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 7 | Regular season, playoffs and full season | M | ST2; R05 PL6 |
| 8 | Games vs weeks | M | ST2 |
| 9 | Equivalent-period comparisons | M | ST2; AR05 §8.2 |
| 10 | Season-specific historical coverage | M | #1307 |
| 11 | Scoring-era metadata | M | MFL rules export |
| 12 | Player production vs franchise contribution | M (definitions) / S (pre-2020 attribution, §9.4) | ST2 |
| 13 | Correction traceability | M | ST2 |

**C. Historical reporting library**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 14 | #1619 inventory reconciliation | M | §12 |
| 15 | Canonical destinations | M | ST3 |
| 16 | Central searchable catalog | G (R10 navigation) | ST3 |
| 17 | Contextual entry points | M | ST3 |
| 18 | Coverage and access controls | M | ST3; R11 commissioner-only |

**D. Performance methodology**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 19 | Approved games-played foundation | M | AR05 §13.2 |
| 20 | All-nine-position validation | M | ST4 |
| 21 | Historical positional demand | G | ST4; #1759 |
| 22 | Four-tier investigation | G | ST4 |
| 23 | Elite and dud thresholds | G | ST4 |
| 24 | Consistency measures (median, SD, percentiles) | M (descriptive) | ST4 |
| 25 | Separate approval before replacing Boom%/Bust% | G | ST4 |

**E. Advanced analytics**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 26 | Authoritative financial inputs | M | ST5; R03 FO model |
| 27 | Descriptive salary efficiency | M | ST5; AR05 §11 |
| 28 | Replacement-level validation | G | #1759 |
| 29 | Winning contribution validation | G | #1759; R04 G4 |
| 30 | Injury Impact investigation | G | ST5 |
| 31 | xFP approval gates | G | #1758 |
| 32 | Composite valuation approval | G | ST5 |

**F. Data quality and source governance**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 33 | Source registry and intended-use permissions | M | #1757 |
| 34 | Availability vs correctness vs rights vs publication | M | ST6 |
| 35 | Legitimate zero vs missing (incl. bye vs no row, §9.2) | M | ST2, ST6 |
| 36 | Position coverage inventory | M | R06 frame 2 |
| 37 | Known defect disposition | M | #1756, #1307 |
| 38 | Current-product source assessment (incl. §9.1) | M | #1757 |
| 39 | Freshness and update transparency | M | ST6 |

**G. Cross-platform and release readiness**

| # | Check | Class | Reconciled with |
|---|---|---|---|
| 40 | Desktop and Mobile parity matrix | M | §11 |
| 41 | Independent correctness fixtures | M | ST7; P40 F2 |
| 42 | Performance and D1 validation | M | ST7; D1 rules |
| 43 | Private research isolation | M | ST7 |
| 44 | Responsive and accessibility | M | R03-7 V6 |
| 45 | Whole-product visual consistency | M | P5 |
| 46 | TEST ENV verification and release approval | M | WORK_OPERATING_SYSTEM |

## 11. Capability reconciliation: legacy Workbench, Mobile Stats, Mobile 2.0
Read from `site/stats_workbench/stats_workbench.html`, `site/m/views/stats.js` and Mobile 2.0 6180ab9d README/DECISIONS (2026-12-17).

| Capability | Legacy desktop | Mobile (site/m) | Mobile 2.0 | Desktop 2.0 | Disposition |
|---|---|---|---|---|---|
| Season player stats (position tabs incl. Flex·O, Flex·IDP; column groups) | `season` view | Players board | Breakdown season stats | Player stats | Preserve / improve |
| Weekly view | `weekly` view | — | Game log | Player stats period "by week" plus heat map | Consolidate |
| Points against | `fpa` | Pts Agst | — | Points against (descriptive) | Preserve |
| ADP | `adp` | ADP | — | ADP: **only cleared sources** (#1757) | Preserve pending rights; not grandfathered |
| Vegas | `vegas` | Vegas | — | Vegas: **source review** (#1757) | Preserve pending rights; not grandfathered |
| Pace | `pace` | Pace | — | Pace (nflverse, attribution) | Preserve |
| Schedule | `schedule` | Sched | Schedule tab (profile) | Schedule | Preserve |
| Drawer By Week / By Season | Yes | — | — | Drawer plus profile Performance | Preserve |
| Compare bar | Yes | — | — | Shared Compare (PL4) | Consolidate |
| Scatter, heat map | Yes | — | — | Value scatter; heat map (AR05 §8.6) | Improve |
| Presets and saved views | Yes | — | — | Presets plus browser-local saved configurations | Improve |
| Percentiles | Yes | — | — | Percentile columns | Consolidate |
| CSV export | Yes | — | — | Export, subject to permissions | Gated (P47 #33) |
| Route Separation (PFF '25) | Yes (public file) | — | — | **Withheld** | Escalated (§9.1) |
| xFP 2025 columns | Yes | — | — | **Withheld** until approval | Gated (#1758) |
| Consistency (Floor, Ceil, Boom%, Bust%) | `/api/player-consistency` | — | — | Descriptive measures; Boom%/Bust% unchanged until the ST4 ruling | Preserve, then replace by ruling |
| PPG rank (half-window minimum) | — | Players board | Ranks | Same rule | Preserve |
| Team › Performance, league comparisons | — | — | Yes | League › Franchises (R04 G5) | Preserve |
| Prospect profiles (`prospect_profile.json`) | Rookie hub | — | — | Rookie Draft profile (zap_score held) | Preserve |

**Withheld in Desktop 2.0:** PFF route separation, xFP, and ADP and Vegas sources not yet cleared.

**Changes to existing products:** **No Mobile or legacy capability is removed or retired by R06.** Production is unchanged.

## 12. #1619 reporting inventory: disposition (ST3)
| #1619 family | Reports | Canonical destination | Remaining R10 dependency |
|---|---|---|---|
| A Contracts and cap | A1 ledger, A2 player contract history, A3 register, A4 commitments, A5 cut history, A6 adjustments, A7 limits, A8 expiring board, A9 corrections log, A10 discrepancies | **A2 → Profile › History.** A3, A4, A6, A7, A8 → Front Office. A1 league ledger and A5 → League › Transactions. A9, A10 → Commissioner (R11) | League ledger navigation |
| B Transactions | B1–B5 | League › Transactions; B5 also via Front Office | R10 |
| C League history | C1–C8 | League › History | R10 |
| D Records | D1–D4 team records | League | R10 |
| D Records | D5–D6 player records | **Statistics › Records** (#1307 coverage) | — |
| D Records | D7 bench burns | League | R10 |
| E Draft and auction | E1, E2, E7 | Rookie Draft | R08 |
| E Draft and auction | E3, E4, E6 | Auctions | R09 |
| E Draft and auction | E5 auction outcomes | Statistics › Value | — |
| F Trades | F1, F2, F4 | League › Transactions | R10 |
| F Trades | F3 production after the trade | Statistics › Value, descriptive, no verdict | — |
| G Analytics | G1–G3, G4 | League › Franchises | R10 |
| G Analytics | G5–G7 value and ROI | Statistics › Value | Gated (#1759) |
| G Analytics | G8 dynasty trends | Gated (valuation) | — |
| G Analytics | G9 xFP | Gated (#1758) | — |
| G Analytics | G10 consistency | Statistics (ST4) | — |
| H Eras | H1, H4, H5 | League | R10 |
| H Eras | H2, H3 | Statistics | — |
| Commissioner-only | (excluded) | R11 | — |

**Catalog:** every report appears in the League › History › Reports catalog, with its canonical home as the link.

## 13. Routing and parking lot
- **P1/P2:** direction resolved by ST3; League details stay open for R10.
- **P47:** registered.
- **Existing trackers reused:**
  - #1307 coverage;
  - #1619 catalog and registry;
  - #1756 defects;
  - #1757 registry extension plus the §9.1 PFF escalation;
  - #1758 xFP;
  - #1759 ST4 and ST5 validation;
  - #1355 financial inputs;
  - P42 and P30 for saved-research sync;
  - P5 for visuals;
  - R10 for owner and franchise history (owner-credited under R10 LG5), Injury Impact and League navigation.
- **Coordination:** TEST ENV coordinates dependencies and release readiness. No new sessions.

## 14. Exact documentation change
**Files:**
- `docs/ups3/gate1b_spec/formal_review/R06_statistics_package.md`;
- `docs/ups3/gate1b_spec/formal_review/00_FORMAL_REVIEW_REGISTER.md`.

The commit is reported on #1739.

## 15. What did not happen
No implementation, production change, deployment, file removal or new session. Draft PR #1754 remains unmerged.

## 16. Closure (2026-12-17)
The Statistics design-requirements review is closed: ST1–ST7 are approved.
- **Acceptance:** P47.
- **Escalation for Keith:** §9.1 (the PFF file).

Nothing is implemented, verified, previewed or released.

**R10 LG5 note (2026-12-18):** League-side records and rivalries credit the owner who earned them, with the team name used that year (owner-centric identity). Player-level research is unchanged. See [R10 §12](R10_league_package.md).

## 17. SV1 final visual rulings (Keith, 2026-12-18): acceptance additions
SV1, SV1-Q1..Q4 and SV1-Q6 are fully approved; SV1-Q5 is deferred (parking lot P62). Record: [P5 §A.13a](P5_consistency_review_package.md). These checks join P47. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| SA1 | Every table states its ranking population and its shown population, and the footer count matches the rows' population (e.g. "of 109 meeting the minimum" vs "158 with an MFL score") | SV1 |
| SA2 | A minimum-game filter is applied to every row it governs; rows below it are hidden with a count, never shown | SV1 |
| SA3 | NFL appearances and MFL scoring weeks are labeled distinctly wherever a game count appears | SV1 |
| SA4 | A restricted source withholds its derived rankings, filters, qualifications and signals, not only its column | SV1, SV1-Q1 |
| SA5 | Player names and key ranks stay visible during horizontal scrolling | SV1 |
| SA6 | Opening and closing a player profile preserves filters, sorting and scroll position | SV1 |
| SA7 | Weekly heat maps and finish strips carry a non-color cue for every state and band | SV1 |
| SA8 | Charts let an owner inspect an individual player and the underlying values, including merged points, with a table alternative | SV1 |
| SA9 | Snap-based measures stay withheld until #1757 clears the source; cleared measures launch independently; once cleared, Statistics, Players and Market read the same data | SV1-Q1 |
| SA10 | Boom% and Bust% keep their current definitions; tiers appear only after formal approval; no new thresholds | SV1-Q2 |
| SA11 | Contract research separates expiring, retention options, tag eligibility, rookie extension eligibility, potential auction entry, confirmed auction eligibility and unverified circumstances, from the Front Office engines; expiring never implies auction-bound | SV1-Q3 |
| SA12 | Contract research filters: contract type, expiration year, salary, remaining years, production, franchise | SV1-Q3 |
| SA13 | Historical records credit the owner at the time, combine an owner's renamed franchises, keep former owners separate, distinguish rostered from started, use one ownership registry, and show owner names only to signed-in members | SV1-Q4 |
| SA14 | One Stat Corrections history (Statistics and Reports Library): original, corrected, source, detection date; classified official scoring correction (independently confirmed), MFL score updated, MFL score added or UPS data correction (shared definition, P5 §A.14c, 2026-12-19); affected rankings, PPG, reports, matchups, standings and playoffs identified; historical corrections only where records exist; minimal marking in primary tables | SV1-Q6; PV1 follow-up |
| SA15 | Waiver eligibility: the existing boundary stands (a fact, plus Market's server answer); no new acquisition workflow until P62 is ruled | SV1-Q5 (deferred) |

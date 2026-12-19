# Area review 05 · Statistics

- **Status:** under review, opened 2026-12-16 after the Players ruling (area review 04 §7–§8).
- **Scope:** Gate 1B documentation only. No implementation, merge or deploy is authorized.

**Keith's direction (2026-12-16):**
- Statistics should become a serious research workspace, not a collection of attractive charts.
- He wants to understand:
  - its analytical capabilities;
  - historical research;
  - position-specific metrics;
  - configurable comparisons.

## 1. What already exists (verified on `main`, 2026-12-16)

| Surface | What it does today |
|---|---|
| **Desktop Stats Workbench** (`site/stats_workbench/stats_workbench.html`) | **Views:** Player Stats, Fantasy Points Against, ADP, Vegas, Pace, Schedule.<br>**Position tabs:** QB, RB, WR, TE, Flex·O, DL (DT/DE), LB, DB (CB/S), Flex·IDP, PK, PN.<br>**Column groups per position:** for example, RB has Usage, Rushing, Receiving, Red Zone, Market Share, Advanced (PFR), Route Separation (PFF '25), Expected Points (xFP '25).<br>**Filters:** multi-season (2011 onward), Team (All, Rostered, FA, a franchise), Scope (Reg / Playoffs / Total / custom weeks).<br>**Tools:** a Compare bar, a drawer with By Week / By Season, sparklines, a scatter, saved views (`localStorage`), and source-freshness and empty-column notes. |
| **Mobile Stats** (`site/m/views/stats.js`) | **Boards:** Players, Pts Agst, ADP, Vegas, Pace, Sched.<br>**Players board:** current season, curated columns, L2/L4 PPG, PPG rank (half-window minimum).<br>**Pts Agst board:** season (2017 onward), position and week range. |
| **Desktop Reports** (`site/reports/player_scoring/`) | Positional rank and percentile; data files for 2024 and 2025. The Historical Archive is a placeholder. |
| **Opponent context** (`worker/src/fpa_engine.js`) | Fantasy points allowed by NFL team and position. Descriptive only (area review 04 §7.2). |

**Conclusion:** Desktop 2.0 Statistics is the Workbench, evolved. It is not a new tool. Anything that adds a second stats table or a second Compare is duplication.

## 2. Keep, change, add

**Keep**
- position tabs with sub-positions;
- per-position column groups;
- multi-season selection;
- franchise and free-agent filters;
- the Compare bar;
- the drill-down drawer;
- saved views;
- source-freshness and empty-column notes;
- the six existing views.

**Change**

1. **Scope labels.**
   - The Workbench hard-codes "MFL Reg (wks 1-14) / Playoffs (15-17) / Total (1-17)" and defaults to **Total**.
   - UPS playoff weeks were 14–16 through 2020 and 15–17 since (`fpa_engine.js`), so the labels are wrong for 2020 and earlier.
   - Recommendation: derive the scope from each season's `lastRegularSeasonWeek`, and default to **UPS regular season**.
2. **Ranks.** One rule everywhere: competition rank with a visible T. Two named ranks, Points rank and PPG rank, with the minimum shown (area review 04 §8.3).
3. **Unavailable data.**
   - One indicator per column header plus one note, never repeated per row.
   - The Workbench's existing empty-column note is the right mechanism; extend it with:
     - **held** (a known repair pending);
     - **not stored** (in the source but not loaded);
     - **source under review**.
4. **Tackles.**
   - The leaderboard's `def_tackles_total` is solo only.
   - Label it, or compute MFL's TK (solo + with-assist).

**Add**
1. **Trends.** Season-over-season change on identical week windows, with the usage that explains it.
2. **Value.** Production against salary, with the population and medians stated.
3. **Weekly-state heat map.** Separate marks for scored, played-zero, bye and no-stat-line weeks.
4. **Methods.** One page explaining every definition, source and freshness.
5. **The profile's Performance tab,** shared with Players.

## 3. Analytical rules (proposed)

| Rule | Proposal |
|---|---|
| Period | Every table and chart states the season, the weeks, and whether UPS playoff weeks are included |
| Population | Every view states who is included and how many, e.g. "94 receivers on UPS rosters with 7+ games; 55 not on a roster excluded" |
| Minimum games | Half the weeks in the window, rounded up (Mobile 2.0's rule). Shown in the filter |
| Games | MFL score rows (0.0 included), which the games-played investigation (draft PR #1755) found match NFL snap participation for 99.4%+ of played weeks; "Weeks with an MFL score" where it can't be checked (before 2012, unmapped IDs). The study's stat-line count undercounts and is superseded. Final rule awaits Keith's decision on the report |
| Missing vs zero vs bye | Four distinct marks: scored, played for 0 or less, team bye, no stat line |
| Free agents in salary views | Excluded, with the count stated; a $0 salary is not meaningful for value questions |
| Scales | Comparable charts share one scale; weeks align across players |
| Eras | From the canon's era table (Superflex 2022 onward; TE premium 2025 onward); a cross-era view labels each season rather than blocking it |
| Descriptive vs predictive | Points allowed, ranks and trends are described facts. No "easy/hard" matchup labels; xFP stays Not available until approved |
| Leaders | "Highest" marks a factual leader. "Lowest" is a fact, never "best". Salary is never colored as a grade |

## 4. Source provenance (for a decision before Desktop 2.0 shows these groups)

Several Workbench groups are labeled by source:
- "Advanced (PFR)": pressures, drops, broken tackles, coverage allowed, missed tackles;
- "Route Separation (PFF '25)": `site/stats_workbench/pff_separation_2025.json`;
- snap counts, which nflverse compiles from Pro Football Reference.

The standing rule forbids AI tools from reading PFR or Sports Reference pages. Whether the league may *display* PFR-compiled or PFF-labeled data received through nflverse or another file is a separate question. I have not decided it.

**Recommendation:** list each such column with its source and terms in Methods, and hold PFF-labeled data from Desktop 2.0 until its terms are confirmed. The games-played investigation raises the same question for snap counts.

## 5. Visual study (private, seven frames, Dark and Light)

1. **Player stats, RBs.**
   - Points rank and PPG rank, 7+ games, ties shown as T.
   - Usage, rushing and receiving groups.
   - Compare bar with two players; ☆ tags.
   - Snaps column explained once.
2. **DL columns.**
   - Position-specific set with DT/DE sub-tabs.
   - Column menu: default / optional / held / not stored.
   - Pressures and safeties explained once.
3. **Profile Performance tab (Bijan Robinson).**
   - Four splits: season, last four games played, NFL weeks 11–14, and 2025's same weeks.
   - Usage by week on a fixed scale.
   - xFP row; game-by-game box score.
4. **Value.**
   - WR PPG against 2026 salary: labeled axes and ticks, numeric medians ($5K, 9.9 PPG), counts by median.
   - 94 rostered receivers with 7+ games; 55 free agents excluded.
5. **Weekly heat map.**
   - Top 14 WRs with numeric bands.
   - Zay Flowers' Week 8 (stat line, 0.0 points) shows the played-zero mark.
   - 340 such games across QB/RB/WR/TE in weeks 1–14.
6. **Trends.**
   - 2025 → 2026 on weeks 1–14 for both seasons: 232 RB/WR/TE with 7+ games in each.
   - Risers and fallers with targets, carries and target share.
7. **Compare.**
   - Four receivers, with production, receiver usage, mini charts on one scale, and a contract block.
   - Contract labels: 2026 salary, 2027, remaining salary, TCV as recorded with what it includes, guarantee = 75% of TCV, cost to release from the drop preview.

**Data:**
- 2026 and 2025 MFL weekly scores (weeks 1–14);
- the nflverse weekly player files (2025 and 2026; 2026 downloaded 2026-12-15, 2025 on 2026-12-16);
- MFL rosters and contracts.

Nothing is illustrative except headshots.

## 6. Open questions

1. **Games-played definition:** reported in draft PR #1755; Keith's A/B decision pending.
2. **Source provenance for PFR-compiled and PFF-labeled columns (§4).**
3. **Default scope:** UPS regular season (recommended) or Total.
4. **Watchlist storage:** area review 04 §8.6; separate decision.

## 7. Status

- Statistics review opened 2026-12-16; ruling recorded in §8.
- Gate 1B remains under review. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized. PR #1754 stays unmerged.

---

## 8. Review rulings and refinements · 2026-12-16 (second review, of commit `cb553bbf`)

**Ruling (Keith):** Statistics is accepted as the working functional and visual foundation, subject to targeted refinements. Gate 1B remains under review. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized. #1754 stays unmerged.

The revised private study (eight frames) applies every item below. Its data was rebuilt with three corrections:

- **Games** are now weeks with an MFL score, 0.0 included, following the games-played investigation (draft PR #1755). The earlier study counted weeks with an nflverse stat line.
- **nflverse stats join by NFL player ID** through the repo's accepted ID map, not by name. The name join had dropped David Bailey (153 points, the top DL), because nflverse groups him as LB while MFL lists him as DE.
- **Ranks use exact values** (below).

### 8.1 Ranking (approved: competition ranking for genuine ties)

The earlier DL frame ranked PPG values *rounded to one decimal*, which produced false ties. Keith's check was right for what that frame showed: 11.2500, 11.1538, 11.1154 and 11.0769 are not ties. The rebuilt data also changes one input: Will Anderson has 13 MFL score weeks, not 12. He played one week with no stat line and 0.0 points, so he is 135 ÷ 13 = 10.3846.

| Rule | Decision / proposal |
|---|---|
| Rank value | Exact. Points are compared as exact hundredths and PPG as the exact fraction points ÷ games. Nothing is rounded before ranking |
| Ties | Competition ranking (1, 2, T-3, T-3, 5), only for exact equality. Two values that display alike (e.g., 11.1) keep separate ranks. In the rebuilt 2026 DL data there are two genuine exact ties (T-17, T-29) |
| Display rounding | Points, PPG, averages: one decimal, **half up** on the exact value. Percentages: one decimal (tables) or whole (compact cells). Money: $K as recorded. Hovering shows the exact value and its inputs (e.g., "145.0 ÷ 13 = 11.1538") |
| Two ranks | **Points rank** (everyone at the position with an MFL score in the selected weeks) and **PPG rank** (only those meeting the minimum) |
| Minimum | Default: half the weeks in the selected period, rounded up (7 for weeks 1–14). Configurable, always recalculated for the selected period, shown in the filter. Revisit after the games-played ruling (PR #1755) |
| Scope | Ranks are **position-wide for the selected period and scoring rules**. Filters that only hide rows (rostered, a franchise, search) never re-rank. A separate "rank in this view" is not proposed |

### 8.2 Default period (approved: UPS regular season)

- Supported periods: UPS regular season (default), UPS postseason, combined UPS season, custom week ranges, multiple seasons, and the same week range across seasons.
- **Season boundaries come from records**, never fixed numbers in the page. `fpa_engine.js` already carries the boundary: regular season through Week 13 through 2020, through Week 14 since. The Workbench's hard-coded "Reg 1-14 / Playoffs 15-17" labels are a defect to fix in the redesign.
- **"Same scoring rules" is verified, not assumed from an era.** The MFL scoring settings (read-only `TYPE=rules` export, read 2026-12-16) for 2025 and 2026 are identical: 770 position-rules each, no difference. 2024 → 2025 differs in many rules (TE premium plus the canon's recorded 2025 cleanup). A comparison spanning seasons states either "same scoring rules" or "scoring changed: …" from this check. A sharing Superflex or TE-premium era is not enough.

### 8.3 Player Performance (the benchmark made visible)

- Every split card now shows a **Top 24** column.
  - It is the mean of the 24 running backs ranked 1–24 by PPG (7+ games) over the selected weeks, the player himself included.
  - In "Last 4 games played" each benchmark player uses his own last four games; in "Weeks 11–14", his games in those weeks.
  - The usage chart draws the benchmark (18.9 carries + targets per game) as a dashed line.
- Selector options: top 12 / 24 / 36 at the position, all rostered at the position, or the player's previous season.
- Fantasy production (UPS points), NFL box-score statistics and opportunity (carries, targets, snap share) stay separate rows.
- The game log shows offensive snap share per game and names non-game weeks ("Bye week").
- Games are labeled provisional until the games-played ruling. xFP and Over Expectations stay Not Available.

### 8.4 Research journeys: one configurable table

Each owner question is answered by the existing Player stats table with a saved view (position, players, period, columns). No question gets its own page. Tags: **NOW** = in the Workbench today; **DATA READY** = stored or downloadable, needs building; **NEW** = new calculation.

| Owner question | How it is answered | Status |
|---|---|---|
| Recent IDP waiver candidates by usage and production | LB · not on a roster · period "last 4 NFL weeks vs season" · columns G, period PPG, season PPG, defensive snap % (period/season), tackles/G (solo + assisted), top-24 weekly finishes | Table, custom weeks, tackles: NOW. Side-by-side period vs season and snap %: DATA READY. Weekly finish: NEW |
| Punters, last six weeks vs season | P · period "last 6 NFL weeks vs season" · PPG, punts/G, gross avg, **official net** avg, inside-20 % | Gross: NOW. Official net (gross − returns − 20 × touchbacks) from play-by-play: NEW, replacing today's net |
| WR production change with targets and target share | Trends · "weeks 11–14 vs weeks 1–10" (within a season) or "same weeks, two seasons" | Target share: NOW (Market share group). Trends view: NEW |
| Consistency | WR · "+ Consistency" columns: top-12 / top-24 weeks, median weekly finish, weeks under 10, low/high | NEW (weekly positional finish computed from MFL weekly scores) |
| One player across seasons | Profile Performance (season selector) and the Workbench drawer's By Season | NOW (drawer); profile tab NEW |
| Production against contract cost | Value view, then Compare | NEW, using the financial measures in §8.5 |

Rolling periods, positional percentiles (the Desktop Reports page has them today), weekly finish frequency, usage change and distributions (low/high, weeks under a threshold) are all **columns or periods on the same table**, not separate tools.

### 8.5 Salary and production

The X axis names exactly one money measure. These are never interchanged:

| Measure | Definition (canon) | Source |
|---|---|---|
| Contract salary (a season) | The contract's amount for that season | MFL salaries / roster contract years |
| Counted cap (a season) | League cap math: injured reserve at half, taxi at $0 (canon §6, trade cap rule) | Shared `cap_math` module. For 2026 WRs with 7+ games it differs from contract salary for 26 of 96 |
| AAV, as recorded | Set at signing or extension; never recomputed. Live tokens can be unreliable (e.g., a re-based restructure's AAV ≠ TCV ÷ years) | Contract record |
| Remaining salary | This season and later contract years | Contract years |
| Remaining guaranteed exposure / cost to release | Only the server drop preview (`computeDropPenalty`) | Server; shown only where validated |

- **History uses history.** A past season uses that season's salary and owner from the snapshot of the time, never today's.
- **Overlaps.** Points closer than 6 px merge into one numbered dot. Clicking it lists the players with exact values; dots are never nudged off their true position.
- Population, medians and "descriptive, not a grade" stay on the page.

### 8.6 Heat maps and Trends

| State | Mark | Evidence |
|---|---|---|
| Positive points | Banded fill | MFL score |
| Played, 0 points (with a stat line) | Solid red outline | MFL row + NFL stat line |
| Played, no stat recorded, 0 points | Dotted red outline | MFL row + NFL game-book snaps, no stat line |
| Played, negative | Red fill | MFL score < 0 |
| Did not play: inactive, reserve/IR, active without a snap, practice squad | Hatched, labeled INA / IR / DNP / PS | NFL weekly roster status |
| Team bye | Dashed | NFL schedule |
| Missing or uncertain (no NFL ID match, MFL row without a snap) | "?" | Reconciliation |

- The cell metric is configurable: UPS points, weekly positional finish, targets, target share, offensive snap %.
- Cells show rounded values; inspection shows the exact score with the box score and snaps.
- Trends defaults to **recent weeks vs earlier weeks in the same season** (e.g., weeks 11–14 vs 1–10, minimum 3 and 5 games, shown). Same-weeks-two-seasons and any-two-ranges remain.

### 8.7 Existing Workbench views (preserved; how they fit)

| View | Kept as | Integration |
|---|---|---|
| Points against | A view, unchanged in function | Same season/weeks/position controls. Descriptive only; feeds the profile's Schedule tab and Game Day matchup context. No "easy/hard" grades |
| ADP | A view | Each source named on the column (see §9: several sources' display rights are unclear). Best-ball ADP history is labeled as such |
| Vegas | A view | Shown as context with its source line. The nfldata lines' origin and terms are open (§9) |
| Pace | A view | nflverse play-by-play (verified, attribution) |
| Schedule | A view | Strength of schedule from Points against, same period rules |
| Methods | New view | Every definition, source, license/attribution line and freshness in one place |

### 8.8 Data availability: held and missing metrics

| Metric | Source availability | In the database | Validation | Dependency |
|---|---|---|---|---|
| Pressures | PFR advanced stats via nflverse, 2018+ | `nfl_player_weekly.def_pressures` | Holiday-game stubs store a sack as the whole pressure total (20 player-games, 2026 Week 12) | The repair in `docs/pfr_repair_plan_2026-12-09/` (#1709), plus the provenance decision (#1757) |
| Missed tackles | Same | `def_missed_tackles` | Same stub defect | Same |
| Routes | Proxy from play-by-play participation (NGS 2016–2022, FTN 2023+) | `nfl_player_routes_weekly`, 2016–2025 | Weekly sums match season totals (`validate_routes_weekly.py`) | No in-season data (FTN publishes after the postseason); FTN share-alike |
| Safeties | nflverse weekly player stats (`def_safeties`) | Not stored | n/a | An `_ext` column (the weekly table is at D1's 100-column limit) |
| Blocked kicks | nflverse weekly player stats (`def_punt_blocks`, `def_fg_blocks`, `def_pat_blocks`) | Not stored | n/a | Same (the columns are in nflverse's weekly player file, so no play-by-play parsing is needed) |

No unavailable metric is shown as 0. Each has one explanation in its column header. This review does not expand into the production fixes; those are tracked in #1709, #1756 and #1757.

## 9. Data-source register (summary; decision record #1757)

**Keith's ruling:**
- The restriction on direct AI access to Sports Reference and PFR stays.
- PFR-compiled data distributed through nflverse may be considered once its provenance and permitted uses are verified.
- PFF-labeled data is held until its rights are confirmed.
- No existing production functionality changes as part of this decision.

| Dataset | Original → distribution | License / terms | Owner display | Attribution | Coverage |
|---|---|---|---|---|---|
| Box scores, play-by-play, red zone, EPA, pace | NFL game data → nflverse | CC-BY-4.0, plus nflverse's note that NFL data stays its owners' | Verified with attribution | "Data: nflverse (CC-BY 4.0)" | 2011+ (EPA, pace 2014+) |
| Snap counts now stored | PFR → nflverse `snap_counts` | PFR terms decide; AI can't read them | Unclear | If kept: "…compiled by Pro Football Reference" | 2013–2025 in D1; 2026 weekly |
| Gamebook snap counts | NFL game books → nflverse `snap_counts_new` | CC-BY-4.0 + NFL terms caveat | Unclear | "…from NFL game books" | 2012–2026 (not stored) |
| PFR advanced stats | PFR → nflverse `pfr_advstats` | As PFR | Unclear | As PFR | 2018+ |
| Route Separation ("PFF '25") | PFF | PFF terms | **Held** (ruling) | n/a | 2025 |
| xFP | ffopportunity (ffverse) | GPL-3.0 | Verified (not approved for display; held as a metric) | "ffopportunity (ffverse) via nflverse" | 2025 |
| Routes 2023+, FTN charting | FTN → nflverse | CC-BY-SA 4.0 | Verified, with attribution and share-alike | "FTN Data via nflverse" | 2022/2023+ |
| Routes 2016–2022, Next Gen Stats | NFL NGS → nflverse | NFL terms caveat | Unclear | "NFL Next Gen Stats via nflverse" | 2016+ |
| Betting lines | Unknown → nfldata `games.csv` | No license file | Unclear | Unknown | 2011+ |
| ADP / values | FantasyCalc, KTC, DynastyProcess (FantasyPros), FFC, Sleeper (RotoWire), FantasyPros, MFL | Mixed | FFC and MFL verified; others unclear; Sleeper/RotoWire leans not permitted | FFC requests credit | Live |

Open questions are listed in #1757. None of this changes existing production behavior.

## 10. Status

- Statistics is accepted as the working foundation, with the refinements above applied in the revised private study.
- Open items:
  - games-played ruling (PR #1755);
  - source provenance (#1757);
  - profile defects (#1756, outside Desktop 2.0).

## 11. Third review · 2026-12-16 (Statistics V2 accepted; Movers)

**Ruling (Keith):**
- The Statistics V2 visual direction is accepted as a working foundation, subject to refinements.
- Expand "biggest risers and fallers" beyond fantasy points: emerging opportunities, waiver-wire candidates, changing roles, contract escalation, expiring contracts and potential offseason auction targets.
- Build on the saved research views (frame 8); no unnecessary new pages.
- Points per $1,000 stays a descriptive statistic, never a primary measure of player value.
- The advanced-analytics investigations run in separate sessions and do not delay Desktop 2.0.

### 11.1 Movers: one table, several saved lenses

Movers lives in the Trends view. It is **one table** (players, two periods, the same columns), and each owner question is a saved lens that changes the sort, filter and visible columns. The lenses sit in the same saved-views list as the research journeys (§8.4), and an owner can save their own.

| Lens | Question | Definition (study) | Data |
|---|---|---|---|
| Points | Who scores more or less lately? | Change in PPG, recent weeks vs earlier weeks (§8.6) | MFL weekly scores |
| Opportunity | Who gets more of the ball before the points follow? | Change in carries + targets per game; snap % and target share beside it | nflverse box scores; game-book snaps (source review open, #1757) |
| Role change | Whose role moved? | Largest change in offensive snap share, among players reaching 40%+ in either period, up or down | Game-book snaps |
| Waiver candidates | Who is rising and available? | Not on a UPS roster; at least 3 opportunities a game recently; opportunity up 1+ a game or snap share up 15+ points | Same, plus rosters |
| Contract escalation | Whose cost jumps next season? | Next season's salary at least $5K above this season's, read from each contract's recorded years | MFL contract years. 299 of 486 rostered contracts list their years; the rest are not inferred |
| Final year and auction path | Who might reach the next auction? | Contracts ending after this season, with what the league rules say happens next | Contracts + canon |

**Weeks:** the study uses weeks 11–14 vs weeks 1–10, 2026, with minimums of 3 recent and 4 earlier games, all shown.
- 314 RB/WR/TE qualify.
- The waiver lens returns 5 players.
- 23 rostered players have a $5K+ escalation.
- 78 veteran and 26 rookie contracts end after 2026.

### 11.2 Challenges and refinements

1. **"Potential offseason auction targets" can't be certain in December.**
   - Tags, extensions and rookie extensions happen before the auction, so a final-year player only *may* reach it.
   - The lens labels each player by rule:
     - "by rule": a tagged player can't be extended and goes to the next Free Agent Auction (canon).
     - "possible": a veteran who may still be extended or tagged.
     - "rookie contract": the extension window first, otherwise the Expired Rookie Auction.
   - Only MFL's auction pool confirms eligibility. The lens never calls a player "available".
2. **Contract escalation must not infer missing years.** Where a contract lists no year-by-year salaries, the lens leaves the player out and says how many it left out. It does not divide TCV by years or guess. The authoritative source is the contract record the Front Office already uses.
3. **Points per $1K**
   - Shown as a greyed, labeled "descriptive" column. It is never the default sort and never the headline.
   - Its note says what it ignores: contract length, guarantees, position scarcity and replacement cost.
   - The Value view keeps medians and population definitions (§8.5) and draws no value line.
4. **No new pages.** The Movers lenses, the research journeys, and Market's saved views ("Best recent free agents", "Rising opportunity") are entries in one saved-views list. Market › Free Agents opens the same table with the Waiver lens.
5. **Not built here:** xFP, route-based usage and advanced analytics. Their investigations run separately, and Movers ships without them.

The private study adds frame 9 (Dark: Opportunity, Waiver candidates and Role change, with the saved-views list) and frame 10 (Light: Contract escalation, then Final year and auction path).

## 12. Fourth review · 2026-12-16 (Movers accepted as the working functional direction)

**Ruling (Keith):**
- The six saved research views are approved as a working direction: fantasy production, opportunity, role change, waiver candidates, contract escalation, and final year and auction path.
- They stay configurable views inside Statistics, not separate pages.
- Opportunity and role must be position-specific.
- Separate:
  - sustained change;
  - temporary injury replacement;
  - small samples;
  - usage vs efficiency;
  - opportunity without production.
- Periods are configurable.
- Reconcile the 187 contracts left out of escalation.
- Points per $1K stays optional and descriptive.
- xFP, Player Value and Competitive Impact, and Franchise Identity are separate sessions and are not dependencies.

### 12.1 Opportunity and role by position (validated measures only)

| Position | Opportunity | Role | Not used, and why |
|---|---|---|---|
| QB | Pass attempts + sacks taken + carries per game | Offensive snap % | Designed runs vs scrambles (play-by-play only) |
| RB | Carries + targets per game | Offensive snap % | Routes (no in-season source); xFP (separate session) |
| WR, TE | Targets per game; target share and air-yards share beside it | Offensive snap % | Routes and route participation (published after the season) |
| DL, LB, DB | Defensive snaps per game | Defensive snap % | Pass-rush snaps and coverage targets (PFR-compiled: provenance open, not stored) |
| K | Field-goal + extra-point attempts per game | — | — |
| P | Punts per game | — | — |

**Sources:**
- nflverse weekly player stats (CC-BY-4.0): attempts, sacks, carries, targets, shares, kicks.
- NFL game-book snaps via nflverse: provenance under review (#1757).
- nflverse play-by-play: punts.

For kickers and punters a rise reflects the team's offense, so it is shown as context, not as a role change.

### 12.2 "Why it moved" (each a stated rule, shown on the row)

| Label | Rule |
|---|---|
| Sustained | Snap share at least 10 points above the comparison average in **every** recent game, with no teammate absence and no small sample |
| Teammate out | A teammate at the same position played 60%+ of snaps in the comparison period, and in the recent weeks the player played he was **inactive or on reserve** (NFL weekly roster status). Possibly temporary; not a certainty |
| Small sample | Fewer than 3 recent or 4 comparison games. Hidden by default, with the count shown |
| Points change: mostly usage / mostly efficiency | The PPG change is split into more opportunities (Δ opportunity × earlier points per opportunity) and more points per opportunity. Shown when PPG moved 1+ |
| More use, not more points | Opportunity up 20%+ while PPG rose 0.5 or less |

**Counts, weeks 11–14 vs 1–10, 2026:**

| Position | Players compared | Teammate out | Sustained | Small sample | More use, not more points |
|---|---|---|---|---|---|
| QB | 43 | 8 | 2 | 19 | 3 |
| RB | 121 | 10 | 2 | 33 | 7 |
| WR | 182 | 73 | 4 | 54 | 14 |
| TE | 116 | 16 | 7 | 18 | 8 |
| DL | 309 | 96 | 2 | 66 | 35 |
| LB | 167 | 66 | 3 | 31 | 21 |
| DB | 320 | 165 | 9 | 78 | 29 |
| K | 32 | 0 | 0 | 3 | 1 |
| P | 31 | 0 | 1 | 2 | 4 |

"Teammate out" is common at WR and in the secondary, where rooms rotate. It is a prompt to look, not a verdict.

**Periods:**
- Recent and comparison ranges are owner-set.
- Presets: last 3, 4 or 6 NFL weeks vs the rest of the season; the same weeks last season.
- The minimums are shown and editable.

### 12.3 Waiver candidates: actionable, not automatic

The view separates:

1. **Not on a UPS roster.** A fact from rosters.
2. **Can be acquired by you.** The server's answer for your team (window, availability and the dropped-player lock), shown as Bid, Add, Locked, Restricted or Unavailable. Not being on a roster never means "acquirable".
3. **Restricted.** For example the ERA (Expired Rookie Auction) retention rule on your drop, or the MYM (Mid-Year Multi) cooldown after you dropped him. Each is named.
4. **Rising.** Opportunity up 25%+, with a floor: RB/WR/TE 3+ a game, IDP 50%+ of defensive snaps.
5. **Multi-year path.** An in-season pickup can be converted by MYM within 14 days to 2–3 years at the same salary. Each team gets at most 4 a season (canon C3), and the remaining count comes from the server. For an NFL rookie (from MFL's draft year), MYM keeps the rookie path.
6. **Possibly temporary.**
   - "Teammate out": the injury-replacement rule above.
   - "On NFL IR".
   - "Small sample".

"Open in Market" opens Free Agents with the player selected. Nothing is submitted from Statistics.

### 12.4 Contract reconciliation (all 486 rostered contracts)

The study's first parser read only year lists written with a "K" ("Y1-5K"). Re-read with the league's own contract parser (`worker/src/contract_classification.js`, the one Front Office and the Trade War Room use):

| Category | Contracts | Escalation |
|---|---|---|
| One-year contracts (CL 1, including tags and one-year extensions) | 169 | Not applicable: no next season |
| Final year of a multi-year contract | 68 | Not applicable: expires |
| Same salary next season (schedule) | 212 | None. 24 include a rookie team-option year, shown as an option and never as salary |
| Salary changes next season (schedule) | 37 | 27 up, 10 down |
| Unresolved or malformed | **0** | — |

**What the 187 left out of the earlier count were:**
- 165 one-year contracts;
- 18 final-year contracts;
- 4 schedules written without "K" ("Y1-5, Y2-5, Y3-14"). This was the study parser's miss, not missing data. 3 of the 4 change salary.

Nothing had to be inferred. The escalation view now shows:
- this season's salary, next season's salary and the change;
- % change, only when this season's salary is $5K or more;
- years left, including this season;
- the contract type.

Rookie options appear as option years.

**Auction path keeps two columns:**
- **"Decided by rule"**: only a tagged player, who goes to the next Free Agent Auction.
- **"Conditional"**: may be extended or tagged first.

Neither column is auction eligibility.

### 12.5 Games played: coverage and quantified impact (2026, weeks 1–14)

Keith's preference remains verified NFL participation. The comparison below is MFL score weeks vs NFL game-book participation: any offensive, defensive or special-teams snap.

| Position | Both agree | Of which special teams only | MFL week, no snap | Snap, no MFL week | MFL weeks without an NFL ID match |
|---|---|---|---|---|---|
| QB | 502 | 3 | 1 | 0 | 0 |
| RB | 1,350 | 159 | 0 | 2 | 4 |
| WR | 2,133 | 128 | 0 | 6 | 0 |
| TE | 1,471 | 82 | 0 | 8 | 0 |
| DL | 3,733 | 76 | 0 | 18 | 14 |
| LB | 2,009 | 575 | 0 | 4 | 0 |
| DB | 3,699 | 728 | 0 | 20 | 0 |
| K | 422 | 420 | 0 | 0 | 0 |
| P | 415 | 414 | 0 | 1 | 0 |

**Coverage**
- The game books cover **every team-game** in weeks 1–14. Teams with snap data match the schedule each week.
- 15,734 player-weeks agree, including 2,585 special-teams-only weeks (kickers and punters are almost all special teams).
- 1 MFL week has no snap: Week 1, a 0.0 row.
- 59 snap weeks have no MFL row (34 with offensive or defensive snaps, 25 special-teams only).
- 18 MFL row-weeks can't be checked because the player has no NFL ID match.
- Agreement is 99.6%.

**Impact of a snap-based correction on rankings**
- Top 24 at every position: **no change**.
- QB, RB, WR, LB, K, P: no change at any rank.
- TE: 3 rank changes deeper in the list.
- DL: 63 rank changes, mostly one-place shifts below the top 24. 5 players cross the 7-game minimum.
- DB: 124 rank changes and 5 crossings, same pattern.

**Reliability**
- The correction works across offense, defense and special teams, including kickers and punters.
- Its source, NFL game books via nflverse, is in the open provenance review (#1757).
- Why MFL omits a row for 59 snap weeks is not yet known.
- Only 2026 was checked.

**Label until ruled:** "MFL score weeks". It is never called verified participation. The decision (A: MFL score weeks with a game-book audit; B: snap-based count) is presented with this table and PR #1755.

## 13. Fifth review · 2026-12-16 (Statistics V4 accepted as a working foundation)

**Ruling (Keith):**
- The position-specific opportunity measures, configurable periods, waiver research and contract escalation views are accepted as working directions.
- Statistics refinements are recorded here. No further full visual revision is commissioned now.

### 13.1 Signals, not causes (wording rule for Movers and waiver research)

Movers shows what changed and what happened around it. It never states why.

| Category | Means | Wording on screen |
|---|---|---|
| **Observed role change** | A measured change in snap share or opportunity between the two periods | "Snap share 41% → 72%" (the fact only) |
| **Possible contributing circumstance** | Something that happened at the same time, for example a same-position teammate was inactive or on reserve in those weeks | "Teammate out in 3 of these 4 weeks (possible factor)". Never "because" or "replacing" |
| **Sustained vs temporary** | "Sustained" is a description of the pattern so far: the change held in every recent game and no circumstance was found. It is not a prediction. "Possibly temporary" means a circumstance was found | "Held in every recent game" / "Possibly temporary" |
| **Insufficient sample** | Fewer than 3 recent or 4 comparison games | "Too few games to judge" |
| **Unknown cause** | A change with no circumstance found. This is the default | No cause shown. Help text: "We don't know why. Check news and the depth chart" |

The labels in study frames 9–12 ("Teammate out", "Sustained") are renamed in the build to the wording above. The detection rules in §12.2 are unchanged.

### 13.2 Games played: ruling and the documentation Keith asked for

**Ruling (methodological direction, not authorization to change any production calculation):**
- **Interim, Option A:** count weeks with an MFL score row and label them accurately ("MFL score weeks") while the game-book source review (#1757) is open.
- **Long-term standard, Option B:** count verified NFL participation (one or more offensive, defensive or special-teams snaps).
- B comes back for implementation approval once source permission and historical coverage are established. The final method is coordinated with the xFP session.

**Source of the figures:**
- The games-played investigation, draft PR #1755 (`docs/data_investigations/games_played_2026-12-16.md`).
- Its cached files, re-run here per UPS position group with exact-value competition ranks (this area's rank rule).
- Read-only throughout: no D1, no MFL writes.

#### Denominator behind "99.6%"

- The unit is a **player-week in which an ID-matched MFL player took at least one NFL snap** (game-book file, `snap_counts_new_<season>`, keyed by NFL ID).
- 2026 weeks 1–14: 15,798 such player-weeks. 15,734 have an MFL row (99.6%) and 64 do not.
- Separately, 1 MFL row has no snap.
- Not in the denominator:
  - weeks with neither a row nor a snap (byes, inactive, reserve, practice squad);
  - 18 MFL rows (3 players) with no accepted NFL ID.
- My earlier per-position table (§12.5) summed to 59 of the 64 and used a different position grouping. The figures below supersede it.

| Season | Played player-weeks | With an MFL row | Without (missed by MFL) | MFL row, no snap (extra) | Unmatched IDs |
|---|---|---|---|---|---|
| 2026 (wk 1–14) | 15,798 | 15,734 (99.6%) | 64 | 1 | 18 rows, 3 players |
| 2025 (wk 1–17) | 19,444 | 19,350 (99.5%) | 94 | 6 (2 with other evidence) | 0 |
| 2019 (wk 1–16) | 17,693 | 17,606 (99.5%) | 87 | 2 | 11 rows, 1 player |
| 2014 (wk 1–16) | 17,476 | 17,380 (99.5%) | 96 | 14 | 53 rows, 10 players |

#### False positives and false negatives (participation is the reference)

**False positives** (an MFL week counted as a game, but no snap):
- 2026: 1 (Joe Flacco, week 1, 0.0).
- 2025: 6. Of these, 1 is a 1.5-point practice-squad row with no NFL evidence, and 2 have non-snap evidence (a penalty, play-by-play presence).

**False negatives** (played, no MFL row):
- 64 in 2026 and 94 in 2025: mostly fringe special-teams and rotational players.
- 23 of the 2026 cases were practice-squad elevations around that week. The cause at MFL is a hypothesis, not verified.
- 9 of the 2026 cases carry stats UPS may score (for example a sack, tackles). That is a possible MFL scoring gap: flagged, not acted on.

**Kickers and punters:** every K and P week with a row is participation.

#### Position by position (exact-value competition ranks, UPS position groups)

| Position | 2026: players whose games change | Displayed PPG changes | Largest PPG change | Rank changes (of ranked) | Top-24 changes | Cross the minimum | Moves of 3+ places | 2025: rank changes / cross minimum |
|---|---|---|---|---|---|---|---|---|
| QB | 1 | 1 | 0.09 | 0 of 31 | 0 | 0 | 0 | 0 / 0 |
| RB | 2 | 2 | 0.22 | 0 of 109 | 0 | 0 | 0 | 0 / 0 |
| WR | 4 | 3 | 1.27 | 0 of 169 | 0 | 0 | 0 | 8 / 0 |
| TE | 4 | 2 | 1.73 | 3 of 114 | 0 | 0 | 0 | 6 / 1 |
| DL | 14 | 11 | 0.94 | 115 of 292 | 0 | 4 | 20 | 74 / 2 |
| LB | 4 | 2 | 0.75 | 0 of 161 | 0 | 0 | 0 | 37 / 1 |
| DB | 15 | 11 | 1.37 | 129 of 294 | 0 | 5 | 10 | 59 / 0 |
| K | 0 | 0 | — | 0 of 32 | 0 | 0 | 0 | 0 / 0 |
| P | 1 | 1 | 1.08 | 0 of 32 | 0 | 0 | 0 | 0 / 0 |

- Minimum: 7 games in 2026, 9 in 2025.
- "Cross the minimum": players who reach the rank minimum only under participation. No player leaves.
- 2025's largest single PPG change is 6.0, a DL with 1 → 3 games (9.0 → 3.0 PPG).

#### What this means

- **No top-24 change in either season.** This does **not** mean no impact. The effect sits on lower-ranked and unrostered players, mostly DL and DB.
  - In 2026, 44 of the 45 players whose counts change are not on a UPS roster.
  - Most rank changes below the top 24 are one-place shifts, caused by a handful of players newly crossing the minimum.
- **PPG, not just rank, changes for fringe players.** For example, a TE moves from 3.5 to 1.7 PPG (3 → 6 games), a DB from 5.5 to 4.1.
- **Waiver research is where it matters most.** Waiver candidates are by definition unrostered, and that is where the count differences concentrate. Under A, a fringe player's PPG can be overstated because MFL missed weeks he played for no points. The waiver view therefore:
  - shows "MFL score weeks";
  - prefers opportunity and snap share (already game-book based for IDP) over PPG for fringe players;
  - flags small samples.
- **The window definition matters more than the games definition.** "Last 4 NFL weeks" and "last 4 games played" give different PPGs for 196 of 461 rostered players in 2026 (36 by 3+ points).
  - Movers' periods are NFL-week ranges and are labeled as weeks, with games shown inside the range.
  - A "last N games" option, if added, shows its week span and doesn't rank a player whose latest game is outside the recent weeks.
- **xFP.** Any per-game expected-points measure has the same denominator question. A per-game xFP figure divides by games, so A vs B changes it for the same fringe players. The xFP session owns that method. It has been asked to adopt the same rule: MFL score weeks now, participation later, one shared definition.

#### Historical coverage and limits

| Seasons | Participation verifiable? | Notes |
|---|---|---|
| 2012–2026 | Yes: game books cover every game (checked 2014, 2019, 2025, 2026 at 100%) | Inactive vs reserve reasons from 2019 only |
| 2016–2025 | Also play-by-play participation, an independent second check | No 2026 play-by-play participation file yet |
| Seasons not reconciled row by row | — | 2012–2013, 2015–2018, 2020–2024 |
| Before 2012 | No snap data | Always "MFL score weeks" |
| Unmatched IDs | No | Fall back to MFL score weeks |
| The current week, before the game book posts (posted the morning after Monday's game) | No | "MFL score weeks" until posted |

**Open before B comes back for approval:**
1. Source permission for the game-book file (#1757). The older snap file nflverse also publishes comes from a source this project doesn't use.
2. Row-by-row reconciliation of the remaining 2012+ seasons.
3. Reviewed ID overrides for unmatched players (no name matching).
4. A D1 cost measurement for a precomputed per-player count.
5. The agreed definition with the xFP session.

#### The 64 played weeks with no MFL score row (2026), classified, not zeroed

Coverage (15,734 of 15,798) measures how many actual participation weeks MFL rows capture. It is not overall classification accuracy. The 64 missing rows are not assigned zero.

| Evidence | 2026 | 2025 |
|---|---|---|
| Special-teams snaps only, no stat line | 22 | 46 |
| Scrimmage snaps, no stat line | 29 | 44 |
| Stat line present (possibly scorable; **unresolved** fantasy record) | 13 | 4 |

- 2026 involves 44 players (64 in 2025).
- The no-stat weeks would likely score 0 under UPS rules, but with no MFL row that is inferred, not verified.
- The 13 stat-line weeks include 4 in week 14 that may still get MFL corrections.

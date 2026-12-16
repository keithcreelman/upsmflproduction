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

- Statistics review is opened, with the study delivered. **No ruling yet.**
- Gate 1B remains under review. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized. PR #1754 stays unmerged.

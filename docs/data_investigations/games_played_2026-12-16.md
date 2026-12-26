# Games played: what an MFL 0.0 row means (data investigation, 2026-12-16)

**Type:** data discrepancy (read-only investigation). **Raised in:** #1739 (Desktop 2.0 Gate 1B review, draft PR #1754). **Code in question:** `site/m/season_scoring.js` (`aggregate()`, `windowFor(n)`, `rankMinimum()`, `rankMap()`), which counts a game as any week in which MFL posted a score row for the player, 0.0 included.

**Nothing was changed.** No production D1 read or write, no MFL write, no deploy, no Discord, and no pipeline, Worker or site edits. No Pro-Football-Reference, Sports Reference, Stathead or FBref page was opened. Every number below comes from public MFL read-only exports and public nflverse/DynastyProcess files, cached once in a git-ignored folder in the worktree.

## 1. Plain English

- **The review assumed the opposite of what MFL actually does.** In practice an MFL 0.0 row means "played and scored nothing." It does not mean "did not play." MFL posts a row when a player takes at least one snap. Bye weeks get no row at all, and game-day inactive, IR or reserve, and practice-squad weeks almost never do (3 rows in four seasons).
  - 2026 weeks 1–14: 2,583 of 2,584 ID-matched 0.0 rows (99.96%) are games the player played.
  - 2025: 3,325 of 3,328 (99.9%).
  - 2019: 3,468 of 3,470 (99.9%).
  - 2014: 3,221 of 3,235 (99.6%).
- **Why the nflverse check looked alarming.** The 31–38 matches a week that the review found are correct: only that many 0.0 players had a stat line. The other zeros are players who were on the field without recording a stat, such as:
  - linemen and defensive backs with no tackle;
  - tight ends who blocked;
  - special-teams players.
- **"Games" therefore barely changes under your definition.** Only 45 players' 2026 game counts change, and just 1 of them (Joe Flacco, one 0.0 week without a snap) is on a UPS roster. Total points and total-points ranks don't change at all. Season PPG ranks move for 169 players. Most of those moves (128) are one place, caused by 9 fringe players newly reaching the 7-game minimum.
- **The choice that does matter is the window.** "Last 4 NFL weeks" (today's `windowFor(4)`) and "last 4 games played" give different PPGs for 196 of the 461 rostered players with a 2026 salary. For 36 of them the difference is 3+ points. Examples:
  - Brock Bowers: 10.6 over weeks 11–14 (1 game), against 19.3 over his last 4 games (weeks 8, 9, 10, 14).
  - Puka Nacua: no game in weeks 11–14, but 25.9 over his last 4 games (weeks 6–9).

## 2. Technical why (source → join → classification)

### 2.1 Scope and timestamps

| Item | Value |
|---|---|
| Seasons reconciled row by row | 2026 weeks 1–14 (all final; week 15 has only a blank placeholder row), 2025 weeks 1–17 (UPS season), 2019 weeks 1–16, 2014 weeks 1–16 (UPS season length then) |
| MFL exports (read-only GET) | `playerScores&W=ALL`, `players&DETAILS=1`, `rosters`, `salaries`, `nflByeWeeks`, and `injuries&W=1..14` (2026) / `W=1,5,10,14,17` (2025). Fetched 2026-12-16 19:13–19:30 UTC (2:13–2:30 pm ET). League 74598 for 2017+; 2014 used that season's own league, 30590 on www45 |
| nflverse release files | `snap_counts` (both files below), `weekly_rosters`, `stats_player` (week), `injuries`, `pbp_participation` (2025 only) and `players`, plus `nfldata/games.csv`. Downloaded 2026-12-16 19:10–19:22 UTC |
| nflverse release timestamps | snap counts 2026-12-15 07:01 ET (the gamebook file keeps the PFR file's timestamp; its asset was uploaded 2026-12-15 10:03 UTC); weekly rosters 2026-12-16 12:04 ET; stats_player 2026-12-16 05:03 ET; players 2026-12-16 03:04 ET; pbp_participation 2026-02-10 13:54 ET (2025 is the last season) |
| ID crosswalk | The repo's own `build()` from `pipelines/etl/scripts/build_player_id_map.py` (migration 0170 logic: ID routes only, never a name), run offline on the cached DynastyProcess `db_playerids.csv` and nflverse `players.csv`. Accepted MFL→gsis rows: 2026 2,301 of 2,317 MFL players; 2025 2,339/2,352; 2019 2,278/2,289; 2014 2,086/2,140. `player_id_map_overrides.csv` is not in any checkout, so no reviewed overrides were applied |
| Completeness | The gamebook snap file covers every scheduled regular-season game: 208/208 for 2026 weeks 1–14, 272/272 for 2025, 256/256 for 2019 and 256/256 for 2014 |

### 2.2 Method

For every MFL score row of an MFL-listed individual player (team units excluded), and for every week in which an ID-mapped MFL player has snaps but no MFL row:

1. Map the MFL ID to gsis through the accepted crosswalk. With no accepted ID, the row is **unresolved**; names are never used to map a player.
2. Collect the participation evidence:
   - gamebook snap counts, where offense + defense + special-teams snaps > 0;
   - an nflverse stat line with any nonzero counting stat;
   - for 2025 only, the gsis appearing in the game's `pbp_participation` offense or defense list.
3. If there is no participation evidence, explain why:
   - schedule (bye);
   - nflverse weekly-roster `status`: INA is a game-day inactive, RES is IR or reserve, DEV is the practice squad, ACT is active;
   - the nflverse injury report (Out or Doubtful).
4. Assign the class named in the brief.

PFR-derived snap counts were **not** used for classification (see 3.1). They were compared only as aggregate counts.

## 3. Question 1: participation sources and coverage

| Source | What it measures | Seasons | Refresh (observed) | Key | Provenance | Verdict |
|---|---|---|---|---|---|---|
| nflverse `snap_counts_new_<season>` | Offense, defense and special-teams snaps per player per game; lists only players with ≥1 snap (0 all-zero rows in 2026 or 2025) | 2012–2026 | Rebuilt after each nflverse gamebook update, triggered by nflverse's crontab with the pbp jobs. The 2026 file through week 14 was uploaded Tue 2026-12-15 10:03 UTC | **gsis_id** (also pfr_player_id) | NFL official game books, parsed by nflverse (`nflverse-pbp/R/update_snaps.R`, merged 2026-12-10). The raw gamebooks sit in a private nflverse release; only the derived file is public. Repo license CC-BY-4.0 | **Recommended participation source** |
| nflverse `snap_counts_<season>` (what `nflreadr::load_snap_counts()` returns today) | Same measures | 2012–2026 | Same release | pfr_player_id (needs pfr→gsis) | **Pro-Football-Reference** ("Snap counts provided by Pro Football Reference," nflreadr docs) | Agrees with the gamebook file on 19,414 of 19,420 2026 player-games (2 snap-value differences) and 25,393 of 25,404 in 2025 (55 value differences). **Decision for Keith (provenance), not used here** |
| nflverse `pbp_participation_<season>` | The 22 players on the field for each play (special-teams plays included) | 2016–2025. **No 2026 file yet** | Last updated 2026-02-10 | gsis | NGS / FTN via nflverse | Disagrees with gamebook snaps on only 11 of 19,446 2025 played player-weeks (10 with snaps but not in that game's pbp list; 1, Jeffery Wilson, MIA wk 2, in pbp with no snap row). Useful as an audit, but it cannot serve the live season |
| nflverse `roster_weekly_<season>` `status` | Weekly NFL roster status: ACT, INA (game-day inactive), RES, DEV, CUT and others, plus `status_description_abbr` (A01, R01, P07 elevation…) | 2002–2026. **INA exists only from 2019**; 2014–2018 have ACT/RES/DEV but no game-day inactive code | 2026-12-16 (week 15 already present) | gsis, pfr, espn, sleeper… | NFL Shield v2 API | Explains *why* a player didn't play; it is not participation itself. 15,720 of 15,798 2026 participations are ACT/A01; the rest are ACT with elevation or reserve codes, never INA |
| nflverse `stats_player_week` | Box-score stat lines | 1999–2026 | 2026-12-16 | gsis | nflverse pbp | Lists only players who recorded a stat, so it can't tell "played, no stat" from "didn't play" (the original problem) |
| nflverse `injuries` | Weekly injury report and practice status | 2009–2026 | 2026-12-16 | gsis | NFL injury reports | Used only to split INA into "injured" and "healthy scratch" |
| MFL `playerScores` | UPS-scored points. Rows exist for players who took a snap, with rare exceptions (section 4); `isAvailable` is UPS free-agent availability (week 14: 365 rostered = 0, 770 free agents = 1), not participation | Every UPS season | Live | MFL ID | MFL | **Authority for points.** Its rows already behave as participation |
| MFL `injuries&W=N` | Injury designation snapshot taken Monday night after week N (e.g., W=14 at 2026-12-15 00:59 UTC) | Tested 2025 and 2026 | Weekly | MFL ID | MFL | **Not participation.** Of 1,224 "Questionable" entries in 2026 weeks 1–14, none played that week. Two "Out" entries did play: Joe Fagnano (wk 8, "Coach's Decision") and Chris Braswell (wk 11). Consistent with the known lapsed-designation behavior |
| MFL `players`, `rosters`, `salaries` | Current team, position and UPS contract | Current only | Live | MFL ID | MFL | Current team only, so the NFL team for a past week comes from nflverse weekly rosters |

### 3.1 PFR provenance: a decision for Keith, not made here

The PFR-derived snap file (the current nflreadr default) carries Sports Reference provenance. The repo already loads it: `nfl_player_snaps` was renamed to a `pfr_id` key in migration 0009. Since 2026-12-10, nflverse has also published `snap_counts_new_<season>`, built from NFL gamebooks and keyed by gsis. Upstream describes it as published "next to the PFR snap counts that nflreadr loads until the switch," so the file name or default may change when nflverse switches. The two files agree on 99.97% of 2026 player-games.

This report used only the gamebook file for every classification. **Recommendation:** use the gamebook file for any participation count and don't add new uses of the PFR file. Keith decides whether the existing PFR-keyed snap data stays.

## 4. Question 2: reconciling MFL 0.0 rows

### 4.1 MFL row against participation (every ID-mapped MFL player on an NFL weekly roster)

| Season (weeks) | Played: MFL row | Played: **no** MFL row | Didn't play: MFL row | Didn't play: no row (INA / INA-injured / RES / DEV / ACT-no-snap) |
|---|---|---|---|---|
| 2026 (1–14) | 15,734 | 64 | **1** | 1,369 / 635 / 2,733 / 3,550 / 404 |
| 2025 (1–17) | 19,350 | 94 | 6 (2 have non-snap evidence; see 4.3) | 1,678 / 863 / 3,589 / 4,514 / 516 |
| 2019 (1–16) | 17,606 | 87 | 2 | 1,257 / 679 / 2,589 / 2,633 / 1,054 |
| 2014 (1–16) | 17,380 | 96 | 14 | no INA code that year; RES 336, DEV 41, ACT-no-snap 2,252, bye 1,470 |

No season had an MFL row in a bye week; 2014's 1,470 bye-week roster entries had none. MFL rows and participation agree on 99.6% of played player-weeks in 2026 (15,734 of 15,798), with 1 false positive.

### 4.2 0.0 rows by class

| Class | 2026 (wk 1–14) | 2025 (wk 1–17) | 2019 | 2014 |
|---|---|---|---|---|
| Participated, no stat (snaps, no box-score line) | 2,146 | 2,818 | 2,945 | 2,672 |
| Participated, zero points (stat line, 0 UPS points: e.g., a target without a catch, a penalty, a punt that nets 0) | 437 | 507 | 523 | 549 |
| Active, did not play | 1 | 3 | 1 | 12 |
| Inactive | 0 | 0 | 1 | 0 |
| Injured or IR | 0 | 0 | 0 | 1 |
| Not on an NFL roster | 0 | 0 | 0 | 1 |
| Bye | 0 | 0 | 0 | 0 |
| Unresolved (no accepted ID) | 3 | 0 | 2 | 16 |
| **Total 0.0 rows** | **2,587** | **3,328** | **3,472** | **3,251** |

**How the 2026 zeros participated (by evidence):**

- 1,378 had scrimmage snaps and no stat. Examples:
  - Derek Stingley Jr. (CB HOU, wk 5): 62 defensive snaps, no stat.
  - Calen Bullock (S HOU, wk 2): 60.
  - D.J. Wonnum (DE DET, wk 13): 57.
- 768 had special-teams snaps only.
- 343 had scrimmage snaps and a stat.
- 94 had special-teams snaps and a stat.

**Weeks 12–14 check.** The weeks 12–14 zero rows were 206, 202 and 187. Of those, 38, 31 and 35 appear in the nflverse stats file, matching the review's counts. Every one of the others has gamebook snaps.

Negative rows are all participation (49 in 2026: QB 30, WR 10, RB 7, PK 1, TE 1; 78 in 2025). Examples:

- Bo Nix, wk 12 2026: −8.4 on 71 snaps.
- Max Brosmer, wk 13 2025: −8.9.

### 4.3 Exceptions, reconciled (not discarded)

**MFL row, no participation evidence**

- 2026: Joe Flacco (QB CIN, wk 1). A 0.0 row while he was ACT, with no snap and no stat. This is the one rostered player whose count would change.
- 2025:
  - Andy Dalton (CAR, wk 17), Dyami Brown (JAX, wk 17) and Max Brosmer (MIN, wk 12): 0.0, ACT, no snap.
  - Chase Edmonds (WAS, wk 10): **1.5 points** while on the practice squad (DEV/P07). He has no snap, stat or pbp evidence in any nflverse file, and MFL's `RULES=1` detail returns no breakdown. Unresolved: MFL is the authority, so the 1.5 stands.
- Two more 2025 rows have no snap but other evidence:
  - Jalen Carter (PHI, wk 1): the stat line is one 15-yard penalty with zero snaps.
  - Jeffery Wilson (MIA, wk 2): appears in the pbp list with zero snaps.

**Played, no MFL row** (64 in 2026, 94 in 2025; 44 and 64 players)

- Mostly fringe special-teams and rotational players: 2026 has 29 scrimmage-snap and 22 special-teams-only weeks without a stat, plus 13 weeks with a stat.
- 23 of the 2026 cases and 44 of the 2025 cases had practice-squad status the week before or after, which points to elevations.
- Players who changed NFL teams account for 28 of the 2025 mismatches.
- Hypothesis, not verified: MFL's player-team mapping lags for elevated or newly signed players.

**Played, no MFL row, with stats UPS may score** (tackles count 1–1.5 points; QB-hit and punt scoring were not checked). These are a possible MFL scoring gap. Flag them; don't replace anything.

| Week (2026) | Player | Team | Stat |
|---|---|---|---|
| 9 | Anthony Lucas | DE DET | QB hit |
| 11 | David Olajiga | DT BAL | tackle + QB hit |
| 11 | Jack Browning | PN MIA | 4 punts |
| 11 | Gabe Hall | DT PHI | sack |
| 11 | Ja'Markis Weston | LB CAR | 2 assists |
| 14 | Byron Cowart | DT WAS | 1 assist |
| 14 | Shaun Wade | CB PHI | 1 tackle + 2 assists |
| 14 | Jayden Loving | DT CHI | 2 assists |
| 14 | Kaimon Rucker | LB BAL | 1 tackle + 1 assist |

The four week-14 players have tackles and no 2026 MFL row at all. Week 14 may still receive MFL corrections, so recheck before acting.

**Unresolved IDs.** No accepted ID route exists for these MFL players:

- 2026 (3 players, 18 rows):
  - Anthony Campbell (17765, DT GB);
  - Gabriel Rubio (17673, DT);
  - Gregory Desrosiers (17821, RB LAC).
- 2019 (1 player).
- 2014 (10 players).

They are candidates for a reviewed entry in `player_id_map_overrides.csv`; none was applied. Until then they fall back to MFL rows.

## 5. Question 3: special cases

| Case | 2026 (wk 1–14) | 2025 | How participation handles it |
|---|---|---|---|
| Kickers / punters | PK: 411 positive, 5 zero-with-stat, 5 no-stat, 1 negative. PN: 396 positive, 11 zero-with-stat, 8 no-stat, 1 played without an MFL row (Browning). | PK 512, PN 512 rows; 9 negative | Special-teams snaps are participation. A kicker with no attempt (0.0) played. |
| Return specialists (offense, special teams only) | 375 appearances by 133 players: 215 scored (top: Charlie Jones wk 5, 5.9 on 13 ST snaps), 154 at 0.0, 3 without a row | 419 appearances: 246 scored (Charlie Jones wk 9, 12.1) | Counted as games under the definition. MFL already counts them |
| Special-teams-only defenders | 1,400 appearances (700 scored, 679 at 0.0) | 1,894 (871 / 977) | Counted. UPS scores special-teams tackles |
| Defenders with snaps, no box-score stat | 786 0.0 rows with defensive snaps (max 62, Stingley) | 1,010 (max 66, Stingley wk 12) | A game at 0 points. This is exactly the "played, scored 0" case |
| Mid-season NFL team change | 67 MFL-listed players on 2+ NFL teams; 3 weeks where row and participation disagree. Four played all 14 weeks because their byes didn't line up: Von Miller (DAL→NYG), Kirk Cousins (LV→MIN), Andre Cisco (NYJ→DET), Josh Downs (IND→KC) | 131 players, 28 mismatches; Dre'Mont Jones, Jaelan Phillips and Rashid Shaheed played all 17 | Use the NFL team from that week's weekly roster, never MFL's current team. A player can have 0 or 2 byes |
| Negative-point games | 49 rows, all participated | 78, all participated | Always a game, with the negative points kept |

**Sensitivity check.** Keith's definition counts a special-teams-only appearance. If it didn't, for offensive players only:

- 2026 PPG would change for 24 rostered offensive players. Examples:
  - Sean Tucker: 11 games → 6, PPG 3.15 → 4.95.
  - Isaiah Davis: 13 games → 6, PPG 2.71 → 4.23.
  - Roschon Johnson: 12 games → 7, PPG 3.15 → 4.90.
- 2025: 19 rostered offensive players would change.

The recommendation keeps these appearances, as the definition says.

## 6. Question 4: historical coverage

| Seasons | Verified participation possible? | Label |
|---|---|---|
| 2012–present | **Yes.** Gamebook snap counts cover every game (checked 2014, 2019, 2025, 2026: 100% of games). A reason for not playing (INA) exists from 2019; RES/DEV from 2002 | "Games" |
| 2016–2025 | Also pbp participation (second, independent check) | "Games" |
| Current week before the gamebook file posts (week 14's posted Tue 2026-12-15 10:03 UTC, the morning after Monday's game) | No, not yet | "Weeks with an MFL score" until the gamebook posts. For finished weeks the difference is ~5 player-weeks a week |
| Before 2012 (any pre-2012 UPS / predecessor seasons) | No snap counts | "Weeks with an MFL score" |
| Players without an accepted MFL→gsis ID (3 in 2026, 10 in 2014) | No | "Weeks with an MFL score" for that player |

Seasons 2012–2013, 2015–2018 and 2020–2024 were not reconciled row by row. The same method applies to them, and the four reconciled seasons, which span eras, show the same pattern.

## 7. Question 5: impact

**Current** = games are MFL rows, 0.0 included (today's code). **Proposed** = games are weeks with ≥1 gamebook snap, or a stat line, or pbp presence, or a nonzero MFL score.

- A played week without an MFL row counts as a game worth 0 MFL points.
- A 0.0 row with no evidence is dropped.
- Unresolved IDs fall back to MFL rows.
- Points are MFL's in every case.

### 7.1 Season PPG and ranks

| Measure | 2026 wk 1–14 (min 7 games) | 2025 wk 1–17 (min 9 games) |
|---|---|---|
| Players whose game count changes | 45 (+1: 29, +2: 11, +3: 3, +4: 1, −1: 1). **Rostered: 1** (Flacco 4 → 3) | 67. **Rostered: 3** (Ryan Flournoy 14 → 15, Dyami Brown 14 → 13, Andy Dalton 5 → 4) |
| Displayed season PPG changes | 32 players. Examples: Stephen Carlson TE 3.5 → 1.7 (3 → 6 g), Wydett Williams S 5.5 → 4.1 (6 → 8), Bryan Thomas Jr. DE 1.6 → 1.0 (7 → 11), Keith Cooper DT 3.8 → 2.8 (6 → 8) | 48. Examples: Payton Page DT 9.0 → 3.0 (1 → 3), Miles Battle CB 3.9 → 0.8 (1 → 5), LaCale London DT 5.5 → 4.6 (10 → 12) |
| Season total points / total-points ranks | **No change** (same MFL points) | **No change** |
| PPG positional ranks | 1,234 → 1,243 ranked. 169 change: 128 by one place, all caused by 9 players newly reaching 7 games (e.g., Wydett Williams enters at S #79). Only 8 ranked players' own counts change; the biggest move is Bryan Thomas Jr. (DE #123 → #133) | 1,212 → 1,216 ranked. 126 change. Biggest: LaCale London DT #18 → #32 (10 → 12 games) |
| Points per $1K (season total ÷ salary) | **No change** | **No change** |
| PPG per $1K | 1 rostered player (Flacco 0.275 → 0.367 per $1K) | 3 (Dyami Brown, Flournoy, Dalton) |

### 7.2 Last four: the bigger effect

| Measure | 2026 (weeks 11–14) | 2025 (weeks 14–17) |
|---|---|---|
| "Last 4 NFL weeks" PPG changed by the games definition | 5 players (e.g., Stephen Carlson 3 → 4 g, 3.5 → 2.6) | 6 |
| Players whose last-4-games window is not weeks 11–14 | 1,113 of 1,717 | 927 of 1,757 |
| PPG differs between last 4 games and last 4 NFL weeks | 684 players; **196 of 461 rostered** (36 by 3+ points) | 510; 138 of 469 rostered (42 by 3+) |
| Players with games but none in the last 4 NFL weeks (L4 weeks is blank; L4 games shows a stale PPG) | 292 (44 rostered) | 307 (42 rostered) |
| Positional ranks on a 4-game window | L4 weeks ranks 1,272, L4 games ranks 1,618; 1,548 ranks differ | 1,305 / 1,675; 1,623 differ |

Rostered examples for 2026:

| Player | Last 4 NFL weeks (wk 11–14) | Last 4 games played |
|---|---|---|
| Brock Bowers TE | 1 g, 10.6 | wks 8, 9, 10, 14: 19.3 |
| George Pickens WR | 3 g, 14.9 | wks 10–13: 22.9 |
| Tyrone Tracy RB | 1 g, 2.0 | wks 5, 6, 7, 14: 9.5 |
| Rhamondre Stevenson RB | 3 g, 22.1 | wks 10, 12, 13, 14: 16.9 |
| Dak Prescott QB | 3 g, 30.4 | wks 10–13: 35.1 |
| Puka Nacua WR (UPS IR) | no game | wks 6–9: 25.9 |
| Drake Maye QB | no game | wks 7–10: 22.2 |

## 8. Question 6: recommendation

**Definition.** A game is an NFL regular-season game in which the player took at least one snap on offense, defense or special teams. Production can be positive, zero or negative. MFL's points are always the points. Participation sets only the denominator.

**Source.**
- **Primary: MFL score rows.** Across four seasons they cover 99.4–99.6% of played player-weeks (2026: 15,734 of 15,798; 2025: 19,350 of 19,444; 2019: 17,606 of 17,693; 2014: 17,380 of 17,476), and 99.6–99.96% of 0.0 rows are played games. They never cover a bye week, and only 3 rows in four seasons fall in an inactive, IR or practice-squad week. MFL is already the scoring authority, and today's code already reads them, so no new data path is needed.
- **Audit and correction: nflverse gamebook snap counts** (`snap_counts_new_<season>`, gsis key, joined through the repo's `player_id_map`). Rerun this reconciliation each season, or weekly. If Keith wants exact parity (decision below), the gamebook file adds the ~5 played-without-a-row player-weeks a week and drops the rare 0.0 row with no snap.
- Don't use the PFR-derived file, pbp participation (no 2026 file) or MFL's injury report for participation.

**Fallback label.** "Weeks with an MFL score" wherever participation can't be verified:
- seasons before 2012;
- players without an accepted gsis;
- the current week before the gamebook file posts, if the correction is built.

Where verified (2012+, ID-mapped), the label is "Games" (G), with help text: "NFL games played: weeks MFL scored the player, checked against NFL gamebook snap counts."

**Minimum games for a PPG rank.**
- Season: keep half the final NFL weeks, rounded up (7 of 14 today), counted in games played.
- Last 4 NFL weeks: 2 games in the window (unchanged).
- Last 4 games played: rank only a player with 4 games whose latest game falls inside the last 4 NFL weeks. Otherwise show the PPG with its span (e.g., "Wks 6–9"), with no rank. This keeps the 44 rostered injured players out of current-form ranks.

**Ties.**
- Rank on unrounded PPG, as today.
- Exact ties share a rank, standard competition style (1, 2, 2, 4), shown as "T-2". Exact ties covered 135 players in 63 groups in 2026, and 54 of those pairs are also tied on total points. Today `rankMap` breaks those by MFL ID.
- Order players within a tie by total points, then name, for display only.
- Two different unrounded PPGs that both display as, say, 5.4 keep distinct ranks. 855 of the 1,243 ranked players share a displayed one-decimal PPG with someone at their position, so a shared rank on rounded values would make "T-" the norm.

**Last four games played vs. last four NFL weeks.** These are two different measures, and each needs its own name.

- **"Last 4 wks"** (calendar): NFL weeks N−3..N. It shows the games played inside the window ("3 G"). A bye or injury shrinks it. This is today's `windowFor(4)`, which is correctly labeled in weeks.
- **"Last 4 games"** (player): his four most recent games, whatever the weeks, with the span shown. It needs the recency rule above.

Don't call either one "recent form" without the qualifier.

## 9. Decision needed (one)

**Should UPS games stay as MFL score rows, labeled "Games" and audited against NFL gamebook snap counts (A), or add the gamebook-snap correction to every count (B)?**

- **A (recommended):**
  - no new ingest;
  - matches your definition for 99.4%+ of played player-weeks;
  - changes 1 rostered player's 2026 count (Flacco);
  - leaves the ~5 fringe played-without-an-MFL-row weeks per week uncounted, and those need an audit.
- **B:**
  - exact;
  - needs a gamebook snap ingest and a precomputed per-player count, plus a D1 measurement before shipping;
  - changes 45 players in 2026 (1 rostered).

The provenance question in 3.1 (PFR-derived snap data) is separate and only matters if B is chosen or the existing PFR-keyed snaps are kept.

## 10. Open questions

1. **Possible MFL scoring gap.** Should the 2026 played-without-an-MFL-row weeks that carry real scoring stats (e.g., Gabe Hall wk 11 sack; the four week-14 tackles) go to MFL, or wait for week-14 corrections first? MFL stays the authority; nothing was changed.
2. **Edge cases.** Does a stat line with zero snaps count as a game? There is one case in four seasons: Jalen Carter, 2025 wk 1, a penalty with 0 snaps. The recommended default is no (snaps decide); MFL posted a 0.0 row.
3. **Chase Edmonds, 2025 wk 10.** He has 1.5 MFL points with no nflverse evidence of playing. Ask MFL? The recommended default is to count it, since a nonzero MFL score is evidence.
4. **Unmapped IDs.** Three 2026 MFL IDs (17765, 17673, 17821) have no accepted gsis. Should they get a reviewed `player_id_map_overrides.csv` entry? The repo's rule forbids name mapping, so they need a person to review them.
5. **Upstream file change.** The gamebook snap file is six days old, and nflverse may rename it when nflreadr switches defaults. Pin the file name and recheck at the next season rollover.
6. **Coverage.** Seasons 2012–2013, 2015–2018 and 2020–2024 were not reconciled row by row.

## 11. Reproduction notes

The scripts and the downloaded files lived only in a scratch folder and in the worktree's git-ignored `.claude/gp_cache/`, and were not committed. To reproduce:

1. Download the files listed in 2.1.
2. Build the crosswalk by calling `build()` from `pipelines/etl/scripts/build_player_id_map.py` on the cached `db_playerids.csv` and `players.csv`, with no network and `--skip-d1` behavior.
3. Join MFL rows to the gamebook snaps, the stats file, weekly rosters, the injury report and `games.csv` on (season, week, gsis), as described in 2.2.

No D1 query was run, so the D1 query rules don't apply to this report. Any future B ingest must measure `rows_read` and precompute per-player counts rather than join per request.

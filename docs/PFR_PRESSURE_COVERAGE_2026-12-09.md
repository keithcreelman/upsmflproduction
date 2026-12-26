# Pressure stats: weeks 12-13 gap and coverage check (read 2026-12-09, 09:00 UTC)

Scope: why `def_pressures` is missing for the latest NFL weeks, what a real coverage check, retry and alert look like, and what the visible ranks mean today. Read-only: public GET routes of the Worker, public nflverse files, and GitHub Actions logs. Nothing was run against production, no workflow was dispatched, no D1 read or write. Every number below is public football data (counts and game ids); no private data.

## 0. Update after Keith's rulings (2026-12-09, read-only; nothing run against production)

Keith's rulings on #1710: start in **report** mode and show the first real run before enforcement or alerts; investigate the root cause (week 12 first), name the five partial games, say what upstream published and when, and whether fuller data exists; track week 13; give a recovery ETA only with evidence; verify the refresh picks the games up and that stats and ranks recover; a partial load must read as partial; participation (not the stat) decides who played; confirmed zeros stay distinct from missing. Sections 1-8 below are the earlier report, with the corrections noted in 0.9; this section is the new material.

### 0.1 First real run (the read-only check over the public files, 2026-12-09 10:20 UTC)

`python3 pipelines/etl/scripts/check_pfr_coverage.py --season 2026` reads three public files (feed, schedule, snaps). It touches no D1, Worker, workflow or Discord. Result: **PARTIAL, alert, complete through week 11.**

| Weeks | Final games | Complete | Flag |
|---|---|---|---|
| 1-11 | 163 | 163 | none (every side has 7 or more rows) |
| 12 | 16 | 11 | **5 thin, all overdue** (first overdue Dec 1 01:00Z, last Dec 2 20:00Z) |
| 13 | 14 | 1 | **13 missing, all still inside the normal lag** (due Dec 9 18:00Z for the 1 pm games, Dec 11 01:15Z for Monday night) |

The alert reason is only the five week-12 games ("5 final game(s) still incomplete 120 h after kickoff"); week 13 is not alerted yet. The retry plan says: next check Wed Dec 9 19:00 UTC.

What the **first real loader run** would add (proposed, not performed; needs Keith's go): the loader writes the same rows it writes today, then prints this verdict, writes it to the job summary, and appends `v1 verdict=partial games_final=... games_complete=... thin=5 missing=13 overdue=5 complete_through=11` to the `pfr_advstats` stamp detail. In `report` mode the stamp status stays `ok` (no change to what the Workbench shows); `enforce` is what stamps `partial`. See 0.8 for what it needs.

### 0.2 Root cause, week 12: the five partial games

| Game (away at home) | Kickoff (ET / UTC) | PFR id | Feed rows | First scraped by nflverse | Lag at scrape |
|---|---|---|---|---|---|
| GB at LA | Wed Nov 25, 8:00 pm / Nov 26 01:00Z | 202611250ram | GB 1, LA 1 | Sat Nov 28 12:00Z | 57-59 h |
| CHI at DET | Thu Nov 26, 1:00 pm / 18:00Z | 202611260det | CHI 0, DET 3 | Sun Nov 29 12:00Z | 60-66 h |
| PHI at DAL | Thu Nov 26, 4:30 pm / 21:30Z | 202611260dal | PHI 3, DAL 5 | Sun Nov 29 12:00Z | 56.5-62.5 h |
| KC at BUF | Thu Nov 26, 8:20 pm / Nov 27 01:20Z | 202611260buf | KC 3, BUF 1 | Sun Nov 29 12:00Z | 52.7-58.7 h |
| DEN at PIT | Fri Nov 27, 3:00 pm / 20:00Z | 202611270pit | DEN 1, PIT 2 | Mon Nov 30 12:00Z | 58-64 h |

(Lag = hours from kickoff to the first nflverse run that found rows; the lower figure is the run before, which found nothing.)

**What happened, step by step (from nflverse's own run logs, Nov 28 to Dec 9):**
1. nflverse's scraper (`nflverse/nflverse-pfr`, `auto/update_adv_stats.R`) runs every 6 hours (00, 06, 12, 18 UTC). It asks for every finished game not yet listed in `scraped_games.csv` and keeps a game only when all four advanced tables (pass, rush, rec, def) come back with columns.
2. For these five games the defense table came back with a few rows. The scraper accepted them, wrote them, and added the game to `scraped_games.csv` (all four stat types are listed for each of the five today). Games in that list are never requested again.
3. **Every stub row is a sack row.** The 20 rows all have sacks of 0.5, 1 or 2 and pressures of 1, 1 or 2 (the sack, rounded up); targets, completions allowed, hurries, hits and missed tackles all read 0, and yards allowed is blank. Those zeros are not real: PFR had not charted the defense yet. A normal row has real values in those columns.
4. Upstream knows. `nflverse/nflverse-pfr` issue 48 ("Holiday and Off-Schedule games do not have complete defensive data", opened Dec 8, still open, filed by a third party) lists these same five games with these same row counts plus 18 older ones, says the PFR box scores do have the full tables, guesses the games were scraped before PFR finished charting the defense, and asks for a re-scrape. I confirmed the counts and the pattern from the public files (below); I did not open PFR pages.

**The pattern, checked across 2018-2026 from the public files:** games with a side under 6 rows (my threshold; issue 48 says 23 from 2023 on, counting up to 6): 2018-2022 none; 2023 5; 2024 6; 2025 5; 2026 5. All 21 were played on a Wednesday, Thursday, Friday or Saturday (Thanksgiving week, the Christmas games, the Brazil Friday opener, the late-season Saturdays); none on a Sunday or Monday. Regular-week Thursday games are fine (2026 weeks 1-11 and week 13's KC-LA all complete). The 2025 stubs are still stubs in the file nflverse rebuilt on Feb 11, 2026, so **a stub does not heal by itself.**

**Is it our load? No.** The loader calls `nflreadpy.load_pfr_advstats(seasons, stat_type="def")`, which reads `nflverse-data/pfr_advstats/advstats_week_def_2026` (csv, parquet and rds all hold the same 5,079 rows, regular season only); no URL, filename, season-type or filter bug. Our D1 holds exactly the feed: all 20 stub player-games are in D1 with the stub values (checked through the public `GET /api/player-weekly-box`, 20 of 20).

**A consequence nobody had flagged:** because the loader writes what the feed says, D1 now holds **20 player-games whose pressures are understated** (a sack counted as the whole pressure total) and whose `def_completions_allowed` and `def_missed_tackles` are **0 rather than missing**. That breaks "never record a missing stat as zero", inherited from upstream. It is decision 5 below, with the repair as a proposal.

### 0.3 What upstream published, and when (asset timestamps)

| File | Last updated (UTC) | Size / rows |
|---|---|---|
| `pfr_advstats/advstats_week_def_2026` (.csv, .parquet, .rds) | **Sun Dec 6 12:01** (the release asset has not changed since) | csv 586,458 bytes, 5,079 rows |
| `pfr_advstats/advstats_season_def.*` and `_2026.rds` (PFR's season page) | Wed Dec 9 06:01 | 895 rows for 2026, 866 players |
| `snap_counts/snap_counts_2026` | Tue Dec 8 12:01 | 18,018 rows, through week 13 |
| `stats_player/stats_player_week_2026` | Wed Dec 9 10:02 | through week 13 |
| `nflverse-pfr` raw `advstats_raw/scraped_games.csv`, `advstats_game.rds` | Dec 6 12:01 | 2,407 games, each with all four stat types |

The asset is replaced in place, so there is no older version to diff; history comes from nflverse's run logs (kept for the last 46 runs, from Nov 28) and our own refresh logs.

### 0.4 Is there fuller data we are missing?

- **Another filename, format or tag: no.** The week files in other formats are identical; the raw scrape holds the same stubs.
- **PFR's season table: yes, in aggregate.** nflverse also publishes PFR's season-level defense table (`advstats_season_def`), refreshed Dec 9 06:01. It counts every game played (its games-played column equals the scheduled games played for all 32 teams, so it includes week 13 and the five stub games). Its pressure totals total **3,488 against 3,173 in the weekly feed: 315 pressures (9.9%) are in the season table but not in the weekly rows.** As a check on trust: for the 101 players on the four teams whose weekly feed is complete (no week-13 game), the two agree exactly for 100 and differ by 1 for one; across all 838 matched players 678 agree exactly, 153 are higher in the season table, 7 are lower by 1 or 2 (PFR corrections). So the totals are real, but they are **season totals only**: they cannot say which week the missing pressures came in, and only a player with exactly one missing game gets an exact value. I would use it as a cross-check, not as a source for weekly ranks (decision 4).
- **PFR directly (the game pages): not opened.** Their terms limit automated access and nflverse's own season scrape was blocked by PFR until it moved to a paid proxy on Nov 28 (nflverse-pfr issue 44); issue 48's author says the full tables are on the game pages.
- **Same player-game in another nflverse file:** the snap, box and play-by-play files are complete for all five games, so participation is known for every one of them (0.6).

### 0.5 Week 13 and the weeks after: what to expect, and when

Publication lag, from the logs for weeks 12 and 13 (17 games with an exact window: not there at the earlier run, there at the later): **every game appeared 52.7 to 72 hours after kickoff, in the next six-hourly nflverse run.**

| Slot (week 12 / 13 evidence) | Not there at | There at |
|---|---|---|
| Sunday 1 pm games (6 games, week 12) | 66 h (Wed 12:00Z) | 72 h (Wed 18:00Z) |
| Sunday 4 pm games (3 games) | 62.6-62.9 h | 68.6-68.9 h (Wed 18:00Z) |
| Sunday night (1 game) | 58.7 h | 64.7 h (Wed 18:00Z) |
| Monday night (week 12) | 52.8 h | 58.8 h (Thu 12:00Z) |
| Regular Thursday night (week 13 KC-LA) | 52.8 h | 58.8 h (Sun Dec 6 12:00Z) |
| Off-schedule games (the five stubs) | 52.7-60 h | 58-66 h, **thin** |

Applying that to week 13 (one week of exact evidence, so a pattern, not a promise):

| Week-13 games | Expected in the feed | Our refresh sees it |
|---|---|---|
| 12 Sunday-slate games (kickoffs Dec 6 18:00Z to Dec 7 01:20Z) | **Wed Dec 9, the 18:00Z nflverse run (about 18:05Z)** | Wed evening only if our Wednesday run starts after about 18:10Z; otherwise Mon Dec 14 05:00Z, or sooner with a retry run |
| Monday night DAL-SEA (Dec 8 01:15Z) | **Thu Dec 10, the 12:00Z run** | Mon Dec 14 05:00Z, or a Thursday retry run after 12:10Z |

Our Wednesday refresh slot is 11:00Z, and GitHub has started it between about 13:25Z and 20:22Z over the last 11 weeks (earlier measurement; today's has not started yet). **So it may or may not start after nflverse's 18:00Z landing**: if it starts earlier, week 13 waits for Monday Dec 14 05:00Z. That is the reason for the retry slots.

**Week 12's five stub games: no ETA** (nothing re-scrapes them; evidence in 0.2). **Next checks: Wed Dec 9 19:00Z, Thu Dec 10 13:00Z.**

Weeks 14 and later (same rule: kickoff plus 53 to 72 h, rounded up to the next 00/06/12/18Z run):

| Week | Games and kickoff (ET) | Expected in the feed (UTC) | Stub risk |
|---|---|---|---|
| 14 | TNF MIN at NE Thu Dec 10 8:15 pm | Sun Dec 13 12:00 | low (regular Thursday) |
| 14 | 13 Sunday games Dec 13 | Wed Dec 16 18:00 | low |
| 14 | MNF PIT at JAX Dec 14 | Thu Dec 17 12:00 | low |
| 15 | TNF SF at LAC Thu Dec 17 | Sun Dec 20 12:00 | low |
| 15 | **Saturday SEA at PHI, CHI at BUF Dec 19** | about Mon Dec 21 to Tue Dec 22 | **high** (Saturday games are on the stub list) |
| 15 | 12 Sunday games Dec 20, MNF Dec 21 | Wed Dec 23 18:00, Thu Dec 24 12:00 | low |
| 16 | **Thursday HOU at PHI Dec 24; Friday GB at CHI, BUF at DEN, LA at SEA Dec 25** | about Sun Dec 27 to Mon Dec 28 | **high** (Christmas games) |
| 16-17 | Sunday and Monday games; TNF BAL at CIN Thu Dec 31 | the usual Wed and Thu runs (Sunday Jan 3 for the Thursday game) | low (Dec 31 Thursday: medium) |

### 0.6 Participation: who played, and zero versus missing

**Rule (implemented in `lib/pfr_coverage.py`, tested):** "played" comes from snap counts, never from the stat. A played player with no pressure, field-goal attempt or punt is a **confirmed zero only when the stat's own source covers that game**; otherwise it is missing (NULL), never 0. A player with no participation evidence is missing, never 0. A row from a stub game is a `stub_row`: an understated value, not a confirmed zero.

**Source and join, verified on the current data** (`python3 pipelines/etl/scripts/check_pfr_participation.py`):
- Defenders: nflverse snap counts (`defense_snaps` above 0). 193 of 193 final games have snaps. 921 defenders with snaps; 917 (99.6%) map to an MFL id through the pfr id (the same chain the Worker uses: snap `pfr_id` to `player_id_map`); feed rows 5,073 of 5,079 map to a gsis id.
- Kickers and punters: nflverse snap counts, `st_snaps` above 0 for position K or P. All 777 K/P snap rows map to an MFL id. A kicker with no attempt and a punter with no punt both have special-teams snaps.

**Counts on the current data** (every defender-game with defensive snaps above 0 in a final game; 7,517):

| State | Meaning | Defenders | DL | LB | DB |
|---|---|---|---|---|---|
| value | feed row, pressures above 0 | 1,981 | 1,061 | 688 | 232 |
| confirmed_zero | feed row, pressures 0 | 3,026 | 263 | 814 | 1,949 |
| stub_row | row from a stub game (understated) | 20 | 7 | 11 | 2 |
| not_listed | complete game, played, no feed row: **missing, not zero** | 1,811 | 1,111 | 361 | 339 |
| pending | game not due yet (week 13) | 504 | 178 | 144 | 182 |
| source_gap | stub game, overdue (week 12): the rest of the roster | 175 | 58 | 46 | 71 |

By week: week 11 (complete): 150 value, 232 confirmed zero, 146 not listed. Week 12: 120 value, 192 confirmed zero, 20 stub rows, 122 not listed, 175 source gap. Week 13: 4 value, 29 confirmed zero, 7 not listed, 504 pending.

| Position | Played (snaps above 0) | value | confirmed_zero | missing |
|---|---|---|---|---|
| Kickers | 391 | 352 (at least one FG attempt) | **39** (played, no attempt; the nflverse box row carries an explicit 0) | 0 |
| Punters | 386 | 378 | **8** (played, no punt) | 0 |

The 8 punter zero-games all show special-teams snaps (4 to 7 for the seven without a box row); **play-by-play shows no punt by their team in that game and the play-by-play for that team-game is loaded**, so they are confirmed zeros. 7 of the 8 have no row in the nflverse box at all, so the Worker, which counts a game only when a box row exists, does not count those games today. The rule above and `classify_kp_cell` handle it; making the Worker use it is a separate approved change (decision 6). Defender side of the same gap: 743 of the 7,517 defender-games (9.9%) have snaps but no nflverse box row, so they are also not counted as games today; the Worker already returns `snap_games` per player for this.

`not_listed` (1,811, 24%) stays missing. This is decision 3 of the earlier report, unchanged: the feed lists only players with a tracked event, 4 of the 1,221 unlisted player-games in weeks 1-11 had a sack or hit, so zero is very probably right, but it is Keith's call and it decides who can be ranked.

### 0.7 Replay: when the games arrive, do the refresh, stats and ranks recover?

`python3 pipelines/etl/scripts/replay_pfr_recovery.py` (public files in, local SQLite out; no network, D1 or workflow). It runs the **real loader** (`upsert_def_weekly`), the **real coverage step** (`_coverage_after_def`, the text the workflow stamps), the **real Worker builder** (`buildGroups`, run by node) and the app's full/partial/none rule. The games missing today have nothing to load, so it **rewinds week 11** (published and complete): removes it, cuts five week-10 games to stub sizes, loads that, then publishes it back in two steps. Validation of the replica against production: loading today's feed reproduces the live route's rank counts exactly (DB 77 full / 242 partial / 56 none, DL 27 / 308 / 39; LB 26 / 130, 2 fewer in the none bucket because the id-map pool differs by 2 players).

| Step | Feed rows | Verdict | Stamp (enforce) | Ranked DL / LB / DB |
|---|---|---|---|---|
| A: week 11 unpublished, 5 stub games | 4,195 | partial, complete through 9, alert | `partial`: `v1 verdict=partial games_final=163 games_complete=145 thin=5 missing=13 overdue=17 complete_through=9` | 21 / 30 / 65 |
| B: week 11 arrives, stubs stay | 4,581 | partial, complete through 9, alert | `partial`: `... games_complete=158 thin=5 missing=0 overdue=5 complete_through=9` | 53 / 73 / 148 |
| C: stubs filled upstream | 4,710 | **complete through 11, no alert** | `ok`: `v1 verdict=complete games_final=163 games_complete=163 ... complete_through=11` | **68 / 78 / 184** |

- The refresh picks the new games up: 366 values arrive in step B and 122 in step C, none overwritten, nothing written as zero.
- Ranks recover: DL +47, LB +48, DB +119 ranked, no player lost a rank (`recovery_check` true for all three), and step C equals the independent full-pool count in section 2 Q4 (68 / 78 / 184).
- **Step B is the point:** a week can arrive while stub games stay, and then the rank gain is partial for as long as the stubs stay. The verdict says so (partial, alert) instead of reading `ok`.
- A partial load is visibly partial in four places: the log and job summary (`PFR defense feed coverage: PARTIAL - ALERT`), the stamp detail (`verdict=partial ...`), `etl_runs` status `partial` in enforce mode, and the one alert issue.

### 0.8 What the first real loader run needs from Keith (proposed; nothing done)

1. Review and merge draft #1710 (or approve dispatching from the branch; a branch dispatch would still run branch code against production secrets, so it is a production action either way).
2. Set repository variable `PFR_COVERAGE_MODE=report`. Leave `PFR_COVERAGE_ALERT` unset (no alert issue yet), `ALERT_DISCORD_ENABLED` unset.
3. A go for the run itself: the loader writes D1, and public data writers are paused (#1455). Suggested timing: after the 18:00Z nflverse run lands (check the asset's `updated_at` is after Dec 6 12:01Z, about 18:10Z), then `gh workflow run nflverse-stats-refresh.yml -f retry_only=true`. Expected: week 13 rows for 12 games arrive (about 360 to 400 rows in `nfl_player_weekly`, about the same in `nfl_player_weekly_ext`), one `etl_runs` stamp, the stat-rank rebuild follows; verdict still partial (5 stubs overdue, DAL-SEA missing) in `report` mode, status stays `ok`. Alternatively wait for the scheduled Monday Dec 14 05:00Z run, which needs only items 1 and 2.
4. What to look at afterwards: the stamp detail, the job summary and `check_pfr_coverage.py`; then decide enforcement and the alert.

### 0.9 Corrections to the earlier sections

- Q2 said the 11 Sunday games landed in nflverse's Dec 2 18:00Z run: it was **10 Sunday-slate games** (the Monday-night game followed Dec 3 12:00Z, as written).
- `played_from_snaps` read only short column names (`def`, `def_snaps`) and so called every defender in the real snap file "did not play" (`defense_snaps`); fixed and tested with the real names. No production path used it.
- The Q1 table's "thin" week-12 games and the 20 stub rows are now explained in 0.2.

## 1. Plain English

- **The gap is upstream, not ours.** Our load matches the source row for row. nflverse has not published most of week 13 (1 of 14 games) and five of week 12's 16 games are in the source only as 1 to 5 stub rows, not the ~15 per team a real game has.
- **Week 13 should mostly arrive today, Wednesday Dec 9, in nflverse's 18:00 UTC run** (the Monday-night game Thursday around 12:00 UTC). That is the exact pattern of week 12 and of week 13's Thursday game (see 0.5). We only see it after our own refresh runs after that, which is possible this evening if the Wednesday run starts late, otherwise **Monday Dec 14**.
- **The five week-12 stub games will most likely never fill in.** nflverse never re-fetches a game it has marked done, and the finished 2025 season still carries five stub games ten months later (four of them in Thanksgiving week, as now). Anyone who played in those games will keep a dash for pressures unless upstream is fixed or Keith rules otherwise.
- **The job said "success" the whole time** because nothing checks completeness. The live stamp today reads `pfr_advstats ok` with detail `2026`.
- **The ranks visible today are internally consistent but not representative.** Only 77 of 375 defensive backs get a pressures rank, and they are mostly players with fewer games. Seven of the ten leaders over weeks 1-11 have no rank today.
- **Bigger than the lag:** even in weeks that are fully published, the source lists only players with a tracked event, so about a third of linemen (35%) who played have no row even in a normal week. After every gap is fixed, only about 45 of 374 linemen, 141 of 375 backs and 58 of 207 linebackers would be ranked. That needs an owner ruling (section 8, decision 3), not a refresh fix.

## 2. Answers

### Q1. What is missing, and is it upstream or in our load?

Upstream file `advstats_week_def_2026.csv` (5,079 rows), against the schedule:

| Week | Final games | Complete in the feed | Thin (stub rows) | Not published | Feed rows |
|---|---|---|---|---|---|
| 11 | 13 | 13 | 0 | 0 | 386 |
| 12 | 16 | 11 | 5 | 0 | 336 |
| 13 | 14 | 1 | 0 | 13 | 33 |

The five thin week-12 games (rows per side): CHI-DET (DET 3), PHI-DAL (DAL 5, PHI 3), KC-BUF (KC 3, BUF 1), DEN-PIT (PIT 2, DEN 1), GB-LA (1, 1). The one week-13 game present is Thursday's KC-LA. Weeks 1-11 are complete (every game, both sides, 7 or more rows).

Our tables, compared with the feed for every defensive lineman, linebacker and back in the 2.0 pool (956 players, pulled one by one through `GET /api/player-weekly-box`, public):

- Every feed row for a pool player is in our table with the same value, in every week (0 mismatches, 0 rows in ours that the feed lacks).
- The refresh job's own log for the latest run (Dec 9 04:38 UTC): feed 5,079 rows, 5,073 mapped to a player and written, 6 unmapped. Nothing was skipped or failed. Runs on Dec 7, 8 and 9 all loaded the same 5,079 rows.
- Pool defenders who played (defensive snaps above 0) and have a pressure row, by week:

| Week | Linemen | Linebackers | Backs | All |
|---|---|---|---|---|
| 1-11 (range) | 60-70% | 77-91% | 89-95% | 75-81% |
| 12 | 50% (124/246) | 63% (71/112) | 62% (127/205) | **57%** |
| 13 | 6% (12/208) | 8% (7/92) | 6% (10/173) | **6%** |

So the step that is behind is **nflverse's PFR scrape**. A smaller gap is ours: no scheduled run exists between Wednesday 11:00 UTC and the next Monday 05:00 UTC (section 4).

Evidence the gap is upstream: nflverse's own scraper (`nflverse/nflverse-pfr`, `update_adv_stats.R`) ran every 6 hours all week and logged "Now scraping 13 games ... No new data for scrapes" on each run from Dec 7 06:00 to Dec 9 06:00 UTC; its release asset has not changed since Sunday Dec 6 12:01 UTC.

### Q2. When does the source normally update, and when are weeks 12 and 13 expected?

Measured from our 94 refresh logs (the row count each run saw) and nflverse's own scrape logs:

- The bulk of a week (about 90% of its rows) first appears **Tuesday evening to Wednesday midday UTC**, in each of weeks 1-11 (the first of our runs holding it started Wed 13:25 to 20:22 UTC, roughly 32 to 39 hours after the Monday-night game; that bounds the landing, it does not time it). For week 12, the 10 Sunday-slate games were scraped in nflverse's **Wed Dec 2 18:00 UTC** run (its 12:00 run found nothing).
- The Monday-night game follows a day later (Thu Dec 3 12:00 UTC for week 12). The Thursday-night game lands about 2.5 days after kickoff (week 13's KC-LA: Sun Dec 6 12:00 UTC).
- nflverse polls every 6 hours (00, 06, 12, 18 UTC); our job's cron is Mon/Tue/Wed only, and GitHub starts it hours late (the Wednesday 11:00 slot actually started between 13:25 and 20:22 UTC in the last 11 weeks).

Expectation, stated as a pattern, not a promise (nflverse and PFR publish no schedule):

| Item | Expected in the feed | Visible to the 2.0 app |
|---|---|---|
| Week 13, 12 Sunday-slate games | Wed Dec 9, 18:00 UTC run (see 0.5) | the Wednesday refresh if it starts after about 18:10Z; else Mon Dec 14 |
| Week 13, Monday night DAL-SEA | Thu Dec 10, 12:00-18:00 UTC | Mon Dec 14 unless a retry runs |
| Week 12, the 5 stub games | **no reliable ETA; likely never** | stays a dash |

**Next check: Wed Dec 9 at 19:00 UTC (2 pm ET), then Thu Dec 10 at 13:30 UTC.** Check with the commands in section 4.

### Q3. Why can the refresh report success on a partial load?

1. `fetch_pfr_advstats.py` never compares what it loaded with what should exist. It logs `got N rows`, writes them, prints `DONE` and exits 0. Its only non-zero exit is an exception; it never uses exit code 3 ("not published yet") that other sources use.
2. `nflverse-stats-refresh.yml` `run()` stamps `ok` on exit 0 and the stamp detail is just the season string (`2026`).
3. The upstream scraper marks a game complete after its first successful scrape, even a thin one, and excludes it from every later scrape. A thin game is therefore a successful read for everyone downstream, and it is permanent.
4. Rows that cannot be mapped to a player are skipped silently with no threshold (6 of 5,079 today; harmless, but nothing would flag 600).
5. By design one failing source never fails the job (so the other sources and the stat-rank rebuild still run). That is right, but it means only an explicit coverage verdict can say "partial".

A real check (built in this PR, `pipelines/etl/lib/pfr_coverage.py`): for every REG game the schedule says is over (kickoff + 4 h and a result), both teams need **at least 6 feed rows** (healthy sides in 2025-2026 had 7 to 21, every stub 1 to 5) and, when snap counts are available, **at least 30% as many rows as defenders with snaps** (healthy minimum 0.37, median 0.74, stubs 0.25 or less). A game is then `complete`, `thin` or `missing`, and timed: normal lag is 72 h after kickoff (all 12 weeks fit), overdue is 120 h. The verdict is `complete`, `partial` or `unknown` (no schedule: never reported as complete), plus `complete_through_week` (11 today), and the load's unmapped share (alert above 2%).

### Q4. Do the gaps skew the ranks that are visible today?

Yes. The app withholds a rank when any game lacks the stat. Pool through week 13, with the app's own rule (`GET /api/position-season-stats?season=2026&through=13&group=...`, classified by `check_pfr_coverage.py --pool-url`):

| Group | Players | Ranked now (full) | Partial | None |
|---|---|---|---|---|
| DB | 375 | **77** | 242 | 56 |
| DL | 374 | 27 | 308 | 39 |
| LB | 207 | 26 | 130 | 51 |

Who is ranked: players whose every game has a row, which today means almost only players with **fewer games**. Backs: median 6 games and 197 defensive snaps ranked, against 9 games and 274 snaps among the excluded. Of 143 backs with 400 or more defensive snaps, 20 are ranked. Among the 77 ranked backs, 25 last played in week 12 and 0 in week 13 (only 10 backs have any week-13 pressure value at all).

Compared with ranking everyone who has a full set through week 11 (the last fully published week; 184 backs, 68 linemen, 78 linebackers):

- Backs: of the 10 leaders through week 11, **7 have no rank today**; only 3 of the top 10 and 5 of the top 25 appear in today's top. A back shown as DB 5 today would be DB 18 in the full pool; a back shown as DB 4 would be 11.
- Linemen: 5 of the top 10 have no rank today. Linebackers: 8 of 10.
- Rank order among the players who are ranked is faithful (Spearman 0.976 backs, 0.995 linemen, 0.992 linebackers against the same players' weeks 1-11 totals), so the shown numbers are not scrambled; they are **compressed into a small, short-career pool**, so they read as better than they are. The mean pressures per game is similar (backs 0.12 against 0.14), which is why order holds.
- Counting a total over fewer games is also not a fair like-for-like: that is why the app's rule is right and should stay.

What recovery buys (model estimate, not a measurement): partial players missing only weeks 12-13 whose week-12 team is not in a stub game: backs 70, linemen 29, linebackers 38. Using each group's weeks 1-11 omission rate (below), expected ranked counts after everything lands: **backs about 141 (upper bound 147), linemen 45 (56), linebackers 58 (64)**.

### Q5. Participation: how do we know he played, and what about kickers and punters?

**Defenders:** nflverse snap counts establish it. The snap file for 2026 is current through week 13 today (1,309 rows for the 28 teams playing; weeks 12 and 11 consistent), unlike the PFR defense feed, so participation is known for weeks the stat is not. Our `nfl_player_snaps` ingestion (`fetch_nflverse_weekly.py` `upsert_snaps`) has no position filter.

**Kickers and punters: yes, reliable.** The upstream 2026 snap file has 391 K rows and 386 P rows (plus 386 long snappers), about one per team-game (a second only when a team used two), every one with `st_snaps` above 0; only 2 kicker rows and 1 punter row show any offensive snaps. Comparing with D1 through the 2.0 pool: **all 391 kicker rows and 386 punter rows upstream are in our table with no gap, weeks 1-13** (`mfl_id` pool 39 K, 35 P), and all 391 kicker games also have a box row.

**One real hole:** 7 punter-weeks have snaps but no box-score row (week 1: 1, week 4: 1, week 9: 1, week 11: 2, week 13: 2; special-teams snaps 4 to 7). He was on the field and recorded no punt, the case the owner described. The app's `games` counts box rows only, so those games are not counted (not recorded as zero, but also not counted as games). A kicker who never kicked would be the same case; none exists this season (391 of 391).

**The rule that keeps missing distinct from zero** (implemented as `classify_cell`, tested; not yet used by the app):

| Situation | State | Counts as |
|---|---|---|
| The source reported a number | `value` | the number |
| The source reported 0 | `confirmed_zero` | zero |
| No row, and the game is not complete in the feed yet | `pending` | missing; may arrive |
| No row, the game is complete, snaps show he played | `not_listed` | **missing**, unless Keith rules it zero (decision 3) |
| No row, no snap proof | `unknown_participation` | missing |

For kickers and punters the same shape applies per stat source: a game counts as played when snaps show it (`st_snaps` above 0). His stat in that game is a **confirmed zero only when the stat's own source is proven loaded for that team-game** (the nflverse box row for kicking; the play-by-play load marker the Worker already uses for red-zone zeros, `nfl_team_weekly.rz_pass_att IS NOT NULL`, for FG distance and punts). Without that proof it stays missing. The punter-weeks above would then become games with 0 punts, once the marker proof is added in the Worker (a separate, owner-approved change).

## 3. Evidence that absent rows are not lag

Even in complete weeks, PFR lists a defender in some games and not others. Example, week 5: of the first 8 linemen in the pool with 30+ defensive snaps and 3 to 5 tackles and no feed row, each has rows in other weeks and his team has 11 to 20 rows that game. Over weeks 1-11, pool players with defensive snaps above 0:

| Group | Player-games with a row | Without a row | Without a row but with a sack or QB hit |
|---|---|---|---|
| DL | 1,637 | 876 (35%) | 4 |
| LB | 886 | 159 (15%) | 0 |
| DB | 1,976 | 186 (9%) | 0 |

The feed behaves as if it lists a player when he has a tracked event (target, pressure, hit, sack), so a missing row very probably means zero pressures. **Very probably is not confirmed**, so nothing here infers a zero. This is the structural reason only about 45 of 374 linemen can ever be ranked under today's rule, and it is decision 3.

## 4. Recovery plan

### Retry (design; production behavior unchanged until enabled)

- Every run is already idempotent and loads only changed rows (`D1Writer` changed-only), so a retry costs about 5,000 index reads and writes only what changed.
- **Gate:** `check_pfr_coverage.py --retry-gate` reads three public files and the last stamp from `GET /api/data-freshness` (public), and says `run` only when the feed has more complete games than the last load recorded. No D1 access in the gate.
- **Manual retry:** `retry_only: true` on `nflverse-stats-refresh.yml` runs the gate, then loads only `pfr_advstats`; the existing stat-rank rebuild (`position-season-stats-build.yml`) follows automatically.
- **Proposed cron slots (UTC), not added here** (the existing schedule test pins six): Wed 19:00, Thu 13:30, Thu 19:00, Fri 13:00, Sat 13:00, Sun 13:00. They land after nflverse's 18:00 and 12:00 runs. Without them a game that arrives Thursday waits until Monday.
- **Stop rule:** a thin game stops being retried 48 h after it becomes overdue (upstream will not re-scrape it); a missing game is retried at every slot until it lands.

### Alert

- `pipelines/ops/job_alert.py` (BL-I03): one `[data-alert] pfr-advstats-coverage` issue, updated on each failing run, a private Discord message only when `ALERT_DISCORD_ENABLED=1` (off by default), one recovery message, then the issue closes.
- **Alert condition:** a final game still thin or missing 120 h after kickoff (not acknowledged), a load whose unmapped share is above 2%, or a verdict of `unknown`. Today that is the five stub games, so enabling the alert opens one issue immediately; it names game ids and counts only.
- A person can accept a permanently thin game by adding its id to `pipelines/etl/config/pfr_acknowledged_thin_games.txt`; it then stops alerting and retrying but is still reported as incomplete.

### How we confirm values and ranks actually recovered (public reads, no D1 query)

1. **Feed:** `python3 pipelines/etl/scripts/check_pfr_coverage.py --season 2026`. Pass when `games_complete == games_final` for weeks through N (or the only incomplete games are acknowledged) and `complete_through_week >= N`. Quick cut without the script: `gh api repos/nflverse/nflverse-data/releases/tags/pfr_advstats --jq '.assets[]|select(.name=="advstats_week_def_2026.csv")|.updated_at'` must be after Dec 6 12:01 UTC, and week 13 should have about 400 rows (weeks 1-11 had 386-465).
2. **Load:** `curl -s -A check-client "https://upsmflproduction.keith-creelman.workers.dev/api/data-freshness?L=74598"`: the `pfr_advstats` row has a `last_run_utc` after the feed update, status `ok` (or `partial` only for acknowledged games), and, once coverage is on, a detail whose `games_complete` equals the feed's.
3. **Weekly row share** (values recovered, from our own table): of players with defensive snaps above 0 in week N, the share with a pressure row. Healthy weeks 1-11 ran 75-81% overall (linemen 60-70, linebackers 77-91, backs 89-95). **Threshold: week N is recovered at 70% or more overall; below 65% is a gap.** Today: week 12 is 57%, week 13 is 6%. Method: `GET /api/player-weekly-box?season=2026&mfl_id=<id>&L=74598` over the pool (about 960 cheap reads, a few rows each); a script for it is not part of this PR.
4. **Ranks:** `check_pfr_coverage.py --pool-url "<position-season-stats route>&group=DB"` (also DL, LB). The route only answers once the stat-rank rebuild has run after the refresh (it returns 404 "not available yet" in between; its `built_utc` must be after the load). Pass when the `full` count reaches at least 90% of the expected figure: **backs 127, linemen 40, linebackers 52** (from the model estimate above) with no player losing a rank (`recovery_check`). Today: 77, 27, 26.
5. **Spot check:** Cam Lewis (MFL 15140) should show pressures for weeks 12 and 13 if his games are in published games; his week-12 game (CHI-DET) is one of the five stubs, so he will **stay a dash** unless decision 2 changes that.

## 5. Proposed one-time actions (nothing done; each needs Keith's go)

- **No repair or backfill of D1 is needed.** Our rows equal the feed. When nflverse publishes, the normal refresh upserts only the new rows. If a run is wanted outside the schedule: `gh workflow run nflverse-stats-refresh.yml -f retry_only=true` (expected writes after week 13 lands: roughly 400 rows in `nfl_player_weekly` and 400 in `nfl_player_weekly_ext` for def payload, one `etl_runs` stamp, plus the rank rebuild's changed parts; the 44k reads of the rebuild are existing cost). This dispatches a production workflow, so not run.
- **Enable the check (no code change):** repository variable `PFR_COVERAGE_MODE=report` first (prints and records, never changes the exit code); after one clean week `enforce` (exit 4 stamps `partial`). Add `PFR_COVERAGE_ALERT=1` for the issue. Discord stays off unless `ALERT_DISCORD_ENABLED=1` and a target is set.
- **Side effect to know:** the Stats Workbench reads an unknown status as "unknown" freshness (not healthy, not failed); `partial` is therefore harmless but shows as such. A one-line mapping is a separate UI change.
- **Interaction:** draft #1518 (update-only PFR writes) edits the same file; the hunks are separate. If it merges, the loader's `mapped_rows` counts rows that map to a player, not rows applied; count applied rows then.

## 6. What I did not verify

- No direct D1 read (used public Worker routes, which read the same tables). No look at the 2.0 phone UI (no UI change here).
- The new workflow wiring was checked statically and with stubs; it has not run in Actions. Nothing was dispatched.
- The ETA is a pattern from 12 weeks, not a published schedule; upstream can be late or never fill a game.
- The structural-omission figures use the 2.0 pool (accepted id-map players with a team-set box row), not every player in the feed.

## 7. Files in this PR

- `pipelines/etl/lib/pfr_coverage.py`: the pure check, retry plan and gate, alert status, missing-is-not-zero helpers.
- `pipelines/etl/scripts/check_pfr_coverage.py`: read-only command line (feed check, retry gate, route pool).
- `pipelines/etl/scripts/fetch_pfr_advstats.py`: opt-in coverage step after the rows are written (`--coverage off|report|enforce`; default off).
- `.github/workflows/nflverse-stats-refresh.yml`: exit code 4 stamps `partial`; retry gate and `retry_only`; alert step. All off unless repository variables are set; no cron slot added.
- `pipelines/etl/scripts/check_pfr_participation.py`: read-only participation counts (defenders, kickers, punters) and the id-join check.
- `pipelines/etl/scripts/replay_pfr_recovery.py`: the local replay (real loader, coverage step and Worker builder on a throw-away SQLite replica).
- Tests: `pipelines/etl/scripts/test_pfr_coverage.py` (fixture of public counts, no network), `tests/pfr_coverage_workflow.test.mjs`, `tests/pfr_def_pressures_recovery.test.mjs` (the Worker's builder: missing stays missing, recovers when the game arrives).

## 8. Decisions needed

Ruled by Keith 2026-12-09: **start in report mode; show the first real run before enforcement or alerts** (decision 1 below, narrowed accordingly).

1. **Turn the check on in report mode** (`PFR_COVERAGE_MODE=report`, no alert, no enforcement). Recommended, after review and merge of #1710. Enforcement and `PFR_COVERAGE_ALERT=1` come after he has seen a real run (0.8).
2. **The five stub games:** (a) acknowledge them and keep the gap, (b) support the upstream re-scrape request in `nflverse/nflverse-pfr` issue 48 (a public comment under his account: his call, not made here), (c) fill from another source (not designed). Recommend (b) then (a). Without a re-scrape they stay stubs.
3. **Players PFR does not list in a complete game** (1,811 defender-games, 24%): keep them missing, or count them as zero pressures when snaps show he played. Recommend keep missing for now. Unchanged from the earlier report.
4. **Use PFR's season totals?** As a cross-check only (recommended), or to fill season totals for ranks. It cannot assign a week.
5. **The 20 stub rows already in D1** (5 games, pressures = sacks, zeros for targets, completions and missed tackles): (a) leave them, (b) keep stub rows out of the loader from now on and null the 20 existing player-games. Recommend (b); the repair is below and is a D1 write.
6. **Participation in the app and Worker** (a separate approved change, not in this PR): count a game from snaps when there is no box row (7 punter-weeks, 743 defender-games), and treat an absent K/P stat as a confirmed zero only when the source is proven loaded (`classify_kp_cell`).
7. **Add the six retry slots** (Wed 19:00, Thu 13:30, Thu 19:00, Fri, Sat, Sun 13:00 UTC), editing the schedule test deliberately. Recommend yes; this week shows why: the scheduled Wednesday run can start before nflverse's 18:00Z run, and then week 13 waits until Monday.

## 9. Prepared, NOT run: repair of the 20 stub player-games (needs decision 5 and a go; #1455 pause applies)

Prepared by `pipelines/etl/scripts/plan_pfr_stub_repair.py` (read-only; reads public files, writes plain files; tested round trip in `test_plan_pfr_stub_repair.py`). Outputs from the Dec 9 11:00 UTC feed: `rows.csv`, `dry_run.md`, `backup.sql`, `apply.sql`. Nothing was applied.

**Exactly which rows.** 20 player-games, all season 2026 week 12, in 10 thin sides of 5 games. Player, MFL id, game and the value of every field now (the 20 are listed row by row in the decision comment on #1709 and in `dry_run.md`).

**Which fields become NULL (unavailable), and why.** In a stub row only the sack is real. For each row: `def_pressures`, `def_missed_tackles`, `def_missed_tackle_pct`, `def_completions_allowed`, `def_passer_rating_allowed`, `def_yards_allowed` (all in `nfl_player_weekly`) and `def_targets` (in `nfl_player_weekly_ext`) are set to NULL. The sack itself (`def_sacks`, from the box score, a different source) is not touched. Never a guess, never 0.

**Effect on the app today.** None of the 20 holds a pressure rank now (each already lacks values for other games), so no rank is lost. What changes: their shown season pressure total no longer includes a sack-only game, and their completions/targets/missed-tackle totals no longer include false zeros. The 20 become fully "missing" for that game, which is what they are.

**Dry run (before -> after).** Every field in `dry_run.md` reads `value -> NULL`. Example: Micah Parsons, GB at LA: pressures 1 -> NULL, targets 0 -> NULL, completions allowed 0 -> NULL, missed tackles 0 -> NULL, yards allowed NULL -> NULL.

**Originals preserved before any change.** (1) `backup.sql` holds two SELECTs (the 20 rows of each table); the approver runs it first and saves the output as `backup.json` (one file, public statistics only, safe to attach to the PR). (2) The plain-file `rows.csv` is the feed's copy of the same values (D1 equals the feed; checked for pressures, completions allowed and missed tackles through the public route).

**Guarded apply.** `apply.sql` is 40 single-row UPDATEs by primary key `(season, week, gsis_id)`. Each fires only while the stub value is still there (`AND def_pressures = <stub value>`; `AND def_targets = 0`), so a later complete load is never overwritten. No schema change, no DELETE, no transaction needed. Expected: about 40 rows read, 40 written (columns are not indexed).

**Reverse.** `plan_pfr_stub_repair.py ... --reverse-from backup.json` writes `reverse.sql`: UPDATEs that restore the exported originals, each firing only while the cell is still NULL. The test applies, then reverses, and compares every row with the original.

**Order, and why the loader needs one more change first.** The next loader run would write the 20 stub rows back (NULL differs from the feed value, so changed-only writing rewrites them). So: (1) the loader runs with `PFR_COVERAGE_QUARANTINE=1` (built, opt-in, off by default, tested: rows of a thin SIDE are not written; the complete side of the same game is), (2) the backup export, (3) `apply.sql`, (4) verify the 20 rows read NULL and that through-12 and through-13 pools are otherwise identical. Quarantine needs the code on `main` to run on schedule, so it is part of the same approval as the repair.

**Not done / not claimed.** `def_targets`, `def_passer_rating_allowed` and `def_yards_allowed` in D1 were not read directly (no D1 read was run); the backup export is what proves them.


## 10. The one approved report-mode run: plan, checks, abort criteria (Keith's scoped exception to #1455, 2026-12-09)

**How (least invasive).** `gh workflow run nflverse-stats-refresh.yml --ref claude/pressure-feed-coverage-a8bf93 -f retry_only=true -f coverage_mode=report`.
- The workflow already exists on `main`, so GitHub accepts a dispatch from a branch; the branch's copy of the file defines the new `coverage_mode` input (blank or `report`; `enforce` cannot be chosen from the form). No repository variable is set, so nothing persists after the run. `PFR_COVERAGE_ALERT` is unset (no alert issue, no Discord). The branch is `main` plus this PR's changes only (merge base is `main`'s tip), so the run executes `main`'s code with the opt-in additions. #1710 is not merged.
- `retry_only=true` loads only `pfr_advstats` (every other source is skipped untouched) and first runs the retry gate, which reads the current stamp; the stamp carries no coverage text yet, so the gate runs the load "to record it".
- Followers: `position-season-stats-build.yml` and `leaderboard-current-season-rebuild.yml` start by themselves when the refresh completes (that is how every refresh behaves; they run from `main`).

**Expected D1 rows (estimate from the feed; D1Writer writes only changed rows, `docs/D1_QUERY_RULES.md`).**

| What | Rows |
|---|---|
| Unchanged rows re-sent (weeks 1-12 and week 13 already loaded; about 10k def/rec/rush/pass rows plus 5k ext) | read only, 0 written |
| New week 13 rows (the 12 games of the Sunday slate and Sunday night; Monday night follows Thursday) | def about 350 (+ about 350 `def_targets` in ext), rec about 195, rush about 100, pass about 30: **about 1,000 written** |
| `etl_runs` stamp | 1 |
| Stat-rank rebuild (`position-season-stats-build`) | about 47,000 read; about 58 written (2 windows x 28 parts + meta, only if sums changed) |
| Leaderboard rebuild | normally "no_change" for all five boards (about 0 read/written); worst case if it rebuilds all five: about 1.44 M read |
| **Total new writes** | **about 1,100 (limit 100,000 a day; today so far 6,258)** |

(Per-game means from weeks 9-11: def 29.5, rec 16.2, rush 8.4, pass 2.5 rows. The real counts are in the feed at dispatch time and will be reported.)

**The 20 stub rows are not written differently.** D1 equals the feed for them, so changed-only writing skips them (0 rows). Quarantine is off (variable unset), so nothing leaves them out either. They are exactly as today after the run; the report will compare them.

**Right before dispatch (all must be true; otherwise do not dispatch and report):**
1. `advstats_week_def_2026` release asset updated after Wed Dec 9 18:00 UTC and the read-only check shows week 13 with at least 12 of 14 games complete (all of the Sunday slate). If only some games are in, wait for the next nflverse run (Thu 12:00 UTC, Monday night).
2. No `nflverse-stats-refresh` run in progress or queued (the workflow's concurrency group would queue behind it).
3. `python3 scripts/d1_usage.py 1h`: rows written today under 90,000.
4. The branch head on GitHub equals the tested commit.

**Abort / stop criteria:** cancel the run (`gh run cancel`) and report if it exceeds 15 minutes (a pfr-only run takes minutes), any wrangler step errors repeatedly, or the log shows more than 3,000 rows written for `pfr_advstats`. After the run, stop and report (no second run) if: the stamp is missing, not `pfr_advstats`-only, or its status is `error`; the 20 stub rows differ from today; the through-12 rank pools differ from the baseline saved before the run; any other source's stamp moved; or new writes in the usage counter exceed 5,000.

**Verified afterwards (public reads and the usage counter only):** `etl_runs` row for `pfr_advstats` (status `ok`, detail starting `v1 verdict=...`); the coverage verdict by week; new week 13 rows through the public weekly route; the 20 stub rows unchanged; through-12 pools identical to the baseline (`/api/position-season-stats`), through-13 pools changed only where week 13 pressures arrived; the stat-rank rebuild's `built_utc` after the load (the route answers "not available yet" in between, which is the designed behavior); `python3 scripts/d1_usage.py 1h` delta.

## 11. Week 12 root cause: the chain, link by link

| Link | What happened | Evidence | Verified how |
|---|---|---|---|
| 1. PFR game page | The five games were played Wed-Fri (Nov 25-27). Later the pages hold full defense tables: PFR's season table already counts all five games | `advstats_season_def` (Dec 9 06:01Z): games played equals scheduled for all 32 teams; 3,488 pressures against 3,173 in the weekly feed | public file; PFR pages not opened (terms limit automated access; issue 48's author says the tables are complete there) |
| 2. nflverse scraper | Scraped the five games 52.7-66 h after kickoff (Sat Nov 28 12:00Z to Mon Nov 30 12:00Z) and got only sack rows in the defense table; the other three tables had columns, so the game was accepted and listed in `scraped_games.csv`; listed games are never requested again | `advstats_raw/scraped_games.csv` lists all four stat types for each; feed rows 1-5 per side, all sack rows (sacks 0.5/1/2, pressures = the sack rounded up, hurries/hits/targets/completions/missed tackles 0, yards blank); nflverse run logs Nov 28-Dec 9 | public files and run logs |
| 3. Release asset | `advstats_week_def_2026` (csv, parquet, rds) holds those rows; last replaced Sun Dec 6 12:01Z | release metadata | public |
| 4. Our loader | `nflreadpy.load_pfr_advstats(2026, "def")` read exactly that file; no URL, filename, season-type or filter bug; D1 equals the feed (20 of 20 stub rows checked) | loader code; public weekly route | public route |

**Can the five games be recovered?**
- **Upstream (the only real fix):** the five game ids must be removed from `scraped_games.csv` (and the release's `advstats_game` data) so a normal 6-hourly run requests them again; PFR's pages then hold the full tables and the next run fills them (about 6 h later). Nothing in the pipeline does this by itself, and the 2025 stubs were never corrected. Issue 48 already asks for it; a public comment from Keith would be the lever (separate decision, not made).
- **Ourselves:** we have no write access to nflverse's data. Scraping PFR ourselves is not recommended (terms of use; nflverse itself was blocked in November). The season totals give a cross-check on the sum, but cannot be split by week, so they cannot fill a week's cells or ranks.
- **Meanwhile:** leave the five games partial and labeled partial; null the 20 unsupported cells (section 9) so nothing shows a false zero.

## 12. Refresh, retry and "overdue" rules, from the real arrival pattern

Evidence: 17 games with an exact window all appeared 52.7-72 h after kickoff, in the next 6-hourly nflverse run (run times 00/06/12/18 UTC). Sunday 1 pm games arrive at 72 h (Wed 18:00Z), Sunday 4 pm and night games Wed 12:00-18:00Z, Monday night and regular Thursday games about 59 h later.

| Question | Rule (implemented in `lib/pfr_coverage.py`) | Value |
|---|---|---|
| Is a game over? | kickoff + 4 h | |
| Is a finished game incomplete? | a side has fewer than 6 rows, or fewer than 30% of its defenders with snaps; no rows at all = missing | 6 rows / 30% (stubs: 1-5 rows; healthy minimum 7 rows, 37%) |
| Is it late? | now past kickoff + 72 h | normal arrival is 52.7-72 h |
| When do we look again? | retry slots (UTC): Wed 19:00, Thu 13:30, Thu 19:00, Fri 13:00, Sat 13:00, Sun 13:00 (proposed; the six existing cron slots stay) | each follows an nflverse run; a retry run costs about 5,000 read-only comparisons and writes only changed rows |
| When is it overdue? | now past kickoff + 120 h (5 days) | opens the data-alert (when alerts are on) |
| When do we stop retrying? | a THIN game 48 h after it became overdue (kickoff + 168 h); a MISSING game is retried at every slot until it lands | upstream does not re-scrape stubs; a person decides |
| When is it acknowledged? | its game id is in `pfr_acknowledged_thin_games.txt` | silences the alert, not the label "partial" |

## 13. The participation table (who played, and zero versus missing)

| | Defenders (pressures) | Kickers (field goals) | Punters (punts) |
|---|---|---|---|
| Played is established by | `defense_snaps` above 0 in nflverse snap counts | `st_snaps` above 0 | `st_snaps` above 0 |
| Join to our ids | 917 of 921 map to an MFL id (4 unmapped) | 777 of 777 K/P snap rows map | same |
| Played, has the stat | 1,981 with pressures above 0 | 352 with attempts | 378 with punts |
| Played, **confirmed zero** (source proven loaded, stat is 0) | 3,026 (feed row says 0) | 39 (box row carries an explicit 0 attempts) | 8 (play-by-play loaded for the team-game, no punt) |
| Played, **missing** (never zero) | 1,811 not listed in a complete game; 504 pending (week 13, in lag); 175 source gap (week 12 stub games, overdue); 20 stub rows (understated, nulled by the repair) | 0 | 0 |
| No snap evidence | not counted as having played; stat stays missing | same | same |
| Total | 7,517 defender-games | 391 | 386 |

Rule: a player is "played" from participation (snaps), never from the stat. Played with no pressure, field goal or punt is a confirmed zero only when the stat's own source is proven loaded for that game; otherwise it is missing. A player without participation evidence, or in a game the feed lacks, is missing. Worker/app gap (decision 6): 7 of the 8 punter zeros and 743 defender-games have snaps but no box row, so the Worker does not count those games today.

## 14. Correction and the held-games quarantine (2026-12-10)

**Correction to sections 0, 2 and 11.** They say only the defense table was incomplete. That was wrong. For the five week 12 games, the
rushing, receiving and passing files have the right number of rows but no charting: yards after contact, broken tackles, drops, bad throws,
blitzes and hurries are 0, and "times pressured" equals sacks. D1 holds those values. In the 2026 feed (192 games) exactly these five show
it. The coverage rule counts rows, so it does not catch this; `uncharted_games()` does.

**The quarantine, widened.** `pipelines/etl/config/pfr_held_games.txt` lists the five games. `fetch_pfr_advstats.py` now loads all four files
before writing and writes none of a listed game's rec, rush, pass or def rows until `held_games()` can prove it is charted: rows in all four
files, rush, pass and def charted, and at least six def rows for each team. A game releases itself; no edit or variable is needed. A missing
list stops the load, and a stat type that was not loaded keeps the game held.

| Next load | Week 12 values overwritten on a local copy that holds a correction |
|---|---|
| Loader as on `main`, after a backfill | 189 |
| Loader as on `main`, after blanking | 501 |
| This branch, either case | 0 |

When nflverse re-scrapes a game, its values load normally and replace whatever is in D1 for that game's feed rows.

The opt-in `--coverage-quarantine` now also leaves out every row of any uncharted game, and writes no def row if the feed cannot be judged
(before, a failed check wrote everything).

Tests: `test_pfr_held_games.py` (runs the real loader on a local database), `test_plan_pfr_stub_repair.py` (now covers the rushing case).

**Source data and use.** Whether values read from Pro Football Reference may be loaded is an open decision. No such value is in this
repository. Section 9's blank-it plan, extended to the rushing, receiving and passing zeros, uses only nflverse files and D1.


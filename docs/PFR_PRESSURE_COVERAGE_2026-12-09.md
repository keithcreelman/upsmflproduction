# Pressure stats: weeks 12-13 gap and coverage check (read 2026-12-09, 09:00 UTC)

Scope: why `def_pressures` is missing for the latest NFL weeks, what a real coverage check, retry and alert look like, and what the visible ranks mean today. Read-only: public GET routes of the Worker, public nflverse files, and GitHub Actions logs. Nothing was run against production, no workflow was dispatched, no D1 read or write. Every number below is public football data (counts and game ids); no private data.

## 1. Plain English

- **The gap is upstream, not ours.** Our load matches the source row for row. nflverse has not published most of week 13 (1 of 14 games) and five of week 12's 16 games are in the source only as 1 to 5 stub rows, not the ~15 per team a real game has.
- **Week 13 should mostly arrive today, Wednesday Dec 9, between about 12:00 and 18:00 UTC** (the Monday-night game a day later). That is the pattern in every one of the 12 weeks this season. We only see it after our own refresh runs after that, which is likely this afternoon or evening, otherwise **Monday Dec 14**.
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

- The bulk of a week (about 90% of its rows) first appears **Tuesday evening to Wednesday midday UTC**, in each of weeks 1-11 (the first of our runs holding it started Wed 13:25 to 20:22 UTC, roughly 32 to 39 hours after the Monday-night game; that bounds the landing, it does not time it). For week 12, the 11 Sunday games were scraped in nflverse's **Wed Dec 2 18:00 UTC** run (its 12:00 run found nothing).
- The Monday-night game follows a day later (Thu Dec 3 12:00 UTC for week 12). The Thursday-night game lands about 2.5 days after kickoff (week 13's KC-LA: Sun Dec 6 12:00 UTC).
- nflverse polls every 6 hours (00, 06, 12, 18 UTC); our job's cron is Mon/Tue/Wed only, and GitHub starts it hours late (the Wednesday 11:00 slot actually started between 13:25 and 20:22 UTC in the last 11 weeks).

Expectation, stated as a pattern, not a promise (nflverse and PFR publish no schedule):

| Item | Expected in the feed | Visible to the 2.0 app |
|---|---|---|
| Week 13, 12 Sunday games + Thursday's | Wed Dec 9, 12:00-18:00 UTC | the Wednesday refresh if it starts after that; else Mon Dec 14 |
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
- Tests: `pipelines/etl/scripts/test_pfr_coverage.py` (fixture of public counts, no network), `tests/pfr_coverage_workflow.test.mjs`.

## 8. Decisions needed

1. **Turn the check on (recommended): `PFR_COVERAGE_MODE=report` and `PFR_COVERAGE_ALERT=1` after merge.** It opens one alert for the five stub games.
2. **The five stub games:** (a) acknowledge them and keep the dash for those players, (b) ask nflverse upstream to re-scrape them, (c) fill from another source (not designed). Recommend (b) then (a).
3. **Players PFR does not list in a published game** (about a third of linemen): keep them missing (no zero), or treat a game that is complete in the feed plus snaps above 0 as zero pressures. The data says zero is very probably right (4 of the 1,221 unlisted player-games in weeks 1-11 had a sack or hit), but it changes who gets a rank and is a league-fairness call. Recommend: keep missing for now; revisit after one clean week of the check.
4. **Add the six retry slots** (Wed 19:00 to Sun 13:00 UTC), editing the schedule test deliberately. Recommend yes; without them Thursday arrivals wait until Monday.

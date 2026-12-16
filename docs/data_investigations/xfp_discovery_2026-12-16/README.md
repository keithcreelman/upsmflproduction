# UPS Expected Fantasy Points (xFP): discovery and validation

**Date:** 2026-12-16. **Classification:** discovery (enhancement prerequisite), docs only. **Tracking:** #1283. Index row via #1503's handoff register.
**Scope kept:** no model built, no D1 read or write, no pipeline, Worker, schedule or UI change, no deploy. Owner-facing xFP stays Not Available.
**Data used (all cached once, offline):** nflverse `ff_opportunity` weekly 2006–2026 (to Week 14), nflverse box scores and 2026 play-by-play, nflverse/DynastyProcess player IDs. Official UPS weekly scores for 2012–2025 come from a local copy of the MFL history database. 2026 Weeks 1–14 scores, rosters and free agents come from public MFL exports cached on 2026-12-14. No PFR or Sports Reference page or PFR-sourced field was used.

Reproduce: the scripts in `scripts/` run in order (`build_panel.py` first). They read three paths from environment variables: `XFP_DATA`, `UPS_HISTORY_DB` and `UPS_2026_CACHE`. Aggregate result tables are in `results/`. The cached inputs and the joined panel are kept in Keith's private outputs folder (custodian: Keith), not in this public repo.

---

## 1. Executive summary

**Plain English.** xFP isn't missing because of the front end. It was deliberately gated, and nobody ever defined what "checked and signed off" means. Then the weekly data job died with the UPS Center automation on 11-24, so the data stops at Week 11. The existing method is broadly sound for receivers and running backs, but it has fixable defects:
- QBs run about 2.4 points a game "below expectation" almost across the board.
- Zero-touch games are dropped from the math.
- Two different "over expectation" definitions are live in the platform at once.

The validation also says something the brief assumed away. xFP is **not** a better forecast than a player's own points, except in small samples. The over/under-expectation number is **mostly luck** (the touchdown part entirely). Ranking UPS free agents by xFP found no better pickups. Pregame projections already beat xFP for next week.

**So the recommendation is:** ship xFP as an *explanatory usage* figure (what his role is worth), not as a predictor or a buy/sell signal. Fix the four defects, feed it from one scheduled static file (no D1), and gate it on the measurable criteria in §12. QB, RB, WR and TE only. IDP, K and P stay Not Available, with simpler opportunity metrics (§6).

**Headline numbers** (official UPS points, out of sample 2021–2025 unless stated):

| Question | Finding |
|---|---|
| How much of a week does usage explain? | Weekly R² of official points on xFP: QB 0.56–0.58, RB 0.66–0.70, WR 0.62–0.64, TE 0.66–0.73 |
| Is xFP calibrated? | RB/WR/TE: actual ÷ expected = 0.97–1.05 every season 2009–2026. **QB: below 0.99 in 17 of the 18 seasons 2009–2026 (median 0.96; only 2015 was above 1.0)**, so passing pieces are over-priced by about 4%. On top of that, sacks, fumbles and pick-sixes cost QBs about 1.8 a game, and xFP doesn't price them. |
| Is xFP a better forecast of rest-of-season points than actual PPG? | Only with ≤3 games (RB −0.44 MAE, WR −0.21) or a last-4-games window (WR −0.37, TE −0.45; bootstrap CIs exclude 0). With 6–9 games: no difference. QB: never better. A 50/50 blend is best or tied almost everywhere. |
| Is "Over Expectations" a skill? | Barely. Full-season reliability 0.09–0.22, year-over-year 0.16–0.21. **The TD part is ~0 (luck).** The catches/yards/first-downs part is modestly repeatable (0.20–0.38). |
| Does xFP find waiver gems in UPS? | No. Top-5 UPS free agents by last-3 xFP averaged the same next-4-week PPG as top-5 by actual points (2021–2025: RB 3.6 vs 3.6, WR 6.2 vs 6.6, TE 4.5 vs 4.3). |
| Does xFP help lineups (#1283's ask)? | No. For next week, MFL's pregame projection beats trailing xFP at every position in 2026 (MAE QB 9.38 vs 10.01, RB 5.34 vs 5.46, WR 5.45 vs 5.57, TE 4.70 vs 4.81). |

---

## 2. Existing-work inventory (verified 2026-12-16)

| Piece | Where | Works? | Validated / approved | Status |
|---|---|---|---|---|
| `score_offense` (UPS re-score of ffopportunity) | `pipelines/etl/scripts/build_nfl_xfp.py` (main) | Yes | Option A `bonuses=False` variant exists **only on beta branches** (156c174c), not main | Two versions of one function |
| Season xFP for the Stats Workbench | `site/stats_workbench/nfl_xfp_2025.json` + `xfp_reliability.json`; workbench columns xFP, ±, TD±, Eff±, Sustainable±, vs Self, Buy/Hold/Sell | Yes, **2025 only**; never rebuilt for 2026 | Not independently validated; Buy/Hold/Sell never approved as a rule | Stale; manual build |
| Reliability calibration | `calibrate_xfp_reliability.py` (2006–2025) | Runs | **Contaminated:** 2006–2008 nflverse targets miss incompletions (WR actual÷expected 1.6–1.8) | Must exclude 2006–08 |
| Personal baselines | `build_xfp_baselines.py` | Runs | Scores every season 2006–2025 with **2026 rules** (TE 1.5, RB 0.8, all first downs), so pre-2025 TEs and pre-2018 RBs are mis-scored | Fixable |
| Weekly xFP files | `site/wire/data/xfp_2026_wkNN.json` | Main: Weeks 1–10. Beta branches: 1–11 (with `xfpBase`/`fpBase`). **Weeks 12–14: never fetched.** | Codex reviewed #1562; Keith ruled option A (12-01) | Pipeline orphaned |
| Weekly fetch | `wire_xfp.py fetch`, step 4 of `ups_center_auto.py` (LaunchAgent) | Works when run | Needs a **production-D1** crosswalk read, so each run needed Keith's go | LaunchAgent disabled 11-24; not in `nflverse-stats-refresh.yml` |
| UPS Center use | `weekly_recap.py` over/under tables, Bust & Bargain usage | Worked Weeks 1–10 | Over/under = **full MFL − xFP** (old definition) | Weeks 12–15 published with 0 xFP mentions |
| 2.0 app R31 | `apps/mobile2027` on `claude/beta-live-2027`: `deriveXfpSeason`, `modelSlots`, pinned `shared/xfp_season.pure.js` | Test target only | Codex CLEAN at 156c174c; Keith ruled option A; Test deploy approved | **On the Beta branch but gated**: the Beta build ships no copy |
| #1598 | Beta hides the xFP row; Help: "being checked against UPS scoring … once that check is signed off" | Released | Keith 12-03 "Hide for now" | The "check" was never defined |
| Draft PR #1562 | `claude/beta-r31-xfp` @156c174c | — | — | Open draft, but its commits are already in `claude/beta-live-2027` through integration merges. Not on main. |
| `claude/beta-xfp-activation-ed97b1` | local only | — | — | **Empty**: points at 6e41c90c (R31's base). Abandoned stub. |
| `claude/test-combined-r32-xfp` | test-only merge | — | — | Superseded test-site branch |
| Desktop 2.0 (#1739) | `docs/ups3/GATE1*.md`, prototype | Hard-coded "Not available" | — | No real code |
| D1 / Worker | none | — | — | **No xFP table or route.** Planned `nfl_player_xfp` (docs/nfl_advanced_stats_plan.md) was never created. `asof.py` declares `nfl_player_ff_opportunity_season` with no writer. |
| Related usage data | D1 `nfl_player_redzone`, `nfl_player_snaps`, `model_player_week_features`; routes `/api/advanced-stats-leaderboard` (target/air-yard/RZ/GL shares) | Live | — | `model_player_week_features` and `nfl_player_routes_weekly` are stored but read by no route |
| Decision register | — | — | **No xFP row.** The 12-01 option A ruling lives only in #1562, DECISIONS.md and memory | Gap |

**Calculated but not stored:** rest-of-season and blended values; the components decomposition for 2026; any red-zone conversion vs expected.
**Stored but not reachable:** the Week 11 file and option A fields (beta branches only); `model_player_week_features`; 2025 workbench xFP (desktop only).
**Abandoned or superseded:** the activation branch, the first R31 definition (full MFL − xFP), the "standard PPR" plan in `nfl_advanced_stats_plan.md`, and the planned D1 `nfl_player_xfp`.

---

## 3. Root causes of "Not Available"

1. **No sign-off definition (the real blocker).** DECISIONS.md requires Keith's activation go. #1598's Help promises figures "once that check is signed off". Nobody ever wrote down what the check is, so there was nothing to pass. §12 proposes it.
2. **The data pipeline was a side effect of another job.** The weekly fetch ran only inside the UPS Center LaunchAgent, which was disabled 11-24. It was never added to the scheduled nflverse workflow, which already pulls player IDs Monday to Wednesday. The data stops at Week 11 (beta) or Week 10 (main).
3. **The fetch needs a production D1 read** (crosswalk). That made each weekly run need a separate go. The repo's own offline ID map (`build_player_id_map`, used by #1755) or a committed crosswalk snapshot avoids this.
4. **Delivery by rebuild.** The app pins a build-time copy, so a new week needs fetch → re-pin → rebuild → deploy. Each step needs approval. A weekly figure can't live on that path.
5. **Split code and definitions.** Option A exists only on beta branches. Main's Wire and Workbench still use full MFL − xFP. So two "over expectation" numbers exist, and the Workbench's xFP is 2025-only.
6. **Unresolved method defects nobody had measured:** the QB bias, zero-opportunity games dropped, era scoring misapplied in history, and 2006–08 data in the calibration (§4–§5). Before this report, no predictive validation existed.

---

## 4. Methodology (existing, documented for independent review)

**Upstream model.** nflverse `ff_opportunity` (ffverse ffopportunity) uses xgboost models trained on nflverse play-by-play **2006–2020**. Every target, carry and pass gets expected completions, yards, TDs, first downs, two-pointers and interceptions from its situation (the docs confirm the algorithm and window; features beyond the vignettes aren't documented). Only model version "latest" is published, with no retraining note. **2021–2026 is out of sample** for the upstream model, which is why the tests below report 2021+ separately.

**UPS re-score.** Each player-week's expected and actual pieces are scored by `score_offense`:
- 0.04 per pass yard and 0.1 per rush or receiving yard, plus yardage tiers
- TD 6, INT −2, two-pointer 2
- first downs 0.2
- receptions: TE 1.5, RB 0.8, others 1.0

**Not priced:** sacks and sack yards (−0.1 per yard), fumbles lost (−2), pick-six thrown (−4), the 50+ yard TD bonus (+1), returns, and the 60-point game bonus.

**UPS scoring eras, verified from MFL's per-season rules files.** The canon (`docs/league_context_v1.md` §4) marks some of these "DETAIL NEEDED". Each is confirmed here by re-scoring nflverse box scores against official points:

| Rule | 2011–2017 | 2018–2020 | 2021–2024 | 2025–2026 |
|---|---|---|---|---|
| RB reception | 0.75 | 0.8 | 0.8 | 0.8 |
| TE reception | 1.0 | 1.0 | 1.0 | **1.5** |
| First downs | **receiving only** (`1C`) | receiving only | **all** (pass, rush, rec) | all |

- **Evidence for the first-down break.** In 2019, re-scoring RBs with receiving-only first downs matches official points exactly 71% of the time; with all first downs, 22%. In 2021 it flips: QBs match 81% with all first downs and 7% without.
- **Consequence.** Any UPS history must be scored per era. The tests here use the season's own rules (`xfp_era`). `build_xfp_baselines.py` does not.

**Matched-games rule (R31, MAT-1).** Only games with both an MFL score and an xFP row count.
- **Problem found.** #1755 shows an MFL score row means the player played. 1,390 of 5,433 offensive MFL score rows in 2026 have no opportunity row because the player had no target, carry or pass. Rule MAT-1 drops those games, so a zero-opportunity game is treated as missing data. That inflates xFP PPG for part-time players: 83 of 304 rostered offensive players are affected. Example: Roschon Johnson's xFP PPG is 7.3 on 5 of 12 games, but 3.0 counting all 12.
- **It also mixes denominators on one card.** PPG uses every MFL game, but xFP PPG uses matched games only.
- **Fix.** If the player's team game is in the upstream data and the player has an MFL score row, count it as zero opportunity (xFP 0). Keep "missing" for a team game the upstream hasn't published, or an unmatched ID.

**Bonus handling (MAT-3).** Applying the yardage tiers to expected yards under-prices bonuses by 0.06 (RB) to 0.09 (WR) points per game, because a bonus is nonlinear. Option A (no bonus on either side) is a sound choice. The alternative is an empirical expected bonus per expected-yards bucket, which is cheap and measured (`analyze_a.py` §B). This isn't worth reopening.

**Simpler baselines compared.**
- **Raw opportunity counts:** least squares on targets, carries, air yards and pass attempts, fitted on 2021–22 and tested on 2023–24. They match ffopportunity for RB and TE rest-of-season prediction (TE MAE 2.25 vs 2.34 at Week 8) and trail for QB and WR.
- **So.** ffopportunity's value over counts is explanation (where and how the work happens) more than prediction. That argues against building a UPS-specific model: the ceiling is low and the maintenance is real.

**Leakage and target checks.**
- Inputs use only plays in the window. The upstream model saw 2006–2020 outcomes, so tests are reported out of sample (2021–25).
- The target is official MFL UPS points, not re-scored nflverse points.
- Upstream data revises past weeks: the stored Wire `xfp` differs from a 11-30 re-pull by a median 0.05, p90 0.40 and max 3.30 points. Storage must keep a fetch timestamp and hash.

---

## 5. Validation report

All results come from scripts in `scripts/`; tables are in `results/`.

**5.1 Weekly fidelity** (`a1.py`). Official UPS points vs `xfp_era`, by position and era:

| Position | Weekly R² (by era) | Bias: official − xFP, points per game |
|---|---|---|
| QB | 0.46 → 0.58 | **−2.3 to −2.7**; unpriced pieces −1.6 to −2.0 |
| RB | 0.66–0.70 | +0.2 to +0.55 |
| WR | 0.60–0.64 | +0.36 to +0.47 |
| TE | 0.66–0.73 | +0.1 to +0.4 |

**5.2 Calibration drift** (actual pieces ÷ expected pieces, same rules, by season).
- RB, WR and TE stay within 0.97–1.05 from 2009 to 2026, so there's no out-of-sample decay.
- QB is below 0.99 in 17 of the 18 seasons from 2009 to 2026 (median 0.96; the exception is 2015 at 1.02). Pass TDs run 0.94 of expected.
- 2006–2008 are broken for receivers (WR 1.6–1.8, TE 1.4–1.5): nflverse targets miss incompletions before 2009.

**5.3 Rest-of-season prediction, no fitting** (`analyze_c2.py`). Predict official PPG after week K from PPG and xFP PPG through K. MAE of xFP minus MAE of actual, out of sample 2021–25, with bootstrap 95% CI:

| Window | QB | RB | WR | TE |
|---|---|---|---|---|
| Weeks 1–3 | −0.15 [−0.90, 0.61] | **−0.44 [−0.70, −0.19]** | **−0.21 [−0.43, −0.01]** | −0.08 [−0.29, 0.12] |
| Weeks 1–6 | +0.61 [−0.03, 1.23] | −0.11 [−0.33, 0.11] | −0.07 [−0.26, 0.10] | −0.16 [−0.34, 0.04] |
| Weeks 1–9 | +0.57 [−0.03, 1.17] | +0.02 | −0.07 | −0.16 [−0.31, 0.00] |
| Last 4 games before Week 10 | +0.20 | −0.18 [−0.46, 0.10] | **−0.37 [−0.56, −0.19]** | **−0.45 [−0.66, −0.24]** |

Negative means xFP is better. The 2012–20 results (in sample for the upstream model) agree.
- **Fitted check** (`analyze_c.py`, train 2021–22, test 2023–24): blends of actual and xFP gain 1–3% at most.
- **Takeaway.** xFP stabilizes small samples. It isn't a forecast upgrade at mid-season, and QB xFP should not be shown uncalibrated.

**5.4 Is Over Expectations a skill?** (`analyze_d.py`, 2009–2025). Values are reliability coefficients from 0 (pure noise) to 1 (fully repeatable).

| | QB | RB | WR | TE |
|---|---|---|---|---|
| Over Expectations, full-season reliability | 0.18 | 0.22 | 0.09 | 0.16 |
| … year over year | 0.18 | 0.16 | 0.17 | 0.21 |
| TD part, full-season | −0.02 | 0.02 | −0.04 | 0.04 |
| Non-TD part (catches, yards, first downs) | 0.38 | 0.32 | 0.20 | 0.23 |
| xFP/g, full-season | 0.83 | 0.94 | 0.91 | 0.91 |
| Actual/g (same pieces), full-season | 0.79 | 0.90 | 0.85 | 0.85 |

- **Takeaway.** A big positive or negative Over Expectations should be read as "expect regression toward his usage", not as talent.
- **Buy/Hold/Sell.** The Workbench's verdict rests on this weak signal. Its Sustainable± idea (reliability-weighted) points the right way, but it was calibrated with 2006–08 data and the wrong era scoring.

**5.5 Waiver research** (`analyze_e.py`, UPS free agents at each week 4–13, 2021–25, top 5 per position):

| Position | Ranked by last-3 actual PPG: next-4 PPG | Ranked by last-3 xFP PPG: next-4 PPG | Hit rate (actual / xFP) |
|---|---|---|---|
| QB | 5.98 | 6.08 | 20.6% / 20.6% (≥15) |
| RB | 3.64 | 3.64 | 4.4% / 5.2% (≥10) |
| WR | 6.62 | 6.22 | 18.0% / 17.2% (≥10) |
| TE | 4.33 | 4.53 | 14.8% / 16.8% (≥8) |

UPS's deep rosters leave little usage in the pool, so xFP finds no edge there.

**5.6 Pregame projections vs xFP** (`analyze_proj.py`, 2026 Weeks 5–14, next-week official points). See §1: the MFL projection wins at every position. Lineup help is the projection's job.

**5.7 Small samples.** At 1–3 games, xFP is the more trustworthy figure for RB and WR (5.3). For QBs, xFP/g reliability is lowest (0.70 split-half per half-season). Show "—" under 2 matched games, as R31 does.

---

## 6. Position and history coverage matrix

| Position | xFP feasible? | Evidence | Recommendation |
|---|---|---|---|
| QB | Yes, **after calibration** | 4% pass over-pricing plus −1.8/g unpriced sacks/fumbles/pick-sixes | Per-position calibration factor (fit out of sample, versioned), or hold QB back until it passes §12 |
| RB, WR, TE | Yes | Calibrated within 3–5%; R² 0.60–0.73 | Ship first |
| DL, LB, DB | **No xFP** | IDP points already track opportunity: LB tackles reliability 0.93 vs points 0.86; DB big-play points 0.48 (luck). No permitted snap source: PFR snaps unclear; gamebook snaps are an NFL-terms question (#1757) | Show "Tackle pts/g" and "Big-play pts/g" separately (nflverse box, CC-BY). Revisit with gamebook snaps once provenance is settled |
| K | **No** | Points reliability 0.38; FG attempts 0.15 | Show attempts per game and PAT+FG chances; no xFP |
| P | **No** | Scoring meaning unresolved: canon says gross punting doesn't score after 2012 and `UY` is punt *return* yards, while a memory note reads `UY` as gross punt yards | Not Available; resolve the rule first |

**History.**
- **2009–2026:** usable; xFP scored per era.
- **2006–2008:** exclude (receiver targets incomplete).
- **UPS seasons 2012–2025:** official scores matched to xFP for 99.5–100% of rows using the DynastyProcess IDs plus the repo's map.

---

## 7. Data-source and licensing assessment

| Source | Use | Status |
|---|---|---|
| nflverse `ff_opportunity` | xFP inputs | ffopportunity code is GPL-3; **models and data are CC-BY-SA 4.0** (ffopportunity README). #1757 lists "GPL-3.0, verified". It should add **share-alike** for the data: a published derived xFP file carries CC-BY-SA attribution and share-alike. |
| nflverse box scores, play-by-play | Actual stats, red zone | CC-BY 4.0 with the NFL-ownership caveat (#1757) |
| nflverse/DynastyProcess player IDs | gsis ↔ MFL crosswalk | Already in the scheduled workflow |
| MFL exports | Official UPS points, rosters, FA | League's own data |
| PFR snap counts (`nfl_player_snaps`) | Not used | Excluded pending #1757 |
| PFF | Not used | Held |

No purchased source is needed for anything recommended here.

---

## 8. Persistence and backfill architecture

**Recommendation: no D1.** One scheduled job writes one versioned static file per season, served as a site asset. Every surface reads that file.

- **Grain: weekly player rows.** Not opportunity (play) level: ffopportunity can re-publish plays on demand, and only the weekly expected and actual pieces are needed to re-score under any rule version.
- **Per row (minimum):**
  - **Identity:** `season`, `week`, `game_id`, `gsis_id`, `mfl_id`, `match_method`, `pos`, `team`
  - **Expected and actual pieces:** receptions, pass/rush/rec yards, TDs, first downs, two-pointers, INT
  - **Opportunities:** targets, carries, pass attempts, air yards, team targets and carries
  - **Derived (for `rules_version`):** `xfp`, `act_pieces`
  - **Status:** `ok` | `zero_opportunity` | `upstream_missing` | `unmatched`
- **Per file (manifest):**
  - `rules_version` (e.g. `UPS-2025.1`: TE 1.5, all first downs)
  - `calc_version` (git SHA), `upstream` ("ffopportunity latest"), `fetched_at_utc`, source SHA-256
  - coverage counts, calibration factors used, attribution line
- **Not stored:** official MFL points. Surfaces join them from the existing score source at read time, so there's one authority for actual points.
- **Size:** about 300 rows per week, so about 5,000 per season. That's roughly 1 MB raw JSON per season, or about 40 KB as per-player season aggregates for list screens.
- **Backfill:** 2009–2026, one run, no D1 rows written. History files never change in place. A revision writes a new version, and the manifest keeps the old hash.
- **Corrections:** nflverse revises recent weeks. Re-fetch the last two weeks on each run, and record a diff summary (rows changed, max change) in the manifest.
- **D1 alternative (rejected for now):** 5,000 rows plus an index is about 10k writes per season and 140k for a 2012–26 backfill. That's over one day's Free-plan write budget, and it adds read costs on every screen, for data that changes once a week.

---

## 9. Refresh and monitoring

- **Schedule:** add a step to the existing `nflverse-stats-refresh.yml` (Tuesday and Wednesday runs). Fetch → map IDs from the repo's offline map (no production D1) → score → validate → write.
- **Validation gates (refuse to publish):**
  - a missing required column
  - more than 2% of rows unmatched
  - any duplicate `(season, week, mfl_id)`
  - a team game with no rows
  - per-position actual÷expected outside 0.90–1.10 for the week (logged; it alerts but doesn't block, because single weeks are noisy)
- **Freshness:** the manifest says "through Week W". Surfaces show that line when W lags the current week, as R31 already does.
- **Monitoring:** the workflow summary posts coverage, the lag and the changes. A failed run leaves the last good file in place.
- **Approval note:** this is a scheduled public data writer. Under the #1455 posture it needs Keith's explicit go before it is turned on.

---

## 10. Owner-facing delivery plan (after §12 passes)

1. **One definition everywhere** (Keith's preference, kept): **Actual PPG | xFP PPG | Over Expectations**.
   - Over Expectations = actual pieces − xFP over the **same games**, under option A.
   - The game set is MFL games, with zero-opportunity games counted as 0 (§4).
   - Actual PPG on the card must use the same game set as xFP PPG, or the card must say why they differ.
2. **Help copy:** "His usage is usually worth X. Over or under expectation is mostly luck, especially touchdowns, and tends to even out." Don't show Buy/Hold/Sell.
3. **Order of surfaces:**
   - First: Mobile 2.0 Team › Performance (already built).
   - Then: Desktop 2.0 Statistics columns and player profile; Players/Market scouting filters (rising xFP over the last 4 games); Player Compare.
   - UPS Wire and UPS Center move to the same file and definition, retiring their own math.
4. **Periods:** season, last 2, 4 and 6 games, weekly trend, past seasons (era-scored). "Last N" means last N games played, per #1755.
5. **Not in Lineup.** Projections already do that job better (5.6).

**Worked research examples** (2026 Weeks 1–14, from `examples_2026.py`; "ups" = UPS franchise or FA):
- **High targets, low scoring.**
  - Michael Wilson (WR, ARI, 0012): 9.8 targets/g, 14.5 PPG vs 19.5 xFP, −5.3/g. Of that, −4.4/g is touchdowns: 2 TDs on 8.5 expected. That's luck, so expect improvement if the role holds.
  - Jakobi Meyers (WR, JAX, 0012): 2 TDs vs 6.2 expected.
- **Red-zone RBs not converting.** Ashton Jeanty (RB, LV, 0004): heavy work inside the 10, rush TDs 3.9 below expected. Travis Etienne (NO) −3.0; Zach Charbonnet (SEA) −2.2.
- **Rising opportunity.**
  - Justin Jefferson: touches 8.1 → 14.0 per game, Weeks 11–14 vs 1–10.
  - Jakobi Meyers: 5.0 → 11.0.
  - Rhamondre Stevenson: 14 → 21.
  - Zach Charbonnet: 16 → 21.
  - Production followed in each case.
- **Production usage can't support.** Jaxon Smith-Njigba (WR, SEA): +9.0/g over expectation, 14 TDs on 6.0 expected. Jahmyr Gibbs: +5.8/g, 19 TDs vs 13.3. Brock Purdy: +4.8/g. These are the regression candidates.
- **Unrostered vs acquirable.** The top current UPS free agents by last-4 xFP include Kyler Murray (last game Week 8), Case Keenum (Week 5) and Aaron Rodgers (Week 11). They're unrostered but not useful, because they aren't playing. A scouting list must filter on recent games and active status, and on UPS acquisition rules: the in-season blind-bid waiver (WW contract) or FCFS window, roster space and cap room.

---

## 11. Dependencies

- #1755 game-set ruling: MFL score rows as "Games", and last N games played.
- #1757 provenance: add CC-BY-SA share-alike for ffopportunity data.
- Canon `league_context_v1.md` §4/D.0: record the verified first-down and RB/TE eras, and resolve the punting `UY` meaning (a data-discrepancy flag, not an edit made here).
- Offline ID map (the repo's `build_player_id_map`) available to the workflow.
- Keith's go for: the scheduled writer, merging the method fixes, and per-surface activation.

---

## 12. Acceptance criteria (proposed gate for owner-facing xFP)

Each criterion is measured on the published file and recorded in the PR before any surface activates:

1. **Coverage:** ≥99% of MFL-scored QB/RB/WR/TE player-games are `ok` or `zero_opportunity`. 100% of rostered players are matched. 0 duplicates.
2. **Reproducibility:** rebuilding from the pinned snapshot gives byte-identical output.
3. **Calibration:** per position over the last two full seasons, actual pieces ÷ xFP is within 0.97–1.03 after the versioned calibration factor. Today QB fails at 0.965 and the others pass.
4. **Weekly fidelity:** weekly R² of official points on xFP is at least QB 0.50, RB 0.60, WR 0.55, TE 0.60 (2021–25 values clear these).
5. **No false predictive claim:** for every window a surface shows, out-of-sample MAE of xFP PPG is no worse than actual PPG beyond the bootstrap CI. Otherwise the surface doesn't call it predictive.
6. **One definition:** every surface's Over Expectations equals the file's value for the same player and period. A test compares them.
7. **Freshness:** Week W data by Wednesday 16:00 UTC after Monday night, or the surface shows "through Week W−1".
8. **Owner review:** Keith reviews a phone-openable preview on real data.

---

## 13. Decisions for Keith, one at a time

**Decision 1 (now):** adopt §12 as the sign-off gate, and position xFP as an explanatory usage figure: no Buy/Hold/Sell, not in Lineup. **Recommended: yes.**

Queued, in order, each to be raised only after the one before it:
2. Count zero-opportunity games as 0, and use one game set for Actual PPG and xFP PPG on the card.
3. QB: apply a versioned calibration factor, or hold QB back until it passes.
4. One Over Expectations definition (option A) across the Wire, Workbench and 2.0; retire full MFL − xFP.
5. Delivery: a scheduled static file from the nflverse workflow, with no D1 and no per-week rebuild.
6. IDP, K and P stay Not Available, with tackle and big-play points for IDP.

---

## Challenges to the brief (for the independent reviewer)

- **"Waiver pickups before the breakout" is weak in UPS.** The free-agent pool is too thin (5.5). xFP's scouting value is mostly on rostered players: trade targets and regression candidates.
- **"Persistent over/under-performance" isn't actionable** beyond the non-TD part, and even that is ~0.2–0.4 reliable (5.4).
- **Don't build a UPS model.** Simple counts already match ffopportunity at RB and TE for prediction. ffopportunity is calibrated out of sample for RB, WR and TE. The fixes needed are bookkeeping (games, QB calibration, eras, definitions, delivery), not modeling.
- **Opportunity-level storage isn't needed.** Weekly pieces re-score under any rule version.
- **The existing reliability and baseline files** need rebuilding without 2006–08 and with era scoring before any Sustainable± figure is reused.

## Not verified

- Authenticated MFL behavior and real iPhone Safari. No UI was built.
- The upstream model's exact features (not documented).
- Official scores for 2026 are as of the 2026-12-14 15:44 UTC cache, taken before Week 14's Monday-night game, so that game is missing on both sides.
- Punting rule meaning.
- Red-zone counts come from 2026 play-by-play only.

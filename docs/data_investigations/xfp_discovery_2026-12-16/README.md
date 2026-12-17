# UPS Expected Fantasy Points (xFP): offline validation packet

**Revision 2, 2026-12-16** (replaces revision 1 of the same day, commit ffbb176c). **Classification:** discovery and validation (prerequisite to an enhancement), docs only. **Tracking:** #1283, draft PR #1758.
**Scope kept:**
- No model was built; the existing nflverse `ffopportunity` model is the candidate.
- No D1 read or write; no pipeline, Worker, schedule or UI change; no deploy.
- Owner-facing xFP PPG and Over Expectations stay **Not Available** until sign-off.

**The owner view being validated:** **Actual PPG | xFP PPG | Over Expectations**. xFP explains what the opportunities a player already received are usually worth. It is not a forecast.

**Inputs (all offline, cached once; nothing was refetched except one rules file):**

| Input | What | Fetched (UTC) | Pin |
|---|---|---|---|
| nflverse `ff_opportunity`, weekly | expected and actual pieces per player-game, 2006–2026 Wk 14 | 2026-12-16 20:16 (`nflreadpy` 0.1.5 `load_ff_opportunity(stat_type="weekly")`, model version "latest") | parquet SHA-256 `e5be6983ae0b127d4d9acf5afa42d6a65425626850ac5ceee1894c387e634d7c` |
| MFL `playerScores&W=ALL` and `players&DETAILS=1`, 2025 and 2026 | official UPS points; MFL scoring position | 2026-12-16 19:13–19:14 (#1755 run; includes Week 14's Monday game) | copied into the private cache with its fetch log |
| MFL history database copy | official points and MFL position, 2021–2024; MFL rules files 2021–2025 | database dated 2026-06-05 | rules SHA-256 per season in `results/v2_mfl_rules_diff.md` |
| MFL `TYPE=rules`, 2026 | 2026 scoring rules (the one new fetch: a public, read-only export) | 2026-12-16 | SHA-256 `7443de359d1c62f3e267ab90a380e3280b1dcd5a295a080dcfbdfecf1fc78525` |
| nflverse gamebook snap counts (`snap_counts_new`), box scores (`stats_player`), weekly rosters, schedule; 2025–2026 | participation and opportunity evidence; game date and opponent | 2026-12-16 19:10–19:22 (#1755 run) | release timestamps in the #1755 report |
| Repo offline ID map (`build_player_id_map.build()`, #1755 run) → D1 map snapshot (12-14 cache, read-only copy) → DynastyProcess IDs | MFL ↔ gsis crosswalk, in that order of preference | 2026-12-14 / 12-16 | per-row `match_method` |

No PFR or Sports Reference page, and no PFR-sourced field, was used.

**Reproduce.** Run the `scripts/v2_*.py` files in this order: `v2_build_pairs` → `v2_rules_diff`, `v2_validate`, `v2_alignment`, `v2_reconcile`, `v2_games_windows`, `v2_recheck`, `v2_persistence`, `v2_fixtures`.
- They read `XFP_DATA`, `UPS_HISTORY_DB` and `UPS_2026_CACHE`.
- Every table below comes from a CSV in `results/` (named in each section).
- Rebuilding the joined player-game table twice from the same inputs gave the same SHA-256 (`179fb4871d6bed1b10a8532be2d574a5e8870d57e9655f39b0988a78baf6f6fe`).
- The cached inputs live in Keith's private outputs folder (custodian: Keith), not in this public repo.

Revision 1's scripts (`build_panel.py`, `a1.py`, `analyze_*.py`, `examples_2026.py`, `rules_probe.py`) and its two `backtest_*.csv` files are kept for the record; §0 lists which of their claims are corrected.

xFP values in `results/` are derived from nflverse ffopportunity data (CC-BY-SA 4.0).

---

## 0. What changed from revision 1

| Revision 1 said | Revision 2 finds | Where |
|---|---|---|
| Validated xFP with bonuses on expected yards and 2026 rules in every season (`xfp_era`) | Validates **the formula owners would see**: Option A (Keith 2026-12-01, #1562). Both sides are re-scored with the season's UPS rules and the **MFL scoring position**, with no yardage bonus. Actual PPG stays full official MFL points. | §4, §5 |
| QB "−2.3 to −2.7 per game below expectation" | On the owner formula the QB gap is **−0.65 per game** (2025–26), mostly passing TDs at 0.954 of expected. Sacks and fumbles (−1.6) are outside Over Expectations but inside Actual PPG. QB stays open. | §5.4 |
| "1,390 dropped rows" from the matched-games rule (MAT-1) | Both directions of the join are reconciled. In 2026, 1,395 MFL games are **confirmed zero opportunity** (gamebook snaps, no pass, carry or target). 1 more (Joe Flacco, Week 1) has an MFL row and no snap or stat line, so it is 0/0 under the interim games rule. 4 are one unmapped player (Gregory Desrosiers), whose games stay in Actual PPG with an xFP gap. Roschon Johnson's 7 are all confirmed zero opportunity. | §6 |
| "xFP beats actual only at ≤3 games or last 4" | v1's last-2 test had **zero eligible rows** (it required ≥4 games inside a 2-game window). Rerun on played games: xFP PPG predicts rest-of-season points better over the last 2 played games (RB, WR, TE) and the last 4 (WR, TE). Over a full season it's no better. | §5.5 |
| "MFL projections beat xFP at every position" | v1 did not check that a projection was captured before kickoff. Using only projections first captured before each player's kickoff, the gaps are ≤0.13 points, and xFP is slightly ahead at TE. **Claim withdrawn.** Lineup stays out on product grounds. | §5.5 |
| "The TD part of Over Expectations is ~0 (luck)" | Within a season, TD over/under expectation doesn't repeat (−0.14 to 0.10). **Across seasons, QB TD over-expectation repeats somewhat (r 0.28).** "Entirely luck" was too strong. | §5.5 |
| Gate: one calibration band for all positions | Gate per position: scoring alignment, material bias (cutoffs explained by their effect on the card), coverage, reproducibility | §12 |
| Delivery: a long plan | A minimal plan: publisher, destination, first consumer, the path for a new week and for a correction, stale handling, rollback, #1757 | §9–§10 |

---

## 1. Summary

**Plain English.**
- **For RB, WR and TE,** the formula owners would see is sound on the evidence here.
  - Over 2025–26, actual pieces come to 0.99–1.04 of xFP.
  - Official points are explained exactly by the modeled pieces plus named extras (returns, tackles, yardage bonuses, fumbles) in 95–99% of games.
  - Coverage is 99.7–100% of games played.
- **QBs are the exception.** Over Expectations reads about 0.65 points a game low on average, and 65% of QB seasons read negative. The QB card has a second problem: Actual PPG includes sacks and fumbles (−1.6 a game) that Over Expectations leaves out. So "Actual minus xFP" and "Over Expectations" differ by 1.5 points a game, and an owner will see that. **QB stays Not Available**, and the fix is left open.
- **The missing game rows are real games with zero opportunity,** not missing data. Counting them as 0 expected and 0 actual changes xFP PPG by 1+ point for 39 of 297 rostered skill players. For example, Roschon Johnson goes from 7.3 to 3.0.

**What owners would and wouldn't get.**
- An explanatory figure: Actual PPG | xFP PPG | Over Expectations, a game detail, and last 2/4/6 played games.
- No Buy/Hold/Sell, no Lineup use, and no xFP for DL, LB, DB, K or P.

**Headline table** (2025–26, matched scope, owner formula; `results/v2_calibration_position.csv`, `v2_season_ppg.csv`, `v2_scoring_alignment_detail.csv`, `v2_reconciliation.csv`):

| | QB | RB | WR | TE |
|---|---|---|---|---|
| Player-games (paired) | 1,109 | 2,361 | 3,646 | 1,969 |
| Calibration: actual pieces ÷ xFP | **0.966** | 1.022 | 0.989 | 1.036 |
| Average Over Expectations per player-season (≥6 games) | **−0.69** | +0.22 | −0.06 | +0.33 |
| Player-seasons reading negative | **65%** | 46% | 54% | 42% |
| Official minus modeled actual (outside Over Expectations), per game | **−1.50** | +0.39 | +0.60 | +0.10 |
| Official points explained exactly, 2026 | 93% | 97% | 96% | 99% |
| Games covered (paired or zero opportunity), 2026 | 100% | 99.7% | 100% | 100% |
| Per-game error, ffopportunity vs counts-only benchmark | 5.68 vs 6.92 | 3.10 vs 3.49 | 3.34 vs 3.52 | 2.67 vs 2.91 |
| Gate (§12, approved 2026-12-16) | **Fails bias: Not Available in release 1** | Passes G1–G3 | Passes G1–G3 | Passes G1–G3 |

G4 (reproducibility of the *published* file) can only be shown once a publisher exists (§9).

---

## 2. Existing-work inventory (verified 2026-12-16; unchanged from revision 1)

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

## 3. Root causes of "Not Available" (unchanged from revision 1)

1. **No sign-off definition (the real blocker).** DECISIONS.md requires Keith's activation go. #1598's Help promises figures "once that check is signed off". Nobody ever wrote down what the check is, so there was nothing to pass. §12 proposes it.
2. **The data pipeline was a side effect of another job.** The weekly fetch ran only inside the UPS Center LaunchAgent, which was disabled 11-24. It was never added to the scheduled nflverse workflow, which already pulls player IDs Monday to Wednesday. The data stops at Week 11 (beta) or Week 10 (main).
3. **The fetch needs a production D1 read** (crosswalk). That made each weekly run need a separate go. The repo's own offline ID map (`build_player_id_map`, used by #1755) or a committed crosswalk snapshot avoids this.
4. **Delivery by rebuild.** The app pins a build-time copy, so a new week needs fetch → re-pin → rebuild → deploy. Each step needs approval. A weekly figure can't live on that path.
5. **Split code and definitions.** Option A exists only on beta branches. Main's Wire and Workbench still use full MFL − xFP. So two "over expectation" numbers exist, and the Workbench's xFP is 2025-only.
6. **Unresolved method defects nobody had measured:** the QB bias, zero-opportunity games dropped, era scoring misapplied in history, and 2006–08 data in the calibration (§4–§5). Before this report, no predictive validation existed.

---


## 4. The formula validated, and its pins

**4.1 Formula (Option A, Keith 2026-12-01 on #1562, in force on the Test target).** For each player-game:
- **xFP** is the *expected* pieces scored with UPS rules.
- **Modeled actual** is the *actual* pieces from the same nflverse pull, scored the same way.
- **The pieces:**
  - receptions × catch value
  - pass yards × 0.04; rush and receiving yards × 0.1
  - TDs × 6; interceptions × −2; two-point plays × 2
  - first downs × 0.2
- **What's left out:** no yardage bonus on either side, and no TD-length extra.
- **Card definitions:**
  - Actual PPG = full official MFL points ÷ games.
  - xFP PPG = xFP ÷ games.
  - Over Expectations = (modeled actual − xFP) ÷ games, over the same games.

**4.2 Season rules, from MFL's own rule files** (`v2_rules_diff.py`, `results/v2_mfl_rules_diff.md`, flattened 2025 and 2026 files alongside):

| Seasons | Catch value | First downs | Raw rule changes, season to season |
|---|---|---|---|
| 2021–2024 | QB/WR/TE 1.0, RB 0.8 | all (pass, rush, receiving) | 2021→22: first-down rule rewritten from `0.2/1` to `*0.2` (same value); 2022→23 and 2023→24: none |
| 2025–2026 | **TE 1.5**, RB 0.8, others 1.0 | all | 2024→25: TE catch 1.5; return and recovery TD-length bands moved to 0–49 / 50+; defensive two-point return (`D2`) added. **2025→26: none (78 identical rules).** |

None of the 2024→25 changes other than TE catches touches an Option A piece. The 50+ yard TD extra point (+1) is a TD-length rule and stays outside Option A on both sides.

**4.3 MFL scoring position.** The catch value and the position group come from **MFL's** position, not nflverse's (`results/v2_position_effect.csv`). It matters only when TE is involved and the rules differ:
- 2025: Taysom Hill (MFL TE, nflverse QB), 12 games, +4.8 xFP in total.
- 2026: Connor Heyward, Max Bredeson, Riley Nowakowski (MFL TE, nflverse RB), 11 games, +5.6 xFP.
- The Test fetch (`wire_xfp.py`) scores with the nflverse position, so these players are under-priced there. Implementation must take the position from MFL.

**4.4 Version pins a published file must carry.**
- **source:** ffopportunity release and fetch time, file SHA-256
- **model:** "latest"; the upstream publishes no other version or retraining note, so the pin is the data hash
- **rules:** the season's MFL rules SHA-256 plus `UPS-2021` or `UPS-2025`
- **calc:** the git SHA of the scoring code
- **crosswalk:** map build time and override-file hash
- **MFL scores:** fetch time

---

## 5. Validation on matched scope (owner formula)

"Matched scope" means player-games where both sides exist (paired). Confirmed zero-opportunity games add 0 to both sides, so they don't change calibration. They are counted in the season figures (§5.2, §6).

**5.1 Scoring alignment** (`v2_alignment.py`, `results/v2_scoring_alignment_detail.csv`, 2025–26). This asks two questions: does the modeled actual describe the same scoring as official points, and is the difference made only of named pieces?

| | QB | RB | WR | TE |
|---|---|---|---|---|
| ffopportunity actual pieces = official box-score pieces (same rules) | 97.3% | 99.3% | 99.7% | 99.9% |
| Official − modeled actual, per game | −1.50 | +0.39 | +0.60 | +0.10 |
| … yardage bonus | +0.15 | +0.09 | +0.15 | +0.03 |
| … sack yards (−0.1/yd) | −1.29 | 0 | 0 | 0 |
| … fumbles lost (−2) | −0.30 | −0.10 | −0.05 | −0.04 |
| … kick and punt return yards (0.025, 0.05/yd) | 0 | +0.26 | +0.31 | 0 |
| … tackles by offensive players (1, 0.5) | +0.04 | +0.10 | +0.12 | +0.11 |
| … 50+ yd TD (+1), return and recovery TDs | +0.04 | +0.01 | +0.04 | 0.00 |
| Unexplained (pick-sixes thrown −4, 2025 long TDs, stat corrections) | −0.15 | +0.03 | +0.04 | 0.00 |
| Games explained to ±0.05, 2026 | 92.7% | 97.3% | 95.5% | 99.3% |

*Correction (2026-12-16, found by the Advanced Analytics session):* MFL event `ANY` (45/50/60 → +1/+3/+5) is the **punting-average** bonus, not a 45+ point game bonus for every position. An earlier draft added it to 39 high-scoring offense games, and 37 of them stopped matching. It is removed here, which raises the explained shares slightly. Nothing else in this report used it.

Most of the remaining 2026 QB misses are −3.96 to −4.02, the pick-six rule (`#IT`). The WR misses are mostly +0.05 to +0.1 rounding of return yards.

**5.2 Calibration and error by position, with a counts-only benchmark** (`v2_validate.py`, `results/v2_calibration_position.csv`, `v2_counts_benchmark_coefficients.csv`).
- **The benchmark:** per MFL position, actual pieces = a × targets + b × carries + c × pass attempts.
- It's fit on 2021–2023 and re-scored with the test season's rules, then tested on 2024 and on 2025–26.

| Seasons | Pos | Games | xFP/g | Modeled actual/g | Official/g | Calibration | Bias/g | Per-game error (MAE) | Counts-only calibration | Counts-only MAE |
|---|---|---|---|---|---|---|---|---|---|---|
| 2025–26 | QB | 1,109 | 19.27 | 18.62 | 17.12 | 0.966 | −0.65 | 5.68 | 1.046 | 6.92 |
| 2025–26 | RB | 2,361 | 8.79 | 8.98 | 9.38 | 1.022 | +0.19 | 3.10 | 1.001 | 3.49 |
| 2025–26 | WR | 3,646 | 8.49 | 8.40 | 9.00 | 0.989 | −0.09 | 3.34 | 1.002 | 3.52 |
| 2025–26 | TE | 1,969 | 7.51 | 7.78 | 7.89 | 1.036 | +0.27 | 2.67 | 1.031 | 2.91 |
| 2024 | QB | 635 | 18.91 | 18.61 | 17.07 | 0.984 | −0.31 | 5.61 | 1.039 | 6.72 |
| 2024 | RB | 1,318 | 8.72 | 8.84 | 9.07 | 1.013 | +0.12 | 2.80 | 1.013 | 3.16 |
| 2024 | WR | 2,018 | 8.78 | 8.90 | 9.33 | 1.014 | +0.12 | 3.42 | 1.014 | 3.67 |
| 2024 | TE | 1,018 | 6.12 | 6.30 | 6.42 | 1.030 | +0.19 | 2.35 | 1.006 | 2.47 |
| 2021–24 | QB | 2,489 | 19.41 | 18.48 | 16.85 | 0.952 | −0.93 | 5.70 | — | — |
| 2021–24 | RB | 5,420 | 8.70 | 8.66 | 8.88 | 0.995 | −0.04 | 2.83 | — | — |
| 2021–24 | WR | 8,171 | 8.85 | 8.86 | 9.29 | 1.001 | +0.01 | 3.41 | — | — |
| 2021–24 | TE | 4,060 | 6.29 | 6.37 | 6.49 | 1.012 | +0.08 | 2.48 | — | — |

- **Takeaway.** ffopportunity has the lower per-game error at every position: 0.12 to 1.24 points better than counts alone.
- Counts alone are about as well calibrated in total for RB, WR and TE. What ffopportunity adds is *where* the work happened (air yards, field position, down), which is the explanation owners are meant to see.
- 2021–24 has no counts-only column, because those seasons trained the benchmark.

**Player-season level, which is what the card shows** (2025–26, ≥6 paired games, zero-opportunity games counted; `results/v2_season_ppg.csv`):

| Pos | Player-seasons | xFP PPG | Modeled actual PPG | Mean Over Exp | Mean absolute Over Exp, ffopportunity / counts-only | Reading negative | Lowest-usage third: Over Exp | Top-usage third: Over Exp |
|---|---|---|---|---|---|---|---|---|
| QB | 75 | 20.95 | 20.27 | −0.69 | 1.82 / 2.95 | 65% | −0.74 | −0.73 |
| RB | 179 | 8.60 | 8.83 | +0.22 | 0.96 / 1.25 | 46% | −0.19 | +0.77 |
| WR | 282 | 8.19 | 8.13 | −0.06 | 0.98 / 1.14 | 54% | −0.18 | +0.23 |
| TE | 155 | 6.85 | 7.18 | +0.33 | 0.89 / 0.96 | 42% | +0.07 | +0.82 |

The top-usage RBs and TEs run about +0.8 a game. That's the expected shape: lead backs and lead TEs are usually better than an average player in the same spots, and Over Expectations is meant to show that.

**5.3 By weekly usage tier** (`results/v2_calibration_usage.csv`; all four positions, both eras, with game counts).
- **Caution:** weekly tiers are cut on the *realized* count. That selects game scripts: QBs with 40+ attempts are usually trailing, and RBs with 18+ touches are usually ahead. So tier bias mixes game script with model error. The season-level thirds above are the cleaner usage view.

| 2025–26 | Tier: games, calibration, bias/g |
|---|---|
| QB | <20 att: 227, 0.93, −0.31 · 20–29: 341, 1.066, +1.23 · 30–39: 385, 0.952, −1.17 · 40+: 156, 0.867, −3.93 |
| RB (carries + targets) | 1–5: 800, 0.903, −0.24 · 6–11: 566, 1.002, +0.01 · 12–17: 479, 1.009, +0.10 · 18+: 516, 1.062, +1.13 |
| WR (targets) | 0–2: 1,230, 0.997, −0.01 · 3–5: 1,199, 0.986, −0.10 · 6–8: 715, 0.989, −0.14 · 9+: 502, 0.990, −0.21 |
| TE (targets) | 0–2: 927, 0.989, −0.03 · 3–5: 663, 1.042, +0.35 · 6–8: 261, 1.039, +0.57 · 9+: 118, 1.071, +1.55 |

**5.4 QB: size and source of the remaining bias (left open)** (`results/v2_qb_bias.csv`).

| QB, per game | 2021–24 (2,489 games) | 2025–26 (1,109 games) |
|---|---|---|
| Pass TDs, actual − expected | −0.59 (TD ratio 0.923) | **−0.36** (0.954) |
| Pass yards | −0.15 (0.981) | −0.18 (0.977) |
| Pass first downs | −0.11 | −0.13 |
| Interceptions (positive = fewer than expected) | −0.03 (ratio 1.027) | +0.04 (0.970) |
| Two-point passes | −0.03 | −0.04 |
| Rushing | −0.02 | +0.01 |
| **Over Expectations (owner formula)** | **−0.93** (calibration 0.952) | **−0.65** (0.966) |
| Sack yards, fumbles, pick-sixes and other extras (in Actual PPG, outside Over Exp) | −1.82 (−1.33 sacks, −0.37 fumbles) | −1.66 (−1.29 sacks, −0.30 fumbles) |
| Yardage bonus (in Actual PPG, outside both) | +0.19 | +0.15 |
| **Actual PPG − xFP PPG** | **−2.55** | **−2.15** |

By season, QB calibration runs 0.923, 0.945, 0.960, 0.984, 0.967 and 0.966 (2021–2026). That's under 1.0 every year, but not a stable factor: the 2024 value was half the size of 2021's.

**Owner effect, using Bryce Young's 2026 card:**
- The card would read **Actual PPG 23.6 | xFP PPG 25.1 | Over Expectations +0.3**.
- An owner sees "1.5 below xFP" and "+0.3 over" on the same row. The difference is sacks, fumbles and pick-sixes.
- **Week 7 shows it in one game:** official 2.6, modeled actual 10.8.

The QB question is left open for a later decision (§13).

**5.5 Qualified conclusions from revision 1.**
- **Touchdowns** (`results/v2_persistence.csv`, owner formula, 2021–25):
  - Within a season, TD over/under expectation doesn't repeat. Full-season reliability is QB −0.14, RB −0.11, WR −0.11, TE 0.10.
  - Year over year it is QB 0.28 (104 player pairs), TE 0.14, RB 0.01, WR −0.01.
  - Help can say *touchdowns above or below expectation usually don't last within a season*. It shouldn't call them luck for QBs.
- **Regression:**
  - Over Expectations' full-season reliability on the owner formula is 0.03 (QB), 0.04 (RB), 0.16 (WR) and 0.17 (TE). Year over year it is 0.14–0.30. The non-TD part is 0.19–0.28.
  - So a big number is a weak guide to the next half-season, and "tends to even out" is the honest wording.
  - This release doesn't flag regression candidates, and v1's named examples (Smith-Njigba, Gibbs, Purdy) are illustrations, not calls.
- **Waivers:**
  - v1's test used the old matched-games scope (zero-opportunity games dropped) and scored a free agent who didn't play as 0 for the next four weeks.
  - It also reused overlapping weekly snapshots with no confidence interval.
  - Its finding that xFP ranking found no better pickups is **no evidence of an edge, not proof of none**. Waivers aren't part of this release.
- **Last N** (`results/v2_recheck_lastn.csv`):
  - v1's last-2 row had no eligible players. Rerun to Week 9 over the last N *played* games, 2021–25, with xFP on the official scale via a per-position offset from the other seasons.
  - xFP − actual MAE for rest-of-season PPG, with 95% CI:

| Window | QB | RB | WR | TE |
|---|---|---|---|---|
| Last 2 played | −0.74 [−1.54, 0.13] | **−0.36 [−0.59, −0.15]** | **−0.68 [−0.89, −0.49]** | **−0.29 [−0.47, −0.12]** |
| Last 4 played | −0.32 [−0.94, 0.36] | −0.09 [−0.30, 0.09] | **−0.24 [−0.40, −0.11]** | **−0.21 [−0.34, −0.08]** |
| Last 6 played | +0.18 | +0.07 | −0.05 | **−0.19 [−0.32, −0.07]** |
| Weeks 1–9 | +0.14 | +0.04 | +0.01 | −0.05 |

  - Negative means xFP was closer. This supports showing xFP beside short windows. The release still makes **no predictive claim**: the card explains, it doesn't forecast.
- **Projections** (`results/v2_recheck_projection.csv`): 2026 Weeks 5–14, only projections whose *first* capture came before that player's kickoff (66 of 3,167 rows dropped). The MAE for next-week official points was:

| | Pregame projection | Trailing actual PPG | Trailing xFP PPG + offset |
|---|---|---|---|
| QB | 9.48 | 9.60 | 9.71 |
| RB | 4.48 | 4.57 | 4.59 |
| WR | 4.72 | 4.81 | 4.82 |
| TE | 3.67 | 3.80 | 3.65 |

  - The differences are ≤0.13 points, with no CI, so revision 1's claim is withdrawn.
  - Lineup stays out on product grounds: xFP isn't built as a forecast, and Lineup already uses projections.

---

## 6. Game rows: reconciling the join, and coverage

**6.1 Both directions, 2025–26** (`v2_reconcile.py`, `results/v2_reconciliation.csv`). The MFL side is every MFL score row for a player MFL lists at QB, RB, WR or TE.

| Season | Side | Status | Rows | Official pts | xFP | Rows for players rostered now |
|---|---|---|---|---|---|---|
| 2026 | MFL | paired | 4,061 | 40,301 | 39,530 | 2,751 |
| 2026 | MFL | **zero opportunity, confirmed** | 1,395 | 973 | 0 | 220 |
| 2026 | MFL | zero opportunity, MFL row only (0/0 under the interim rule) | 1 | 0 | 0 | 1 (Joe Flacco, Wk 1) |
| 2026 | MFL | ID mismatch | 4 | 7.0 | 0 | 0 (Gregory Desrosiers, RB, no gsis in any map) |
| 2026 | MFL | incomplete source game / opportunity with no xFP row | 0 | — | — | — |
| 2026 | xFP | no MFL offense row (MFL scores him elsewhere, e.g. CB, DL) | 14 | — | 8.1 | 3 |
| 2026 | xFP | ID not mapped (offensive linemen on trick plays; Desrosiers) | 7 | — | 17.4 | 0 |
| 2025 | MFL | paired | 5,024 | 49,157 | 48,348 | 2,980 |
| 2025 | MFL | **zero opportunity, confirmed** | 1,592 | 1,032 | 0 | 192 |
| 2025 | MFL | zero opportunity, MFL row only (0/0 under the interim rule) | 5 | 1.5 | 0 | 1 |
| 2025 | xFP | no MFL offense row | 16 | — | 33.4 | 4 |
| 2025 | xFP | ID not mapped | 10 | — | 31.2 | 0 |

- **Upstream rows with no player ID** (plays nflverse can't attribute) are excluded and counted: 423 in 2025 and 308 in 2026. They belong to no player.
- **No duplicate player rows** remain once those are excluded. v1's "8 duplicate groups" were these no-ID rows.
- **Every 2025–26 team game is in the upstream file**, so no row is "incomplete source game".
- **2021–24 can't be split this finely offline:** there's no participation file for those seasons. There, an MFL row with no xFP row stays "unclassified" (1,588–1,662 a season).

**6.2 When a game counts as 0/0.** A played game becomes a 0 expected / 0 actual pair only when all four hold:
1. MFL has a score row (games = MFL score weeks, Keith 2026-12-16).
2. The player's team game is in the upstream file.
3. The official box score shows no pass attempt, carry or target.
Under the interim rule the MFL row is the participation evidence, so these three conditions are enough. The data still records whether a gamebook snap or a box line backs the row (`zero_opportunity_confirmed`) or only the MFL row does (`zero_opportunity_mfl_row`: Flacco 2026 Week 1, five 2025 rows), so the later gamebook-snap rule can drop the second kind without a rebuild.

If the box shows an opportunity but there's no xFP row, it's a source gap, shown "—" (none in 2025–26). An MFL ID with no verified NFL ID (Desrosiers) is also a gap: his official points stay in Actual PPG, and xFP shows "0 of 4 games" until the ID is verified. Official points in zero-opportunity games come from:
- returns
- special-teams tackles
- fumbles

They stay in Actual PPG and outside xFP (Dylan Laube, Week 8: 11.6 official points preserved, 0 opportunity; fixture in `results/v2_fixtures_2026.json`).

**6.3 Games played: settled (Keith, 2026-12-16).** Statistics and xFP share one games-played definition, agreed with the Advanced Analytics session (#1759).

**Now, "MFL score weeks":** a game is a week with an MFL score row, including 0.0 and negative scores. A missing MFL row is not a game, never 0 points and never a scoring error. xFP and Statistics move to gamebook snaps together later.
- Joe Flacco's 2026 Week 1 counts as a game, with 0/0. So do the five 2025 rows (status `zero_opportunity_mfl_row`).
- The publisher then needs **no snap file** (§9).
- The only "—" games are an ID mismatch (2026: Desrosiers, 4 games), an incomplete source game, or a box-score opportunity with no xFP row.

**Later, "verified NFL participation":** at least one offense, defense or special-teams snap in nflverse `snap_counts_new` (gamebooks, keyed by NFL ID). It comes back to Keith for implementation approval once source permission and historical coverage are settled. What changes for xFP under B (2025–26 measured):

| Case | 2025 | 2026 | Effect on xFP under B |
|---|---|---|---|
| MFL row, no snap and no box line (`zero_opportunity_mfl_row`) | 5 | 1 (Flacco Wk 1) | Leaves the game count on both sides |
| MFL offense player with snaps but no MFL row | 18 | 18 | Joins the game count as 0/0. None has an xFP row (all zero opportunity); 2026 examples include Mark Redman (TE, Weeks 1–3) and DJ Herman (RB, Week 1) |
| Box line with no snap row | 0 | 0 | — |
| Paired game with no snap row | 0 | 0 | — |
| Special-teams-only game (snap row, 0 offensive snaps) | 415 | 372 | A game under both rules; 0/0 for xFP; official points (returns, tackles) stay in Actual PPG |

Either way, windows are **played games**, never NFL weeks.

**6.4 Representative player-games** (`results/v2_example_games.csv`, `v2_example_rollups.csv`, 2026 Weeks 1–14):

*Roschon Johnson (RB): the seven rows MAT-1 drops.* All seven have gamebook special-teams snaps, 0–2 offensive snaps, and no carry, target or pass.

| Wk | Date | Opp | Snaps (off / ST) | Official | Modeled actual | xFP | Coverage |
|---|---|---|---|---|---|---|---|
| 1 | 09-13 | @CAR | 0 / 21 | 2.0 | 0 | 0 | zero opportunity, confirmed |
| 2 | 09-20 | MIN | 1 / 13 | 0.0 | 0 | 0 | zero opportunity, confirmed |
| 3 | 09-28 | PHI | 0 / 13 | 0.0 | 0 | 0 | zero opportunity, confirmed |
| 9 | 11-08 | TB | 0 / 7 | 1.0 | 0 | 0 | zero opportunity, confirmed |
| 11 | 11-22 | NO | 0 / 1 | 0.0 | 0 | 0 | zero opportunity, confirmed |
| 13 | 12-06 | JAX | 0 / 21 | 0.5 | 0 | 0 | zero opportunity, confirmed |
| 14 | 12-13 | @MIA | 2 / 17 | 0.0 | 0 | 0 | zero opportunity, confirmed |

- **Season (12 games):** 29 carries, 103 yards, 1 TD; 11 targets, 9 catches, 74 yards.
- **Card:** Actual PPG 3.2 | xFP PPG **3.0** | Over Exp −0.3 (rounded like the app: `Math.round(x*10)/10`). Under MAT-1 the card read xFP PPG 7.3 on 5 games, against an Actual PPG of 3.2 on 12.
- **His last 4 played games:** all zero opportunity, so xFP PPG 0.0 on 4 of 4 games.

*Bryce Young (QB).*
- All 13 games paired: 465 attempts, 293 completions, 3,521 yards, 26 TD, 7 INT; 17 carries, 43 yards.
- **Season card:** 23.6 | 25.1 | +0.3 (§5.4).
- **Last 4 played (Weeks 11–14):** 27.9 | 21.4 | **+7.5**, with 10 TDs in 4 games.
- **Week 14 vs NO:** 30 attempts, 312 yards, 4 TD; official 39.1, modeled 39.0, xFP 19.2.

*Dylan Laube (RB, low volume).*
- 13 games: 3 paired, 10 zero opportunity. 6 carries and 5 targets all season.
- **Card:** Actual PPG 4.0 | xFP PPG **0.9** | Over Exp +0.2. MAT-1 showed 3.9 on 3 games.
- **His Actual PPG is mostly return and special-teams points:** Week 8 scored 11.6 with no opportunity.

*Connor Heyward (TE premium, nflverse lists him RB).*
- 13 games: 8 paired, 5 zero opportunity.
- The TE catch value of 1.5 (not RB's 0.8) shows in the paired catch games:

| Wk | Opp | Tgt / Rec / Yds | Official | Modeled actual | xFP as MFL TE | xFP if scored as RB |
|---|---|---|---|---|---|---|
| 4 | KC | 1 / 1 / 9 (+2 carries) | 3.2 | 2.2 | 2.9 | 2.4 |
| 7 | LA | 1 / 1 / 13 | 3.5 | 3.0 | 2.2 | 1.6 |
| 10 | SEA | 2 / 2 / 6 | 4.6 | 3.6 | 4.3 | 3.1 |
| 12 | @CLE | 2 / 1 / 8 | 3.5 | 2.5 | 4.1 | 3.1 |
| 14 | LAC | 1 / 1 / 7 | 2.4 | 2.4 | 2.0 | 1.4 |

- **Card:** Actual PPG 1.4 | xFP PPG 1.3 | Over Exp −0.2. The 1.0 gaps between official and modeled actual in Weeks 4, 10 and 12 are tackles on special teams.

**6.5 Last 2, 4 and 6 played games** (297 players on a UPS roster now with a 2026 game; `results/v2_windows_2026.csv`, `v2_windows_2026_gaps.csv`):

| Window | Players short of N games | With a zero-opportunity game | With a coverage gap | Window skips NFL weeks (bye or out) | No paired game in window | xFP PPG moves ≥1 pt vs MAT-1 | … ≥3 pts |
|---|---|---|---|---|---|---|---|
| Last 2 played | 8 | 37 | 0 | 53 | 15 | 14 | 6 |
| Last 4 played | 20 | 49 | 0 | 128 | 10 | 23 | 6 |
| Last 6 played | 47 | 59 | 0 | 176 | 6 | 37 | 8 |
| Season | 0 | 80 | 0 | 252 | 5 | 39 | 4 |

- **Anchoring to played games matters.** 128 of 297 last-4 windows reach back past a bye or a missed game, which a "last 4 NFL weeks" window would have cut off.
- **Within any window, the card should name its coverage:** "xFP over 3 of 4 games" when a gap sits inside it. Under the interim rule no rostered player has a gap; the one 2026 gap is Desrosiers (unrostered).
- **A window with no paired game shows xFP PPG 0.0** only when every game is a confirmed zero. Otherwise it shows "—".

---

## 7. Position and history coverage matrix

| Position | xFP in this release? | Evidence | Status |
|---|---|---|---|
| QB | **Not yet** | Owner-formula bias −0.69 per player-season, 65% reading negative; card gap −1.5/g from sacks, fumbles and pick-sixes (§5.4) | Not Available; QB treatment is an open decision (§13) |
| RB, WR, TE | Candidate | Calibrated within 0.99–1.04 (2025–26); official points explained exactly in 95–99% of games; coverage 99.7–100% | Passes G1–G3 on offline evidence (§12) |
| DL, LB, DB | **No** | IDP points already track opportunity (LB tackles reliability 0.93; DB big plays 0.48). No permitted snap source is settled (#1757) | Not Available for xFP |
| K | **No** | Points reliability 0.38; FG attempts 0.15 | Not Available for xFP |
| P | **No** | See note below | Not Available |

**Note on punting.** The 2026 rules file scores `UY` at 0.05 per yard for every position. §5.1 explains official RB and WR points exactly when `UY` is read as punt *return* yards, which supports the canon's reading for returners. Whether gross punting scores for punters is still a canon question, flagged as a data discrepancy and not edited here.

**History.**
- **2021–2026:** validated here, with each season's own rules.
- **2009–2020:** usable with era rules (revision 1), but not re-run on the owner formula.
- **2006–2008:** excluded, because receiver targets are incomplete.

---

## 8. Data sources and licensing

| Source | Use | Status |
|---|---|---|
| nflverse `ff_opportunity` | xFP and modeled-actual pieces | The ffopportunity **code** is GPL-3. Its **models and data are CC-BY-SA 4.0**. #1757 lists only "GPL-3.0, verified" and should add share-alike: a published xFP file is a derived dataset and carries CC-BY-SA attribution and share-alike. |
| nflverse box scores (`stats_player`), schedule, weekly rosters | opportunity check, game date and opponent, explaining official points | CC-BY 4.0, with the NFL-ownership caveat (#1757) |
| nflverse `snap_counts_new` (NFL gamebooks, parsed by nflverse) | audit of the 0/0 rule here; the game definition under Keith's long-term option B | CC-BY 4.0 repo license; NFL-gamebook provenance is a #1757 question. **Not needed by the publisher under the interim rule (A, MFL score weeks)**; needed for B |
| nflverse/DynastyProcess player IDs; repo `build_player_id_map` | crosswalk | Already run in the scheduled workflow |
| MFL exports (`playerScores`, `players`, `rules`) | official points, scoring position, rules | The league's own data; public read-only exports |
| PFR-sourced snap counts, PFF | not used | Excluded or held |

No purchased source is needed.

---

## 9. Minimal delivery plan (each step needs its own approval; nothing here is built)

**One dataset, one calculation.**
- **Dataset:** one season file per year, `site/data/xfp/<season>/xfp_<season>_<calcsha>.json`. It's immutable once written and holds one row per **MFL played game** for an MFL QB/RB/WR/TE. Each row has:
  - **Identity:** `week`, `game_id`, `date`, `opp`, `mfl_id`, `gsis`, `match_method`, `mfl_pos`
  - **Counting stats:** att, cmp, pass yds/TD/INT, carries, rush yds/TD, targets, receptions, rec yds/TD, air yards
  - **Points:** `official`, `modeled_actual`, `xfp`
  - **Coverage:** `coverage` (the §6 status) and `evidence`
- **Manifest:** `site/data/xfp/<season>/manifest.json` names the current file and carries:
  - `through_week`, `published_at`
  - the §4.4 pins and source timestamps
  - a coverage summary, a change summary against the previous version, and the CC-BY-SA attribution line
- **Calculation:** one pure function, `xfpCard(rows, period)`, in a shared module. It returns:
  - games, coverage ("x of N"), Actual PPG, xFP PPG and Over Expectations
  - roll-up counting stats (totals and per game) for season, last 2/4/6 played games, or a chosen week range

  Mobile, Desktop 2.0, the Wire and the Workbench call it; none recompute. A test asserts the Python publisher's own totals equal the JS function's on fixtures.
- **Why the file carries official points:** the card's three figures then come from one dataset and one game set. The app's live MFL scores stay the authority elsewhere, and a mismatch is a stale-data signal (below).

**Publisher.**
- A new `xfp-publish` job runs on `workflow_run` after **`nflverse stats refresh`** completes (Mon–Wed passes).
- It uses `nflreadpy` 0.1.5 and the public MFL exports (`playerScores&W=ALL`, `players`, `rules`; no key and no cookie), plus the repo's offline ID map, with no production D1.
- **It refuses to publish on:**
  - a missing column
  - a duplicate key
  - a rules-hash change without a code change
  - a team game missing for a week it claims
  - coverage below §12 G3
- Otherwise it commits the new file and manifest as github-actions, the pattern `mfl-daily-snapshot.yml` already uses.
- **Destination:** GitHub Pages, deployed by an **explicit** `pages-deploy.yml` run (§14.3; a push made by the workflow's own token starts no other workflow), at `https://keithcreelman.github.io/upsmflproduction/data/xfp/<season>/manifest.json`.
- **Cost:** no D1 rows read or written. About 5,500 rows a season, roughly 2 MB of JSON, rewritten weekly.

**First consumer: the mobile2027 Test target, Team › Performance (R31).** Today it pins a build-time copy (`shared/xfp_season.pure.js`). The minimal change:
- Read the manifest, then the named file, at page load (`credentials: "omit"`), through the Test worker so the page's reviewed content policy stays unchanged (§14.4).
- Check `schema`, the calc version and the hash; call `xfpCard`.
- No rebuild per week. The Beta and production stay without it.

**How a settled week reaches the screen (Week W).**
1. Monday night's game ends.
2. nflverse republishes ffopportunity and box scores, usually by Tuesday.
3. The Tuesday 05:00/12:00/20:00 UTC or Wednesday 11:00 UTC refresh completes and triggers `xfp-publish`.
4. The publisher sees every Week W game final in the schedule, present upstream, and scored in MFL. It writes a new version with `through_week = W`.
5. Pages deploys in minutes.
6. The next app load shows Week W with "through Week W".
7. A week with a game still missing upstream isn't published. The card keeps "through Week W−1".

**How a later stat correction reaches the screen.**
- Each run rebuilds the **whole season** (small) from fresh pulls. MFL applies its stat corrections to `playerScores`, and nflverse revises past weeks.
- The new version's manifest lists the rows changed, the weeks touched and the largest change. v1 measured upstream revisions at median 0.05, p90 0.40, max 3.30 points.
- The card simply shows the new numbers; the game detail shows the corrected official, modeled actual and xFP.
- A change to a settled week larger than 1 point for any rostered player is called out in the workflow summary.

**Stale data.** The app compares `through_week` with the league's last fully final week (`lastCompleteWeek`):
- **One week behind:** show the figures with "xFP through Week W".
- **Two or more weeks behind**, or `published_at` older than 10 days in season, or a version the app doesn't know: show "—" with "xFP is out of date". Never show old numbers as current.
- **A game whose file official differs from the app's live MFL score:** that game shows "—" until the next publish.

**Rollback.**
- Files are immutable, so a rollback is a one-line revert of `manifest.json` to the previous file: a reviewed commit, and Pages redeploys.
- The Test target also keeps a config switch (`xfp: false`) that hides the figures without touching data.

**Provenance (#1757) is a dependency.** The register must record ffopportunity as CC-BY-SA 4.0 (share-alike) before the publisher runs. The gamebook snap file is needed only for option B (§6.3). Help carries the attribution line.

**Separate approval checkpoints, in order:**
1. Build the publisher, shared calculation and Test consumer (draft PR).
2. Turn on scheduled publication: a public data writer under the #1455 pause.
3. Merge.
4. Deploy to the Test target.
5. Owner activation per position (Beta, then production) after §12 passes and a phone review.

---

## 10. Owner-facing view (descriptive release)

- **Row:** Actual PPG | xFP PPG | Over Expectations, for RB, WR and TE first; QB only after its decision.
- **Periods:** season and last 2, 4 and 6 *played* games, with "xFP over x of N games" when a gap is inside the window.
- **Game detail, one line per played game:**
  - game date, week, opponent
  - role counting stats:
    - QB: att, cmp, yds, TD, INT, carries, rush yds
    - RB: carries, yds, TD, targets, catches, rec yds
    - WR/TE: targets, catches, yds, TD, air yards
  - official points, modeled actual, xFP, and coverage ("no touches", "—: no data")
- **Roll-up:** the same counting stats over the selected period, as totals and per game.
- **Help:**
  - xFP is what his targets, carries and throws are usually worth in UPS scoring.
  - Over Expectations compares catches, yards, touchdowns, first downs and two-point plays on both sides.
  - Returns, tackles, sacks, fumbles and bonuses count only in Actual PPG.
  - Touchdowns above or below expectation usually don't last within a season.
- **Not in this release:** Buy/Hold/Sell, Lineup use, regression flags, waiver rankings, and DL, LB, DB, K, P.

---

## 11. Dependencies

- **Games played:** Keith's 2026-12-16 ruling (§6.3) is interim A, MFL score weeks; long-term B (gamebook snaps) needs #1757 plus his implementation approval. xFP follows the shared definition.
- **#1757:** CC-BY-SA share-alike for ffopportunity, and gamebook snap provenance.
- **MFL scoring position** in the fetch (§4.3), and an ID override for Gregory Desrosiers. The repo has no `player_id_map_overrides.csv` in any checkout.
- **Canon** `league_context_v1.md` §4/D.0: record the verified eras (§4.2) and the `UY` reading (§7). This is a discrepancy flag; nothing is edited here.
- **Keith's go** for each checkpoint in §9.

---

## 12. Acceptance gate for the descriptive release (approved by Keith, 2026-12-16)

**Approved 2026-12-16** as the per-position sign-off gate for descriptive xFP. RB, WR and TE are the candidates for the first Test build. QB stays Not Available for the first release; QB calibration is a later decision. The approval covers the gate only: Test implementation, scheduled publication, merge, deployment and owner activation each need their own approval, and owner-facing xFP PPG and Over Expectations stay Not Available until then.

**Scope of the initial sign-off (Keith, 2026-12-16):** the completed 2025 regular season (Weeks 1–17) and the latest settled 2026 data: Weeks 1–14 as MFL scored them at the fetch of 2026-12-16 19:13 UTC, with ffopportunity pulled 2026-12-16 20:16 UTC. Games are MFL score weeks (§6.3). For later sign-offs, each check is rerun on the published file for the completed prior season plus the current season's settled weeks, and recorded in the PR before a position activates.

Each position passes or fails on its own. Cutoffs are set by what an owner would see on the card, which shows figures to one decimal.

| # | Check | Cutoff | Why this cutoff (owner effect) | QB | RB | WR | TE |
|---|---|---|---|---|---|---|---|
| G1a | Scoring rules | Scored with the season's MFL rule file (SHA-256 pinned) and MFL scoring position | Otherwise the card prices catches differently from the league (e.g. a TE at 0.8) | pass | pass | pass | pass |
| G1b | Source alignment | Modeled actual pieces = official box pieces in ≥97% of games | At 97%, at most about 1 game in 33 shows a modeled actual that differs from the box line in the game detail, usually by a stat correction under 1 point | 97.3% pass | 99.3% | 99.7% | 99.9% |
| G1c | Official points explained | Official = modeled actual + named pieces (§5.1) to ±0.05 in ≥90% of games | Every gap between Actual PPG and the rest of the card can be named in Help | 92.7% pass | 97.3% | 95.5% | 99.3% |
| G2a | Material bias | Mean Over Expectations across player-seasons within ±0.5 a game | At 0.5, the median player at the position reads half a point under or over, and well over half of all players read one sign | **−0.69 fail** (65% negative) | +0.22 | −0.06 | +0.33 |
| G2b | Usage bias | No season-usage third beyond ±1.0 a game | A whole class of player (starters, or part-timers) would read consistently above or below by a point | largest −0.74, pass | largest +0.77 | largest −0.24 | largest +0.82 |
| G2c | Card consistency | Average (Actual PPG − xFP PPG) − Over Expectations within ±1.0 a game | Beyond 1 point, owners see two figures on one row that disagree in a way Help can't make obvious | **−1.50 fail** | +0.39 | +0.60 | +0.10 |
| G3 | Coverage | ≥99% of the position's played games (MFL score weeks) paired or zero opportunity; every other game listed and shown "—"; 0 duplicate keys; every rostered player mapped | At 99%, a typical 4-game window has no gap; each gap is named on the card | 100% pass | 99.7% | 100% | 100% |
| G4 | Reproducibility | Rebuilding from the manifest's pins gives a byte-identical file; every version keeps its hash | A number an owner quotes can always be traced and re-derived | Offline table reproduced (same SHA-256); the published file is not built yet | ← | ← | ← |
| — | Release constraints | No predictive wording; no Buy/Hold/Sell; not in Lineup; DL, LB, DB, K, P Not Available; Keith's phone review on real data | — | — | — | — | — |

**Verdict on the approved scope:**
- **RB, WR and TE pass G1–G3**, and are the first Test build's candidates. G4 is proven on the served file by the Test build (§14.2).
- **QB fails G2a and G2c**, so QB stays Not Available for the first release.
- Bias figures are 2025–26 player-seasons; G1c and G3 use 2026 Weeks 1–14 (G3 is 100% on 2025).

---

## 13. Decisions for Keith, one at a time

**Decided 2026-12-16:**
- **Decision 1, approved:** the §12 per-position gate, on the scope stated there. RB, WR and TE are the first Test build's candidates; QB stays Not Available for the first release.
- **Games played, settled:** MFL score weeks now; xFP and Statistics move to gamebook snaps together later (§6.3). Flacco 2026 Week 1 is 0/0; Desrosiers' four games stay in Actual PPG with an xFP gap until his ID is verified; official points in special-teams-only games are kept (Laube Week 8).

**Decision 2 (now): approve Test implementation as proposed in §14,** with the Test worker serving the file to the Test page (§14.4). **Recommended: yes.** It approves a draft PR and its preview only. Deploying the Test worker route and the Test page, scheduled publication (#1455), merge, the Pages deploy and owner activation stay separate approvals.

Queued, each raised only after the one before it is answered:
3. **Test deploy go** (the Test worker route and the Test page), for the phone review in §14.5.
4. **Scheduled publication go** (#1455), which also starts the explicit Pages deploy.
5. **Merge, then per-surface activation** after the phone review.
6. **QB calibration** (later, with fresh 2026 numbers).

Not asked again: the gate (approved), the games-played rule (settled), Option A (settled 2026-12-01), Buy/Hold/Sell and Lineup (out of this release).

---

## 14. Test build proposal (for approval; nothing here is built)

**One outcome, one draft PR:** a publisher that writes one reproducible season file, one shared calculation, and the Test page reading that file at run time, so a new week or a stat correction reaches the phone without an app rebuild. Release 1 positions: RB, WR, TE. QB rows stay in the file (the calculation fixtures use them) but the Test page shows QB as Not Available.

**14.1 What the PR contains**

| Piece | Where | What it does |
|---|---|---|
| Publisher | `scripts/xfp/publish_xfp.py` (+ the v2 logic promoted from this folder) | Builds the season file from pinned public inputs; runs the §12 checks; refuses to publish on a failure (§9 list) |
| Shared calculation | `site/shared/xfp_calc.pure.js`, taken by mobile2027 through its existing `shared.lock.json` | `xfpCard(rows, period)`: games, "x of N" coverage, Actual PPG, xFP PPG, Over Expectations, roll-up counting stats; JS rounding (`Math.round(x*10)/10`) |
| Parity test | safe-tests (`node scripts/safe_tests/run.mjs`) | The JS calculation must reproduce every expected card in `results/v2_fixtures_2026.json` (Flacco 0/0, Desrosiers gap, Laube Week 8, Roschon Johnson, Heyward, Bryce Young), and the publisher's Python totals on the same rows |
| Publish workflow | `.github/workflows/xfp-publish.yml` | `workflow_run` after `nflverse stats refresh`, plus `workflow_dispatch`; ships **disabled** for schedules until Keith's publication go |
| Test worker route | `ups-test` worker only: `GET /api/xfp?season=YYYY` | Reads the manifest and the named file, checks the file's SHA-256 against the manifest, returns both; 10-minute edge cache; no D1, no secret, no write |
| Test page | mobile2027 R31 (draft #1562) | Replaces the build-time pin with a run-time read of that one route through the existing loader; shows "xFP through Week W" and "x of N games"; stale rules from §9 |

**14.2 Reproducibility of the served file**
- **Deterministic file:** rows sorted by MFL ID then week; fixed key order; numbers rounded to 4 decimals; no timestamp, run ID or path inside the data file (they live in the manifest).
- **Content-addressed and immutable:** `site/data/xfp/<season>/xfp_<season>_<sha256 first 16>.json`. A new version is a new file; old files stay.
- **Manifest pins:** the file's SHA-256 and bytes; each input's SHA-256 and fetch time (ffopportunity parquet, MFL `playerScores`, `players` and `rules`, the ID map, nflverse release timestamps); the code commit; Python, polars and nflreadpy versions; `through_week`; the change summary against the previous version.
- **Three checks, all required:**
  1. **Rebuild check (before commit):** a second job on a fresh runner rebuilds from the saved input bundle (kept as a workflow artifact) and must produce the identical SHA-256, or nothing is published.
  2. **Served check (after deploy):** the workflow fetches the file from its public Pages address and compares the SHA-256 with the manifest, retrying for up to 15 minutes (Pages caches for about 10).
  3. **Read check (every page load):** the Test worker compares the SHA-256 again before serving; a mismatch serves "—" with "xFP is being updated".
- **Local proof:** `publish_xfp.py --from-bundle <dir>` reproduces any version on Keith's Mac from the artifact.

**14.3 The explicit Pages deploy trigger**
- **Why it must be explicit:** a push made with the workflow's own `GITHUB_TOKEN` does not start other workflows. A commit to `site/data/xfp/` by the publisher would therefore never run `pages-deploy.yml`'s push trigger. (`mfl-daily-snapshot.yml` writes outside `site/`, so it never needed one.)
- **The trigger:** after the commit lands on `main`, the publisher runs `gh workflow run pages-deploy.yml --ref main` (the workflow already has `workflow_dispatch`; the job needs `actions: write`), records the run ID in the job summary, waits for it with `gh run watch`, then runs the served check.
- **What it deploys:** `pages-deploy.yml` publishes all of `site/` from `main`, so it is a production website deploy, not an xFP-only one. Its own guard (`check_no_session_cookie.mjs`) still runs. That is why scheduled publication needs Keith's go under #1455.
- **Collision:** Pages uses one concurrency group that cancels in-flight runs; if another site push cancels the xFP run, the newer run serves the same `main`, and the served check confirms it.

**14.4 How the Test page reads the file**
- **Recommended:** through the `ups-test` worker route. The Test page's reviewed content policy names the Test worker only, and its loader allows a fixed list of worker GET routes. Reading through the worker keeps that policy unchanged and adds one GET route to the list.
- **Alternative:** add the Pages origin to the Test page's `connect-src` and loader allowlist. Less code, but it widens the reviewed policy that the R31 build scan and tests pin.
- Production and the Beta are untouched: their pages never call the route.

**14.5 Phone preview on real data, showing a new week and a correction without an app rebuild**

Before scheduled publication or a merge, the preview reads from the draft branch instead of Pages: the publisher runs by `workflow_dispatch` with `--target preview` and commits to the draft PR branch, and the Test worker's source setting points at that branch's public file address. Everything else (file, manifest, checks, page) is the production path.

| Step | Action | What Keith taps and sees |
|---|---|---|
| 0 | Deploy the Test page and worker route once (after the Test deploy go) | Note the Test page's deploy ID; it must not change in steps 1–3 |
| 1 | Publish real 2026 data with `--through-week 13` | Test page › Team › Performance: RB/WR/TE show xFP PPG and Over Expectations "through Week 13"; QB rows show Not Available |
| 2 | **Settled new week:** publish again with Week 14 (real, settled) | Reload the page: "through Week 14", the game detail gains each player's Week 14 line, the season card changes. The deploy ID is unchanged |
| 3 | **Stat correction:** rerun after MFL's and nflverse's post-week corrections | The manifest's change summary names each corrected game; the game detail shows the new official points and the card follows. Deploy ID unchanged |
| 4 | Stale and rollback | Point the preview manifest back one version: the page shows the earlier numbers. A manifest two weeks old shows "—" with "xFP is out of date" |

- **Real correction source for step 3:** compare the cached 2026-12-16 19:13 UTC MFL scores with a fresh fetch after the correction window; any change to an RB, WR or TE is a real correction. If none touches those positions, I'll come back to Keith before using a labeled test correction, and only on the preview source, never the Pages file.
- **Proof returned:** the phone link and what to tap, screenshots at 320 and 375 px for each step, the worker request log showing one GET per load, the unchanged deploy ID, and the three reproducibility checks' output.
- **Not verified by this preview:** authenticated MFL owner sessions on the production site, and the Pages path itself (it starts only with the publication go).

**14.6 Cost and limits**
- **D1:** none, read or write.
- **Worker:** one cached GET per Test page load.
- **Actions:** one publish job per nflverse refresh pass, a few minutes each.
- **Data:** about 5,500 rows a season, roughly 2 MB of JSON per version, all public nflverse (CC-BY-SA, attributed) and MFL export data; no names beyond what the MFL players export already publishes.

---

## Not verified

- No UI was built or run, so there was no authenticated MFL behavior, no iPhone Safari check and no phone preview.
- The upstream model's features beyond the published vignettes, and any change behind "latest".
- 2021–2024 participation (no offline snap file). Those seasons' MFL-only rows are unclassified.
- 2025 50+ yard TDs and pick-sixes (no 2025 play-by-play cached). They sit in "unexplained" in §5.1.
- Whether gross punting scores for punters (§7).
- The MFL 2026 scores are as of 2026-12-16 19:13 UTC; any later stat correction isn't reflected.

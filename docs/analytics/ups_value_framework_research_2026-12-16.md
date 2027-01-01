# UPS Advanced Analytics: Player Value, Competitive Impact and Injury Intelligence

**Research report, 2026-12-16.** Research only: nothing was built, merged, deployed or published. **No production D1 rows were read** in this study. Inputs:
- a cached one-time D1 extract from 2026-12-14 (private injury review; custodian Keith);
- read-only MFL exports for league 74598, 2024–2026.

All numbers are regular season (Weeks 1–14) unless stated. Retrospective (what happened) and predictive (what to expect) are kept separate throughout. No result in this report is a price, a grade, or a recommendation to an owner.

Sections follow the brief's 14 deliverables. **§0** is the independent challenge for the ChatGPT review. This is the public copy: figures from unpublished private reviews (the injury review, the All-Play value study, commissioner-only auction analysis) are referenced by name only. The full copy, data and scripts are private (custodian: Keith).

---

## 1. Executive summary

**What an owner would notice.** UPS already has about eight different "value" numbers: win chunks, card APW, FO Above Replacement, Trade results vs median, the Wire IDP value, an All-Play value study, a private injury review and the grader's points. They use different baselines and none of them agree. The most visible one, **win chunks, is empty for every 2026 player-week**, while some pages print it as 0.0 or rank everyone #1 (§2, data discrepancy). The first job is one shared definition, not a new score.

**Main findings (2024–2026, 9,044 starter player-weeks):**
1. **Realistic replacement is much lower than hindsight benchmarks.** A realistic replacement is the better of the owner's own bench and the best free agent known before the week. Per start it averages QB 9.3, RB 8.3, WR 8.6, TE 7.6, PK 8.7, PN 8.5, DL 5.9, LB 5.8, DB 5.9. The hindsight "top 3 free agents that week" is 2–3× higher for WR, TE and IDP (WR 17.5, DB 18.5), because nobody knows in advance which free agent will score.
2. **Replacement differs by franchise far more than by week.** In 2026 the realistic RB replacement ran from 4.6 to 16.8 points per start depending on the bench. No consistent early/mid/late-season trend survived once hindsight was removed. QB replacement is almost always the owner's own bench: the superflex waiver wire is empty (best known free-agent QB averaged 3.0).
3. **Points above realistic replacement (PAR) explains All-Play impact far better than raw points.** The Spearman correlation with a player's retrospective All-Play wins added was 0.76–0.79, against 0.58–0.66 for raw points, 0.09–0.27 for points per $1K, and 0.27–0.46 for salary. About **8–9 All-Play wins per 100 PAR** (8.9, 9.3, 8.1 by season).
4. **None of these retrospective measures forecasts next season well.** Spearman with next season's All-Play impact (n≈260 players each year): raw points 0.37–0.38, PPG 0.35–0.41, PAR 0.37–0.39, retrospective All-Play 0.29–0.32, salary 0.30–0.38. **Points per $1K is negative (−0.14 to −0.23).** Prediction needs its own track (projections, usage, xFP when approved), validated on a locked holdout.
5. **Player All-Play wins are not additive.** Summing the 18 starters' individual All-Play impacts gives 6.7 per franchise-week; replacing them jointly changes 4.1–4.3. Summing overstates by about 60%, because All-Play is capped at 11 per week. Player-level win credit must never be added up into team totals.
6. **Playoff impact is real but rare and lumpy.** In 2026, 17 of 604 player stints would have changed the playoff field if swapped for a realistic replacement. Nearly all of them sit on one bubble (Hawks vs CBP, 3 All-Play wins apart). Seven of 12 franchises were 15+ All-Play wins from changing status, so their marginal 2026 wins had no playoff leverage. **The same player is worth different amounts to a contender and a rebuilder.**
7. **Kickers and punters have essentially no value above replacement.** Owners' started punters scored below the best-known free-agent punter in all three seasons (PN PAR −28, −203, −418). PK PAR is near zero. IDP is positive but unstable year to year. Price and display these as tiers, never ranks.
8. **Contract value must be multi-year and schedule-based.** Smith-Njigba ($1K → $55K) and Chase ($26K → $103K) both come from restructured extension schedules, not tags or rookie expiries. The same 2026 production is worth very different amounts in 2027.

**Recommendation.**
- A **multidimensional value card** per player, with no single composite score. Its dimensions are Current impact, Contract and cap, Future control, Availability risk and Market context. Each has its own baseline and uncertainty.
- PAR (vs realistic replacement) is the common currency. All-Play wins appear only as a translation and at team level.
- Predictive values live in a separate, labeled track.
- Phase 1 is definitions plus an offline precompute (no D1), reviewed privately before anything reaches owners.

---

## 0. Independent challenge (for the ChatGPT review)

| Question in the brief | Answer, with evidence | Alternative proposed |
|---|---|---|
| **Is WAR right for UPS?** | Only partly. UPS's real currency is All-Play (seeding and wild cards use it; F.1), so "All-Play wins above replacement" is the natural WAR. But (a) it is ≈ PAR × 0.08–0.09 at season level with extra week-to-week noise. Smith-Njigba (PAR 241, AP +13) and Goff (PAR 237, AP +27) had the same PAR, but JSN's big weeks came when C-Town was already winning. (b) It is not additive (−60% at team level). (c) It forecasts worse than PAR (0.29–0.32 vs 0.37–0.39). | Use **PAR** as the player currency. Show **All-Play wins changed** only as a retrospective, team-level or "what it changed" line, never as a player rank. |
| **Which existing metrics already answer these questions?** | FO "Above Replacement" (approved: owned-roster lineup, slot-eligible free-agent baselines) already *is* a PAR. The private injury review already does as-of valuation, waiver benchmarks, an exact optimizer and Shapley. `season_sim` already turns absences into playoff odds. Trade results (#1636) is settled on median-starter. Win chunks is broken for 2026 and its card "APW" is superseded (`analysis_v12` says so). | Converge on these: one replacement registry (§4) that FO, the injury review, Wire and any new value layer read. Retire or relabel win chunks (decision). Do not build an eighth number. |
| **How should replacement players be chosen?** | Not by rank cutoff. The brief's candidates were tested (§4). Hindsight benchmarks overstate by 2–3×; rank cutoffs ignore that QB replacement is the bench and K/P replacement is the wire. | **Realistic replacement:** the better of (own bench, best known free agent), chosen only with information from before the week, eligible for the vacated slot under UPS lineup limits. Show the franchise-specific value and a league-typical value side by side. |
| **Can individual win contribution be calculated without misleading attribution?** | Per player-week, as "this swap changes the team's All-Play result by X", yes. That is exact and honest. Summed into player-season "wins", it double-counts (non-additive) and ranks are unstable past the top 2–3 (prior All-Play value study). Shapley fixes additivity but costs 2^18 lineups per franchise-week and is hard to explain. | Report player-level **PAR** (additive by construction) with ranges. Report **team-level** All-Play/H2H/playoff impact computed jointly. Use Shapley only inside the injury layer, where the injury review already uses it on small injured sets. |
| **How should injury impact be quantified?** | The injury review's method is sound (as-of expectation, taxonomy, no hindsight) but stops at points. It lacks realized outcomes, uncertainty, cap relief and multi-season history. | Keep the injury review's settled rulings. Add layers: All-Play and H2H changed (exact recount), a playoff-odds delta via `season_sim`, an IR cap-relief ledger, and contract-risk history. Always with ranges. |
| **Does a single score help or hurt?** | It hurts. The dimensions move in different directions (Chase 2026: high impact and cheap now, expensive later). Weights would be arbitrary and would hide the contender/rebuilder difference. A score invites false precision (ranks past top 3 unstable). It also collides with settled rules: points per $1K is descriptive, no "who won" on trades, LRDG/auction intel is commissioner-only. | A five-dimension card with tiers and ranges. Owners combine the dimensions themselves for their situation (contending or rebuilding). |
| **Which measures actually improve an owner's decisions?** | Retrospective measures don't forecast (finding 4), so they help mostly with *understanding* (what worked, what it cost). Decisions need: forward PAR from projections and usage; the contract schedule and cut cost; the owner's own replacement level (bench depth); and playoff leverage. | Build decision views on the predictive track only, and test each with a forward holdout (2027 Weeks 1–8) before owners see it (§11). |

---

## 2. Inventory of existing work

Detailed inventories A–E (repo code, GitHub, prior research and decision register, injury, contracts) are private working files (custodian: Keith). Summary:

| Item | Where | Baseline / method | Owner-visible | Status |
|---|---|---|---|---|
| **Win chunks** (`src_weekly.win_chunks`, `src_baselines`, `player_season_wc_rank`) | legacy pipeline (writer not in repo); Worker z at `worker/src/index.js:15610`; FO, Roster Workbench, Rookie Hub, player modal | (score − p50 starter) / (p80 − p50), **median starter, not replacement** | Yes | **Operational but broken:** NULL for every 2026 row. Roster Workbench and Rookie Hub print 0.0; the weekly rank table likely shows #1 for everyone (not confirmed on screen). "Win chunks" means three different things in code. |
| **Card "APW"** (win chunks × β) | `index.js:506` | positional leverage β (QB .88 … LB .38) | Yes | **Superseded** (`docs/auction/analysis_v12` says it is not All-Play wins) but still displayed. |
| FO **Above Replacement** / lineup strength | `site/shared/lineup_strength.js`, `trade_fit.js` | owned-roster best legal lineup; slot-eligible free agents as baseline | Yes (desktop FO) | **Validated/approved, operational** (rulings 10-21). |
| **Trade results** vs median (#1636) | integration branch only | start − weekly median starter by group; points while rostered | Not yet | **Approved, calculated-not-owner-visible** (not on main or live). Median is settled for that report. |
| **Trade grader** (#1343) | `trade_grader.py`, snapshot | PPG×17×decay, $62/pt, **IDP = 0**, no replacement | Yes (Discord bot) | **Operational, snapshot failing** since 12-01 (#1568). Grader v2 (replacement, injury, symmetric) deferred (BL-A21.1). |
| **All-Play value study** (reviewed 11-21) | private (custodian Keith) | slot-aware benchmark | No | **Validated descriptive**; its dollar conversion is **not a price**. |
| **Auction FA value / War Room / Draft Intel** | `docs/auction/*`, `/api/auction/*` | APW-by-ADP curves, expected price | Commissioner only | **Calculated-not-owner-visible** (LRDG rule: never on owner screens). |
| **IDP value** (`pipelines/etl/wire/idp_value.py`) | Wire | rank replacement DL26/LB27/DB30, 0.40 shrink | Via Wire | **Operational**; tiers only (year-to-year r: DL .32, DB .30, LB ≈0). |
| **ELITE tier rule** (`tiering.py`) | Wire | 5% gap rule; caps by position | Yes | **Validated/approved** (annual reconfirm). |
| **Season sim** (`season_sim.py`, #1063) | Wire, UPS Center, Standings forecast | Monte Carlo; free-agent replacement 3rd/6th/12th | Yes | **Operational, run by hand**; newest committed file is week 11. |
| **Injury review (private)** | private (custodian Keith) | as-of expected-if-healthy valuation, waiver benchmark, lineup optimizer | No | **Method rulings made 12-14; unpublished.** |
| **xFP** | `site/wire/data/xfp_2026_wk01..10`, 2025 Stats Workbench; 2.0 draft #1562 | ffopportunity rescored to UPS | Desktop 2025 + Wire | **Experimental for 2.0**; no approved 2.0 output; offense only; owned by the xFP workstream. |
| **Reporting suite** (#1619, G1–G10) | 2.0 Reports | G5 "player value vs contract (points over replacement)" planned | Partly | **Incomplete.** G5 is this report's natural home. |
| **Deep cuts VOSM, UPS Center "edge"** | private editorial | value over starter median; edge over 6 just outside | Editorial | **Experimental.** |
| Deferred backlog rows | #1503 | BL-A17 advanced metrics parked; **BL-A18 "all-position all-play contribution" (Dak work)**; BL-A21.1 grader v2 | n/a | **Tabled**; this study is the evidence BL-A17/A18 asked for. |

**Replacement level is defined at least eight ways today:**
1. QB24/RB30/WR40/TE13 in `build_apw_seasonal.py`
2. DL26/LB27/DB30 in `idp_value.py`
3. the same plus PK12/PN12 in `tiering.py`
4. the 3rd/6th/12th-best free agent in `season_sim.py`
5. the 28th-best projected IDP in `/api/adp-board`
6. FO slot-eligible free agents
7. the median starter in Trade results and win chunks
8. the injury review's waiver benchmark

**Settled rulings this framework must respect** (from B §4 and C §3, not reopened):
- season value = redraft;
- pick slots only from MFL draft results;
- fail closed, never default (NO FAIL-OPEN);
- points per $1K descriptive only;
- no "who won" verdict on trades;
- package attribution: only an exact one-for-one with no cap money;
- points while rostered;
- Trade results uses the median starter;
- LRDG and auction intel commissioner-only;
- grader R1 picks on football value; published grades never restated;
- the injury review's method rulings (12-14);
- xFP method option A;
- #1757 provenance (no PFR/SR access; PFF held);
- the D1 efficiency rules.

---

## 3. Current-method assessment

| Method | What is good | What is wrong or risky for UPS |
|---|---|---|
| Win chunks | Position-normalized; cheap | Empty for 2026; median-starter baseline rewards merely average starters as zero and punishes depth; three meanings in code; misleading 0.0 and "#1" displays. |
| Card APW (β) | Tries to translate to wins | Its own canon doc says it is not All-Play wins; β doesn't transfer across seasons. |
| FO Above Replacement | Owned-roster lineup; slot-aware; approved | Uses PPG (no week-by-week availability); free-agent baseline choice not documented against hindsight. |
| Trade grader v1 | Fails closed; pick model ruled | IDP = 0; no replacement level; flat $/pt; backtest matched outcome 21–22 of 45 star trades. |
| All-Play value study | Reproduced exactly | Hindsight benchmark; dollar conversion floor-dependent; ranks unstable past the top few. |
| Points per $1K | Easy to read | Dominated by $1K players (2026 top 15: four kickers, IDP); Spearman with All-Play impact 0.09–0.27; **negative** as a predictor. Correctly ruled descriptive. |
| Injury review | Best-designed as-of value estimator found | Points only; 2026 only; no ranges; long absences keep the pre-injury value. |

---

## 4. Replacement alternatives

**Method.** For every starter-week (2024–2026, 9,044 rows), the player was removed and the vacated slot refilled under UPS lineup limits:
- 18 starters: QB 1–2, RB 2–5, WR 2–5, TE 1–4, PK 1, PN 1, DL 2–3, LB 2–3, DB 2–3;
- 9 offense, 7 IDP;
- cross-position swaps only where both counts stay legal.

Candidates and selection:
- **Candidates:** the franchise's own bench that week (players who played), and free agents (unrostered at that week's roster stamp).
- **Selection** uses only information from before the week: the season-to-date mean after 2+ appearances, else the prior-season mean, else an uninformed pick (the pool average). Never the actual score.
- **Outcome** = the chosen player's actual score.

A first version of this study **leaked hindsight**. It broke ties by actual score when no as-of information existed, and that inflated Week 1–4 replacement by up to 7 points per start at IDP. Fixed; the lesson goes into validation gate 2 (§11).

**Points per start, 3-season average:**

| Group | Starter avg | Median starter | p10 starter | Hindsight best FA | Hindsight top-3 FA | Known-best FA (as-of) | Own bench (as-of) | **Realistic (better of)** | Share filled from bench |
|---|---|---|---|---|---|---|---|---|---|
| QB | 21.2 | 20.6 | 8.0 | 10.0 | 4.7 | 3.0 | 10.8 | **9.3** | 59% |
| RB | 14.9 | 13.3 | 4.8 | 12.3 | 9.3 | 3.5 | 9.1 | **8.3** | 67% |
| WR | 13.9 | 12.1 | 3.6 | 21.6 | 17.5 | 6.3 | 9.2 | **8.6** | 62% |
| TE | 12.1 | 11.0 | 3.2 | 16.4 | 13.1 | 5.9 | 8.3 | **7.6** | 52% |
| PK | 9.4 | 8.9 | 4.0 | 18.6 | 16.2 | 8.3 | 0.5 | **8.7** | 2% |
| PN | 7.2 | 6.7 | 2.1 | 16.9 | 14.5 | 8.1 | 0.1 | **8.5** | 0% |
| DL | 7.3 | 6.1 | 1.1 | 20.2 | 17.6 | 5.5 | 4.4 | **5.9** | 9% |
| LB | 8.1 | 7.6 | 3.2 | 16.7 | 14.2 | 5.5 | 4.9 | **5.8** | 10% |
| DB | 8.5 | 7.9 | 3.6 | 20.8 | 18.5 | 5.7 | 5.5 | **5.9** | 5% |

("Own bench" can exceed "realistic" because a bench option is chosen by expectation, not by outcome. The realistic column is what the chosen option actually scored.)

**Does replacement differ by franchise, week and phase?**
- **Franchise: yes, strongly.** 2026 realistic replacement per start, lowest to highest franchise:
  - QB 4.9–12.1
  - RB 4.6–16.8
  - WR 5.9–15.5
  - TE 2.5–10.8
  - DL 3.8–6.6, LB 3.1–5.6, DB 3.9–4.5

  Bench depth is real value for offense. For IDP and K/P, replacement is the wire and is close to league-wide.
- **Phase: no consistent pattern** once hindsight is removed. For example, the QB per-start averages for Weeks 1–4, 5–9 and 10+ were 8.1, 12.0, 10.9 in 2024 and 9.5, 8.8, 7.8 in 2026. Byes and injuries move individual weeks, so use weekly values, not a season constant.
- **Position: replacement is not a rank.** Superflex empties the QB wire, so the bench sets QB replacement. K/P replacement is the wire at about the starter level.

**Measures evaluated:**
- **Points above replacement (PAR) and PAR per start:** additive; recommended currency.
- **Marginal lineup production:** what this player adds over the franchise's own next option. That is the franchise-specific PAR. Show it beside league-typical PAR.
- **Incremental salary above replacement cost and cost per incremental point:** only where salary − replacement salary ≥ $3K and PAR ≥ 20. Otherwise report "not meaningful". This guards against divide-by-zero and $1K noise.

**Recommendation:** one shared Replacement Registry. Per season, week, group and franchise it stores: the realistic value, the league-typical value, the inputs, and a flag showing whether the pick was informed. FO, the injury review, Wire, `season_sim` and any value layer read it instead of hard-coding ranks. Trade results stays on the median starter (settled); the registry can expose the median as a labeled context column.

---

## 5. Competitive-impact alternatives

**Retrospective (exact).** For each starter-week, take the team's actual score minus the player's points plus the realistic replacement's points. Then:
- recount All-Play against the other 11 *actual* scores (ties = ½);
- recount H2H against the actual opponent(s) (doubleheader weeks included);
- bench points are tracked separately and never counted.

| Measure | 2024 | 2025 | 2026 |
|---|---|---|---|
| All-Play wins per 100 PAR | 8.9 | 9.3 | 8.1 |
| H2H wins per 100 PAR | pending (matchups incomplete) | pending | 2.1 |
| Spearman: season AP impact vs PAR | 0.79 | 0.76 | 0.79 |
| … vs raw points | 0.66 | 0.58 | 0.58 |
| … vs points per $1K | 0.26 | 0.09 | 0.27 |
| … vs salary | 0.38 | 0.46 | 0.27 |
| Sum of 18 individual AP impacts / joint team impact (per franchise-week) | 6.6 / 4.2 | 6.7 / 4.3 | 6.7 / 4.1 |

**Playoff and championship impact.**
- Each player stint was replaced for all his starts, then the field was recomputed: four division winners by H2H, then two wild cards by All-Play, then PF (canon F.1, approximated: division tiebreakers simplified).
- 2026: **17 of 604 stints** change the field (2.8%) and **2** change the byes. All of them come down to Hawks vs CBP (3 All-Play wins apart).
- Seven of 12 franchises were at least 15 All-Play wins from changing status (2026).
- Championship impact retrospectively is one bracket path, too small a sample to attribute. Use `season_sim` playoff odds for anything probabilistic.

**Options compared:**
- **Marginal All-Play wins (per swap):** exact, explainable, noisy. Keep as a "what it changed" line.
- **Wins above replacement (season sum):** non-additive, unstable. Don't rank players by it.
- **H2H outcomes changed:** exact but schedule luck (UPS designed All-Play to remove it). Show as context only.
- **Expected All-Play wins under alternative lineups:** this is the predictive track: E[score] distributions × the league score distribution. Same machinery as `season_sim`.
- **Playoff/championship probability delta:** best done as `season_sim` with and without the player (predictive), or the retrospective field recount above (descriptive).
- **Formal attribution (Shapley):** exact additivity but 2^18 subsets per franchise-week, and owners can't audit it. Use only for small sets (injured players in a week), as the injury review already does.

**Predictive track (separate, never labeled with retrospective results).**
- Inputs: as-of expected points (injury-review blend), projections (RotoWire for production per the earlier ruling, MFL for availability), usage, and xFP once the xFP workstream's output is approved (never a second xFP model).
- Output: expected PAR rest-of-season and next season, with ranges, plus expected All-Play wins and playoff-odds deltas via `season_sim`.
- It must beat raw-points and salary baselines on a locked holdout before any owner sees it (§11).

---

## 6. Contract-adjusted framework

**Rules used** (canon, summarized in inventory E):
- salary by year = `Y[CL − cy + 1]` from the authoritative schedule (D1 is the source of truth; `contractInfo` labels are not);
- cap charge: active full, IR 50%, taxi $0;
- cut penalty = TCV × 0.75 − salary earned (pro-rated weekly; overrides for sub-$5K, taxi, tag-before-auction, retirement);
- extension = AAV + $10K/$20K (QB/RB/WR/TE) or $3K/$5K (IDP/K/P) per added year, forward-looking TCV and guarantee;
- restructure keeps AAV and re-bases TCV;
- R1 rookie option = Y3 + $5K;
- tag = max(tier price rounded up, ⌈AAV × 1.10⌉), terminal;
- rookie slot salary.

**Five separate dimensions** (never summed):

| Dimension | Question | Measure | Horizon |
|---|---|---|---|
| **Current competitive impact** | What does he add to *this* lineup? | franchise-specific PAR per start, league-typical PAR, availability-adjusted | this season (retrospective and predictive kept apart) |
| **Contract and cap** | What does he cost? | counted cap now (IR half, taxi $0), schedule by year, total obligation, cut cost if released now, share of cap | through contract end |
| **Future control** | What options does the owner hold? | years left, extension/tag/rookie-option eligibility and their priced costs, MYM eligibility, final-year flag | 1–3 seasons |
| **Availability risk** | How likely is he to be there? | games missed history, current designation, age/position base rates (multi-season data needed) | next season |
| **Market context** | What do comparable contracts cost? | descriptive: same-position salaries, auction history (commissioner-only where LRDG rules apply) | descriptive only |

**Illustration: Smith-Njigba and Chase** (schedule from the 2026-12-16 roster snapshot; D1 confirmation queries are in inventory E §3.6, not run):

| | 2026 salary | 2027 salary | Path | 2026 PAR (realistic) | 2026 AP impact | 2027 salary as share of $300K cap | 2026 PAR as share of an average franchise's PAR (≈1,160) |
|---|---|---|---|---|---|---|---|
| Smith-Njigba (C-Town) | $1K | $55K (final year) | 2023 R1.06 → 2025 Ext2 → 2025 restructure 14/1/55 | 241 | +13 | 18% | 21% |
| Chase (HammerTime) | $26K | $103K (final year) | 2021 R1.02 → two Ext2 → 2026 restructure 26/103 | 170 | +19 | 34% | 15% |

Cut cost if released after Week 14 hits the 2027 cap at about $37.7K (JSN) and $75.3K (Chase) (inventory E).
- The card would say: JSN gives similar or better impact for a much smaller share of 2027 cap.
- It would *not* say either contract is "worth" a dollar figure, and it shows the contender/rebuilder difference through leverage (§5), not through a price.

**Other contract findings for the offseason views** (2026 → 2027 scheduled raises with 2026 retrospective impact):
- Burrow $28K→$88K (PAR 312, AP +10)
- Collins $19K→$75K (PAR 108)
- Walker $15K→$59K (PAR 163)
- B. Robinson $14K→$56K (PAR 188)
- Cook $14K→$50K (PAR 133)
- Love $11K→$41K (PAR 257)

These are inputs for "contracts that may no longer justify their cost", to be shown with the predictive track, never as a verdict.

---

## 7. Surplus and opportunity cost

| Method | Verdict for UPS |
|---|---|
| Production above replacement vs incremental salary | **Use**, as two numbers side by side (PAR, salary above minimum). A ratio only where both are meaningful (§4 guard). |
| Historical auction prices | **Descriptive only and commissioner-only** (LRDG rule). Price ≠ value: prior private analysis found prices follow redraft rank and position more than production. |
| Position spending | Useful context (what the league pays per position), not value. |
| Comparable contracts | Useful for the Market context dimension; needs D1 schedules. |
| Marginal cap allocation | The right frame for an owner's decision ("what else could this $ buy?"), but it needs the predictive track and the owner's own roster. Build later. |
| Lineup improvement | = franchise-specific PAR; already the core. |
| Win contribution per cap dollar | **Avoid as a headline**: All-Play wins are non-additive, and dollars per win depends on the year, the auction money and the method (#1637 found no single dollars-to-points rate). |
| Multiyear surplus/deficit | Show the schedule against expected PAR by year (predictive), with ranges. No discounting to one dollar value. |

**Contender vs rebuilder.**
- In 2026, CBP (3 AP wins out) and Hawks (3 in) had maximum leverage: a few PAR changed their season.
- The Long Haulers (43 behind) had none, so their value is future control and cap.

The card shows playoff leverage next to the player. It does not convert value into one dollar figure.

**History and price recommendations stay separate.** Every surplus view is labeled either "what happened" or "projection".

---

## 8. Injury-report assessment

Full assessment in inventory D. Summary:

- **Operational and good:**
  - an hourly first-seen MFL injury ledger (2026 from Aug 29);
  - official report via nflverse;
  - the Saturday Discord Injury Report thread;
  - lineup-violation rulings;
  - IR gating and announcements (including native MFL moves);
  - IR 50% cap math;
  - one shared injury chip (#1311);
  - Wire forecast absences.
- **Open:** #1235 (likely superseded by #1311; a close candidate). Drafts #1666/#1667 (Game Day reads the official report).
- **Private injury review:** strong method, method rulings settled 12-14, unpublished; publication items outstanding (custodian Keith).
- **Weak points:**
  - validated only on healthy games (selection effect);
  - long absences keep the onset value;
  - no role change, no ranges;
  - the waiver benchmark ignores cap, bids and roster limits.
- **Not measured anywhere:**
  - All-Play wins and H2H games lost;
  - playoff-odds effect;
  - per-franchise IR cap relief used;
  - salary paid to injured non-IR players;
  - contract injury risk;
  - any season before 2026.

**Proposed layers** (on top of the injury review, not replacing it):
1. **Realized outcome:** All-Play and H2H recount with the healthy counterfactual score (demonstrated privately on 2026).
2. **Ranges:** the injury review's valuation error propagated to a lineup interval.
3. **Cap relief ledger:** IR salary-weeks × 0.5 per franchise, plus injured-but-active salary.
4. **Contract risk:** games missed per contract year by position and age (multi-season data needed).
5. **Separation:** byes, suspensions, healthy scratches, not on an NFL roster and coach's decisions are already classified by the injury review. Keep them out of "injury".

---

## 9. Case studies (2024–2026, realistic replacement)

PAR and AP impact cover counted starts only; bench points are listed separately.

| Case | Type | Seasons (salary, starts, PAR, AP impact) | Lesson |
|---|---|---|---|
| Josh Allen | elite, expensive QB | 2024 $28K 13 starts PAR 264 AP +29; 2025 $46K PAR 188 AP +11; 2026 $88K PAR 265 AP +23 | Elite impact is stable, but at $88K the cap share is the story. Contract dimension, not impact. |
| Smith-Njigba vs Goff | same PAR, different AP | JSN 2026 PAR 241 AP +13; Goff 2026 PAR 237 AP +27 | AP depends on *when* points landed. Retrospective AP is noisy; don't rank by it. |
| Christian Watson | cheap breakout | 2026 $1K PAR 188 AP +18 (two franchises) | Points per $1K would rank him top, which is right here but wrong for $1K kickers. |
| Chase | backloaded extension | 2024 $14K PAR 210; 2025 $33K PAR 171; 2026 $26K PAR 170 → 2027 $103K | Multi-year schedule changes the value picture, not the production. |
| Burrow | injury year, then big raise | 2025 $46K 2 starts PAR −19; 2026 $28K PAR 312 → 2027 $88K | Availability risk and contract go together. |
| A.J. Brown | expensive, injured | 2025 $73K PAR 66; 2026 $56K 4 starts PAR −29 (IR) | IR halves the cap charge but the counted contribution is near zero. Injury layer + cap ledger. |
| Shough, Golden | rookie deals | 2026 $5K: Shough PAR 158 AP +19; Golden PAR 108 AP +10 | Rookie contracts carry the biggest surplus; future control matters. |
| Puka Nacua | partial season | 2026 $22K 7 starts PAR 154 AP +7 | Per-start PAR is high; season total depends on availability. |
| Jaylen Waddle | salary without impact | 2024–26 $30K, PAR 28 / 81 / 23 | A cost without counted contribution; a candidate for the offseason review view. |
| Kickers | K | 2026 best PK PAR +33 at $1K; worst −19 | No reliable value above the wire; tier only. |
| Punters | P | Every 2026 punter with 8+ starts had negative PAR | Streamable; any salary over the minimum is waste. |
| IDP | DL/LB/DB | 2026 top DB Lake PAR 97 ($1K); top DL Simmons PAR 89 ($5K); Garrett 2025 PAR 106, 2026 PAR 2 | Real but unstable value; tiers, not ranks; IDP must not be 0 in grading. |

Trades are shown as points while rostered only, with no "who won" (settled ruling). Auction buys need the commissioner-only auction data, so they are a private follow-up.

---

## 10. Waiver and offseason opportunities (design; nothing built)

**Waiver views**, for all nine groups and labeled "not a recommendation":
- usage gains (targets/carries from nflverse; snap share once #1757 clears snap provenance: the D1 snaps table is PFR-keyed and team snap totals are NULL);
- IDP deployment changes (defensive snaps, tackles);
- declining starters;
- teammate-injury beneficiaries (the injury review's ledger knows who is out);
- opportunity ahead of production (xFP from the xFP workstream, offense only);
- cheap multi-year upside (contract dimension).

**Acquisition rules apply before anything is shown:**
- unrostered ≠ legally acquirable (roster max 30, taxi and IR rules, blind-bid window vs FCFS, cap room in-season, MYM eligibility, ERA pool snapshot in the offseason);
- never rank by cheapness.

**Offseason views:**
- biggest raises against expected PAR (§6 list);
- contracts no longer justified (predictive PAR vs scheduled salary, with ranges);
- cheap marginal producers;
- possible auction entrants (final-year and expiring flags; conditional eligibility is labeled "possible", not confirmed);
- position opportunity (league starts per week by group vs rostered supply);
- cap pressure (reuse the reporting session's 2027 commitments analysis; don't duplicate it);
- championship windows and rebuild candidates (team-level PAR by contract year);
- which past acquisitions produced value (points while rostered by acquisition path; #1638 auction value is the template).

---

## 11. Validation plan (gates before anything reaches owners)

1. **Reproducible:** same inputs give the same outputs; ledger of every source read.
2. **No hindsight:** every selection uses only pre-week data. Test by shuffling actual scores: selections must not change. (This study failed the first time and was fixed.)
3. **Beats baselines on its job:**
   - retrospective measures must explain realized All-Play impact better than raw points (passed: 0.76–0.79 vs 0.58–0.66);
   - predictive measures must beat raw points, PPG and salary on next-period All-Play impact (current retrospective measures fail this; the predictive track must pass it).
4. **Stability:** split-half and week bootstrap ranges; display tiers where ranks overlap.
5. **Out of time:** calibrate on 2022–2024 and test on 2025–2026. This needs 2022–23 free-agent scores (about 35K D1 rows once, measured, or MFL `playerScores` exports).
6. **Rule changes:** lineup limits were identical 2024–2026 (verified). Earlier seasons need the rules-by-season audit (#1487) before pooling.
7. **Hand-checked cases:** §9 list plus 20 random player-weeks traced by hand.
8. **Decision test:** forward test 2027 Weeks 1–8 on a locked holdout. Did the predictive card's top waiver or lineup calls beat raw-points calls?
9. **Survivorship:** include every rostered player-week, dropped and cut players included. Never only current rosters.

---

## 12. Integration proposal

- **One shared data contract: `value_facts`**, produced offline by a pipeline and committed as versioned JSON (no D1 by default).
  - Row: season, week, franchise, player, group, starter/bench, points, realistic replacement and its source, league-typical replacement, PAR, team score, All-Play and H2H changed, informed flag.
  - Season rollups, plus a replacement-registry file.
  - If D1 is ever needed: precompute only, about 3K rows per season, written once per final week, measured per `docs/D1_QUERY_RULES.md`.
- **Consumers read it; nobody recomputes it:**
  - Desktop 2.0 (Statistics "Value" view and Players Performance tab);
  - FO lineup strength (swap its baseline for the registry);
  - Trade results (keeps median; the registry adds a context column);
  - grader v2 (when unparked; fixes IDP = 0);
  - Wire/UPS Center;
  - the injury review (registry as the benchmark source);
  - `season_sim` (replacement inputs).
- **Contextual links, not duplicate reports:**
  - Statistics → player card;
  - Players → card;
  - Market → acquirability-filtered waiver views;
  - Front Office → contract dimension and cut cost;
  - Rookie Draft → rookie-contract surplus history;
  - Free Agent Auction → commissioner-only market context;
  - League History → retrospective team-level All-Play impact.
- **Interfaces touched later** (check the #1503 shared-interface list first): worker routes, `site/m/`, D1. None are touched in Phase 1.

---

## 13. Phased plan

| Phase | Scope | Output | Gate |
|---|---|---|---|
| 0 (this) | Research | this report, private data and scripts | Keith review + ChatGPT review |
| 1 | Definitions | Replacement Registry spec; win-chunks fix-or-retire decision; card dimensions spec | Keith rulings, one at a time |
| 2 | Retrospective precompute 2024–2026 (+2022–23 if approved) | `value_facts` JSON, private review page | gates 1, 2, 4, 6, 7, 9 |
| 3 | Predictive track | as-of expected PAR (injury-review blend + projections + approved xFP), `season_sim` deltas | gates 3, 5, 8 (locked 2027 holdout) |
| 4 | Contract and injury layers | D1 schedules (measured reads), cut cost, IR cap ledger, injury outcome layer | Keith go per layer |
| 5 | Integration | Desktop 2.0 and 2.0 mobile consume `value_facts`; phone preview | Keith go; no merge or deploy without it |

---

## 14. Decisions for Keith (one at a time; only the first is open now)

1. **Framework shape.**
   - **A: multidimensional value card** (impact, contract and cap, future control, availability, market context), no composite score. *(Recommended.)*
   - B: one composite score with published weights.
   - C: a single WAR-style number (All-Play wins above replacement).
2. (Queued) **Replacement definition** for retrospective value: realistic as-of better-of bench and waiver (recommended) vs league-typical only vs hindsight top 3 vs rank cutoff. The Trade results median stays settled.
3. (Queued) **Win chunks:** a data discrepancy (NULL for 2026, 0.0 and "#1" displays). Options: restore the writer, relabel it, or retire it in favor of the registry.
4. (Queued) **Currency:** PAR as the player currency, All-Play wins only at team level and as a "what it changed" line.
5. (Queued) **Phase 2 data scope:** 2024–2026 only (no D1) vs add 2022–23 (≈35K measured D1 rows or MFL exports).
6. (Queued) **Injury outcome layer** on top of the injury review (after the injury review's publication items).

---

## Data requirements and limits

- **Used:**
  - `src_weekly` 2024–2026 (every scored player-week with roster status). Its starter totals reproduce MFL `weeklyResults` franchise scores exactly in every week checked: 2026 W1–13 (420 rows), 2025 W1–8 (252), 2024 W1–3 (96), 0 mismatches;
  - MFL `weeklyResults` (matchups), rosters (salary is stamped for the whole season), `playerScores` 2026 W14 (the src_weekly Week 14 copy was incomplete);
  - players and league settings.
- **Limits:**
  - **Free agents:** the pool is whoever was unrostered at D1's weekly roster stamp. Blind-bid priority, cap room and competition for the same player are not modeled.
  - **Availability:** candidates are players who recorded a score that week, so knowledge of inactives is assumed.
  - **Salaries:** roster salary is season-stamped, so MYM changes appear only in the pickup week. `contractInfo` schedules parsed for 318 of 488 rostered players; D1 not read.
  - **Playoff recount:** H2H tiebreaks simplified.
  - **H2H and playoff recount:** 2024–2025 matchups were incomplete at writing (MFL returned HTTP 429 to most export requests; the fetch was stopped rather than retried hard). H2H rates and playoff leverage are therefore reported for 2026 only.
  - **Usage:** snap data is PFR-keyed (#1757 provenance pending); team snap totals are NULL; xFP covers offense only.
- **Not used:** PFR/Sports Reference, PFF, production D1 writes, any scheduled job.

---

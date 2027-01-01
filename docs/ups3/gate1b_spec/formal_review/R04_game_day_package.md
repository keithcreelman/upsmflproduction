# R04 · Game Day: formal review package (**fully approved and CLOSED 2026-12-17**, §7–§11)

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This approves nothing by itself.** Gate 1C, Gate 2, implementation, merging and deployment are not authorized. PR #1754 stays unmerged.

- **Baseline:** [area review 03](../area_reviews/03_game_day.md), with Keith's 2026-12-16 rulings (§11–§12) and the targeted refinement v2 (§13). **Those rulings are settled and are not reopened here.**
- **This package** gives a home, or a removal question, to the six Game Day capabilities the Gate 1A cross-check found without a home ([01_GATE1A_CROSSCHECK.md](01_GATE1A_CROSSCHECK.md) B7b, X6, B7d, B24, B9b, X36). It also asks Keith to confirm the baseline with its open verifications.
- **Evidence** (code reading of `main` and of the live Mobile 2.0 build 6180ab9d; MFL public exports read 2026-12-17):
  - Week 15 projections, kickoffs, injuries and current rosters;
  - 2026 NFL bye weeks;
  - Weeks 1–14 weekly results and projections.

  Private frames are in `gate1b/formal_review/R04_game_day/`.

## 1. Today: six capabilities, and where they live

| Capability | Desktop today | Mobile 2.0 (live) | Gate 1B |
|---|---|---|---|
| ⚡ Optimal | Game Day lineup (`site/gameday/gameday.html`, its own `autoFill` copy); site/m (`front_office_lineup.js autoFillSlots`) | `planner.optimal` (exact search; staged plan, parity-tested against the classic files) | No home |
| Clear all | Game Day and site/m; never clears a locked player | Plan reset | No home |
| Byes solver | — | Team › Roster › Byes (`coverage.js`: exact assignment; Keith's R9/R10 rules of 2026-11-23) | No home |
| Bye planner | Front Office (`site/shared/bye_planner.js`) | — | No home |
| Win probability | Live scoring (`live_scoring.js winProb`, margin spread 49 from 666 games 2023–25) | Scores (same model) | No home |
| Starter scoring by position | — | Team › Performance (Keith approved and released to Beta 2026-12-09) | No home |

**Two findings:**
1. **Three implementations of Optimal.** The Game Day page copy, the shared `front_office_lineup.js`, and Mobile 2.0's `planner.optimal` exist side by side. Only Mobile 2.0's is parity-tested.
2. **Two bye engines that disagree.** Desktop `bye_planner.js` treats IR, PUP, NFI, SUSP, **HOLD** and RET as absent **in every future week**, and lists free-agent options. Mobile 2.0's `coverage.js` follows Keith's ruling of 2026-11-23:
   - in later weeks IR-type designations are "**not confirmed**", neither available nor confirmed absent;
   - Questionable, Doubtful and **Holdout never remove anyone**;
   - short weeks list taxi and IR options only.

   The same roster can show different coverage on the two products today.

## 2. Recommendations

| # | Recommendation | Why |
|---|---|---|
| G1 | **Best projected lineup** (today's "⚡ Optimal"), in the shared lineup editor on both hosts.<br>- One engine, the parity-tested one, retiring the copies.<br>- It **stages** a proposed lineup and shows each changed slot, the projected gain and each change's deadline.<br>- It never saves and is never the default seed.<br>- It never moves a locked player.<br>- It names Questionable and Doubtful picks, and players with no projection.<br>- Renamed "Best projected" because it is MFL's projection, not a certainty | Owners use it today on both products. The staged model is already approved (§11.1). One engine ends the three-copy risk |
| G2 | **Clear unlocked** (today's "Clear all"), in the editor. It stages an empty lineup for unlocked slots only; the unsaved bar is the confirmation | Small, existing, safe under staging. The new name says what it really does |
| G3 | **Bye coverage: one engine with Mobile 2.0's ruled rules.** The home is Game Day › Lineup › **Weeks ahead**, for the remaining weeks.<br>- Front Office links to it; Needs You shows a short coming week.<br>- Short weeks list taxi and IR options; free agents are a link to Market filtered to the position and week, never a list in Game Day (P10).<br>- After the last NFL bye week it says "No byes remain"<br>Desktop's "points lost to byes" estimate is parked, not dropped (P35) | Keith already ruled the rules (R9/R10). One engine removes the disagreement. The bye solver and the bye planner are the same question |
| G4 | **Win chance: keep, labeled "Estimate"**, in My Matchups opponent rows, before kickoff and live; final results replace it.<br>- One shared model.<br>- The 49-point spread is recalibrated each preseason from the prior three seasons.<br>- When the opponent's lineup is hidden, it uses their best projected lineup, labeled.<br>- Not on Home, feeds or Discord | **It checked out on 2026's real results** (§3). It also gives the live board its tension, without restating facts |
| G5 | **Starter scoring by position: one report** (Mobile 2.0's approved design).<br>- **Home:** League › Franchises › *team* › Performance.<br>- **Game Day** links to it from scoreboard rows and the opponent header.<br>- Front Office roster construction (R03-6 O7) reuses it | It is a season view, not this week's. Game Day stays about this week. One report serves three places (see disagreement D1) |
| G6 | **Confirm the Game Day baseline** (rulings §11–§12, refinement §13) with its open verifications tracked as dependencies (§5) | So the R04 record is complete. Nothing in it is reopened |

## 3. Evidence

**Win chance, checked on 2026** (Weeks 1–14, 222 matchups, both sides; pre-kickoff version, using each team's actual starters and MFL's exported projections):

| Said | Games | Average said | Actually won |
|---|---|---|---|
| 0–10% | 9 | 6% | 11% |
| 10–20% | 33 | 15% | 15% |
| 20–30% | 53 | 25% | 25% |
| 30–40% | 64 | 34% | 31% |
| 40–50% | 63 | 45% | 46% |
| 50–60% | 63 | 55% | 54% |
| 60–70% | 64 | 66% | 69% |
| 70–80% | 53 | 75% | 75% |
| 80–90% | 33 | 85% | 85% |
| 90–100% | 9 | 94% | 89% |

- Accuracy (Brier) score 0.201, against 0.250 for a coin flip; the favorite won 69%.
- **Not tested:** the in-game narrowing. Also, MFL's export of past weeks' projections may differ from what owners saw before kickoff.

**Week 15, Real Deal Creel** (real projections; the submitted lineup is a sample):
- best projected 192.7 vs Pure Greatness 198.0;
- win chance 46%;
- the best projected lineup includes 3 Questionable players.

**Starter scoring by position, Real Deal Creel, Weeks 1–14** (MFL starter scores, points per start, rank of 12):
- DL 9.5 (1st);
- WR 17.9 (2nd);
- K 11.3 (3rd);
- RB 10.3 (11th);
- DB 8.3 (5th; 12th over the last four weeks).

**Bye coverage replay** (today's roster against the real 2026 bye weeks; design illustration only): Week 7 short K and LB, Week 10 short P, Week 14 short LB. No NFL byes remain after Week 14.

## 4. Alternatives

| Item | Alternative | Why not recommended |
|---|---|---|
| G1 | Remove Optimal | Owners use it on both products, and staging removes the auto-save hazard |
| G1 | Keep the name "Optimal" | Implies certainty; the lineup is only optimal for MFL's projection |
| G3 | Keep desktop's rules (IR and holdouts out every week) | Contradicts Keith's 2026-11-23 ruling |
| G3 | Bye coverage in Front Office | Starting lineups are Game Day's job; Front Office links to it |
| G4 | Remove win probability | It is calibrated, and removing it loses a live signal owners have today |
| G4 | Show it on Home | Home is for actions; an estimate there invites over-reading |
| G5 | A "Season" tab in Game Day | Splits Game Day between this week and the season, and duplicates League › Franchises |

## 5. Disagreements, limitations and dependencies

**D1, G5 placement.** Keith's request lists starter scoring under Game Day. I recommend League › Franchises as its home, with Game Day links, because it answers a season question. If Keith wants it inside Game Day, the least disruptive place is a Scoreboard "Season" view reusing the same report.

**Limitations:**
- Win chance is calibrated only before kickoff.
- Bye coverage has little to show after Week 14.
- Best projected depends on MFL's projection coverage for IDP, K and P, which is still to be verified (§12.3).

**Dependencies (P34):**
- one lineup engine and draft state (§11.1);
- the parity suite for best projected, coverage and validation across the three current implementations;
- the week resolver (RR-03, RR-04), RR-08, read-back RR-11, the taxi sign-in RR-12;
- MFL's opponent-lineup visibility before kickoff;
- league time zone, postponed-game locks, refresh interval;
- projection coverage for IDP, K and P;
- the two bracket sources;
- the nflverse weekly feed for box scores;
- the win-model preseason recalibration job;
- bye weeks and the injury feed with lapsed-designation handling.

## 6. Questions for Keith (answered 2026-12-17, §7)
1. **G1:** Best projected lineup in the shared editor (staged only, one engine, renamed)?
2. **G2:** Clear unlocked in the editor (staged, never touches locked players)?
3. **G3:** One bye-coverage engine on Mobile 2.0's ruled rules, at Game Day › Lineup › Weeks ahead, retiring desktop's differing rules?
4. **G4:** Keep win chance, labeled Estimate, in My Matchups only, with preseason recalibration?
5. **G5:** Starter scoring by position at League › Franchises › Performance, linked from Game Day and reused by Front Office? Or inside Game Day?
6. **G6:** Confirm the Game Day baseline (§11–§13 of area review 03), with the open verifications tracked as P34?

## 7. Ruling (Keith, 2026-12-17): all six fully approved, with ChatGPT's refinements
These supplement the 2026-12-16 rulings, which stay approved unless modified here.

| Decision | Ruling |
|---|---|
| G1 Optimal Lineup | Approved. **The name "Optimal Lineup" is kept**, with supporting text: "the highest-projected legal lineup from available MFL projections".<br>**Engine:** one shared engine from Mobile 2.0's tested implementation, fully validated.<br>**Changes:** staged, never submitted automatically. Per-player changes, gains, total and deadlines are shown. Owners can **accept or reject individual changes or dependent groups**, and legality is re-checked after a partial accept.<br>**Rules:** locked players are never moved; all 18 slots including FLEX, SF and DFLX are covered; a missing projection is distinct from a real zero; coverage limits (IDP, K, P) are disclosed; injuries and availability are prominent; ties break deterministically, **preserving late-game flexibility**; state is refreshed before submitting and the save is verified after.<br>Never submits, promotes, activates or transacts. Advanced recommendations (upside, matchup, xFP) stay separate |
| G2 Clear Unlocked | Approved.<br>- Clears unlocked starting selections only.<br>- **Undo** restores the lineup from just before clearing; **Discard** restores the submitted lineup.<br>- Unsaved changes are marked.<br>- Disabled when nothing can be cleared.<br>- Locks are refreshed if a kickoff passes.<br>- Explicit submit only; no confirmation dialog just to clear.<br>- Incomplete lineup: warn and confirm if the rules allow it, block if they don't |
| G3 Bye coverage | Approved. One engine on the Nov 23 rules, at Game Day › Lineup › Weeks Ahead. The desktop calculations retire only after the replacement is validated.<br>**Shows:** a full-season overview with problem weeks and uncovered positions; week drill-down; confirmed vs conditional coverage; uncertain IR kept apart; holdouts not excluded; logic shared with Optimal; no double counting; legal coverage before scoring. No invented future projections.<br>**Actions:** links to the editor, taxi promotion, IR activation, Market and Front Office tools, all validated. Nothing automatic.<br>**Hypothetical roster changes:** assess for launch, otherwise an enhancement.<br>**Needs You:** current-week vacancy, next-week warning, distant problems and uncertain availability, kept distinct.<br>P35 kept |
| G4 Win probability | Approved **with analytical acceptance gates**.<br>**Pregame gate:** 10 items (projection timing and look-ahead; lineup basis; what the backtest validates; what the 49 measures; error distribution; paired observations and multi-opponent dependence; calibration, Brier and baselines; seasons and formats; position coverage).<br>**Live gate:** separate.<br>**Placement:** My Matchups primary; reuse on the Home spotlight, the Scoreboard and labeled hypothetical lineups.<br>**Rules:** never confused with playoff odds; respects lineup visibility; always "Estimate" with its lineup basis. **If unvalidated at launch, show scores and margins without probability.**<br>Historical win-probability timeline: future enhancement, never invented |
| G5 Starter scoring by position | Approved. One report, home League › Franchises › Performance, reused in Game Day, Front Office, Statistics and Mobile 2.0.<br>**Report requirements:** 12 franchises × 9 positions; per start, totals, per franchise-week, starts; averages, ranks and gap; consistency; season, recent and custom weeks; regular season vs postseason; reliable history; player and week drill-downs; logos and colors.<br>**Game Day:** a compact owner-vs-opponent comparison, descriptive only.<br>**Methodology:** documented, unrounded, coordinated with Advanced Analytics and Statistics; never "wins added" |
| G6 Baseline and closure | Approved: the 2026-12-16 rulings plus G1–G5.<br>Carry forward the complete experience listed in Keith's ruling, plus contextual prioritization by week phase (not separate layouts, no forced redirects).<br>The studies are the working visual foundation; refinements go to P5 |

## 8. Response: constraints and evidence
1. **G2, incomplete lineups: warn and confirm, don't block.**
   - Canon §G3 judges a short lineup **at the end of the week, not at kickoff**: an owner may still fill the slot later, say from waivers.
   - An illegal lineup is a disciplinary violation, and the first one is a warning.
   - So the rules permit submitting an incomplete lineup.
2. **G4 item 5: the 49 points measure the wrong quantity, but the value happens to fit.**
   - The code's comment says 49 is the standard deviation of **actual** final margins, 2023–25.
   - The model needs the standard deviation of **forecast error** (actual margin minus projected margin).
   - Measured on 2026 Weeks 1–14 (222 matchups): actual margins 57.5, forecast error **48.5**, mean error +2.2.
   - So the preseason recalibration must be defined on forecast error, or it could drift when scoring levels change.
3. **G4 item 7: the backtest counts each matchup once per team.** Both sides of a matchup are mirror images and multi-opponent weeks reuse one score, so the effective sample is smaller than 222 pairs. The validation must use matchup-level or clustered confidence intervals.
4. **G5 figures check out.** ChatGPT's corrected illustrative numbers match the study rows (gap per start × starts):
   - positive: WR +178.6, DL +75.4, K +23.8 = **+277.8**;
   - negative: RB −135.3, QB −39.2, TE −36.0, P −2.8 = −213.3;
   - net about **+64.5**.

   These are illustrative, built from rounded study inputs.
5. **G1 partial accept.** Moves within a FLEX/SF/DFLX shuffle depend on each other, so they are offered as one group. Accepting part of a group re-runs validation, and may leave a legal lineup that is no longer the best projected one. The panel then says so.
6. **Mobile 2.0's live lineup planner is plan-only.** Its README lists saving and submitting as blocked (BL-M16). The classic phone pages and desktop submit. The one engine (G1) must serve both modes without letting the plan-only build submit.
7. **G4 vs my earlier recommendation.** I had recommended keeping probability off Home. Keith ruled Home reuse in. I accept it; no conflict remains.

## 9. P34: consolidated Game Day acceptance checklist
Each item is verified in implementation, never in static studies. **M** = mandatory: transaction, permission or data integrity. **W** = may be withheld if validation is incomplete: an analytical enhancement.

**A. Lineup execution**

| # | Requirement | Source | Type |
|---|---|---|---|
| A1 | All 18 slots and every FLEX, SF and DFLX combination are legal and enforced | §11.1, G1 | M |
| A2 | Locked players are never moved, cleared or re-slotted (Optimal, Clear, editor) | §11.1, G1, G2 | M |
| A3 | Optimal: one engine, validated against Mobile 2.0's parity suite; projection coverage disclosed; missing ≠ zero; deterministic tiebreak keeps later kickoffs in flex | G1 | M |
| A4 | Optimal partial accept by change or dependent group; re-validated | G1 | M |
| A5 | Clear Unlocked, Undo and Discard behave as ruled; disabled when nothing can be cleared | G2 | M |
| A6 | Incomplete lineup: warning plus explicit confirmation (canon §G3) | G2, §8.1 | M |
| A7 | Fresh server validation before submit; read-back "Applied" only when MFL shows it; "Couldn't confirm" otherwise | §11.1, RR-11 | M |
| A8 | Concurrent edits, timeouts, failed submits and a kickoff during editing are handled without false success or lost edits | §11.1, G2 | M |
| A9 | Taxi and IR actions: eligibility, cap and roster validation; never starts the player; outcome states | §12.4, G3 | M |

**B. Bye coverage**

| # | Requirement | Source | Type |
|---|---|---|---|
| B1 | Nov 23 rules (R9/R10): confirmed vs not-confirmed; Questionable, Doubtful and Holdout never remove anyone | G3 | M |
| B2 | One engine; desktop `bye_planner.js` retired only after parity | G3 | M |
| B3 | IR, taxi and holdout treatment; no player in two slots; legal coverage before scoring | G3 | M |
| B4 | Season overview, week drill-down, conditional coverage labeled | G3 | M |
| B5 | Hypothetical roster changes: feasibility assessed (P37) | G3 | W |

**C. Analytical integrity**

| # | Requirement | Source | Type |
|---|---|---|---|
| C1 | Historical projection timing and look-ahead checked | G4 | W |
| C2 | Pregame win-probability gate (10 items; forecast-error spread; clustered intervals) | G4, §8.2–8.3 | W |
| C3 | Live win-probability gate, separate | G4 | W |
| C4 | Projection coverage for every position including IDP, K and P | G1, G4 | M (disclosure) |
| C5 | Starter scoring methodology documented and shared (G5 list) | G5 | M |
| C6 | Actual, projected, hypothetical and unavailable states are visibly distinct | §12.2, G1–G5 | M |

**D. Data and permissions**

| # | Requirement | Source | Type |
|---|---|---|---|
| D1 | Opponent lineup visibility before kickoff matches MFL; no probability leaks a hidden lineup | §12.3, G4 | M |
| D2 | Authoritative kickoffs, locks and time zone, including postponed games | §12.10 | M |
| D3 | Multi-opponent scoring reconciles with MFL | §11.2 | M |
| D4 | Official vs conditional playoff advancement; the two bracket sources agree | §12.6 | M |
| D5 | Draft-order implications and original vs current pick ownership | §12.6 | M |
| D6 | Stat corrections, historical and live | G4, G5 | M |

**E. Experience and accessibility**

| # | Requirement | Source | Type |
|---|---|---|---|
| E1 | Widths 1024, 1280, 1440, 1920, 2560 | R03-7 V6 | M |
| E2 | Mobile 2.0 functional parity (§11) | G6 | M |
| E3 | Dark, Light and High Contrast | G6 | M |
| E4 | Keyboard and focus | R03-7 V6 | M |
| E5 | Unsaved edits, filters and selections survive refresh | §11.1 | M |
| E6 | Live refresh cadence and freshness line | §11.3 | M |

## 10. Gate 1A capabilities assigned to Game Day: dispositions

| Row | Capability | Disposition |
|---|---|---|
| B5 | Home submitted-lineup grid | Home lineup summary plus Needs You (R02); editing in Game Day |
| B7a | Current-week lineup | Approved: shared editor in My Matchups (2026-12-16) |
| B7b | ⚡ Optimal | **Approved: G1** |
| B7c | Later-week lineups | Approved: Lineup tab week picker (2026-12-16) |
| B7d | Byes solver | **Approved: G3** |
| B8 | Game Day taxi tab | Approved: Front Office sheet over Game Day (2026-12-16); RR-12 tracked |
| B9a | Live scoring, 2–3 opponents | Approved: owner score once (2026-12-16) |
| B9b | Win probability | **Approved: G4**, behind the analytical gates |
| B9c | All-Play board | Approved: Scoreboard plus By Game (2026-12-16) |
| B10a | Pre-kickoff lineup DM | Not Game Day: Settings › Notifications, **R11** (tracked) |
| B24 | Bye planner | **Approved: G3** |
| X6 | Clear all | **Approved: G2** (Clear Unlocked) |
| X35 | Freshness line | Approved (§11.3) |
| X36 | Mobile Team › Performance | **Approved: G5** |
| X40 | Mobile League › Scores | Approved: Scoreboard, ticker, box-score slide-over (§11.4; P34 D-items) |
| X42 | Mobile playoff bracket | Approved: Playoffs (§12.6) |

## 11. Mobile 2.0 parity: nothing silently removed
Live Mobile 2.0 (6180ab9d) Game Day functions, read from `apps/mobile2027` README and DECISIONS:

| Mobile 2.0 function | Desktop 2.0 disposition | Mobile 2.0 itself |
|---|---|---|
| Team › Roster › Lineup (slot tags, opponent and kickoff, injury chip, projection, last-week points) | Shared editor (§11.1, §12.3) | Kept |
| Lineup planner (plan only) | Shared engine; the plan-only mode is kept on Mobile until BL-M16 (§8.6) | Kept |
| Optimal (`planner.optimal`) | G1 starting point | Kept |
| Byes coverage, taxi options, possible IR returns | G3 (one engine on these rules) | Kept |
| Team › Performance and league comparisons | G5 (the same report) | Kept |
| Scores (live, win probability, All-Play), box log | Scoreboard and My Matchups; probability behind the G4 gates | **Keeps showing probability; whether Mobile withholds it before validation is a question for the Mobile 2.0 workstream, not changed here** |
| Standings and Playoffs (bracket) | League and Game Day › Playoffs | Kept |

No Mobile 2.0 function is removed by R04.

## 12. Closure (2026-12-17)
Game Day design requirements are closed: G1–G6 approved, plus the 2026-12-16 baseline.
- **Acceptance:** P34 (§9).
- **Parking lot:** P35–P39.
- **Visual refinements:** P39, for the consistency review.

Nothing is implemented, verified, previewed or released.

## 13. GV1 final visual rulings (Keith, 2026-12-18): acceptance additions
The ruling text is in [P5 §A.12a](P5_consistency_review_package.md). These checks add to P34; nothing in P34 is withdrawn. Where a check differs from an earlier R04 item, the GV1 ruling governs: G2 has "Not confirmed" (GV1-Q2) in place of "Couldn't confirm", and G1 has the win-probability split (GV1-Q4).

| # | Check (Gate 2) | Source |
|---|---|---|
| GD1 | Every score, projected margin and win probability names the franchise it belongs to | GV1 |
| GD2 | Scores, next kickoff, unsaved-change indicator and submission controls stay accessible while scrolling | GV1 |
| GD3 | Position filters; Bench, Taxi and IR sections collapse | GV1 |
| GD4 | Locked and unlocked players are visibly distinct | GV1 |
| GD5 | Live-score refreshes never discard unsaved lineup changes | GV1 |
| GD6 | Missing projections show as missing (never 0), and incomplete coverage is stated | GV1 |
| GD7 | Scoreboard win-probability placement matches the R04 rulings | GV1 |
| GD8 | On submit, a shared engine (the Mobile logic) arranges the lineup. Earlier kickoffs take position-specific slots and Flex, Superflex and Def flex are kept for later kickoffs. Starters are unchanged and locked players are never moved. Ordering is deterministic. | GV1, GV1-Q7 |
| GD9 | Display slot positions are marked as arranged by UPS, separately from what MFL records | GV1-Q7 |
| GD10 | Needs You never counts Questionable starters. Doubtful counts only when league rules require action. Out, bye and empty slots count when a rule-defined obligation exists. Home, Game Day and the global count agree. Discord reminders are unchanged. | GV1-Q1 |
| GD11 | Lineup outcomes are Applied, Not confirmed or Not changed. Requested changes are preserved. After a Not confirmed outcome, the only action is "Check submission status" until the original is verified. | GV1, GV1-Q2 |
| GD12 | Opponent lineups follow the league visibility setting. Opponent unsaved changes are never exposed, directly or through projections, APIs, notifications or snapshots. Desktop and Mobile behave the same. | GV1-Q3 |
| GD13 | Pre-kickoff win probability is an immutable snapshot (lineups, inputs, timestamp, model version). Live probability is separate. A missing snapshot is never reconstructed. Unvalidated measures are withheld. | GV1-Q4 |
| GD14 | The late-processing lineup review exists only behind a commissioner setting that defaults to Off. It isn't active anywhere until a league vote and Keith's explicit approval (#1762). | GV1-Q5 |
| GD15 | UPS Championship and Hawktuah Bowl names are kept. Placement games have descriptive names. Pick implications are shown separately and marked projected or official. Terms agree across Home, Game Day, League and Rookie Draft. | GV1-Q6 |

**Routed to TEST ENV** (shared note, 2026-12-18):
- GD8 (the shared engine taken from Mobile);
- GD11 (verifying the original transaction);
- GD12 (Desktop and Mobile visibility parity);
- GD13 (snapshot storage and validating each model separately);
- GD14's test list, when the vote passes (#1762).

## CP7 (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.21](P5_consistency_review_package.md). **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| GA-CP7 | Routine owner-authorized taxi promotions and demotions execute directly; outcomes only Applied · Not confirmed · Not changed · Held for the commissioner (authorized exceptions only); "Recorded for commissioner" never appears; transaction and audit history kept | CP7 |

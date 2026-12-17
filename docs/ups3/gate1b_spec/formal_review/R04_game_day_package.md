# R04 · Game Day: formal review package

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

## 6. Questions for Keith (all together)
1. **G1:** Best projected lineup in the shared editor (staged only, one engine, renamed)?
2. **G2:** Clear unlocked in the editor (staged, never touches locked players)?
3. **G3:** One bye-coverage engine on Mobile 2.0's ruled rules, at Game Day › Lineup › Weeks ahead, retiring desktop's differing rules?
4. **G4:** Keep win chance, labeled Estimate, in My Matchups only, with preseason recalibration?
5. **G5:** Starter scoring by position at League › Franchises › Performance, linked from Game Day and reused by Front Office? Or inside Game Day?
6. **G6:** Confirm the Game Day baseline (§11–§13 of area review 03), with the open verifications tracked as P34?

# 02 · Data and analytics: what UPS has, what is trustworthy, what it could become

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

**Sources.** Repo files at `4788424e`, GitHub issues (read-only), `docs/DATA_AUTHORITY_MAP.md`, `docs/MODEL_RESEARCH_AND_DATA_AUDIT.md` and the commissioner decision register. Row counts come from those documents; **nothing was re-measured against production D1.**

**Evidence grades.**
- **V:** read in a repo file or issue this session.
- **R:** reported by a doc or issue, not re-checked.
- **U:** uncertain; the reason is stated.

---

## 1. Headline

**Plain English.** UPS has far more football and league data than any public fantasy site can offer for one league. Two things hold that data back:
- it is not presented around owner decisions;
- the contract and transaction history before 2019 has holes.

The weekly scoring layer and 16 seasons of standings are solid. Valuation models (auction values, trade grades) are not ready for owners.

**Technical why.**
- `src_weekly` (UPS points as MFL awarded them) sits alongside the nflverse tables (`nfl_player_weekly` and `_ext`, snaps, red zone, routes, PFR advanced stats, injuries/depth, Vegas, pace). Together they cover **every scored position, including IDP, K and P**.
- The model audit rebuilt UPS scoring from nflverse components:
  - offense 94.5–99.5% exact;
  - IDP 24/24 test groups;
  - kickers 84% (V, `MODEL_RESEARCH_AND_DATA_AUDIT.md` §1.3).
- The weak layer is contracts:
  - there is no unified contract-event ledger;
  - the tables behind the player card's earned-salary history (`player_contracts`, `player_contract_stints`) have no builder or migration in the repo;
  - bid-level auction history before 2026 is not in D1.

---

## 2. Data inventory (summary)

| Domain | Grain | Years | Positions | Quality notes |
|---|---|---|---|---|
| UPS fantasy points (`src_weekly`) | player-week | 2010–2026 | All (2010: offense + K only) | Regular season 2017–25 matches MFL exactly (#1307). **Playoff weeks missing or partial** (#1307, backfill held). Pre-2021 regular season stops at Week 13. 2012–19 starter/bench status lost. |
| Standings, All-Play, efficiency (`src_standings`, weekly team scores) | franchise-season / week | 2010–2026 | — | Known defects: 2010 scores, 2016–18 division W-L, 2011 PF incl. playoffs. Historical seeds recomputed by `/api/standings` disagree with recorded seeds in 13 of 16 seasons (#1329). |
| Matchups / head-to-head | game | Game-level 2012 and 2020–25; playoffs 2010–25; 2013–19 rows of untraced origin (U) | — | MFL exported no pairings for the multi-opponent seasons |
| Franchises and owners | franchise-season | 2010–2026 | — | Canonical owner attribution. Owner career stats are broken (#1335). Some identity rulings open (#1329). |
| Contracts per season (`src_contracts`) | player-season | ~2011–2026 | All | One row per season; some season-owner and price conflicts (#1355) |
| Contract events (extensions, tags, restructures, MYM, MYAC, salary change log) | event | Extensions 2012+; others mostly 2025–26 | All | Pre-2026 restructures/MYMs sparse ("not located", never "none"). 27 dry runs mislabeled as landed. |
| Add/drop, trades | transaction | ~2010/2012–2026 | All | 2010–17 waiver moves missing; 1,653 multi-drop rows missing 2017–25 |
| Rookie drafts | pick | 2012–2026 (1,007 picks, 3-year outcomes) | Off 759, IDP 241, K/P 7 | 20 picks lack a franchise (#1639) |
| Auctions | lot | Results 2012–26 (2,860 rows, R); MFL `auctionResults` 2019–25 verified (1,357 wins); bid-level 2026 in D1 | All | Whether the history table is in D1 is disputed (U); the load was refused 10-22 (GAP-01) |
| Cap penalties / salary adjustments | adjustment | 2012, 2017–2026 | — | 2011 and 2013–16 missing; 2026 attribution gaps (#1502) |
| NFL box scores (nflverse) | player-week | 2011–2026 in D1 | **All incl. IDP, K, P** | At D1's 100-column cap (`_ext` for new columns). 2025 air-yards repair pending. |
| Snaps / red zone / routes / NGS / FTN / PFR advanced | player-week or season | Snaps 2013+, routes 2016+ (**post-season only**), PFR adv 2018+, FTN 2022+ | Mixed; PFR adv covers IDP pass rush and coverage | Routes can't be shown in season. Season-grain tables must not feed in-season models. |
| Injuries, depth charts, Vegas, pace, coaching | week / season | 2011/2014–2025 | Team / all | |
| Prospect profiles | player | Entry year ≥ 1998 (15,333) | All | Static snapshot |
| ADP and dynasty markets (live board; histories) | player-season | Various | Mostly offense; separate IDP board | **No stored in-season dynasty value snapshots.** The FFC history is best-ball (rookies inflated). |
| MFL weekly projections | player-week | 2026 only | All | Run 9–72% below actual UPS scoring by position |
| xFP (expected fantasy points, UPS-scored) | player-season / week | 2025; 2026 weeks 1–11 | **Offense only** | |

**Privacy and licensing flags.** Three committed data files need Keith's review before Desktop 2.0 reuses or links them:
- one commissioner valuation file;
- one per-owner behavior file;
- one manual third-party export served publicly.

The list is in the private research notes; it is not repeated here.

---

## 3. Metric status register (validated vs proposed)

| Metric | Status | Evidence | Display rule for Desktop 2.0 |
|---|---|---|---|
| Fantasy points as awarded (regular season) | **VALIDATED** | #1307 tie-out 2017–25 | Fact. Flag playoff weeks until #1307 is fixed. |
| PPG and positional rank | IN PRODUCTION | `/api/player-seasons`, rulings DR-PPGRANK-ELIG-01, DR-CAREERSEASON-PPG-01 | Fact, with eligibility minimums |
| Team All-Play, seeding | **VALIDATED** | 60/60 team-seasons tie-out; standings releases | Fact; use **recorded** seeds for history |
| Lineup efficiency, points left on bench | IN PRODUCTION | `src_standings.eff` | Fact (flag 2010) |
| Clinch and elimination | IN PRODUCTION | `standings_clinch.js` | Fact |
| Pts Agst (points allowed by NFL defense), NFL-side schedule strength | **VALIDATED (descriptive)** | #1238, #1270; backtest: does **not** predict the next game | Label "descriptive" |
| Starter Boom/Bust/Startable | IN PRODUCTION (mobile) | `/api/player-starter-rates` | **Desktop uses a different definition (#1236).** Unify first. |
| Consistency (floor, ceiling, trend) | IN PRODUCTION, known defect | Wrong in playoff views (#1307) | Fix or hide in playoffs |
| Usage (snap %, targets, routes, RZ, air yards, NGS) | IN PRODUCTION (NFL facts) | Workbench | Fact; routes after the season only |
| Season simulation, playoff odds | **VALIDATED (backtest)** | 2021–25: explains ~40% of spread; Brier 0.187 vs 0.25 naive | **Estimate label.** Rank accuracy fell to .31–.42 in 2023–25. |
| Rookie draft grades | IN PRODUCTION, method not reviewed | `rookie_draft_history.json` | Estimate label |
| xFP and over/under expected | 2025 desktop unreviewed; 2026 HELD | `build_nfl_xfp.py`; reliability calibrated 2006–25 | "Not available" until Keith activates it (ruling). Offense only. |
| xFP "Call" (buy/sell), Sustain±/Luck± | EXPERIMENTAL | Model judgments | Keep unvalidated, or out |
| Player All-Play value (APW/PAR) | EXPERIMENTAL (commissioner) | AP ≈ PAR r 0.97–0.99; ranks past top 3 unstable | Not for owners |
| Auction values (EP v5, three-value board) | **COMMISSIONER-ONLY** (ruling 2026-07-13) | Calibrated 2022–25 | Not for owners |
| Trade grades | HELD, defective | #1343 (silent fallbacks, IDP = 0); #1637 tabled | Do not show |
| Contract surplus / efficiency | PROPOSED | #1619 G5–G7 | Blocked by the contract ledger |
| Earned salary (era-aware) | IN PRODUCTION, **not reproducible** | No builder in repo | Recover before reuse |
| Luck index (wins − All-Play expected wins) | PROPOSED | Proposals doc §2A | Ready from existing data |
| Fantasy-team schedule strength | PROPOSED | Proposals §2B | Ready; playoff inclusion is an open question |
| Injury Luck Index | UNDER REVIEW | Method rulings 12-14 | Publication needs a separate go |
| Owner career stats | **BROKEN** | #1335 | Do not use |
| Dynasty value trends | NOT AVAILABLE | No snapshots | Needs a new scheduled write (go) |
| Matchup projection model | NOT AVAILABLE (tabled) | #1242 | — |

---

## 4. Analytics opportunities: decision, data, work

Every item serves a named owner decision.
- **Cost rule** (`docs/D1_QUERY_RULES.md`): anything that aggregates `src_weekly` or several seasons is served from a precomputed or frozen file, never a live scan.
- **Priority** (H/M/L) weighs owner value against readiness.

| # | Opportunity | Owner decision | Data that exists | Work needed | Priority |
|---|---|---|---|---|---|
| 1 | **Player research page** (stats + usage + contract + market + history in one place) | Start/sit, trade target, extend/tag/cut, bid ceiling | `/api/player-bundle`, workbench groups (all positions), ADP board, contract stints | One Boom/Bust definition (#1236); #1307 playoff weeks; stints builder recovery | **H** |
| 2 | **Contract + production on one row** (salary, % of cap, years left, points/rank in UPS scoring) | Is this contract a bargain or an anchor? | Contracts, `src_weekly`, positional ranks | Join and precompute per season; label formula | **H** |
| 3 | **Three-season cap outlook vs the $300K line** (committed, penalties, space, league rank) | Can I afford this target next year? | Cap Planning math (Worker), adjustments ledger | One cap module (BL-S03/S04) | **H** |
| 4 | **Rule-exact scenario columns** (cut / trade / extend / restructure / tag: this year and next) | Cut, extend or restructure? | `/api/cap-penalty/preview`, extension previews, restructure rules, tag estimates | One tag price source (#1717); show only actions legal now | **H** |
| 5 | **Luck index + fantasy schedule strength** | Is my record real? Sell or buy? | Standings, weekly scores, schedule | Yearly precompute | M |
| 6 | **One playoff forecast and power ranking** with uncertainty shown | All-in or rebuild | `season_sim` files (UPS Center uses them) | Read the same files; show ranges | M |
| 7 | **Franchise history cards and rivalries** | Trade-partner scouting, identity | Finishes, champions, H2H (2012, 2020+), All-Play history | Owner identity rulings (#1329); no `ups_owner_career_stats` | M |
| 8 | **Rookie pick value and slot hit rates** next to the live board | Trade up/down, which pick to use | 1,007 picks with outcomes, tiers, tendencies | Method review of grades | **H** (event) |
| 9 | **Auction comparables as % of cap** (2019–25 verified) | Bid ceiling | MFL `auctionResults` 2019–25 | Precompute; earlier years need the GAP-01 load (go) | **H** (event) |
| 10 | **Points over replacement per $1K by era and position** | Positional cap allocation | `src_weekly`, contracts | #1307; each season's historical cap; era rules (superflex 2022, TE premium 2025) | M |
| 11 | **Actual vs expected (xFP)**, offense | Buy-low / sell-high | xFP 2025, weekly 2026 | Activation ruling; IDP/K/P need a new model | M (held) |
| 12 | **Custom tables, saved views, CSV** | Finding edges across the league | Leaderboard precompute, column groups | Column registry with definitions and era coverage | M |
| 13 | **Player and franchise comparison** (side by side, percentile bars with a "not qualified" state) | Trade and start/sit | Same as #1 | Comparison UI; same-scoring-era guard | M |
| 14 | **Positional matchup context** (descriptive only) | Start/sit | Pts Agst, Vegas | Never present as a forecast (#1238) | L |
| 15 | **Trade analysis** (points while rostered, no verdicts) | Accept or counter | #1636 trade results, `src_trades` | Valuation tabled (#1637) | L (held) |
| 16 | **Dynasty value over time** | Trade timing | Preseason ADP histories only | New weekly snapshot write (go) | L |

---

## 5. Gating items (owned elsewhere; Desktop 2.0 depends on them)

- **#1307 playoff-week backfill** (production write, held). It gates every playoff-history player stat.
- **GAP-01 auction history load** (refused 10-22). It gates auction comparables before 2019.
- **Contract ledger + stints builder recovery** (#1355, #1619). It gates contract efficiency and earned salary.
- **One cap module, one tag price source, one deadline resolver** (BL-S03/S04, #1717, #1677/#1678).
- **Boom/Bust definition** (#1236).
- **Stats drawer read cost** (BL-I17, about 84k rows per open).

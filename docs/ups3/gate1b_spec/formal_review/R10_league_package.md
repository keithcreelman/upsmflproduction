# R10 · League: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

**Process:** decisions are ruled **one at a time, in order** (LG1 → LG11). Each is answered "Fully approve", "Partially approve" (with comments), "Discuss further", or "Defer / parking lot". The ChatGPT slot is reconciled whenever Keith supplies it.

**Sources:**
- [Area review 09](../area_reviews/09_league.md), the first pass.
- Document 2 §9.
- Canon §F (seeding, lines 1741–1825), line 252 (waiver tiebreakers) and the Realignment section.
- Register items P1, P2, P6, P7, P18 and P20.
- `site/standings/mfl_hpm_standings_v2.html`.
- `site/m/views/league.js`.
- The Wire forecast files on `main`, checked 2026-12-17.
- **Visual foundation:** the existing private League study (five frames, AR09 §4). No new design cycle is proposed.

## 0. Settled: preserved, not reopened
| Source | Settled |
|---|---|
| R01 N1, N4 | League is a primary destination. History is reached from League › History, with one underlying view shared with the seasonal pages |
| R06 ST3 | **"Distribute the reports, centralize their discovery."** League › History › Reports is the central catalog. Player research stays in Statistics. Final navigation is decided here |
| R03 | A league-wide rulings and penalties summary lives under League (placement settled). The franchise detail stays in Front Office |
| R03 Q2 | The league cap comparison lives in Cap Plan › Compare teams and is also reachable from League |
| R04 G5 | Starter scoring by position: one report, at League › Franchises › Performance |
| R07 / P18 | One shared league-wide tag tracker, reachable from League |
| R08 AU5 | The league auction tracker is reachable from League |
| R09 RD1, RD6 | Draft history lives in Rookie Draft › History and League › History. One pick record. Ownership at the time of each selection is preserved |
| Canon §F (Keith 2026-11-25) | The seeding ladders: division winners, wild cards, seeds 3–6, seeds 1–2. **Past seeds are read from MFL's bracket, never recomputed** |
| DR-PLAYOFF-RESEED-2026-01 | The 2026 playoffs reseed after round one |
| Standing rules | **Franchise ≠ owner.** No owner names on public pages. The league is "UPS". No invented stats or dates |

## 1. Decision inventory
| # | Decision | Type | Recommendation (short) |
|---|---|---|---|
| **LG1** | League structure | Design | Six tabs: Standings · Scores & Schedule · Franchises · Transactions · History · Calendar. **No owner actions;** every action links to its page. Off-season default: History |
| LG2 | Standings and the playoff picture | Design | Overall table with All-Play, division leaders, server-computed clinch and elimination. Tiebreak help comes from canon §F. **An unresolved tie is shown as unresolved**, never guessed |
| LG3 | Playoff forecast and what-if scenarios (P6) | Design | The forecast is **stale: the newest file on `main` is through Week 11** (checked 2026-12-17). Show it only when it covers the last completed week. Otherwise hide it with a short "not current" note. The P6 what-if uses the same simulation, staged |
| LG4 | Scores & Schedule | Design | Every week and every matchup, from the same scoring source as Game Day. No second scoring display; a matchup opens Game Day |
| LG5 | Franchise pages | Design | 2026 summary, read-only roster and contracts (Front Office components), cap outlook, picks (one pick record), season by season, trades and moves, Performance (G5). **Season by season shows the name the franchise used that year.** A franchise-slot caveat is shown |
| LG6 | Transactions | Design + data | Every move, filtered by type, team and week. **Contract details appear only where a source exists.** An MFL-direct move is labeled "contract details unavailable", never estimated |
| LG7 | History architecture and the Reports catalog (P1, P2, P20) | Design | Sub-tabs: Champions · Records · Rivalries & Head-to-Head · Drafts · Auctions · Trades · Contracts · Season by Season · Reports. Scoring eras are split; head-to-head gaps (only 2012 and 2020–2025 exist) are stated inline. P20 is evidence only |
| LG8 | League-wide trackers hub | Design | One "League trackers" area linking the tag tracker (P18), auction tracker (AU5), rulings and penalties summary (R03), and cap comparison (Q2). Each is one component, not a copy |
| LG9 | Calendar and calendar feeds (P7) | Design + feasibility | Every date comes from the one deadline source. Unconfigured 2027 dates say so (#1750). The subscribe feed is staged, after TEST ENV feasibility |
| LG10 | Desktop and Mobile consistency, and acceptance | Design | One server truth. Mobile 2.0's League help panels ("How seeding works", "Why this order", "Magic numbers") are reused. A capability matrix and a proposed checklist |
| LG11 | Unresolved seeding tie steps | **League rule** (optional) | Canon marks three gaps PENDING KEITH: seeds 3–6 after Points For; division winners level on All-Play (seed 2 and the bye); three-way head-to-head. None has ever happened. **Recommendation: defer.** The site shows "unresolved, commissioner ruling" if one ever occurs |

**Not raised (with reasons):**
- **The Hawk Tuah consolation order (H1–H6)** hasn't been audited. Canon says to review it "only if he wants". Listed for awareness, not asked.
- **The captain-based realignment** (passed May 2026, every three years) is a rule that already exists. League › Standings only displays the divisions MFL holds.
- **Owner names in the history data files** stay with their own workstream (AR09 §5). The pages show franchise names only.
- **#1329 historical seeds** is a backend fix that is already tracked.

## 2. LG1 in detail · League structure (design)
- **Today:**
  - **Desktop:** a standings page with Full League, Divisions, Playoff Picture, Forecast, Weekly, Trends, Playoff Bracket, Historical Finishes, 3-Year Eras, and Best ever / Worst ever. History is spread across standings views and `site/reports/`.
  - **Mobile 2.0:** a League view with seeds, the bracket, divisions, weekly results, team detail, a salary summary, Tale of the Tape and help panels.
- **Recommendation:**
  - **Six tabs:**
    - **Standings** (default in season);
    - **Scores & Schedule**;
    - **Franchises**;
    - **Transactions**;
    - **History** (default in the off-season);
    - **Calendar**.
  - **The record, not the workspace:** League holds no owner actions. Every action links to its page (Front Office, Market, the seasonal events).
  - **Franchise slide-over:** every franchise name opens it, with a link to the full franchise page.
  - **Where today's views go:**
    - Historical Finishes, 3-Year Eras and Best/Worst ever → History.
    - Weekly and Trends → Standings.
    - Bracket → Standings.
    - Reports → History › Reports.
- **Why:** it is the one shared record everyone sees the same way, it places every current view, and it keeps the decisions in Front Office, Market and the events.
- **ChatGPT:** *not yet provided.*
- **Risks:**
  - The tab count is six, two more than the seasonal events. Scores & Schedule could fold into Standings, but Game Day already owns live scoring, so it is kept as a separate, light tab.
  - The off-season default changes what owners see first in January.
- **Ruling needed:** approve the six tabs, the no-actions principle and the seasonal default.

## 3. Remaining decisions (detail presented when each is raised)
| # | Today | Key risks and dependencies |
|---|---|---|
| LG2 | The standings sort follows the worker's seed order (canon §F.2). Clinch and elimination come from the server | A display must never resolve a PENDING tie (LG11) |
| LG3 | The forecast data on `main` stops at Week 11. The page fails closed on mismatched scores | The Wire pipeline cadence is outside Desktop 2.0. Keith decides keep or hide |
| LG4 | The desktop weekly view and Game Day both show scores | One scoring source |
| LG5 | No franchise page on desktop. Mobile has team detail and Tale of the Tape | Franchise names by year need a verified name history. The owner-tenure dataset isn't needed here |
| LG6 | MFL-direct moves are missing from the contract log | A data gap, not a design item. Never estimated |
| LG7 | Head-to-head data covers 2012 and 2020–2025 only. Scoring eras differ | Era normalization belongs to Advanced Analytics (#1759) |
| LG8 | The trackers live on separate pages | Each is one shared component |
| LG9 | 2027 dates aren't configured (#1750) | Feed feasibility through TEST ENV |
| LG10 | Mobile 2.0 League exists | Capability parity |
| LG11 | Canon §F.1.3, §F.1.4 and §F.1.1 PENDING KEITH | Optional league rule. The code already reports them as unresolved |

# R10 · League: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **Ruled 2026-12-18 (§4) and closed (§11); the owner display rule (§13) was ruled 2026-12-18 (§13.1).** §1–§3 are the original inventory and recommendations, superseded where §4 differs. No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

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

## 4. Ruling (Keith, 2026-12-18): LG1–LG11
LG1–LG10 are fully approved, with ChatGPT's refinements. LG11's design safeguards are approved, and its outstanding league-rule questions are deferred. Keith's clarification on historical identity (LG5) is an explicit direction that applies across UPS. These rulings supersede §1–§3 wherever they differ, notably LG1, LG3, LG5, LG7 and LG9.

**What they do not authorize:** they are design requirements, plus the explicit historical-identity direction. They authorize no implementation, production change, merge or deployment. Keith's full text governs; this table is the working summary.

| # | Status | Ruling |
|---|---|---|
| LG1 | Fully approved | **Six primary tabs:** Standings · Scores & Schedule · Franchises · Transactions · History · Calendar.<br>**Seasonal navigation** respects the preferences already approved. History may be *suggested* in the off-season, but it **never overrides bookmarks or saved preferences** (supersedes my "off-season default: History").<br>**Shared pieces:** franchise previews, contextual links, authoritative components.<br>League is the shared record. Transactions are executed in their own workspace |
| LG2 | Fully approved | **Contents:** official standings, divisions, All-Play records, weekly trends, playoff qualification, and **both** postseason brackets.<br>**Also:** historical season selection, franchise branding, draft-pick implications, and explanations of the tiebreakers that apply.<br>**Labeled apart:** official standings and qualification vs calculated performance measures vs simulated probabilities |
| LG3 | Fully approved | **One authoritative forecasting engine** for League, Home, Game Day and UPS Center.<br>**Probabilities:** playoff qualification, division, seed and championship.<br>**Also:** Hawktuah Bowl implications, traded-pick outcomes, and clinching scenarios that can be determined mathematically.<br>**What-if:** interactive, and never touches official records.<br>**Required:** historical validation, a forecast timestamp, the model's identity, and the scoring, scheduling and tiebreaker rules that apply.<br>**A stale forecast is never shown as current.** Dependable forecasting is restored first; the interactive scenarios may be staged |
| LG4 | Fully approved | **Contents:** weekly scoreboard, the complete season schedule, franchise-specific schedules, weekly All-Play results.<br>**Multiple-opponent weeks** are handled correctly.<br>**Also:** historical season selection, confirmed results, live estimates labeled as such, links to Game Day detail.<br>**One set of shared** scoring and matchup services |
| LG5 | Fully approved (**revised owner-centric historical identity model**) | **Branded franchise profiles:** current roster, financial commitments, performance, transactions and relevant history.<br>**Historical identity (Keith's clarification):**<br>- **An MFL franchise ID is an administrative identifier, not a historical identity.** A current owner doesn't inherit a previous owner's accomplishments by occupying the same franchise ID.<br>- Championships, career records, draft performance, trades and head-to-head results **belong to the owner who earned them**, and stay with that owner through team-name or franchise-ID changes.<br>- **Current franchise profiles** emphasize the current owner's tenure and achievements. **Former owners** have their own historical profiles in League History.<br>- **Historical records** keep the team name and the verified ownership that applied at the time.<br>- **Unverified ownership is labeled,** never inferred from a franchise ID.<br>**Scope:** all of UPS, including Draft Night statistics, historical records, rivalry reports, transaction history, draft hit rates and franchise profiles.<br>**Privacy:** the existing owner-name publication and privacy requirements apply. Attribution doesn't by itself authorize publishing personal information |
| LG6 | Fully approved | **One authoritative, searchable transaction history:** trades, acquisitions, draft selections, contract actions, roster moves, posted financial adjustments.<br>**Filters:** season, date, player, franchise, actual owner, draft pick, category.<br>**Draft picks** are traced through successive trades. Confirmed transactions are distinguished from corrections and reversals.<br>**Protected:** losing blind bids, private proxy bids, private trade proposals, owner planning information.<br>The same history is reused across UPS |
| LG7 | Fully approved | **A central, searchable UPS Reports Library.** Every existing and proposed report can be found there, and each keeps **one canonical home** set by the question it answers.<br>**Categories:** league and owner history; rivalries and competitive performance; Rookie Draft; Auctions; Trades; Financials; Advanced analytics.<br>**Reconcile** the complete inventory, including #1619.<br>**No duplicated** reports or metric calculations. Existing capabilities are preserved.<br>**Tracked explicitly:** incomplete historical data, scoring-era differences, unresolved source rights, analytical validation.<br>**This resolves** the historical-reporting placement parked under N5, P1 and P2 |
| LG8 | Fully approved | **A League Trackers index** with contextual links to the authoritative trackers: finalized franchise tags; contract deadlines; draft picks and obligations; cap commitments and compliance; auction nominations; ERA retention; posted rule violations; official playoff status.<br>Operational ownership stays in its own workspace.<br>**Factual activity is kept apart from formal compliance determinations.**<br>**Protected:** unpublished tag choices, and all private planning information |
| LG9 | Fully approved | **Preserved:** My Calendar, League Calendar, Year Overview.<br>**One authoritative calendar source** across UPS.<br>**Includes:** all seasonal events, transaction windows, contract deadlines, matchups, the Round 6 Order Reveal, and the automatic 48-hour pre-FAA cutdown deadline (AU10).<br>**Labeled:** official, calculated, provisional and unconfigured dates.<br>**A subscribable league-wide feed** for common calendar apps. Personalized feeds depend on the established authentication and privacy protections.<br>Dependent dates update automatically, and affected owners are notified of material schedule changes |
| LG10 | Fully approved | **Identical** authoritative information, terminology, definitions and calculations on every device.<br>**Adapted to screen size:** standings, reports, brackets, franchise profiles, transactions, trackers and calendars.<br>**Existing Mobile 2.0 functionality is preserved.**<br>**Required:** real-device and Safari testing, consistent themes, working deep links, and equivalent privacy protections |
| LG11 | **Design safeguards approved; league-rule questions deferred** | **A separate, evidence-based review** of the existing tiebreaker sequence, historical precedents, MFL behavior and the forecasting implementation.<br>**Never** invent a missing tiebreaker or show an unresolved scenario as confirmed seeding.<br>Established rules are preserved. Any genuinely new rule needs separate approval.<br>**Doesn't block** R10 closure |

**Superseded recommendations, recorded:**
- LG1: the off-season History *default* becomes a suggestion that never overrides bookmarks or preferences.
- LG3: my "show it only when current, otherwise hide it" becomes: restore dependable forecasting first, with timestamp and model identity, and never present a stale forecast as current.
- LG5: my "franchise-slot caveat" and "season by season shows the name used that year" are folded into the owner-centric model. Accomplishments follow the owner, not the franchise ID.
- LG7: my fixed sub-tab list becomes the Reports Library categories, each report with one canonical home.
- LG9: the subscribable league-wide feed is approved as a requirement. It is no longer only a feasibility item; personalized feeds stay gated.

## 5. Cross-check: contradictions with prior rulings, canon, data and code
| # | Topic | Finding | Disposition |
|---|---|---|---|
| 1 | **LG5: owner names vs owner credit (material)** | Owner-attributed history needs *some* way to show the owner. The review's standing rule is "no owner names on public pages": R10 §0, Document 2 lines 45 and 371 ("Name withheld"), and AR09. Two related decisions are still open: **#1619 D-6** (owner names in history) and **Doc6 D5** (people and names in franchise art on public pages). Keith's ruling keeps the existing publication rules, so **LG5 can't be fully displayed until that publication question is answered** | **Decision needed (§13): how owners are shown.** Recommendation: key all history to the owner internally. Signed-in league members see owner names. Public and preview pages show the team name used that year and "Former owner" or "Current owner" labels, without names |
| 2 | LG5: verified ownership data | **Three ownership sources disagree:** (a) canon §D.2 (the auction-of-record rule; a replacement owner's career starts with their first auction or draft), encoded only as a manual correction in the local database and **not** applied by the daily ingest; (b) the commissioner's tenure overrides file in the ETL config; (c) a hardcoded owner table in the historical-records builder. Example: **franchise 0002, 2017 season** is credited to the departing owner by canon §D.2 and to the replacement owners by the builder table | **One verified ownership source** governed by canon §D.2 (blocker E3/E4, routed to TEST ENV and the canon owner). R09's line that "owner tenure isn't a verified dataset" is corrected: a canonical rule exists, but its implementation is split three ways and needs verification |
| 3 | LG5: history code keyed by franchise | **Already owner-keyed:** head-to-head history, the champions panels, and draft history (owner fields). **Keyed by franchise ID:** the historical-records builder (all-time series), the Mobile 2.0 finishes and seeds by year, and the finishes valuation input | Each franchise-keyed aggregate is re-keyed to the owner, with the franchise and the team name as attributes (P53 E2). **Build work, not authorized** |
| 4 | LG5 vs my earlier recommendations | My R10 §1 "franchise-slot caveat", §3 "the owner-tenure dataset isn't needed here", AR09 "records are franchise-slot records", and Document 2 "slot records" | **Superseded by LG5.** Owner records are primary. A franchise-ID view, if kept, is secondary and labeled administrative |
| 5 | LG5 vs prior areas | R05 (player ownership history by franchise), R06 ("franchise cards, team records, rivalries"), R09 (hit rates; "franchise-tenure records"; the RD3-Q2 separation). Details in §12 | Amended there; consistent with the RD3-Q2 owner-vs-franchise separation |
| 6 | LG2/LG3: draft-pick implications vs Keith's 2026-11-20 rule | "Pick slots come only from MFL draft results; never inferred from standings" | **Consistent if** the implication is shown as a **projection**, labeled, and never written into the pick record or used for historical slots (P53 B5). RD6 already separates confirmed and provisional positions |
| 7 | LG3: Hawktuah Bowl implications | The Hawktuah consolation order (H1–H6) has **never been audited** (§1, "Not raised") | A dependency for P53 C6. The audit joins the LG11 evidence review |
| 8 | LG3: forecast | The newest forecast on `main` is still Week 11 (rechecked 2026-12-18). Standings fails closed on mismatched scores | Blocker C3. The Wire pipeline's cadence goes to TEST ENV |
| 9 | LG2/LG11: historical seeds | `/api/standings` disagrees with the recorded seeds in 13 of 16 seasons (#1329). Canon §F says past seeds come from MFL's bracket | Consistent with B2. #1329 stays a tracked backend fix |
| 10 | LG7: "eras" | "3-Year Eras" (and `/api/eras`) means **division cycles**, while #1619 and Advanced Analytics use "eras" for **scoring/rule eras** | Terminology fix in the catalog: rename the division view (for example, "Division cycles"). The final wording goes to P5 |
| 11 | LG7: duplicated calculations | Finishes and champions are computed by three renderers. The drop penalty exists in three places, one of them a verbatim mirror. Salary adjustments have three sources, with a known mismatch file. Tag data has four sources. Nomination counts are computed by both client and server. Player points history exists in three places | P53 G2: one calculation each. Recorded for the build; **not fixed here** |
| 12 | LG8: trackers with no source | **ERA retention** (no tracker or route). **Posted rule violations:** rulings live only in Discord posts; `/api/lineup-check` shows *possible* violations. **Pick obligations:** no league-wide source of owed or forfeited picks | Dependencies to TEST ENV; P20 evidence covers the rulings record |
| 13 | LG8: private data | Unpublished tags; auction compliance verdicts (commissioner-only, AU5); proxies and maximum bids; losing blind bids; saved plans; trade-outbox messages | P53 F6 and H3. Two exposure checks are routed **privately** to TEST ENV |
| 14 | LG9 | The 48-hour cutdown deadline (AU10) and the Round 6 Order Reveal (RD13) are both in #1750's scope; 2027 dates aren't configured | Consistent. #1750 stays the dependency |
| 15 | LG1 | Off-season History was my *default*; Keith made it a suggestion | Superseded (§4) |
| 16 | Public data files | Several public data files on `main` already carry owner names (noted in AR09 §5 as its own workstream) | **Not decided here.** Raised again because LG5 widens owner attribution. Flagged privately to TEST ENV; any change is a separate production data decision |

**No other contradiction** was found with canon, the prior rulings or verified MFL behavior. Canon has no rule on publishing owner names; the rule lives in the Desktop 2.0 spec and the private-data handling rules.

## 6. P53 · League acceptance checklist
**Classes:**
- **M** = mandatory for the full launch;
- **G** = gated (needs a separate ruling, data or rights clearance, or validation);
- **E** = future enhancement;
- **I** = investigation first.

**None is marked complete. Not authorized for implementation.**

| # | Check | Class |
|---|---|---|
| **A · Structure (LG1)** | | |
| A1 | Six primary tabs; every current Standings, History and Reports view has a placed home (§7) | M |
| A2 | Off-season History is a suggestion only; bookmarks, deep links and saved preferences always win | M |
| A3 | No transaction executes inside League; every action links to its workspace | M |
| A4 | Shared franchise preview (slide-over) on every franchise name, from one component | M |
| **B · Standings (LG2)** | | |
| B1 | Official standings, divisions, All-Play, weekly trends, qualification, and both brackets (Championship and Hawktuah) | M |
| B2 | Past seasons selectable; past seeds read from MFL's bracket, never recomputed (canon §F) | M |
| B3 | Tiebreaker explanations taken from canon §F; an unresolved tie is shown as unresolved (LG11) | M |
| B4 | Three visibly distinct labels: official, calculated measure, simulated probability | M |
| B5 | Draft-pick implications shown as **projected** and labeled so. Never written into the pick record, and never used to infer a historical slot (Keith 2026-11-20) | M |
| **C · Forecast (LG3)** | | |
| C1 | One forecasting engine serves League, Home, Game Day and UPS Center | M |
| C2 | Every forecast shows its timestamp, model identity and the last week it covers. A forecast older than the last completed week is never shown as current | M |
| C3 | Dependable weekly forecast refresh restored (the latest file on `main` covers Week 11; checked 2026-12-18) | M (blocker) |
| C4 | Historical validation of the model (calibration against past seasons) | I |
| C5 | Clinching and elimination only where mathematically determinable; otherwise probabilities | M |
| C6 | Hawktuah Bowl implications and traded-pick outcomes | G (Hawktuah order audit; one pick record) |
| C7 | Interactive what-if (P6) never touches official records | G (staged after C2–C4) |
| **D · Scores & Schedule (LG4)** | | |
| D1 | Weekly scoreboard, full schedule, franchise schedule, weekly All-Play | M |
| D2 | Multiple-opponent weeks are correct in scores, records and All-Play | M |
| D3 | Live figures labeled as estimates; a matchup opens Game Day; one scoring service | M |
| **E · Franchise profiles and historical identity (LG5)** | | |
| E1 | Profile: current roster, commitments, performance, transactions, from Front Office and shared components | M |
| E2 | Accomplishments attributed to the owner who earned them, never to a franchise ID | M |
| E3 | Current profile emphasizes the current owner's tenure; former owners have History profiles | G (verified ownership dataset; publication rule, §5) |
| E4 | Each historical record shows the team name and verified ownership at the time | G (verified ownership dataset) |
| E5 | Unverified ownership is labeled, never inferred | M |
| E6 | No personal information is published beyond the existing owner-name rules | M |
| **F · Transactions (LG6)** | | |
| F1 | One searchable history: trades, acquisitions, draft selections, contract actions, roster moves, posted financial adjustments | M |
| F2 | Filters: season, date, player, franchise, draft pick, category | M |
| F3 | Filter by actual owner | G (E3, E4) |
| F4 | Draft picks traced through successive trades, from MFL sources only | M |
| F5 | Corrections and reversals distinguished from confirmed transactions | M |
| F6 | Never shown: losing blind bids, private proxies, private trade proposals, planning data | M |
| F7 | MFL-direct moves without a contract source say "contract details unavailable" | M |
| **G · Reports Library (LG7)** | | |
| G1 | Central searchable catalog; every existing and proposed report is listed, each with one canonical home | M |
| G2 | No duplicated report or metric calculation (§7.2 duplicates resolved) | M |
| G3 | Each report states its data limits: incomplete history, scoring era, source rights, validation status | M |
| G4 | Advanced-analytics reports only after validation (#1759) | G |
| G5 | Disciplinary history (P20) | I (evidence via TEST ENV) |
| **H · Trackers (LG8)** | | |
| H1 | Trackers index links each authoritative tracker; no copies | M |
| H2 | Factual activity labeled apart from formal compliance determinations | M |
| H3 | Unpublished tag choices and private planning never shown | M |
| **I · Calendar (LG9)** | | |
| I1 | My Calendar, League Calendar, Year Overview preserved, from one source | M |
| I2 | Labels: official, calculated, provisional, unconfigured | M |
| I3 | Round 6 Order Reveal and the 48-hour cutdown deadline included (#1750) | M |
| I4 | Subscribable league-wide feed (Apple, Google, Outlook) | M (feasibility via TEST ENV) |
| I5 | Personalized feeds | G (authentication and privacy) |
| I6 | Dependent dates recalculate, and affected owners are notified of material changes | M (notifications per existing preferences) |
| **J · Consistency (LG10)** | | |
| J1 | Same terminology, definitions and calculations on Desktop and Mobile 2.0 | M |
| J2 | Mobile 2.0 League functions preserved (§7) | M |
| J3 | Real-device and real Safari testing; themes; deep links; equivalent privacy | M |
| **K · Tiebreakers (LG11)** | | |
| K1 | Evidence review: tiebreaker sequence, precedents, MFL behavior, forecast implementation | I |
| K2 | No invented tiebreaker; an unresolved case is shown as unresolved | M |

## 7. Capability reconciliation (Gate 1A, current Desktop, Mobile 2.0)
### 7.1 Capabilities
| Capability (Gate 1A row) | Desktop today | Mobile 2.0 | Desktop 2.0 home | Disposition |
|---|---|---|---|---|
| Standings views (B35a): Full, Divisions, Playoff Picture, Weekly, Trends, past seasons | ✓ | ✓ | League › Standings | Retained (LG2) |
| Standings details (X29): seed badges, movement, cut line, all-time All-Play rank, points per week, banners | ✓ | ◐ | League › Standings. All-time All-Play rank is **by owner** (LG5) | Retained; enumerated here |
| Forecast (B35b) | ✓ stale | — | Standings › Playoff picture, with timestamp and model | Retained under LG3 (no longer "keep or remove") |
| Playoff bracket, finishes, 3-Year Eras, Best/Worst (X28) | ✓ | ◐ | Brackets → Standings; finishes, division cycles and best/worst → History | Retained; "eras" renamed (§5 #10) |
| Hall of Champions, finishes, eras (B36) | ◐ | ◐ | History › Champions, credited by owner | Improved; #1329 first |
| Head-to-head and All-Play history (B37) | ✓ | ◐ | History › Rivalries | Retained; owner-keyed |
| Mobile League › Standings, Schedule (X41) | — | ✓ | Standings; Scores & Schedule | Retained (LG4) |
| Mobile Tale of the Tape | — | ✓ | Franchise profile / Rivalries | Retained (owner-based already) |
| Mobile Team › Performance (#9) | — | ✓ | League › Franchises › Performance (R04 G5) | Retained |
| Mobile help panels: seeding, order, magic numbers | — | ✓ | Standings explanations (LG2) | Retained |
| Mobile Rosters (Team Detail, Salary Summary) | — | ✓ | Franchise profile, read-only (LG5); cap view via Front Office | Retained |
| Transactions, waiver history (B31) | MFL native | ✓ | League › Transactions (LG6) | Improved |
| Reports hub (B43) | ◐ unreachable | — | Reports Library (LG7) | Consolidated |
| Rookie Historical Picks (X13), Team Tendencies (X14) | ✓ | — | Rookie Draft › History, cataloged; tendencies **by owner** | Retained |
| Calendar: Home 7-day (B4c), Mobile countdowns (X45), commissioner calendar (B47b) | ✓ | ✓ | League › Calendar; utility Calendar; commissioner Calendar & Deadlines | Retained (LG9) |
| Champion poster (B2) | ✓ | — | History › Champions; Home season-close | Retained |
| Auction Tracker, league nominations view (X23, ambiguous) | ✓ | — | Auction Room (AU5), linked from Trackers (LG8) | **Placed by LG8** |

**Nothing is retired.** Classic MFL stays reachable.

### 7.2 Reports Library inventory (LG7), by category and canonical home
| Category | Reports (existing ✓ / proposed ○) | Canonical home | Data limits |
|---|---|---|---|
| League and owner history | ✓ Champions and finishes · ✓ season archive and brackets · ✓ division cycles · ○ owner career and franchise records, streaks · ○ weekly high score · ○ consolation history · ○ team timelines | League › History | #1329 errors; seeds from MFL bracket; ownership source (§5 #2); scoring eras |
| Rivalries and competitive performance | ✓ head-to-head · ✓ All-Play and luck · ○ strength of schedule, lineup efficiency · ○ starter scoring by position (G5) | History › Rivalries; League › Franchises › Performance | Head-to-head covers 2012 and 2020–2025 only; All-Play convention changed in 2017 |
| Rookie Draft | ✓ draft history · ✓ team tendencies (→ owner tendencies) · ✓ draft value · ✓ draft-day trades · ○ hit rates (RD3-Q2) | Rookie Draft › History | 2012 onward; hit rates need #1759 validation |
| Auctions | ✓ FAA results and history · ○ market index · ○ ERA and tag history · ○ auction value | Auctions › Results / Comparables; Statistics › Value | 2012–2018 auction history incomplete; pre-2022 ERA records unknown |
| Trades | ○ trade history and partners · ○ trade results (descriptive, no verdict) | League › Transactions; Statistics › Value | Trade comments are never stored |
| Financials | ○ contract ledger · ✓ salary adjustments · ○ cut history · ✓ commitments · ○ franchise assets · ○ disciplinary history (P20) | League › Transactions (ledger); Front Office (commitments); History (discipline) | No unified contract table; 2013–2016 adjustments missing; many cut penalties lack a player (#1502) |
| Advanced analytics | ○ eras dashboard and comparator · ○ xFP (#1758) · ○ PAR (#1759) · ○ dynasty trends | Statistics (player); League (league-level) | Validation required before display |

**Also cataloged, not placed in R10's first list:** player records (Statistics › Records); the weekly N-series items (byes for all teams, moves this week, lineup efficiency, remaining schedule strength, positional depth), which go to Game Day or Standings; and Lineup check (Game Day). **Commissioner-only reports** (the corrections log and the discrepancy register) are R11, never public.

### 7.3 Trackers inventory (LG8)
| Tracker | Source today | Authoritative home | Gap |
|---|---|---|---|
| Finalized franchise tags | Tag tracking files and the Mobile 2.0 tagging view (four tag sources, §5 #11) | Front Office tags / P18 tracker | Only locked tags are shown; one source needed |
| Contract deadlines | Deadline reminders and `/api/league-events` | League › Calendar | 2027 dates (#1750) |
| Draft picks and obligations | Future-picks data and the franchise-assets route | Rookie Draft (one pick record, RD6) | No league-wide list of owed or forfeited picks |
| Cap commitments and compliance | The auction compliance route; Cap Plan › Compare teams | Front Office (R03 Q2) | Compliance verdicts stay with the commissioner |
| Auction nominations | Auction tracker and the nomination-status route | Auction Room (AU5) | Two count methods (§5 #11) |
| ERA retention | None | Auctions (ERA) | **No source** |
| Posted rule violations | Discord posts; `/api/lineup-check` (possible only) | League rulings summary (R03) | **No public rulings record** (P20) |
| Official playoff status | Standings and bracket routes; Mobile 2.0 magic numbers | League › Standings | Forecast stale (C3) |

## 8. Launch blockers and dependencies (to TEST ENV)
**Blockers:**
- **One verified ownership source** under canon §D.2, applied by the daily ingest; resolve franchise 0002 / 2017 (§5 #2).
- **Forecast refresh** restored, with timestamp and model identity (C2, C3).
- **#1329** historical seeds and finishes.
- **#1750** 2027 calendar dates, including the cutdown deadline and the Round 6 reveal.
- League-wide sources for **pick obligations**, **ERA retention** and **posted rulings** (§5 #12).
- **One calculation each** for the duplicates in §5 #11.
- **Calendar feed** feasibility (I4).

**Privately routed:** the exposure checks in §5 #13 and the public data files in §5 #16.

**Dependencies:**
- Advanced Analytics (#1759): owner hit rates, scoring-era normalization, forecast validation. **#1759 doesn't yet mention owner tenure;** that link is routed.
- Identity Studio (#1761): team-name history and franchise branding.
- #1619 (reporting suite; D-6 answered by §13 once ruled).
- #1488 and #1486 (historical attribution; who entered a pick vs who held it).
- The Hawktuah order audit and the LG11 tiebreaker evidence review.

**Canon owner** (via TEST ENV): canon §D.2 enforcement in future ingestion. No canon text change is required by R10 itself.

## 9. Follow-ups that stay open
| Item | Status | Next |
|---|---|---|
| Owner display rule (LG5 × publication rules) | **Decision needed (§13)** | Keith |
| LG11 tiebreaker evidence review | Approved as a separate review | TEST ENV / canon owner evidence; any new rule separately approved |
| Hawktuah order audit | Not started | With the LG11 review |
| Forecast reliability | Blocker C3 | TEST ENV |
| Historical data completeness (head-to-head gaps, 2013–2016 adjustments, auctions 2012–2018, pre-2022 ERA) | Tracked per report (G3) | Each report states its limits |

## 10. Visual refinements recorded for the whole-product review (P5)
- Three visible label styles: official, calculated measure, simulated probability.
- Every forecast carries a timestamp and the model's name.
- Historical rows show the team name used that year plus the owner credit (per §13).
- Unverified ownership shows an explicit "ownership not verified" label.
- "Division cycles" replaces "3-Year Eras" for the division view.
- One franchise preview component everywhere; the Mobile 2.0 help-panel style is reused for tiebreaker explanations.

## 11. Status
**LG1–LG11 are recorded. The R10 League design review is closed** (LG11's league-rule questions are deferred to the separate evidence review and don't block closure). **One decision remains for Keith (§13):** how owners are shown, which LG5's display depends on. P53 is the acceptance checklist. P15, P31 and P32 stay tracked separately. PR #1754 stays an unmerged draft. **Next area: R11** ([inventory](R11_utility_commissioner_package.md)).

## 12. Owner-centric identity applied to earlier areas (LG5)
| Area | Was | Now |
|---|---|---|
| R05 Players | Player ownership history by franchise; franchise continuity across names (#1761) | Each ownership row also carries **the owner at the time** (verified, or labeled unverified) |
| R06 Statistics | "Franchise cards, team records, rivalries"; "R10 for franchise history" | **Owner and franchise history**: records and rivalries are credited by owner, with the team name used that year |
| R09 Rookie Draft | RD3-Q2 owner vs franchise separation; §5 item 11 "owner tenure isn't a verified dataset"; "franchise-tenure records" | RD3-Q2 is consistent. §5 item 11 is corrected (§5 #2 here). "Franchise-tenure" reads "owner-tenure". Team tendencies become owner tendencies. RD6 historical ownership records the owner, not only the franchise |
| R03, R04 | Pick ownership by franchise | Consistent: current pick ownership is administrative |
| Register §3 | "all-time All-Play rank" | By owner |

## 13. Decision needed: how owners are shown (LG5 × the publication rules)
- **Today:** the Desktop 2.0 spec says no owner names on public pages ("Name withheld"). #1619 D-6 and Doc6 D5 are open. Mobile 2.0's team header already shows the owner to its users. Some public data files carry owner names.
- **Recommendation:**
  - **Credit:** all history is keyed to the owner internally, from the one verified ownership source.
  - **Signed-in league members:** see owner names on owner history, profiles and records. Inside the league, these names are already visible on MFL.
  - **Public and preview pages:** show the team name used that year, plus "Current owner" or "Former owner (2010–2016)" labels, without names.
  - **Unverified ownership:** shown as "ownership not verified", never inferred.
  - **Children's data, private messages and contact details** are never shown anywhere.
- **Effect:** this answers #1619 D-6. Doc6 D5 (art) stays separate.
- **Ruling needed:** approve the members-only owner names with public team-name labels, or choose another display.

### 13.1 Ruling (Keith, 2026-12-18): fully approved
- **Display:**
  - signed-in league members may see **approved owner display names**;
  - public pages and shareable broadcasts stay under the established privacy requirements (team name of that year, "Current owner" or "Former owner (years)" labels, no names).
- **One verified historical ownership register** (P54).
- **Every previous franchise name** associated with an owner is recorded with its seasons and belongs in that owner's career history. Keith's example: two franchise names, one of them the current name of franchise 0007, both belong to one owner's career. The owner is not named in this public document.
- **Career accomplishments are aggregated per owner** across team-name and franchise-ID changes. **Different owners' records are never combined** just because they held the same MFL franchise ID.
- **Historical franchise names are searchable.** Original names and ownership attribution are preserved in historical records. Unverified ownership is labeled.
- **Scope:** the Reports Library, Draft Night, franchise profiles and historical records, so the rule reaches R05, R06, R09 and R10.

**Follow-through:**
- **#1619 D-6 is answered** by this ruling. It is recorded here; the issue itself is updated by its owning session.
- **"Approved owner display names"** needs a field in the P54 register. Each owner gets one display name that Keith has approved. Where none is approved, the team-name label is used even for members.
- **Keith's franchise-name example becomes P54 acceptance test 1.** It was not checked against the archive in this review; the register must reproduce it.
- **Doc6 D5** (names and people in franchise art) stays separate.

**Update (2026-12-18, D5 ruling, R14):** owner names and verified career histories are shown **normally** to signed-in members. My follow-through above ("where none is approved, the team-name label is used even for members") is superseded. Members see owner names by default. Public visitors see no owner-identifying records outside approved franchise branding, and approved branding may include names or likenesses.

## 14. LV1 final visual rulings (Keith, 2026-12-19): acceptance additions
LV1 and LV1-Q1..Q4 are fully approved. Record: [P5 §A.16a](P5_consistency_review_package.md). These checks join P53. The deferred tiebreaker review (LG11) and SV1-Q5 stay deferred. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| LA1 | Official playoff seeding, overall record rankings and All-Play rankings are separate, labeled views | LV1 |
| LA2 | Owner-attributed championships, records and career totals read Provisional until historical ownership is verified (P54) | LV1 |
| LA3 | Approved Identity Studio artwork and each season's historical franchise name are used | LV1 |
| LA4 | Championships, rivalries and historical achievements have a distinctive visual treatment | LV1 |
| LA5 | UPS Center is a publication: an article-reading experience and a historical archive, not only an issue directory | LV1 |
| LA6 | Every Reports Library entry has a searchable description, coverage period, availability and canonical destination | LV1 |
| LA7 | UPS was founded in 2010: 2010 is the inaugural UPS Redraft Auction season; 2011 onward is the Dynasty era | LV1-Q1 |
| LA8 | The 2010 championship counts in official history and the winner's lifetime total; dynasty-era views are separate where appropriate; formats are never combined without labeling | LV1-Q1 |
| LA9 | Forecast History keeps original snapshots, calculation dates and model versions, compares them with outcomes, names missing snapshots and never reconstructs with hindsight | LV1-Q2 |
| LA10 | Outdated probabilities are never presented as current; one forecast history serves League, franchise profiles and UPS Center; current forecast validation stays outstanding | LV1-Q2, LV1 |
| LA11 | Default standings show points scored, points per week and average opponent score; total points against and average differential are optional | LV1-Q3 |
| LA12 | Opponent averages count each scheduled opponent once per matchup; differentials are consistently weighted; official MFL totals are kept and definitions documented | LV1-Q3 |
| LA13 | Stat Corrections sits under Statistical research and methodology; Statistics is canonical; contextual display in Players, Game Day and League History; one record with the PV1 classes | LV1-Q4 |

## 15. CP1 and CP2 (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.21](P5_consistency_review_package.md). **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| LA14 | Historical source records keep their original names; a neutral display name appears only after the commissioner approves it individually; statistics, championships, records and owner accomplishments are unchanged; owner careers combine across name changes; nothing is rewritten automatically | CP1 |
| LA15 | Reports Library has seven categories; the seventh is "Statistics & Methods" (research, advanced analytics, methodology, scoring definitions, stat corrections, model validation); Statistics stays the canonical home and nothing is duplicated | CP2 |

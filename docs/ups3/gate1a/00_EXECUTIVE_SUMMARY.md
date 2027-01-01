# UPS Desktop 2.0 · Gate 1A Product Discovery · Executive summary

**Issue:** #1739.
**Gate:** 1A, Product Discovery. Approved by Keith 2026-12-15. **No later gate is approved.**
**Prepared:** 2026-12-15.
**Status:** delivered for Keith's review.

Nothing in this folder is built, deployed or visually designed. No production system was written to. Gate 1B (visual direction) starts only after Keith approves this deliverable.

---

## 1. Executive summary

**Plain English.** UPS already has the hardest parts of a great dynasty salary-cap product:
- 16 seasons of league history;
- stats for every position the league scores, including IDP, kickers and punters;
- graded rookie drafts back to 2012;
- a tested season simulation;
- contract and cap math computed exactly from the league's own rules.

No public fantasy, dynasty or NFL site can match that for one league.

What owners get today is that strength scattered across about ten separately built pages, the phone app, MFL's own pages and Discord:
- The same question gets different answers on different screens.
- The year's highest-stakes decisions (extensions, tags, restructures, auction contracts) run through the most fragmented flow. Most of those desktop actions now quietly become requests the commissioner applies by hand.
- The offseason, half the league year, has no home at all.

**Recommendation.** Build Desktop 2.0 as the second surface of one UPS 2.0 platform, alongside Mobile 2.0:
- six fixed destinations (Home, My Team, Market, League, Events, Research);
- a Home that changes with the league calendar;
- dedicated event hubs for the Contract Offseason, Rookie Draft, Free Agent Auction, Trade Deadline and Playoffs;
- one player panel that carries the legal actions, their cost and the cap left afterward, everywhere a player appears;
- UPS identity used to show *whose, which position, which phase*: franchise marks and colors, headshots, NFL team colors, event treatments, a real record book.

**What changed from the rejected gates.**
- Gate 1 and Ledger started from a look.
- This gate started from:
  - what owners must decide in each of 16 phases of the league year;
  - where each answer lives today;
  - what the data can honestly support;
  - what the best products in fantasy, cap analytics, sports analytics and management games do.
- The visual direction comes next, built on this evidence.

---

## 2. Key findings

1. **The league year has two halves, and the product serves one.**
   - Twelve of the sixteen phases are offseason or transition phases.
   - Six carry hard deadlines that cost a player or cap if missed: tag/rookie extension, rookie draft, FA auction, MYAC, cutdown and trade deadline.
   - Today these are spread across Front Office tabs, the Rookie Draft Hub, the Auction Hub and MFL pages.
   - Mobile 2.0's offseason build is on hold. [04](04_ANNUAL_LIFECYCLE.md)
2. **One question, several answers.**
   - On one test-league week, Home said the lineup was "13 of 18 fillable" and "6 / 18 slots filled"; Game Day said "0/18 starters set" (observed 12-15).
   - Tag prices come from three or more implementations (#1714). Cap math exists in several copies. Deadlines come from four or more sources. [01 §4](01_FUNCTIONALITY_INVENTORY.md)
3. **Most desktop contract actions are requests, and the screen doesn't say so.**
   - Since 2026-12-02, desktop restructure, tag, MYAC and extension submissions are held for the commissioner to enter by hand.
   - The owner finds out from a browser alert after pressing Submit.
   - The same extension is applied immediately from the phone app.
   - The rookie-option request appears to be refused without any receipt (code reading; not tested). [01 §2.4](01_FUNCTIONALITY_INVENTORY.md)
4. **One task lives in many places:** about 6 trade builders, 4 contract-action surfaces, 4 lineup surfaces, 4 taxi/IR entry points and 3 standings implementations. [05 §4](05_OWNERS_AND_JOURNEYS.md)
5. **Desktop leans on other products for core tasks:**
   - waivers and bids open the phone app;
   - transactions and waiver history are MFL native pages;
   - lineup rulings and violations exist only in Discord.
   - Only trade-offer DMs link back to the screen where the owner acts.
6. **The strongest pieces already exist and should be elevated, not replaced:**
   - the owner Home "NEEDS YOU" queue;
   - Front Office Cap Planning (three seasons with action previews);
   - the Rookie Draft Hub (live board with hit/bust rates, mock simulator, 1,007 historical picks, a real UPS voice);
   - the Stats workbench (every position, column presets, Scatter, Heat, CSV);
   - Mobile 2.0's design tokens, vocabulary and safety wording.
7. **The data is deep, but not all of it is owner-ready.**
   - **Validated:** regular-season points, All-Play, standings, the simulation (as an estimate).
   - **Not validated for owners:** auction values, trade grades, contract surplus, xFP judgments.
   - **History gaps:** playoff-week player points (#1307), auction history before 2019 (GAP-01), and the earned-salary history builder. [02](02_DATA_AND_ANALYTICS.md)
8. **No product reviewed joins production to multi-year salary, or values IDP, K and P.** UPS can. This is the unique asset, and the clearest way to beat the "big boy sites" rather than copy them. [03 §4](03_RESEARCH.md)
9. **There is no evidence of how owners use the product.**
   - The page-view beacon is switched off (`write_door.js:85`).
   - Mobile 2.0 sends no telemetry by design.
   - Every persona here is inferred and labeled so. [05](05_OWNERS_AND_JOURNEYS.md)
10. **Identity is thin.**
    - Franchise icons are wide banners that don't fit tables.
    - There are no franchise colors, no event art and no record book.
    - The only celebratory element, the champion poster, takes the first viewport.
    - NFL team colors, headshots, position colors and four accessible skins already exist in Mobile 2.0 and can be inherited. [09](09_IDENTITY_ASSETS.md)

---

## 3. Recommended product architecture

Full detail: [06](06_ARCHITECTURE_AND_IA.md).

- **One platform, two surfaces.** Desktop 2.0 shares Mobile 2.0's Worker routes, rule modules, vocabulary and tokens.
  - *Why:* the same number and words on phone and desktop; a rule fix lands once.
- **Six fixed destinations:**
  - **Home**, **My Team**, **Market** and **League** match Mobile 2.0's four tabs.
  - **Events** and **Research** are added for desktop depth.
  - A utility bar carries search, calendar, notifications, Rules & Help, settings, a role-gated Commissioner workspace and a Classic MFL link.
  - *Why:* an owner who knows the phone app already knows four of six. Nothing moves between phases.
- **A phase-aware Home.** "Needs You" (lineup, bids, contracts, offers, held requests, deadlines) plus one spotlight that follows the league calendar.
  - *Why:* it answers "what needs me before the next deadline?" in every month, including January and July.
- **Event hubs with prep / live / results / history states** for the Contract Offseason, Rookie Draft, ERA, FA Auction, Trade Deadline and Playoffs.
  - *Why:* these are the league's occasions. The Rookie Hub shows an event-shaped page is UPS's best page today.
- **A universal player panel and one action sheet.** The actions legal right now, each with cost and cap-after, and a plain statement of whether it applies now or goes to the commissioner.
  - *Why:* this ends the multi-tab journey and surprise outcomes on the highest-stakes decisions.
- **One deadline resolver** feeding every countdown and reminder.
- **Facts, estimates and opinions look different**, each tied to the metric register.
- **The ecosystem stays an ecosystem:**
  - UPS Center and Discord stay separate products;
  - every alert deep-links to its screen;
  - governance stays in Discord with a read-only mirror;
  - valuation models stay commissioner-only unless Keith rules otherwise.

---

## 4. Prioritized opportunities (each with why)

Ranked by owner value × how much it fixes × readiness.

| Rank | Opportunity | Why it improves the owner experience | Readiness / dependency |
|---|---|---|---|
| 1 | **Contracts & Cap as one decision surface:** eligibility, exact cost, cap-after for this season and the next two, production, and "applies now vs request" on one screen | The year's highest-stakes, least reversible decisions run through today's most fragmented flow (four tabs, a browser alert) | Worker routes exist. Needs one cap module, one tag price source (#1717) and the 2027 tag pipeline (#1716–#1723). |
| 2 | **Phase-aware Home with a complete Needs You** (contract windows, bids, held requests added; one source per number) | Owners stop missing money-bearing deadlines; Home never shows stale or contradictory counts | Home Hub exists. Needs one deadline resolver (#1677/#1678) and one lineup source. |
| 3 | **Free Agent Auction event** (prep: pool, needs, spending power, comparables, shortlist → live: max legal bid, cap-after → results → MYAC contracts) | The biggest single event; today it is split across a hub that hangs out of season, MFL, Discord and Front Office | Live engine exists. Comparables 2019–25 are ready. Earlier years need GAP-01 (go). |
| 4 | **Rookie Draft event, elevated:** roster needs and cap beside the board, pick trades in place, post-draft evaluation a season later | Keeps UPS's best page and closes its joins; draft decisions are 3-year contracts | Hub exists. Data must become season-agnostic. Grade method review. |
| 5 | **Contract Offseason event** (Jan 8 → September deadline: tags, extensions, restructures, options, with countdowns) | The offseason opens Fri 2027-01-08 8 PM ET and has no home on any surface | Depends on the 2027 tag pipeline and the queue-scope ruling (DR-TAGQUEUE-SCOPE-2027-01) |
| 6 | **Universal player panel + one trade builder** opened with the player preselected from anywhere | Up to six surfaces for one trade today; "act where you read" | War Room and player bundle exist. Merge builders. |
| 7 | **Waivers, bids and transactions on desktop** (Mobile 2.0 parity, plus "which of my bids won") | Removes desktop's dependence on the phone app and MFL native pages | Worker routes exist (Mobile 2.0 uses them) |
| 8 | **Every alert deep-links to its screen**, with a per-owner digest setting | Notifications stop being dead ends; cuts auction ping fatigue (~27 a day) | Trade DMs show the pattern |
| 9 | **Research: player page + contract × production row + percentiles + compare, with definitions** | Turns the deep workbench into decision support; fills the gap no competitor fills | Needs one Boom/Bust definition (#1236), the read-cost fix (BL-I17), and #1307 for playoff rows |
| 10 | **League history and franchise pages** (record book, H2H vs every franchise, rivalries, trophy case, luck index) | Identity from UPS's own 16 seasons, not decoration | Data exists. History corrections (#1329); owner identity rulings. |
| 11 | **Commissioner workspace** (held requests, rulings, calendar, flags, trade review queue) | Today about 16 of 122 admin routes have a screen; held requests make this more urgent | Routes exist |
| 12 | **UPS identity system** (franchise marks and colors, event treatments, record imagery) | Addresses the identity half of Ledger's rejection | Decisions D3 and D5 below |

---

## 5. Major decisions for Keith (asked one at a time, in this order)

Each has a recommendation. Only the first is asked now. The rest follow as each becomes relevant, and none blocks reading this deliverable.

| # | Decision | Options | Recommendation (and why) | Needed before |
|---|---|---|---|---|
| **D1** | **Approve the Gate 1A deliverable**, including the success criteria ([07](07_SUCCESS_CRITERIA.md)) and the IA direction ([06](06_ARCHITECTURE_AND_IA.md)), as the basis for Gate 1B | Approve · approve with edits · reject | Approve with any edits. The criteria are what 1B and 1C will be judged on. | Gate 1B |
| D2 | **The Front Office redesign stack** (#1338, BL-S11: ~30 unreleased draft PRs) | Revive · park · fold into Desktop 2.0 | Fold its audit and six-destination IA into Desktop 2.0; park the code. Otherwise two desktop redesigns compete. | Gate 1B |
| D3 | **NFL team logos on desktop** | Logos (as the Mobile 2.0 player card already does) · team colors and abbreviations only | Follow the Mobile 2.0 precedent (logos in player and NFL-team contexts), with a colors-only fallback if the image host fails | Gate 1B |
| D4 | **Usage evidence** | One commissioner read of historical `/admin/app-views` rows (production read, results private) · none | One read, results private. Separately, propose a privacy-respecting page-level signal as a later decision (no build now). | Before 1C success measures |
| D5 | **Franchise marks and colors** | Ask owners for a square mark and two colors · derive from current banners · UPS designs a set | Ask owners, with a UPS-derived fallback for anyone who doesn't reply | Gate 1B identity studies |
| D6 | **Waivers and bids on desktop** | Own them in Desktop 2.0 · keep linking to the phone app | Own them (Mobile 2.0 parity; one platform) | Gate 1C |
| D7 | **Hosting and sign-in** | Inside MFL's frame · its own site (like Mobile 2.0) | Decide after 1B; it changes sign-in and navigation, not the visual direction | Gate 1C |
| D8 | **Fate of dormant surfaces:** Reports hub, MCM voting, bug-report widget, cameos, Lite Mode, legacy Roster Workbench | Retire · rebuild · keep | Lite Mode → Classic MFL link; retire the rest after parity, one ruling each | Gate 1C |
| D9 | **Estimate-type analytics in owner view:** xFP, PFF separation, auction comparables | Per metric | xFP stays "Not available" until activated (existing ruling); PFF separation goes to a licensing review; comparables 2019–25 are shown as recorded facts | Gate 1C |
| D10 | **Privacy and licensing review** of three committed data files and one commissioner tool (listed privately) | Review · leave | Review before any Desktop 2.0 design reuses them | Before reuse |

---

## 6. Patterns to adopt and to avoid

Full tables with sources: [03 §2–3](03_RESEARCH.md).

**Adopt:**
- an action-queue home (FM Portal, ESPN);
- a three-season cap outlook vs the cap line with league rank (Spotrac, FM Squad Planner);
- eligible actions with cost and cap-after before confirming (League Tycoon);
- contract + production on one row (unique to UPS);
- percentile bars with "not qualified" (Baseball Savant);
- expected beside actual, with a model disclosure (Next Gen Stats, NFL.com Draft Model);
- event hubs with stages and tickers (FM Deadline Day, Madden FA Frenzy, NFL draft tracker);
- cap-normalized contract history (Over the Cap);
- actions wherever a player appears (OOTP, FM);
- alerts that open the action (UPS trade DMs);
- saved views and named shortlists with a reset (FM);
- a win-now vs long-term roster lens (Dynasty Nerds);
- a record book and H2H vs every franchise (League Tycoon).

**Avoid:**
- navigation that moves by phase, tiles that double as navigation, and stacked pop-ups instead of side by side (FM26, reverted);
- contract actions hidden behind narrative triggers (Madden 27);
- opaque or broken model widgets (Spotrac, Over the Cap);
- salary-blind trade verdicts;
- undefined stat codes and charts without reference lines;
- invented meters;
- mobile-only or web-only features;
- pagination for a 12-team league;
- decoration above owner content.

---

## 7. Gaps and risks

| Risk | Effect on Desktop 2.0 | Mitigation |
|---|---|---|
| **Backend inconsistency** (cap copies, tag price, deadlines, lineup counts) | A redesign on top would display the same contradictions more beautifully | Treat "one source per number" (S6) as a release criterion; depend on BL-S03/S04, #1717, #1677/#1678 |
| **Contract containment** (owner actions held for commissioner entry; no lift date in code) | The best contract UI still ends in a request | P5: always state the outcome up front. Whether containment lifts is a separate rule decision. |
| **Season rollover** (pages take the season from the calendar year; #1579 due before Dec 31; 2027 reminder calendar missing) | Offseason screens could ask for the wrong season in January | Read the season from MFL/one resolver; tracked outside this gate |
| **2027 offseason timing** (tags open Jan 8; pipeline in drafts) | Desktop 2.0 will not exist by Jan 8; owners use today's tools for the 2027 contract season | Out of scope for this gate; the existing tools must be ready on their own |
| **Overlapping redesign** (#1338 Front Office stack) | Competing designs and duplicate work | Decision D2 |
| **Sign-in and hosting** (no UPS session outside MFL's frame) | Constrains architecture | Decision D7 before 1C |
| **D1 read budget** (Free-plan goal) | Rich research pages could exceed it | Precomputed and frozen packs; S14 |
| **History gaps** (#1307 playoff weeks, GAP-01 auctions, earned-salary builder) | Some history analytics must ship labeled partial or wait | Show coverage notes; each load needs Keith's go |
| **No usage evidence** | Prioritization rests on rules and inference | Decision D4; scripted task tests (S4, S5) |
| **Mobile 2.0 code is not on `main`** | Shared components live on branches | Any shared module must land on `main` first |
| **Test-league fidelity** (the Rookie Hub reads production data; Standings showed production-style data; FO rendered empty) | 1C prototype reviews need realistic, labeled data | Use labeled fixtures from the test league; say what is sample |
| **Scope** | 50 capabilities to preserve and 12 opportunities | Gate 1B covers seven screens only; later gates are sequenced by the ranking above |

---

## 8. What Gate 1B would cover (not started)

Keith's list:
- league home;
- franchise roster / Front Office (here, My Team › Contracts & Cap);
- player profile and analytics;
- Game Day;
- FA Auction;
- Rookie Draft;
- statistics and history.

Each would be designed:
- at 1366, 1440 and 1920 px;
- with real UPS branding and franchise identity, per D3 and D5;
- with sample data labeled;
- judged against [07](07_SUCCESS_CRITERIA.md) S11–S13 and the identity checklist in [09 §3](09_IDENTITY_ASSETS.md).

**Gate 1B starts only on Keith's explicit approval.**

---

## 9. Supporting evidence

| Doc | Contents |
|---|---|
| [01 · Functionality inventory](01_FUNCTIONALITY_INVENTORY.md) | Every desktop and Mobile 2.0 capability with status; strengths and weaknesses |
| [02 · Data and analytics](02_DATA_AND_ANALYTICS.md) | Data inventory, metric status register (validated vs proposed), 16 analytics opportunities with decision, data and work |
| [03 · Research](03_RESEARCH.md) | 25+ products, direct vs secondary, by owner question; patterns to adopt and avoid with why |
| [04 · Annual lifecycle](04_ANNUAL_LIFECYCLE.md) | 16 phases; FA Auction and Rookie Draft as products; validation of the season-aware hypothesis |
| [05 · Owners and journeys](05_OWNERS_AND_JOURNEYS.md) | Observed vs inferred; relationship maps for trades, auction, rookies, contracts, lineups; duplication |
| [06 · Architecture and IA](06_ARCHITECTURE_AND_IA.md) | Principles, six destinations, phase-aware Home, page mapping, ecosystem integrate/separate/surface |
| [07 · Success criteria](07_SUCCESS_CRITERIA.md) | 17 measurable criteria with baselines and targets |
| [08 · Coverage and migration](08_COVERAGE_AND_MIGRATION_MATRIX.md) | Feature coverage across 7 products; 50-row preservation and migration matrix |
| [09 · Identity assets](09_IDENTITY_ASSETS.md) | Assets, gaps, identity checklist for 1B |

**Sources and method.** Read-only throughout:
- **Code:** `main` `4788424e`; Mobile 2.0 Beta `6180ab9d`.
- **GitHub issues and PRs:** read-only.
- **Canon:** `docs/league_context_v1.md`; the commissioner decision register.
- **Direct observation (2026-12-15):** the desktop as an owner in test league 25625 (franchise 0008); Mobile 2.0 signed out; public pages at 1440 and 390 px.

**Not done:**
- production MFL "Become Owner" (excluded by Keith);
- production D1 or Worker calls; MFL, Discord or production writes;
- Pro Football Reference / Sports Reference pages (their terms forbid AI access).

**Kept private:** screenshots and the full research notes, because they contain owner names and private-league detail.

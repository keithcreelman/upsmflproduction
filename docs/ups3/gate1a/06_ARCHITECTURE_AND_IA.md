# 06 · Recommended product architecture and information architecture

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

**Status:** this is a **proposal for Keith's review**. Nothing here is approved, built or visually designed. Gate 1B (visual direction) starts only after Keith approves Gate 1A.

---

## 1. Architecture principles (each with why)

| # | Principle | Why it improves the owner experience | Evidence |
|---|---|---|---|
| P1 | **One platform, two surfaces.** Desktop 2.0 and Mobile 2.0 share Worker routes, rule modules, vocabulary and design tokens. Desktop adds depth and side-by-side layouts. | An owner gets the same number and the same words on phone and desktop. A rule fix lands once. | Today: tag price in 3+ places, cap math copies, three lineup counts (01 §4) |
| P2 | **One task, one place.** Every capability has one home. Other surfaces link into it with the context preselected. | No more "which screen is right?". Fewer clicks for trades and contracts. | ~6 trade builders, 4 contract surfaces (05 §4) |
| P3 | **Fixed navigation; season-aware content.** Primary navigation never moves. Home and each section's landing view change with the phase. Event hubs are always reachable. | Owners don't lose their place (the FM26 lesson). The right tools rise when they matter. | 04 §5; B3 §1.2 |
| P4 | **Act where you read.** Player and team panels carry the legal actions (extend, cut, trade, bid, shortlist) with cost and cap-after shown *before* confirming. | Removes the "open Front Office in a new tab" journey and surprise outcomes. | League Tycoon, OOTP (03); 05 §3.4 |
| P5 | **Say what will happen.** Every action states up front whether it is applied now or sent to the commissioner as a request, and the result uses Mobile 2.0's three-outcome wording. | Ends discovering after Submit (via `window.alert`) that nothing changed. | `contract_containment.js` (01 §2.4) |
| P6 | **Facts, estimates and opinions look different.** Validated metrics are plain. Estimates carry a label and a disclosure popover. Unvalidated models are absent or commissioner-only. | Owners can trust the numbers they act on. | Metric register (02 §3) |
| P7 | **Every alert opens the screen where you act.** Discord and on-site notifications deep-link, as trade-offer DMs already do. | Notifications stop being dead ends. | A2 §7 |
| P8 | **One source for every date.** All countdowns and reminders read one deadline resolver. | A deadline never shows two times. | 04 §2; A1 §3b |
| P9 | **Progressive disclosure on the same page.** Summary first; expand for evidence; full page for history. Saved views and named lists for analytical owners. | Casual owners get answers; analytical owners get depth, with no separate "pro mode". | 05 §2; B3 §4.4 |
| P10 | **Identity carries meaning.** Franchise marks, colors, headshots, NFL team colors, position colors and event art are used to orient (whose, which position, which phase), not as decoration. | It fixes Ledger's blandness without the "AI slop" of Gate 1. | 09; #1739 rulings |

---

## 2. Proposed information architecture

### 2.1 Primary navigation (fixed, six destinations)

Desktop keeps Mobile 2.0's four destinations and adds two that need desktop depth. An owner who knows the phone app already knows four of the six.

| Destination | Purpose | Sections (desktop) | Mobile 2.0 equivalent |
|---|---|---|---|
| **Home** | What needs me before the next deadline, and what's happening | Needs You queue (lineup, bids, contracts, offers, deadlines) · this week's matchups or the next event · phase spotlight · league pulse · current UPS Center issue · calendar | Home |
| **My Team** | My roster and my money, now and later | Roster & Lineup (this week + later weeks, taxi/IR, byes) · **Contracts & Cap** (3-season outlook, eligible actions with cost, held requests, adjustments) · Draft Picks (owned, future, forfeited) · Activity (my moves, rulings, contract history) | Team |
| **Market** | Get players and make deals | Free Agents & Bids (ranked bid groups, FCFS, results of my bids) · Trades (builder, offers in/out, 3-way, trade block) · Shortlists | Market |
| **League** | The league as a competition and a community | Scores · Standings & Playoff Picture (incl. forecast, estimate-labeled) · Schedule · Transactions · Franchises (one page per franchise) · History & Records (champions, H2H, rivalries, record book) | League |
| **Events** | The league's occasions, with prep / live / results / history | Contract Offseason (Jan → Sep: extensions, tags, restructures, options, MYAC) · Rookie Draft · Expired Rookie Auction · Free Agent Auction · Trade Deadline · Playoffs | — (desktop depth; phone gets the live parts) |
| **Research** | Evidence for decisions | Players (one page per player) · Stats tables (custom columns, saved views, CSV) · Compare · Prospects · Market history (auction comparables, contract history) | Players 🔍 |

**Utility bar (always present):**
- search across players, franchises and rules;
- calendar;
- notifications;
- Rules & Help;
- settings (skin, density, saved views);
- **Commissioner** (role-gated);
- Classic MFL link.

### 2.2 Phase-aware Home (what changes; the nav doesn't)

| Phase (see 04) | Spotlight on Home | Needs You items that rise |
|---|---|---|
| Season close (late Dec → early Jan) | Champion and final standings; season recap; draft order set | — |
| Contract offseason (Jan → May) | Contract Offseason event: tag and extension candidates with prices; 3-season cap | Tag/extension/option deadlines; held requests |
| Rookie Draft + ERA (May) | Rookie Draft board + ERA pool | On the clock; ERA nominations; R1 active rule |
| Auction prep → FAA → MYAC (Jul → Sep) | FAA prep, then live board, then results | Nominations owed today; bids leading or losing; $260K floor; 27-player floor; MYAC deadline |
| Cutdown (early Sep) | Roster ≤ 30, taxi, QB cap | Cutdown items |
| Regular season | My matchups (2–3 opponents), scores | Illegal lineup, injuries, bids, offers, MYM windows |
| Trade deadline week | Trade Deadline event: countdown to MFL's actual lock | Pending offers |
| Playoffs | Bracket and Hawktuah Bowl; draft-order stakes | Lineup |

### 2.3 Cross-cutting objects

- **Player panel:** opens from any row and is the same everywhere. It has header identity (headshot, NFL team color, position), contract, production, usage, history, news and **the actions legal right now with their cost**. A full player page lives in Research.
- **Franchise panel/page:** identity, roster, cap outlook, picks, history, H2H against me.
- **Action sheet:** one confirm step showing cost, cap-after and whether the action applies now or goes to the commissioner. Results use the three outcomes: applied, refused, or unsure.
- **Deadline chip:** one component that reads one resolver and is used everywhere a deadline appears.

### 2.4 How today's pages map into the IA

| Today | Desktop 2.0 home |
|---|---|
| Home Hub (Team Operations) | **Home** (preserve Needs You, KPIs, League Pulse, calendar) |
| Game Day | My Team › Roster & Lineup; League › Scores |
| Front Office v2 (+ legacy Roster Workbench) | My Team › Contracts & Cap; My Team › Roster; Events › Contract Offseason |
| Trade War Room | Market › Trades |
| Rookie Draft Hub | Events › Rookie Draft (+ Research › Prospects; League › History for past drafts) |
| Auction Hub | Events › FA Auction / ERA |
| Standings | League › Standings & Playoff Picture |
| Stats workbench | Research › Stats tables; Players |
| Player Acquisition ▾ (opens phone app) | Market › Free Agents & Bids (**new on desktop**) |
| MFL Legacy Links ▾ | Utility › Classic MFL (transactions move into League) |
| CCC tag tracking | Events › Contract Offseason |
| Reports hub (unreachable) | My Team › Activity; League › History (after a fate decision) |
| Commish Settings + admin routes | Commissioner workspace |
| UPS Center | Linked product; current issue on Home |
| Rulebook (mobile only) | Rules & Help |

---

## 3. The wider ecosystem: integrate, keep separate, or surface

Not everything becomes a page.

| Capability | Recommendation | Why |
|---|---|---|
| **UPS Center / Wire** | **Keep separate**; surface the current issue on Home and link player and team mentions into Desktop 2.0 | It is an editorial product with its own cadence and voice. Folding it into the app would turn it into a feed. |
| **Discord** (social, banter, roast bot) | **Keep separate** | It is where the community lives (the busiest channel is social) |
| **Discord bot alerts** (deadlines, lineup DMs, waivers, drops, contract activity) | **Keep, and surface**: every alert deep-links to its screen; Home mirrors the owner's own action items; a per-owner digest setting | Copies what already works for trade DMs; reduces the 27-a-day auction ping fatigue |
| **Governance** (rule proposals, votes) | **Keep in Discord**; mirror open votes and passed rules read-only in Rules & Help | Participation already happens there; the rules page needs the result |
| **Trade evaluation** | **Integrate** as facts (cap after, points while rostered, roster fit), with no verdicts | Rulings: no verdicts (#1636); valuation tabled (#1637) |
| **Valuations** (auction values, three-value board, APW) | **Commissioner-only** until Keith rules otherwise; owners see external market (ADP) labeled as such | Ruling 2026-07-13; models not validated for owners |
| **Historical analytics** | **Integrate** into League › History and Research | Unique UPS asset (03 §4) |
| **Playoff simulations** | **Integrate** into Standings (one model, estimate-labeled); UPS Center reads the same files | One forecast, not two |
| **Contract derivation and validation** (integrity checks, reconciliation) | **Backend only.** Owners see "computed from league rules" and any open data-quality flags on their own contracts; details go to the commissioner workspace. | It is plumbing, not a page. Owners need trust signals, not tooling. |
| **Automated reports** (nightly FA report, injury report, waiver run) | **Surface** in Home/Activity with links; the Discord post stays | One place to look back |
| **Commissioner tools** | **Integrate** as a role-gated Commissioner workspace (task screens for frequent operations: held requests, rulings, calendar, flags, trade review queue) | Today about 16 of 122 admin routes have a screen. The rest is curl. |
| **Backlog / project tracking** | **Not product.** Stays in GitHub (#1503). | — |
| **Mock draft simulator** | **Integrate** in Events › Rookie Draft (keep browser-only state) | Already loved-looking and private by design |
| **Lite Mode** | Replace with a plain **Classic MFL** link | A mode is extra code on every block; a link keeps the escape hatch |
| **Reports hub, MCM voting, bug-report widget, cameos** | **Decide** fate (retire or rebuild) | Unreachable or dormant today (01) |

---

## 4. Hosting and sign-in (constraint, not a decision here)

Desktop 2.0 runs either inside MFL's frame, like today's hubs, or as its own site, like Mobile 2.0. That choice decides:
- how an owner signs in (BL-M54.2, I20, I22; the UPS session token #1549/#1550 is not deployed);
- how navigation works;
- whether native MFL pages remain one click away.

This gate does not decide it. It is listed as a decision for Keith before Gate 1C (not 1B), because visual direction does not depend on it.

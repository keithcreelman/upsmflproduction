# Formal review R03 · Front Office

**Stage:** prepared for formal commissioner review, 2026-12-17. This is a design package only; nothing in it is approved, implemented or released. Gate 1B is not approved. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized.

**No routing, hold or containment behavior changes because of this document.** R03-1 was ruled on 2026-12-17 (§12.1): direct execution of every owner contract action is **launch scope**. It is not authorization to implement, merge or deploy, and today's behavior is unchanged.

**Sources:**
- area review [02_front_office.md](../area_reviews/02_front_office.md) §1–14, including Keith's rulings of 2026-12-16 (§12, §13) and refinement v2 (§14);
- the Gate 1A cross-check;
- [R01 §17–18](R01_navigation_package.md);
- canon `docs/league_context_v1.md`.

## 1. Purpose and primary owner journeys
Front Office is where an owner manages the roster **as a set of contracts**. It answers five questions:
- What does each player cost now and later?
- Who is ending, and what can I do?
- What would an action cost and change before I commit?
- What picks and penalties do I carry?
- What happened to my requests?

| Journey | Path |
|---|---|
| Extend an eligible player | Needs You or Contract Actions → Extend sheet → preview (anchored on the action's season) → confirm → result state |
| Plan next season's cap | Cap Plan → combine moves → every affected year → "Review extension" opens the real sheet fresh |
| Decide on a tag | Contract Actions › Tags → candidates with server price → apply (direct, per R03-1; lock rules in R03-2) |
| Cut a player | Row → slide-over → Drop → cut cost today from the server → confirm |
| Check a request I sent | Contract Actions › My requests → terms, time sent, status, result |
| See what I owe or forfeited | Adjustments & Penalties; Draft Picks (forfeited); Activity & History › Rulings |

## 2. Current functionality
| Today's desktop Front Office | Mobile 2.0 (Team › Contracts) | Classic MFL |
|---|---|---|
| Roster & contracts with points, points per week and positional rank; quick filters; column sets | Active, taxi and IR counts; cap space; five sorts; "If cut now · 2026 · 2027 · 2028"; usage counts | MFL rosters and salary pages |
| Cap Plan, with browser-saved scenarios (fingerprinted, never written to MFL) | Extend and MYM through the worker | The UPS contract popup survives Lite Mode; its actions use the UPS server's routes and checks |
| Action sheets: extension, MYM, MYAC, restructure, tag, drop, IR, taxi; extension previews; MYAC ladder | Drop penalties from the server's batch preview (the same calculation that posts real charges) | |
| Salary adjustments ledger; legacy Roster Workbench (`?rwb=1`, hidden) | | |
| **Contract Command Center** (archived 2026-05-12): tag tracking. Its data (`site/ccc/tag_tracking.json`: 233 candidates with tier prices; `tag_submissions.json`) still feeds Mobile 2.0 | | |
| Lineup violation rulings and forfeited picks | Discord only (automatic rulings post in the week's Injury Report thread) | |

## 3. Proposed Desktop 2.0 Front Office
**Six tabs** (accepted 2026-12-16):
- Roster & Contracts (default)
- Cap Plan
- Contract Actions (with My requests)
- Draft Picks
- Adjustments & Penalties
- Activity & History

**Already settled:**
- one header line: cap used and room, roster count against today's limit, loaded contracts, cap floor;
- position-grouped table, all groups expanded;
- points, points per game and positional rank (one shared calculation);
- three salary years;
- **one chip** per row;
- the reconciliation footer: contract salaries − taxi − IR relief + adjustments = cap counted;
- one action sheet per action, used everywhere;
- previews anchored on the action's contract season, with a full schedule available;
- five outcome states: applied, recorded for commissioner, declined, not confirmed, not changed;
- browser-saved Cap Plan scenarios;
- the photo and density settings;
- read-only commissioner "view as" with a separate "Commissioner actions ▾" menu (no impersonation).

**Added in this package** (each is a decision in §10):
- tags, with a League view;
- a Rulings filter;
- the full filter set;
- the per-season cut cost;
- the Roster Workbench retirement condition;
- the deliberate absence of a separate contract-offseason page.

## 4. Feature coverage
| Today | Desktop 2.0 | Class |
|---|---|---|
| Roster, filters, column sets | Roster & Contracts | Retained; filters completed by R03-4 |
| Cap Planning | Cap Plan | Improved |
| Extension, MYM, MYAC, restructure, tag, rookie option | One action sheet each; Contract Actions | Improved; **direct execution at launch** (R03-1 ruling, §12.1) |
| Drop with penalty preview | Drop sheet; "cut cost today" | Retained |
| Salary adjustments ledger | Adjustments & Penalties | Retained ("Player Unknown" backend fix first) |
| Contract log, activity | Activity & History (owner); Commissioner › Contract Log | Improved |
| Forfeited picks | Draft Picks | Improved |
| Expiring-rookie marking | Chip: extension price vs "goes to the ERA" | Improved |
| "Open in Trade Hub" | Market Builder, player preselected | Improved |
| FO glossary, rookie salary scale | Rules & Help | Retained |
| **Tag tracking (CCC)** | Contract Actions › Tags plus a League view | **R03-2** (capability #11) |
| **Owner violations view** | Activity & History › Rulings | **R03-3** (capability #8) |
| **Per-season "if cut now" (Mobile)** | Column picker | **R03-4** |
| **Legacy Roster Workbench** | Front Office | **R03-5** |
| Contract offseason hub (Gate 1A IA) | Contract Actions + Home checklist + Calendar "Mine" | **R03-6** (deliberate) |
| Bye planner (#4) | Game Day › Lineup | Moved to R04 (Keith, 2026-12-17) |
| Starter scoring by position (#9) | Statistics and Game Day views | Moved to R04 / R06 (Keith, 2026-12-17) |
| Offer Review, Salary Reconciliation | Market › Trade War Room | Moved to R07 |

Nothing is removed by this package.

## 5. Visual studies (private)
- **v2 frames:**
  - F1: roster, Dark, Display open;
  - F2: slide-over;
  - F3: extension sheet anchored on 2027;
  - F4: My requests;
  - F5: Cap Plan, Light;
  - F6: compact roster, Light.
- **New frames for this package**, in preparation:
  - FO-N1: Tags and the League view;
  - FO-N2: the Rulings filter;
  - FO-N3: filters;
  - FO-N4: cut cost columns;
  - FO-N5: commissioner "view as";
  - FO-N6: the offseason checklist.

  Every frame states one as-of date and labels actual, calculated and sample data. They are in Keith's private folder (`gate1b/formal_review/R03_front_office/`).

## 6. Design rationale and information hierarchy
- **The contract is the unit.** Every row is a contract first, with production beside it, because this is where money is committed.
- **Server numbers only.** Prices, eligibility, deadlines, cut cost and the cap come from the server. The page never computes a figure that the commissioner or MFL could contradict.
- **One sheet per action**, so the same extension never has two wordings or two prices.
- **State in words.** Applied and recorded-for-the-commissioner are never confused, and color is never the only signal.
- **Density is a feature** (Light roster accepted 2026-12-16). Photos and team marks are optional.

## 7. Alternatives considered
| Alternative | Why not |
|---|---|
| A separate "Contract Offseason" page (Gate 1A IA) | A second place to start the same actions; it is empty for eight months. Its job is done by Contract Actions, Home's checklist and the Calendar (R03-6) |
| Merge Cap Plan into the roster | Planning and current state would blur; a scenario could read as real |
| Photos in every roster row by default | Slower scanning; a third-party image dependency (02 §13.4) |
| Commissioner acting inside an owner's Front Office | Breaks attribution; rejected for a separate commissioner menu (02 §12.4) |

## 8. Critical self-assessment
- **Width.** Player, status, three production columns, contract, three salary years and a chip already fill 1280 px. Cut cost and filter columns add pressure. The column picker must stay opt-in.
- **Dependency-heavy.** The header, footer and every sheet depend on the one cap calculation (RR-09), tag prices (RR-05), receipts (RR-07) and the 2027 deadline being configured. Until those exist, many cells say "from the server" or "not yet set". That is honest, but it looks unfinished.
- **Two kinds of "cost".** Guaranteed at signing, cut cost today and an estimated future cut cost can still confuse. Labels and the glossary carry a lot of weight.
- **Tag League view and fairness.** A league-wide list of tag candidates and prices is information about other franchises. It already exists publicly (the CCC data, Mobile). Moving it to desktop is not new exposure, but it touches P10's question.
- **D3 is the biggest risk.** The desktop extension's behavior change is material and unproven.

## 9. Dependencies, rules and data limits
| Item | Effect |
|---|---|
| D3 evidence checklist (11 items, 02 §12.5) | Now applies to **each** contract action (R03-1 ruling); blockers B1–B9 and S1–S7 in §12.1.3 |
| One cap calculation (RR-09) | Header, footer, sheets, Cap Plan |
| Tag tier price in three implementations (RR-05, #1714) | Tag prices; the window opens Fri Jan 8, 2027 |
| Truthful desktop outcomes (RR-06) | Today's desktop shows a recorded extension as "failed" (fix in today's desktop, not 2.0) |
| Owner receipt view (RR-07) | My requests, Activity |
| Rookie option receipt (#1749) | Rookie option sheet |
| 2027 contract deadline not configured (RR-03) | Every chip shows "not yet set"; the server refuses 2027 extensions until it is |
| Adjustments ledger gaps ("Player Unknown") | Adjustments tab |
| Rulings data | Automatic rulings are stored per franchise-week; penalties read "assessed" until the pick and cap action are verified on MFL, then "applied". An owner view needs a member-safe read of these |

## 10. Decisions for Keith

### R03-1 · D3 contract execution policy, as a design direction
> **Superseded 2026-12-17 by Keith's ruling (§12.1): direct execution of every owner contract action from launch.** The recommendation below is kept for the record.

**What we are deciding:** whether to formally adopt the preliminary D3 direction (Keith, 2026-12-16) as the Desktop 2.0 design, with the fallback behavior made explicit.

**Recommendation.** Adopt the per-action table as the design:

| Action | Direction |
|---|---|
| Extension | Owner route (applies now) |
| MYM | Owner route, unchanged |
| Restructure, tag, MYAC | Commissioner review |
| Rookie option | Commissioner review, after #1749 |
| Classic MFL popup | Keeps its actions |

Fallbacks:
- **Keep:** the explicit "switched off" and "needs the commissioner" fallbacks.
- **Desktop MYM wording:** the confirm step says "goes to the commissioner" before the button. This is a text fix to today's desktop.
- **"Couldn't reach the league":** show "Not changed: couldn't reach the league; nothing was sent", matching the phone, instead of silently creating a commissioner request.

**Not authorized by this decision:** any route change, release or hold change. The desktop extension still needs the 11-item evidence and an explicit go.

**Why:**
- It gives one behavior per action across devices (N11).
- The owner always knows before pressing whether an action applies or waits.
- Nothing is converted silently.

**Alternatives:**
- **Keep every desktop action as a commissioner request.** Safest, but it keeps the device inconsistency (phone applies, desktop doesn't) and the RR-06 confusion.
- **Keep the case (a) fallback.** Valid; today's desktop behavior. Owners would get a request they didn't explicitly choose.

**Visual evidence:** F3 (extension applies now, with result states), F4 (tag recorded for the commissioner, My requests).

**Questions:**
1. Adopt the table as the design direction?
2. Case (a): "Not changed" (recommended) or keep today's conversion to a commissioner request?

### R03-2 · Tag tracking (capability #11)
> **Revised 2026-12-17 for direct execution: see §12.2.** The submit step below (recorded for the commissioner) is withdrawn by the R03-1 ruling.

**What we are deciding:** where the retired Contract Command Center's tag tracking lives.

**Recommendation:**
- **Contract Actions › Tags** during the tag window:
  - the owner's candidates, with the server price (after RR-05);
  - the per-side limit (1 offense, 1 defense/ST);
  - the deadline with its date status;
  - the submit sheet, recorded for the commissioner.
- **A "League tags" view toggle** in the same tab, read-only:
  - every franchise's tag candidates and prices;
  - submitted tags by season.

  This is the CCC's information, which owners already have through the data file Mobile reads.

**Why:**
- Tagging is a contract action, so it belongs with the other contract actions.
- The league view preserves what CCC offered without a separate page.

**Alternatives:**
- League tags under League › Franchises. Harder to find in the one week it matters.
- Own tags only. Removes a capability owners had (planning around rivals' tags).

**Competitive-fairness note (P10):** this shows existing information equally to all owners. It is not a recommendation.

**Visual evidence:** FO-N1.

**Question:** Tags in Contract Actions with a League view, or own tags only?

### R03-3 · "My rulings" (capability #8)
> **Superseded 2026-12-17 by the fuller R03-3 package in §12.3.**

**What we are deciding:** where an owner sees lineup-violation rulings and penalties against their franchise.

**Recommendation:** Activity & History gets a **"Rulings"** filter showing:
- each ruling's week and rule rung;
- the penalty, with "assessed" vs "applied" in the same words the ruling uses;
- the reserved pick;
- a link to the Discord post.

Forfeited picks also appear in Draft Picks. Only the owner's own rulings are shown; the commissioner sees all of them in the Commissioner workspace.

**Why:** today these exist only in Discord threads. An owner can't check what was assessed against them.

**Alternatives:**
- League-wide rulings visible to all owners. More transparent, but it publicly highlights individual owners' violations in a new place. It could be Keith's call later.
- Leave rulings in Discord. Keeps the gap.

**Data condition:** an owner view needs a member-safe read of the stored rulings (no evidence internals or held cases).

**Visual evidence:** FO-N2.

**Question:** own rulings in Activity & History, yes? And should a league-wide list be considered later?

### R03-4 · Roster filters and per-season cut cost
**What we are deciding:** how the filters and cut-cost columns named in Gate 1A and Mobile 2.0 appear on desktop.

**Recommendation:**
- **Filters:** All, Expiring, IR & taxi (existing), plus contract type, loaded (FL/BL), years left and action eligibility. They are kept in the address (N8), so a filtered view can be shared or bookmarked.
- **Cut cost:**
  - "Cut cost today" comes from the server's preview, the same calculation that posts real charges.
  - Optional "If cut in 2027 / 2028" columns are labeled **estimate**, until the server provides them per season.

  Both are in the column picker and off by default.

**Why:**
- It completes the filter set Gate 1A listed.
- It keeps Mobile's per-season view (N11) without presenting an estimate as a charge.

**Alternatives:**
- Today's cut cost only. It drops Mobile's per-season view.
- Per-season columns shown as exact. Misleading, because a future charge depends on future events.

**Visual evidence:** FO-N3, FO-N4.

**Question:** add the four filters, plus per-season cut cost as labeled estimates?

### R03-5 · Retiring the legacy Roster Workbench
**What we are deciding:** when the hidden `?rwb=1` workbench is retired.

**Recommendation:** retire it only after Desktop 2.0 Front Office is released and a written parity check passes. The check is a list of every workbench function, each with its 2.0 location, verified in the test environment. Until then it stays as is.

**Why:** retiring before parity could silently remove a working fallback, which Keith has ruled must not happen.

**Alternatives:**
- Retire now. It risks losing an unlisted function.
- Keep it indefinitely. Two places to maintain.

**Visual evidence:** none needed.

**Question:** retire after release plus a parity check?

### R03-6 · No separate contract-offseason page
**What we are deciding:** recording, as a deliberate change, that Gate 1A's "Events › Contract Offseason" hub is not built.

**Recommendation:** the hub's job is split three ways:
- Contract Actions: what I can do and by when;
- Home's deadline-checklist spotlight: what is due;
- Calendar "Mine" (N6): every obligation, with its date status.

**Why:** a separate page would be a second place to start the same actions (the problem 02 §11.1 avoids), and it would sit empty for most of the year.

**Alternatives:** a seasonal hub page that only links. It adds a click and duplicates the checklist.

**Visual evidence:** FO-N6, the Home offseason frame and N9 frame 1.

**Question:** confirm that no separate hub is built?

### R03-7 · Visual direction
**What we are deciding:** whether v2 plus the new frames is the working visual foundation for Front Office.

**Recommendation:** accept it as the working foundation, with final approval in the whole-product consistency review (P5). Apply R02-5 (E) here too: one as-of date per frame, and differing dates labeled.

**Why:** the roster in Light was accepted on 2026-12-16, and the v2 corrections are in.

**Alternatives:** a further polish pass now, in isolation.

**Visual evidence:** F1–F6 and FO-N1 to N6.

**Question:** accept it as the working foundation?

## 11. Acceptance criteria
**Design acceptance:**
1. Every row in §4 has a home or a recorded decision, and nothing is removed.
2. Every money figure names its source: server, rule-based estimate, or sample. Estimates are labeled.
3. Every preview is anchored on the action's season, and the full schedule is available.
4. The five outcome states appear in words, in the sheet, My requests and the row tag.
5. Every owner contract action is designed as direct execution (R03-1 ruling). "Recorded for commissioner" appears only for named exceptions. No silent conversion.
6. Commissioner "view as" has no owner action buttons. Commissioner actions require a reason.
7. One as-of date per frame.

**Implementation acceptance** (cannot pass from static studies):
1. The 11-item D3 evidence checklist for each action, proven in the test league (25625), with no live-league testing.
2. Server prices, eligibility and cut cost match the Mobile 2.0 and MFL outcomes for the same player.
3. The reconciliation footer equals MFL's official cap for every franchise.
4. Duplicate protection: a resend never applies a contract twice.
5. Real Safari and Chrome at 1024, 1280 and 1440 px, comfortable and compact.
6. Pilot owners complete the extension, tag and drop journeys unaided.

**Launch acceptance: direct execution (R03-1, Keith 2026-12-17).** Desktop 2.0 and Mobile 2.0 do not launch until each of these holds for **every** owner contract action (veteran and rookie extension, MYM, MYAC, restructure, tag, rookie option, pre-trade extension):
1. **Direct:** a valid owner request applies to MFL with no commissioner step, on Desktop 2.0, Mobile 2.0 and the Classic MFL popup, through one shared service per action.
2. **Authorization:** the server proves the session owns the franchise. The commissioner's "view as" can't execute (R03 §3).
3. **Server validation:** the price, eligibility and terms are computed by the server. The client's figures are never trusted; changed terms are refused before writing.
4. **Rules:** deadlines and windows, per-team limits (4 MYM, 3 restructures, 5 loaded, 6 three-year, 1 + 1 tags), and the C5.1 restructure rules are all enforced server-side, failing closed.
5. **Cap:** the ceiling check per Keith's C1 ruling.
6. **Duplicate protection:** a claim is recorded before the write. A repeat, retry or late answer never applies a contract twice.
7. **Atomic outcome:** a multi-step action (tag plus roster move) completes or is reported as not confirmed. It is never left half done without saying so.
8. **Read-back:** MFL shows exactly the requested contract before "Applied" is shown.
9. **Audit and receipt:** every outcome, refusals included, is recorded with owner, time, terms and result, and the owner can see it (RR-07). One Discord post per applied action.
10. **States:** the five outcome states are shown truthfully. "Recorded for commissioner" appears only for named exceptions.
11. **Exceptions list:** every case the server still sends to the commissioner is named and approved by Keith (C8).
12. **Data ready:** the season's contract deadline, tag window and tag prices are configured before the window opens. A missing value refuses rather than defaulting.
13. **Proof:** each action passes the 11-item evidence checklist in the test league 25625, with no live-league test writes.
14. **Outcome truth (R03-2 ruling):**
    - "Not changed" only when it is established that nothing was sent, or after an authoritative rejection, with the reason.
    - Otherwise "Not confirmed".
    - Never converted to a commissioner request.
15. **Cap:** the server enforces the ceiling only while it applies, using one authoritative calculation. Offseason actions are never blocked; their projected effect is shown. Future-year commitments are never tested against the current ceiling.
16. **Fresh state, recovery and reconciliation:** a retry, recovery or reconcile never writes twice or announces twice.
17. **Tags:**
    - an official, versioned, frozen price table before any official choice or lock, with hypothetical prices labeled;
    - a durable, timestamped commitment that a late MFL write can't invalidate;
    - the deadline executor survives MFL outages and job failures;
    - private choices never leak;
    - verified tags are consistent on every surface listed in §12.2.1;
    - unused tags are never treated as obligations.

## 12. Rulings

### 12.1 R03-1 · Direct execution from launch (Keith, 2026-12-17): formal design and launch-scope ruling
**This supersedes the R03-1 recommendation in §10 and the preliminary D3 direction of 2026-12-16.** It is a design and launch-scope ruling. It does not authorize implementation, merging, deployment, a route change or any change to today's behavior.

**The ruling, as given:**
- Every owner-authorized contract action supports **direct execution from day one** of Desktop 2.0 and Mobile 2.0:
  - veteran and rookie extensions;
  - MYM and MYAC;
  - restructures;
  - franchise tags;
  - rookie fourth-year options;
  - every other existing owner-authorized contract action.
- **No phased approach.** No action stays commissioner-mediated because that is how it works today.
- **One set of shared backend services** for eligibility, pricing and transaction safeguards across Desktop 2.0 and Mobile 2.0.
- **Every approved safeguard stays mandatory:** authorization, server-side validation, deadline enforcement, cap checks, duplicate protection, MFL read-back, audit trails and accurate receipts.
- **The commissioner intervenes only for** genuine exceptions, disputed transactions, corrections, and actions that league rules explicitly reserve for the commissioner.
- **If an action can't yet run safely, fixing that is a launch requirement,** not a reason to keep a manual approval step.

**Effect on earlier items:**
- The §10 per-action table (restructure, tag, MYAC and rookie option going to commissioner review) is **withdrawn**.
- "Recorded for commissioner" stays one of the five outcome states, but only for exceptions. **A valid owner request never ends in it.**
- The fallbacks are restated in §12.1.4.

#### 12.1.1 Is there a league-rule reason to keep any action with the commissioner? No.
Canon §2 Group 3 names the **owner** as the initiator of every contract event: MYAC, MYM, extension, restructure, both tags and the rookie option. Canon §C5.2 already describes restructures as owner self-serve. No rule requires commissioner approval of a valid owner contract action, so the ruling conflicts with no league rule.

League rules do reserve these for the commissioner. None is an owner contract action:

| Reserved by rule | Canon |
|---|---|
| Cap-free cut classification: retirement, Jail Bird, a new owner's one cap-free cut | §D2, §T5.2 |
| QB starter cap: unresolved camp battles | §B1 |
| Commissioner override of the restructure window and limit | §C5.2 |
| Annual roll-forward (a league operation) | §T3.8 |
| Dispersal draft | §A7 |
| Reversing a rule-violating draft pick | §A1 |

#### 12.1.2 Challenges: genuine constraints the design must answer
None of these overturns the ruling. Each needs a design answer, and C1 and C2 need Keith's ruling.

**C1 · Cap checks: canon and the ruling differ.** *Ruled 2026-12-17 (R03-2, §12.2.1): server-side enforcement while the cap applies; never offseason; never future years. The period, MFL's behavior and canon §6.A1 are to be reconciled through TEST ENV before implementation.*
- Canon §6.A1: the $300K ceiling applies only from the Free Agent Auction start to the end of the fantasy season. It does not apply in the offseason.
- The same section says UPS gives advisory warnings only and relies on MFL to enforce the ceiling.
- The owner routes found in code check the 5-loaded limit but no team cap room (unverified beyond the lines read).
- Whether MFL enforces the ceiling on a server contract import is **unverified**. If it doesn't, a direct MYAC front-load, restructure or in-season MYM could put a team over the cap with nothing stopping it.
- **Recommendation:** the shared service hard-checks the ceiling, using the league's real cap math, for any contract action that raises a team's counted salary while the ceiling applies. It never checks in the offseason, which keeps canon's rule. Canon §6.A1's enforcement line then needs a recorded update. **Keith's ruling needed.**

**C2 · Tags can be changed until the deadline.**
- Canon §C8: an owner may lock a tag early, which makes it final and tradeable. A tag that isn't locked early locks automatically at the deadline.
- So a tag applied to MFL before the deadline must be withdrawable or replaceable until it is locked. That is a reversal write, and it needs the same safeguards as the original.
- Today tag and untag are two separate client calls (a contract update, then a roster move). That allows a half-finished write.
- This is decided in R03-2 (§12.2).

**C3 · Tag price math.**
- Canon §T3.5 records that Keith wants to revisit the tier formulas.
- The price is calculated in three places today (RR-05, #1714).
- The 2027 tag tracking hasn't been built: the current file is for 2026, generated 2026-03-09.
- Direct execution needs one server price from a ruled formula, frozen for the window before it opens.

**C4 · Timing: this ruling does not reach January 2027.**
- The tag window opens Fri 2027-01-08 under today's surfaces and today's process.
- Desktop 2.0 and the new services are launch scope; Gate 1C, Gate 2 and implementation are not authorized.
- The 2027 contract season therefore starts under today's behavior unless Keith gives a separate go on a separate change.

**C5 · Attribution in MFL.**
- The server writes contracts to MFL through the league's commissioner access, as today's extension and MYM routes do. MFL's own log can't show which owner asked.
- Attribution comes from UPS's audit record, so that record is mandatory for every action.

**C6 · Mistakes apply immediately.**
- With direct execution, an owner's error lands at once. Only the commissioner corrects it, as the ruling intends.
- Before Confirm, the sheet must show the exact resulting contract, every affected salary year and the outcome.
- No owner undo is proposed, except for an unlocked tag (C2).

**C7 · Uncertain outcomes stay an exception.**
- A write that may have reached MFL but couldn't be confirmed is never retried automatically.
- **Recommendation:** an automatic read-back reconciliation first; the commissioner only if MFL still can't confirm the result. This is a genuine exception under the ruling.

**C8 · Cases the server sends to the commissioner today.**
- Example: an MYM for a player with no in-season pickup gets "needs the commissioner".
- Under the ruling, each such case must either be decided by the server from the league's own records (a launch requirement) or be named as a genuine exception.
- The list of these cases is part of the launch evidence.

#### 12.1.3 Technical dependencies and blockers (from `main`, 2026-12-17; code reading only, nothing run)
**Today, only extensions and MYMs run end to end for an owner.** They do this through owner routes switched on for the league (`worker/wrangler.toml`). Each route:
- proves the session owns the franchise;
- reprices on the server and refuses if the terms changed;
- claims the request in D1 before it writes;
- does a one-player merge write to MFL;
- reads back the exact terms;
- writes audit rows;
- posts once to Discord.

**Every other action is recorded for the commissioner or refused today.**

| # | Action | Today, for an owner | Launch blockers |
|---|---|---|---|
| B1 | Veteran and rookie extension | Phone: direct. Desktop: recorded for the commissioner and shown as "failed" (RR-06) | Desktop uses the shared owner route. Configure the 2027 contract deadline (RR-03): the route refuses without it, and `getContractDeadlineUtc` hard-codes only 2026. Cap check (C1) |
| B2 | MYM | Direct on phone and desktop | Server-decided or named-exception cases (C8). Cap check (C1). Phone wording still says other requests go to the commissioner |
| B3 | MYAC | Recorded for the commissioner. The client sends the contract text | Server pricing and validation module: loading rules (front-load Y1 above AAV, back-load Y1 at least 20% of TCV), 5-loaded limit, 6 three-year contracts, window from acquisition to the September deadline (no deadline check found on today's commissioner path). Owner route with claim, exact read-back and audit. Cap check (C1) |
| B4 | Restructure | Recorded for the commissioner. The client sends the terms | Server module for the C5.1 binding rules: AAV preserved verbatim, FL/BL suffix by the direction the money moved, `Restructured YYYY` token, TCV/CL/GTD re-based. Window, 3 per season, 5-loaded (already server-checked on the commissioner path). Owner route, claim, exact read-back, audit. Cap check (C1). The 2027 `ups_contract_deadline` event |
| B5 | Franchise tag | Recorded for the commissioner. The price comes from the static tag file | One server price (C3, RR-05). 2027 tag tracking build. Window gate (#1722 draft). Tag and roster move in **one server transaction** (C2). Lock and withdraw rules (R03-2). Per-side limit and "not tagged last season" checks. Owner route, claim, exact read-back, audit |
| B6 | Rookie fourth-year option | Desktop: refused and not recorded. Phone: not offered. #1749 (open) makes it a commissioner request: an interim fix for today, not the launch design | Server pricing (option year = original Y3 + $5K) and eligibility (2025+ first-rounders; deadline is the September contract deadline of the final original season). Owner route, claim, exact read-back, audit. Rookie-draft contracts always show the option as "eligible", never "exercised"; a recorded state is needed. **First owner decisions fall due Sept 2027** |
| B7 | Pre-trade extension (canon §E3) | Inside the trade flow | Uses the same extension service; designed in R07 |
| B8 | Drop with cap penalty | Direct in the owner's own MFL session. A tracker posts the penalty later (behind a switch) | Penalty posting must be automatic and verified, not commissioner-run. Cut cost shown before confirm (R03-4) |
| B9 | IR and taxi moves | Direct in the owner's own session | Roster actions, not contract actions. Listed so nothing is lost; no change proposed |

**Shared requirements across actions:**
- **S1 · One service per action**, used by Desktop 2.0, Mobile 2.0 and the Classic MFL popup (D2), so a popup action applies directly too.
- **S2 · Exact read-back.** Today's commissioner path only checks that something changed. Every owner write must match the exact requested terms.
- **S3 · Duplicate protection.** Today's commissioner path has none. Every owner write claims first; a repeat is answered from the claim.
- **S4 · Owner receipts (RR-07)**, now for applied and exception outcomes.
- **S5 · Audit tables exist for tags, extensions, restructures and MYMs.** MYAC currently shares the extension tables, and the rookie option has none.
- **S6 · Every check fails closed** when its data can't be read.
- **S7 · Test-league proof per action.** The 11-item evidence checklist (02 §12.5) applies to **each** of B1–B6 in league 25625, with no live-league testing.

Further dependencies are recorded in a private register held by TEST ENV.

#### 12.1.4 Fallbacks under the ruling
- **Switched off:** kept only as an incident switch. Launch requires every action switched on. While switched off, an action says so before Confirm, and the request is an exception, not routine.
- **Needs the commissioner:** only for the genuine exceptions in §12.1.1 and C7–C8.
- **Couldn't reach the league before sending (case (a)):** the ruling's logic points to **"Not changed: nothing was sent"**, with no conversion to a commissioner request. **Confirmed 2026-12-17** in the R03-2 outcome-state table (§12.2.1).
- No fallback is removed from today's surfaces by this document.

#### 12.1.5 Launch acceptance criteria for contract actions (added to §11)
See §11, "Launch acceptance: direct execution (R03-1)".

### 12.2 R03-2 · Franchise tag tracking, revised for direct execution (**fully approved 2026-12-17**, §12.2.1)
The §10 R03-2 text predates the R03-1 ruling: its "recorded for the commissioner" submit step is withdrawn. Placement is unchanged.

**1. What we are deciding.** Four things:
- where tag tracking lives (the retired Contract Command Center's job);
- how a tag behaves now that it executes directly;
- what other owners can see;
- what happens before the server has a price.

**2. Recommendation and rationale.**

| # | Recommendation | Why |
|---|---|---|
| a | **Placement:** Contract Actions › Tags, with Mine and League tags toggles. Read-only League view: 2027 candidates by franchise with tier and server price, locked tags as they happen, and tags by season | Tagging is a contract action. The League view keeps everything CCC offered, with no separate page |
| b | **Lifecycle "Choose, then lock":**<br>• **Choose** saves a private, changeable choice on the server. Nothing is written to MFL.<br>• **Lock now** writes the tag to MFL in one server transaction, reads it back, and makes it final and tradeable.<br>• Any choice still open at the deadline is **locked automatically by the server** (Thu May 27, 2027, 11:59 PM ET, calculated). That lock is written with the same claim, read-back and audit | It follows canon §C8 exactly: early lock-in is voluntary and final; otherwise the tag locks at the deadline. MFL only ever receives final tags, so a change of mind never needs a reversal write. That answers C2 without a commissioner step |
| c | **Visibility:** candidates and prices are visible to every owner. Locked tags are visible as they happen. Unlocked choices are visible only to their owner | A locked tag is a contract that can be traded, so others need to see it. A private choice is an intention, not a contract. Showing it would add new competitive information (P10) |
| d | **No price, no tag:** until the server has the ruled, frozen 2027 price table (C3, RR-05), the sheet shows "price not yet available" and both buttons are unavailable. The page never computes a price | It fails closed. It avoids the 2026 problem of one player with three prices |

**Launch requirements this adds** (for P14 and the §11 launch criteria):
- the deadline auto-lock runs **before** the expired-rookie drop at 12:05 AM ET;
- the time stamp on a choice proves it was made before the deadline;
- the per-side limit and "not tagged last season" are checked again at lock;
- choosing a second candidate on the same side replaces the first, as one server step.

**3. Alternatives, limitations and trade-offs.**

| Alternative | For | Against |
|---|---|---|
| **A. Apply to MFL on submit; withdrawable until the deadline** | Every tag is in MFL at once | Every withdrawal or swap is a reversal write. Today's tag/untag is two client calls that can be left half done. Any league-wide MFL view shows unlocked intentions |
| **B. Every submission is final** (always lock) | Simplest; one write | Removes the canon right to change a tag before the deadline. That is a league-rule change, not a design choice |
| **C. Choose, then lock (recommended)** | Canon-exact, no reversal writes, private intentions | MFL shows nothing until a tag is locked, so roster views must read UPS's choice record for the owner's own "Chosen" state. The deadline lock is a batch of at most 24 writes (12 teams × 2 sides) at midnight. It needs its own read-back and "not confirmed" handling |

Other trade-offs:
- League view placement in League › Franchises was rejected earlier: it is hard to find in the weeks it matters.
- **Own tags only** would remove the rival-planning information owners had through CCC and the data file.

**Limitations:**
- The 2027 tag tracking isn't built. The only file is 2026's (Mar 9, 2026), and its prices predate the August 2026 corrections (canon §C8-A), so the study shows its candidate counts only.
- **Unverified:** whether an expired rookie can be a tag candidate. This is why the auto-lock must run before the drop.
- The tag window opens 2027-01-08 under **today's** process (C4). This design governs launch, not January 2027.

**4. Visual evidence:** R03-2 study, six frames, private (`gate1b/formal_review/R03_front_office/R03-2_tags/`):
1. the tag sheet: Choose or Lock now;
2. after Choose: private and changeable;
3. Lock now confirm;
4. the results: Applied, Not confirmed, Not changed (Light);
5. League tags (Light);
6. the deadline auto-lock and its "not confirmed" case (High Contrast).

Real data: Real Deal Creel's candidates (CeeDee Lamb, Jacoby Brissett; Etienne ineligible as a 2026 tag), 2025 tags, 2026 candidate counts. Sample: every 2027 time, the locked list and all results. No price is shown anywhere.

**5. Questions for Keith.**
1. Tags in Contract Actions with a League view (a)?
2. The lifecycle: **C "Choose, then lock"** (recommended), A, or B?
3. Visibility (c): are locked tags league-visible as they happen, and unlocked choices private?
4. "No price, no tag" until the ruled price table exists (d)?

#### 12.2.1 Ruling (Keith, 2026-12-17): all six fully approved, with ChatGPT's refinements
| Decision | Ruling |
|---|---|
| Tag placement and an expanded league tracker | Fully approved |
| Choose-then-lock, with automatic deadline execution | Fully approved |
| Private choices; finalized tags league-visible | Fully approved |
| Official pricing, plus preliminary planning | Fully approved |
| Server-side salary-cap enforcement (closes R03-1 C1) | Fully approved, as design direction |
| Connection failures and transaction safeguards | Fully approved |

**What the ruling adds:**

- **Placement:** Front Office › Contract Actions › Tags is the management workspace. One shared, league-wide tag tracker is reachable from League (R10) as well.
- **The tracker is a research tool, not a count.** Where validated, it shows:
  - player, franchise and position;
  - offense or defense/ST;
  - previous salary, the official potential tag salary, its tier and the salary change;
  - points, points per game and positional rank;
  - eligibility, with reasons;
  - finalized status;
  - tag history.

  It sorts and filters by franchise, position, designation, salary, eligibility and season. It uses the shared player profile and Statistics components. It never presents speculative Free Agent Auction availability as confirmed, and never reveals another franchise's intentions.
- **Choose-then-lock:**
  - The confirm step shows the actual tag salary, the resulting contract, the cap impact, the tag allocation used, that it is final, and the later restrictions.
  - Tags are **optional**. An unused tag is never an obligation or a violation.
- **Deadline execution must not depend on speed.**
  - A timely commitment is durably recorded and protected from conflicting transactions while its write or verification is pending.
  - The design must cover:
    - MFL outages;
    - partial execution and duplicate attempts;
    - concurrent owner actions;
    - interrupted deadline processing;
    - delayed read-back;
    - conflicting drops or contract actions;
    - recovery after a worker or job failure.
  - The commitment timestamp decides timeliness. A late MFL write never invalidates a timely choice.
- **Expired rookies:** verify from canon and historical practice whether they can be tagged, not from the current code.
- **Visibility:**

  | Information | Who sees it |
  |---|---|
  | Candidates, official prices, history, finalized verified tags | League-wide |
  | Unlocked choices and changes to them | The franchise only |
  | Unconfirmed transactions | The franchise, and the commissioner as needed |

  Private choices must not leak through:
  - public APIs;
  - cached datasets;
  - activity feeds;
  - Discord;
  - another franchise's views.

  Verified tags appear consistently in Roster & Contracts, Contract Actions, the tracker, Cap Plan, Activity & History and the existing Discord contract announcement, never duplicated by a retry.
- **Pricing:**
  - An official, validated price table is required before an official choice or lock.
  - Research, history, hypothetical scenarios and Cap Plan comparisons stay available, with hypothetical prices clearly labeled.
  - The official table shows the dollar amount, tier, method and resulting contract. It is versioned and frozen for the window.
  - A correction is an exceptional event, with explicit handling of affected choices and finalized contracts. An owner's commitment is never altered silently.
- **Cap enforcement:**
  - The server enforces the ceiling across all directly executed owner contract actions while the cap applies. It does not rely on MFL alone.
  - **Before implementation:** reconcile the exact period and its exceptions with canon and historical practice.
  - **One authoritative calculation** across Desktop 2.0, Mobile 2.0 and the transaction routes. It covers:
    - the contract season;
    - active salaries, IR and taxi treatment;
    - adjustments and penalties;
    - effective dates;
    - rule exceptions.
  - **Offseason:** never blocked; the projected consequences are shown instead. The current-season ceiling is never applied to future years.
  - **Open checks:** investigate whether MFL stops a server-written contract over the cap, and reconcile canon §6.A1 through TEST ENV. This approves a direction; it doesn't change today's enforcement or canon.
- **Outcome states (all of R03-1, not only tags):**

  | Situation | Owner sees |
  |---|---|
  | Failed before submission, and it is verified that nothing was sent | Not changed |
  | Submission attempted, outcome uncertain | Not confirmed |
  | Authoritative rejection, no change | Not changed, with the reason |
  | Exact resulting contract verified | Applied |

  A failed transaction is never silently converted to a commissioner request, and the page never claims nothing was sent unless that is established. **This settles R03-1 case (a).**
- **Study refinements** (carried into acceptance and P5):

  | Frame | Refinement |
  |---|---|
  | F1 | Show the official dollar amount before commit |
  | F2 | Separate optional tag decisions from mandatory obligations |
  | F3 | The other candidate's fate is stated conditionally |
  | F4 | Separate stale information, an authorized price correction, and an ordinary failure |
  | F5 | The full player-level tracker |
  | F6 | Show how a timely commitment is protected when MFL can't confirm before later roster processing |

#### 12.2.2 Response: constraints and where I differ (for the record)
1. **Expired rookies: the historical rule says no, the 2026 data says yes. A canon ruling is needed (P17).**
   - The 2018 rulebook (Section G) allows a tag only for **"Expired Non-Rookie Contracts"**.
   - Canon §C8 is silent on rookies.
   - The 2026 tag file marks 24 players with MFL status "Rookie" as eligible.
   - Some of those may be waiver pickups that MFL labels "Rookie" (canon §C3 MYM-Rookie). That makes "rookie contract" itself ambiguous here.
   - I haven't inferred eligibility from code. Historical tag submissions were not checked against prior contract types (unverified).
   - **This affects the auto-drop interaction.** If expired rookie contracts can't be tagged, a pending choice can't collide with the expired-rookie drop. The protection rule still applies to any other conflicting action.
2. **Brissett (F3): I agree in principle. In this case, canon gives him no other route.**
   - The copy will come from the server and be conditional.
   - For an expired **veteran**, canon §C4 allows extensions only in a contract's final year or for expired rookies. The server would therefore report "no other retention path found" rather than "becomes a free agent".
   - Whether an untagged expired veteran can be traded before the Free Agent Auction is **unverified**. I won't state it either way.
3. **A conflicting action on a chosen player cancels the choice, visibly.**
   - "Protected from conflicting transactions" must not mean an owner can't drop or trade their own chosen player.
   - I recommend: the owner's own drop or trade cancels the choice and says so. A league process, such as an automatic drop, must skip a player with a timely commitment.
4. **"Previous salary" needs one definition.** Canon §C8-A makes the **deadline-snapshot AAV** the basis for the 110% bump, not the current salary. The tracker shows that figure and labels it "salary at the contract deadline", or shows both, labeled.
5. **The tracker's points and ranks must say which season and basis they use.** Tag tiers use the prior season's ranks. Statistics' default is the UPS regular season (R06). The tracker uses the season the tag formula uses, and says so.
6. **No other material disagreement.** I agree that execution speed is not a protection (F6): the timestamp and the durable commitment are.

#### 12.2.3 Added to the launch dependencies (P14) and acceptance (§11)
- **B5 tag (expanded):**
  - a versioned, frozen price table with a correction procedure;
  - a durable commitment record;
  - a deadline executor that resumes after failure and is protected against conflicts;
  - a privacy boundary for choices across every API, dataset, feed and Discord path;
  - the tracker on shared Statistics and profile components;
  - the P17 eligibility ruling.
- **S8 · One authoritative cap calculation** (RR-09), with an enforcement-period resolver reconciled with canon.
- **S9 · Reconciliation and recovery** for every action. A retry, recovery or reconcile never produces a second write or a second announcement.
- **S10 · Fresh-state validation** at commit, for every action.

### 12.3 R03-3 · Owner rulings and penalties (in review, 2026-12-17)
This replaces the shorter R03-3 in §10.

**1. What we are deciding.** Where and how an owner sees the rulings and penalties against their own franchise:
- lineup-violation rulings and where they stand on the season's ladder;
- the cap charges and draft picks those rulings cost;
- other penalties (auction nomination fines, cut penalties and the rest);
- what they can do if they disagree.

**2. Current functionality** (code reading of `main`, 2026-12-17; the league's rulings records were not read).

| Area | Today |
|---|---|
| Ladder (canon §G3) | 1st warning · 2nd: earliest-owned 4th + $5K next season · 3rd: earliest-owned 2nd + a further $5K · 4th: league vote on retention (if retained, +$10K) · 5th: expulsion. Counted per season, one per week, resets each year |
| Detection and ruling | Detected automatically. Clear cases are confirmed automatically after the week's last kickoff (Keith's standing rule of 2026-10-11, behind a switch). Ambiguous cases are held for the commissioner. The commissioner confirms or excuses; excusing renumbers later offenses |
| Applying the penalty | By hand. The server then checks MFL. "Assessed" until MFL shows the charge and the pick is gone, then "Applied". A pick in a year not yet on MFL is an **obligation** (owed) |
| Where an owner sees it | **Only** a post in the week's Discord Injury Report thread, plus a "Forfeited" or "On hold: lineup penalty" mark on pick rows in trade screens. No page shows an owner their rulings, standing, owed picks or the reason for a charge |
| Other penalties | Missed nominations ($3K / $7K / $15K, current and next season) have records. Cut penalties have records. The cap-floor shortfall, QB starter-cap cuts and the Round 6 pick reversal are commissioner judgments that exist only as MFL charges or posts |
| Cap ledger | MFL salary adjustments. 31 of 41 2026 cut charges read "Player Unknown" in the ledger route (#1502) |
| Disagreement | No path in the product. Canon allows a week to be excused later; owners ask informally |

**3. Recommendation.**

| # | Recommendation | Why |
|---|---|---|
| Q1 | **Home: Adjustments & Penalties is the primary place.** It shows the season's lineup standing, the rulings, other penalties, and the cap-charge ledger, with each charge linked to its ruling. Activity & History has a **Rulings** filter (timeline). Draft Picks shows **owed** and forfeited picks, linked to the ruling. *This changes §10's R03-3, which used only the Activity filter.* | The tab is already named for penalties. An owner asking "why is my cap $44K higher?" and "what did I lose?" gets both answers in one place. The timeline and picks views answer "when" and "which pick" without duplicating the detail |
| Q2 | **Show the ladder standing** (confirmed count this season, the next consequence, the reset date) in canon's exact words, rungs 4–5 included | The deterrent only works if owners can see it. Today an owner must count Discord posts. Neutral wording, no color alarm |
| Q3 | **Only posted rulings appear.** Excused rulings appear only if they were posted first. Held, unposted or under-review cases, internal notes, hold reasons, void details and pick options are never shown, not even as a count. The owner's words match the post (Assessed, Applied, Owed, Excused, Warning) | It shows nothing that isn't already public to the league, and never shows the commissioner's working state |
| Q4 | **Own franchise only** at launch. Other owners keep the Discord thread as today | A league-wide list re-publishes individual violations in a new, permanent place. That is Keith's call, best made with P10/P12 |
| Q5 | **"Ask for a review"** records the owner's request with its time, terms and reason for the commissioner. It is a dispute record, not an appeal process with rules. "Message the commissioner" is kept as well | R03-1 sends disputes to the commissioner. A recorded request gives the owner a receipt and the commissioner an audit trail. No new league rule is implied |
| Q6 | **Other penalties:** show missed-nomination fines (records exist) and cut penalties at launch. Cap-floor, QB-cap and Round 6 cases appear from the MFL charge, by its description, until they have their own records. Each commissioner penalty should be recorded with a type and reason from now on (dependency, not a rule change) | Nothing an owner pays is unexplained, and no record is invented |

**4. Alternatives, limitations and trade-offs.**

| Alternative | For | Against |
|---|---|---|
| Rulings only in Activity & History (the original R03-3) | Smallest change | Splits the "why" (ruling) from the "how much" (charge). The ladder standing has no home |
| A separate "Rulings" tab | Prominent | A seventh tab used by few owners. It reads as punitive and duplicates Adjustments |
| League-wide penalties list (League) | Transparency; matches the public posts | A permanent, searchable record of others' violations (P10/P12) |
| No review request, messages only | No new workload | No receipt, no audit; disputes stay informal |

**Limitations and weaknesses:**
- **No owner-safe read exists.** The only list of rulings is commissioner-only and includes held and voided cases. A member-safe read of posted rulings, own franchise only, is a new worker route and needs its own go.
- **"Assessed" can last a long time.** Penalties are applied by hand, and an owed pick can stay owed for a year or more. The copy must say why, so owners don't think it's stuck.
- **Renumbering after an excuse** can confuse ("my 3rd became my 2nd"). The timeline says so.
- **Rungs 4–5 are heavy news.** The standing card states them factually. Whether the 4th rung is shown before it applies is part of Q2.
- **Old seasons** have gaps. The standing card covers the current season only. History shows what was recorded.
- Real rulings were not checked for this study. Every ruling shown is a sample.

**5. Visual evidence.** R03-3 study, five frames, private (`gate1b/formal_review/R03_front_office/R03-3_rulings/`):
1. Adjustments & Penalties with standing, rulings, other penalties and the **real** 2026 cap ledger ($44K: cut penalties and trade cap money, read from MFL Dec 15, 2026);
2. ruling detail with stages and the review option;
3. Draft Picks: the real 2027 holdings, plus an owed 2028 4th calculated from canon's earliest-owned rule (Real Deal Creel owns no 2027 4th);
4. the Rulings timeline (Light);
5. who sees what, and what's needed first (High Contrast).

**6. Dependencies** (added to §9 and P14):
- a member-safe owner read of posted rulings, owed and forfeited picks, and nomination fines (worker change, needs a go);
- the "Player Unknown" ledger fix (#1502);
- typed records for commissioner-judgment penalties;
- the Draft Picks view reading franchise assets (already exposed for trades);
- a review-request record, if Q5 is approved.

**7. Questions for Keith.**
1. Q1: Adjustments & Penalties as the home, with the Activity filter and Draft Picks links?
2. Q2: show the season ladder standing, including rungs 4–5, in canon's words?
3. Q3: posted rulings only; excused shown only if posted first; nothing internal?
4. Q4: own franchise only at launch (league-wide later, if ever)?
5. Q5: "Ask for a review" as a recorded request, or messages only?
6. Q6: show nomination fines and cut penalties now, others from their MFL charge, and record commissioner penalties with a type going forward?

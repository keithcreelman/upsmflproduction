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
| Roster & contracts with points, points per week and positional rank; quick filters; column sets | Active, taxi and IR counts; cap space; five sorts; one server "If cut now" amount (R8), then the salary columns (corrected 2026-12-17, §12.4); usage counts | MFL rosters and salary pages |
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
| **Owner violations view** | Adjustments & Penalties (home), Activity & History › Rulings, Draft Picks; League summary | **R03-3 approved 2026-12-17** (capability #8) |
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
> **Superseded 2026-12-17 by §12.4.** Its premise was wrong: Mobile 2.0 has no per-season cut cost (see §12.4).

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
> **Superseded 2026-12-17 by §12.5.**

**What we are deciding:** when the hidden `?rwb=1` workbench is retired.

**Recommendation:** retire it only after Desktop 2.0 Front Office is released and a written parity check passes. The check is a list of every workbench function, each with its 2.0 location, verified in the test environment. Until then it stays as is.

**Why:** retiring before parity could silently remove a working fallback, which Keith has ruled must not happen.

**Alternatives:**
- Retire now. It risks losing an unlisted function.
- Keep it indefinitely. Two places to maintain.

**Visual evidence:** none needed.

**Question:** retire after release plus a parity check?

### R03-6 · No separate contract-offseason page
> **Superseded 2026-12-17 by §12.6**, which keeps "no separate page" but adds a planning view inside Cap Plan.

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
> **Superseded 2026-12-17 by §12.7.**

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
4. The five outcome states (FV1-Q1: Applied, Not confirmed, Not changed, Held for commissioner, Declined) appear in words in the action sheet and the row tag. Contract Actions shows the immediate result, and Activity & History keeps the durable record (FV1-Q3, 2026-12-18). There is no My requests tab, under any name.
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

**Launch acceptance: rulings and penalties (R03-3, Keith 2026-12-17).**
18. **Posted only:** no API, cache, feed, export or Discord path shows unposted, held or under-review cases, internal notes, hold reasons, pick options or verification data (tested per route).
19. **League-wide, signed in:** official rulings, counts, disciplinary penalties, obligations and corrections are visible to every signed-in franchise. Review requests are visible only to their franchise and the commissioner. Signed-out access follows P12.
20. **Independent consequences:** each cap charge and each pick has its own stage (Assessed, Applied, Owed, Reserved, Forfeited, Released). "Applied" only after MFL verification.
21. **Corrections reconcile:** an excuse or overturn recalculates numbering, later levels, cap charges, pick reservations and obligations. The original posting and every correction are preserved. Any corrective MFL write follows the R03-1 safeguards; a consequence that can't be reversed is shown as such.
22. **Ledger reconciliation:** each season's Adjustments & Penalties total equals MFL's salary-adjustment total for the franchise. Every row has a category (contractual, trade, fine, disciplinary, rounding, other) and a named player where one exists (#1502).
23. **Never zero by default:** unchecked or unavailable data reads "Not verified" or "Information unavailable", never "None", $0 or a clean record.
24. **Review requests:** linked to one ruling, one open request per ruling per franchise, an audit trail, a visible status and decision, and no effect on the penalty unless the commissioner acts.
25. **Obligations enforced:** UPS trade flows refuse a reserved or owed pick; a native-MFL trade of one is detected and flagged to the commissioner (UPS can't block MFL itself).

**Launch acceptance: contract offseason (R03-6, Keith 2026-12-17).**
34. **Year-round planning:** Cap Plan › Offseason is open all year and more prominent in offseason phases. Owners can plan next season during the current one. There is no second destination, engine or transaction interface.
35. **Personal decision guide:** in date order, with official, calculated, provisional and not-configured dates labeled; countdowns; completed, upcoming, blocked and overdue states; dependencies; consequences; and links to the real action. It follows league rules and the franchise's own contracts.
36. **Plans:** several browser-local plans can be created, renamed, duplicated, edited and deleted. They are compared side by side with an unchanged-roster baseline, across current and future seasons. They cover tags, extensions, cuts, draft picks, auction acquisitions and other roster moves.
37. **Owner inputs, server consequences:** owners may enter assumptions such as auction salaries or unpublished tag prices. The server engines calculate the effects. Official and hypothetical figures look different. An unknown figure is never zero.
38. **No false budget:** a position that isn't fully reconciled (adjustments, IR and taxi treatment, pending prices) is labeled provisional and never shown as an authoritative available budget.
39. **Planning never executes:** opening a real action fetches fresh prices, eligibility and validation, and follows R03-1 direct execution. There is no routine commissioner approval. Hypothetical choices are visibly different from recorded but unlocked tag choices.
40. **Reconciliation:** after a verified transaction, using the approved outcome definitions, every affected plan updates. A step reads complete only after the authoritative outcome is verified. Changed rosters, contracts, prices or eligibility are flagged as stale.
41. **Roster intelligence:**
    - all 18 lineup slots, with flex counted once per player;
    - vacancies and depth;
    - prior-season points, PPG and ranks;
    - retained and lost production;
    - salary by position;
    - commitments and expirations;
    - role and availability uncertainty;
    - acquisition needs and remaining budget.

    Compared across plans and the baseline. A player under contract is not assumed to be a starter. No player recommendations. Shared analytics components only.
42. **Privacy (browser-local):** plans never leave the device. No league, commissioner, feed, export or Discord path can read them. The in-workspace privacy statement says so, with its limits (§12.6.9).
43. **Server storage gate:** no server-stored plan ships until access controls, audit, owner notification, deletion and verification tests are approved, and the published privacy statement matches what is technically true.

**Launch acceptance: Front Office visual direction (R03-7, Keith 2026-12-17).**
44. **Header:** one structure on every Front Office tab, adapting to the season and league phase.
    - Counted contract salary, total cap commitments and available room are distinct.
    - Unreconciled future figures read Provisional.
    - The cap reconciliation opens from the header.
    - No season-specific text survives into another phase.
45. **Money:**
    - $K for summaries; exact dollars for executable and detailed amounts.
    - Fractional thousands are kept where meaningful, and exact values are reachable.
    - Calculations, sorting, comparisons and eligibility use unrounded values, except where a league rule rounds. That rounding shows as its own reconciliation line.
    - Unknown, unavailable and unverified amounts are never zero.
46. **Labels:**
    - Provenance (Actual, Calculated, Hypothetical) is separate from status (Provisional, Not verified), and a figure can carry both.
    - Dates read Official, Calculated, Provisional or Not configured.
    - A status that applies to a whole section is stated once.
    - No status relies on color alone.
47. **Contract Actions:** no "My requests" tab. Overview, Needs You and Activity & History together show:
    - held commissioner requests;
    - recorded but unlocked decisions;
    - transactions awaiting verification;
    - failed or declined transactions;
    - completed transactions with receipts.

    No routine commissioner approval returns.
48. **Layout:** Comfortable and Compact density, remembered per user.
    - Sticky table headers.
    - Filters, selections and scroll position are kept when a side panel opens or closes.
    - No stacked modals.
    - Layouts are checked at 1024, 1280, 1440, 1920 and 2560 px, and wide screens add useful workspace rather than stretching.
49. **Accessibility:**
    - keyboard navigation and focus management are verified;
    - contrast is measured in Dark, Light and High Contrast;
    - status is recognizable without color.

    Static studies don't count as this verification.

**Launch acceptance: roster filters and cut costs (R03-4, Keith 2026-12-17).**
26. **One engine:** Desktop 2.0, Mobile 2.0, Cap Plan, the Roster Workbench's successor, the contract offseason views and commissioner tools all price cuts with the server's one calculation. Page-side fallbacks are removed once parity is shown.
27. **Parity suite:** the engine is validated on veteran, rookie, tag, front- and back-loaded, extended and restructured contracts; taxi eligibility and its historical exceptions; IR; sub-$5K and the $1K rule; earned-out guarantees; season and auction boundaries; grandfathered exceptions; and aggregate rounding. One roster is a sample, not proof.
28. **States:** $0 only when the server confirms it. Loading, Under review, Unavailable and Stale are distinct. None of them sorts as cheapest or counts as "Free to cut".
29. **Freshness:** a price is invalidated by a contract change, a roster-status change, a calendar transition (week, season, auction start), or a rule or pricing change.
30. **Execution reconciles:** a release re-prices from fresh data. Changed terms need reconfirmation. The displayed amount, the executed charge and the ledger entry agree (before aggregate rounding, which is shown separately).
31. **Three measures:** cut penalty, salary removed and net cap impact, by cap year, available in the player panel and Cap Plan. IR and taxi counting are applied.
32. **Future timing:** a future scenario is shown only when the server prices it, labeled as a projection with its assumptions, never as an executable quote.
33. **Filters:** the approved filters, cut-cost range, search, multi-select, clear-all and visible active filters. Quick views apply filters. Counts say whether they cover the roster or the filtered view. Address parameters are verified on each device that claims to read them.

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

### 12.3 R03-3 · Owner rulings and penalties (**fully approved 2026-12-17**, §12.3.1)
This replaces the shorter R03-3 in §10. Q4 below (own franchise only) was **not** adopted: Keith approved league-wide transparency to signed-in franchises (§12.3.1).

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

**7. Questions for Keith** (answered 2026-12-17, §12.3.1).
1. Q1: Adjustments & Penalties as the home, with the Activity filter and Draft Picks links?
2. Q2: show the season ladder standing, including rungs 4–5, in canon's words?
3. Q3: posted rulings only; excused shown only if posted first; nothing internal?
4. Q4: own franchise only at launch (league-wide later, if ever)?
5. Q5: "Ask for a review" as a recorded request, or messages only?
6. Q6: show nomination fines and cut penalties now, others from their MFL charge, and record commissioner penalties with a type going forward?

#### 12.3.1 Ruling (Keith, 2026-12-17): all six fully approved
ChatGPT's recommendations are adopted in full, including league-wide transparency and historical reconciliation.

| Decision | Ruling |
|---|---|
| Adjustments & Penalties placement | Fully approved |
| Season violation ladder | Fully approved |
| Posted rulings and correction history | Fully approved |
| League-wide transparency | Fully approved |
| Request a review | Fully approved |
| Structured penalty records and historical reconciliation | Fully approved |

**Placement.** Adjustments & Penalties is the primary Front Office workspace. Activity & History, Draft Picks and Cap Plan show context from the same shared records, never independent copies. Four categories:
- **Financial adjustments:** contractual cut penalties, trade cap money, fines, credits and other salary adjustments;
- **League rulings:** official commissioner decisions and disciplinary consequences;
- **Outstanding obligations:** future cap charges, reserved picks and picks owed;
- **Historical records:** previous seasons, resolved cases and corrections.

Ordinary financial moves (trading cap money, cutting a player and absorbing his contractual penalty) are never shown as violations. Season filter, plus reconciliation to the authoritative cap ledger.

**Ladder.** All five levels in the league's words, including the 4th and 5th. The owner sees:
- confirmed violations this season and the current standing;
- consequences already assessed and obligations outstanding;
- the consequence of the next confirmed violation, kept separate from existing obligations;
- rule references and when the count resets.

Pick forfeitures are calculated from actual ownership and the rule. A new season resets the count, never the outstanding charges, owed picks or history. A zero standing appears only after the authoritative records were checked.

**Posted rulings and corrections.** Official posted rulings only: warnings, assessed and applied penalties, obligations, and posted rulings later excused, corrected or overturned. Never shown: unposted investigations, preliminary findings, held cases, internal discussion, private verification material, unpublished notes. The original posting and its correction history are preserved. An excuse or overturn reconciles every consequence (numbering, later levels, cap charges, pick forfeitures and reservations, obligations, published information); changing a display status is not enough. Corrective transactions follow the authorization, verification and audit safeguards. A penalty can't always be reversed automatically.

**Visibility (replaces Q4's own-franchise-only recommendation).**

| Information | Own franchise | Other signed-in franchises |
|---|---|---|
| Official posted rulings | Yes | Yes |
| Confirmed violation counts | Yes | Yes |
| Assessed and applied disciplinary penalties | Yes | Yes |
| Outstanding draft-pick obligations | Yes | Yes |
| Official corrections and overturned rulings | Yes | Yes |
| Private review requests | Yes | No |
| Internal commissioner notes | No | No |
| Unposted investigations | No | No |

The commissioner keeps authorized access to the administrative records. Front Office stays the detailed view of one's own franchise. A league-wide rulings and penalties summary lives under League (placement settled in the League review, R10). Obligations also appear in trade builders, draft-pick views and other affected workspaces. Signed-out visibility stays with the public-access decision (P12).

**Ask for a review.** Linked to the ruling. The owner identifies the ruling, explains, adds supporting information, gets a recorded confirmation, and sees status and decision. The commissioner sees the ruling, rule, evidence, explanation and relevant prior decisions together, inside existing commissioner tools and notifications. No new messaging system. A request never suspends, excuses or overturns a penalty by itself. Requests stay out of league-wide views. Duplicate protection and an audit trail.

**Structured penalty records** for every new disciplinary penalty: illegal lineups, missed nominations, salary-floor shortfalls, QB starter-cap violations, illegal draft selections and corrections, other commissioner penalties. Fields where applicable: franchise, season, category, rule and rule version, ruling and reason, dates assessed and posted, financial consequence and cap season, pick consequence, execution and verification status, obligations, corrections, links to authoritative records. The commissioner's decision is separate from its MFL execution, and each consequence is tracked on its own (a cap charge can be applied while a pick is still owed).

**Historical reconciliation.** Investigate reconstruction from MFL adjustments and transactions, historical pick ownership, Discord announcements, commissioner records and existing databases. Classify each record as **Verified**, **Partially documented** or **Unresolved**. Never invent a ruling, assign discipline to an unexplained adjustment, or treat a missing record as proof of no violation. Keep franchise history separate from individual owner history. Reporting feeds P2 (as P20). No reconstruction project from this design session; follow-up through TEST ENV.

**Not authorized:** automated disciplinary decisions, or any transfer of the commissioner's authority to the application.

#### 12.3.2 Response: constraints and where I differ (for the record)
No disagreement with the rulings. Constraints the design must answer:
1. **UPS can't block a native-MFL trade.** A reserved pick can still be traded on MFL itself, and an owed pick becomes tradeable there the moment MFL creates it. UPS flows can refuse; for MFL the design needs detection (on pick creation and on each trade) and a commissioner flag. Acceptance item 25 says so.
2. **Renumbering changes consequences, not just labels.** Excusing an earlier week can turn a 3rd violation (2nd-round pick) into a 2nd (4th-round pick). If the 2nd-round pick was already used in a draft, it can't be restored. The correction must show the remedy the commissioner chose, not imply a reversal.
3. **Supporting information.** Text and links to existing records (the week, the post, a news report) cover the known cases. File uploads add storage, screening and privacy work. I recommend text and links at launch, with files only if Keith asks for them in the commissioner-tools review.
4. **"Rule version."** Canon has a version log, not per-rule versions. The record can cite canon's section plus the canon date and digest in force when the ruling was posted (Mobile already carries a canon digest). That is enough to show which wording applied.
5. **Historical sources are uneven.** Older seasons may have only forum threads, MFL adjustments and Discord posts. Many cut charges read "Player Unknown" today (#1502). Expect many **Partially documented** rows; the classification protects against false precision.
6. **The study had two errors**, now corrected in the private frames: the "next forfeiture" note named the pick the 2nd violation already owes (the 3rd violation takes the earliest-owned 2nd-round pick, which for Real Deal Creel would be its 2028 2nd), and "None charged" / "No forfeited picks" sat beside "Not checked". Both now read "Not verified".

#### 12.3.3 Added to dependencies and acceptance
- Dependencies: parking lot **P22** (owner- and member-safe reads, structured records, shared obligation records, reconciliation, review workflow, historical evidence, #1502, authorization and privacy).
- Launch acceptance items **18–25** (§11).
- Visual refinements: **P21**. Historical reporting: **P20**, feeding P2.

### 12.4 R03-4 · Roster filters and cut costs (**fully approved 2026-12-17**, §12.4.1)
This replaces §10's R03-4.

**1. What we are deciding.** How an owner filters the roster, and how cut costs are shown, on Desktop 2.0.

**Correction first.** §10's R03-4 proposed optional "If cut in 2027 / 2028" estimate columns "to keep Mobile's per-season view". **Mobile 2.0 has no per-season cut cost.** The Gate 1A note "If cut now · 2026 · 2027 · 2028" was one "If cut now" amount followed by that season's salary columns. Keith's Mobile ruling R8 (2026-11-23, `apps/mobile2027/DECISIONS.md`) set **one primary amount, "If cut now"**, from the server's cut charge, with a short rule label and no arithmetic. The old premise is withdrawn.

**2. Current functionality** (code reading of `main`, 2026-12-17).

| Area | Today |
|---|---|
| Server cut charge | `GET /api/cap-penalty/preview`: the same calculation that posts real charges (canon §D1/§D2). It prices every rostered player, names the rule (guarantee, taxi, under $5K, $1K rule, earned out) and the **cap year** the charge lands on. It supports a `drop_date` what-if, but not across a season boundary |
| Mobile 2.0 (R8) | "If cut now" is the first column, with a rule label. Loading / Under review / Unavailable, never $0. Sorts: Contract exp., Salary, Position, Name. Loading filter: All / Flat / Front-loaded / Back-loaded |
| Mobile (site/m) drop picker | Server figure first, local "est." fallback when the server hasn't answered |
| Desktop Roster Workbench | Filters: position, contract type (Rookies / Loaded / All other), roster status (Active / Taxi / IR), contract option (Exercise option / Extension / Restructure / Untag), bye impact. Uses the server figure, with a page-side fallback that predates the R8 wording |
| Cap year | The server knows it; neither page shows it beside the amount |

Live read, 2026-12-17 after Week 14 (Real Deal Creel, 36 players): every player priced. 13 under the guarantee rule, 8 under the $1K rule, 3 taxi-free, 9 under-$5K-free, 3 earned out; every charge lands on the 2027 cap.

**3. Recommendation.**

| # | Recommendation | Why |
|---|---|---|
| Q1 | **One filter set, in Mobile's words:** Status (Active / IR / Taxi), Contract (Veteran / Rookie / Tag), Loading (Flat / Front-loaded / Back-loaded; a plain one-year extension is Flat), Years left (Final year / 2 / 3 or more), Eligible for (Extension / MYM / Restructure / Rookie option / Tag, from the server's eligibility), Position. Quick views: Free to cut now, Expiring, Loaded, IR & taxi. All kept in the address (N8). Bye impact moves to Game Day (R04) | One vocabulary across devices; every Gate 1A and Workbench filter has a home; eligibility never comes from page math |
| Q2 | **"If cut now" is one column, from the server, with its rule label and the cap year in the header** ("charged to 2027 cap"). It is sortable. "Free to cut now" counts only rows the server priced at $0 | Matches R8; adds the cap year, which owners otherwise have to work out from canon's timing rule |
| Q3 | **No per-season columns. A "When the cut happens" panel** in the player panel and Cap Plan shows the charge and cap year at defined points (now; after Week 17 up to the next FA Auction; during next season; contract end), labeled "if his contract doesn't change". It is shown **only once the server prices those points**; until then the panel shows "now" alone | It answers the real planning question (wait or cut now, and which cap year) without page math. Example, Bijan Robinson: $40,971 now vs $38,500 after Week 17, both on the 2027 cap |
| Q4 | **Never $0 by default:** Loading, Under review and Unavailable are their own states. They are never counted as free, never sorted cheapest, and Drop waits for a price | R8 rule; the R03-3 "never zero" principle |
| Q5 | **Remove page-side fallback math** on Desktop 2.0 (and from Mobile's drop picker when it is rebuilt). An unpriced row says Unavailable | One calculation (S8). The local mirror has already drifted once (the retired 35% waiver rule) |

**4. Alternatives, limitations and trade-offs.**

| Alternative | For | Against |
|---|---|---|
| Per-season estimate columns (§10's R03-4) | Everything visible at once | Contradicts R8; a page estimate beside a server figure invites confusion; wide table |
| Today's single figure only, no timing panel | No server change | Owners still can't see that waiting three weeks lowers a charge, or which cap year it hits |
| Keep page-side fallback | Shows a number when the server is down | Two calculations; a wrong number at the moment of a cut |
| Keep the Workbench's filter names | Familiar to desktop users | Two vocabularies; "All other" and "Untag" are unclear |

**Limitations and weaknesses:**
- The timing panel needs a server extension: pricing across the season boundary (roll-forward, next season's auction date, weekly earning). This is a dependency, not a rule change.
- The timing panel is conditional. An extension, a restructure, a rule change or the season-sum $1K rounding changes it. The label says so.
- "Eligible for" depends on the R03-1 shared services; until they exist the filter can't be offered.
- Width: six filters plus columns at 1024 px need the column picker and a filter drawer; checked in P5.
- Header cap figures in the study are from earlier studies, not re-read.

**5. Visual evidence.** R03-4 study, four frames, private (`gate1b/formal_review/R03_front_office/R03-4_roster_cut_costs/`):
1. Roster & Contracts with If cut now (real roster and server charges, Dark);
2. filtered to 2+ years left, sorted by cut cost, with the address and quick views (Light);
3. player panel with the cut-timing rows (now is real; later rows calculated from canon §D1, labeled);
4. what the cell can say, with today's real counts (High Contrast).

**6. Dependencies** (P14/S8): server pricing across the season boundary; the server's eligibility for the Eligible-for filter; one calculation everywhere (remove page fallbacks).

**7. Questions for Keith** (answered 2026-12-17, §12.4.1).
1. Q1: this filter set and these words, with bye impact moving to Game Day?
2. Q2: one If cut now column with its rule label and cap year?
3. Q3: a server-priced "When the cut happens" panel instead of per-season columns?
4. Q4: Loading / Under review / Unavailable as states, never $0 or free?
5. Q5: remove page-side fallback math from Desktop 2.0?

#### 12.4.1 Ruling (Keith, 2026-12-17): all five fully approved
ChatGPT's expanded requirements are adopted. No commissioner decisions remain for R03-4.

| Decision | Ruling |
|---|---|
| Q1 Roster filters and actionable quick views | Fully approved |
| Q2 One If cut now column, plus financial impact detail | Fully approved |
| Q3 Server-priced future cut timing and planning | Fully approved |
| Q4 Unavailable and stale pricing states | Fully approved |
| Q5 Single authoritative calculation engine | Fully approved |

**Q1 filters.** Mobile's words: roster status, contract type, contract structure (loading), years remaining, contract action eligibility, position. Added:
- cut-cost range, player search, multi-select where it helps, Clear all, visible active-filter chips;
- quick views that **apply** filters, not summaries; candidates: Extension eligible, Tag eligible, Rookie option eligible, Cut cost under $5K;
- quick-view counts state whether they cover the full roster or the current filter. Unpriced players are never in a $0 count.

Bye-impact analysis moves to Game Day; bye week stays an optional roster column. **Earlier Front Office decisions stand:** position grouping, column customization, fantasy points, PPG, positional rank and other approved performance columns. The R03-4 frames omitted them for space; they are not removed. Filters and sorts stay in the address, with each device's support verified, not assumed.

**Q2 financial measures.** The table keeps one cut-cost column with its cap year and rule label. The player panel and Cap Plan show three measures:
1. **Cut penalty:** the charge for releasing him;
2. **Salary removed:** the contract salary taken off each affected cap year;
3. **Net cap impact:** the change in cap room, per cap year.

Counted salary differs from contract salary for IR and taxi; that treatment is applied. If different players' charges could land in different cap years, the header must not imply one year.

**Q3 future timing.** Investigate server pricing at: today, end of the current season, before the next FA Auction, after it, cap-year transitions, earliest penalty-free release, and natural expiry. For each: cut penalty, difference from today, cap year, salary removed, net cap impact. Investigate a selectable future date or week **in the same engine**. Verified current pricing and hypothetical future scenarios are always distinguished; future scenarios list their assumptions; none is an executable quote. Without server support, current pricing only. One shared planning component, reused by Roster & Contracts, Cap Plan, the Workbench's successor (R03-5), the contract offseason views (R03-6) and player profiles.

**Q4 states.** $0 (server-confirmed), Loading, Under review, Unavailable, Stale. Prices refresh or invalidate on contract, roster-status, calendar, rule or pricing changes. A failed calculation never becomes a free release.

**Q5 one engine.** One calculation everywhere. The Desktop fallback is removed once server coverage and parity are established. Release re-prices from fresh data, with reconfirmation if terms changed. Display, execution and ledger reconcile.

**R03-3 follow-up confirmed:**
- prevent reserved-pick transactions in UPS flows, and detect and flag native-MFL ones;
- commissioner authority over remedies;
- text and links for review requests at launch;
- cite rule section plus rulebook version and date;
- keep historical evidence classifications.

#### 12.4.2 Response: constraints, a delivery recommendation, and where I differ
1. **Net cap impact is per cap year, never one number.**
   - An in-season cut takes the player's salary off the **current** counted cap at once (MFL counts roster salaries), while the penalty lands on **next** season.
   - Bijan Robinson cut today: about $14K of 2026 salary leaves the 2026 counted cap; the 2027 cap gains a $40,971 charge but loses his $56K 2027 salary, a net 2027 gain of about $15K.
   - A single "net" figure would hide that trade-off. The panel shows each affected year.
   - The figures here are illustrative; the counting rules (IR 50%, taxi excluded) are the server's to apply.
2. **The cap-year header is accurate today.** The server decides the cap year from the cut time against the FA Auction start, not from the player, so at any moment every priced charge lands on the same year. Exempt rows carry no year. If a future rule makes the year vary by player, the year moves into the cell. Requirement 31 holds either way.
3. **Aggregate rounding.** Each cut is charged exactly; the season's sum is rounded to the nearest $1K at the FA Auction cut deadline (canon §D1). A single cut can therefore move the final charge by up to $1K more or less than its exact figure. The panel shows the exact charge plus "season total rounded later"; it never pretends to know the rounded share.
4. **"Earliest penalty-free release"** exists only where earned salary can catch the guarantee before the contract ends. Bijan Robinson's would be after Week 12 of 2027. A flat final-year contract earns out during its last season. The panel says "none before the contract ends" when that is the case.
5. **Contract expiry is not a release.** The panel's last row says the contract ends, with no charge and no action.

**Delivery recommendation (the decision Keith left open).**

| Piece | Recommendation | Why |
|---|---|---|
| Current pricing, states incl. Stale, freshness, three measures for "now", one engine, re-price at execution | **Launch requirement** | These make the existing Drop safe and truthful; R03-1 already requires them |
| End of current season (and therefore "before the next FA Auction", the same figure) | **Launch requirement** | It is the decision owners actually make in the offseason. The engine already takes a cut date; what's needed is pricing a date after the last week, inside the same league year |
| After the next FA Auction, during next season, earliest penalty-free, selectable date | **Staged enhancement**, shortly after launch, gated by the parity suite | It needs the engine to project a roll-forward (next year's salary, earned weeks, auction date). That is more change and more test surface; the owner value is real but less frequent |

**Disagreement:** none on direction. One caution: the "Stale" state needs a defined trigger. I recommend the server returns the inputs it priced against (week, roster transaction time, contract text, calendar version), and the page marks a price stale when any differ from the latest read. Otherwise "Stale" becomes a timer, which is guesswork.

#### 12.4.3 Added to dependencies and acceptance
- Launch acceptance items **26–33** (§11).
- Dependencies: parking lot **P24** (TEST ENV).
- Visual refinements: **P23**.

### 12.5 R03-5 · Legacy Roster Workbench (**fully approved 2026-12-17**, §12.5.1)
This replaces §10's R03-5.

**1. What we are deciding.** What happens to the legacy Roster Workbench: what is preserved, improved, consolidated or retired, and when it goes. The aim is to lose no analytical capability without keeping a second workspace or a second calculation.

**2. Current functionality** (code reading of `main`, 2026-12-17; nothing run).
- **Three generations:**
  - the legacy Workbench (`site/rosters/roster_workbench.js`, about 13,100 lines);
  - **Front Office v2** (`site/rosters/v2/`), the page MFL's Front Office link opens today;
  - the Desktop 2.0 Front Office under review.
- **Reaching it:** the legacy Workbench loads only with `?rwb=1` (or a page flag). No live link was found that reaches it.

| Workbench view | What it does |
|---|---|
| Contract view | Grouped by position. Length, years left, salary, AAV, TCV, original guarantee, cut cost. Taxi call-up chips |
| Cap Plan | Three year columns, a 1Y/2Y extension preview and a drop toggle. Totals: non-taxi, taxi (excluded), adjustments. **Summary**: every team's salary, 1/2/3-year counts, loaded, trade and cap adjustments, cap space, taxi, plus league totals |
| Scoring | Points, PPG, rank. Drill-down by season (points, rank, PPG, elite and dud weeks) and by week (points, rank, started, tier) |
| Bye chart | Team × week grid; impact weighted by PPG rank (heavy / medium / light) |
| Tagging | Eligible players, side, prior points, rank, tier, tag cost, plus a calc breakdown by tier |
| Controls | Position, contract type, roster status, contract option, bye impact; search; team jump with All teams; sortable columns; a season selector (last three plus Historical); session-saved preferences |
| Actions | Extension, rookie option, restructure, tag, untag: for an owner the server records a request for the commissioner. Drop, taxi promote/demote, IR activate: run in MFL under the owner's own session |
| Player panel | Stats by position (UPS / NFL scope), news; hands off to the shared player profile when present |

**Its own calculations, which Desktop 2.0 must not inherit:**
- drop-penalty fallback (older proration);
- tag price, including two projected-tier formulas that disagree with each other;
- extension prices from fixed rates;
- cap totals summed in the browser;
- loaded-suffix derivation;
- restructure checks;
- three-year columns keyed to the browser's clock year rather than the selected season.

**Stale content:**
- build stamp March 2026;
- season dates hard-coded through 2026;
- "35% penalty" wording for a retired rule;
- an unused CSV export;
- dry-run honored on some paths and not others.

**Already covered in FO v2** (code search, not tested): All teams, the league cap summary, elite/dud scoring, the bye planner, the tag breakdown, Cap Plan scenarios, cut cost from the server.

**3. Recommendation.**

| # | Recommendation | Why |
|---|---|---|
| Q1 | **Retire the Workbench as a destination. It is not rebuilt in Desktop 2.0.** Every capability gets one 2.0 home (the capability map, frame 1). Each is marked Preserve, Improve, Consolidate, Replace or Retire | It is a third copy of Front Office, with its own calculations and stale rules |
| Q2 | **Analytical homes:** scoring history → player profile Performance and Statistics (one component, one definition of elite and dud); league cap summary → Cap Plan › Compare teams, also reachable from League (R10); bye chart → Game Day (R04), with bye as a roster column (R03-4); tag breakdown → Contract Actions › Tags plus the league tag tracker (R03-2, P18); past drop explanations → Adjustments & Penalties, citing the rule in force at the time | Each analysis lives where owners already look, built on shared components (Keith's R03-4 Q3 instruction) |
| Q3 | **No calculation carries forward.** Cut cost → the server engine (R03-4). Tag price → the official frozen table (R03-2). Extension price → the server's extension options (R03-1). Cap totals → the one cap calculation (S8). Restructure rules → server validation (R03-1 B-items) | One engine per number |
| Q4 | **Retirement trigger: a written parity check against FO v2, then Keith's go.** Every Workbench function is listed, its FO v2 or 2.0 home is verified in the test league, then `?rwb=1` is removed. This does not wait for Desktop 2.0 | FO v2 already covers what the code search found. Retiring with a recorded check and Keith's go is not a silent removal, and it ends the third set of write buttons and stale rules sooner |
| Q5 | **Until then:** no new links to it, no new features, and TEST ENV assesses its live write paths before the 2027 offseason (assessment only; any change needs Keith's go) | Its write buttons still work for anyone who knows the address, using older logic |

FO v2's own retirement, when Desktop 2.0 replaces it, follows the same rule (a parity check, then Keith's go). That is recorded as a dependency here, not decided.

**4. Alternatives, limitations and trade-offs.**

| Alternative | For | Against |
|---|---|---|
| Retire only after Desktop 2.0 launches (§10's R03-5) | One retirement event | Keeps a hidden page with working writes and retired-rule text for months |
| Keep it as a "power user" view | Familiar dense tables | A second workspace and second calculations, exactly what Keith asked to avoid |
| Port it as a Desktop 2.0 "Advanced" tab | Preserves the layout | The same duplication, rebuilt |
| Retire now, without a parity check | Fastest | Could lose an unlisted function; breaks the no-silent-removal rule |

**Limitations and weaknesses:**
- The FO v2 equivalents come from a code search. The parity check is what proves them.
- A few owners may have bookmarked `?rwb=1`. On retirement the address should open Front Office with a short note, not an error.
- "Historical" scoring seasons and the weekly "Started" and "Tier" columns need confirming in the profile's Performance design (R05).

**5. Visual evidence.** R03-5 study, three frames, private (`gate1b/formal_review/R03_front_office/R03-5_workbench/`):
1. the capability map with dispositions (from code reading);
2. the league summary kept as Cap Plan › Compare teams (figures sample);
3. scoring history kept in the player profile's Performance (figures sample).

**6. Relationship to R03-6 (contract offseason).** The Workbench's Cap Plan and Tagging views fold into Cap Plan and Contract Actions, the same places R03-6 proposes for offseason work. No separate offseason workspace is needed to keep them.

**7. Dependencies.**
- A written parity list, verified in test league 25625.
- One definition of elite and dud weeks in the shared Performance component.
- Cap Plan › Compare teams on the server's cap calculation.
- The R03-4 engine.
- The R03-2 tag table.
- R03-1 shared services.
- A redirect for `?rwb=1`.

**8. Questions for Keith** (answered 2026-12-17, §12.5.1).
1. Q1: retire the Workbench as a destination, not rebuilt in 2.0, with every capability mapped?
2. Q2: these analytical homes?
3. Q3: none of its calculations carried forward?
4. Q4: retire after a parity check against FO v2 and your go, without waiting for Desktop 2.0?
5. Q5: until then, no new links or features, and TEST ENV assesses its write paths (assessment only)?

#### 12.5.1 Ruling (Keith, 2026-12-17): all five fully approved
No R03-5 design decisions remain. **Actual retirement needs a separate release authorization.**

| Decision | Ruling |
|---|---|
| Q1 Retire the Workbench as a destination | Fully approved |
| Q2 Consolidate analytics into the proposed destinations | Fully approved |
| Q3 Replace independent calculations with authoritative ones | Fully approved |
| Q4 Retire early, subject to the expanded retirement gate | Fully approved (conditional direction) |
| Q5 Freeze development; assess write paths through TEST ENV | Fully approved (assessment only) |

**Q1.** Retire the destination, not the functionality. Every working capability has a documented replacement or an explicitly approved retirement. No rebuilt Workbench inside Desktop 2.0.

**Q2: League financial comparison** (Cap Plan › Compare teams, also from League). A league financial intelligence tool, not a copy of the summary. Include or assess:
- current counted cap and room; future committed salary and future room;
- expirings; contract-length distribution; front- and back-loaded contracts;
- penalties and adjustments; taxi and IR treatment; salary-floor compliance;
- historical seasons where supported; franchise identity and logos; sorting and filtering.

Owners should see constrained franchises, flexible ones, and teams facing big offseason decisions. State whether counted cap includes adjustments; no double counting or ambiguous terms. **League-visible information only:** private scenarios, unsubmitted tag choices and private plans stay private. These are 2.0 requirements to assess, **not** prerequisites for retiring the Workbench.

**Q2: Player performance history** (shared profile and Statistics components). Include or assess:
- games played, points, PPG, positional rank;
- elite and dud weeks and percentages; weekly drill-down;
- consistency and volatility; historical scoring and eligibility context.

Establish one authoritative definition of elite and dud: fixed, position-specific or relative. Document how byes, missed games, zero-point appearances, postseason games and scoring-rule changes are treated. Coordinate with the games-played ruling and Advanced Analytics (#1759); no competing definitions. Keep the approved xFP presentation (Actual PPG, xFP PPG, Over Expectations), unavailable until xFP is approved.

**Destinations:**

| Existing functionality | Desktop 2.0 destination |
|---|---|
| Roster and contract analysis | Roster & Contracts |
| Three-year financial planning | Cap Plan |
| League financial comparison | Cap Plan / League |
| Historical scoring, elite and dud | Player Profile / Statistics |
| Bye-week analysis | Game Day |
| Tag calculations | Contract Actions / league tag tracker |
| Historical penalty explanations | Adjustments & Penalties |
| Commissioner roster management | Authorized commissioner tools |

**Exports:** the CSV export was never wired, so it is not a parity requirement. Front Office contract and league financial exports are a possible enhancement (P27), not limited to Statistics.

**Q3.** No Workbench calculation survives as a competing implementation. Before retirement its logic is preserved as reference and validation evidence. For each of the seven calculations, document:
1. legacy behavior;
2. FO v2 behavior;
3. authoritative behavior;
4. rules and historical exceptions;
5. discrepancies;
6. the correct expected result;
7. whether executed transactions may have been affected.

Agreement between two implementations is not proof. Where the legacy result is wrong, record the intentional difference. The conflicting tag-tier formulas get particular attention. Material discrepancies, including historical financial impact, go through TEST ENV.

**Q4: Mandatory retirement gate.** Parity is measured against what FO v2 does today, not future 2.0 designs. Before any retirement:
- capability-by-capability verification;
- calculations checked against league rules;
- transaction outcomes verified in TEST ENV;
- owner and commissioner permission boundaries confirmed;
- historical data and season coverage verified;
- historical and grandfathered contract exceptions accounted for;
- bookmarks, deep links and dependencies found;
- implementation and calculation evidence preserved;
- safe redirect or replacement behavior;
- rollback and post-retirement verification;
- Keith's explicit retirement authorization.

Also assess redirecting `?rwb=1` to Front Office with a note, and name any owner workflow that is materially better or only available in the Workbench. Where FO v2 lacks a working capability, recommend remediating it first or ask Keith to approve retiring it. New 2.0 enhancements don't delay retirement once parity exists. **The retirement is its own narrow maintenance release through TEST ENV, never through draft PR #1754.**

**Q5.** No new Workbench links, features or enhancements. TEST ENV assesses:
- drop, taxi, IR and contract-request paths;
- permission boundaries;
- use of authoritative calculations;
- eligibility and deadline enforcement;
- cap and roster-limit validation;
- duplicate and stale submissions;
- MFL execution and read-back;
- records and audit.

It also determines whether the hidden route bypasses protections FO v2 has. A material security or financial-integrity defect is escalated separately, without waiting for retirement. Sensitive findings stay in private channels. No new remediation session. **Assessment only.**

**R03-4 follow-up confirmed:**
- net cap impact per cap year;
- one header cap year while the server sets it universally;
- exact charges, with rounding explained;
- input-based staleness;
- fresh pricing before execution;
- staged delivery approved. Launch: current pricing, salary relief and net impact by year, stale and unavailable states, one engine, re-pricing, and end-of-season pricing (subject to validation). Later: around-the-auction, cap-year transitions, earliest penalty-free, owner-selected dates.

No client-side calculations to speed delivery.

#### 12.5.2 Response: constraints and where I differ
No disagreement. Three points for the record:
1. **Executed-transaction impact is narrower than it looks.**
   - An owner's contract requests from the Workbench were held for the commissioner, so its page prices never wrote a contract by themselves.
   - Its drops post their penalty through the server's tracker, not the page's figure.
   - The impact question is mainly whether a commissioner approved a request priced by the page. TEST ENV can check the held-request records for that.
2. **Elite and dud already have at least one definition in code.** FO v2 labels elite weeks as a z-score of 1.0 or more. The Workbench's figures come from its points-history file. The definitions must be compared, not assumed equal. The shared definition is a ruling for Keith with Advanced Analytics, not a design default.
3. **Compare teams sits on the cap calculation (S8).** "Counted cap" must say in words whether adjustments are included. I recommend two columns, "Contract salary counted" and "Adjustments", plus a total, so nothing is netted silently.

#### 12.5.3 Recorded
- Retirement gate and assessment: TEST ENV hand-over (P26).
- Visual refinements: P25.
- Export enhancement: P27.
- The frame 3 wording claiming that the parity check confirmed agreement is corrected in the private study.

### 12.6 R03-6 · Contract offseason (**fully approved 2026-12-17**, §12.6.8)
This replaces §10's R03-6. Keith asked for an experience that helps owners build a roster and make financial decisions, not a set of action buttons. All R03-6 decisions are presented together (§12.6.7).

**1. What we are deciding.** How an owner plans the offseason: expirations, extensions (veteran and rookie), rookie options, tags, restructures, releases and their timing, penalties, multi-season commitments, cap room, draft picks, the Rookie Draft, the Expired Rookie Auction, the Free Agent Auction and positional needs. Also where planning ends and real transactions begin.

**2. Current functionality** (code reading of `main`, 2026-12-17).

| Today | What it does | Limits |
|---|---|---|
| Contract Command Center (retired 2026-05-12, `site/_archived/2026-05-12/ccc/`) | Tag summary and calc breakdown, eligible and ineligible lists, finalized tags, extension and MYM and restructure summaries, a commissioner module | Retired by Keith ("We use Front Office now"). Its tag data files still feed Mobile 2.0 and the Workbench |
| FO v2 Contract Actions | MYAC, Extensions, Restructure, MYM and Tag sub-tabs, with league-wide "All teams" filters | One action at a time; no sequence or "what this changes" |
| FO v2 Cap Plan | Per-player previews (extension 1Y/2Y, drop, restructure and MYAC drafts) over three years; **one saved scenario per browser** (`localStorage`), fingerprinted so a changed contract drops out visibly; never written to MFL or the server (Keith 2026-08-01: "cap planning should be planning. ONLY") | One scenario; one device; no comparison; page-side figures; no picks, rookies or auction budget |
| Mobile 2.0 | Extend and MYM; drop pricing from the server | No planning |
| Calendar and reminders | League calendar; deadline reminders (#1750: none would send today) | Not tied to the owner's own decisions |
| Desktop 2.0 (approved so far) | Home deadline checklist; Calendar "Mine" (N6); Contract Actions with direct execution (R03-1); tags choose-then-lock (R03-2); one cut engine with a timing panel (R03-4); Compare teams (R03-5) | No place that sequences the offseason or compares plans |

**Rules that shape planning** (canon):
- Before the Free Agent Auction there is no cap ceiling and no roster limit. The $300K ceiling and 27–30 roster limits apply from the auction.
- The $260K floor must be met by the end of the auction or the contract deadline.
- Cuts before the auction are charged to the coming season.
- Tags: 1 offense plus 1 defense/ST. A tagged player can't be extended or MYM'd and enters the next auction.
- The tag and rookie-extension deadline is the Thursday before Memorial Day.
- Restructures run from the offseason to the contract deadline, at most 3.
- Extensions, MYAC and rookie options run to the September contract deadline.
- Rookie salaries go by slot ($15K at 1.01 down to $5K; $2K for rounds 3–5; $1K for round 6).

**Real example (Real Deal Creel, read 2026-12-17):**
- $129K of 2027 contract salary is committed (16 players, plus 3 taxi excluded).
- 17 contracts expire ($160K of 2026 salary).
- Its only 2027 pick is Gride's Round 1.
- No defensive back or punter is under contract for 2027, and one linebacker.

**3. Recommendation: a seasonal configuration of Front Office, not a new destination.**

| # | Recommendation | Why |
|---|---|---|
| O1 | **Cap Plan › Offseason** appears from the end of the regular season to the September contract deadline. It holds the decision timeline in deadline order, the owner's decisions with their real situation, and plans. Home's checklist and Calendar "Mine" link into it. Actions stay in Contract Actions, Roster & Contracts, Rookie Draft and Auctions | Owners get one place to think, without a second place to act or a page that sits empty for half the year. It keeps §10's "no separate page" while doing what Keith asked: planning, not buttons |
| O2 | **Decisions in order, with what each locks:** tag choices before the May deadline; rookie extensions by the same day; roll-forward; draft and Expired Rookie Auction; cuts timed against the auction; the auction; extensions, MYAC, options and restructures by September. Each step shows the deadline, the owner's affected players, and what a choice removes or uses (a tag slot, a restructure, the 4 MYM / 5 loaded / 6 three-year limits) | Shows how one decision changes the remaining options, using the server's eligibility and limits |
| O3 | **Plans:** several private plans per franchise (e.g. "Keep Lamb" vs "Reset"), each a set of hypothetical moves: tag, extend, restructure, option, cut with timing, draft-pick salary range, auction budget. **Compare plans** shows each affected season's committed salary, cap room at the auction, floor gap, players under contract and roster spots by position | Comparing alternatives is the core need. It extends the existing Cap Plan scenario, not a new engine |
| O4 | **Every number comes from the server's engines:** contract salary and the cap calculation (S8), cut pricing and timing (R03-4), official tag prices or labeled hypotheticals (R03-2), extension and restructure terms (R03-1), the rookie slot scale. A figure the server can't price shows as a range or "pending", never page math | Keith: no independent financial engine |
| O5 | **Plan → action:** a plan never submits. "Go to …" opens the real action sheet with fresh prices and eligibility (R03-1). When the move appears on MFL, the step reads Done from the real record. A plan step whose player, contract or price changed says so before anything else | Keeps hypothetical and real cleanly apart |
| O6 | **Private, owner-only plans, stored on the server for the franchise** so they work across desktop and phone. Never league-visible, never in Compare teams, feeds, Discord or exports. The commissioner does not see them (a "view as" shows that plans exist, not their content), unless Keith rules otherwise | Cross-device planning, without leaking strategy (R03-2 privacy) |
| O7 | **Roster construction facts:** players under contract next season by lineup slot (18 starters, canon §B4), roster count against the 27 minimum, picks owned, the rookie salary range for each pick, Expired Rookie Auction eligibility once known. **Facts only: no player recommendations** (P10) | Shows positional needs without the app advising which player to acquire |
| O8 | **Delivery:** launch has the timeline, decisions, the existing single-scenario Cap Plan upgraded to server figures, and plan → action. Multiple plans, comparison and server storage follow as a staged enhancement unless Keith wants them at launch | The timeline and truthful figures are the biggest gain; plan storage is new server work with its own privacy tests |

**4. Alternatives.**

| Alternative | For | Against |
|---|---|---|
| A dedicated "Offseason" destination (Gate 1A's hub) | Prominent | A second place to act; duplicates Cap Plan; empty from September to January |
| Buttons only: Contract Actions plus checklist (§10's R03-6) | Smallest | Exactly what Keith rejected: no sequencing, no comparison |
| Plans in the browser only (today) | No server work or privacy risk | One device; lost when the browser storage clears; no phone |
| A wizard that walks the owner through each step | Guided | Rigid; owners decide out of order (tags in January, cuts in July) |

**5. Limitations and weaknesses.**
- **Prices arrive late.** The 2027 tag table, draft slots and ERA eligibility aren't known in December; plans run on ranges and labeled hypotheticals for months.
- **Auction budgets are estimates by nature.** The plan can show room and floor gap, not what players will cost.
- **The "positional needs" line is thin.** Counting slots is a fact. Anything beyond that (who to target) crosses into P10 and stays out.
- **Adjustments already on next season** (charges from this season's in-season cuts, fines) must be in the totals. The study left them out as not verified.
- **Server-stored private plans are a new kind of private data.** They need privacy tests, retention rules and a delete option.
- **Dates:** the study's starred dates are calculated from canon's date rules. The league calendar is the authority.

**6. Visual evidence.** R03-6 study, four frames, private (`gate1b/formal_review/R03_front_office/R03-6_offseason/`):
1. Cap Plan › Offseason: timeline and decisions on Real Deal Creel's real contracts, picks and cut charges;
2. Compare plans: two labeled hypothetical plans on real committed salary;
3. what one choice changes (tagging Lamb), and the route to the real action;
4. roster construction for 2027 by lineup slot (real), plus acquisition preparation.

**Dependencies:**
- the server cap calculation for future seasons, including adjustments already charged (S8);
- R03-4 timing pricing (end-of-season at launch);
- the R03-2 official tag table and hypothetical labeling;
- R03-1 eligibility and limit services;
- rookie slot salaries from the draft order;
- ERA eligibility after the rookie-extension deadline;
- server-side private plan storage (O6, O8);
- the league calendar as the date authority;
- the deadline reminder decision (#1750).

#### 12.6.7 Questions for Keith (answered 2026-12-17, §12.6.8)
1. **O1 Form:** a seasonal Cap Plan › Offseason view (not a new destination), linked from Home and Calendar, with actions staying where they are?
2. **O2 Sequence:** decisions shown in deadline order with what each choice uses or locks?
3. **O3 Plans:** multiple private plans with a side-by-side comparison across seasons?
4. **O4 Figures:** server engines only; ranges or "pending" instead of page math?
5. **O5 Plan → action:** plans never submit; steps open the real action fresh and read Done from MFL?
6. **O6 Privacy and storage:** plans stored on the server, owner-only across devices; hidden from the commissioner (content) and the league? Or browser-only?
7. **O7 Roster construction:** facts by lineup slot, picks and rookie salary ranges, with no player recommendations?
8. **O8 Delivery:** timeline, decisions, server figures and plan → action at launch; multiple plans, comparison and server storage staged? Or all at launch?

#### 12.6.8 Ruling (Keith, 2026-12-17): all eight fully approved, with ChatGPT's modifications
| Decision | Ruling |
|---|---|
| O1 Form | Approved: Cap Plan › Offseason, **open all year**, more prominent in offseason phases; no new destination, engine or transaction interface |
| O2 Sequence | Approved: a personalized, date-ordered, dependency-aware guide. It includes countdowns; completed, upcoming, blocked and overdue states; consequences; and links. Dates are labeled official, calculated, provisional or not configured |
| O3 Plans | Approved: **multiple plans and comparison at launch**. Create, rename, duplicate, edit and delete; an unchanged-roster baseline; change detection; reconciliation |
| O4 Figures | Approved: shared engines. **Owners supply assumptions** (auction salaries, unpublished tag prices); the engine calculates the consequences; official and hypothetical figures stay distinct; unknown is never zero; no partially reconciled position is shown as an available budget |
| O5 Plan → action | Approved: planning is separate from execution. Fresh pricing on opening; R03-1 direct execution; no routine commissioner approval; hypothetical choices are distinct from recorded but unlocked tags; approved outcome definitions; completion only on a verified outcome |
| O6 Privacy and storage | Approved: **browser-local multiple plans at launch**. Server storage and sync are staged, under the commissioner ruling below |
| O7 Roster construction | Approved, expanded (acceptance 41). Coordinate with Advanced Analytics and xFP |
| O8 Delivery | Approved: launch and staged lists as in acceptance 34–43. Multiple plans and comparison are not deferred because server storage is |

**Commissioner ruling: private plans and commissioner access (Keith, 2026-12-17).** If plans are ever stored on the server:
- **Default:** the commissioner cannot see another franchise's private plans through normal commissioner functions. This covers hypothetical decisions, planned tags, extensions and cuts, auction budgets, acquisition targets, alternative scenarios, assumptions and notes. Being commissioner grants no access.
- **Exceptional access**, if technically necessary, needs:
  - explicit authorization and a documented reason;
  - an auditable record of who, when, why and what;
  - an owner-visible flag or notification;
  - protection against the accessing administrator altering or deleting the audit record;
  - coverage of privileged paths, including direct database and infrastructure access where feasible;
  - disclosure of any path that can't be reliably monitored.

  It must never become a convenient way to inspect a rival's strategy.
- **Published commitment:** a privacy statement in the workspace and in Rules & Help covering:
  - who can access plans;
  - the controls that prevent commissioner access;
  - exceptional circumstances;
  - how owners are notified;
  - how to delete plans;
  - the limits of the protections.

  No claim the architecture can't substantiate.
- **Before server storage is approved:** present access controls, audit architecture, notification and verification tests for review. Coordinate with TEST ENV and the security workstream; no new security implementation session.

**Visual refinements** go to the whole-product consistency review (P29). The views should answer:
- What team do I have?
- What production am I keeping or losing?
- What team can I afford?
- What must I decide?
- How do alternatives change my position?

Financial comparison and roster construction work together, not as separate tables.

#### 12.6.9 Response: conflicts, feasibility limits and data corrections
1. **The commissioner also runs the infrastructure, so an audit alone can't meet the ruling.**
   - Keith is both commissioner and the owner of the Cloudflare account, the database and the deploy pipeline. Anyone with that access can read server-stored data directly and could change or delete an audit kept in the same account.
   - Recommendation for the server-storage proposal: **encrypt plans in the owner's browser before storage**, with a key only the owner holds. The server then stores data nobody else can read, so exceptional access is impossible rather than merely audited.
   - Trade-offs: a lost key or passphrase means lost plans, with no recovery, and moving to a second device needs a key-transfer step.
   - Any audit that remains should be written somewhere the administrator can't silently edit, such as a notification sent to the owner at the time of access.
2. **One limit can't be engineered away, so the statement must say so.**
   - Whoever deploys the site could ship code that reads plans inside the browser. That applies to browser-local plans too.
   - The mitigation is that the code is public and changes are reviewed, not a technical lock.
   - The published statement must say this plainly, under "no claims the architecture can't substantiate".
3. **Rule question: does the $260K floor count penalties and adjustments?** Canon (§F RULE 1, §6.A2) speaks of committed salary and says IR relief lowers it, but it is silent on cut penalties and other adjustments.
   - The R03-6 study's "gap to the floor" counted the $38,500 charge, so it assumed they do.
   - This is a league-rule ruling for Keith, recorded in canon through TEST ENV (P31).
   - Until it is ruled, the floor gap shows as "rule pending", or both ways, labeled.
4. **17 vs 18 expiring.** Live MFL, Dec 17, shows **17**, all on the active roster.
   - Real Deal Creel's 36 players = 17 expiring + 12 active multi-year + 4 IR (multi-year) + 3 taxi.
   - The 18 is sample header text ("Ending with 2026: 18 contracts") from the January-dated R03-2 frames. That header is retired.
5. **Roster minimum, taxi and IR.**
   - IR players count toward neither the 27 minimum nor the maximum.
   - Taxi players are outside the cap and the active count.
   - The 27 minimum applies from the close of the auction.
   - "Players under contract" in plan comparisons must therefore separate active-eligible players from those on IR or taxi. Real Deal Creel's four IR players hold 2027 contracts, but their 2027 status is unknown.
6. **Cut timing (checked in code).** The server charges a drop made before the FA Auction start to that league year, and a drop made from the start onward to the next. From now (after the 2026 auction) until the 2027 auction starts, every cut charges 2027. A cut after the 2027 auction start charges 2028. The guide shows that boundary as a dated step.
7. **Auction "room" is not a budget.** $300K minus committed salary ignores:
   - the minimum spend to fill roster spots (at least $1K each to reach 27);
   - adjustments not yet reconciled;
   - in-season headroom.

   The comparison shows room, the minimum fill cost and the floor gap separately, labeled provisional until reconciled.
8. **Production measures need one definition.**
   - Prior-season points, PPG and ranks follow the games-played ruling (MFL score weeks).
   - "Retained and lost production" needs a basis (which season; regular season or not), set with Advanced Analytics (#1759).
   - xFP figures stay unavailable until xFP is approved (#1758).
9. **Design approval is not implementation verification.** Every R03-6 item is approved as a design requirement only. None is implemented, tested, previewed or released.

#### 12.6.10 Recorded
- Acceptance 34–43.
- P28 dependencies, P29 visual refinements, P30 server-storage privacy gate, P31 the floor rule question.
- Routing note to TEST ENV (`r036_offseason_routing_2026-12-17.md`, private). It covers TEST ENV, the security workstream, Advanced Analytics and xFP.

### 12.7 R03-7 · Front Office visual direction (**fully approved 2026-12-17**, §12.7.1)
This replaces §10's R03-7. Not a new design cycle: it fixes one visual language for Front Office from the 35 R03 frames, and corrects the inconsistencies those frames show.

**1. What we are deciding.** Whether the approved Front Office frames are the working visual foundation, and which shared rules make every tab look and read the same. Final visual approval stays with the whole-product consistency review (P5).

**2. Evidence: inconsistencies across the 35 R03 frames** (contact sheet, private).

| Found | Where | Fix |
|---|---|---|
| Active roster "30 of 30" vs "29" | R03-1/R03-2 frames vs R03-4 onward | Live is 29 active of 30, IR 4, taxi 3. One header contract |
| "2027 … $171K room" shown as final | Every R03 header | Room is provisional until 2027 adjustments are reconciled (R03-6 O4) |
| "Ending with 2026: 18 contracts" | R03-2 January header | Live is 17. Retire the alternative header |
| $K in some frames, exact dollars in others | R03-4, R03-6 | One money rule (V3) |
| Labels: Actual / Calculated / Sample / Hypothetical / Not verified / Warning used ad hoc | R03-3 to R03-6 | One vocabulary with fixed shapes (V4) |
| "My requests" sub-tab | FO-4, FO-N1 | Obsolete after R03-1 direct execution (V5) |
| High Contrast used for some frames only | R03-2 to R03-6 | Every surface is complete in all three themes (V6) |

**3. Recommendations.**

| # | Recommendation |
|---|---|
| V1 | Accept the R03 frames, with these corrections, as the **working visual foundation** for Front Office. Final approval in P5. One as-of date per frame (R02-5 E) |
| V2 | **One header strip** on every Front Office tab: this season (counted, room), next season (contract salary, room labeled provisional until reconciled), roster (active of limit, IR, taxi), floor. No alternative headers by season phase |
| V3 | **Money:** $K for contract salaries, totals and room. Exact dollars for charges and anything executable, never rounded into $K. Ranges for planning, labeled. "—" with a reason for unknown, never $0 |
| V4 | **One provenance vocabulary:** Actual, Calculated, Hypothetical, Provisional, Not verified, each with a fixed color and shape that also works without color. Dates: Official, Calculated, Provisional, Not configured. Cell states as R03-4. "Sample" exists only in studies |
| V5 | **Contract Actions sub-tabs:** Overview, Extend, Tags, Restructure, MYAC, Rookie options. No "My requests": in-progress outcomes show in Overview, and the record is Activity & History |
| V6 | **Layout and themes:** Comfortable density by default with a Compact option; action sheets at the side; modals only to confirm; a franchise badge until the Identity Project (#1761) decides; Dark, Light and High Contrast each complete for every surface |

**4. Alternatives.** A full polish pass now (rejected by Keith's "no new comprehensive design cycle"); leaving the rules to P5 (risks P5 re-litigating six areas at once).

**5. Limitations.**
- The rules are shown on a sample panel, not applied to all 35 frames. Re-shooting them is P5 work.
- Colorblind safety and contrast ratios have not been measured.
- No phone or real-browser check (Desktop 2.0 is desktop-first).

**6. Visual evidence** (private, `R03-7_visual/`):
- a contact sheet of the 35 frames;
- the visual-language panel in Dark, Light and High Contrast.

**7. Questions for Keith** (answered 2026-12-17, §12.7.1):
1. V1 working foundation?
2. V2 one header strip?
3. V3 money rule?
4. V4 provenance vocabulary?
5. V5 sub-tabs without "My requests"?
6. V6 layout and themes?

#### 12.7.1 Ruling (Keith, 2026-12-17): all six fully approved
These include ChatGPT's refinements and the qualifications in my reply.

| Decision | Ruling |
|---|---|
| V1 Visual foundation | Approved, with all recorded corrections. No new comprehensive cycle. Information-dense; the Identity Studio's franchise identities come in when approved. Final approval in P5 |
| V2 Header | Approved: one structure that adapts to season and phase; reconciliation reachable; salary, commitments and room distinct; provisional labeling; identity without losing workspace; nothing stale carried across phases |
| V3 Money | Approved: abbreviated summaries, exact executable and detail amounts; unrounded except where a rule rounds, with that rounding shown separately; never zero for unknown |
| V4 Labels | Approved: provenance separate from status; no unnecessary badges; never color alone |
| V5 Contract Actions tabs | Approved: "My requests" removed, all visibility kept (acceptance 47); no routine commissioner approval |
| V6 Layout and themes | Approved, with the requirements in acceptance 48–49 |

**P31, the salary floor: parked.** No rule change is approved, and current calculation behavior is preserved. P31 keeps five questions together:
1. cut penalties;
2. retained trade salary and other adjustments;
3. IR at full or reduced value toward reaching the floor;
4. when the floor must be met, and whether touching it once is enough;
5. enforcement and consequences.

The evidence is preserved, and approximate snapshots are not compliance findings. Any future change needs its own ruling and never changes past results. Routed through TEST ENV.

**Privacy architecture: carried forward.** All R03-6 requirements stand. Owner-key client-side encryption is the preferred direction to **investigate**, not an approved implementation. Release fingerprints are transparency, not proof. The privacy statement is mandatory before any server storage. Browser-local planning remains the launch direction.

**Cut-timing gap: recorded (P32).**
- **Rule:** the first window ends at Roster Lock (the Wednesday before the auction), and the next window starts at the auction start, so the days in between aren't covered.
- **Current server behavior:** `_dropPenaltyCapSeason` uses the auction start as the boundary, so it charges that gap to the current season.
- The wording is reconciled through TEST ENV. The financial engine is unchanged.
- Still open: verifying which season a January drop before the roll-forward is recorded under.

#### 12.7.2 Gate 1A capabilities assigned to Front Office: dispositions
Every Front Office row from the cross-check ([01_GATE1A_CROSSCHECK.md](01_GATE1A_CROSSCHECK.md)) now has an approved disposition or an explicit tracker.

| Row | Capability | Disposition |
|---|---|---|
| B8 | Game Day taxi tab | Consolidated into the Front Office promotion sheet (ruled 2026-12-16) |
| B10d | Owner "my violations" | **Approved:** Adjustments & Penalties, league rulings (R03-3) |
| B11 | Forfeited picks | **Approved:** Draft Picks obligations (R03-3) |
| B12 | Rosters, filters, column sets | **Approved:** R03-4 filters and quick views |
| B13 | Player slide-over | Shared profile, tracked in **R05 Players** |
| B14 | Cap Planning | **Approved:** Cap Plan and Offseason (R03-6) |
| B15–B18, B20 | Extensions, MYM, MYAC, restructures, rookie option | **Approved:** direct execution (R03-1) |
| B19 | Tag / untag | **Approved:** choose-then-lock (R03-2) |
| B21 | Salary Adjustments ledger | **Approved:** Adjustments & Penalties (R03-3). The "Player Unknown" fix is tracked (P22, #1502) |
| B22 | Contract log and audit | **Approved:** Activity & History and receipts (R03-1, R03-7 V5) |
| B23 | Drop with penalty preview | **Approved:** one engine and the timing panel (R03-4) |
| B24 | Bye planner | **Moved to R04 Game Day** (Keith, 2026-12-17) |
| B25 | Glossary, rookie scale | Rules & Help, tracked in **R11** |
| B26 | Legacy Roster Workbench | **Approved:** retirement strategy (R03-5). Retirement is a separate release (P26) |
| B47g | Held requests | Commissioner tools. Owner visibility approved (R03-7 V5) |
| X8 | "Open in Trade Hub" | Market, tracked in **R06** |
| X16 | Future draft picks | **Approved:** Draft Picks (R03-3) |
| X27 | Expiring rookies vs ERA | **Approved:** offseason decision guide (R03-6 O2) |
| X33 | Workbench By Week / By Season | **Approved:** profile and Statistics (R03-5 Q2) |
| X36 | Mobile Team › Performance (starter scoring by position) | **Moved to R04 Game Day** (Keith, 2026-12-17) |
| X37 | Mobile Team › Contracts | **Approved:** R03-4 (Mobile has a single "If cut now" figure, not one per season) |
| X49 | CCC tag tracking | **Approved:** league tag tracker (R03-2) |
| Ambiguous | Filters unnamed; "If cut now" per season; Workbench retirement; offseason hub | **Resolved:** R03-4, R03-4, R03-5, R03-6 |

#### 12.7.3 Front Office review: closed (2026-12-17)
All seven decision groups (R03-1 to R03-7) are approved as **design requirements**. Launch acceptance items are 1–49.
- **Carried to the whole-product consistency review (P5):** P25, P29 and R03-7 refinements (P33).
- **Operational dependencies with TEST ENV:** P22, P24, P26, P28, P30, P31, P32.

Nothing is implemented, verified, previewed or released. Settled Front Office decisions reopen only on new material evidence.

#### 12.7.4 FV1 final visual clarifications (Keith, 2026-12-18; recorded in P5 §A.10c)
- **FV1-Q1, outcome terminology:**
  - Applied: the exact transaction is confirmed in MFL.
  - Not confirmed: the outcome is still uncertain.
  - Not changed: it is confirmed that no change occurred.
  - Held for commissioner: an explicitly authorized commissioner exception only.
  - Declined: the commissioner rejected an authorized exception.
  - Ordinary owner actions refused by the server are never presented as commissioner decisions. An unconfirmed action may raise a commissioner reconciliation alert, but it never becomes an approval request. Duplicate-submission protection and reconciliation safeguards are preserved.
- **FV1-Q2, If cut now:**
  - Visible by default in the standard roster view; owners can hide it, and the preference is kept.
  - Included in the relevant financial quick views.
  - Names the affected cap year and uses server pricing.
  - Detailed future-cut timing and the net impact stay in the player panel.
  - Unavailable pricing is never shown as $0.
- **FV1-Q3, results and history:**
  - Contract Actions shows the immediate result of an owner action.
  - Activity & History keeps the durable record: exact terms, date, confirmation status and reason.
  - Pending and unconfirmed outcomes stay easy to reach.
  - Unlocked tag choices stay private.
  - My requests is never recreated under another name.

# Formal review R03 · Front Office

**Stage:** prepared for formal commissioner review, 2026-12-17. This is a design package only; nothing in it is approved, implemented or released. Gate 1B is not approved. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized.

**No routing, hold or containment behavior changes because of this document.** D3 (§10, R03-1) is a design direction; any route change needs its own evidence and an explicit go.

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
| Decide on a tag | Contract Actions › Tags → candidates with server price → submit (goes to the commissioner) |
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
| Extension, MYM, MYAC, restructure, tag, rookie option | One action sheet each; Contract Actions | Improved; routing per D3 (R03-1) |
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
| D3 evidence checklist (11 items, 02 §12.5) | Desktop extension routing |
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
5. Each action's routing in the design matches the adopted D3 table. No silent conversion.
6. Commissioner "view as" has no owner action buttons. Commissioner actions require a reason.
7. One as-of date per frame.

**Implementation acceptance** (cannot pass from static studies):
1. The 11-item D3 evidence checklist, proven in the test league (25625), with no live-league testing.
2. Server prices, eligibility and cut cost match the Mobile 2.0 and MFL outcomes for the same player.
3. The reconciliation footer equals MFL's official cap for every franchise.
4. Duplicate protection: a resend never applies a contract twice.
5. Real Safari and Chrome at 1024, 1280 and 1440 px, comfortable and compact.
6. Pilot owners complete the extension, tag and drop journeys unaided.

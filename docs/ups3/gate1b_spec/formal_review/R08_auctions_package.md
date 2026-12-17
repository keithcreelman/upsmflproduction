# R08 · Auctions (Free Agent Auction and Expired Rookie Auction): formal review package

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** Gate 1C, Gate 2, implementation, merging, deployment, calendar publication and canon edits are not authorized. PR #1754 stays unmerged.

**Process (Keith, 2026-12-17).** Decisions are taken **one at a time, in order** (AU1 → AU12). Each is answered "Fully approve", "Partially approve" (with comments), "Discuss further", or "Defer / parking lot". Each ruling is recorded before the next decision is presented.

**ChatGPT's assessment.** I do not have ChatGPT's review. Each decision carries a slot for it. When Keith supplies it, I reconcile it, and challenge it where the evidence differs, before he rules.

## 0. Settled: preserved, not reopened
| Source | Settled item |
|---|---|
| R01 N1 | Nine destinations. **Auctions** holds the Free Agent Auction (FAA) and the Expired Rookie Auction (ERA), with distinct rules, workflows and windows. Names and order are fixed all year |
| R01 N4 | Auction history is reachable from the event page **and** from League › History, with one underlying view |
| R01 C8 | Commissioner access: a utility-bar entry plus a "Commissioner" link inside each seasonal page during its event |
| AR08 §8 | **Conflict 1:** the ERA calendar is seven separate events (Option C). Nominations open Memorial Day Monday 6 AM ET; retention ends at the **FAA close** |
| AR08 §8 | **Original franchises may** nominate, bid on and reacquire their own expired rookies, on equal terms |
| AR08 §8 | **Defects D1–D8** are transferred to TEST ENV. The D2/D3 retention requirement: separate ERA lots from FAA lots, and never lift retention on missing data or a database error |
| AR08 §10 | **Conflict 2:** the FAA is defined by its anchors and by actual lot resolution. Twelve days is the anticipated window, not a cutoff. No hardcoded offsets |
| AR08 §10 | **Conflict 3:** 2 nominations per **ET calendar day** (Keith 2026-07-14). The "24-hour" lines in canon are cleanup |
| AR08 §12 | **Conflict 4:** the FAA final-day nomination ceiling waiver is confirmed. D1 no longer depends on a decision |
| AR08 §10 | **FAA refinements:** seven separate financial lines, and the 27-player figure is the rule while 35 is an optional scenario. Missing or stale salary never raises available funds. The decision-support direction. The eight live behaviors. Proxy maximums stay private. No automatic retry of an uncertain money transaction. Compliance in three groups (verified / potential / unresolved), with no invented fines |
| AR08 §12 | **ERA refinements:** event identification; pool scouting columns; calendar states (actual / configured / calculated); results keep the acquisition price |
| R03, P15, P31, P32 | Cap-ceiling enforcement period (P15), salary-floor reconciliation (P31) and cut timing (P32) are **parked** and not raised here |
| Canon §B (Keith 2026-08-18) | IR players don't count toward the 27 minimum. Any code that disagrees is a defect, not a decision |
| R07 P10 | **Facts yes, management advice no.** This applies to every auction notification and to any owner-facing valuation |
| R06 ST5 | No valuation composite and no new valuation engine. Contracts come from Front Office services |

## 1. Today (verified on `main` and in AR08 §3–§4 and §12)
| Area | FAA | ERA |
|---|---|---|
| Desktop | Auction Hub: Summary, Players, Lots, History, Tracker. Bids in-app when signed in. **Nominations go to MFL's page (O=43)**, with a client-only limit counted from D1 (up to 5 minutes of lag) that ignores the final-day and closed phases | ERA tab: pool, lots, tracker. Nominations and bids go to MFL's page |
| Phone | In-app bids and nominations using the server's nomination status | In-app bids and nominations (behind flags), cadence, history |
| Mobile 2.0 | Home tiles reach Events (FAA, ERA) | Same |
| Server checks | Roster full, position locked, over the max bid, nomination quota or phase. Not checked: cut-then-rebid (D4), cap floor, legal lineup at close | Pool snapshot gate and the nomination window. **Roster, position and money checks are skipped for ERA.** The live view returns no budget rows. The $1K minimum on the server is unverified |
| Contracts | A guarded finalizer writes 1-year `Vet-FAA`, or `Rookie-FAA` for NFL rookies (behind a flag, default off). MYAC conversion by the September deadline | Guarded finalizer writes 1-year `Vet-ERA`. No audit record |
| Results and history | MFL completed auctions; D1 lots and bids; a hand-loaded 2012+ table. Owners see the current season only | D1 lots; the legacy history file is broken (D8) |
| Commissioner | About 20 admin routes, 6 flags, a 5-minute poll with a stall alarm, a fallback job, manual steps | Auto-drop, pool snapshot, finalize, retention override, hourly drop sweep |
| Valuation | Commissioner-only tools (Gate 1A B34: "owner display still unruled") | none |

## 2. Decision inventory
| # | Decision | Type | Recommendation (short) |
|---|---|---|---|
| AU1 | Auctions structure and event identification | Design | One Auctions destination with an event switcher (FAA · ERA), shared tabs Prepare · Room · Results · History, and an off-season state |
| AU2 | Native desktop nomination and bidding | Design + launch class | In-app for both events, **mandatory for the full launch** (as MK2). MFL's page stays as a contingency link |
| AU3 | One max-bid figure (decision D6) | Design | Show only the server's enforced figure, defined "after this player" |
| AU4 | Preparation and decision support; owner valuation (B34) | Design + P10 | Facts and the owner's own plan only. Valuation stays commissioner-only. Comparables and prior prices wait on #1632 |
| AU5 | League nomination tracker (unplaced Gate 1A row) | Design | A public, factual league tracker in the Room: nominations today per team, phase, lots open |
| AU6 | Auction notifications under P10 | Design + P10 delivery | Personal factual notices (outbid, won, lot about to lock). Existing Discord narration kept. No advice |
| AU7 | Results and the post-win contract journey | Design | Each win shows its 1-year contract and the MYAC deadline, linked into Front Office. Coverage disclosed |
| AU8 | Commissioner auction workspace | Design + launch class | Inside Auctions through the C8 link; existing routes only; mandatory for launch |
| AU9 | Cut-then-rebid enforcement | **League rule** | The 2026-05-18 machine rule governs, and the server blocks. "Commissioner-enforced" is stale |
| AU10 | Auction Cut Deadline (Roster Lock) and cutdown day | **League rule** | Define it as a configured calendar milestone, or defer to P32 |
| AU11 | ERA financial and roster restrictions | **League rule** | Apply the existing offseason rule (no UPS ceiling, roster limit or reserve). Investigate MFL's configured cap in May |
| AU12 | ERA bidding mechanics (increment; lock reset) | **League rule** | $1K increments. Lock reset defined by MFL's actual behavior (to verify) |

After AU12: the Desktop/Mobile capability matrix and a proposed acceptance register (**P51**).

## 3. Decisions in detail

### AU1 · Auctions structure and event identification (design)
- **Current:** the desktop Auction Hub has Summary, Players, Lots, History and Tracker, with ERA as a tab. In the ERA study, the navigation highlighted "Free Agent Auction" (AR08 §12).
- **Recommendation:**
  - **Header:** one destination, **Auctions**, with a prominent event switcher: **Free Agent Auction · Expired Rookie Auction**. It defaults to the active or next event, and the event name and its phase show in the header.
  - **Shared tabs:** **Prepare · Room · Results · History.** Comparables sit inside History, staged.
  - **Commissioner:** a link, commissioner only (C8).
  - **Event-specific rules:** shared components, but each event shows its own rules: nominations 2 per ET day vs 1 per 12-hour window; locks 24 h vs 36 h; the 27-player reserve vs none; fines vs no fines.
  - **Off-season:** History is open all year; Prepare shows the next event's configured milestones, or "not yet configured"; the Room says "No auction is running".
- **Why:** this implements N1 and N4, and fixes the ERA identification issue recorded in AR08 §12.
- **ChatGPT:** *not yet provided.*
- **Risks:**
  - FAA and ERA can run in the same season while ERA retention is active: ERA lots resolve in late May, and retention lasts until the FAA closes. The switcher must never let one event's rules leak into the other.
  - The 2027 calendar isn't configured yet (#1750), so Prepare shows "not yet configured".
- **Ruling needed:** approve the structure, tab names and event switcher.

### AU2 · Native desktop nomination and bidding (design + launch class)
- **Current:**
  - **Desktop:** bids in-app; **nominations go to MFL's page**, with a lagging client-only limit that ignores phases.
  - **Phone:** in-app for both.
  - **ERA:** no money or roster checks on the server.
- **Recommendation:**
  - **In-app:** nominate and bid in the Room for both events, through the existing auction routes (as the phone does), using the server's phase and quota.
  - **Launch class:** **mandatory for the full launch**, following the MK2 standard.
  - **Contingency:** MFL's page stays a link. Owners can always reach it, and MFL never blocks over-nomination.
  - **If unsafe at launch:** the blockers come back to Keith for a limited-launch ruling.
- **Prerequisites (launch blockers; TEST ENV):**
  - D1 (final-day fine);
  - D2 and D3 (retention);
  - D4 (cut-then-rebid; see AU9);
  - an ERA $1K minimum check on the server (unverified);
  - **bid retry safety** (there is no idempotency key; a retry after a timeout is unverified);
  - the FAA finalizer arming procedure.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** in-app nomination and bidding, mandatory for the full launch?

### AU3 · One max-bid figure, D6 (design)
- **Current:**
  - The budget table shows "before this player"; the bid sheet and server use "after this player".
  - The viewer's funds on display come from MFL's page, not the server's check, so the gap can exceed $1K (its size wasn't measured).
- **Recommendation:**
  - **One figure:** show the server's enforced number only: "The most you can bid on this player now", meaning available money minus $1K for each roster spot still owed **after** this player, toward the 27.
  - **One source:** the budget table and the bid sheet use the same figure.
  - **Planning scenario:** the 35-player figure stays an optional, labeled scenario.
  - **Unconfirmable inputs:** if any input can't be confirmed, show "can't confirm" and refuse the bid (AR08 §10.2).
- **Dependency:** D6 reconciliation in the backend.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve the single figure and the "after this player" definition.

### AU4 · Preparation, decision support and owner valuation (design + P10)
- **Current:**
  - Owners have budgets, needs and the free-agent pool with ADP rank and PPG.
  - Valuation reports are **commissioner-only** (B34; owner display unruled).
  - Comparables are "not ready": their sources (#1632, #1386, #1387) are unmerged.
- **Recommendation:**
  - **Launch (facts):**
    - the AR08 §10.1 financial lines;
    - remaining talent by position;
    - roster composition and lineup needs;
    - leading bids, upcoming expirations, spending by position;
    - watchlist targets;
    - nomination obligations.
  - **Private plan:** targets and notes, browser-local, franchise-isolated.
  - **Staged:** prior-auction prices and comparables, once #1632 is approved.
  - **Valuation:** **B34 stays commissioner-only.** Showing an owner "this player is worth $X" would be a recommended bid, which P10 doesn't approve. Factual prior prices (what similar players actually sold for) are allowed once the source is approved.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve the launch scope, the staging, and B34 staying commissioner-only.

### AU5 · League nomination tracker (design)
- **Current:** the desktop Tracker shows every team's "X/2 nominations". Gate 1A left the owner-facing league view **unplaced**.
- **Recommendation:**
  - **Placement:** a league tracker panel in the Room.
  - **Contents:** each team's nominations today against its quota (FAA) or window (ERA), the phase, and the open lots. Nominations are public on MFL.
  - **Not shown:** compliance verdicts, which stay in the commissioner workspace, three-grouped, and are only final once the day closes.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** place it in the Room as described?

### AU6 · Auction notifications under P10 (design + delivery)
- **Current:** outbid is detected after a re-read. Discord narrates lots. The commissioner gets private alerts for over-nomination and stalls.
- **Recommendation:**
  - **Personal factual notices:** you were outbid, you won, a lot you lead or bid on locks within N hours, your nominations remaining today.
  - **Discord:** the existing narration is kept.
  - **Not allowed:** "you should bid on…", suggested amounts, or flagging a player as a bargain.
  - **Settings:** channels and defaults go in Settings › Notifications (AR10 §3). If a default changes competitive expectations, it returns for a ruling (P10).
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve the notice set and the boundary.

### AU7 · Results and the post-win contract journey (design)
- **Current:**
  - Contracts are written by guarded finalizers (`Vet-FAA` / `Rookie-FAA` / `Vet-ERA`).
  - Owners see only the current season's feed.
  - ERA history is broken (D8).
- **Recommendation:**
  - **Each win shows:** the winning bid (the historical acquisition price, never replaced), the 1-year contract written, and "Convert to multi-year by <September deadline>", linking to the Front Office MYAC sheet.
  - **ERA wins also show:** "Retained until the FA Auction closes", and no pre-trade extension while MYAC is open.
  - **Results and History** read one approved results route (#1632), with season coverage disclosed and nothing reconstructed silently.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve.

### AU8 · Commissioner auction workspace (design + launch class)
- **Current:** about 20 admin routes and 6 flags, plus manual steps and a fallback job.
- **Recommendation:**
  - **Placement:** Auctions › Commissioner (the C8 link).
  - **Contents:**
    - flags and poll health (stall alarm);
    - a finalize dry run, then finalize;
    - compliance in three groups;
    - fine voids;
    - retention overrides with audit;
    - the ERA deadline-night checklist (drop, pool, verify, open);
    - the calendar milestones.
  - **Rules:** existing routes only. **Mandatory for launch.**
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve the scope and placement.

### AU9 · Cut-then-rebid enforcement (league rule)
- **Canon conflict:**
  - Line 166: "Commissioner-enforced (NOT MFL-enforced)".
  - Line 171 (Keith 2026-05-18): a **machine-enforceable rule**. Block the owner when the cut is this season, AND the cut contract still had years remaining, AND it happened before the FA Auction Cut Deadline, AND it wasn't a Tag.
  - **Code:** not enforced anywhere (D4). The read-only block list isn't used.
- **Recommendation:** the 2026-05-18 rule governs, and the server refuses the nomination or bid with the reason. Line 166 is stale. The tag exception and the pre-auction reset are kept. The commissioner can override, with an audit record.
- **Dependency:** the Cut Deadline date (AU10 / P32).
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** confirm server enforcement under the 05-18 rule.

### AU10 · Auction Cut Deadline (Roster Lock) and cutdown day (league rule)
- **Canon:**
  - Line 165: Roster Lock is "historically 3 days before auction". Keith's note: probably collapse it into "no cuts during auction".
  - Line 170: a "cutdown day" 2 days before the auction is the "future direction".
  - Line 1361: "Auction Cut Deadline (Roster Lock): still 3 days before auction start (Wed before the Saturday start). Open: Keith plans to verify".
  - **P32** (parked): the server uses the auction start where canon uses Roster Lock.
  - The Amari Cooper Rule (2026-07-21) allows cap-free cuts of retired players during the auction. It's an exception, not a conflict.
- **Recommendation:** the Auction Cut Deadline is a **configured calendar milestone**, defaulting to the Wednesday before the Saturday start. It is the boundary for both cut-then-rebid (AU9) and cut-penalty timing (P32). The cutdown day is an operational readiness check, not a league rule.
- **Alternative:** **defer to P32**, which is already parked.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** approve, or defer to P32.

### AU11 · ERA financial and roster restrictions (league rule)
- **Current:**
  - The server skips money and roster checks for ERA; the live view has no budgets.
  - Canon §6.A1: no cap ceiling before the FAA starts.
  - R03 recorded no cap ceiling and no roster limit before the FAA.
  - Whether MFL's configured salary cap blocks ERA bids in May is **unverified**. If it does, that contradicts canon.
- **Recommendation:**
  - Apply the existing offseason rule: **no UPS cap ceiling, roster limit or 27-player reserve during ERA**.
  - Show the money as planning information: committed salary, ERA leading bids, and what will carry into the FAA. Forced retention makes ERA wins a fixed FAA commitment.
  - TEST ENV verifies MFL's cap behavior in May.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** confirm the offseason rule applies to ERA.

### AU12 · ERA bidding mechanics (league rule)
- **Canon:**
  - The increment after the $1K opening bid isn't stated. The FAA's increment is "$1K (always)".
  - Lock: "36-hour, resets on new high bid". AR08 lists "new high bid" vs "change in high bidder" as ambiguous: under proxy bidding, an owner raising their own maximum may or may not reset the lock.
- **Recommendation:**
  - **$1K increments**, the same as the FAA.
  - **Lock reset:** canon states MFL's actual behavior, which TEST ENV verifies on the test league. The UPS display follows MFL and never claims a different lock time.
- **ChatGPT:** *not yet provided.*
- **Ruling needed:** confirm the $1K increment, and the lock defined by MFL's verified behavior.

## 4. Separation of work
| Category | Items |
|---|---|
| **Design decisions** | AU1–AU8 |
| **League-rule decisions** | AU9–AU12 |
| **Canon cleanups** (no decision; TEST ENV, canon owner) | Conflict 1–3 lines (191, 193, 1349–1354, 1406; 1418, 1475; "~1 week", "7-day minimum", "Sat-start + 12 days"); line 166; line 1111 ("nothing books an offense"); add `Rookie-FAA` (practice since 2025, corrected 2026-08-03); line 212 vs the ERA MYAC note (September deadline governs); IR not toward 27 (ruled 08-18) vs code; the Amari Cooper exception next to "no cuts" |
| **Implementation dependencies** | The #1632 results route; #1386 and #1387 comparables; D6 reconciliation; the ERA budget rows (if AU11 calls for planning figures); calendar configuration (#1750) |
| **Launch blockers** (TEST ENV) | D1, D2, D3, D4, desktop nomination off MFL's page, the ERA $1K server check, bid retry safety, finalizer arming and audit (FAA flag; ERA has no audit record), the ERA admin drop route ignoring its switch and retention (unverified) |
| **Other workstreams** | Advanced Analytics (#1759): comparables and auction ROI, the 2026 ERA findings. Historical data: 2012+ results coverage, the replay's unrecovered salaries. R09: the Rookie Draft (separate) |

# R08 · Auctions (Free Agent Auction and Expired Rookie Auction): formal review package (**fully approved and CLOSED as a design review 2026-12-17**, §5–§13)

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

## 5. Ruling (Keith, 2026-12-17): AU1–AU12 fully approved, with ChatGPT's refinements and Keith's league-rule clarifications
These rulings supersede §3 wherever they differ, notably AU3, AU4, AU8, AU9 and AU10. They are design decisions and explicitly stated league-rule rulings only. **They do not authorize** implementation, production changes, merging, deployment or transactions. Keith's full text governs; this table is the working summary.

| # | Ruling |
|---|---|
| AU1 | **Structure:** one Auctions destination; tabs Prepare · Room · Results · History.<br>**Events:** explicit identification, event-specific rules, bookmarks and navigation.<br>**Behavior:** History open all year; deliberate owner selections preserved; commissioner tools keep the selected event |
| AU2 | **Native nomination and bidding for both auctions is mandatory for the full launch.**<br>Desktop and Mobile use the same server services. Eligibility, money, restrictions and deadlines are checked before submission. Private proxies are protected. MFL read-back confirms. No silent retry.<br>Classic MFL is the backup. A limited launch needs separate approval |
| AU3 | **The public winning bid and the private maximum proxy are distinct.** Example: current bid $2K and a $10K proxy → others see $3K; the bidder sees $3K and $10K.<br>**FAA spending power counts the full exposure of the owner's private proxy maximums,** reserving active leading commitments, releasing them when outbid or resolved, and never double-counting a raised proxy.<br>One server calculation, including the roster reserve. No other franchise's proxy, or anything derived from it, is ever exposed. MFL behavior is verified in TEST ENV |
| AU4 | **Factual research and private planning:** watchlists, **owner-defined target prices**, historical comparables, production, opportunity, trends, injuries, and multi-year roster and money planning.<br>xFP, replacement value and winning contribution appear once separately approved. **Validated tools are not permanently commissioner-only.** Unapproved valuation stays gated. Information, not recommendations. Private plans follow the approved privacy rules |
| AU5 | **League-wide tracker:** nomination activity, confirmed acquisitions and spending, allowances, remaining time.<br>Respects the final-day waiver and the ERA windows. Activity is kept distinct from official compliance; penalties stay in Adjustments & Penalties. Proxies, targets and plans are never shown |
| AU6 | **Factual notifications:** outbid; won; approaching deadlines; nomination obligations; new nominations (optional); event opening and completion; contract-election deadlines; unconfirmed transactions.<br>Existing Discord plus site notifications. Preferences for the optional ones; no duplicates; private data protected; deep links. No recommendations or suggested bids |
| AU7 | **Views:** My Results · League Results · Auction Summary, on shared reporting components.<br>**Kept distinct:** the original winning bid, the initial contract, the later election, the final salary schedule, total contract value, and retention.<br>Post-win actions follow the direct-execution policy (R03). Acquisition records are never rewritten after a trade, release or extension. Advanced value reporting stays gated |
| AU8 | **A complete commissioner workspace is a full-launch requirement:** configuration, live monitoring, financial compliance, transaction monitoring, enforcement, recovery, closeout and audit.<br>**Not limited to existing routes:** missing capabilities are implementation dependencies.<br>**No competitive advantage:** private plans, targets and **proxies stay out of routine commissioner tools**. Exceptional access needs a separately approved policy, safeguards and owner disclosure. Overrides need a reason and an audit record. Commissioner mode is visually distinct. Access and privacy architecture go through TEST ENV |
| AU9 | **Keith's confirmation of the existing rule.** A player who **enters the offseason under contract** (one or more years remaining) can't be bid on by the franchise that then cuts him.<br>**Exceptions:** (1) an expired rookie released into the ERA may be reacquired by his original franchise; (2) an expired veteran who was tagged and then cut may be bid on by the franchise that cut him.<br>**Basis:** the historical contract status entering the offseason.<br>**Enforced** at bidding, and at nomination (a nomination is an opening bid).<br>The expiration and event scope are verified against canon. Not extended to other transaction types. Contradictory documentation is reconciled |
| AU10 | **The pre-FAA cutdown deadline is automatically 48 hours before the configured FAA opening** (Saturday noon → Thursday noon ET). It is recalculated if the opening moves, and owners are notified.<br>**Purposes:** validate the pool, verify eligibility and franchise restrictions, and give owners preparation time.<br>Preliminary vs confirmed pool, kept distinct. Eligibility discrepancies are resolved before the affected nominations.<br>**Does not change** cut-penalty accounting or which cap year is charged (P32) |
| AU11 | **During the ERA:** no cap ceiling, no roster limit, no minimum-roster reserve. Future commitments and projected cap consequences stay visible. Retention through the FAA close stays enforced.<br>No FAA restrictions imported. A projected shortfall is a fact, not a prohibition |
| AU12 | **ERA mechanics:** $1K opening, $1K increments, 36-hour bidding period.<br>TEST ENV verifies MFL's clock for: initial nominations; a change of leader; challenges below a proxy maximum; increases to the leader's own maximum; rejected and unconfirmed bids; bids near expiration.<br>Authoritative expirations only. No new reset rule by assumption. Conflicts come back to Keith |
| **Terminology** | **"Lot" and "lots" are removed from every owner-facing UPS interface**: Desktop, Mobile, notifications, commissioner tools and visual studies. Use "player auction", "active auctions", "players nominated", "players won", "bidding closes", "auction history". Internal identifiers may stay. *(This package's own text from here on follows the rule.)* |

## 6. Cross-check: contradictions and concerns
| # | Item | Evidence | Result |
|---|---|---|---|
| 1 | **AU9 vs the pre-auction drop reset** | Canon §A2 (Keith 2026-04-27): drops within the pre-auction window, "the few days immediately before auction start, prior to roster lock", **reset** the prohibition, so the owner *can* bid. The 2026-05-18 machine rule encodes this as `cut.timestamp < FA_Auction_Cut_Deadline`. Keith's AU9 confirmation lists two exceptions and doesn't mention the reset. AU10 now sets the cutdown deadline at opening − 48 h | Raised once as AU9-Q (does the pre-auction reset still exist, and when does its window start?). **Resolved by Keith 2026-12-18 (§6.1b): there is no reset.** The canon and machine-rule corrections are routed to TEST ENV |
| 2 | AU9 scope and expiry | Canon limits the restriction to the **FA Auction** ("cannot nominate or bid on them in the FA Auction"). No in-season waiver restriction exists | Recorded: FAA only, ending at the FAA close, matching "not extended to other transaction types". The ERA exception is consistent: an expired rookie isn't under contract entering the offseason |
| 3 | AU10 vs canon | Canon lines 165 and 1361: the Auction Cut Deadline / Roster Lock is "3 days before" (Wednesday). Canon's penalty buckets (lines 670, 1067) are keyed to the "Roster Lock Date" | AU10 supersedes the 3-day text (canon cleanup). **Whether the penalty buckets' "Roster Lock Date" now means the 48-hour deadline is a P32 question.** Keith ruled AU10 does not change accounting, so P32 must record which boundary the buckets use |
| 4 | AU3 vs current code | The budget view already reserves the **viewer's own** proxy maximum and shows everyone else's public bid only ("deliberately asymmetric, per the commish"). It is reconciled to MFL's allocated/available figures, after 2026-07-26 showed a $25K gap from hidden maximums | **Consistent.** Remaining: whether the **server's bid-refusal check** (D6) uses the same proxy-inclusive figure. That's a backend item |
| 5 | AU8: proxies out of commissioner tools | The auction poll and admin routes run with the commissioner's MFL key. Whether MFL shows a commissioner every franchise's proxy maximum is **unverified** | TEST ENV checks what MFL exposes to the commissioner key, and confirms no admin route stores or returns another franchise's maximum |
| 6 | AU4 vs my recommendation | I proposed keeping B34 commissioner-only. Keith: validated tools are not permanently commissioner-only | **Superseded.** B34 stays commissioner-only only until each tool is validated and approved; it is not a permanent restriction |
| 7 | AU2 vs ERA server checks | AR08 §12 found that money and roster checks are skipped for ERA. AU11 says that is correct, so only the pool, window, $1K minimum and increment checks apply | Consistent. The ERA $1K minimum and increment on the server remain unverified (blocker) |
| 8 | Terminology | Live UI: `site/auction/auction_hub.js` (34 lines with an owner-visible "lot" string) and `site/m/views/auction.js` (13). Private studies: FAA v1 and ERA v1 (9 each). This review's own earlier text and the R07 package also used "lot" | Routed to the build (owner-facing strings) and to P5 (studies). Internal identifiers such as `lot_id` stay. My earlier use was my error; Keith's 2026-10-22 instruction already said not to call a player auction a "lot" |

No other contradiction with canon, prior rulings or verified MFL behavior was found.

### 6.1a · AU9-Q: the exact 2026-04-27 ruling (traced 2026-12-17, at Keith's request in R09)
**Sources in order** (git history of the canon; no other copy was found):
1. **Keith's own words, 2026-04-27,** in review comments on the v4 rulebook draft, quoted in commit ba9a8fd6 (v5):
   - "give me an example to sign off on" (on the cut-then-rebid rule);
   - "pre auction drop is fine and resets it".
2. **How the writer recorded it in v5 (not Keith's words):** "drops done within the pre-auction window (the few days immediately before auction start, prior to roster lock) 'reset' the prohibition … The cut-then-rebid lockout only applies to drops earlier in the offseason." **The window ("the few days…") was the writer's gloss. Keith never set a length.**
3. **2026-04-28 (v10):** the tagged-player exception, and a 2-day-before-auction "cutdown day", noted as future direction.
4. **2026-05-18, machine rule:** block when `cut.timestamp < FA_Auction_Cut_Deadline` (among other conditions). "Cuts after the Cut Deadline (pre-auction reset window)" are exempt.
5. **Canon open item A2 #13** still lists the window length as "not pinned down".
6. **Wider search (2026-12-17):** I also searched every local checkout under `~/Code/MFL`. The governed V2 records (2026-03-18: AMB-007 and the revision log) cover the pre-auction **drop lock** only: normally no more than 48 hours before auction start, and configurable. That matches AU10. **I found no other source for the reset itself.**
7. **TEST ENV cross-check (2026-12-17):** TEST ENV searched the private decision records and session transcripts and found no further source. **The question to Keith stands as written.** TEST ENV records the answer once Keith gives it.

**The conflict:**
- Source 2 places the reset window **before** roster lock.
- Source 4 places it **after** the Cut Deadline.
- AU10 now makes opening − 48 h the cutdown deadline.

Read literally against AU10, the machine rule exempts only cuts made after the cutdown deadline, when owners are no longer cutting. **The reset would then be empty in practice.**

**Still Keith's call:**
- Does "pre auction drop is fine and resets it" survive AU9?
- If it does, when does the window start? It would end at the AU10 cutdown deadline.

D4 (enforcement) stays blocked until this is answered.

### 6.1b · AU9-Q ruling (Keith, 2026-12-18): resolved, no reset
**Ruling:**
- There is **no special pre-auction period and no reset exception.** The earlier interpretation was incorrect. That covers the v5 gloss (§6.1a source 2) and the machine rule's `cut.timestamp < FA_Auction_Cut_Deadline` condition (source 4).
- **The rule:** a player who enters the offseason with one or more contract years remaining can't be bid on in the FAA by the franchise that later cuts him. This holds **whenever in the offseason the cut happens.**
- **Exceptions (unchanged):**
  - expired rookies;
  - expired veterans who were tagged and then cut.
- **Not reopened.** No other exception is created. Cut-penalty timing stays separately tracked under P32.

**Corrections, routed to TEST ENV** (canon owner and enforcement build):
1. **Canon §A2:** remove the "Pre-auction drop reset (Keith 2026-04-27)" bullet, or mark it superseded by this ruling.
2. **Canon §A2 machine rule:** drop the `cut.timestamp < FA_Auction_Cut_Deadline` condition and the "pre-auction reset window" exemption. The block covers any offseason cut. The basis is the contract status entering the offseason (AU9).
3. **Canon §A2:** "Commissioner-enforced (NOT MFL-enforced)" is stale. Under AU9, the server enforces at nomination and at bid.
4. **Canon open item A2 #13** (the window length) closes, because no window exists.
5. **Enforcement (D4):**
   - The server checks at nomination and at bid, and the read-only cut-then-rebid block list, follow the corrected rule.
   - The block list's current v1 approximation has the Cut Deadline unset, and its offseason window ends at the earlier of now and August 1. The build checks that approximation against "entering the offseason".

**Not affected:** the separate tag-eligibility rule (canon, Keith 2026-06-07: an offseason drop of a tagged player before the FAA resets his tag eligibility). It governs tagging, not cut-then-rebid, and this ruling doesn't touch it. It's flagged so the canon edit doesn't conflate the two.

**D4 status:** no longer blocked on a ruling. It remains a launch blocker for the build. No implementation is authorized.

## 7. P51: consolidated auction acceptance checklist
**Classes:**
- **M** = mandatory for the full launch;
- **G** = separately gated;
- **E** = future enhancement;
- **I** = investigation that its M check depends on.

None is complete.

**A. Structure**

| # | Check | Class |
|---|---|---|
| A1 | One Auctions destination; event switcher; Prepare · Room · Results · History; bookmarks | M |
| A2 | Event-specific rules never shared by mistake (FAA vs ERA) | M |
| A3 | History all year; commissioner tools keep the event context | M |

**B. Participation**

| # | Check | Class |
|---|---|---|
| B1 | Native nominate and bid, both auctions, desktop and phone, on the same server services | M |
| B2 | Pre-submission checks (eligibility, money, restrictions, deadlines, cutdown eligibility) | M |
| B3 | MFL read-back; no silent retry; "unconfirmed" as a first-class state | M (I: bid retry safety) |
| B4 | Final-day waiver honored (D1) | M |
| B5 | Cut-then-rebid enforced at nomination and bid, for any offseason cut (AU9; AU9-Q resolved 2026-12-18, §6.1b) | M |

**C. Money (FAA)**

| # | Check | Class |
|---|---|---|
| C1 | One server spending figure including **private proxy exposure** and the roster reserve | M |
| C2 | Proxy raise never double-counted; release on outbid or resolution | M |
| C3 | No proxy, or anything derived from one, exposed to others or to **any** commissioner tool, report, API or shared view (tightened by D6, R15, 2026-12-18) | M (I: commissioner-key exposure) |
| C4 | Missing or stale salary never raises funds | M |

**D. ERA**

| # | Check | Class |
|---|---|---|
| D1 | No ceiling, roster limit or reserve; planning figures shown | M |
| D2 | Retention until the FAA close; never lifted on missing data (D2, D3) | M |
| D3 | $1K opening and increments; 36-hour period on authoritative expirations | M (I: MFL clock behavior) |

**E. Preparation**

| # | Check | Class |
|---|---|---|
| E1 | Watchlist, target prices, private plan (browser-local, franchise-isolated) | M |
| E2 | Factual research (production, opportunity, injuries, multi-year planning) | M |
| E3 | Historical comparables | G (#1632, #1386, #1387) |
| E4 | xFP, replacement value, winning contribution | G (#1758, #1759) |

**F. Tracker and notifications**

| # | Check | Class |
|---|---|---|
| F1 | League tracker (activity, acquisitions, public spending, allowances, time) | M |
| F2 | Activity vs official compliance kept separate | M |
| F3 | The eight factual notices, with preferences, deep links and no duplicates | M; optional ones by preference |
| F4 | No recommendations or suggested bids (P10) | M |

**G. Results**

| # | Check | Class |
|---|---|---|
| G1 | My Results, League Results, Auction Summary | M |
| G2 | Bid vs initial contract vs election vs schedule vs TCV vs retention kept distinct | M |
| G3 | Acquisition records immutable | M |
| G4 | Advanced auction-value reporting | G |
| G5 | 2012+ and ERA history coverage (D8) | M (coverage disclosed) |

**H. Commissioner**

| # | Check | Class |
|---|---|---|
| H1 | Configuration, monitoring, compliance, enforcement, recovery, closeout, audit | M |
| H2 | Missing capabilities identified as dependencies | M |
| H3 | Commissioner mode visually distinct; overrides with a reason and audit | M |
| H4 | Exceptional-access policy | G (separate approval) |
| H5 | Cutdown-deadline recalculation and owner notice (AU10) | M |

**I. Consistency and release**

| # | Check | Class |
|---|---|---|
| I1 | Desktop and Mobile parity on one server truth | M |
| I2 | Independent fixtures (proxy exposure, final day, ERA windows, retention, cut-then-rebid) | M |
| I3 | TEST ENV transaction evidence; rollback readiness | M |
| I4 | No "lot" in any owner-facing text | M |
| I5 | Accessibility and three themes | M |

**Enhancements (E):** auction ROI research, a cross-device private-plan sync (P41/P42/P30), and a comparables-driven price history once the data is validated.

## 8. Capability reconciliation (Gate 1A, current Desktop, phone, Mobile 2.0)
| Capability | Gate 1A | Desktop today | Phone (`site/m`) | Mobile 2.0 | Desktop 2.0 | Disposition |
|---|---|---|---|---|---|---|
| Auction Hub (Summary, Players, Lots, History, Tracker) | B33, X23 | yes | auction view | Events tiles | Prepare · Room · Results · History | Consolidate |
| Budgets, 27 / 35 max bid | X24 | yes | yes | — | One server figure, proxy-inclusive (AU3) | Improve |
| Nominate | X25 | MFL page (O=43) | in-app | — | In-app (AU2) | Improve, mandatory |
| Bid | X25 | in-app | in-app | — | In-app (AU2) | Keep |
| ERA tab | X26 | yes | in-app (flags) | Events tile | Event switcher (AU1) | Improve |
| Expiring-rookie marking, extension vs ERA | X27 | FO | — | Contracts | Front Office (R03) | Keep |
| MYAC after a win | B17 | FO | — | — | Win → FO MYAC (AU7) | Improve |
| League nomination tracker | §2 (unplaced) | Tracker | — | — | Room tracker (AU5) | Placed |
| Valuation tools | B34 | commissioner | — | — | Commissioner until validated (AU4) | Gated |
| Discord narration and results | — | yes | — | — | Kept (AU6) | Keep |
| Admin routes, flags, poll, fallback | — | commissioner | — | — | Commissioner workspace (AU8) | Improve; gaps listed as dependencies |
| Prior-auction prices and comparables | — | none for owners | — | — | Gated (E3) | New, gated |

**Nothing is retired.** Classic MFL stays as the backup.

## 9. Launch blockers and dependencies (to TEST ENV)
**Blockers:**
- D1, D2, D3, D4 (AU9-Q resolved 2026-12-18; corrected rule in §6.1b);
- desktop nominations off MFL's page;
- the ERA $1K minimum and increment on the server;
- bid retry safety;
- the D6 server figure, including proxy exposure;
- what MFL exposes to the commissioner key;
- the finalizer arming procedure and the missing ERA audit;
- the ERA admin drop route ignoring its switch and retention (unverified);
- the MFL clock behaviors under AU12;
- the cutdown-deadline milestone and its recalculation in the calendar (#1750);
- the "lot" strings in the live UI.

**Dependencies:**
- #1632 (results route); #1386 and #1387 (comparables); #1758 and #1759;
- the R03 direct-execution policy for MYAC;
- the P41, P42 and P30 privacy architecture;
- P32 (penalty-bucket boundary, §6.3).

**Canon cleanups** (canon owner via TEST ENV):
- the §4 list;
- AU10 replaces the 3-day text;
- AU9's wording, per §6.1b (remove the pre-auction reset; correct the machine rule; close open item A2 #13);
- ERA increments and the clock once verified.

## 10. Visual refinements recorded for the whole-product review (P5)
1. Remove "lot" from the FAA v1, ERA v1 and Market studies, and from all future frames.
2. Event switcher and event-specific rule badges.
3. Proxy display: current bid vs your maximum, with no inference about others.
4. A commissioner-mode visual treatment.
5. Preliminary vs confirmed pool around the cutdown deadline.
6. The results distinctions (bid, contract, election, schedule, TCV).
7. The league tracker panel.

## 11. Routing
- **TEST ENV:** §9 (shared note).
- **Advanced Analytics:** E3, E4, auction ROI.
- **Historical data:** 2012+ and ERA coverage.
- **P5:** §10.
- **R09:** the Rookie Draft.

No new sessions or workstreams.

## 12. What did not happen
No implementation, production change, deployment, calendar publication, canon edit or transaction. Draft PR #1754 remains unmerged.

## 13. Closure (2026-12-17)
The R08 Auctions design review is **closed**.
- **Approved:** AU1–AU12.
- **Acceptance:** P51.
- **AU9-Q resolved (Keith 2026-12-18, §6.1b):** there is no pre-auction reset. Any offseason cut of a player under contract blocks that franchise's FAA bid, apart from the two existing exceptions. The canon and enforcement corrections are routed to TEST ENV.
- **Separately tracked:** P15, P31 and the unresolved P32 items.

**D6 ruled (Keith, 2026-12-18, R15):** closed as a Desktop design decision under AU3.
- The allowance counts the full active proxy commitments, without double counting, in one server calculation for Desktop and Mobile.
- Unverified figures are never shown as an executable allowance.
- No disclosure of competing proxy maximums through commissioner tools, reports, APIs or shared views (C3 tightened).
- Validation and enforcement stay with TEST ENV.
- **Effect on AU8:** the commissioner auction workspace shows no competing proxy maximum. If recovery or audit ever needs one, that returns to Keith.


## 14. AV1 final visual rulings (Keith, 2026-12-18): acceptance additions
The ruling text is in [P5 §A.11a](P5_consistency_review_package.md). These checks add to P51; none of P51 is withdrawn.

| # | Check (Gate 2) | Source |
|---|---|---|
| A1 | The room shows one authoritative maximum bid for the selected player. Details expand to show cap commitments, private proxy commitments, roster reserves, remaining roster requirements and the effect of acquiring the player (AU3, D6) | AV1-1 |
| A2 | A historical or estimated figure never confirms affordability. Only server-side validation does | AV1-2 |
| A3 | Countdowns and spending power stay visible while scrolling | AV1-3 |
| A4 | The room has All players, Leading, Outbid and Watchlist filters | AV1-3 |
| A5 | Bid placed and Leading are distinct from Won | AV1-3, AV1-Q3 |
| A6 | The commissioner workspace is visually distinct | AV1-3, AU8 |
| A7 | Private proxy maximums appear only to their owner. Other owners and commissioner tools, reports and exports never show them | AV1-4 |
| A8 | Needs You counts mandatory nominations and official compliance deadlines only. A short roster is roster-construction information. Outbid alerts are optional. The same rule applies on Home, Auctions and the global count | AV1-Q1 |
| A9 | The league tracker shows nominations completed, remaining allowances, the next window, and required versus optional nominations. It respects the final-day waiver and declares no violation before its deadline | AV1-Q2 |
| A10 | Auction statuses are Nominated, Bid placed, Leading, Outbid, Won, Not won, Not confirmed and Not changed. Unconfirmed transactions are never retried automatically | AV1-Q3 |
| A11 | Day numbers imply no fixed length. After nominations close, the page shows "Final bidding underway". ERA windows show as Window n of 6. Every date and time is authoritative | AV1-Q4 |
| A12 | ERA live closing times come from MFL's confirmed time. The 36-hour rule is unchanged | AV1-Q5 |
| A13 | Results has My Results (default), League Results and Auction Summary. Rows are searchable and sortable. Original winning bids are kept apart from contract elections and salary schedules. Factual only, with no grades | AV1-Q6 |

**Routed to TEST ENV** (shared note, 2026-12-18):
- the AV1-Q5 MFL clock verifications: initial nominations, new leading bids, proxy increases, unsuccessful competing bids, bids near closing, Desktop and Mobile sync, connection interruptions;
- A2 server-side bid validation;
- A7 proxy privacy in commissioner exports.

Any contradiction with the 36-hour rule returns to Keith before implementation.

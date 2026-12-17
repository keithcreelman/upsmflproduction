# Area review 08 · Seasonal events: Free Agent Auction, Expired Rookie Auction, Rookie Draft

- **Status:** first pass completed 2026-12-16. Investigation, rule conflicts, defects found and challenges are below. Visual studies follow, one event at a time.
- **Authority:** Gate 1B documentation only. Nothing here changes code, data, schedules or rules.
- **Canon:** `docs/league_context_v1.md` (last changed 74925d77, 2026-12-05; line numbers as of that commit).
- **Method:**
  - Three read-only code and canon investigations, one per event.
  - The most serious findings were re-read in code by this review before being written down.
  - Code behavior is **never** taken as proof of the intended rule.

## 1. Defects found (verified in code; none fixed here; routed to the backend workstream)

| # | Event | Defect | Evidence | Effect | When it matters |
|---|---|---|---|---|---|
| D1 | FAA | The final nomination day waives the 2-per-day ceiling in the nomination route, but the nightly close still books more than 2 nominations as an extra-nomination offense. The close skips only days *after* the final day | `auction_windows.js:79-100` (waiver); `auction_compliance.js:181-190` (close skips only later days) and `:284` (`over = used > NOM_MAX_PER_DAY`, no final-day exception) | Every franchise that uses the final-day waiver would be fined, and the commissioner alerted for each | 2027 FAA (the extra-nomination ladder shipped 2026-08-18, after the 2026 auction) |
| D2 | ERA | ERA winners become droppable once the last ERA lot is won. The retention gate treats the FA Auction as "fully resolved" when any lot this season is won or cancelled and none is open, and ERA lots are in the same table | `index.js:44034-44051` (resolved check does not separate ERA from FAA lots), `:44076-44079` | Canon §A3 (line 221) retains ERA winners until the **FA Auction closes**. From late May until the first FAA lot opens, the gate would allow the drop. Not observed in production | Late May 2027 |
| D3 | ERA | The retention gate fails open on a database error, and two waiver paths fail open when the FA close date is unknown | `index.js:44089` (`gate_error` → not blocked); waiver paths per investigation (`:46204`, `:46731`) | Against the league's no-fail-open rule | Any time |
| D4 | FAA | Cut-then-rebid is not enforced anywhere. Canon line 171 says the API blocks it, but the bid and nominate path never checks it. The read-only block list is not used by any page | `performAuctionAction` (`index.js:28398-28543`); `nominate_blocked` hard-coded false (`:10562`); `/api/auction/cut-rebid-blocks` (`:13001`) | Relies on the commissioner | 2027 FAA |
| D5 | Rookie Draft | The server's "on the clock" check accepts a franchise's **first unmade pick**, not the draft's current pick | `index.js:23195-23222` | An out-of-turn pick is refused only if MFL refuses it (unverified) | 2027 draft |
| D6 | Rookie Draft | The rookie contract repair reads a pick-history file from a URL that now returns 404, and expects a field the file no longer has. Every non-Round-1 pick would fall back to $5K, where canon says $2K for rounds 3–5 and $1K for round 6 | `index.js:26104-26116`, `:26916-26929`; canon `:109-127` | Wrong salaries if the repair is run | Whenever rookie contracts are stamped |
| D7 | Rookie Draft | The Round 6 IDP check is a deny list: an unknown position passes, and it is skipped in simulate mode | `index.js:23246-23263` | A non-IDP pick could get through if the player lookup fails | 2027 draft |
| D8 | ERA, Rookie | The legacy ERA and rookie history files moved to an archive folder; the routes that read them return errors or empty data | ERA history route; `expired_rookie_history.json` → 404 | ERA history and extension markers are empty | Now |

Further risks recorded but not yet verified by this review:
- ERA bids and nominations skip all server checks: window, pool membership, $1K minimum.
- The ERA admin drop route ignores its switch and the retention gate.
- The ERA finalizer leaves no audit record, and its admin re-sweep has no owner check.
- FAA shown funds vs enforced funds (below).
- The Round 6 draw is unseeded and unrecorded.

## 2. The four rule-document conflicts (each needs Keith; none resolved here)

### Conflict 1: ERA start day

| Evidence | Says |
|---|---|
| Canon 191 (§A3 Timing) | ERA "starts on the Saturday before Memorial Day weekend and runs through the Rookie Draft on Memorial Day Sunday" |
| Canon 1349–1354, 1406 (2026 calendar) | ERA start "~Sat 2026-05-23"; runs concurrent with the draft |
| Canon 193 | "2–3 day nomination window (overlapping with rookie draft active hours)" |
| Canon 197–210 (Keith 2026-05-27) | Six nomination windows from **Memorial Day Monday 6 AM ET** to Thursday 6 AM ET. Explicitly deprecates the earlier Saturday 6 PM schedule "after Keith confirmed the league actually started Memorial Day Monday 6 AM ET" |
| Code | Window math is hard-coded from Memorial Day Monday (`index.js:12780-12811`). The commissioner's calendar fields for ERA open and close are pushed to MFL but never read by the worker |

**Options:**
- **A:** ratify Monday 6 AM: correct lines 191, 193, 1349–1354 and 1406.
- **B:** restore a Saturday start.
- **C:** record two separate events: the **pool forms** Friday after the Thursday extension deadline (auto-drop at 00:05 ET Friday), and **nominations open** Monday 6 AM.

**Recommendation: C.** It reconciles the text: "starts Saturday" likely described the pool being visible during draft weekend, and the dated ruling (05-27) fixes nominations at Monday. Also record whether the original team may bid. Canon is silent; investigation notes the 2026 practice allowed it, unverified here.

### Conflict 2: FAA length

| Evidence | Says |
|---|---|
| Canon 148 (§A2 header) | "last weekend of July, ~1 week" |
| Canon 1359, 1362, 2774 | "Saturday start, 12-day window", "LOCKED v8" |
| Canon 1416 | "7-day minimum nomination window" |
| 2026 as run | Nominations Sat 7/25 → Mon 8/3 (the last day to nominate was a configured calendar field), lots resolved about 8/5 (`docs/faa_2026_runbook.md`, which calls 8/3 a Tuesday; it was a Monday) |
| Code | A configured "last day to nominate" with three phases: regular, final day, closed (`auction_windows.js:79-100`) |

**Options:**
- **A:** a 12-day window (Saturday → Thursday) with a **configured last nomination day** about 2 days before close, so the last lots' 24-hour locks finish inside the window.
- **B:** a 7-day minimum, with the length set each year.

**Recommendation: A.** It matches the locked v8 ruling and how 2026 ran. Remove "~1 week" and "7-day minimum", and add the last nomination day to canon. It exists in code but not in the rules.

### Conflict 3: FAA nomination window

| Evidence | Says |
|---|---|
| Canon 151–157 (Keith 2026-07-14) | Exactly 2 per **ET calendar day**, anchored at midnight ET, judged after the day closes |
| Canon 1418, 1475 | "2 nominations per 24-hour window" |
| Code | ET calendar day since #707 (2026-07-14) |

**Options:**
- **A:** ET calendar day: correct 1418 and 1475.
- **B:** a rolling 24 hours.

**Recommendation: A.** The newer, explicit ruling. A rolling window was the code's earlier behavior and was corrected on purpose.

### Conflict 4: Final-day ceiling waiver (in code, not in canon)

| Evidence | Says |
|---|---|
| Canon 155 | The maximum of 2 is never waived ("a 3rd nomination in the same ET day is a rules violation") |
| Code `auction_windows.js:79-83` (commit 164ff8d3, PR #762, 2026-07-20) | On the last nomination day the ceiling is waived so a franchise "can nominate as many as it takes to fill its roster". The comment attributes this to the commissioner on 2026-07-20; canon does not record it |
| Code `auction_compliance.js:181-190, 284` | The nightly close still fines more than 2 on that day (defect D1). The code contradicts itself |

**Options:**
- **A:** ratify the waiver in canon, and fix the close to skip "over" on the final day (D1).
- **B:** keep the ceiling every day: remove the waiver from the nomination route.

**Recommendation: A**, if Keith confirms the 2026-07-20 statement. A last day with a ceiling leaves short rosters with no way to fill, which the floor fine then punishes. Code is not taken as proof of the rule, so Keith's confirmation is the deciding fact.

### Other canon gaps and contradictions found (recorded; to raise one at a time after the four above)

From the investigations. Line references are re-checked when each item is raised.

- **FAA:**
  - Cap floor timing: "at some point during" (162) vs "by completion or contract deadline" (50) vs "during or by the September deadline" (1221).
  - Cap ceiling: system-enforced during the auction (163) vs "from completion onward" (1220).
  - Roster headroom: "not enforced" (164), but the server enforces it.
  - Cut-then-rebid: commissioner-enforced (166) vs API-enforced (171). Also "no cuts during the auction" (165) vs the retired-player rule (705).
  - The `Rookie-FAA` status is written by code but absent from canon.
  - Whether IR counts toward the 27 (420 vs code).
  - Line 1111 ("nothing books an offense") is out of date.
- **ERA:**
  - Bid increment and minimum after the opening bid: unstated.
  - Whether the original team may bid: unstated.
  - Pool seeding: canon says the deadline drop seeds it, but a separate admin step does.
  - Lock reset: "on new high bid" vs "change in high bidder".
  - Contract deadline: FAA submission deadline (212) vs the September deadline (220).
  - May vs "before July" for classifying results.
  - The legacy rulebook (`services/rulebook/data/rules.json`) is stale on the timing, opening bid and retention.
- **Rookie Draft:**
  - The pick clock, time limit, auto-pick or skip, and proxy are undefined.
  - Whether rounds 2–5 repeat the Round 1 order or snake: unstated.
  - The 2025 extension deadline was the draft Sunday (1371) vs the Thursday rule.
  - The 5-round era (2012–2017) and the start of Round 6 (2018) are not recorded.
  - The one-year trade horizon (270) vs indefinite forfeiture search (2533).
  - A compensation pick for the current draft that "cannot be traded until following season" is never tradeable.
  - Compensation-pick salaries (1.13, 3.13) are missing from the salary table.
  - The option is called "5th-year" in places; it is a 4th year.

## 3. Free Agent Auction

| Area | Today | Desktop 2.0 direction (proposed) |
|---|---|---|
| **Preparation and research** | Desktop hub and phone: Summary, Players, Lots, History, Tracker. Team budgets with 27- and 35-man max bids; roster needs; FA pool with ADP rank and PPG. Valuation reports are commissioner-only. No owner shortlist, cap projection or prior-auction prices | A "My auction plan": targets and private notes (device-local), a cap and roster projection from the shared cap module, and prior-auction prices once the results route (#1632) is approved. Comparables are **not ready**: their sources are unmerged drafts |
| **Live participation** | Desktop bids in-app when signed in, otherwise on MFL's page. **Desktop nominates on MFL's page** (O=43), with a client-only limit counted from D1 with up to 5 minutes of lag, and ignores the final-day and closed phases. The phone uses the server's nomination status. Lock time from MFL's page; outbid reported after a re-read; Discord narration | One room: nominate and bid in-app through the existing auction routes (as the phone does), with the server's nomination phase (regular, final day, closed), the 24-hour lock and your standing on each lot. No second engine |
| **Financial and roster validation** | Server: roster full, position locked, over max bid (warning-level when data can't be read), nomination quota or closed. Not checked: cut-then-rebid (D4), cap floor, legal lineup at close. Lock timer and increments are MFL's | Every check labeled by who enforces it: server refuses, server warns, MFL enforces, commissioner. The cap-floor progress uses the highest committed amount, which no one records today |
| **Max-bid figure (decision D6)** | Correction: the $1K gap is **shown vs enforced**, not desktop vs phone. The budget table shows "before this player"; the bid sheet and server use "after this player". The viewer's funds come from MFL's page for display but not for the server check, so the gap can exceed $1K (size not measured) | Show the server's figure only, with one definition, stated in help |
| **Nomination and bidding restrictions** | 2 per ET day, minimum and maximum; final-day waiver in code (Conflict 4); closed after the last day (server). MFL itself accepts late nominations, detected only if over 2 | State the phase and your remaining nominations for today, and the reason when nominate is unavailable |
| **Contract implications** | Wins are written as 1-year `Vet-FAA` (or `Rookie-FAA` for NFL rookies) by a guarded finalizer behind a flag. It never overwrites an owner-built contract, stops at 6 writes unattended, and alerts. MYAC converts to 2–3 years by the September deadline | Each win shows its contract and the next step: "Convert to multi-year by <deadline>", linking to Front Office |
| **Results and history** | MFL completed auctions (O=102); D1 lots and bids; a 2012+ history table loaded by hand. Owners see only the current season's feed | Results and Past auctions read the approved results route only |
| **Commissioner** | About 20 admin routes, 6 flags, a 5-minute poll with a stall alarm, a Mac fallback job, manual steps (calendar cleanup, finalize sweep at close, roster lock) | A commissioner workspace in the room: flags, poll health, finalize dry run, fine voids. Existing routes only |
| **Recovery** | 2026 incidents: a scheduler outage of 4h47m; a contract-year rollback; CPU-limit poll stalls; wins without contracts; 18 MYAC conversions flattened (restored). Each has a guard now. Owners see plain errors with an MFL link, "Nothing was changed", or "submitted, couldn't confirm". No retry key for bids, so whether a retry after a timeout is safe is unverified | The "couldn't confirm" state is first-class: show the last known standing and when it will be re-checked; never auto-retry a bid |

## 4. Expired Rookie Auction

| Area | Today | Desktop 2.0 direction (proposed) |
|---|---|---|
| **Preparation** | Front Office marks expired rookies and lists extension candidates with the deadline. No surface shows extension cost vs letting the player go, or a "these will drop at midnight Thursday" list. Pool PPG is hard-coded to 2023–2025 (stale in 2027) | Front Office: for each expiring rookie, the extension price (from the existing pricing) vs "goes to the ERA", with the deadline. Then the pool preview |
| **Live participation** | Desktop: pool, lots and tracker; nominate and bid on MFL's page. Phone: in-app bid and nominate (flags), cadence and history | ERA as a **mode of the same auction room**: 12-hour windows, 36-hour lock, pool-only |
| **Validation and restrictions** | Server-side: none for ERA (no window, no pool check, no $1K minimum); MFL is the only authority. Neither app gates Nominate on the window | Server checks for window, pool and minimum before Desktop 2.0 nominates in-app (backend item). Until then the room says "MFL enforces" |
| **Contract** | Guarded finalizer writes 1-year `Vet-ERA` and refuses to flatten owner-built contracts. No audit record and no flag; the admin re-sweep has no owner check | Each win shows its contract and the MYAC next step |
| **Retention** | Canon: cannot be cut until the FAA closes. Code: gate with D2 and D3 | Show "Retained until the FA Auction closes" on the player, from the server |
| **Results and history** | D1 lots and bids; legacy history file broken (D8) | Past ERAs from the approved results source |
| **Commissioner** | Auto-drop, pool snapshot, PPG backfill, finalize (dry run), poll, probes; retention override; flags; hourly drop sweep. The pool is seeded by a separate step from the drop | One checklist for the deadline night: drop, pool, verify |
| **Recovery** | 2026-08-06: the drop sweep re-fired and unloaded 3 Vet-ERA players (fixed, fails closed). The finalize revert (fixed) | Same "couldn't confirm" handling as the FAA |

## 5. Rookie Draft

| Area | Today | Desktop 2.0 direction (proposed) |
|---|---|---|
| **Preparation** | Hub (6 tabs): Live, Historical Picks, Team Tendencies, R6 Order Selection, Future Draft Picks, Calculations. Prospect board from static 2026 files; queue kept in the browser session; no cap-impact view. The pick dialog says "Contract MFL will apply", which is misleading: MFL does not apply it | My picks with the slot salary from canon and the cap effect, a private queue, and prospects. Wording: "UPS rookie contract (stamped after the draft)" |
| **"Projected Slot"** | Inferred from a 10-year all-play model plus bracket adjustments in the ETL, shown in the hub. **Breaks the rule that slots come only from MFL draft results.** Draft PR #1331 only re-maps two slots | Remove it everywhere. Before the order is final, show "Order set after the playoffs" |
| **Live participation** | Commissioner "Go live" switch; a pick clock in each browser only (default 10 minutes, no action at zero); auto-pick only while that owner's tab is open; the commissioner can pick for any team. Phone shows On the clock and Pick only after the first pick, so **1.01 can't be made from a phone** | A shared server clock, if canon defines one (it doesn't: rule gap). The phone and desktop rooms read the same current pick from the server |
| **Validation** | Server: pick-owner check (D5 defect), Round 6 deny list (D7). Not checked: already drafted, rookie eligibility, forfeited pick, roster or cap. No read-back from MFL after a pick | Server confirms the pick against MFL's draft results before showing it as made |
| **Pick ownership** | Current picks from MFL draft results; future picks from MFL plus ETL-added Round 6. Trade accept re-checks ownership and blocks Round 6, picks beyond one year, and forfeited picks. Compensation-pick restriction not enforced. MFL records whoever clicked, not necessarily the true owner | An ownership grid that shows original team, current owner, forfeited and compensation picks |
| **Contracts** | `/api/pick` does not stamp contracts. A commissioner repair stamps them later (D6 salary defect). Round 1 option: #1748, PR #1749, #1752 open | Results flag picks with no contract yet. The option-year decision is shown on the player in his final year |
| **Results and history** | 2012–2026 pick history file (1,007 picks; 5 rounds 2012–2017, 6 from 2018). D1 picks refreshed hourly (drives taxi eligibility) | Past drafts, including the 5-round era |
| **Commissioner** | Live or simulate switch; Round 6 drawing in the commissioner's browser with an unseeded, biased shuffle and no server record; order applied by a destructive re-import (refused once a pick exists); no undo route (revert in MFL, then sync) | Move the Round 6 draw to the server: seeded, recorded, auditable (backend item). Undo stays in MFL with a sync |
| **Recovery** | No read-back; no audit row per pick; a reverted pick's Discord post is not corrected | "Pick sent, waiting for MFL" until confirmed; a correction note when a pick is reverted (existing post path) |

## 6. Challenges to the specification (Documents 1, 2 and 4)

1. **"ERA: no board exists"** (`02_PAGE_SPECIFICATIONS.md:313`, `04_DELIVERY_MATRIX.md:140`, `03_COMPONENT_AUDIT.md:155`) is wrong: the desktop and phone ERA tabs exist. It should read "Desktop 2.0 has no ERA room yet".
2. **Comparables "Ready"** is wrong: the sources (#1632, #1386, #1387) are unmerged drafts.
3. **Decision D6** is mis-stated: the gap is shown vs enforced, not desktop vs phone (§3).
4. **"Projected Slot … from standings"** understates the problem: it is a modeled slot in an ETL file, and the fix is removal (§5).
5. **Rookie "Results: Ready (facts)"** is wrong while contracts are unstamped and the repair would stamp wrong salaries (D6).
6. **Missing states:**
   - FAA: the regular, final-day and closed nomination phases.
   - ERA: the window.
   - Draft: no clock rule.
7. **Missing rules:** cut-then-rebid (unenforced), roster lock, retired-player cuts, legal lineup at close, a highest-commitment record for the cap floor, compensation picks, forfeited picks, the ERA and Rookie Draft overlap, and proxy picks.
8. **The commissioner workspace is thin** in the spec. It needs flags, poll health, finalize dry runs, fine voids, the Round 6 draw and the deadline-night checklist, all through existing routes.
9. **Season source:** desktop pages take the season from the browser clock (#1291). Desktop 2.0 reads the one calendar configuration.
10. **One calendar:** countdowns are computed three times, and there are no 2027 dates yet (#1750).

## 7. Next

1. Keith rules on Conflicts 1–4, one at a time, in that order.
2. The defects in §1 go to the backend workstream as separate fixes, each with its own approval; FAA D1 and ERA D2 come before the 2027 events. Nothing is fixed in this review.
3. Visual studies, one event at a time, on real 2026 history with no writes: FAA room first, then ERA as a mode of it, then the Rookie Draft.

## 8. Keith's rulings · 2026-12-16 (evening)

**Conflict 1 (ERA calendar): Option C approved.** These are separate events:

1. The rookie extension deadline (Thursday before Memorial Day, midnight ET).
2. The expired-rookie drop and pool creation (Friday 00:05 ET).
3. Pool verification and owner research. The pool is available before nominations open, once it has been created and verified.
4. Official nomination opening: **Memorial Day Monday 6 AM ET** (the 2026-05-27 ruling).
5. The final nomination window: the sixth anchored 12-hour window, ending Thursday 6 AM ET.
6. Resolution of all remaining lots. The 36-hour lock is unchanged; resolution can run after nominations end.
7. The end of forced retention: the **close of the summer Free Agent Auction**, not the end of ERA bidding.

The earlier Saturday opening stops being an active rule. The canon correction (lines 191, 193, 1349–1354 and 1406) goes to the canon owner through Test Env. Historical schedules are kept as they ran.

**2027 dates (calculated only; not published or configured without the separate calendar approval):**
- Extension deadline: Thursday May 27, midnight ET.
- Drop and pool: Friday May 28, 00:05 ET.
- Rookie Draft: Sunday May 30.
- Nominations: Monday May 31, 6 AM ET → Thursday June 3, 6 AM ET.
- Lots resolve 36+ hours after their last bid.
- Retention ends at the 2027 FAA close, whose date is not yet set.

**Original-franchise eligibility: commissioner ruling, 2026-12-16 (resolved; not to be re-raised).**
- Original franchises **may** nominate, bid on and reacquire their own expired rookies in the ERA, under exactly the same rules as every other franchise: nomination limits, bidding, financial and roster requirements, the lock, contract rules and forced retention.
- They receive no preference.
- An expired rookie contract is not a voluntary cut of a player under contractual control.
- Historical transactions are not reclassified using this clarification.

**Defects D1–D8:** transferred to Test Env coordination. Test Env reconciles them against existing issues, PRs and workstreams, assigns owners, and sets test requirements and pre-2027 dates. Desktop 2.0 records requirements and dependencies only.
- **D1** waits on Conflict 4.
- **D2/D3 requirement:** retention must separate ERA lots from FAA lots, use the authoritative calendar and closure state, and **never lift on missing calendar data or a database failure**. It must cover ordinary drops, waiver drops, admin actions, overrides, and the ERA→FAA transition.
- **D6:** do not run the repair against production. Its impact on current contracts is under investigation.

## 9. Free Agent Auction command-center study v1 · 2026-12-16

A private visual study (six frames) replays the real 2026 auction at **Wed Jul 29, 8 PM ET (day 5)**, viewed as Real Deal Creel. Its sources are read-only: MFL's public transactions export (nominations, public bids, wins), with rosters and salaries rewound from today. No proxy maximum is shown for any team, and nothing was written anywhere. The frames and PDF are kept privately.

**What it shows, and where each number comes from**

| Element | Source (existing; nothing new invented) |
|---|---|
| Available to spend | `teamBudgetRowsFromLive`: cap − roster salaries (IR at half, taxi $0) − salary adjustments − the franchise's leading bids (its own proxy for the viewer, the public high bid for every other team) |
| Realistic max bid | `auctionEligibility` / `reserveCostForScenario`: available − $1K × the spots still owed after one more add (27-player scenario; 35 shown as the alternative) |
| Lineup needs | `computeLineupNeeds` (QB 1, RB 2, WR 2, TE 1, K 1, P 1, DL 2, LB 2, DB 2, flex 2, superflex 1, IDP flex 1) |
| Research | 2025 MFL points per game and position rank (Statistics). Descriptive only: no auction value and no comparables, because none is approved |
| Enforcement labels | Server (roster full, position locked, over max, nominations used), MFL ($1K increments, 24-hour lock), commissioner (cut-then-rebid, the $260K floor, 27 at close) |
| Uncertain states | The existing "submitted, couldn't confirm" flow with no automatic retry; plain refusal reasons; "nothing was changed" |
| Commissioner frame | Real 2026 nomination counts per team per ET day. Whether an under-2 day was a miss is not reconstructed (it depends on lineup legality at the nightly close) |

**Findings the study surfaced (not fixed here)**
- Day 5 at 8 PM, Real Deal Creel had $11K available and a realistic max of $7K ($8K on an LB or DB), with four lots outbid above that ceiling. After day 3 ($111K won), its wins were mostly $1K–$2K. The reserve for spots still owed set the ceiling, which is the behavior the command center should make visible before an owner bids.
- Two rostered players' salaries at the replay moment could not be recovered from public exports. The replay counts them as $0, so the true available amount was lower. A live command center reads the current state and has no such gap.
- The "max you see" vs "max the server refuses at" mismatch (D6) stays open; the study marks the single-number design as **proposed**.
- NFL rookies won at auction are written as Rookie-FAA in code; canon doesn't mention it (added to the canon-gap list).

**Assumptions labeled in the study (pending Conflicts 2–4):** a 12-day window with a configured last nomination day, 2 nominations per ET calendar day, and the final-day maximum waiver.

### Conflict 2 · historical evidence (MFL public transactions export, read 2026-12-16)

| Year | First nomination | Last nomination | Last lot resolved | First nomination → last win |
|---|---|---|---|---|
| 2022 | Sat 7/30 12:06 PM | Sat 8/6 (29 nominations that day) | Mon 8/8 | 9 days |
| 2023 | Sat 7/29 2:01 PM | Tue 8/8 | Tue 8/8 | 10 days |
| 2024 | Sat 7/27 12:11 PM | Mon 8/5 11:59 PM | Wed 8/7 | 11 days |
| 2025 | Sun 8/3 12:01 PM | Mon 8/11 | Wed 8/13 | 10 days |
| 2026 | Sat 7/25 | Mon 8/3 | Tue 8/4 | 10 days |

(2021 was irregular: 10 lots opened 6/1, then the main auction ran 7/31 → 8/11.)

- **None of these auctions ran 12 days.** From 2024 on, the pattern is a Saturday (2025: Sunday) noon start, a last nomination day on a Monday 9 days later, and a close when the last 24-hour locks expire, Tuesday or Wednesday.
- Canon's historical table (lines ~1340–1345) is partly wrong: it gives 2022 as "Aug 2 – Aug 7", but the export shows 7/30 → 8/8.
- The "12-day window, Saturday → Thursday" (LOCKED v8, 2026-04-28) was recorded before the 2026 auction. The 2026 auction then ran 10 days.

**Revised options:**
- **A (revised, recommended):** the window is defined by its anchors, not a day count. A Saturday noon ET start. A **configured last nomination day** (the Monday 9 days later in 2024, 2025 and 2026). The auction closes when the last lot's 24-hour lock expires. Twelve days becomes the outer limit (Saturday → Thursday), not the expected length. Remove "~1 week" and "7-day minimum". Correct the 2022 row.
- **B:** keep the literal 12-day Saturday → Thursday window, which history doesn't match.
- **C:** a 7-day minimum, with the length set each year.

## 10. Keith's rulings and directions · 2026-12-16 (night)

### Conflict 2 · RULED: Option A, qualified
The FAA is defined by its calendar anchors and by actual lot resolution, not by a fixed length.
- **Opening:** Saturday noon ET under the normal annual schedule.
- **Final nomination day:** configured separately; normally the Monday after the second auction weekend.
- **After the final nomination day:** no new nominations. Existing lots continue under the 24-hour lock.
- **Completion:** the auction is complete when every outstanding lot has legitimately resolved.
- **Twelve days is the anticipated scheduling window, not an automatic termination point.** A legitimate active lot is never ended early because bidding runs past the expected Thursday.
- Dates come from the authoritative annual calendar, not hardcoded offsets. Historical exceptions are preserved: 2025 opened on a Sunday, so its Monday deadline was 8 days after the opening, not 9.
- Inaccurate historical calendar entries are corrected from verified transaction evidence. Contradictory duration language ("~1 week", "7-day minimum", "Auction Close: Sat-start + 12 days") is removed once the final canon wording is approved. This session does not publish or configure the 2027 calendar.

**Absolute cutoff check:** the canon search (cutoff, close, hard stop, final day) found **no ruling establishing an absolute FAA end time.** The only close wording is the line "Auction Close: Sat-start + 12 days = the following Thursday" in the 2026 calendar section (LOCKED v8, 2026-04-28). That is a scheduling statement, not a termination rule. ERA §A3 already states the same principle for ERA: "Existing lots continue... until everything resolves."

**Milestones kept distinct.** Scheduled dates for past years sit in MFL's calendar export, which needs a league sign-in. They were not fetched.

| Year | Scheduled opening | Actual first nomination | Scheduled final nomination day | Actual final nomination day | Final lot resolved | Administrative close |
|---|---|---|---|---|---|---|
| 2022 | not fetched | Sat 7/30 12:06 PM | not fetched | Sat 8/6 | Mon 8/8 | not recorded |
| 2023 | not fetched | Sat 7/29 2:01 PM | not fetched | Tue 8/8 | Tue 8/8 | not recorded |
| 2024 | not fetched | Sat 7/27 12:11 PM | not fetched | Mon 8/5 | Wed 8/7 | not recorded |
| 2025 | not fetched | Sun 8/3 12:01 PM | not fetched | Mon 8/11 | Wed 8/13 | not recorded |
| 2026 | Sat 7/25 12 PM (runbook) | Sat 7/25 | Mon 8/3 (calendar field; the runbook says "Tue 8/3", a typo) | Mon 8/3 | Tue 8/4 | not recorded |

### Conflict 3 · ALREADY SETTLED (Keith 2026-07-14); not raised again
Canon §A2 line 152 records the ruling: **the window is an ET calendar day, midnight to midnight, anchored, not rolling.** A day is judged only once it has closed, and Day 1 is clipped by the noon opening with a quota still of 2. The lines saying "2 nominations per 24-hour window" (canon lines ~1418 and ~1475) are stale text left over from before that ruling. They are a **canon cleanup item, not an open decision.**

### Conflict 4 · pending Keith's one-line confirmation (TEST ENV queue)
**Correction (2026-12-16, after TEST ENV's check):** an earlier version of this section called the waiver "already ruled". That was wrong. The evidence:
- The only sources are the agent-written PR #762 body and the code comment at `auction_windows.js:79-83`. Neither cites a stored Keith message, and PR #762 has no comment or review from Keith.
- The decision register has no row for it.
- Canon line 155 (Keith 2026-07-14) still calls the 2-per-day ceiling **unconditional**, and lines 151 and 1520 agree.

What exists is practice: on the last nomination day, six teams nominated more than 2 in 2022, and one team each did in 2024 and 2025 (MFL transactions export). That practice is consistent with a final-day waiver, but it does not establish one. TEST ENV is bringing Keith a one-line confirmation; it isn't urgent, because the D1 ruling is due around 06-30. Until Keith confirms, the waiver remains an assumption and **D1 still depends on it**.

### FAA refinements recorded (no new visual revision commissioned)
1. **Financial presentation:** keep separate:
   - current cap commitments;
   - remaining cap room;
   - outstanding commitments on active lots;
   - funds available for more bidding;
   - the required reserve for remaining roster spots;
   - the maximum permissible bid on a player;
   - optional roster-size planning scenarios.

   Explain *why* the max changes after each win or bid. The **27-player figure is the league rule. The 35-player figure is an optional planning scenario**, labeled as the owner's choice, never as a requirement. An owner's own spending preference stays distinct from an enforced limit. D6 (shown vs enforced max) remains a backend dependency. Desktop 2.0 adds no financial calculation of its own.
2. **Historical reconstruction:** in the replay, every money figure that depends on the two unrecovered salaries is labeled an **upper-bound estimate, not a verified amount**: $11K available, and the $7K / $8K maximums. Production rule: **missing or stale salary data must never silently raise an owner's available funds or max bid.** It is shown as "can't confirm" and the bid path refuses. Reconstruction questions go to the historical data workstream; they don't block the first pass.
3. **Decision support:** a later version should present:
   - remaining talent by position;
   - roster composition;
   - remaining starting-lineup needs;
   - outstanding leading bids;
   - upcoming lot expirations;
   - spending by position;
   - available cap and remaining commitments;
   - watchlist targets;
   - recent acquisitions;
   - remaining nomination obligations.

   The aim is that an owner sees the effect of spending more at a strong position versus a position of need. There is no valuation model; replacement level, xFP and competitive impact stay with their workstreams.
4. **Live behavior the integrated prototype must demonstrate:**
   - placing a proxy bid, and raising it;
   - being outbid;
   - winning a lot;
   - nominating a player;
   - a bid refused for money or roster reasons;
   - a nomination refused because of the window;
   - a submission whose outcome can't be confirmed;
   - recovering from stale data or a lost connection.

   Proxy maximums stay private to their owner. Public high bids are never presented as revealing another team's remaining commitments. The server revalidates every restriction before a transaction is submitted. An uncertain money transaction is never retried automatically before what happened to the original is established.
5. **Commissioner compliance:** nomination counts alone never establish a violation. Compliance needs the roster and legal-lineup state at each day's close. The workspace keeps **verified compliance, potential violations and unresolved evidence** in separate groups, invents no fine amounts, and never labels a franchise noncompliant without sufficient evidence. Monitoring, finalization, recovery, overrides and audit records stay required.

## 11. Expired Rookie Auction study v1 · 2026-12-16

A private visual study (four frames) reuses the FAA command center. It replays the real 2026 ERA at **Tue May 26, 8 PM ET (nomination window 4 of 6)**, viewed as Real Deal Creel. Sources are read-only: MFL's public transactions export and the 2021–23 UPS draft results. No proxy maximums are shown, and nothing was written.

**What changes from FAA, and nothing else**

| Element | ERA behavior (canon §A3 and rulings) |
|---|---|
| Pool | The **confirmed** pool is the snapshot of players dropped at the extension deadline. Before the deadline the same table shows a **projected** pool, labeled as projected and never mixed with the snapshot. Projected players cannot be nominated. |
| Prior rookie contract | Context only: draft slot → salary (§A1 schedule). For an off-draft rookie the salary was wiped by MFL; the study shows "—" and the reason. |
| Nominations | One per anchored 12-hour window, optional, no fine. The six windows are shown as a strip. |
| Opening bid and lock | $1K opening; 36-hour lock, reset on each new high bid. |
| Eligibility | Every franchise, the original franchise included, on the same terms and with no preference (commissioner ruling, 2026-12-16). |
| Money | The same server formula as FAA. Not rebuilt for this May replay. |
| After a win | 1-year Vet-ERA at the bid; MYAC to 2–3 years by the September deadline; the escalator is based on the winning bid; no pre-trade extension while MYAC is open; forced retention until the summer FAA closes. |
| Calendar | The seven events (Option C), showing 2026 actual and 2027 calculated. The 2027 dates are not published or configured. |

**2026 facts the study surfaced (from MFL's log)**
- **The pool** was 26 expired rookies, dropped as commissioner batches **Fri 5/22 between 6:35 and 6:49 AM ET**. The canon target is 00:05 ET. Canon allows the commissioner route if the scheduled job times out; why that happened in 2026 isn't known from public data.
- **14 lots from 6 teams.** 12 of the 26 pool players were never nominated.
- The first nomination was Mon 5/25 at 11:56 AM; the last was Wed 5/27 at 10:41 PM (window 6); the last lot resolved Fri 5/29 at 10:45 AM.
- **Three lots went back to the original franchise:** Zach Charbonnet ($7K) and Tank Bigsby ($4K) to L.A. Looks, and Will Levis ($1K) to The Long Haulers. This is consistent with the 2026-12-16 eligibility ruling. History is not reclassified.
- **Uncertain states** reuse FAA's. ERA adds "Pool not verified": nominations stay closed and the reason is shown.

**Dependencies:** retention requirements D2/D3 (with Test Env). No new calculation was introduced.

## 12. Keith's rulings and directions · 2026-12-16 (ERA review)

### All four conflicts resolved for design purposes (Keith, 2026-12-16)
Keith confirmed every item below in his ERA review message. **Conflict 4 is now confirmed by Keith directly**, which closes the "pending one-line confirmation" item from §10. These are not reopened without materially new conflicting evidence:
1. ERA calendar under Option C.
2. FAA defined by configured calendar anchors and actual lot resolution.
3. Twelve days is the anticipated FAA scheduling window, not an automatic cutoff.
4. FAA nominations are measured by ET calendar day, not a rolling 24-hour window.
5. **The FAA final-day nomination ceiling waiver.**
6. Original franchises may nominate, bid on and reacquire their own expired rookies.

Canon corrections are coordinated through Test Env. **D1 (the final-day compliance defect) no longer depends on any commissioner decision.** Test Env coordinates its implementation, testing and release approvals.

### ERA refinements recorded for the consolidation cycle (no new ERA visual revision)
- **Event identification:** a shared auction room, but the active event must be obvious. Use a prominent event name and clear event-selection behavior. The study's navigation highlights "Free Agent Auction" during ERA; fix that in consolidation. Shared components must not present the two events as having identical rules.
- **Money and roster restrictions during ERA. Verified in code: a backend dependency, not changed here.**
  - The live ERA view (`/api/auction/live`, `auction_kind = "expired-rookie"`) returns **no team budget rows**: no available funds, no max bid.
  - The server's roster, position and money check (`auctionEligibility`) is **skipped for ERA** (the `auction_kind !== "expired-rookie"` guard, index.js ~28416 and ~28461). During ERA the only enforcement is pool membership (the `ups_era_pool` snapshot gate), the server's nomination window, and MFL's own cap.
  - The FAA 27-player reserve is therefore *not* applied during ERA, which is correct. But no ERA-specific parameters exist yet for the overall cap, outstanding auction commitments, roster limits, reserves or position eligibility, or for the consequences of forced retention.
  - The ERA study's "same as FAA" money labels were wrong and have been corrected: "MFL cap only; ERA parameters not yet defined (backend dependency)".
  - Open question for Test Env and the canon owner (not raised to Keith yet): which roster limit applies during the May offseason, and whether ERA needs a reserve at all.
- **Pool and scouting:** the pool table should use the Players/Statistics configurable columns, so owners don't leave the room for basic scouting. Candidate columns:
  - prior rookie salary, prior UPS franchise, original draft position;
  - points and PPG, positional rank, recent production, position-specific usage;
  - injury status, current auction status, contract history.

  Deeper research goes through the shared profile and Compare. No separate ERA valuation.
- **Calendar:** default to the relevant season and allow historical inspection. Distinguish actual historical milestones, future *configured* milestones, and calculated-but-unapproved dates. Never present the 2026 operational drop time (6:35 AM batches) as the intended scheduled time (00:05).
- **Results:** the winning bid and the original 1-year Vet-ERA contract stay as historical acquisition facts. Where validated, owners may also inspect:
  - later MYAC conversions;
  - current contract status;
  - current and future salary obligations;
  - retention status;
  - original-franchise reacquisition;
  - related contract actions.

  Later contract values never replace the acquisition price.
- **2026 findings:**
  - 26 eligible players;
  - 14 nominated and 12 never nominated;
  - 6 nominating franchises;
  - 3 reacquired by their original franchise;
  - Real Deal Creel won 5 players for $9K in total winning bids.

  Sent to Advanced Analytics as possible research input. There is no valuation investigation in Desktop 2.0.

## 13. Rookie Draft study v1 · 2026-12-16

A private visual study (five frames) replays the real 2026 draft at **Sun May 24, 7:15 PM ET, with pick 1.09 (Real Deal Creel) on the clock**. Sources are read-only:
- MFL draft results (order, picks, trade notes);
- MFL player data, showing only what was known on draft day (NFL draft slot, college, team);
- the 2012–2025 pick history;
- 2027 future picks.

No team's queue is read, no value score or ranking is shown, and nothing was written.

| Frame | What it shows |
|---|---|
| 1 · Live room | On the clock, next picks, my remaining picks, rookie salary owed, the full 6 × 12 board with "via" for traded picks, available prospects with Select and Queue, a private example queue (labeled), recent picks (with "entered by commissioner" where MFL records it), and a trade entry point. **Clock: "No league rule". No clock, auto-pick or skip policy is introduced.** Order: "Official (MFL draft results)". |
| 2 · My draft | Each pick's original team and trade chain, slot salary (canon schedule), taxi eligibility, contract terms (3 years; Round 1 4th-year option; Round 6 IDP only), 2027 picks (as of today, order "set after the 2026 playoffs"), cap room (upper bound: 5 salaries at that moment unrecovered), position counts. |
| 3 · Validation | The nine states Keith listed, each with the enforcing layer. Submitted and confirmed are separate states, and the screen never substitutes for the server. Contract status after the pick: pending, stamped or mismatch. MFL does not apply the UPS contract. |
| 4 · History | Existing hub capabilities kept. Real team tendencies 2012–2025 and the 2026 pick-trade paths. The hub's value scores (draft_rating, value_above_expected) are **not** shown: none is approved. |
| 5 · Commissioner | Readiness (order, Round 6 draw as a backend item, compensation and forfeited picks), live status, proxy picks with a reason, corrections (revert in MFL, then sync), contract-stamping status, per-pick audit. |

**2026 facts (MFL):**
- 72 picks, **53 entered by the commissioner** on owners' behalf.
- The draft ran Sun 5/24 from 6:41 to 11:07 PM ET; the last two picks were Monday at 6:13 and 9:44 AM.
- 16 picks in Rounds 1–5 changed hands; none in Round 6.
- Pick 5.03 had MFL position "XX" at the time.
- Rookie contracts were confirmed in the 5/31 contract review.

### Conflict 5 · Round 6 kicker and punter eligibility (raised individually; needs Keith)

| Evidence | Says |
|---|---|
| Canon §A1 line 105 | Round 6 is "IDP only. Kickers and Punters are NOT eligible (the prior PK/PN expansion was reversed in 2025)" |
| Canon line 2022 | Credits the reversal to Keith: "Round 6 PK/PN eligibility REVERSED … History (Keith v13)". Lines 127, 904 and 2050 repeat it (2050: "strict IDP-only in 2026", yet the 2026 Smack pick stood) |
| Decision register DR-ROOKIE6-01 (SETTLED 2026-11-23) | The 2022-06-25 in-person vote (reported 8-1) made K/P eligible immediately. A 9-0 decision forfeits an *offensive* Round 6 pick. The 2025 reversal is "not_established" (the register's search for a source found none). The row covers history only and sets **no forward rule**, so asking about 2027 does not reopen it ("zero K/P picks in 2025 does not prove a reversal") |
| Draft history (MFL) | K/P picks in Round 6 that stood: 2022 Araiza (P), 2023 Moody (K) and Baringer (P), 2024 Tory Taylor (P), **2026 Trey Smack (K, 6.03, Gride, entered by the commissioner; still rostered with a stamped rookie contract)**. The one offensive pick (2022 Philips, WR) was dropped. None in 2025 |
| Code | `/api/pick` blocks `{QB, RB, WR, TE, PK, PN}` in Round 6 (`index.js:23250`). **A 2027 K/P pick made through the app would be refused**, unlike 2022–2026 practice |

**Options**
- **A (recommended): K/P eligible in Round 6; offense not eligible.** This matches the 2022 vote, every year of practice since, and the 2026 pick that stood. It needs a canon correction that removes "reversed in 2025", and a code change dropping PK/PN from the deny list. Both go through Test Env: canon lines 105, 127, 904, 2022 and 2050; `R6_BLOCKED_POSITIONS` (`index.js:23247`) with updated error text; and a new register row that supersedes nothing (DR-ROOKIE6-01 stays as history).
- **B: K/P not eligible from 2027.** This would be a new rule, announced before the 2027 draft. The 2026 Smack pick stands, and history is not reclassified.
- **First, one recall question for Keith:** do you remember ruling a 2025 reversal (canon cites "Keith v13")? The register's source search already ran and found none, so it is not repeated. Your answer, or no recollection, leaves A or B as the real choice.

The offensive-pick forfeiture (9-0) is settled and is not part of this question.

## 14. Keith's Rookie Draft review · 2026-12-16

### Conflict 5 · Round 6 eligibility: CONFIRMED (Keith, 2026-12-16)

Kickers and punters are eligible in Round 6. This **confirms an existing rule, established by league vote; it is not a new rule for 2027.**
- Eligible: IDP, kickers and punters.
- Not eligible: offensive players.
- The Round 6 pick-trading restriction is unchanged.

This matter is settled. The claimed 2025 reversal is not researched further.

**Terminology (Keith, 2026-12-16):** "We allow kickers and punters; I consider them IDP, so that might be the confusion." In UPS usage, **"IDP" in the Round 6 rule includes kickers and punters**: every non-offensive position (DL, LB, DB, PK, PN). The canon's "IDP only, K/P not eligible" most likely came from reading IDP in the narrow defense-only sense. Canon and on-screen wording should say "IDP (DL, LB, DB), kickers and punters" or "non-offensive players", never a bare "IDP only".

**Follow-through goes to Test Env** (the canon, register and worker owner):
- correct the canon at lines 105, 127, 904, 2022 and 2050;
- add a decision-register row that records this confirmation; DR-ROOKIE6-01 stays as history;
- in the pick route, block only offensive positions in Round 6, and update the error text;
- make the Round 6 check fail closed for an unknown position (D7).

The §13 options (A, B and the recall question) are closed.

### How UPS actually drafts

UPS runs a **live** rookie draft. Owners announce their player, and the commissioner usually enters it, because that is faster. The 2026 count (53 of 72 entered by the commissioner) is **deliberate practice, not an owner usability problem**. That makes the commissioner console a primary journey. Three complementary experiences are needed, all synchronized with the official MFL draft.

| Experience | Requirements |
|---|---|
| **Commissioner Draft Console** | The current pick's franchise is preselected. Rapid player search, then select, confirm and advance automatically to the next pick. Minimal clicks and dialogs. Traded picks, eligibility (incl. Round 6), corrections, exceptions, compensation and forfeited picks are handled inline. MFL confirmation is read back. Contract-stamping status. An audit that separates **the franchise making the pick** from **the person entering it** |
| **Live Draft Presentation** | Full screen for a TV or large monitor. Large franchise marks (within Identity Studio standards), the current pick, recent and upcoming picks, original vs current owner on traded picks. Updates automatically on MFL confirmation. **No private rankings, queues or strategy.** Marquee-event quality |
| **Owner experience** | Follow live on desktop or phone. Private research, rankings and preparation. Remaining picks, contract costs, roster needs, available players. Submit their own pick where authorized |

### Existing Rookie Draft Hub reconciliation (`site/rookies/`, read 2026-12-16)

| Hub capability today | Where it lives in Desktop 2.0 | Reuse / new |
|---|---|---|
| Live Draft board (6 × 12 grid), on-the-clock panel, prospects list, My Team, My Queue | Owner room; Commissioner Console; Presentation (board only) | Reuse the data and logic. The board must accept **variable round lengths** (compensation 1.13 and 3.13, forfeits) instead of a fixed 6 × 12 |
| Prospect data (`rookie_prospects_2026.json`): NFL draft round/pick/team, college, age, height, weight, UPS rookie ADP over N mocks, multi-source ADP (MFL rookie, dynasty and mock; FantasyCalc, KTC, DynastyProcess, Sleeper, FantasyPros), consensus rank and range, source ranks, `zap_score` | Owner Prospects tab, plus the shared Players profile and Compare | **Reuse.** ADP and consensus rank are third-party facts, labeled by source and date. `zap_score` is a model output that needs approval, so it is held, not removed. Source licensing for redistribution follows the standing rule |
| Live MFL profile enrichment (`/api/player-bundle`) | Shared Players profile | Reuse |
| Historical Picks (2012–2026, 1,007 picks) with 3-year outcomes | History | Reuse the facts (points, starts, PPG, positional rank). **Grading** (`draft_rating`, tier Smash/Hit/Contrib, `value_above_expected`, NET, Win-Impact, AP vs E+P) stays as established research, **labeled "UPS research metric"** and separated from facts. Methodology changes go to Advanced Analytics. Nothing is removed |
| Team Tendencies (franchise drafting profiles 2012–2025, league benchmark) | History → Franchises | Reuse. Comparisons need eras, ownership changes and pick counts accounted for (Advanced Analytics) |
| Draft-day trades (2018–2025), Incoming Trades panel, commissioner trade processing | History; Trade War Room entry point; Console | Reuse. Processing stays on the existing server path, with no new write route assumed |
| Future Draft Picks (with forfeit check), franchise assets | My Draft; History | Reuse |
| Projected slot (`projected_slot_label`) | My Draft → "Conditional order" | Reuse, but label it **estimate, not official**, kept separate from the official order (the §5 defect: it currently presents as fact) |
| R6 Order Selection (random draw, announce, apply order) | Commissioner Console → Readiness; History → Round 6 order | Reuse the flow. The draw moves to the server, seeded and auditable (backend item) |
| Calculations tab (salary scale, tier method, Win-Impact, draft rating, correlations) | Rules & Help / methodology pages | Reuse as documentation |
| Simulation mode (commissioner toggles live vs simulation via draft status) | Commissioner Console → Rehearsal; Owner → **Mock draft** | Reuse. Mock draft is kept explicitly |
| **Pick clock** (minutes saved in the browser) and **queue auto-pick** (browser session toggle) | **Hidden from the redesign until a league rule exists** | They already exist client-side. Owner-facing clock and auto-pick are **not carried forward** without a rule. Keith to confirm in the formal review: keep a commissioner-only optional timer? |
| Queue saved in the browser, keyed by **franchise** | Owner private queue | **Correction to study §13:** the queue is not "saved to your account". It lives in one browser, per franchise, so co-owners don't share it and it doesn't sync across devices. A synchronized private queue is new functionality and inherits the franchise-vs-individual identity limitation |
| Commissioner proxy pick (pick on a team's behalf) | Console | Exists via the same pick route. **New:** an audit field recording who entered the pick; read-back confirmation |
| Live presentation mode | — | **New** (a full-screen, read-only board) |
| Contract-stamping status per pick | Console; My Draft | **New** (the repair defect is with Test Env) |
| Selected-prospect preview before submit | Owner room; Console | **New** (a compact profile card) |

### Refinements recorded (no new visual revision)

1. **The board** shows full names (no truncation), and distinct states for done, upcoming, mine, traded and current. Franchise marks follow Identity Studio standards. Rounds can have variable lengths.
2. **Prospect research** draws on college production and development, athletic testing, NFL draft capital, historical and current ADP, depth charts and opportunity, position-specific views (IDP, K, P), historical rookie comparisons, and private rankings and queues. It uses shared Players, Statistics and Compare components. Metrics that depend on xFP or Advanced Analytics are listed as dependencies, never invented here. A data inventory for college and athletic data is a first-pass item. No such source is in the repo today besides height, weight and age.
3. **The cap view in My Draft** separates:
   - gross rookie salary;
   - counted cap (taxi is $0);
   - taxi-eligible salary;
   - active-roster requirements;
   - future years and Round 1 options;
   - pending vs stamped contracts;
   - **contracts already acquired** vs **the potential cost of remaining picks**.

   A reconstructed upper bound is never shown as money an owner can spend: in a replay it is labeled historical, and the live view uses the server's figure.
4. **History research** handed to Advanced Analytics:
   - hit rates by round, slot and position;
   - rookie-contract production;
   - contribution relative to salary;
   - franchise drafting performance;
   - outcomes of traded picks;
   - NFL draft capital vs UPS outcome.

   No competing valuation or grading method is created here.
5. **Commissioner journeys** are tested as a primary path: proxy pick, verify the franchise and slot, eligibility exceptions, corrections, MFL acceptance, pending or incorrect contracts, forfeits and compensation, audit without slowing the event.
6. **Replay accuracy:** every panel states its as-of date (draft day vs today). Defect numbers, enforcement notes and open research live in docs and contextual help, not in permanent production cards.

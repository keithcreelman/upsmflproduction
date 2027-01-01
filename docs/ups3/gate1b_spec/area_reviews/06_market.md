# Area review 06 · Market (free agents, bids, trades, Trade War Room)

- **Status:** opened 2026-12-16 at Keith's direction ("Market and the Trade War Room should receive particular attention because of their integration with scouting, contracts and salary-cap management").
- **What is in it now:** an inventory and an independent challenge to the specification (Document 2 §5). The visual study follows.
- **Authority:** Gate 1B documentation only. No implementation, merge or deploy is authorized.

## 1. The jobs

An owner comes to Market to:
1. find and acquire a free agent (blind bid, first-come add);
2. see whether bids won;
3. build, send, answer or counter a trade;
4. list or browse players on the block;
5. review trade history.

Each job depends on three things the owner must not have to reconstruct elsewhere:
- **scouting:** Players and Statistics data;
- **contracts:** Front Office;
- **cap:** the league's cap math.

## 2. What exists today (verified on `main` and the Beta branches, 2026-12-16)

| Surface | What it does | Writes |
|---|---|---|
| **Desktop Trade War Room** (`site/trades/trade_workbench.*`, embedded in MFL as `MESSAGE6`) | Two-team builder (players, picks, cap money, pre-trade extensions); offers (accept, decline, counter, revoke); three-team builder; outbox | MFL (proposals, actions; on accept: salary adjustment, extension contracts, taxi demotion); D1 for three-team trades |
| **Desktop Home hub** (`site/team_operations/`) | Read-only waivers panel (Keith's 2026-08-10 ruling sends bid writing to the phone app); "On The Block" editor; links to the War Room and MFL pages | Trade block → MFL `tradeBait`, D1 notes **and a public Discord post** |
| **Desktop player modal** (`site/shared/player_actions_native.js`) | Add to block | Same trade-block write |
| **Desktop Front Office** | Trade button opens the War Room **without the player preselected** (preselect parked). The older Roster Workbench did preselect | none |
| **Desktop free agents** | None of its own: the header's Add/Drop opens the phone app | n/a |
| **Rookie Draft hub** | Its own trade dialog (pick trades) | MFL trade routes |
| **Phone app 1.0** (`site/m`) | `#players`: free-agent browser, blind-bid plan, first-come adds. `#league/trade`: inbox, two- and three-team builders, outbox. `#league/otb`: league trade block (read) | MFL bids, adds, trades, block |
| **Mobile 2.0 Beta** (`apps/mobile2027`, Beta branches, test league) | Market (R14): search-first pool, Bid/Add/lock per row, bid groups. Trades: one pending list plus propose/review/counter. **Lineup impact** by week (`tradeimpact.js`) | Same routes as the phone app |
| **Native MFL pages still linked** | add/drop, trade offer page (style patch), league trade block, transactions | MFL |

**One cap authority already exists:**
- `worker/src/cap_math.js` and `trade_cap_authority.js` are shared with Front Office: taxi at $0, injured reserve at half, a blank salary treated as unresolved.
- Extension price and eligibility come from `extension_pricing.js` and `extension_eligibility.js`, re-checked at accept.
- Trade deadline: `trade_deadline.js`. Contract deadline: one resolver (`resolveContractDeadlineUtc`).
- Cap money in trades is capped at 50% of non-taxi salary sent.

## 3. Independent challenges to the specification and to earlier recommendations

1. **"Lineup impact (exists in Mobile 2.0)" is inaccurate.**
   - It exists only in the 2.0 **Beta** (`tradeimpact.js`), not in the live phone app.
   - Desktop 2.0 should reuse that calculation, not write a third one.
2. **Builders: one engine, not a fifth builder.**
   - Today there are four or five trade builders: desktop two-team, desktop three-team, phone two- and three-team, Beta, and the rookie hub dialog.
   - Desktop 2.0 should present **one** builder on the War Room's server-checked engine. The rookie hub's pick-trade dialog should become an entry point into it, not a separate builder.
3. **Trade block: one editor.**
   - Four places overwrite the whole list: Home, the player modal, the phone sheet and MFL.
   - Desktop 2.0 has one editor (Market › Trade Block); everywhere else links to it.
   - It must say before posting that the list goes to MFL and **posts publicly to Discord**. A whole-list overwrite must never silently drop players added elsewhere.
4. **Scouting in the builder is missing.**
   - The War Room shows salary and contract only: no PPG, ranks, usage, partner's block or lineup impact.
   - Proposal: each player row in the builder uses the shared Players row (PPG and Points rank with the §8.1 rules, recent usage, contract labels from area review 04 §8.4), plus "Open in Compare".
   - **Value or ADP is not shown** until the source questions (#1757) and the trade-grader work (#1343, #1568; valuation tabled in #1637) are resolved.
5. **Contract and cap in the builder use the existing authorities.**
   - Pre-trade extension prices come from `extension_pricing.js`; resulting cap room from `trade_cap_authority`. The browser never computes them.
   - The desktop's own tag-deadline guess (Memorial Day − 4, in `trade_workbench.js`) is replaced by the one resolver.
   - Open issues to respect, not fold in: #1533 (trade-acquired players miss the extension window), #1573 (extension prices for pickups and trade acquisitions).
6. **Front Office → Trade should preselect the player.** It is a small, already-identified gap (parked). In Desktop 2.0 every "Propose trade" entry (profile, Players row, Front Office) opens the builder with the player selected.
7. **Free Agents should be the Players table, not a new pool.**
   - The Free Agents tab is the shared Players table filtered to "available", with Market columns (window, lock, Bid or Add).
   - The watchlist's tags ("waiver target", "auction target") filter it.
   - Recent production follows the Statistics rules (games in the window, minimum shown). The specification's warning about "Last 4 PPG" ranking one-game players first is handled by the PPG minimum.
8. **Server checks before desktop writing.** The specification's "Backend fix first" items stay. Open issues #1654 and #1655 (add/drop server check; cap before and after) are prerequisites for any desktop add.

## 4. Decision to raise (one, when Market is presented)

**Desktop bid writing.**
- On 2026-08-10 Keith made the desktop waivers panel read-only and sent bid writing to the phone app. Document 2 §5 gives Desktop 2.0 a Free Agents tab with **Bid or Add per row**.
- Either Desktop 2.0 writes bids again (on the same server routes, after the server checks above), or it stays read-only and links to mobile.
- This decision is recorded here and will be put to Keith with the Market study, not assumed.

## 5. Visual study (private, 2026-12-16; four frames, real data, read-only)

| Frame | Shows | What it demonstrates |
|---|---|---|
| 1 · Free Agents (Dark) | Status strip (2026 cap room, active roster against MFL's roster size of 30, taxi and IR, window from the server, injury-status time) and the Players table filtered to "not on a UPS roster" | No separate pool: recent and season production, opportunity change, snap %, target share, the shared injury chip, watch, Bid. Saved views shared with Statistics |
| 2 · Trade War Room builder (Light) | An example built from each team's own trade block, **not an offer**: CeeDee Lamb (Real Deal Creel) for Blake Corum (Blake Bombers) | Scouting rows; contract with what happens after 2026; the 2026 cap check **blocking** the trade (Blake Bombers would be $59K over; traded salary can cover at most $32K); lineup before and after |
| 3 · Trade Block, Offers, History (Dark) | The league trade block (4 teams), one editor with the public-post warning, offers as structure only, recent trades | One block editor; private offers aren't read; trade history with each player's production |
| 4 · Results (Light) | Week 15 blind-bid runs, Thursday to Sunday at 9 AM ET: 25 winning bids with amounts and drops | Only winning bids exist in MFL's export. "Your bids that lost, and why" needs the pre-run snapshot, and the tab says so |

### 5.1 Further challenges from the study

1. **Merge First-Come Adds into Free Agents.**
   - It is the same pool with a different button: "Bid" in the bid window, "Add" during first-come hours, both decided by the server.
   - Market's tabs become Free Agents · My Bids · Trade War Room · Results. Trade Block, Offers and History sit inside the War Room.
2. **Closed windows are a real state.**
   - On 2026-12-16 the trade deadline has passed.
   - The builder needs a stated closed state. Whether owners can draft trades while trading is closed is a product question and is not assumed.
3. **Lineup impact out of season.**
   - The Beta's method uses MFL weekly projections, which don't exist in the offseason (when most trades happen).
   - Out of season, the panel shows the same best-lineup calculation from last season's points per game, labeled descriptive.
   - The contract panel ("after 2026") matters more then: in the example both players' contracts end after 2026.
4. **Cap check before Send.** The study's example would be refused for cap. The builder states the reason and the traded-salary limit before Send. Cap figures come from the shared cap module. The study's own figure uses the documented formula (roster salaries + half of injured-reserve salaries + adjustments).
5. **Trade-block editing becomes a merge.** Today every editor overwrites the whole list (proposal: the server merges by player). Saving still writes to MFL and posts publicly to Discord, and the screen says so first.

## 6. Review rulings · 2026-12-16 (Market architecture accepted as a working foundation)

**Ruling (Keith):**
- **Desktop acquisitions.** Native desktop blind bidding and first-come adds are the intended Desktop 2.0 direction: create, edit and cancel bids; conditional groups; priority; required or conditional drops; first-come adds; confirmation; results; history.
- **Until then:**
  - The existing read-only desktop panel stays until the backend validations and implementation approvals are complete.
  - Reuse the validated server routes. No second acquisition engine.
  - No write-route change or deployment is authorized. This is product direction only.
- **Pool and actions.** One pool, with First-Come Adds merged into Free Agents. Actions follow the authoritative window and eligibility (Bid, Add, Locked, Unavailable and others). The server validates at submit.
- **Trade War Room:**
  - One engine, keeping every existing capability.
  - Four dimensions: competitive, financial, dynasty, validity.
  - An offseason comparison is historical, never a forecast. No competing valuation model.
- **Closed windows.** Private hypothetical trades are the working preference. They must be clearly distinguished from drafts, offers and trades that can't be submitted, revalidated when trading opens, and never used to bypass the deadline.
- **Trade block.** One editor. The merge must support adds and removals and must not let a stale editor overwrite. The owner must know whether saving posts to Discord. No new publishing path.

### 6.1 What the backend does today (verified in code, 2026-12-16)

| Area | Exists | Server enforces | Warns or app only | Not present |
|---|---|---|---|---|
| Window and availability | `GET /api/waivers/state`, `/api/waivers/availability`, `/api/waivers/pending` (MFL pending claims, read live) | — | — | — |
| Blind bids | `POST /api/waivers/bbid-plan`: each submitted group replaces that group at MFL; an empty group clears it; order = priority | Window or blackout, group number and duplicates, bid > 0, minimum and increment (when MFL reports them), drop on roster, ERA retention on the drop | Cap and roster size (warning) | Separate edit, cancel and priority routes (not needed: resend the group) |
| First-come adds | `POST /api/waivers/fcfs` | First-come window, kickoff lock, player not already rostered, drops on roster, retention | Resulting cap and roster (draft PRs #1654 and #1655 would refuse) | — |
| Locks MFL enforces | Game lock, dropped-player lock (canon: until the first run 24+ hours after the drop) | MFL at the run | — | — |
| Bid-plan snapshot | Drafts on the device only (phone app and Beta browser storage) | — | — | **No server snapshot of bid plans before a run.** It would be new |
| Results | MFL transactions; D1 `ups_add_events` (awarded adds); one league-wide Discord results post per run, whose misses section reads MFL's processed-waivers page | — | — | Per-owner result notices |
| Trades | Two-team proposals and actions (accept, reject, revoke, counter); staged two-team (flag off); three-team (partners accept by Discord DM); current and future picks; traded salary; pre-trade extensions (re-checked at accept); compliance preview (writes nothing) | 50% traded-salary rule, asset ownership, loaded-contract checks, hard cap at accept, extension eligibility | Roster counts (warning); tag, MYM and Vet-ERA gates (app) | Server-side trade drafts. The trade lock is enforced by MFL, not by the UPS routes |
| Trade planning | Builder state already kept in browser storage; share and preload link parameters | — | — | A server scenario store (not needed for a private, device-local draft) |
| Trade block | `/api/submit-trade-bait`: replaces the whole list at MFL; notes in D1; 256-character note limit | Signed-in team only | — | Revision check. **Every save posts to Discord**, including a dry run (by design, to test the channel) and unchanged saves |

### 6.2 Study, revised (private, seven frames)

1. **Free Agents.** Action states legend (Bid, Add, Locked, Restricted, Unavailable). The label is the server's answer for your team.
2. **My Bids: build.**
   - Two conditional groups with priorities and a drop per player.
   - The result if your first choices win (salary and cap after, before drop costs).
   - Each check labeled by who enforces it: server refuses, server warns, MFL enforces.
   - An example plan only; real plans are private.
3. **My Bids: edit, cancel, results.**
   - Edit, reorder or cancel resends only that group (the existing route).
   - Your real winning bids.
   - Loss reasons labeled Confirmed, Inferred or Unknown. Other teams' losing bids are never shown.
4. **Trade builder.**
   - Players, a future pick and traded salary at the 50% limit.
   - Panels: Competitive (labeled "2026 production comparison: historical, not a forecast"), Financial (cap, 2027 salary, recorded guarantees), Dynasty (contract end paths, draft capital, age from MFL birthdate), and "Can it be sent?" (every rule with its enforcer).
   - The example is refused for cap.
5. **Planning while closed.**
   - Four states: hypothetical, saved draft, submitted offer, can't be submitted now.
   - A three-team draft with cap for all three teams.
   - Revalidated when trading opens.
6. **Trade block.**
   - One editor with adds and removals.
   - A conflict notice when MFL's trade-block time moved since the editor opened.
   - The Discord notice, and a "Propose trade" entry from every listed player.
7. **Results.** The week's blind-bid runs.

### 6.3 Challenges and proposals

1. **Bid-loss reasons.**
   - "Another team won him at $X" is confirmed (public transactions).
   - MFL's processed-waivers report is already read for the league's results post; its wording must be validated before it is called confirmed.
   - "Group already won" is inferred and needs the plan as it stood before the run.
   - A server snapshot of each owner's submitted plan would be **new** and needs its own decision. It must not become a second bid or notification system.
2. **Trade-block concurrency.**
   - MFL's trade-block export carries a per-team timestamp. The server can use it as the revision check: read the list and time, apply this editor's explicit adds and removals, and refuse if the time moved unless the owner reviews it.
   - Today three UPS editors read, change and send back the whole list. One of them appears to send a name only for the changed player, which the server's name check should refuse (unverified; recorded, not fixed here).
3. **Duplicate trade-block announcements.**
   - Proposal: the existing announcer fires only when a save adds a player.
   - Unchanged saves and removals don't post.
   - No new path. A dry run is never treated as side-effect free.
4. **Planning storage.** The War Room already keeps its state in browser storage and supports preload links, so a private draft needs no new infrastructure. A server-side draft would be new and is not proposed.
5. **The trade deadline is enforced by MFL**, not by the UPS routes. The builder must still show the closed state from the server's deadline module and disable Send. Planning never sends.
6. **Age** comes from MFL's player birthdate (already shown on profiles). The trade pages don't use it today.

## 7. Market V2 accepted as a working foundation · 2026-12-16: remaining requirements (recorded; no new visual revision now)

### 7.1 My Bids
1. **Financial preview across outcomes.**
   - Groups are conditional and order decides, so the preview must cover the possible winning combinations, not only "first choices win": each group can end with any one of its players or none.
   - Show the range: best case, worst case and the selected scenario.
   - The first-priority scenario must never be presented as the only outcome.
2. **Drop penalties.** The preview includes the dead-money cost of each planned drop, taken from the server's drop preview (the same calculation Front Office uses). The study's "before drop costs" placeholder is not acceptable in the build.
3. **Estimate vs authority.**
   - Every figure computed in the browser is labeled "Estimate".
   - The server's validation result is shown separately as "Checked by the server at <time>".
   - MFL's run decides.
4. **Preserve current behavior.**
   - One group replaced per submit; an empty group clears it; order is priority.
   - The same drop in two groups is a note, not a block (released 12-10).
   - Plans are private to the team.
   - No other team's bids are ever read or shown.

### 7.2 Trade War Room
1. Keep the four dimensions (competitive, financial, dynasty, validity) and private offseason planning.
2. **Historical lineup comparison** is always labeled "historical production comparison, not a forecast".
3. **Deadline enforcement on the UPS side.**
   - Today the UPS trade routes don't check the deadline; MFL refuses.
   - A disabled Send button is **not** enforcement.
   - Routed to the backend workstream as a review item: the proposal, accept and three-team routes check the server's trade window before calling MFL, using the existing `trade_deadline.js`.
   - Not implemented here.
4. **Three-team transactions.**
   - Revalidate at each acceptance and again at execution.
   - Each partner's acceptance is recorded.
   - **Partial failure:** if one leg fails at MFL after another succeeded, the state is shown and the commissioner is alerted. Nothing is silently retried.
   - Final confirmation is shown to all three teams.
   - To verify with the backend workstream: how the existing three-team route executes (single MFL call vs sequential legs).
5. **Drafts and share links must not leak plans.**
   - A saved draft stays on the device.
   - A share link that encodes the draft in the URL exposes it to whoever gets the link and to any log that records the URL.
   - The build shows a warning before sharing.
   - Share links never post anywhere automatically.
   - Review whether the existing preload parameters carry anything beyond player and team IDs.

### 7.3 Offers (not yet shown in the study)

The refinement or integrated prototype must demonstrate:
- incoming and outgoing offers;
- counter, accept, reject and revoke;
- the receiving owner's view, with the same four dimensions from their side;
- cap acknowledgement and drop selection at accept.

No existing capability is dropped.

### 7.4 Trade block
1. Keep explicit adds and removals, the revision check and conflict handling (06 §6.3).
2. **Announcements.**
   - Post only on a meaningful change. Never for an unchanged save. No duplicates.
   - **Note changes:** a changed "looking for" note doesn't post on its own. It's included in the next post triggered by an added player. Open for Keith if he wants note-only changes announced.
3. **A dry run that posts publicly is not side-effect free.**
   - The trade-block dry run posts to Discord by design.
   - It must never be used as a test.
   - Routed to the backend workstream: dry run should not post publicly (or post only to a test channel, clearly marked).

## 8. Next

A focused private study:
- Free Agents as the filtered Players table;
- the bid group;
- one builder with scouting and contract rows and lineup impact;
- offers;
- trade block with the public-post warning;
- results.

All of it on real 2026 data with no writes, in Dark and Light.

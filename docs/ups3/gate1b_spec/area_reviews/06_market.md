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

## 5. Next

A focused private study:
- Free Agents as the filtered Players table;
- the bid group;
- one builder with scouting and contract rows and lineup impact;
- offers;
- trade block with the public-post warning;
- results.

All of it on real 2026 data with no writes, in Dark and Light.

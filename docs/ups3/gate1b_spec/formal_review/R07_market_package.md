# R07 · Market: formal review package

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** Gate 1C, Gate 2, implementation, write-route changes, merging and deployment are not authorized. PR #1754 stays unmerged.

## Baseline (applied, not reopened)

**Area review 06** ([06_market.md](../area_reviews/06_market.md)):
- §6 rulings (2026-12-16):
  - native desktop bidding and adds are the intended direction;
  - the read-only panel stays until the backend validations are done;
  - one pool;
  - one trade engine with four dimensions;
  - private closed-window planning;
  - one trade-block editor.
- §7: the Market V2 requirements.
  - **My Bids:** the outcome range, drop penalties, estimate vs authority, and today's behavior kept.
  - **War Room:** historical labels, server deadline enforcement, three-team handling, draft and share privacy.
  - **Offers.**
  - **Trade block announcements.**

**Cross-product foundations:**
- **R03 Front Office:** the one contract and cap authority.
- **R04:** G4 win-probability gates.
- **R05:**
  - PL1: contextual sheets; Bid/Add and Propose trade open Market.
  - PL3: Players table.
  - PL4: shared Compare.
  - PL5: browser-local privacy.
- **R06:**
  - ST2: periods and games.
  - ST5: no valuation composite; contracts only from Front Office services.
  - ST6: only cleared sources; no grandfathering.

**Visual foundation:** the existing private Market V2 study (seven frames, 2026-12-16, real data, read-only). **No new design cycle is proposed.** §7.3 Offers is the only frame the study is still owed.

## 1. Today (verified on `main`, 2026-12-16 and 12-17)
| Surface | Market capability |
|---|---|
| Desktop Trade War Room (`site/trades/`) | **Builders:** two-team and three-team, covering players, picks, traded salary and pre-trade extensions.<br>**Offers:** accept, decline, counter, revoke.<br>**Other:** outbox; builder state stored in browser storage; preload links |
| Desktop Home | Read-only waivers panel (Keith's ruling, 2026-08-10); On The Block editor |
| Phone app (`site/m`) | **Free agents:** blind-bid plan and first-come adds.<br>**Trades:** inbox, builders, outbox.<br>**League trade block:** read |
| Mobile 2.0 Beta (`apps/mobile2027`) | **Market:** search-first pool; Bid, Add or Locked per row; bid groups.<br>**Trades:** pending list plus propose, review and counter; lineup impact (`tradeimpact.js`) |
| Server | **Waivers:** `/api/waivers/state`, `availability`, `pending`, `bbid-plan`, `fcfs`.<br>**Trades:** trade routes with the 50% traded-salary limit and pre-trade extensions re-checked at accept.<br>**Trade block:** `submit-trade-bait`, which replaces the whole list and posts to Discord on every save |

## 2. Recommendations (MK1–MK7)
| # | Recommendation | Why |
|---|---|---|
| MK1 | **Structure:** Market = Free Agents · My Bids · Trade War Room · Results. Trade Block, Offers and History sit inside the War Room.<br>**Free Agents:** the shared Players table (PL3) filtered to "available", plus Market columns (window, lock, action state), using R06 periods and the PPG minimum. First-come adds are merged in.<br>**Actions:** the label is the server's answer for your team: Bid, Add, Locked, Restricted or Unavailable. | One pool, one table, one rule set. Accepted 12-16. |
| MK2 | **Desktop acquisition writing is staged and gated, not a launch blocker.**<br>**Launch:** the existing read-only desktop panel plus "Bid on phone" stays, as the approved fallback.<br>**Native desktop bids and adds** turn on only after these prerequisites:<br>- add/drop server checks (draft PRs #1654, #1655);<br>- a drop-penalty preview from the server;<br>- an outcome-range preview;<br>- a separate implementation and release go.<br>**Routes:** the same routes. No second acquisition engine. | Keeps the 12-16 direction without making Desktop 2.0 launch depend on write-route work |
| MK3 | **Results and loss reasons.**<br>**Launch:** your winning bids, plus the league's results, plus a loss reason marked Confirmed only when public transactions prove it (for example, another team won him at $X). Otherwise "Unknown".<br>**Not at launch:** a server snapshot of submitted plans, needed for "group already won" reasons. It would be new storage, so it gets its own decision later.<br>**Never shown:** other teams' losing bids. | Honest results without new infrastructure |
| MK4 | **Trade War Room: one engine, four dimensions.**<br>- **Competitive:** R06 statistics with the period labeled.<br>- **Lineup impact:** reuses the Beta `tradeimpact.js` calculation. In the offseason it shows "historical production comparison, not a forecast".<br>- **Financial:** cap, salary schedule, guarantees and pre-trade extension prices from the Front Office and `trade_cap_authority` services only. #1533 and #1573 are respected, not folded in.<br>- **Dynasty:** contract end paths, draft capital and age (MFL birthdate). **No value or ADP score** (ST5, ST6, #1757; trade grader #1343, #1568, #1637).<br>- **Validity:** each rule with its enforcer, and the cap reason given before Send.<br>**Entry points:** every "Propose trade" entry preselects the player. The rookie hub's pick-trade dialog becomes an entry point. | No new valuation; one engine replaces about six builders (X10) |
| MK5 | **Planning and three-team trades.**<br>**Four states:** hypothetical, saved draft (on this device), submitted offer, can't be submitted now. Planning never sends, and drafts are re-checked when trading opens.<br>**Share links:** warn first and carry IDs only.<br>**Three-team trades:** re-checked at each acceptance and at execution.<br>**Partial failure:** shown, with a commissioner alert; never silently retried.<br>**Deadline:** the server-side check (§7.2 #3) is routed to the backend; a disabled button is not enforcement. | Recorded requirements, given one place in the build |
| MK6 | **Trade block: one editor.**<br>**Saving:** explicit adds and removals, merged on the server, with MFL's per-team trade-block time as the revision check.<br>**Announcements:** post only when a player is added. Note-only changes ride along with the next post. No duplicates.<br>**Testing:** the dry run must not post publicly (backend item).<br>**Other entry points** (Home, player modal, phone) link to this editor. | Removes the overwrite risk and the duplicate posts |
| MK7 | **Desktop and Mobile consistency.**<br>**Kept as they are:** the phone app's bid, add, trade and block flows, and the Mobile 2.0 Beta Market.<br>**Shared on both:** the same action states, windows, cap figures and traded-salary limit, from the same server.<br>**Acceptance:** a parity matrix (§6) and an acceptance framework, proposed as P48 after the ruling. | The PL7 / ST7 standard |

## 3. Evidence
- **Study frames 1–7:** private Market V2, 2026-12-16.
  - The cap check in frame 4 refuses the example trade for cap.
  - Frame 7 shows real Week 15 winning bids (25 winning bids, Thursday to Sunday runs).
- **Backend verification:** AR06 §6.1 checked the server routes in code. Key findings:
  - the trade deadline is enforced by MFL, not the UPS routes;
  - every trade-block save posts to Discord, including dry runs;
  - there is no server snapshot of bid plans.
- **Server prerequisites:** #1654 and #1655 are open draft PRs (checked 2026-12-17).

## 4. Alternatives
| Item | Alternative | Why not |
|---|---|---|
| MK2 | Make native desktop bidding a launch requirement | Ties launch to write-route work that isn't approved. The read-only fallback is already approved and must not be silently removed. |
| MK2 | Drop desktop acquisitions entirely (always link to phone) | Contradicts the 12-16 direction |
| MK3 | Build the plan snapshot for launch | New storage and new privacy surface. Loss reasons can launch as Confirmed or Unknown. |
| MK4 | Show a trade value or grade | No approved model (ST5). Source rights are open (#1757). |
| MK6 | Keep whole-list overwrite with a warning | Silent loss of players added elsewhere |

## 5. Disagreements and constraints
1. **MK2 narrows "native desktop bidding" from a launch feature to a gated stage.** This is a challenge to how the 12-16 direction could be read. The direction stands; I recommend it not block launch.
2. **P10, competitive fairness:** I recommend **no** proactive acquisition alerts at launch (for example, newly dropped players). Owner-configured filters and the watchlist are fine. Alerts change who sees information first, which is a league fairness ruling, not a design detail.
3. **Server-side deadline checks and the dry-run-posts-publicly fix** are backend items. They are outside Desktop 2.0 design and need their own go. Until fixed, the dry run must never be used as a test (CHANGE_PLAYBOOK §0).
4. **Three-team execution:** whether MFL runs it as one call or as sequential legs is still unverified (AR06 §7.2 #4). The partial-failure design depends on the answer.
5. **The Offers frame (§7.3) is still owed.** It would be a single focused addition to the V2 study, not a new cycle, and is produced only if Keith asks.

## 6. Gate 1A capabilities and parity
| Row | Capability | Disposition |
|---|---|---|
| B27 | Trade War Room | MK4: one engine, every capability kept |
| B28 | Trade-offer DMs | Retained; the link opens Offers |
| B29 / X4 | Trade block and editor | MK6 |
| B30 / X5 | Waivers and FCFS; Home read-only panel | MK1 and MK2. The panel stays until the gated stage |
| B31 / X11 | Transactions; "which bids won" | League › Transactions; Market › Results (MK3) |
| X7 | Three-way trades, Offer Review, Salary Reconciliation | MK4 and MK5. Offer Review and Salary Reconciliation are listed explicitly as kept |
| X8 | Open in Trade Hub from FO | Preselected builder (MK4) |
| X9 | Trade grader | Deferred (#1343, #1568, #1637) |
| X10 | About six trade builders | One engine (MK4) |
| X38 | Mobile Team › Trades | Retained (MK7) |

**Capabilities removed by R07:** none.

**Withheld at launch:** desktop bid writing (staged), plan-snapshot loss reasons, trade value.

## 7. Questions for Keith (all together)
1. **MK1:** Market tabs and one pool as described?
2. **MK2:** Native desktop bidding staged behind its prerequisites, with the read-only panel plus "Bid on phone" at launch?
3. **MK3:** Loss reasons Confirmed or Unknown at launch; the plan snapshot is a later decision?
4. **MK4:** One War Room engine, four dimensions, no value score, Front Office services for all money?
5. **MK5:** Four planning states, ID-only share links, and three-team failure handling as described?
6. **MK6:** One trade-block editor with server merge, a revision check, and posting only on an added player?
7. **MK7:** Phone flows kept; a shared server truth; a parity matrix plus an acceptance framework (P48)?
8. **P10:** No proactive acquisition alerts at launch?

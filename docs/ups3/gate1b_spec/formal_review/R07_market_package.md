# R07 · Market: formal review package (**fully approved and CLOSED 2026-12-17**, §8–§17)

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

## 7. Questions for Keith (answered 2026-12-17, §8)
1. **MK1:** Market tabs and one pool as described?
2. **MK2:** Native desktop bidding staged behind its prerequisites, with the read-only panel plus "Bid on phone" at launch?
3. **MK3:** Loss reasons Confirmed or Unknown at launch; the plan snapshot is a later decision?
4. **MK4:** One War Room engine, four dimensions, no value score, Front Office services for all money?
5. **MK5:** Four planning states, ID-only share links, and three-team failure handling as described?
6. **MK6:** One trade-block editor with server merge, a revision check, and posting only on an added player?
7. **MK7:** Phone flows kept; a shared server truth; a parity matrix plus an acceptance framework (P48)?
8. **P10:** No proactive acquisition alerts at launch?

## 8. Ruling (Keith, 2026-12-17): MK1–MK7 and P10 fully approved, with ChatGPT's refinements
These are approved product requirements and design directions. They supersede §2 wherever they differ, notably MK2, MK3, MK5 and P10. **They do not authorize** implementation, merging, deployment, configuration changes, restarting disabled jobs or new sessions. Keith's full text governs; this is the working summary.

| Group | Ruling |
|---|---|
| MK1 Structure | **Destinations:** Free Agents · My Bids · Trade War Room (Builder, Offers, Trade Block, History) · Results. Subtitle "Free agents, waivers and trades".<br>**Free Agents** reuses the Players directory, profile, Compare and Watchlist: nine positions, columns, filters, periods, saved views and acquisition presets. These are owner-initiated research, not recommendations.<br>**Eligibility:** unrostered ≠ eligible. Action states are Bid, Add, Locked, Restricted, Checking and Unavailable, with the reason and timing. Cached research is fine; transactions re-validate fresh.<br>**Summary strip:** cap room, roster capacity, window, next processing time, outstanding groups. Context is preserved. |
| MK2 Acquisitions | **Native desktop blind bids and FCFS are mandatory for the full launch.** This supersedes my "staged" recommendation. The read-only panel stays during development, testing and as a contingency. If acquisitions aren't ready, the blockers go back to Keith for a limited-launch ruling.<br>**Capabilities:** create, edit, reorder, submit and cancel groups; priority independent of amount; conditional drops; MFL semantics; FCFS; confirmation; authoritative previews; verified submit and outcome; protection against duplicates, stale edits and uncertain outcomes.<br>**Outcome analysis:** every materially possible outcome (or a validated equivalent), with no rule stricter than canon or MFL, and the same relief never counted twice.<br>**Money:** Front Office drop pricing, by season. Unknown ≠ 0. Hard cap only in the R03 periods.<br>**Readiness:** reconcile #1654 and #1655 and TEST ENV. Mobile is kept. |
| MK3 Results | **Views:** My Results · League Results · Market Trends.<br>**Explanations:** Confirmed / Inferred / Unknown. Another team winning is not proof of why a claim failed. MFL's reason fields are to be investigated; nothing fabricated.<br>**League research:** historical winning bids, with filters and BBID vs FCFS separated. The acquisition salary is shown, never a later salary. Coverage disclosed.<br>**Staged:** distributions and ROI (#1759, ST5).<br>**Privacy:** other teams' bids stay protected. Private history stays browser-local; no new server private-bid database.<br>**Reconciliation:** drops and penalties are linked, never inferred from "he's on the roster". Services are reused. |
| MK4 War Room | **Four perspectives.**<br>**Competitive:** actual legal lineups (Game Day foundation; Mobile `tradeimpact.js` investigated); 18 slots, nine positions, every participant; replacements, depth and byes; history vs replay vs projection kept distinct; no automatic lineup changes.<br>**Financial:** Front Office services and `trade_cap_authority`; schedules, guarantees and penalties kept distinct; #1533 and #1573 respected; no invented future-year hard cap.<br>**Dynasty:** age, control, picks (original franchise, owner, year, round, selection), optional owner-chosen horizon. No public classification of franchises.<br>**Valuation:** an eventual presentation layer for approved valuation only (#1759; no new calculator). The builder works without a grade. The trade-bot job is not reactivated.<br>**Validity:** restrictions ≠ warnings ≠ unverified conditions. A grade never blocks. |
| MK5 Planning, offers, three-team | **Lifecycle vs eligibility** are separate states.<br>**Drafts:** browser-local, with stale-term detection; a named library is investigated (may be staged); never auto-sent.<br>**Sharing:** IDs reveal intent, so links are not "private". Notes and valuations are excluded, disclosure is given, and terms are recalculated fresh. No server sharing.<br>**Offers:** one targeted frame. Every capability is kept. Review has the same four perspectives; a counter shows its changes and needs fresh acceptance of the exact terms; reconcile with MFL negotiation behavior.<br>**Trades:** two-team and three-team are both full-launch targets. Never assume atomic execution. The extension and salary dependencies are addressed. Fresh validation, duplicate protection and verified components. No automatic retry or reversal; notify participants and the commissioner.<br>**Deadline:** enforced server-side; outstanding offers at the deadline are defined.<br>**Receipts:** seven states, verified, on the existing history. A mandatory capability that can't ship goes back to Keith. |
| MK6 Trade block | **Editor:** one shared editor, keeping notes and context; compact discovery.<br>**Concurrency:** explicit adds and removals, merged after a fresh read, with review on conflict and verified MFL state. Timestamp precision is to be investigated; no invented per-player dates.<br>**Discord:** one announcement per save with new verified listings. Nothing for removals, note-only, unchanged, failed, uncertain or duplicate saves. **Never** dry-run or TEST ENV posts publicly. The MFL save and the Discord result are separate, with no MFL re-send to resend a post. Safe notes (no mass mentions); length limits kept.<br>**Staged:** summaries, pick listings, structured needs and asks, manual bump. No periodic reposting.<br>**Privacy:** the block is public; who watched or planned is never shown. |
| MK7 Consistency | **One server truth:** the same services, financials, eligibility and semantics; interfaces may differ. Mobile is kept.<br>**Shared vs local:** submitted state is shared; drafts stay browser-local, disclosed.<br>**Capabilities:** a matrix where every capability has a destination.<br>**Testing:** independent fixtures; parity ≠ correctness.<br>**Infrastructure:** D1 and concurrency validated against baselines, with no new infrastructure initiative.<br>**Visual:** V2 plus the Offers frame; navigation labels reconciled (Auctions). |
| P10 Fairness | **Facts yes, management advice no** (Keith's clarification, recorded verbatim in §16). Factual drop notifications are permitted; this supersedes my "no alerts" recommendation. Advice, recommended bids or drops, automated bidding and automated trade construction are not approved. There is no selective elevation of "attractive" players. Delivery details go back for a ruling if they change competitive expectations. Existing notifications are inventoried, not removed. The same policy applies to UPS Bot planning. |

## 9. Independent cross-check (evidence read from `worker/src`, 2026-12-17)
| # | Ruling item | Evidence | Result |
|---|---|---|---|
| 1 | MK5: three-team "atomic or sequential" | `trade_3way.js` runs a three-team trade as **sequential commissioner-run two-party MFL trades**: a two-trade "hub" for a clean cycle, otherwise pairwise, up to three. It verifies each leg against MFL's trade ledger and asks MFL before calling a leg failed.<br>On a partial failure the ledger moves to `executed_needs_review` and all three teams get a DM saying the commissioner must intervene manually. There is no automatic retry. | **Not atomic.** The ruling's "do not assume atomic" is correct. The file's header comment says "all-or-nothing", which overstates what MFL can do (it has no undo). That is a documentation correction for the backend workstream; behavior is unchanged. |
| 2 | MK5: "extension or adjustment succeeds but a later trade component fails" | `trade_execution.js`: pre-trade extensions and salary adjustments run as **post-processing after** MFL confirms the trade. A failure there never un-executes the trade: it goes to `executed_needs_review`, and only that step is retried by an administrator.<br>**The reverse risk is real for two-team deals with conditional drops:** drops run **first** (Keith's 2026-09-29 drop-first ruling), and a confirmed drop followed by a failed trade produces `partial_executed`. | The hazard as worded doesn't occur. The real dependencies are "trade done, extension failed" and "drop done, trade failed". The acceptance checks (P48 E6, E7) are written against these real orders. |
| 3 | MK5: server-side trade window | `readMflTradeLock` (`trade_deadline.js`) is used for the league calendar and reminders. The trade proposal and accept routes do **not** call it; MFL refuses after its lock. | **Confirmed gap and launch blocker** (AR06 §7.2 #3). Routed to the backend. |
| 4 | MK2: all possible outcomes, no double-counted relief | `_waiverClaimWorstCase` already exists. It takes one award per conditional group, takes the worst case per group, and never reuses a player or drop that an earlier group's worst case consumed; taxi and IR handling are correct.<br>The cap advisory uses MFL's formula and is "never a guess": missing inputs give `verified:false`. A drop's dead money can't be priced when it lands next season. | **Reuse it; don't build a second optimizer.** The preview needs best case, worst case and the selected scenario on top of it. An unpriceable penalty shows "Unknown", never $0. |
| 5 | MK2: overspend across groups (warning vs restriction vs block) | Canon §6.A1 and Keith's 2026-10-16/17 rulings: the $300K cap is hard whenever waivers run, and **MFL refuses an over-cap award at processing**. The released advisory warns per claim and for claims together. | **Existing ruled behavior: warning at submit; MFL enforces at processing.** A submit block would be stricter than MFL. Recorded, not reopened. |
| 6 | MK4: 18 starting slots | Canon §B4: 18 starters. Historical seasons had 15 and then 17 (canon line 2052; the 2015 lineup). | Historical lineup replay uses that season's slots (ST2). |
| 7 | MK5: counters and proposal versions | The stored offer is immutable: accept reads the stored offer and refuses a changed one (`extension_eligibility.js`). | Consistent with "fresh acceptance of exact terms". MFL's native counter behavior and outstanding offers at the deadline still need investigation (§13). |
| 8 | MK6: dry-run and Discord | `/api/submit-trade-bait`: a dry run skips MFL and D1 notes, but the "On the Block" Discord announcement still runs, and every save posts. | **Confirmed defect**, a launch blocker for MK6. Routed. The dry run must never be used as a test. |
| 9 | P10: factual drop alerts | The scheduled drop tracker records MFL free-agent transactions every 5 minutes and posts drops to Discord once (idempotent). Unpriced drops are held, not posted. | **A factual drop notification already exists.** It is consistent with the clarification; preserve it. |
| 10 | P10: inventory conflicts | The Discord roast-reply bot comments on completed trades, and UPS Wire is editorial. Neither recommends a bid, drop or acquisition, as far as this read shows. | Listed for the P10 notification inventory (P48 H4), not resolved here. |
| 11 | MK7: navigation labels | All eight study frames show "Free Agent Auction"; the approved global navigation (N1) uses "Auctions". | Relabeled in the whole-product review (P5). Not redrawn. |

**Material disagreements:** none.
- MK2 and P10 supersede my recommendations; I accept both.
- Items 1, 2 and 8 change the wording of acceptance checks, not the rulings.
- The three-team live-execution switch (`TRADE_3WAY_EXECUTE`) and its production setting were **not** checked (no production configuration read). Full-launch three-team depends on TEST ENV evidence.

## 10. P48: Market acceptance register (47 approved checks + 4 notification-policy checks = 51)
**Class:**
- **M** = mandatory for full launch;
- **G** = separately gated;
- **S** = may be staged;
- **I** = investigation or unresolved dependency (must be resolved before its M check can pass).

None is complete.

**A. Architecture and capability preservation**

| # | Check | Class |
|---|---|---|
| A1 | Four approved Market destinations and contextual navigation | M |
| A2 | Shared Players directory and acquisition eligibility | M |
| A3 | Complete legacy Desktop and Mobile capability inventory (§11) | M |
| A4 | Preserve existing owner functionality | M |
| A5 | Shared calculation and transaction services | M |
| A6 | Appropriate Desktop and Mobile presentation | M |

**B. Blind bidding and FCFS**

| # | Check | Class |
|---|---|---|
| B1 | Create, edit and cancel conditional claims | M (#1654, #1655: I) |
| B2 | Priority and conditional-drop integrity | M |
| B3 | All materially possible outcomes (reuses §9.4) | M |
| B4 | Authoritative multiyear penalties | M; an unpriceable penalty shows Unknown |
| B5 | Applicable cap, roster and timing enforcement (§9.5) | M |
| B6 | Concurrent acquisition and stale-state handling | M (I) |
| B7 | Verified submissions, acquisitions and recovery | M |

**C. Results and historical research**

| # | Check | Class |
|---|---|---|
| C1 | Personal and league-wide results | M |
| C2 | Confirmed, inferred and unknown explanations | M (MFL reason fields: I) |
| C3 | BBID vs FCFS | M |
| C4 | Historical winning-bid foundation | M (coverage: I); distributions S |
| C5 | Confidential bid protection | M |
| C6 | Financial reconciliation and coverage | M |

**D. Trade War Room**

| # | Check | Class |
|---|---|---|
| D1 | Four perspectives | M |
| D2 | Legal lineup impact for every participant (§9.6) | M |
| D3 | Multiyear financials | M |
| D4 | Pick ownership and restrictions | M |
| D5 | Descriptive vs predictive | M |
| D6 | Advanced valuation | G |

**E. Offers and execution**

| # | Check | Class |
|---|---|---|
| E1 | Private planning and stale drafts | M; named library S |
| E2 | Incoming and outgoing offers | M |
| E3 | Versioning and fresh acceptance | M (MFL counter behavior: I) |
| E4 | Server-side trade window (§9.3) | M, **blocker** |
| E5 | Two-team and three-team execution | M (three-team live evidence: I) |
| E6 | Extension and traded-salary dependencies (§9.2) | M |
| E7 | Partial failure and uncertain-result recovery (§9.1, §9.2) | M |
| E8 | Authoritative receipts | M |

**F. Trade block and Discord**

| # | Check | Class |
|---|---|---|
| F1 | Unified editor and merge | M |
| F2 | Concurrency and ownership | M (timestamp precision: I) |
| F3 | Verified listing changes | M |
| F4 | One announcement per qualifying save | M |
| F5 | Save vs announcement outcomes | M |
| F6 | Duplicate protection; safe notes | M |
| F7 | No public dry-run or TEST ENV posts (§9.8) | M, **blocker** |

**G. Cross-device and release**

| # | Check | Class |
|---|---|---|
| G1 | Independent transaction fixtures | M |
| G2 | Desktop and Mobile result reconciliation | M |
| G3 | Authorization and private-data isolation | M |
| G4 | D1 performance and concurrency | M |
| G5 | Accessibility and three themes | M |
| G6 | Actual TEST ENV transaction evidence | M |
| G7 | Release approval and rollback readiness | M |

**H. Notification policy (P10)**

| # | Check | Class |
|---|---|---|
| H1 | Facts only: no subjective management advice in any Market notification or UPS Bot text | M |
| H2 | Equal access: the same factual drop information for all owners; no selective elevation | M |
| H3 | Delivery details (channels, timing, defaults, Watchlist-triggered) | I, then a ruling if expectations change |
| H4 | Inventory of existing notifications against P10 (§9.9, §9.10) | M |

## 11. Market capability-preservation matrix
| Capability | Legacy desktop | Phone (`site/m`) | Mobile 2.0 Beta | Desktop 2.0 | Disposition |
|---|---|---|---|---|---|
| Free-agent browse | none (opens phone) | `#players` | Market pool | Free Agents (Players table) | Improve |
| Blind-bid plan and groups | read-only panel | yes | bid groups | My Bids, native (MK2) | Mandatory; read-only panel kept until ready |
| FCFS add | none | yes | Add | Free Agents action | Mandatory |
| Bid results | Discord results post | — | — | Results (MK3) | Improve; Discord post kept |
| Two-team builder | War Room | yes | propose | Builder | Consolidate (one engine) |
| Three-team builder | War Room | yes | — | Builder | Keep (full-launch target) |
| Pre-trade extensions, traded salary | War Room | yes | — | Builder (Front Office services) | Keep |
| Offers: accept, decline, counter, revoke; outbox | War Room | inbox and outbox | review, counter | Offers (frame 8) | Keep |
| Offer Review, Salary Reconciliation | War Room | — | — | Offers, Financial perspective | Keep (named) |
| Lineup impact | — | — | `tradeimpact.js` | Competitive perspective | Reuse |
| Trade-block editor | Home, player modal | sheet | — | Trade Block, one editor | Consolidate; the others link to it |
| League trade block | War Room | `#league/otb` | — | Trade Block | Keep |
| OTB Discord announcement | on every save | same route | — | On qualifying adds only (MK6) | Change by ruling |
| Rookie hub pick-trade dialog | yes | — | — | Builder entry point | Consolidate |
| Trade-offer DMs | yes | — | — | Retained; the link opens Offers | Keep |
| Drop notifications (Discord) | drop tracker | — | — | Kept (P10) | Keep |
| Transactions and history | MFL native | — | — | League › Transactions; War Room History | Keep |
| Trade grader | held | — | — | Gated (D6) | Deferred |
| Native MFL pages | linked | — | — | Classic MFL link | Keep |

**Retired:** none. **Withheld:** trade value or grade (gated).

## 12. Study reconciliation (V2 frames 1–7 plus the new frame 8)
| Frame | Ruling delta | Disposition |
|---|---|---|
| 1 Free Agents | Add the "Checking" state; the strip needs next processing time and outstanding groups | Note; whole-product review |
| 2 My Bids build | "Result if your first choices win" → best / worst / selected range; drop penalties by season | Superseded by MK2. Not redrawn |
| 3 My Bids edit and results | Results split into My Results / League Results / Market Trends; Confirmed / Inferred / Unknown | Note |
| 4 Builder | Lineup impact must be legal-lineup replay for each participant; pick details | Note |
| 5 Planning, three-team | "Saved draft" share wording: links are not private | Note |
| 6 Trade block | Announcement only on qualifying adds; dry runs never public | Consistent |
| 7 Results | Consistent | — |
| **8 Offers (new)** | Incoming, outgoing, outbox, counter changes, fresh acceptance, four perspectives, drop and cap acknowledgement at accept, seven receipt states | **Delivered** (example, not a real offer) |
| All | Navigation "Free Agent Auction" → "Auctions" (N1) | P5 |

## 13. Launch requirements, staged items and blockers
- **Mandatory for the full launch:** every M check in §10, including native desktop bids and FCFS, and two-team and three-team trades.
- **Blockers found** (each needs backend work and its own go):
  1. Server-side trade-window check (§9.3).
  2. The trade-block dry run posts publicly, and every save posts (§9.8).
  3. Add/drop server checks: #1654 and #1655 are open drafts.
  4. Trade-block merge and revision route (new behavior).
  5. Three-team live execution evidence on TEST ENV (§9.1).
- **To investigate:**
  - MFL processing-reason fields and retention;
  - historical winning-bid coverage;
  - MFL counter behavior and offers at the deadline;
  - trade-block timestamp precision;
  - native MFL support for listing picks;
  - D1 and concurrency.
- **Staged:**
  - waiver-market distributions;
  - acquisition ROI and retention;
  - a named draft library;
  - trade-block enhancements (summaries, picks, needs, asks, bump);
  - cross-device sync.
- **Gated:** advanced valuation, horizon weighting, trade grades.
- **If acquisitions or three-team trades can't ship safely:** the blockers and release alternatives go back to Keith for a limited-launch ruling (MK2, MK5).

## 14. Routing and parking lot
- **Workstreams:**
  - TEST ENV coordinates;
  - the backend workstream gets §13 blockers 1–5 and the investigations;
  - #1759 / Advanced Analytics gets ROI and valuation;
  - #1619 and #1307 get historical bid research;
  - #1757 covers sources;
  - P30, P41 and P42 cover any sync;
  - P5 covers visuals.
- **Parking lot:**
  - P10's policy is resolved; its delivery details stay open (H3).
  - **New:** P49 (named private trade-scenario library) and P50 (trade-block enhancements: pick listings, structured needs and asks, manual sharing and bumps).
  - Everything else reuses the existing IDs above.
- **No new sessions.**

## 15. Exact documentation change
**Files:**
- `R07_market_package.md` (§8–§17);
- `00_FORMAL_REVIEW_REGISTER.md` (R07 row, ruling summary, P10, P48–P50).

**Commit:** reported on #1739.

**Frames:** private, at `gate1b/formal_review/R07_market/` (8 frames plus a PDF).

## 16. P10 commissioner clarification (recorded verbatim)
> "I'm ok with alerting that a player was dropped but it shouldn't be 'Hey Tucker Kraft was dropped, he's a great candidate for MYM'. I want subjective not onbjective maybe i have it backwards, but facts are fine, advice on how to manage is not"

**Interpretation, approved with it:**
- **Objective facts are permitted.** Example: "Tucker Kraft was dropped and has entered the free-agent pool."
- **Subjective franchise-management advice is not.** Example: "…he's a great MYM candidate. Bid $5K and drop your backup tight end."

Both are hypothetical examples, not transaction claims. **Governing principle:** UPS informs, explains, calculates and supports research. It does not make competitive decisions for owners. This applies to future UPS Bot planning as policy only.

## 17. Closure (2026-12-17)
The Market design-requirements review is closed.
- **Approved:** MK1–MK7 and P10.
- **Acceptance:** P48 (51 checks).
- **Open commissioner decisions:** none. The P10 delivery details (H3) and any limited-launch ruling come back only if evidence requires them.

Nothing is implemented, verified, previewed or released. Draft PR #1754 remains unmerged.

**Next formal review:** R08, Free Agent Auction and Expired Rookie Auction, per the register.

## 18. MV1 final visual rulings (Keith, 2026-12-18): acceptance additions
The ruling text is in [P5 §A.11a](P5_consistency_review_package.md). These checks add to P48; none of P48 is withdrawn.

| # | Check (Gate 2) | Source |
|---|---|---|
| M1 | Technical implementation notes appear only in contextual help or documentation, not inline on the working screen | MV1 |
| M2 | No owner-management advice anywhere in Market, including presets, notifications and the Recently Released filter | MV1, P10, MV1-Q6 |
| M3 | Free Agents opens the shared Player Profile and Compare (the Players components, not a Market copy) | MV1 |
| M4 | Confirmed cap room, projected cap room and unresolved penalties are labeled separately wherever money is shown | MV1 |
| M5 | Trade-offer actions read Reject offer / Rejected. Declined appears only on commissioner exception requests | MV1-Q1 |
| M6 | Each trade has an acceptance status and an execution status, using only the MV1-Q2 terms | MV1-Q2 |
| M7 | No commissioner approval step exists for trades. Commissioner tools cover technical exceptions only | MV1-Q2 |
| M8 | An incomplete trade shows which operations succeeded, notifies the affected franchises, keeps the agreed terms, blocks duplicate submission and never reverses automatically | MV1-Q2 |
| M9 | Blind-bid groups use only Draft, Submitted, Submission not confirmed, Processing, Won, Not won and Cancelled | MV1-Q3 |
| M10 | No screen implies acquisition on submission. No reason is shown for a lost bid unless it is confirmed | MV1-Q3 |
| M11 | Market Trends is a Results sub-view, hidden until its data and calculations are validated (not a launch blocker) | MV1-Q4 |
| M12 | At the official deadline, the server refuses acceptance of outstanding and partially accepted offers | MV1-Q5 |
| M13 | Expired offers stay in history. Unsubmitted drafts are kept privately. Nothing is reactivated or resubmitted automatically | MV1-Q5 |
| M14 | Recreated offers are validated afresh. Executions that started before the deadline are verified | MV1-Q5 |
| M15 | No offer is labeled cancelled until TEST ENV confirms MFL's actual behavior | MV1-Q5 |
| M16 | Recently Released is a Free Agents filter. It shows player, position, releasing franchise, release time, previous contract, eligibility, next eligible window and available stats | MV1-Q6 |
| M17 | Recently Released information and notifications are delivered equally to all owners | MV1-Q6 |
| M18 | Traded salaries use Verified amount, Verified $0, Amount not verified or Not available. A missing amount is never shown as $0 | MV1-Q7 |
| M19 | New trades compute traded salary authoritatively before execution | MV1-Q7 |

**Routed to TEST ENV** (shared note, 2026-12-18): M12–M15 (MFL offer behavior at the deadline and partial execution); M8 (partial-execution recovery); the validation that M11's Trends data needs.

## CP6 and NV1-M (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.21](P5_consistency_review_package.md). **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| MA-CP6 | Restricted only when a verified league rule prevents the acquisition, with the actual reason; Locked = temporarily unavailable; Not verified = can't be established; one shared eligibility service; no invented restrictions | CP6 |
| MA-NV1M | "Deadline today" for the expired-rookie trade cutoff, distinct from the general trade deadline, same calendar event as Front Office, removed when passed, never counted | NV1-M |

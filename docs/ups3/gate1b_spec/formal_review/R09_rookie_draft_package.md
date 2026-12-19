# R09 · Rookie Draft: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** No implementation, merging, deployment, canon edit or draft-order change is authorized. PR #1754 stays unmerged.

**Process:** decisions are ruled **one at a time, in order** (RD1 → RD14). Each is answered "Fully approve", "Partially approve" (with comments), "Discuss further", or "Defer / parking lot". The ChatGPT slot is reconciled whenever Keith supplies it. Canon line references are re-checked when each decision is raised.

**Sources:**
- AR08 §5, §13 and §14: the hub investigation, the 2026 replay study, and Keith's 12-16 review.
- Canon §A1 (lines 99–140), §E3 (264–272), §D (740–762) and the forfeiture rule (2533).
- MFL 2026 draft results (72 picks).
- **Visual foundation:** the existing private Rookie Draft study v1 (five frames). No new design cycle is proposed.

## 0. Settled: preserved, not reopened
| Source | Settled |
|---|---|
| R01 N1, N4 | Rookie Draft is a primary destination. Draft history is reachable from it and from League › History, with one underlying view |
| AR08 §14 · Conflict 5 | **Round 6: IDP (DL, LB, DB), kickers and punters are eligible; offensive players are not.** "IDP only" is never used bare. The R6 pick-trade restriction is unchanged |
| AR08 §14 | **UPS runs a live draft.** Commissioner-entered picks are deliberate practice. **Three experiences:** the Commissioner Draft Console (a primary journey), the Live Draft Presentation (marquee quality, no private data) and the Owner experience |
| AR08 §14 | Hub reconciliation:<br>- The projected slot is **reused, labeled "estimate, not official"**.<br>- Grading metrics are labeled "UPS research metric", separated from facts.<br>- `zap_score` is held.<br>- The queue is browser-local per franchise.<br>- Mock draft is kept.<br>- The Round 6 draw moves to the server (backend item) |
| AR08 §14 | Refinements 1–6:<br>- the board (full names, states, variable round lengths);<br>- prospect research on shared components;<br>- the cap-view separations;<br>- history research goes to Advanced Analytics;<br>- commissioner journeys are tested as the primary path;<br>- as-of dates |
| AR08 §8 | Defects D5–D8 are with TEST ENV. D6: never run the rookie-contract repair against production |
| R07 MK4 | The rookie hub's pick-trade dialog becomes an entry point into the one Trade War Room engine |
| R08 · Terminology | No "lot" wording (not used in the draft, recorded for consistency) |
| R03, #1748, #1752 | The Round 1 option record and contract format are tracked separately |
| P10 | Facts yes, management advice no: no "best available" recommendations |

## 1. Decision inventory
| # | Decision | Type | Recommendation (short) |
|---|---|---|---|
| **RD1** | Rookie Draft structure | Design | Tabs Prepare · Draft Room · Results · History. The Console and Presentation are separate modes. Off-season state |
| RD2 | Commissioner Draft Console | Design + launch class | Mandatory for the full launch. Preselected pick, fast search, confirm and advance, inline exceptions, MFL read-back, audit of who entered vs which franchise picked |
| RD3 | Live Draft Presentation | Design + launch class | Mandatory for the full launch. Read-only, updates on MFL confirmation, no private data |
| RD4 | Owner pick submission and validation | Design + blockers | The server checks the **current** pick (D5), eligibility, Round 6 (fail-closed, D7), forfeits, then reads back from MFL. Fix 1.01 on the phone |
| RD5 | Prospect research and private board | Design + rights | Shared Players components. ADP labeled by source and date, subject to #1757. Private rankings and queue browser-local. `zap_score` held |
| RD6 | Pick ownership and order display | Design | The official MFL order only. Estimate labeled. Original vs current owner, compensation and forfeited picks, variable rounds |
| RD7 | Rookie contracts and cap view | Design + blocker | Per-pick contract status (pending / stamped / mismatch), on the authoritative slot schedule. Call it the "4th-year option" |
| RD8 | Mock draft and rehearsal | Design | Owner mock draft (private, no writes); commissioner rehearsal on the test league |
| RD9 | Draft notifications under P10 | Design | Factual: on the clock, pick made, a pick you own approaching, corrections. Existing Discord kept. No suggestions |
| RD10 | Desktop/Mobile consistency and acceptance | Design | One server truth, a capability matrix, and a proposed acceptance checklist |
| RD11 | Pick clock and auto-pick | **League rule** | No owner-facing clock or auto-pick (no rule exists). Optionally, a **commissioner-only timer** as a pacing aid |
| RD12 | Order of Rounds 2–5 | **League rule** | Confirm what canon implies (every round 1–5 follows the bracket order, not a snake), after TEST ENV checks the 2012–2026 MFL history |
| RD13 | Round 6 order draw | **League rule** + backend | A random draw on the server: seeded, recorded and announced, and auditable after the fact |
| RD14 | Compensation picks: tradeability | **League rule** | Canon says a compensation pick "cannot be traded until following season", so a pick for the current draft can never be traded. Confirm that intent, or say otherwise |

**Not raised (challenges recorded):**
- **Compensation-pick salaries** are covered by the existing schedule ("1.11+ and R2 = $5K; R3–R5 = $2K"), so 1.13 = $5K and 3.13 = $2K. This is a canon cleanup, not a gap.
- **The forfeiture rule vs the one-year trade horizon** isn't a conflict: forfeiture takes the earliest *owned* pick, and the horizon limits trading only. Pick-obligation states are already covered by R03-3 (P21, P22).
- **The 2025 extension deadline falling on draft Sunday** is history and is kept as it ran.

## 2. RD1 in detail · Rookie Draft structure (design)
- **Today:**
  - Hub with six tabs: Live, Historical Picks, Team Tendencies, R6 Order Selection, Future Draft Picks, Calculations.
  - Simulation is a commissioner toggle.
  - Mobile 2.0 reaches the draft through Home › Events.
- **Recommendation:**
  - **Tabs:**
    - **Prepare:** my picks and cap, prospects, private board and queue, mock draft.
    - **Draft Room:** the live board, on the clock, my picks, available players.
    - **Results:** this year's picks and their contract status.
    - **History:** past drafts including the 5-round era (2012–2017), team tendencies, pick trades, and the Round 6 order history.
  - **Commissioner Console:** a commissioner-only mode reached by the C8 link, visually distinct.
  - **Live Presentation:** a full-screen, read-only mode with its own URL for a TV.
  - **Other placements:** Calculations moves to Rules & Help (methodology). Future Draft Picks goes to Prepare › My picks and to History.
  - **Off-season:** History is open all year. Prepare shows the next draft's milestones, or "not yet configured", and the official order once set ("Order set after the playoffs" until then). The Draft Room says "The draft isn't running".
- **Why:** it mirrors the approved Auctions structure (AU1), so the two seasonal events behave the same way, and it places every hub tab.
- **ChatGPT:** *not yet provided.*
- **Risks:**
  - ~~The Rookie Draft overlaps the ERA weekend (Option C calendar).~~ *Superseded (Keith, 2026-12-19, P5 §A.18d): the Rookie Draft is Memorial Day Sunday and ERA nominations open Memorial Day Monday (ruling of May 27, 2026). On Monday morning a draft running late can coincide with the opening of the ERA; Home and Alerts show both without merging them.*
  - The 2027 calendar isn't configured (#1750).
- **Ruling needed:** approve the tabs, the two modes and the off-season state.

## 3. Remaining decisions (detail presented when each is raised)
| # | Today | Key risks and dependencies |
|---|---|---|
| RD2 | 53 of 72 picks in 2026 were entered by the commissioner. Proxy picks use the same route. No read-back, no per-pick audit, no record of who entered a pick | **Blockers:** D5 (current pick), D7 (Round 6 fail-closed), read-back, an audit field |
| RD3 | Does not exist | New read-only view. Franchise marks follow the Identity Studio standards (#1761) |
| RD4 | The phone shows "On the clock" and Pick only after the first pick, so **1.01 can't be made from a phone**. Not checked: already drafted, rookie eligibility, forfeited pick | Blockers D5 and D7; the phone 1.01 defect; read-back |
| RD5 | Static 2026 prospect files with multi-source ADP and `zap_score` | #1757 (ADP display rights), a college and athletic data inventory, P41 and P42 (sync) |
| RD6 | Current picks from MFL draft results; future picks from MFL plus ETL-added Round 6 | Compensation and forfeited picks; variable round lengths |
| RD7 | `/api/pick` doesn't stamp contracts. The repair has the D6 salary defect. Some canon text says "5th-year option" | D6; #1748 and #1752 (option) |
| RD8 | Simulation toggle in the hub | Never writes to league 74598 |
| RD9 | A Discord post per pick; a reverted pick's post isn't corrected | P10 boundary |
| RD10 | Mobile 2.0 reaches the draft through Events; the phone app has a draft view | One server truth |
| RD11 | A per-browser clock (default 10 minutes, no action at zero) and auto-pick while the tab is open. **No league rule** | A rule only if Keith creates one |
| RD12 | Canon: "Draft order (Rounds 1–5): based on prior season's playoff bracket." It doesn't say whether every round repeats it | TEST ENV checks the 2012–2026 original-slot history |
| RD13 | The draw runs in the commissioner's browser: an unseeded, biased shuffle with no record | A backend item |
| RD14 | Canon: awarded for the current season's draft (held over if after it), and "cannot be traded until following season" | A league-rule intent question |

## 4. Ruling (Keith, 2026-12-17): RD1–RD14
Twelve decisions were fully ruled on 2026-12-17. **RD3**'s detailed broadcast design was ruled on 2026-12-18 (§12.10), so RD3 is now fully approved. **RD11** (functionality and testing direction approved; the final league rule needs a league vote) stays open. These rulings supersede §1–§3 wherever they differ, notably RD2, RD3, RD5, RD11 and RD14.

**What they do not authorize:** they are design decisions and explicitly stated league-rule rulings only. The one exception is a scoped, isolated RD11 test implementation routed through TEST ENV. Nothing else authorizes implementation, production changes, merging, deployment or transactions. Keith's full text governs; this table is the working summary.

| # | Status | Ruling |
|---|---|---|
| RD1 | Fully approved | **Tabs:** Prepare · Draft Room · Results · History.<br>**Three synchronized experiences:** Owner Draft Room, Commissioner Draft Console, full-screen Live Presentation.<br>**Reuse:** authoritative pick ownership, contract calculations and player profiles.<br>**Preserved:** year-round preparation and historical research |
| RD2 | Fully approved. **Mandatory at launch** | **Designed around the real live draft:** the commissioner often enters a pick after the owner announces it verbally.<br>**Priorities:** rapid entry, accurate eligibility checks, verified pick ownership, MFL confirmation, correction and recovery.<br>**Owners don't separately approve** routine selections the commissioner enters for them |
| RD3 | **Fully approved.** Expanded direction 2026-12-17; detailed broadcast design 2026-12-18 (§12.10) | **A professional UPS Draft Night production,** not a board on a TV.<br>**Content:**<br>- franchise-branded pick announcements;<br>- player headshots, biography, college and NFL draft information;<br>- position-specific production and combine statistics;<br>- about 20-second highlights from permitted or authorized sources;<br>- hit rates at the exact slot, plus the current owner's own draft hit rates (separate from franchise history);<br>- notable previous selections;<br>- pick acquisition and trade history;<br>- rookie salary and contract;<br>- positional trends, round recaps and a ticker;<br>- intermission content and post-draft reports;<br>- remote viewing.<br>**Commissioner broadcast controls:** preview, skip, replay, mute, manual or automatic.<br>**Investigations:** a curated pre-draft highlight library (source permissions, playback, fallback graphics). Hit-rate definitions need Advanced Analytics validation (position, scoring era, sample size, development time).<br>**Artwork** is coordinated with Identity Studio.<br>**Limits:** it never delays or interferes with the draft, and never shows private owner information.<br>**Final approval waited for the expanded visual proposal;** it was given 2026-12-18 (§12.10) |
| RD4 | Fully approved. **Mandatory at launch** | **Owners pick directly** on Desktop and Mobile when eligible.<br>**Through TEST ENV:** the reported 1.01 issue and the authentication dependencies.<br>**No duplicate submissions** between owner and commissioner. **The draft advances only after MFL confirms the selection.**<br>**Round 6 eligibility (defensive players, kickers, punters) is preserved** |
| RD5 | Fully approved | **A comprehensive scouting experience for every eligible position:**<br>- profiles, college production, combine results and comparisons;<br>- cleared external rankings;<br>- private rankings, tiers, notes, watchlists and queues;<br>- import and export, with original rankings preserved for post-draft analysis.<br>**Privacy:** private boards are inaccessible to the commissioner; cross-device sync meets the approved privacy requirements.<br>**No automatic picks from private queues** until the applicable rule is approved |
| RD6 | Fully approved | **One authoritative pick record across UPS:** original franchise, current franchise, round and selection, confirmed vs provisional position, trade history, compensation status and restrictions.<br>**Historical ownership** at the time of each selection is preserved |
| RD7 | Fully approved. **Mandatory at launch** | **Authoritative views:** rookie contract previews, multi-year salary schedules, cap implications and future options.<br>**After a confirmed selection:** the correct rookie contract is applied automatically and the exact resulting terms are verified.<br>**Commissioner tools:** a post-draft reconciliation report and safe repair.<br>**No separate financial calculation engine** |
| RD8 | Fully approved | **Owner mock drafts** are private.<br>**Commissioner rehearsal** is isolated and covers the broadcast, corrections, traded picks, Round 6 eligibility, simultaneous submissions and contract failures.<br>**Simulation never** modifies real MFL records or sends real league notifications |
| RD9 | Fully approved | **Factual notifications:** upcoming selections, on the clock, confirmed selections, draft changes, contract issues and other relevant events.<br>The existing Discord notifications and configurable preferences are preserved.<br>**Never:** player recommendations, or disclosure of private rankings |
| RD10 | Fully approved | **One set of authoritative services,** with the presentation adapted for desktop, mobile, commissioner and TV.<br>**Required testing:** real devices, permissions, synchronization, recovery, and an end-to-end commissioner rehearsal |
| RD11 | **Functionality and testing direction approved. The final league rule needs a league vote** | **No rigid countdown when a franchise goes on the clock.** Instead:<br>1. Normal participation, with elapsed time tracked.<br>2. A warning at a threshold still to be set.<br>3. The owner can mark "Actively Shopping".<br>4. Otherwise, a five-minute final countdown.<br>5. When it expires, an owner-designated auto-pick queue.<br>6. Protection against technical failures and unnecessary auto-picks.<br>**Subject to the league vote:** the shopping extension, the warning time, the empty-queue fallback and other enforcement details.<br>**Next:** a historical investigation (separating confirmed trade talks, malfunctions, corrections, breaks, overnight and unexplained delays, without attributing delays to owners without evidence), then **an isolated test implementation through TEST ENV, so owners can see it before the vote**.<br>**Not enabled** (no live countdown enforcement, no auto-picks) until the league approves and Keith separately authorizes a production release |
| RD12 | Confirmed (league rule) | **Rounds 2–5 follow the same draft-order logic as Round 1.** Trades, forfeitures and compensation picks change who owns or whether a pick exists, not the franchise-order method. Historical records and canon are reconciled to this |
| RD13 | Fully approved, with revised timing | **A separate pre-draft Round 6 Order Reveal event** on the UPS Calendar.<br>**Includes:** a live presentation, franchise branding, animated reveals, commissioner controls, rehearsal, and immediate publication of the confirmed order.<br>The existing order-selection method is preserved and **verified before implementation**. Results are recorded historically, and unauthorized reruns are prevented |
| RD14 | Confirmed (league rule) | **No league rule prohibits trading a compensation pick, and UPS has never awarded one.** If one is ever awarded, it follows the normal UPS draft-pick trading restrictions. **Not invented:** historical examples, new entitlements, or extra restrictions |

**Superseded recommendations, recorded:**
- RD3 is no longer a read-only board; it's a Draft Night production.
- RD11's "no owner-facing clock; optional commissioner-only timer" is replaced by the staged design above.
- RD14's reading of canon ("cannot be traded until following season") is replaced by Keith's confirmation.
- RD13's "random draw at the draft" becomes a separate pre-draft reveal event.

## 5. Cross-check: contradictions with prior rulings, canon, current code and MFL
| # | Item | Evidence | Result |
|---|---|---|---|
| 1 | **Canon still says Round 6 excludes kickers and punters** | Canon at 74925d77, §A1 line 106: "Kickers and Punters are NOT eligible". The salary table and the enforcement-intent line (block PK and PN) say the same. This contradicts Conflict 5 (Keith 2026-12-16) and RD4 | Already routed in AR08 §14 (canon lines 105, 127, 904, 2022, 2050; the pick route blocks only offense; D7 fail-closed). **Still not corrected in canon**, so this is a reminder to TEST ENV, not a new item |
| 2 | **RD14 vs canon §D** | Canon line ~762: "Comp pick cannot be traded until following season." Keith: there is no such league rule; normal restrictions apply | **The canon line is superseded.** The canon owner rewrites it as "follows normal draft-pick trading restrictions" (the current-plus-one-season horizon, canon §E3). The Round 6 non-tradeable rule doesn't apply to 1.13 or 3.13 picks. Not invented: any historical example, entitlement or new restriction |
| 3 | **RD5 vs the live desktop hub's queue auto-pick** | `site/rookies/rookie_draft_hub.js` ~1125 and ~2000: an opt-in "Auto-pick top of queue when I'm on the clock". Off by default, browser-local, with a 3-second cancel countdown. It's in the hub today | **Conflicts with "no automatic picks from private queues until a rule is approved."** It's a production feature, so changing it before the 2027 draft needs Keith's go. **Recommendation:** hide the toggle before the 2027 draft; the RD11 test build replaces it. Routed to TEST ENV as a pre-draft item. Owner mock-draft auto-picks for other franchises (RD8) are unaffected |
| 4 | **RD11 vs the hub's existing clock** | The hub shows a per-browser clock (default 10 minutes, nothing happens at zero) | It's display only. The 2.0 design must show elapsed time, not a countdown, until the rule passes, so owners never read it as enforced |
| 5 | **RD13: verifying the existing method** | **Code (`r6Start`, ~4058):** a random draw revealed from pick 12 down to pick 1, with a 10-second countdown per pick.<br>**Code comment:** the **2026-05-11 official run produced an identity order** (pick 1 → franchise 0001, and so on) because v1.7.23 shuffled only in simulation; v1.7.43 fixed that.<br>**MFL 2026 draft results:** Round 6 is in franchise order 0001–0012, which matches.<br>**The shuffle itself,** `sort(() => Math.random() - 0.5)`, gives unequal odds | **Method preserved:** an equal-chance random draw, revealed 12 → 1.<br>**Implementation:** the server needs an unbiased, recorded draw. That's an implementation correction, not a change of method.<br>**History:** the 2026 order is recorded as it ran, with a factual note. **Reported to Keith** |
| 6 | RD2 vs the audit requirement | 53 of 72 2026 picks were entered by the commissioner, and no record shows who entered them | Consistent. No owner approval is needed (RD2), and the audit records who entered the pick and for which franchise |
| 7 | RD4: duplicate submissions | `/api/pick` has no idempotency or current-pick check (D5) | A launch blocker. One accepted submission per pick, whichever comes first. The second sees "already selected", and nothing is retried silently |
| 8 | RD7 vs today | `/api/pick` doesn't stamp contracts. The repair has the D6 salary defect. Some text says "5th-year option" | Launch blockers D6 and the automatic stamp. The salary schedule in canon §A1 is the only source. Wording: "4th-year option" (#1748 and #1752 are tracked separately) |
| 9 | RD9 vs today | A reverted pick's Discord post isn't corrected | "Draft changes" now covers a factual correction post. Routed |
| 10 | **RD3: imagery and highlight rights** | Standing rule: league assets and player imagery aren't distributed publicly. Highlights must come from permitted sources | **Remote viewing needs league-only access** (superseded by RD3-Q4, 2026-12-18: a revocable, event-specific, read-only link). Headshot and highlight sources are each rights-checked. Embedding from the uploader's own channel (start and end set) is the default. **Downloading or re-hosting clips isn't permitted** |
| 11 | **RD3: the owner's own hit rate** | Franchise ≠ owner (standing rule). Owner tenure by franchise isn't a verified dataset (**corrected by R10 §5 #2:** canon §D.2 sets the rule; its implementation is split across three sources that need reconciling) | It needs a verified owner-tenure record. **It can't be inferred from franchise history.** Shown at league level only, never in public previews or the public repo. Advanced Analytics defines it |
| 12 | RD12 vs canon | Canon line 130: Rounds 1–5 order from the bracket | Consistent. TEST ENV's historical check (2012–2026 original slot ownership) becomes **reconciliation**: any year that differs is recorded as it ran, with a note |
| 13 | RD11: ChatGPT's preliminary 2026 timing numbers | From Keith's ruling: 72 selections; 69 intervals; median 2:25; p90 9:13 | **Being independently reproduced** from MFL timestamps, and expanded across all years with Discord evidence (§9). Intervals between recorded picks, not deliberation times |

## 6. P52 · Rookie Draft acceptance checklist
**Classes:** **M** = mandatory for the full launch · **G** = gated (needs a separate ruling, vote or rights clearance) · **E** = future enhancement · **I** = investigation first. **None is marked complete.** Not authorized for implementation.

| # | Check | Class |
|---|---|---|
| A1 | Four tabs; off-season states as RD1 | M |
| A2 | Three experiences stay in sync from one server state | M |
| B1 | Console: preselected current pick, fast player search, confirm, MFL read-back, then advance | M |
| B2 | Console: eligibility (rookie, not already drafted, Round 6 positions, fail-closed for an unknown position) | M |
| B3 | Console: verified pick ownership (traded, forfeited and compensation picks) | M |
| B4 | Console: correction and recovery (revert, re-enter, MFL mismatch) with an audit of who entered the pick and for which franchise | M |
| B5 | No owner approval step for routine commissioner-entered picks | M |
| C1 | Owner pick on Desktop and Mobile, including 1.01 | M |
| C2 | One accepted submission per pick; a duplicate from the owner or commissioner sees "already selected" | M |
| C3 | The draft advances only on MFL confirmation | M |
| C4 | The authentication dependency is resolved (TEST ENV) | M |
| D1 | One pick record: original and current franchise, slot, confirmed or provisional, trade history, compensation, restrictions | M |
| D2 | Historical ownership at selection time preserved | M |
| E1 | Contract preview and multi-year schedule from the canon §A1 schedule only | M |
| E2 | Automatic contract stamp after a confirmed selection, with the exact terms verified | M |
| E3 | Post-draft reconciliation report and safe repair (never the D6 path against production) | M |
| F1 | Scouting profiles, college production, combine, comparisons | M |
| F2 | External rankings shown only once cleared (#1757) | G |
| F3 | Private rankings, tiers, notes, watchlists, queues; import and export; originals preserved | M |
| F4 | Private boards inaccessible to the commissioner; sync meets the approved privacy requirements | M |
| F5 | No auto-pick from a private queue until the RD11 rule passes; the current hub toggle is hidden before the 2027 draft (needs Keith's go) | M |
| G1 | Owner mock draft: private, no writes | M |
| G2 | Commissioner rehearsal on the test league covering the broadcast, corrections, traded picks, Round 6, simultaneous submissions, contract failures; no MFL writes to 74598, no real notifications | M |
| H1 | Factual notifications as RD9, with preferences; no recommendations or private rankings | M |
| H2 | Correction post when a pick is reverted | M |
| I1 | Real-device testing, permission checks, sync and recovery; an end-to-end commissioner rehearsal | M |
| J1 | Draft Night presentation: core (on the clock, reveal, contract, ticker, recap), never blocking the draft, no private data | G (rights, Identity Studio artwork, TV testing; RD3 design ruled §12.10) |
| J2 | Highlight library: sources, permissions, playback, fallback graphics | I |
| J3 | Hit rates by slot and by owner: Advanced Analytics definitions; verified owner tenure | I |
| J4 | Remote viewing: a revocable, event-specific, read-only broadcast link; transactions, private boards, administration and controls protected separately; fullscreen, casting, recovery and TV readability tested (RD3-Q4) | G (real-device TV testing) |
| J5 | Broadcast controls: preview, skip, replay, mute, manual or automatic | G (with J1) |
| J6 | Standard (up to 45 s) and compact (20–30 s) presentations in any round; broadcast timing never delays a pick or affects the clock (RD3-Q1) | G (with J1) |
| J7 | Downtime content rotation with the current pick prominent; simple paused screen; no intermission system (RD3-Q5) | G (with J1) |
| J8 | Official factual post-draft report kept apart from labeled editorial; personalized franchise recaps; no advice or speculative grades (RD3-Q6) | G (J3 benchmarks) |
| K1 | Elapsed-time tracking and the RD11 staged flow, demonstrated in the isolated test build | G (league vote, then Keith's release go) |
| K2 | Live countdown enforcement and auto-pick | G (league vote, then Keith's release go) |
| L1 | Round 6 Order Reveal as a calendar event: unbiased server draw, recorded, published, rehearsal, no unauthorized rerun | M |
| L2 | Reveal presentation and animation | G (with RD3 artwork) |
| M1 | Rounds 2–5 follow the Round 1 order logic; canon and history reconciled | M |
| M2 | Compensation picks follow normal trading restrictions; canon line rewritten | M |

## 7. Capability reconciliation (Gate 1A, current Desktop, phone app, Mobile 2.0)
| Capability | Gate 1A | Desktop today | Phone / Mobile 2.0 | 2.0 result |
|---|---|---|---|---|
| Live board and on the clock | Rookie Draft is primary (N1) | Hub "Live" tab | Phone draft view; Mobile 2.0 through Home › Events | Draft Room (RD1) |
| Owner pick | Required | Hub pick button | The phone can't make 1.01 | RD4, mandatory |
| Commissioner entry | Primary journey (AR08) | Same route as owners; no read-back or audit | None | Console (RD2), mandatory |
| Presentation | Marquee (AR08) | None | None | Draft Night (RD3, pending design) |
| Prospect research and queue | Shared components | Static prospect files; browser-local queue; opt-in auto-pick | Limited | RD5; auto-pick held (F5) |
| Historical picks and tendencies | History (N4) | Hub tabs | None | History tab |
| Round 6 order | Server draw (AR08) | Browser draw; 2026 identity order | None | Pre-draft reveal (RD13) |
| Future picks | Pick record | Hub tab | Front Office | Prepare and History; one pick record (RD6) |
| Calculations | — | Hub tab | None | Rules & Help |
| Simulation | Mock draft kept | Commissioner toggle | None | Owner mock and commissioner rehearsal (RD8) |
| Discord pick posts | Kept (P10) | Each pick | — | Kept, plus correction posts (RD9) |

**No capability is retired.** Classic MFL draft pages remain the fallback; RD4 and RD2 don't remove them.

## 8. Launch blockers and dependencies (to TEST ENV)
- **D5:** the current-pick check, plus one accepted submission per pick (C2).
- **D6:** rookie contract repair salary defect; the automatic stamp after confirmation (E2).
- **D7:** Round 6 fails closed for an unknown position, and blocks offensive positions only (Conflict 5).
- **D8:** as recorded in AR08 §8.
- **The phone 1.01 defect** and its authentication dependency.
- **MFL read-back** after each pick, and an audit field for who entered it and for which franchise.
- **Pre-draft:** hide the hub's queue auto-pick toggle before the 2027 draft (§5.3). It's a production change and needs Keith's go.
- **Round 6 reveal:** server-side unbiased draw, recorded, with rerun protection (§5.5).
- **Calendar:** the Rookie Draft and the Round 6 Order Reveal as UPS Calendar events (#1750).
- **Canon owner:** Round 6 eligibility lines (reminder); the compensation-pick trading line (§5.2); Rounds 2–5 ordering wording; "4th-year option"; a factual note about the 2026 Round 6 order.
- **RD11 isolated test build:** test league and test environment only. No league 74598, no real Discord, no production D1. Demonstrates the staged flow on desktop and phone for owners before a vote.
- **Owner-tenure dataset** (for J3), via Advanced Analytics (#1759).
- **Highlight and headshot rights** (J2), and #1757 for external rankings.

## 9. Follow-ups that stay open
| Item | Status | Next |
|---|---|---|
| RD3 detailed Draft Night design | **Ruled and closed 2026-12-18 (§12.10)** | Dependencies only: rights, hit-rate validation, Identity Studio, TV testing |
| RD11 historical timing investigation | **Done (§13)**: 2018–2026; 2026 preliminary figures reproduced | The league-vote proposal, after the demonstration |
| RD11 isolated test build | Routed to TEST ENV | A demonstration owners can open on desktop and phone |
| RD11 league-vote proposal | Not started; waits for the evidence and the demonstration | Draft for Keith |
| AU9-Q (from R08) | **Resolved 2026-12-18 (R08 §6.1b): no pre-auction reset** | Canon and enforcement corrections via TEST ENV |

## 10. Visual refinements recorded for the whole-product review (P5)
- The Draft Room shows **elapsed time, not a countdown,** until RD11 passes.
- Round 6 labels say "IDP, K, P" (or "defense, kickers, punters"), never "IDP only".
- "4th-year option" everywhere.
- Draft Night and the Round 6 reveal share one broadcast visual system with Identity Studio.
- **From the RD3 ruling (2026-12-18):**
  - the current pick stays prominent during downtime rotation;
  - there is no separate intermission mode;
  - compact and standard presentations share one layout;
  - every clip carries source attribution;
  - fallback graphics match the clip frame;
  - the official report and editorial coverage are visibly labeled apart.

## 11. Status
**RD1–RD14 are recorded, and RD3 is fully approved (2026-12-18, §12.10).** R09 stays open **only** for the RD11 league rule (the timing research, the isolated demonstration and the vote), which doesn't block the next area. The R10 League inventory is next. P15, P31 and P32 stay tracked separately. PR #1754 stays an unmerged draft.

## 12. RD3 · UPS Draft Night: expanded broadcast proposal (for the final RD3 ruling)
Status: **expanded direction approved 2026-12-17; detailed broadcast design approved 2026-12-18 (§12.10 governs where it differs from this proposal).** The private visual study (frames F1–F9, sample data only) is held with the R09 private materials.

### 12.1 · Design rules (non-negotiable)
1. **The show never delays the draft.**
   - The presentation reads only MFL-confirmed draft state. It never writes, and it never gates pick entry.
   - Pick entry (RD2 console, RD4 owner submission) runs whether or not the show is running.
   - When the next pick confirms during a segment, the show cuts to it (automatic mode) or flags it (manual mode).
2. **The commissioner can skip, replay, mute or pause anything.** Automatic mode caps the segments for one pick at **45 seconds** (proposed).
3. **No private information on screen:** no private boards, queues, rankings, proxy values, owner notes, or contact details. A franchise's "current owner" metric uses owner-tenure facts (R10 LG5), never personal data.
4. **Facts and research are separated.**
   - Facts: pick, player, contract, trade chain.
   - Research metrics: hit rates and "notable picks". Each carries the label "UPS research metric · definition pending Advanced Analytics validation" and a sample size.
   - A metric below the minimum sample shows "Not enough history".
5. **No advice** (P10). Trends are factual counts ("3 of the last 4 picks were WR"), never "best available".
6. **Elapsed time only.** No pick countdown or auto-pick appears until RD11 is approved by league vote and production release is separately authorized.
7. **Rehearsal (RD8)** runs the full show against the test league, with no real MFL writes and no league notifications.

### 12.2 · Run of show for one pick
| Step | Trigger | Frame | Default length | Notes |
|---|---|---|---|---|
| 1. On the clock | Previous pick confirmed by MFL | F2 | Until the next pick confirms | Franchise branding, pick number, original vs current franchise, trade chain, elapsed time, last picks, up next |
| 2. Pick confirmed | MFL read-back shows the new pick | n/a | n/a | The console has already advanced; the show follows |
| 3. Reveal | Step 2 | F3 | 8 s | "With the Nth pick in Round R, FRANCHISE select…", player card, rookie contract terms |
| 4. Highlight (optional) | A curated clip exists and isn't muted | F4 | ≤ 20 s | Otherwise the fallback motion stat card runs for the same slot, or the step is skipped |
| 5. Context (optional) | Metrics are validated, or labeled research | F5 | 12 s | Slot hit rate; current-owner hit rate separate from franchise history; notable prior picks at the slot |
| 6. Return | End of segments, or the next pick confirms | F2 | n/a | Ticker updates throughout |

Between rounds: an intermission card (F1) with a show countdown set by the commissioner (not a pick clock), the round recap, positional counts and intermission content. After the draft: the post-draft report (F7).

### 12.3 · Elements and data sources
| Element | Source | Status |
|---|---|---|
| Pick order, pick, confirmation time | MFL draft results (authoritative pick record, RD6) | Exists |
| Original vs current franchise, trade chain | MFL draft pick trades, future picks (one pick record, RD6) | Exists; chain assembly to verify |
| Rookie salary, contract years | Canon rookie schedule, through the authoritative contract service (RD7) | Exists; no separate calculation engine |
| Player bio, college, NFL draft round, pick and team | Prospect files and the player profile service (RD5) | Partly exists (2026 static prospect files); needs a yearly ingest |
| Position-specific college production | College data source | **Needs ingest and rights check** (RD5 data inventory) |
| Combine and pro-day results | Combine data source | **Needs ingest and rights check** |
| Player headshots | Licensed image source | **Needs rights check.** Placeholder silhouette is the fallback. No public redistribution of player imagery |
| Highlight clips (about 20 s) | Curated pre-draft list (§4) | **Needs rights check** per source |
| Slot hit rate, owner hit rate, franchise hit rate | UPS history (2012–2026 draft results) and owner-tenure records (R10 LG5) | **Needs an Advanced Analytics definition** (position differences, scoring eras, sample size, development time). Owner tenure records need verification |
| Notable prior picks at the slot | UPS draft history | Exists as facts; the "notable" selection rule needs a definition |
| Positional trends, round recap, ticker, post-draft report | Live confirmed picks | Exists (derived) |
| Franchise branding | Identity Studio (#1761) | **Pending Identity Studio.** Study colors are placeholders |

### 12.4 · Highlight library (investigation)
- **Allowed approach: embedding only.**
  - Use the official embedded player with start and end times, from uploaders who permit embedding (for example official school, conference or league channels).
  - Each clip is reviewed and added to a **curated list before the draft**: player, URL, start, end, uploader, embed allowed (yes/no), and the date it was checked.
- **Not allowed:** downloading, clipping, re-encoding or re-hosting footage.
- **Playback checks to run in rehearsal:**
  - embed autoplay rules (sound off until a tap on phones);
  - the TV path (browser on the TV, Chromecast tab cast, AirPlay mirroring);
  - ads or end screens inside embeds;
  - geo and age blocks;
  - start-time accuracy;
  - recovery when a clip is removed after curation.
- **Fallback graphic:** a motion stat card for the same slot length. It runs when:
  - no clip is cleared;
  - the clip fails to start within 3 seconds (proposed);
  - the embed is blocked;
  - or the commissioner mutes highlights.
- **Open legal point:** whether embedding third-party highlights at a private league event needs any permission beyond the platform's embed terms is not verified.

### 12.5 · Commissioner broadcast controls (F8)
- **Monitors:** Program (on air) and Preview (next).
- **Controls:**
  - Take;
  - Skip segment;
  - Replay last;
  - Mute highlights;
  - Manual/Automatic mode;
  - Pause presentation;
  - Return to board;
  - "Correction: pick under review" banner, tied to the RD2 correction flow.
- **Sync status:** last MFL-confirmed pick, what's on air, lag, TV output, remote viewer count.
- **Always visible:** "Entry console ready. The presentation never blocks pick entry."

### 12.6 · Remote viewing (F9)
- A read-only phone and desktop view of the same show: on the clock, latest pick, tap-to-play highlight (sound off by default), up next, board and recap.
- The same privacy rules as the TV.
- Access follows the approved franchise-only authentication (to confirm).

### 12.7 · Dependencies
- **Identity Studio (#1761):** wordmark, franchise marks and colors, motion package.
- **Advanced Analytics:** hit-rate and "notable" definitions.
- **RD5 data inventory:** college, combine and headshot sources and rights.
- **RD2 and RD4:** confirmed-pick read-back.
- **RD6:** one pick record.
- **RD7:** contract terms.
- **RD8:** rehearsal.
- **RD11:** clock display stays elapsed-only until ruled.

### 12.8 · Open questions for Keith (answered 2026-12-18; see §12.10)
1. Automatic-mode cap per pick: is **45 s** right, and should Round 6 picks get a shorter package, such as a reveal only?
2. Should the current owner's hit rate appear on the shared TV at all, or only on that franchise's own screens? It's a league-visible comparison of a person's record.
3. Highlights: are only official school, conference and league uploads OK, or are other channels allowed if embedding is permitted?
4. Remote viewing: franchise sign-in only, or a view-only link the commissioner can share?
5. Intermission content: round recaps and trends only, or also commissioner segments (announcements, awards)?
6. The post-draft report: facts only (as shown), or add a labeled research section once Advanced Analytics definitions exist?

### 12.9 · Not verified
- Every figure in the study is sample data.
- No clip source, headshot source or college or combine data source has been rights-checked.
- TV, cast and AirPlay playback is untested.
- Franchise colors are placeholders.
- Owner-tenure records are unverified.

**Frames (private study, sample data):**
- F1 Intermission
- F2 On the clock
- F3 Pick reveal
- F4 Highlight and fallback
- F5 Context and hit rates
- F6 Trends and recap
- F7 Post-draft report
- F8 Commissioner broadcast controls
- F9 Remote viewer on a phone

### 12.10 · Final RD3 ruling (Keith, 2026-12-18): Q1–Q6 fully approved; detailed broadcast design closed
These approve design requirements only. **They do not authorize** production changes, merging or deployment. Keith's full text governs; this table is the working summary.

| # | Ruling |
|---|---|
| RD3-Q1 Presentation timing | **Standard:** up to **45 s**, including a highlight segment of about 20 s.<br>**Compact:** 20–30 s, optional, available in any round.<br>**No mandatory shorter Round 6 package** (supersedes my §12.8 suggestion).<br>The commissioner can skip and replay segments.<br>Broadcast timing **never delays a selection or affects the draft clock** |
| RD3-Q2 Owner performance | **Factual owner hit rates:** career, by round and by position.<br>**Shown alongside:** league benchmarks and historical results at the pick position.<br>**Kept separate** from franchise history.<br>**Advanced Analytics validates:** the definitions, sample sizes, scoring-era adjustments and development time.<br>The same calculations are reused in Rookie Draft History |
| RD3-Q3 Highlights | **A curated, rights-cleared library, by priority:**<br>1. Official college, conference and NFL channels.<br>2. Authorized sports broadcasters.<br>3. Independent creators with verified permission.<br>**It includes:** commissioner preview, source attribution, selected segment timestamps, pre-event playback testing and fallback graphics.<br>**Investigate** automating the annual prospect-highlight discovery.<br>**Embedding permission is not** permission to download, edit or rehost footage |
| RD3-Q4 Remote viewing | **A revocable, event-specific, shareable read-only broadcast link,** suited to TVs and remote viewers (supersedes "restricted to the league").<br>**Protected separately:** owner transactions, private boards, commissioner administration and broadcast controls.<br>**Tested:** fullscreen, casting, connection recovery and TV readability |
| RD3-Q5 Contextual content | UPS doesn't usually take scheduled breaks, so there's **no dedicated intermission system** (supersedes frame F1 as a separate mode).<br>**During natural downtime** (a franchise is deciding or actively shopping), the broadcast rotates league history, franchise achievements, draft statistics and UPS Center content.<br>The **current pick stays prominent.** A simple paused screen covers unexpected interruptions.<br>The content is reused before and after the draft |
| RD3-Q6 Post-draft reporting | **The official report is factual:** confirmed selections, acquisitions, rookie contract commitments, positional distributions and validated historical benchmarks.<br>**Editorial coverage** in UPS Wire and UPS Center is clearly labeled and may add richer storytelling: surprises, notable trades, franchise tendencies, historical comparisons.<br>**Personalized franchise recaps** are included.<br>**Not included:** prescriptive management advice, or speculative grades presented as outcomes.<br>**Retrospective evaluations** use validated metrics once enough time has passed |

**Dependencies kept explicit:**
- **Image and video rights:** headshots, highlights and external data (J2).
- **Hit-rate validation:** Advanced Analytics (#1759), plus verified owner tenure (J3).
- **Identity Studio artwork** (#1761).
- **Real-device TV testing:** fullscreen, casting and recovery (J4).

**Kept separate:** RD11 (the timing research, the isolated demonstration and the league vote) and the P52 launch requirements.

**Status:** the RD3 detailed broadcast design decision is **closed**.

## 13. RD11 historical timing investigation (aggregates only)
**Source:** MFL draft results, read-only, with each pick's entry timestamp and MFL comment. Long gaps were classified using MFL trade records and the league Discord export.
- **Coverage:** usable pick times exist for **2018–2026 only**. 2011–2012 hold empty slots, and the 2013–2017 drafts ran outside MFL.
- **Privacy:** the per-pick detail and evidence pointers are held privately. No franchise or owner is named here.
- **Verification:** the per-year medians, counts and maximums were re-derived from the per-pick file.

**Gaps between consecutive recorded picks within one draft session (minutes:seconds)**
| Year | Picks | Intervals | Median | p90 | Max | > 5 min | > 8 min | > 10 min |
|---|---|---|---|---|---|---|---|---|
| 2018 | 71 | 70 | 1:51 | 5:04 | 8:37 | 8 | 1 | 0 |
| 2019 | 72 | 71 | 0:54 | 3:04 | 86:36 | 3 | 2 | 2 |
| 2020 | 72 | 71 | 2:04 | 3:56 | 8:49 | 3 | 1 | 0 |
| 2021 | 72 | 71 | 1:39 | 3:58 | 7:12 | 5 | 0 | 0 |
| 2022 | 72 | 71 | 2:13 | 6:47 | 11:30 | 13 | 7 | 5 |
| 2023 | 72 | 71 | 2:30 | 7:08 | 19:24 | 13 | 4 | 2 |
| 2024 | 72 | 71 | 1:26 | 6:47 | 23:45 | 11 | 6 | 4 |
| 2025 | 72 | 71 | 2:06 | 7:15 | 16:19 | 15 | 3 | 2 |
| 2026 | 72 | 69 | 2:25 | 9:11 (9:13 nearest-rank) | 24:09 | 21 | 9 | 3 |
| **Pooled** | 647 | 636 | 1:51 | 6:15 | 86:36 | 92 | 33 | 18 |

**Notes on the table:**
- 2018 is missing a record for pick 4.12.
- Every draft from 2018 to 2025 finished in one evening, in 2 h 34 m to 3 h 52 m.
- In 2026, the last two picks came the next morning. Those overnight intervals are excluded.
- **The preliminary 2026 figures reproduce exactly.** The 9:13 p90 is the nearest-rank value; 9:11 is the interpolated value.

**Why the 92 gaps over 5 minutes happened (best evidence; a trade in the window shows trading was under way, not that it caused the whole delay)**
| Class | Count |
|---|---|
| A trade involving the pick on the clock was executed in MFL during the gap | 33 (8 of the 18 over 10 min) |
| Another trade (players or future picks) was executed during the gap | 2 |
| Trade discussion in Discord, with no MFL trade | 3 |
| A site or pick-entry problem was reported | 2 |
| MFL's draft timer expired and auto-picked | 1 |
| Correction or announced break | 0 |
| **Unexplained** (the default; no attribution without evidence) | 51 |

**Limitations:**
- **Timestamps record entry, not decision.** The commissioner entered most picks (27 to 65 of 72 a year since 2019), so times lag or bunch.
- **The first pick of each draft can't be measured,** because MFL doesn't record when a pick went on the clock.
- **Discord covers only the 2023–2026 drafts,** and much draft talk is on an unrecorded voice call. 15 of the 51 unexplained gaps are from 2018–2022, which have no Discord coverage.
- **One gap sets the pooled maximum:** 2019's 86:36 gap contains four trades.

**Historical fact relevant to the vote:** MFL comments on 2018 pick 1.01 and 2019 pick 6.05 read "Timer expired. Pick made based on ADP Rank" (or similar). **An MFL draft timer with ADP auto-pick was active in at least 2018 and 2019.** When it was turned off, and why, isn't established here. The league-vote proposal should state this history, and Keith may know the reason.

**Next:** the isolated test demonstration (routed to TEST ENV), then a league-vote proposal draft for Keith.

**R10 LG5 note (2026-12-18):** the owner-centric identity ruling applies here. Hit rates, team tendencies (now owner tendencies) and historical pick ownership credit the owner at the time, from the one verified ownership source. See [R10 §12](R10_league_package.md).

## 14. RV1 final visual rulings (Keith, 2026-12-19): acceptance additions
RV1 and RV1-Q1..Q5 are fully approved. Record: [P5 §A.15a](P5_consistency_review_package.md). These checks join P52. Visual approval is not implementation validation. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| RA1 | Draft Night reads as a professional, distinctive UPS sporting presentation | RV1 |
| RA2 | The shared broadcast features all franchises equally | RV1 |
| RA3 | The draft board stays readable at narrower widths | RV1 |
| RA4 | A confirmed selection and a confirmed rookie contract are separate, separately labeled facts | RV1, RV1-Q2 |
| RA5 | Commissioner rehearsal and live environments are unmistakably different | RV1, RV1-Q4 |
| RA6 | The proposed draft clock is shown without enforcement until a league vote | RV1, RV1-Q4, RD11 |
| RA7 | Mobile pick submission has its own studies and validation | RV1, RV1-Q5 |
| RA8 | Prospect statuses are exactly Available, Selected, Selection pending, On a UPS roster, Restricted, Not verified | RV1-Q1 |
| RA9 | Eligibility, current pick ownership, round restrictions and confirmed selections come from authoritative server checks; no new league eligibility rules | RV1-Q1 |
| RA10 | Private rankings and notes survive a prospect becoming unavailable; NFL draft position is distinct from personal rankings | RV1-Q1 |
| RA11 | The draft advances on MFL's confirmation of the selection; the rookie contract is applied from the authoritative schedule and verified against MFL | RV1-Q2 |
| RA12 | A failed or unconfirmed contract goes to commissioner attention, never reverses or duplicates the selection, keeps its audit history and doesn't delay the draft | RV1-Q2 |
| RA13 | The broadcast includes franchise identity, animated announcements, headshots and bios, college and combine data, rights-cleared highlights, same-slot history, owner draft history across renames, trends, pick trades and recaps, each only when its source is cleared | RV1-Q3 |
| RA14 | Standard and compact modes, manual commissioner controls and revocable read-only viewer access are kept | RV1-Q3 |
| RA15 | Context rotates during natural downtime with no intermissions; unavailable content is replaced by useful verified information, not notices | RV1-Q3 |
| RA16 | Official reporting is separate from editorial coverage; the broadcast never delays the draft | RV1-Q3 |
| RA17 | Owner mock drafts are private and hypothetical; rehearsals are isolated from production, live Discord and league transactions, and cover the listed scenarios | RV1-Q4 |
| RA18 | Desktop and Mobile both provide persistent current-pick info, searchable prospects, private rankings and queue, contract preview, duplicate prevention, unsent selections kept through refresh, MFL status check before retry, shared results | RV1-Q5 |

## 15. CP3, CP4 and CP5 (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.21](P5_consistency_review_package.md). **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| RA19 | No navigation indicator for preparation availability; Live and On the clock only for actual draft activity; preparation, rankings and queues inside Rookie Draft | CP3 |
| RA20 | Draft eligibility is distinct from Market acquisition eligibility; Locked only for a real temporary restriction, with reason and pathway; rechecked when the draft concludes; Not verified when the check can't complete; no new states | CP4 |
| RA21 | Before the order is official: projected salary range from the approved schedule and possible positions, narrowing as the order forms; once official: the exact scheduled salary; projected obligations labeled apart from confirmed contracts and cap; shared Front Office calculation; no contract before a confirmed selection | CP5 |

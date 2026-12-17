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
  - The Rookie Draft overlaps the ERA weekend (Option C calendar). Home and Needs You must show both without merging them.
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

# Approval register · UPS Desktop 2.0

The single record of what Keith has approved, what needs refinement, and what is undecided. Updated after every review session. A design approval never approves a financial, roster or contract rule.

**Statuses:**
- **Approved:** Keith approved this scope, on this date.
- **Refine:** direction accepted, with changes required.
- **Undecided:** not yet reviewed, or a decision is open.
- **Not authorized:** must not start.

## Gates

| Item | Status | Date | Note |
|---|---|---|---|
| Gate 1A · product discovery | **Approved** | 2026-12-15 | `docs/ups3/gate1a/` |
| Prime Time visual identity | **Refine** | 2026-12-15 | Retained as the working foundation. No third wholesale redesign. |
| Gate 1B · visual direction | **Undecided** | — | Under review. Reviewed area by area after the product map and page specifications. |
| Gate 1C · design system and prototype | **Not authorized** | — | — |
| Gate 2 · build | **Not authorized** | — | — |
| Production changes or deployments | **Not authorized** | — | — |

## Elements retained by Keith (2026-12-15)

| Element | Status |
|---|---|
| Nine primary destinations, with the names Front Office and Game Day | Approved as the working baseline |
| Rookie Draft and Free Agent Auction as top-level destinations | Approved as the working baseline |
| Season-aware Home; lifecycle strip (may be compact) | Retained |
| Mobile 2.0 colors and condensed type; franchise identities; headshots | Retained |
| Multiyear contracts shown beside production | Retained |
| Multi-opponent Game Day; IDP, K and P treated as first-class positions | Retained |
| Bijan player-page direction; playoff Home with matchup and draft-pick implications | Retained |
| Hard-coded logo crops and derived palettes | **Not retained.** Replaced by Franchise Appearance settings (requirement only). |

## Product areas (reviewed one at a time, in this order)

| # | Area | Purpose agreed | Specification | Design | Workflow demonstrated | Status |
|---|---|---|---|---|---|---|
| 0 | Product map and navigation | — | Document 1 | — | — | Undecided |
| 1 | Home | — | Document 2 §1 | Studies 1A, 1B | — | Undecided |
| 2 | Front Office | — | Document 2 §2 | Studies 2, R4 | Extension (J3) | Undecided |
| 3 | Game Day | — | Document 2 §3 | Studies 4, R6 | Lineup (J1) | Undecided |
| 4 | Players | — | Document 2 §4 | Studies 3, R1B | — | Undecided |
| 5 | Market | — | Document 2 §5 | Studies R5A, R5B | Bids (J7), trade (J9) | Undecided |
| 6 | Rookie Draft | — | Document 2 §6 | Studies 6A–C, R3 | J11 | Undecided |
| 7 | Free Agent Auction | — | Document 2 §7 | Studies 5A–C, R2 | J10 | Undecided |
| 8 | Statistics | — | Document 2 §8 | Studies 7A, R1A | — | Undecided |
| 9 | League | — | Document 2 §9 | Studies 7B, R7 | — | Undecided |
| 10 | Utility, settings, commissioner, onboarding | — | Document 2 §10, Document 5 | — | J13–J15 | Undecided |
| 11 | Franchise Appearance | — | Document 2 §11 | — | J14 | Undecided (requirement only) |
| 12 | Themes: Light, Dark, High Contrast | — | Document 1 §2 | Study R6 | — | Undecided |

## Decisions (Document 6), taken one at a time in this order

| # | Decision | Recommendation | Status |
|---|---|---|---|
| D1 | Where Desktop 2.0 lives; owner and commissioner sign-in | Its own site, sharing Mobile 2.0's sign-in | Undecided |
| D2 | What "Classic MFL" opens | Link turns Lite Mode on (transition) | Undecided |
| D3 | Which contract actions apply immediately at launch | Keep today's split; desktop made truthful | Undecided |
| D4 | Franchise art and colors authority | Hybrid | Undecided |
| D5 | People and names in franchise art on public pages | Members only | Undecided |
| D6 | Maximum bid reading; IR in the 27 | "After this player", IR excluded (separate rule change) | Undecided |

## Revision 2 regressions to restore in the next refinement (not new builds)

| Area | Restore | Status |
|---|---|---|
| Free Agent Auction | Nominate and nominations left; tabs; contract type; "Just won"; full lists | Open |
| Rookie Draft | Pick ownership grid; "Your picks"; rounds 3–6; taxi spots | Open |
| Game Day | Lineup editing with bench, status and validity; freshness line; Playoffs tab | Open |
| Home | Correct 2027 cap ($129K, $171K room); no "Extend" on contracts ending in 2026 (tag or auction only) | Open |
| Market | Window state from the server; recent production over games in the window | Open |

## Rule and data items kept separate from design

| Item | Status | Where |
|---|---|---|
| Single-week records (Statistics) | Wrong for WR, K and DB; not shown until corrected | Document 3 §B |
| Maximum bid, $160K vs $161K | Analysis delivered; **no server change** under Desktop 2.0; ruling is D6 | Document 6, Appendix A |
| IR in the 27-player count | Undecided (part of D6); canon line 420 says IR does not count, the server counts it | Document 6, Appendix A |
| Replacement-level / scarcity method | Proposal only, not approved; the rank 1 − rank 12 chart is invalid | Document 3 §B |
| xFP values | Not approved for display (only the Over Expectations definition is approved) | — |
| 2027 League Calendar (contract deadline and event dates) | Commissioner configuration needed before any 2027 extension | #1750, draft #1751 |

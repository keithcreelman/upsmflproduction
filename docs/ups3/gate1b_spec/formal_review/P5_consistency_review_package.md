# P5 · Whole-product consistency review and final visual approval: decision inventory

UPS Desktop 2.0 (#1739), Gate 1B, prepared 2026-12-18. **This package approves nothing.** Earlier functional approvals are **not** final visual approval. Gate 1C, Gate 2, implementation, merging, deployment and production changes are not authorized. PR #1754 stays an unmerged draft.

**Process (Keith, 2026-12-18):**
- The complete inventory is presented first (this document).
- Each decision then comes with recommendations, alternatives, known weaknesses and visual evidence, and is ruled one at a time with Keith and ChatGPT.
- Full approvals, partial approvals and deferrals are recorded.
- Unresolved items are revisited before Gate 1B is declared ready.
- Evidence is organized through the [visual review index](13_VISUAL_REVIEW_INDEX.md).

**Order:**
- **Part A** (cross-cutting rules) is ruled first, because every corrected study must apply them.
- **Part B** (final visual approval per area) follows, one area at a time, on corrected studies.
- **Part C** is the return pass over anything left unresolved, then R17.

## Part A · Cross-cutting decisions (revised 2026-12-18 after Keith's direction)
**Keith's direction (2026-12-18):**
- Judge the visual design as a whole, rather than only making existing components consistent.
- Avoid excessive cards, rounded containers, nested panels, decorative badges and unnecessary headings.
- Prioritize density, readability and meaningful hierarchy, and give data-heavy workspaces room.
- Distinguish operational workspaces, research tools, editorial content and live events.
- Keep one coherent identity without forcing one layout everywhere.
- Say where earlier studies need substantial improvement, not just standardization.
- **Existing personal-data protections are confirmed preserved.**

Each decision shows the existing design, its weaknesses, the recommended revision and alternatives on a private evidence board. Decisions are ruled one at a time.

| # | Decision | Status |
|---|---|---|
| **CR1** | **Kinds of page and what holds content.** Four kinds (workspace, research, editorial, live event) within one identity, each with its own layout. Container rules: no card inside a card; cards only for peer objects; small radius on controls, not page sections; section headings only where needed, without a rule under each. Includes the list of studies needing a rebuild versus refinement | **Presented 2026-12-18**: evidence board (private), awaiting ruling |
| CR2 | Hierarchy and headings: how importance is shown without a box or a rule on every block; when a heading is needed | Pending |
| CR3 | Labels, badges and status: in-product status words vs study-only labels; at most one marker per value; badges replaced by plain text where possible | Pending |
| CR4 | Typography: condensed headings only where they carry hierarchy; sizes; tabular numbers | Pending |
| CR5 | Money and number presentation | Pending |
| CR6 | Franchise identity presentation (D4, D5) | Pending |
| CR7 | Duplicated information: each fact has one home | Pending |
| CR8 | Tables and density: row height, sticky headers, frozen first column, Compact option, emphasis rules (no highlight on half the rows) | Pending |
| CR9 | States: loading, empty, stale, unavailable, error, disabled, success | Pending |
| CR10 | Navigation chrome and the vertical budget before content | Pending |
| CR11 | The live-event family (Game Day live, auctions, Draft Night, playoffs) | Pending |
| CR12 | Themes applied to every corrected study (Stage 1) | Pending |

**Studies needing substantial improvement (CR1 board, four studies re-read):**
- **Market free agents and the FAA/ERA studies:** rebuild on the workspace pattern.
- **Home:** recompose, keeping the approved order and functions.
- **Game Day analysis:** recompose around charts, and add a true live-event frame.
- **Front Office roster:** refine only.
- **Other areas** are assessed against their kind at their V decision.

## Part B · Final visual approval by area (after Part A)
| # | Area | Refinements to apply | Evidence status |
|---|---|---|---|
| V1 | Navigation and shell | R01 header, N9 sequence; CR10 | Needs a corrected study (R12, R11 utility bar) |
| **V2** | **Home** | R02-5 A–F (P13); CR1–CR12 | **Corrected study v4 ready**: three themes, five widths (private). Part A rulings may require a v5 |
| V3 | Front Office | P19, P21, P23, P25, P29, P33 | Needs a corrected consolidated study |
| V4 | Game Day | P39 | Needs a corrected study |
| V5 | Players | P46 | Needs a corrected study |
| V6 | Statistics | R06 §8, §11 | Needs a corrected study |
| V7 | Market | R07 §7; remove "lot" | Needs a corrected study |
| V8 | Auctions (FAA, ERA) | R08 §10 (1–7); D6 display | Needs corrected studies |
| V9 | Rookie Draft and Draft Night | R09 §10 and the RD3 refinements | Needs a corrected study; RD3 broadcast study exists |
| V10 | League | R10 §10; LG5 and D5 display | Needs a corrected study |
| V11 | Utilities and commissioner workspace | R11 (UT1–UT11; eight-section map) | Needs new studies |
| V12 | Franchise identity presentation | D4, D5, CR5 | Depends on Identity Studio approvals; fallback presentation can be approved now |

## Part C · Return pass
Any partial approval or deferral from Parts A and B is revisited, then [R17](12_GATE1B_REMAINING_SEQUENCE.md) (Gate 1B as a whole).

## Known weaknesses of this review
- **Most studies predate later rulings**, so each area needs a corrected study before its V decision.
- **Sample data** is used where nothing real was captured. It is labeled, never invented as real.
- **Static evidence** says nothing about behavior, performance or real browsers (Stage 2).
- **Identity Studio art** exists only for the RD pilot.

## Next
- **CR1** presented with its private evidence board; awaiting Keith's ruling. CR2 follows.
- **Home (V2):** its corrected study is ready now and can be reviewed alongside Part A.

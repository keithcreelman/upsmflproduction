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

## Part A · Cross-cutting consistency decisions
| # | Decision | Recommendation | Alternatives | Known weaknesses | Evidence |
|---|---|---|---|---|---|
| **CR1** | Containers: cards, panels and sections | One **section** pattern (heading, optional "All →" link, content). Cards only for discrete objects (a player, a matchup, an event, a report). No card inside a card. A panel exists only when it groups actions | Keep per-area styles (faster now, but inconsistent); cards everywhere (the 2026 KPI-tile clutter) | Some approved studies (Home pulse, FO summaries) use nested cards and need redrawing | A consistency board (to prepare): the same content in today's area styles side by side |
| **CR2** | Status and data labels | **Two separate vocabularies.** In-product labels: Official, Calculated, Simulated, Provisional, Unconfigured, Not verified, Stale, Unavailable (R10 LG2, LG9; R03). Study-only labels (Actual, Replay, Sample) never ship. One badge per value at most; words always present, color only reinforces it (R12-T1) | One merged list (blurs study evidence with product truth) | Several studies show more than one badge per figure | Board: every label in use today, mapped to the two lists |
| **CR3** | Typography | Barlow Condensed for page and section headings only; Inter for body and data; **tabular numbers** in every table and money figure; 12 px minimum (14 px body); one scale of six sizes | A single family (simpler, but loses the sports-publication feel approved in R02-5 B) | The heading font must be confirmed with Identity Studio's wordmark direction | Type specimen in three themes |
| **CR4** | Money and number presentation | One formatter: `$12.5K` in tables, a full `$12,500` on hover or detail. Signed deltas (+/−) with words ("over cap"). Cap year always labeled. Individual vs aggregate rounding as R03-4 ruled. Never round a bid allowance up | Full figures everywhere (too wide at 1024); $K everywhere (loses exact detail) | Existing studies mix `$12K`, `12.0K` and `$12,000` | Board: every money form found in the studies |
| **CR5** | Franchise identity component | One franchise mark plus name component in every surface, in four sizes, with the ring-mark fallback until Identity Studio art is approved (D4). Owner name shown per D5 and R10 §13.1 (members by default; public only inside approved branding) | Area-specific identity treatments (P39 and P46 each proposed their own) | Twelve-franchise validation waits on Identity Studio art | Component sheet: twelve franchises × three themes, using current MFL art and fallbacks |
| **CR6** | Duplicated information | **Each fact has one home** (LG7 principle). Elsewhere it appears as a one-line summary linking to that home. Specific fix: the trade-deadline spotlight and pulse no longer repeat the owner's trade (R02-5 D) | Allow repeats when "useful" (how the duplication arose) | Needs an inventory of repeated facts across the nine destinations | Duplication map (to prepare) |
| **CR7** | Removing the "AI-generated aesthetic" | No decorative gradients, glows, glass or emoji; no hero art (R02-5 B); restrained accents; real sports-publication hierarchy; plain microcopy without filler adjectives; no invented imagery or assets | A bolder branded look now (it depends on Identity Studio, which is not ready) | A matter of taste. ChatGPT's independent read is especially useful here | Before/after pairs from Home, FO and Game Day |
| **CR8** | Density and tables | Comfortable default, Compact option (R03 V6). One table standard: sticky header, one sort indicator, numbers right-aligned, a frozen first column at 1024, row height 40/32 px. Five widths (R12-T6) | Per-area tables (Statistics and FO differ today) | Dense Statistics tables at 1024 need a horizontal-scroll rule | Table specimen at 1024 and 2560 |
| **CR9** | States | One pattern for each of the seven states (loading, empty, stale, unavailable, error, disabled, success), each with words, an as-of time where relevant, and the next step. "Couldn't check" is never shown as "nothing due" | Area-specific states | Few studies draw states; most need new frames | State sheet in three themes |
| **CR10** | Navigation chrome | Header, utility bar, primary navigation, sub-tabs and side sheets in one style everywhere (R01, R03-7 P33). The account menu holds the theme quick switch (R12-T5) | — | The R01 studies predate R12 and R11 | Shell frames at five widths |
| **CR11** | Seasonal and event presentation family | Draft Night, the Round 6 reveal, auction live views and playoffs share one "event" visual system with Identity Studio (R09 §10), with platform-appropriate layouts | Separate looks per event | Broadcast readability on TV is untested (Stage 2) | Event frames side by side |
| **CR12** | Theme application (Stage 1) | Every corrected study is shown in Dark, Light and High Contrast with the R12 thresholds. Home v4 is the template | — | Only Home is done so far | Home v4 (private) |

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
- **Part A evidence:** prepare a private **consistency board** showing today's inconsistencies side by side for CR1–CR9, then present **CR1** in full.
- **Home (V2):** its corrected study is ready now and can be reviewed alongside Part A.

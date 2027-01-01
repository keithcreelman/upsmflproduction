# Gate 1C · Checkpoint 1: design system (UPS Desktop 2.0, #1739)

> **Ruled 2026-12-19 (Keith): APPROVED, subject to ChatGPT's corrections C1-Q1 to C1-Q4 and the additional validation in §8.** Checkpoint 2 is authorized.

Prepared 2026-12-19 for **ChatGPT's independent assessment**, then Keith's formal ruling. The authorization is in the [Gate 1C proposal §14](../gate1b_spec/formal_review/16_GATE1C_PROPOSAL.md). This is design work only: nothing is implemented or deployed, and Mobile 2.0 is unchanged. PR #1754 stays an unmerged draft.

The artifacts are held privately (custodian: the Gate 1B/1C design session), with a private, phone-openable preview. This public document summarizes them, and the private links live in Keith's private project.

## 1. What checkpoint 1 covers
Checkpoint 1 is the design system: tokens, components, three themes and the four layout patterns (GC-A).

| Deliverable | State | Evidence |
|---|---|---|
| **C1 token source** | v0.1.2: one versioned JSON file and the CSS generated from it. Three themes with 93 color tokens each; Vibrant and Plain position colors; type, spacing, Comfortable and Compact density, the 3 px radius, borders, elevation, layout widths, motion and z-index. Identity values are slots only (V12) | Token file, generator |
| **C2 formatting tokens** | Pure functions with tests (51/51 pass). They cover: "Updated … ET · source", "As of …", "time not recorded"; exact money and compact K/M without decimals; the win–loss en dash; countdowns; NFL team codes; contract-type and position labels (XA-7); "Projected" vs "Estimate" (XA-2) | `format.js`, tests |
| **C3 component reference** | 18 spec pages, plus a header lab, all in three themes with every state, and anatomy, tokens, do and don't, accessibility and acceptance rows. **Shell and status:** navigation shell, Alerts and Commissioner, viewing-as banner, markers, status, acquisition, draft and outcome labels, stamps, dialogs and confirmations, states, preferences, prototype ribbon. **Data:** table, player and franchise cells, money and cap, charts, win probability, UPS Center reader, Reports Library (seven categories including Statistics & Methods), calendar and countdown | Private component pages, 95-page PDF |
| **C4 contrast report** | 543 pairs, **0 blocking failures**. Eleven failures were corrected to meet T-A2. Each is recorded with before and after values, and the control-border color reuses Mobile 2.0's already approved values | Contrast report |
| **Four layout patterns (CR1, GC-11)** | Working demos of Workspace (Front Office), Research (Statistics), Editorial (UPS Center) and Live Event (Game Day), at five widths in three themes. Identity is prominent on Home and live events and restrained in research (CR5) | Layout demos |

## 2. Checks run

| Check | Result |
|---|---|
| No hard-coded values in components (GC-1) | A grep found no hex colors and no raw px outside the token files |
| Contrast (T-A2) | 0 blocking failures. Text is ≥ 4.5:1 in Light and Dark and ≥ 7:1 in High Contrast; controls ≥ 3:1; High Contrast is never below Dark |
| High Contrast position colors (R12 T2) | Both Vibrant and Plain pass the High Contrast thresholds (labels 9.8–18.4:1, marks ≥ 8.6:1), so both are kept |
| Header folding (NV1-Q3, NV1-S) | Folding is by measured space, with no breakpoints in navigation and no type shrinking. A DOM check found no header overflow in any theme at five widths |
| Isolation (GC-C, GC-15) | The request log shows page requests only to the local preview and Google Fonts. Repository `git status` is clean, and `site/m` and `apps/mobile2027` are unchanged |
| Traceability (GC-F, GC-17) | 125 acceptance rows mapped to components, every row classed. **Validated within Gate 1C:** 93 rows (design specification only). **Awaiting implementation:** 33. **TEST ENV dependency:** 19. **Mandatory launch blocker:** 20. **Demonstrated in prototype:** 5 (journeys come at checkpoint 2). A row can carry several classes. **No implementation row is marked passed** |

## 3. Decisions made under approved standards (reported, not re-asked)
1. **Contrast corrections** (T-A2 requires them; a failure blocks approval):
   - a new control-border token using Mobile 2.0's approved values;
   - a Light on-surface brand color `#5E7A00` for in-page lime rules (lime on white was 1.07–1.19:1);
   - High Contrast success background `#003C1F`;
   - Dark chart axis `#6B7A96`.
2. **Header type never shrinks** (NV1-S). The studies had a 14→13 px fold step. It is removed, and the two-row fallback takes over.
3. **Correction to a study measurement:** P5 §A.18e said C4 and C6 fit one row at 1024 "with one more spacing step". That figure used the retired shrinking type. With fixed type they use the two-row fallback, which is what NV1-S prefers. This is not a ruling change.
4. **One content column:** full width up to 1920 px, then a centered 1872 px column (P5 §A.20). Editorial layouts wrap by available space; 1280 is only a validation width.
5. **Forward cap figures** read "Projected" (XA-2).
6. **Provisional and Not verified** use one gold token. Some studies had hard-coded these values.

## 4. Not verified at this checkpoint
- real Safari and phones;
- screen readers and keyboard-only runs (these come with the checkpoint 2 journeys and the checkpoint 3 validation);
- the font license (Barlow loads from Google Fonts, as in the studies);
- V12 artwork (initials shown as the labeled fallback).

## 5. Mobile 2.0 and V12
- **Mobile 2.0:** unchanged (GC-E). Its tokens were read only from `apps/mobile2027/src/styles.css` at `6180ab9d`. There are 37 Mobile vs Desktop differences; position colors are identical. Each difference goes into the C7 alignment plan (phase 6) for the Mobile workstream's separate approval.
- **V12:** franchise accents and logo slots are placeholders. Phase 7 waits for Identity Studio.

## 6. Questions for the independent assessment
1. Do the components keep each destination's character (GC-A), or is anything over-standardized?
2. Are the four layout patterns specified tightly enough to guide the Gate 2 build?
3. Is anything classed "Validated within Gate 1C" really implementation-only?
4. Are the contrast corrections acceptable as applied under T-A2?

## 7. Decision requested (after the assessment)
**Checkpoint 1:** approve the design system, approve it with changes, or list fixes. Checkpoint 2, the six interactive journeys, follows once checkpoint 1 is approved.

## 8. Ruling (Keith, 2026-12-19): approved with required corrections

Keith fully approved the shared UPS design system, subject to these corrections and validation requirements from ChatGPT's assessment.

| # | Required correction | Acceptance |
|---|---|---|
| **C1-Q1** | **Rookie salary schedule.** The first round runs $5,000 to $15,000 a year, and pick 1.04 is $12,000. Every simulated rookie contract is derived from the approved schedule (canon §A1: 1.01 $15K, falling $1K a slot to 1.10 $6K; 1.11 and later and round 2 $5K; rounds 3–5 $2K; round 6 $1K; flat for three years). A confirmed draft selection and a confirmed contract application stay separate outcomes | Every rookie salary in the components and prototype matches the schedule, checked automatically |
| **C1-Q2** | **Historical franchise statistics.** Statistics are never omitted because a historical franchise name is withheld. A neutral label is shown until Keith approves each name under CP1. Rankings, league totals, historical records and chart distributions stay complete | No ranking, total or distribution changes when names are withheld; the withheld rows use a neutral label |
| **C1-Q3** | **Financial uncertainty.** Upper-bound bidding power reads "At most" (or approved equivalent terminology). An unknown salary is never shown as a confirmed $0. Verified subtotals are distinguished from incomplete ledger totals. Executable transactions need authoritative validation | No unknown value renders as $0; every upper bound carries "At most"; incomplete totals are labeled |
| **C1-Q4** | **Wide-screen information density.** Larger widths gain purposeful columns, contextual panels, comparisons and charts. Tables aren't stretched, readability isn't reduced, and no filler is added. The four layout patterns and each destination's character are kept | At 1920 and 2560, each layout demo uses the added width for approved content, with no table wider than its columns need |

**Additional validation**
- **CV-1:** Confirm that the 17 decorative color pairs below 3:1 carry no informational or interactive meaning.
- **CV-2:** Make the complete component specifications and contrast report readable without clipping.
- **CV-3:** Before Gate 1C closes, verify the font licensing and document the proposed font delivery approach.
- **CV-4:** All outstanding browser, device, accessibility and V12 validation requirements stay in place.
- **CV-5:** Automated token validation is reported separately from actual rendered accessibility.

**Checkpoint 2 authorized.** Build the six journeys with the corrected components. Each journey shows successful, unsuccessful and unconfirmed outcomes, including recovery, privacy boundaries and duplicate-submission safeguards. The work goes into one consolidated private interactive preview with evidence, assessed by ChatGPT before Keith rules on it. Settled design decisions are not reopened, and the Gate 1B review is not repeated.

**Not authorized:** production implementation, live transactions, deployment, merging and Mobile 2.0 changes. Prototype isolation requirements continue. PR #1754 stays an unmerged draft.


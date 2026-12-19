# R17 · Gate 1B readiness assessment (UPS Desktop 2.0, #1739)

> **Ruled 2026-12-19:** Keith approved **Option A**. Gate 1B is **Conditionally Approved — V12 Pending**, incorporating ChatGPT's independent review and refinements ([P5 §A.22](P5_consistency_review_package.md)). This document is kept as the assessment presented.

Prepared 2026-12-19 for **independent review by ChatGPT**, before Keith's formal R17 ruling. **Design and documentation only.** No implementation, merge, deployment or production change is authorized. PR #1754 stays an unmerged draft.

**Evidence behind this assessment:**
- **Rulings:** the [formal review register](00_FORMAL_REVIEW_REGISTER.md) and the [P5 package](P5_consistency_review_package.md), §A.1–§A.21.
- **Every outstanding item:** the [disposition register](14_GATE1B_DISPOSITION_REGISTER.md), 89 rows.
- **The design itself:** eleven private design studies and their final PDFs (custodian: the Gate 1B design session; not public).
- **An independent re-check:** a read-only review of all eleven areas, by a reviewer that did not make the studies.

---

## 0. Recommendation (summary)
**Gate 1B is ready for closure with one named condition: V12 franchise identity.** Everything else Gate 1B requires is done, or ruled and recorded, or explicitly assigned to a later gate or workstream.

V12 cannot be finished in Gate 1B. It needs approved artwork from Identity Studio (#1761), whose DE1 review is open and whose engine is paused until about 2026-12-23. The studies use placeholder initials. These are a fallback, not approved artwork.

**Two ways to rule:**
- **A. Close Gate 1B now with V12 carried as a named condition (recommended).** V12 becomes a short follow-up review once Identity Studio delivers. It has to pass before Gate 1C finalizes identity tokens. Nothing else waits on it.
- **B. Hold Gate 1B open until V12 is approved.** This gives unconditional closure, but holds Gate 1C behind Identity Studio's timeline.

Option A is recommended because V12 is isolated:
- the header, the account slot and every area already reserve the identity slot and its fallback (NA8);
- no other design decision depends on the artwork.

---

## 1. What Gate 1B has accomplished

### 1.1 Formal decisions, all recorded

| Group | Decisions | Disposition |
|---|---|---|
| Area reviews | R01–R12 (navigation, Home, Front Office, Game Day, Players, Statistics, Market, Auctions, Rookie Draft, League, Utilities and Commissioner, Themes) | Ruled and closed |
| Document 6 | D3 (via R03-1), D4 (R12-T4), D5, D6 (design part via AU3) | Ruled. The D6 rule part leaves Gate 1B |
| Cross-cutting standards | CR1–CR12; VD1–VD3; VD3-F | Fully approved 2026-12-18 |
| Final visual approvals | V2 Home (HV1; HR1–HR3 applied); V3 Front Office (FV1); V4 Game Day (GV1); V5 Players (PV1 plus follow-up); V6 Statistics (SV1); V7 Market (MV1); V8 Auctions (AV1); V9 Rookie Draft (RV1); V10 League (LV1); V11 Utilities and Commissioner (UV1); V1 Navigation and shell (NV1, NV1-Q1..Q5) | Approved and closed |
| Final shell and consistency rulings | NV1-T (Alerts), the header overflow ruling, NV1-S, NV1-M, NV1-F, CP1–CP7 | Fully approved 2026-12-19 (§A.18d, §A.21) |
| Remaining | **V12** franchise identity; **R17** Gate 1B as a whole | Open (this document) |

### 1.2 Design evidence
- **Eleven reconciled studies:** Home, Front Office, Game Day, Players, Statistics, Market, Auctions, Rookie Draft, League, Utilities and Commissioner, and the shell.
- **Before every visual review**, each area was reconciled against all of its rulings, with Before (Conform / Regression / Omission / Partial / Not shown) and Fix recorded.
- **Stage 1 coverage:** every primary frame in three themes (Dark, Light, High Contrast) at five widths (1024, 1280, 1440, 1920, 2560). Every other key frame in three themes at 1024 and 1920. Each PDF includes a coverage appendix.
- **Data labels:** Actual, Sample, Replay, Provisional and Not verified are labeled throughout. No statistic or date was invented; where a time wasn't recorded, the study says so.
- **Shared consistency pass:** 34 findings (§A.20), then two fix passes and an independent re-check.
  - The re-check found 25 residuals, now closed with before-and-after evidence.
  - A final scan of all eleven studies found **no remaining design deficiency**.
- **Facts agree:** the same values agree wherever one data capture appears in more than one study (records, cap figures, titles, salaries, draft picks and times, the trade deadline).
- **Calendar evidence:** event times verified from MFL draft results and auction transactions. 23 outdated references found; canon corrections routed to TEST ENV.
- **Private environment:** a phone-openable private review environment holds all eleven areas, at its latest version.

### 1.3 Verified in design vs implementation-only
The independent re-check separated what a static design study can prove from what only a build can prove.

| Area | Verified in design | Implementation-only | Remaining design deficiencies |
|---|---|---|---|
| Home | 17 | 3 | 0 |
| Front Office | 14 | 3 | 0 |
| Market | 18 | 1 | 0 |
| Auctions | 19 | 1 | 0 |
| Game Day | 21 | 3 | 0 |
| Statistics | 21 | 3 | 0 |
| Players | 19 | 4 | 0 |
| Rookie Draft | 20 | 3 | 0 |
| League | 24 | 4 | 0 |
| Utilities and Commissioner | 22 | 1 | 0 |
| Shell | 21 | 1 | 0 |

The deficiency column shows the state after the final fix pass. Every implementation-only item has an acceptance row and an owner in the register (§C of the register).

**Examples of implementation-only items:**
- folding by available space;
- deduplicating Alerts;
- markers driven by real event state;
- backward-compatible UPS Center links;
- permission enforcement in search;
- persistence of state and preferences;
- protecting retained private work until the owner is reverified.

---

## 2. What remains for unconditional closure

| # | Item | Why it remains | Owner |
|---|---|---|---|
| 1 | **V12 franchise identity** (IS-01..03) | Needs approved artwork and theme variants for all twelve franchises (DE1 open). Initials are not final artwork | Identity Studio #1761, then a short V12 review |
| 2 | **R17 ruling** (DD-19) | This decision | Keith |

**Recorded and not blocking Gate 1B,** because the studies already handle them safely:
- **LR-08 / CP1:** Keith's private confirmation of two historical display names. The studies withhold both names until then.
- **IV-31 / P12:** which datasets may be public when signed out. The studies show "not yet decided", and it is enforced at implementation.

**Not verified in Gate 1B (Stage 2 evidence by design):**
- real Safari and phones;
- measured contrast;
- screen readers;
- text-only zoom;
- signed-in MFL behavior.

These belong to Gate 2 (§4) and do not prevent Gate 1B closure under R12-T6.

---

## 3. What moves into Gate 1C (design system and interactive prototype; not authorized)
Register owner: Gate 1C, IV-01..08.
- **One UPS design system (R12-T3)**, covering:
  - tokens for color, type scale, 3 px corners, spacing and the one content column above 1920 px;
  - the reusable navigation component;
  - table, chart, chip and status-label components;
  - date, time, money and win–loss tokens.
- **Automated contrast checks** for all three themes.
- **An interactive prototype** of the riskiest journeys:
  - Alerts and the panel;
  - bid and submit;
  - the draft clock view;
  - viewing as another franchise;
  - session expiry with retained private work.
- **The Mobile 2.0 token fixes** (R12 §6), as a deliberate Mobile change with its own approval.
- **Identity tokens**, finalized only after V12.

## 4. What moves into Gate 2 (build and Stage 2 validation; not authorized)
Register owner: Gate 2 build (14 rows), plus TEST ENV launch blockers.
- **Every M item** on the acceptance checklists (R01 NA1–NA17 and the area SA, PA, RA, LA, UA, MA and GA rows), verified in the built product.
- **Stage 2 evidence:**
  - real browsers and devices, screen readers, zoom and contrast;
  - authentication and permissions;
  - persistence and regression.
- **Behavior proven only by building:**
  - space-based folding;
  - state preservation;
  - deduplicated Alerts and configurable optional updates;
  - live markers from real state;
  - backward-compatible UPS Center links.
- **Retirements**, each with its own release go: the Options widget, the Become toggle, the legacy Roster Workbench (P26 gate), the legacy usage counter.

## 5. What TEST ENV and other existing workstreams own

**TEST ENV (28 rows):**
- **Launch blockers:**
  - the authentication review (Doc 6 D1);
  - direct-execution blockers (P14);
  - server checks for drafts and auctions;
  - seamless commissioner access;
  - server-side reasons for blocked actions.
- **Shared services:**
  - one calendar event source, including the expired-rookie trade cutoff (NV1-M);
  - one eligibility service returning Locked, Restricted or Not verified (CP4, CP6);
  - projected rookie salary through the shared Front Office calculation (CP5);
  - taxi outcomes (CP7).
- **Canon:**
  - 23 calendar references, including the ERA and Rookie Draft overlap and the 2026 trade deadline (Wed Nov 25, 8:00 PM ET);
  - the "Alerts" terminology in help text.
- **Pre-launch dependencies:**
  - P12 public-access boundaries;
  - P16, the 2027 contract season on today's process, starting January 2027;
  - P22, P24, P28;
  - the P30 privacy gate;
  - P42 owner identity and co-owners.

**Other workstreams:**
- **Identity Studio #1761 (3 rows):** V12 artwork and theme variants, final fonts and wordmark (P61), and the account-slot mark.
- **Backlogs and data owners (6 rows):** P54 ownership register, RR-09 (one cap calculation), #1487, forecast reliability, and data-quality items.

## 6. Deferred, or subject to a league vote

**League vote (own path):**
- RD11, the draft clock and automatic queue picks;
- GV1-Q5, the late-processing lineup review (#1762), Off by default;
- LG11, the evidence review.

**Keith rulings outside Gate 1B:**
- P17, whether expired rookie contracts can be tagged;
- P31, the salary-floor reconciliation;
- the D6 rule part, the maximum bid and IR wording;
- P62, waiver eligibility in Statistics (SV1-Q5, deferred);
- the CP1 private name confirmation;
- P12, public datasets.

**Staged enhancements, 15 rows, not Gate 1B or launch:**
- P6 what-if playoffs;
- P7 calendar feeds;
- P11;
- P18;
- P20;
- P27 exports;
- P35–P38;
- P41 watchlist sync;
- P44, P45;
- P49, P50;
- P56;
- P57, the owner AI pilot;
- P63, the practice timeline;
- account sync, digests and command-line screens (FE-15, Gate 2 backlog after launch).

---

## 7. Contradictions found and how they were settled
No settled decision was reopened. Each apparent conflict was resolved by a later or more specific ruling, or was a study error.

| Conflict | Resolution |
|---|---|
| "Needs You" in earlier rulings vs NV1-T | NV1-T supersedes the term; earlier records stay as history |
| The R01 utility bar "UPS Center ↗" vs NV1-Q2 | NV1-Q2 supersedes it: UPS Center is internal |
| The ERA and Rookie Draft overlap (R09, canon) vs the May 27, 2026 ruling | Superseded. R09 is corrected; canon goes to TEST ENV |
| The trade deadline, Tue noon in canon vs Wed Nov 25 8:00 PM ET in the data | The data and Keith's ruling govern; canon goes to TEST ENV |
| HC5 "Hawktuah Bowl" vs the published issue's "Hawk Tuah bracket" | CP1: the published source record is kept when quoted; the display label applies to the product UI |
| R07 MK1 Title Case tab names vs CR-A14 sentence case | MK1 ruled the structure, not the casing. CR-A14 applies |
| Home showed "No actions required" beside an unavailable check | A study error, corrected under NV1-Q5 |
| A sample cutoff drawn on Feb 12 vs canon tying the cutoff to the rookie extension deadline | A study error, redrawn on Thu May 27, 2027 (Sample) |
| A waiver rookie relabeled "Rookie" | A study error, restored to "WW" per canon |
| A capture time inferred, not recorded | A study error, replaced with "time not recorded" or the recorded time |
| Round 6 kicker and punter wording vs the canon text | The study is correct per Keith's 2026-12-16 confirmation; canon goes to TEST ENV |

**Open points for the independent review to test:**
1. Whether conditional closure (Option A) is enough, or V12 should block Gate 1B.
2. Whether any implementation-only item is in fact a design gap that a static study should show.
3. Whether the 25 new XA acceptance criteria are testable as written (register, last section).

---

## 8. Decision requested (after ChatGPT's review)
**R17 · Gate 1B as a whole:**
- **A.** Close with the named V12 condition (recommended).
- **B.** Hold until V12 is approved.

Gate 1C stays a separate authorization either way.

# Formal review register · UPS Desktop 2.0

The running record for Keith's structured commissioner review (#1739), started 2026-12-17. It keeps three things apart:
- **working-direction acceptances**, given during the first pass;
- **formal commissioner approvals**, given in this review;
- **settled rulings**, which are never reopened without materially new evidence.

Gate 1B is under review. Gate 1C, Gate 2, implementation, merging and deployment are not authorized. #1754 stays unmerged.

## 1. Review package standard (every area)

Each package contains:
1. purpose and primary owner journeys;
2. current functionality across Desktop, Mobile 2.0 and Classic MFL;
3. proposed Desktop 2.0 functionality;
4. feature coverage (retained, improved, consolidated, removed, deferred, new);
5. the latest visual studies (private);
6. design rationale and information hierarchy;
7. alternatives considered;
8. a critical self-assessment (weaknesses, likely owner confusion);
9. dependencies, unresolved rules and data limits;
10. numbered questions, each with a recommended answer, the reason, alternatives and consequences;
11. explicit acceptance criteria.

**Independent challenge:** Keith may have ChatGPT challenge each package. Claude answers point by point and records each disagreement with both positions. Neither simply agrees.

## 2. Status by area

| # | Area | Working direction (first pass) | Formal approval | Package |
|---|---|---|---|---|
| R01 | Navigation and site architecture | Accepted as the working baseline 2026-12-16 | **Decision queue CLOSED 2026-12-17.** Fully approved: N1, N2, N3, N4, N6, N7, N8, N9 (visual evidence required), N10, N11. **Partial:** N5 (historical reporting placement deferred). R01 visuals still owe the N9 evidence. Gate 1B not approved | [R01](R01_navigation_package.md) §18 |
| R02 | Home | Structure accepted 2026-12-16 | **Functionally accepted 2026-12-17; visual approval pending.** R02-1 to R02-4 fully approved; R02-5 partially (refinements A–F). v3 visuals in preparation | [R02](R02_home_package.md) §12 |
| R03 | Front Office | Visual foundation accepted; targeted refinement v2 prepared 2026-12-17 (02 §14) | **R03-1 ruled 2026-12-17** (direct execution of every owner contract action from launch). **R03-2 fully approved 2026-12-17** (all six, with refinements; closes C1, C2 and case (a)). **R03-3 fully approved 2026-12-17** (all six, including league-wide transparency and historical reconciliation). **R03-4 fully approved 2026-12-17** (all five; delivery recommendation in §12.4.2). **R03-5 fully approved 2026-12-17** (retirement strategy only; retirement needs a separate release go). **R03-6 fully approved 2026-12-17** (with the commissioner privacy ruling). **R03-7 fully approved 2026-12-17. Front Office review CLOSED 2026-12-17** (§12.7.3; acceptance 1–49; Gate 1A dispositions §12.7.2) | [R03](R03_front_office_package.md) §12 |
| R04 | Game Day | Functional direction accepted; targeted refinement v2 prepared 2026-12-17 (03 §13) | **G1–G6 fully approved 2026-12-17. Game Day review CLOSED** ([R04 §7–§12](R04_game_day_package.md); P34 checklist) | Closed |
| R05 | Players | Accepted subject to refinements | **PL1–PL7 fully approved 2026-12-17. Players review CLOSED** ([R05 §7–§15](R05_players_package.md); P40 checklist; parity matrix §11) | Closed |
| R06 | Statistics | Accepted as the working foundation (V2) | **ST1–ST7 fully approved 2026-12-17. Statistics review CLOSED** ([R06 §8–§16](R06_statistics_package.md); P47; escalation §9.1) | Closed |
| R07 | Market | Accepted as a working foundation (V2) | **MK1–MK7 and P10 fully approved 2026-12-17. Market review CLOSED** ([R07 §8–§17](R07_market_package.md); P48) | Closed |
| R08 | Auctions (Free Agent Auction + Expired Rookie Auction) | FAA first pass done; ERA accepted as a working foundation | **AU1–AU12 fully approved 2026-12-17. Auctions design review CLOSED** ([R08 §5–§13](R08_auctions_package.md); P51). **AU9-Q resolved 2026-12-18: no pre-auction reset** (R08 §6.1b) | Closed |
| R09 | Rookie Draft | First pass done; requirements recorded | **RD1–RD14 ruled 2026-12-17** ([R09 §4–§11](R09_rookie_draft_package.md); P52). Mandatory at launch: RD2 Console, RD4 owner picks, RD7 contracts. **RD3 Draft Night fully approved 2026-12-18** (R09 §12.10). **Open:** RD11 league rule (league vote after the timing evidence and an isolated test demonstration) | Ruled; RD11 follow-up open |
| R10 | League | First pass done | **LG1–LG10 fully approved 2026-12-18; LG11 safeguards approved, league-rule questions deferred. League review CLOSED** ([R10 §4–§13](R10_league_package.md); P53). Owner-centric historical identity applies across UPS. **Owner display rule ruled 2026-12-18** (R10 §13.1): approved display names for signed-in members, public privacy rules unchanged, one verified ownership register, every earlier franchise name in the owner's career, never merged by franchise ID | Closed |
| R11 | Utility pages and commissioner workspace | First pass done | **UT1–UT11 all ruled 2026-12-18. R11 design review CLOSED** ([R11 §3–§10](R11_utility_commissioner_package.md); P55). UT10: AI for verified members only, coordinated Desktop/Mobile/Discord rollout, $10 monthly owner pilot cap, one shared AI engine ([P4a §10](P4a_ai_workstream_integration.md)); not a launch prerequisite; no paid activation authorized | Closed |
| R12 | Themes | Partly (High Contrast not started) | **T1–T6 fully approved 2026-12-18. R12 design review CLOSED** ([R12 §4–§10](R12_themes_package.md); P58). Three themes; dark-based High Contrast at 7:1; Match my device default; Vibrant/Plain on both surfaces; one UPS design system (built at Gate 1C); Identity Studio owns artwork; two-stage validation. **Material finding:** some live Mobile 2.0 High Contrast and Vibrant tokens fall below the thresholds (R12 §6 item 1) | Closed |
| R13–R16 | D3, D4, D5, D6 | See Document 6 | **All closed.** D3 ruled 2026-12-17 through R03-1. **D4, D5, D6 ruled 2026-12-18** (Doc 6): Identity Studio holds artwork authority, redesigns are opt-in, one identity record, MFL never overwritten; owner-approved art may be public, names shown normally to members, nothing owner-identifying to the public outside branding; D6 closed under AU3 (proxies confidential everywhere, including commissioner tools) | Closed |
| P5 | Whole-product consistency review and final visual approval | — | Inventory delivered 2026-12-18 ([P5 package](P5_consistency_review_package.md)). **CR1–CR12 fully approved 2026-12-18** (CR1 with its visual evidence reviewed; CR2–CR12 as conceptual standards, visual evidence pending, not complete). **VD1–VD3 fully approved 2026-12-18** (P5 §A.5: Broadcast primary, with Front Office and Almanac influences; horizontal navigation; typography framework). **VD3-F fully approved 2026-12-18** (Barlow Condensed + Barlow; Archivo fallback; validation required); the visual direction group is closed. **HV1 Home approved with refinements 2026-12-18** (§A.8a); **FV1 Front Office fully approved 2026-12-18** (§A.10c; FV1-Q1 to Q3 approved; FR1–FR5 tracked); **V7 Market and V8 Auctions reconciled first (89 and 70 items); MV1 and AV1 fully approved with refinements 2026-12-18, with MV1-Q1..Q7 and AV1-Q1..Q6 (15 rulings, §A.11a); refinements applied and both reviews closed (§A.11b); V4 Game Day reconciled (103 items); GV1 + GV1-Q1..Q7 fully approved 2026-12-18 (§A.12a; GV1-Q5 subject to league vote, #1762); refinements applied and review closed (§A.12b); V6 Statistics reconciled (118 items); SV1 fully approved with refinements 2026-12-18, with SV1-Q1..Q4 and Q6 (§A.13a); SV1-Q5 deferred (P62); refinements applied and review closed (§A.13b); V5 Players reconciled (156 items); PV1 and PV1-Q1..Q5 fully approved 2026-12-18 (§A.14a); refinements applied and review closed (§A.14b); follow-up clarifications recorded 2026-12-19 (§A.14c); V9 Rookie Draft reconciled (133 items); RV1 and RV1-Q1..Q5 fully approved 2026-12-19 (§A.15a); refinements applied and review closed (§A.15b); V10 League (with UPS Center and History) reconciled (135 items); LV1 and LV1-Q1..Q4 fully approved 2026-12-19 (§A.16a); refinements applied and review closed (§A.16b); V11 Utilities and Commissioner reconciled (143 items); UV1 and UV1-Q1..Q4 fully approved 2026-12-19 (§A.17a); refinements applied and review closed (§A.17b); V1 navigation and shell reconciled (98 items) with a cross-study audit; NV1 and NV1-Q1..Q5 fully approved 2026-12-19 (§A.18a); NV1-T "Alerts" and the header overflow ruling fully approved 2026-12-19 (§A.18d); NV1-S, NV1-M, NV1-F and CP1–CP7 fully approved 2026-12-19 (§A.21); final reconciliation complete with an 89-row disposition register (doc 14) and an R17 readiness assessment for independent review (doc 15); shell corrections applied across the studies (§A.18b)** (§A.11); data capture finding §A.8b; remaining area inventory in §A.9. Then the consolidated review environment (§A.3) and the V1–V12 area approvals | In progress |
| G1C | Gate 1C design system and isolated prototype | — | **Authorized 2026-12-19** (phases 1–6; phase 7 after V12). **Checkpoint 1 approved 2026-12-19** with corrections C1-Q1 to C1-Q4 and CV-1 to CV-5. **Checkpoint 2 approved 2026-12-19** with corrections C2-Q1 to C2-Q5 (in progress); checkpoint 3 after they are verified | — |
| R17 | Gate 1B as a whole | — | **Conditionally Approved — V12 Pending** (Keith, 2026-12-19, Option A; [P5 §A.22](P5_consistency_review_package.md)). V12 needs its own formal review before the condition clears and Gate 1C is finalized | Last |

## 3. Gate 1A → Gate 1B capability cross-check (2026-12-17)
An independent read-only audit classified 118 capabilities (all 50 Part B rows, plus the inventory, the Part A matrix and the lifecycle doc). Full table: [01_GATE1A_CROSSCHECK.md](01_GATE1A_CROSSCHECK.md). Spot-checked against the source lines.

| Retained | Improved | Consolidated | Deferred | Removed | **No home found** |
|---|---|---|---|---|---|
| 47 | 38 | 13 | 6 | 0 | **14** |

**No home found.** These were not dropped on purpose, but Gate 1B gives them no place. Each gets a home, or Keith rules it removed, in its area's package.

| # | Capability (today) | Proposed home | Package |
|---|---|---|---|
| 1 | ⚡ Optimal lineup button | Lineup editor; stages changes only, never auto-saves | R04 Game Day |
| 2 | Lineup "Clear all" | Lineup editor | R04 |
| 3 | Byes solver (Mobile 2.0) | Game Day › Lineup (future weeks) | R04 |
| 4 | Bye planner | Game Day › Lineup (future weeks) | R04 |
| 5 | Win probability (live scoring) | My Matchups opponent rows, labeled as an estimate (or a removal ruling) | R04 |
| 6 | Pre-kickoff lineup Discord DM (+ deep link, franchise names) | Settings › Notifications | R11 |
| 7 | Rookie Draft on-the-clock DM toggle | Settings › Notifications | R11 / R09 |
| 8 | Owner "my violations" view | Front Office › Activity & History, "Rulings" filter | R03 |
| 9 | Mobile 2.0 Team › Performance (starter scoring by position vs all teams) | League › Franchises or the Front Office production view | R03 / R10 |
| 10 | Player-card team-color hero (Mobile 2.0) | Shared player profile header | R05 |
| 11 | CCC tag tracking | Front Office › Contract Actions (tags) | R03 |
| 12 | "Become Commish" nav item | Commissioner entry (utility bar) | R01 / R11 |
| 13 | MCM voting, bug-report widget, cameos, options widget ("Keith decides" in Gate 1A) | Decision row per item | R11 |
| 14 | Page-view beacon ("Keith decides"; post-release measurement depends on it) | Dependency / decision row | R11 |

**Ambiguous** (a home exists but is weak or contradictory; resolved in each package):
- Home's "news" and read-only waivers panel have no section.
- Front Office filters (contract type, loaded, FL/BL, years remaining) are unnamed.
- "If cut now" is per season on Mobile vs a single figure on desktop.
- Standings detail (seed badges, movement, cut line, all-time All-Play rank) is not listed.
- The Auction Tracker has no placement.
- Owner read-only rule proposals are missing from Rules & Help.
- There is no list of commissioner command-line operations that get screens.
- Legacy Roster Workbench retirement is not ruled.
- Offer Review and Salary Reconciliation are covered only in general terms.
- The product map tab lists are stale for Commissioner and Statistics.
- The Contract Offseason event hub was replaced without a recorded ruling.
- **Projected slot** conflicts: "remove" (Doc 2 §6, 08 §5) vs "reuse, labeled estimate" (08 §14). The later Rookie Draft review wins until R09.
- Mock draft: Doc 2 §6 required a privacy decision first, and 08 §14 does not restate it.

## 4. Settled rulings (never reopened)
- D1 architectural direction only (2026-12-16).
- D2 Option A as the transition direction.
- UPS Center placement (utility bar, Home editorial, footer).
- Sparing season cues.
- Branding: the league is "UPS", no banner, slogan used selectively.
- The four seasonal-event conflicts (area review 08 §12).
- Round 6 eligibility: IDP, kickers and punters; offense ineligible; "IDP" in UPS usage includes K/P (08 §14).
- Commissioner-entered draft picks are deliberate live-draft practice.

## 4a. Formal approvals
**R01 navigation (2026-12-17):**
- **Fully approved:** N1 (nine destinations; Auctions), N2, N3 (Market, "Free agents, waivers and trades"; Trade War Room kept), N4, N6, N7, N8, N9 (visual evidence required), N10 (plus a UPS Bot exploration), N11.
- **Partially approved:** N5 (historical reporting placement deferred). **Resolved by R10 LG7 (2026-12-18).**

Details are in [R01 §18](R01_navigation_package.md).

**R03-1 / D3 · Direct execution from launch (Keith, 2026-12-17)**: a formal design and launch-scope ruling, not authorization to implement, merge or deploy.
- Every owner contract action executes directly from launch on Desktop 2.0 and Mobile 2.0, through shared services.
- All safeguards are mandatory. The commissioner handles genuine exceptions only.
- An action that can't yet run safely is a launch requirement.
- It supersedes the 2026-12-16 preliminary D3 direction.
- **Still open within it:**
  - C1: cap checks against canon §6.A1;
  - C2: tag reversibility, decided in R03-2;
  - confirming case (a) "Not changed".
- Record: [R03 §12.1](R03_front_office_package.md).

**R03-2 · Franchise tags (Keith, 2026-12-17): all six fully approved, with ChatGPT's refinements.**

| Decision | Ruling |
|---|---|
| Placement and an expanded league tracker (also reachable from League) | Fully approved |
| Choose-then-lock, with automatic deadline execution | Fully approved |
| Private choices; finalized tags league-visible | Fully approved |
| Official pricing, plus preliminary planning | Fully approved |
| Server-side salary-cap enforcement | Fully approved |
| Connection failures and transaction safeguards | Fully approved |

These close R03-1's C1, C2 and case (a). The safeguards apply to every R03-1 action. The R03-1 ruling is reaffirmed, and the January 2027 tag window is a separate operational workstream. Record: [R03 §12.2](R03_front_office_package.md).

**R03-3 · Owner rulings and penalties (Keith, 2026-12-17): all six fully approved**, with ChatGPT's expanded transparency and reconciliation requirements.

| Decision | Ruling |
|---|---|
| Adjustments & Penalties placement (four categories: financial adjustments, league rulings, outstanding obligations, historical records) | Fully approved |
| Season violation ladder (all five levels, rule references, reset; obligations kept separate from the next consequence) | Fully approved |
| Posted rulings and correction history (consequences fully reconciled on excuse or overturn) | Fully approved |
| League-wide transparency to signed-in franchises (replaces "own franchise only") | Fully approved |
| Structured "Ask for a review", inside existing commissioner tools | Fully approved |
| Structured penalty records and historical reconciliation (Verified / Partially documented / Unresolved) | Fully approved |

Ordinary financial moves (cut penalties, trade cap money) are never shown as discipline. Missing information is never shown as zero or a clean record. No automated disciplinary decisions; the commissioner's authority is unchanged. Record: [R03 §12.3](R03_front_office_package.md).

**R03-4 · Roster filters and cut costs (Keith, 2026-12-17): all five fully approved.**

| Decision | Ruling |
|---|---|
| Q1 Roster filters and actionable quick views | Fully approved |
| Q2 One If cut now column, plus cut penalty / salary removed / net cap impact in detail | Fully approved |
| Q3 Server-priced future cut timing and planning (one shared component) | Fully approved |
| Q4 Loading / Under review / Unavailable / Stale states | Fully approved |
| Q5 Single authoritative calculation engine | Fully approved |

Earlier Front Office decisions (position grouping, columns, points, PPG, rank) are not superseded. Delivery: current pricing and end-of-season pricing at launch; later milestones staged (recommendation, §12.4.2). Record: [R03 §12.4](R03_front_office_package.md).

**R03-5 · Legacy Roster Workbench (Keith, 2026-12-17): all five fully approved.**

| Decision | Ruling |
|---|---|
| Q1 Retire the Workbench as a destination (not the functionality) | Fully approved |
| Q2 Consolidate analytics (league financial comparison; performance history; destinations table) | Fully approved |
| Q3 Replace independent calculations; document all seven | Fully approved |
| Q4 Early retirement behind the mandatory retirement gate | Fully approved (conditional direction) |
| Q5 Freeze; TEST ENV assesses write paths | Fully approved (assessment only) |

Actual retirement is a separate narrow maintenance release with Keith's explicit authorization, never through PR #1754. Record: [R03 §12.5](R03_front_office_package.md).

**R03-6 · Contract offseason (Keith, 2026-12-17): all eight fully approved, with ChatGPT's modifications.**

| Decision | Ruling |
|---|---|
| O1 Cap Plan › Offseason, open all year | Fully approved |
| O2 Personal, dependency-aware decision guide | Fully approved |
| O3 Multiple plans and comparison at launch, with baseline | Fully approved |
| O4 Shared engines; owner assumptions; never a false budget | Fully approved |
| O5 Planning separate from execution; verified completion | Fully approved |
| O6 Browser-local plans at launch; server storage staged | Fully approved **plus commissioner ruling**: no commissioner access by default; exceptional access only with authorization, audit, owner notice, tamper protection and disclosure; a published privacy statement; a design review before any server storage |
| O7 Roster intelligence (expanded) | Fully approved |
| O8 Launch vs staged delivery | Fully approved |

Design approval only. Record: [R03 §12.6](R03_front_office_package.md).

**R03-7 · Front Office visual direction (Keith, 2026-12-17): all six fully approved.**

| Decision | Ruling |
|---|---|
| V1 Visual foundation | Fully approved |
| V2 One header structure, adapting by phase | Fully approved |
| V3 Money format (rule rounding shown separately) | Fully approved |
| V4 Provenance and status labels | Fully approved |
| V5 No "My requests" tab; visibility kept | Fully approved |
| V6 Layout, themes, widths 1024–2560 | Fully approved |

**The Front Office review is closed**: R03-1 to R03-7 are approved as design requirements. Record: [R03 §12.7](R03_front_office_package.md).

**P5 Part A · Whole-product consistency standards (Keith, with ChatGPT's formal review, 2026-12-18): CR1–CR12 fully approved, with refinements.**
- **CR1:** visual evidence reviewed.
- **CR2–CR12:** approved as **conceptual standards**. Their visual evidence is not yet reviewed and they are **not complete**.
- Ruling text and refinements: [P5 Part A](P5_consistency_review_package.md). Acceptance criteria CR-A1 to CR-A12 are in P5 §A.4.
- **Next:**
  - the visual direction comparison (CR7, with CR3 typography and CR10 navigation alternatives), presented 2026-12-18 as VD1–VD3, one at a time;
  - then one consolidated private review environment (P5 §A.3);
  - then the area visual approvals.
- **Unchanged:** settled functional decisions are not reopened; Mobile 2.0 navigation is unchanged.

**P5 · VD1–VD3 visual direction (Keith, 2026-12-18, after ChatGPT's independent review of the 34-page PDF): all three fully approved.**
- **VD1:** A · Broadcast is the primary identity.
  - Front Office influence for Front Office, Statistics and Market.
  - Almanac influence for UPS Center and historical storytelling.
  - Broadcast for Home, Game Day, Auctions and Draft Night.
  - Refinements: less uppercase and condensed type, a stronger Home, no generic sports-site look, all functionality and the CR1 patterns preserved.
- **VD2:** persistent horizontal primary navigation with contextual secondary navigation. Nine destinations in order; contextual sidebars where justified; all five widths; Mobile 2.0 unchanged.
- **VD3:** approved as a framework. Barlow Condensed + Barlow is the working candidate, compared against Roboto Condensed + Inter and Oswald + IBM Plex Sans. Final font subject to visual review (VD3-F, presented 2026-12-18).
- **Four regressions corrected** (P5 §A.5):
  - the Market four-tab structure;
  - proxy-inclusive auction spending;
  - the upper-bound labels;
  - Needs You counting only required obligations.
- **Scope:** design direction only. Not final visual approval, Gate 1B closure, implementation, merge or deployment.

**Gate 1C checkpoint 2 · six-journey prototype (Keith, 2026-12-19): APPROVED with corrections C2-Q1 to C2-Q5.**
- **C2-Q1:** Round 6 allows defensive players, kickers and punters; this enforces Conflict 5 and RD4.
- **C2-Q2:** Front Office financial accuracy (dead-money timing, 27-player minimum, no invented exceptions, confirmed $0 vs unknown).
- **C2-Q3:** auction labels Leading, Outbid, Bid placed, Not confirmed and Won; proxy privacy; commitment release; no auto-resubmission.
- **C2-Q4:** a Withheld label; protected data never sent to the commissioner; session recovery only to the same individual, never auto-submitted.
- **C2-Q5:** the checkpoint 3 scope, a ribbon-overlap investigation, and four evidence levels.
- **Next:** checkpoint 3 is authorized after the corrections are verified.
- **Record:** [checkpoint 2 §8](../../gate1c/C2_CHECKPOINT2_PROTOTYPE.md).

**Gate 1C checkpoint 1 · design system (Keith, 2026-12-19): APPROVED with required corrections.**
- **Corrections:** C1-Q1 rookie salary schedule (1.04 = $12K; first round $5K–$15K); C1-Q2 never omit statistics when a historical name is withheld; C1-Q3 "At most" for upper bounds, never a confirmed $0 for unknowns; C1-Q4 purposeful wide-screen density.
- **Validation:** CV-1 to CV-5.
- **Checkpoint 2:** the six journeys are authorized.
- **Record:** [checkpoint 1 §8](../../gate1c/C1_CHECKPOINT1_DESIGN_SYSTEM.md).

**Gate 1C · authorized (Keith, 2026-12-19), with ChatGPT's assessment and refinements GC-A to GC-F.**
- **Authorized:** design-system development and isolated prototype construction, phases 1–6.
- **Waits:** phase 7 needs Identity Studio's approved deliverables. V12 must be formally approved before Gate 1C or the Gate 1B condition can close.
- **Refinements:** four layout patterns kept; six journeys with failure, unconfirmed and recovery outcomes; strict isolation with request-log and diff proof; three themes at five widths; Mobile 2.0 unchanged; traceability without closing implementation items on simulated evidence.
- **Process:** three checkpoints, each through ChatGPT before Keith rules.
- **Record:** [Gate 1C proposal §14](16_GATE1C_PROPOSAL.md); acceptance GC-11 to GC-17.
- **Not authorized:** Gate 2, production, deployment, merging, Mobile 2.0 changes and new workstreams.

**R17 · Gate 1B (Keith, 2026-12-19): Option A, Conditionally Approved — V12 Pending.**
- ChatGPT's independent review and refinements are incorporated: XA-2, XA-7, XA-10, XA-15, XA-18 and XA-21; P12 and P30 safeguards preserved; LG11 kept as a separate evidence-based review.
- V12 needs its own formal review covering all twelve identities and three themes, used consistently, with artwork authority, privacy and fallbacks. Placeholder initials are not final artwork.
- Routed requirements stay open with their owners.
- **Gate 1C** proposal prepared for independent assessment; it needs separate approval.
- **Not authorized:** Gate 2, production changes, deployment, merging, Mobile 2.0 changes and new workstreams.

**P5 · Final navigation and consistency rulings (Keith, 2026-12-19): all ten fully approved.**
- **Navigation:** NV1-S (one more spacing step; two-row fallback preferred over crowding); NV1-M (Market "Deadline today" for the expired-rookie trade cutoff, not counted); NV1-F (indicators from configured deadlines; an open window is not a deadline).
- **Consistency:**
  - CP1: historical names preserved in source, neutral display names with commissioner approval; two names presented privately.
  - CP2: seventh Reports category **Statistics & Methods**.
  - CP3: no preparation indicator.
  - CP4: Locked only for a real temporary restriction.
  - CP5: projected salary ranges narrowing to the exact scheduled salary.
  - CP6: Restricted only for a verified league rule.
  - CP7: taxi moves execute directly; "Recorded for commissioner" removed.
- **Correction:** 2026 trade deadline Wed Nov 25, 8:00 PM ET.
- **Record:** P5 §A.21.

**P5 · NV1-T and header overflow (Keith, 2026-12-19): both fully approved.**
- **NV1-T:** "Alerts" replaces "Needs You" throughout Desktop 2.0; "Injury update" and "Outbid update" for uncounted notices; "No actions required" vs "No alerts" (only when everything is empty and every check completed); Commissioner indicator independent; Mobile 2.0 unchanged.
- **Overflow:** design for realistic calendar combinations only (Rookie Draft Memorial Day Sunday; ERA nominations Monday, per the May 27, 2026 ruling; FAA late July–August; Game Day the NFL season); single-row header standard; one simple fallback only when necessary; outdated ERA/Rookie Draft overlap references reconciled through TEST ENV.

**P5 · NV1 (Keith, 2026-12-19): all six fully approved.**
- **NV1:** one reusable navigation component; nine destinations; separate owner and commissioner indicators; state and unsaved work preserved; private work protected until reverification; all cross-area corrections (UX1–UX6) applied; the 49 partial and 4 undemonstrated items classified; Mobile 2.0 unchanged.
- **NV1-Q1:** live markers limited to Live, On the clock, Open and Deadline today; none permanent; never from rehearsals.
- **NV1-Q2:** UPS Center is internal (no ↗), not a tenth destination.
- **NV1-Q3:** space-based folding; the core items always visible; More only when populated.
- **NV1-Q4:** logo first, full name when space permits; when viewing as another franchise, the header keeps the commissioner's own identity.
- **NV1-Q5:** one panel, no bell; required actions first. **Keith prefers "Alerts"**; a comparison with "Needs You" comes before the name is finalized.

**P5 · UV1 (Keith, 2026-12-19): all five fully approved, subject to refinements and validation.**
- **UV1:** eight-section workspace kept; seamless commissioner access with verified authorization (MFL switch kept until validated); no private data exposure; accurate published protections; previews, confirmation and audit; permissions on search, suggestions, previews and links; confirmation before communications, and rehearsal never posts to Discord; a simpler welcome; AI outside launch.
- **UV1-Q1:** separate Needs You and Commissioner indicators; actionable, deduplicated, commissioner-only counts.
- **UV1-Q2:** the commissioner cannot see competing franchises' pending blind bids, directly or indirectly; investigation uses only the necessary information.
- **UV1-Q3:** three access tiers and an owner access history under Settings › Privacy.
- **UV1-Q4:** franchise research in six canonical homes; Auctions › Prepare compares all twelve franchises; no predictions or exploitation advice.

**P5 · LV1 (Keith, 2026-12-19): all five fully approved; LV1 with ChatGPT's refinements.**
- **LV1:** seeding, record rank and All-Play rank distinct; unverified owner history Provisional (P54); Identity Studio art and historical names; more personality for championships and rivalries; UPS Center as a publication with reading view and archive; Reports Library metadata; historical forecasts never current.
- **LV1-Q1:** UPS founded 2010. 2010 = inaugural UPS Redraft Auction season; 2011 on = Dynasty era. The 2010 title counts; separate dynasty-era views; formats labeled.
- **LV1-Q2:** a Forecast History report; the Week 11 forecast kept as a snapshot.
- **LV1-Q3:** default standings show points scored, points per week and average opponent score; points against optional.
- **LV1-Q4:** Stat Corrections under Statistical research and methodology; Statistics canonical; contextual in Players, Game Day and League History.

**P5 · RV1 (Keith, 2026-12-19): all six fully approved; RV1 with ChatGPT's refinements.**
- **RV1:** Draft Night as a distinctive UPS sporting presentation with all franchises equal; readable narrow boards; selections distinct from contracts; rehearsal unmistakably separate from live; the mock draft shown; the proposed clock not enforced before a league vote; Mobile submission studies.
- **RV1-Q1:** six draft statuses (Available, Selected, Selection pending, On a UPS roster, Restricted, Not verified); server checks; no new eligibility rules.
- **RV1-Q2:** selection and contract are separate events; a contract failure goes to the commissioner and never reverses the pick or delays the draft.
- **RV1-Q3:** broadcast content list; verified substitutes instead of unavailable notices; never delays the draft.
- **RV1-Q4:** private owner mocks; isolated rehearsals with the scenario list; RD11 boundaries kept.
- **RV1-Q5:** reliable Desktop and Mobile pick submission is a full-launch requirement.

**P5 · PV1 (Keith, 2026-12-18): all six fully approved; PV1 with ChatGPT's refinements.**
- **PV1:** NFL team branding kept, headshots once a source is approved; Submit bid gated on the live Market check; a commissioner's franchise switch never exposes another owner's Watchlist; contracts from Front Office; no issue numbers or development terms on owner screens.
- **PV1-Q1:** eight acquisition states and six injury filters named; ownership ≠ trade eligibility; injury alerts don't count toward Needs You.
- **PV1-Q2:** the Smith-Njigba contract goes to the contract reconciliation workstream; flag, don't silently correct.
- **PV1-Q3:** five kinds of expected-return date; a passed date never implies healthy.
- **PV1-Q4:** practice participation timeline, staged (P63).
- **PV1-Q5:** one shared correction record with four types (applies SV1-Q6).
- **Follow-up (2026-12-19), both fully approved:** MFL's Feb 15 date displays as "Through season end" (an MFL estimate, original date kept, season calendar not hard-coded). Corrections are classified official scoring correction (independently confirmed), MFL score updated, MFL score added or UPS data correction. No further visual approval needed (P5 §A.14c).

**P5 · SV1 (Keith, 2026-12-18): six approved, one deferred; SV1 with refinements.**
- **SV1-Q1:** snap-based measures, and everything derived from them, are withheld until #1757 clears the source. Cleared measures launch independently.
- **SV1-Q2:** Boom% and Bust% keep their current definitions; tiers continue in Advanced Analytics; no new thresholds.
- **SV1-Q3:** factual contract research from the Front Office engines; seven contract circumstances kept distinct; expiring is never auction-bound.
- **SV1-Q4:** R10-LG5 owner credit throughout Statistics.
- **SV1-Q5:** deferred to the parking lot (P62).
- **SV1-Q6:** one centralized Stat Corrections history.
- Record: [P5 §A.13a](P5_consistency_review_package.md); acceptance in [R06 §17](R06_statistics_package.md).

**P5 · GV1 (Keith, 2026-12-18): eight rulings, all fully approved; GV1 with refinements and Mobile lineup arrangement parity.**
- **GV1-Q1:** Questionable starters are injury alerts, not counted.
- **GV1-Q2:** Applied, Not confirmed and Not changed. Check status before any new submission.
- **GV1-Q3:** MFL visibility rules are preserved; opponent unsaved changes stay private.
- **GV1-Q4:** a pre-kickoff snapshot and a live estimate, never reconstructed.
- **GV1-Q5:** the late-processing lineup review is a separately gated league feature. Default Off; needs a league vote (#1762).
- **GV1-Q6:** descriptive placement-game names.
- **GV1-Q7:** one shared lineup arrangement engine, taken from Mobile.
- Record: [P5 §A.12a](P5_consistency_review_package.md); acceptance in [R04 §13](R04_game_day_package.md).

**P5 · MV1 and AV1 (Keith, 2026-12-18): 15 rulings, all fully approved; MV1 and AV1 with refinements.**
- **MV1-Q1:** Reject offer / Rejected for an owner's trade decision. Declined stays reserved for commissioner exceptions.
- **MV1-Q2:** separate acceptance and execution statuses for trades.
  - The commissioner does not approve trades.
  - An incomplete trade preserves its terms and is never reversed automatically.
- **MV1-Q3:** blind bids are Draft, Submitted, Submission not confirmed, Processing, Won, Not won or Cancelled.
- **MV1-Q4:** Market Trends is a secondary view under Results, hidden until validated.
- **MV1-Q5:** offers become ineligible at the deadline (server-enforced), are kept in history and are never reactivated. MFL's behavior must be confirmed before anything is shown as cancelled.
- **MV1-Q6:** Recently Released is a Free Agents filter.
- **MV1-Q7:** traded-salary labels are Verified amount, Verified $0, Amount not verified and Not available.
- **AV1:** one maximum bid for the selected player, with details. The replay's bid check shows Not verified. Live usability improved; proxy maximums stay private.
- **AV1-Q1:** a short roster isn't a required action. Mandatory nominations and compliance deadlines are.
- **AV1-Q2:** the nomination tracker is factual, with no violation declared before its deadline.
- **AV1-Q3:** eight auction statuses.
- **AV1-Q4:** day numbers carry no implied length. After nominations close, the page shows "Final bidding underway".
- **AV1-Q5:** the 36-hour rule is preserved; TEST ENV verifies MFL behavior.
- **AV1-Q6:** Results has three views, defaulting to My Results.
- **Scope:** design and visual direction only. Record: [P5 §A.11a](P5_consistency_review_package.md); acceptance in [R07 §18](R07_market_package.md) and [R08 §14](R08_auctions_package.md).

**P5 · FV1 final (Keith, 2026-12-18): fully approved with refinements.**
- **FV1-Q1:** five outcome states, with Declined reserved for commissioner exceptions.
- **FV1-Q2:** If cut now visible by default, and the owner can hide it.
- **FV1-Q3:** the immediate result appears in Contract Actions; the durable record is kept in Activity & History; My requests is never recreated.
- **Refinements FR1–FR5:** tracked.
- **The Front Office visual review is closed.** Record: [P5 §A.10c](P5_consistency_review_package.md); [R03 §12.7.4](R03_front_office_package.md).

**P5 · FV1 Front Office final visual (Keith, 2026-12-18): partially approved.**
- The visual foundation is approved: typography, ledger presentation, navigation and direction.
- Final approval is withheld until the screens conform to R03-1 to R03-7: direct execution; tags choose-then-lock; the Adjustments & Penalties workspace; one If Cut Now column; the Workbench capability map; Cap Plan › Offseason; no My Requests tab.
- Dec 17 study figures accepted.
- **Process rule:** each area is reconciled against all of its approved rulings before presentation.
- Record: [P5 §A.10a](P5_consistency_review_package.md).

**P5 · HV1 Home final visual (Keith, 2026-12-18): fully approved with refinements.**
- Corrections HC1–HC5 (provisional 2027 cap room; 17 expiring contracts per MFL; required/optional/automatic checklist; mixed-date disclosure; terminology) are applied in the study.
- Visual refinements HR1–HR3 (UPS Center editorial character, fewer dividers, wide-desktop reading widths) are open.
- Not another Home redesign. Record: [P5 §A.8a](P5_consistency_review_package.md).

**P5 · VD3-F final font pairing (Keith, 2026-12-18): fully approved.**
- **Barlow Condensed:** scores, clocks, headlines and live events.
- **Barlow:** navigation, tables, figures, controls and content.
- **Archivo:** the approved fallback.
- **Validation required:** license and performance, Chrome and Safari, numerical alignment, readability across themes, widths and densities, Identity Studio, and accessibility (CR-A16).
- Final sizes, weights and spacing go to per-area review.
- **The visual direction decision group (VD1–VD3, VD3-F) is closed.** Record: [P5 §A.7](P5_consistency_review_package.md).

**R13–R15 · Document 6 D4, D5, D6 (Keith, 2026-12-18): all fully approved and closed.**
- **D4:** Identity Studio has artwork authority; owners control their own identity within league standards; redesigns are opt-in; MFL art stays until a replacement is approved; one identity record across Desktop, Mobile, Discord and Draft Night; historical branding preserved; MFL never overwritten automatically; storage, moderation, permissions and sync go to Identity Studio; all twelve redesigns are not a launch requirement.
- **D5:** owner-approved art may be public, including names or likenesses, with no separate consent step; owner names and verified careers shown normally to members; the public gets nothing owner-identifying outside approved branding; earlier ownership rulings preserved.
- **D6:** closed under AU3. Proxies stay confidential (including commissioner tools, reports, APIs and shared views); the allowance counts full proxy commitments once; one server calculation; unverified figures are never shown as executable; TEST ENV validates.
- **Mobile contrast findings:** kept as separately reviewed Mobile 2.0 corrections. Never applied automatically through Desktop work.

**R12 · Themes and shared visual design system (Keith, 2026-12-18): T1–T6 fully approved with ChatGPT's refinements; review CLOSED.**
- **T1:** three themes; dark-based High Contrast; text ≥ 7:1; controls ≥ 3:1; never below Dark; color never the only cue; identical function.
- **T2:** Match my device default; explicit choice overrides; Vibrant/Plain on Desktop and Mobile, independent of theme; standardized.
- **T3:** one UPS design system; automated contrast failures block release; no accidental Mobile 2.0 change.
- **T4:** Identity Studio owns artwork; logos never auto-recolored; twelve franchises in three themes.
- **T5:** account-menu switch and Settings › Appearance; persistence that never resets at a season transition; device-local first; sync not a launch blocker.
- **T6:** five widths; all states and phases; real browsers; Stage 1 design validation vs Stage 2 implementation validation; a [consolidated visual review index](13_VISUAL_REVIEW_INDEX.md).

Details in [R12 §4–§10](R12_themes_package.md). Remaining Gate 1B sequence in [12_GATE1B_REMAINING_SEQUENCE.md](12_GATE1B_REMAINING_SEQUENCE.md).

**R11 · Utility and commissioner (Keith, 2026-12-18): UT1–UT11 all ruled; review CLOSED.**
- UT1 Rules & Help, UT2 Notifications, UT4 First visit, UT5 Commissioner workspace (eight sections), UT11 Search, account menu and feeds: fully approved.
- UT3: fully approved, limited to exactly three themes (Dark, Light, High Contrast).
- UT6+UT7: seamless, verified commissioner access while signed in as an owner franchise. A design requirement, not authorization to weaken MFL security (TEST ENV).
- UT8: bug report kept as is; Options widget retirement gated; MCM dormant (P56); cameos standalone retired, content kept.
- UT9: aggregate measurement approved, subject to TEST ENV.
- **UT10:** verified members only; coordinated rollout with independent launches; $10 monthly combined owner pilot hard cap with safeguards; one shared AI engine; facts, not advice; never transactions. **No paid testing, activation or spend authorized; not a launch prerequisite.**
- R10 §13.1 owner display ruled the same day (P54).

Details in [R11 §3–§10](R11_utility_commissioner_package.md) and [P4a §10](P4a_ai_workstream_integration.md).

**R10 · League (Keith, 2026-12-18): LG1–LG10 fully approved with ChatGPT's refinements; LG11 safeguards approved, league-rule questions deferred.**
- **Structure:** six tabs. History is suggested in the off-season, never forced. League is the record; transactions execute in their workspace.
- **Historical identity (Keith's clarification, applies across UPS):** an MFL franchise ID is administrative, not a historical identity. Accomplishments belong to the owner who earned them. Records keep the team name and verified ownership of the time. Unverified ownership is labeled, never inferred. Existing privacy rules apply.
- **Forecast:** one engine, timestamped, never stale-as-current; reliability restored first, what-if staged.
- **Reports Library:** one catalog, each report with one canonical home; **resolves N5, P1 and P2.**
- **Trackers index, calendar (with a league-wide subscribable feed), consistency** approved.
- **Open:** the owner display rule (R10 §13); the LG11 evidence review.

**The League review is closed.** Record: [R10 §4–§13](R10_league_package.md).

**RD3 Draft Night and AU9-Q (Keith, 2026-12-18).**
- **RD3-Q1 to Q6 fully approved,** and the detailed broadcast design is closed (R09 §12.10):
  - standard presentation up to 45 s, compact 20–30 s in any round;
  - validated owner hit rates kept separate from franchise history;
  - a rights-cleared highlight library;
  - a revocable read-only broadcast link;
  - downtime content rotation instead of an intermission system;
  - a factual official report kept apart from labeled editorial.
- **AU9-Q resolved:** there is no pre-auction reset. Any offseason cut of a player under contract blocks that franchise's FAA bid; the two existing exceptions stand (R08 §6.1b). Canon and enforcement corrections go through TEST ENV.

**R09 · Rookie Draft (Keith, 2026-12-17): RD1–RD14 ruled, with ChatGPT's refinements and Keith's directions.**
- **Structure:** four tabs and three synchronized experiences (Owner Draft Room, Commissioner Console, Live Presentation).
- **Mandatory at launch:**
  - the Commissioner Console, built around verbal picks entered by the commissioner with no owner approval;
  - owner picks on Desktop and Mobile, advancing only on MFL confirmation;
  - automatic rookie contracts, verified.
- **Draft Night (RD3):** expanded direction approved; the detailed design is pending.
- **League rules:**
  - RD11: a staged timer (elapsed time, warning, "Actively Shopping", 5-minute final countdown, owner queue). Tested in isolation; a league vote is required before any enforcement.
  - RD12: Rounds 2–5 use the Round 1 order logic.
  - RD13: a separate pre-draft Round 6 Order Reveal.
  - RD14: compensation picks follow the normal pick-trading restrictions; none has ever been awarded.
- **Open:** RD3 design, RD11 vote.

**R08 · Auctions (Keith, 2026-12-17): AU1–AU12 fully approved, with ChatGPT's refinements and Keith's league-rule clarifications.**
- **Participation:** native auction participation is mandatory for the full launch. FAA spending power includes private proxy exposure, and proxies stay private, commissioner tools included.
- **League rules:**
  - AU9: cut-then-rebid confirmed, with the ERA and tagged-veteran exceptions.
  - AU10: the cutdown deadline is 48 hours before the FAA opening.
  - AU11: no money or roster limits during the ERA; retention stays.
  - AU12: $1K increments and a 36-hour period, with MFL's clock verified.
- **Terminology:** "lot" is removed from every owner-facing interface.
- **Follow-up AU9-Q:** resolved 2026-12-18 (no reset).

**The Auctions design review is closed.** Record: [R08 §5–§13](R08_auctions_package.md).

**R07 · Market (Keith, 2026-12-17): MK1–MK7 and P10 fully approved, with ChatGPT's refinements.**
- MK2 makes **native desktop bids and FCFS mandatory for the full launch**, superseding the staged recommendation.
- Two-team and three-team trades are full-launch targets.
- P10 is **facts yes, management advice no** (verbatim clarification in R07 §16).
- Blockers are listed in R07 §13.

**The Market review is closed.** Record: [R07 §8–§17](R07_market_package.md).

**R06 · Statistics (Keith, 2026-12-17): ST1–ST7 fully approved, with ChatGPT's refinements.**
- **Approved:** ST1 architecture; ST2 periods and history; ST3 "distribute the reports, centralize discovery"; ST6 cleared sources and no grandfathering; ST7 one statistical truth.
- **Approved as directions only:** ST4 (elite / starter / dud; validation required, no live change) and ST5 (six value dimensions; no formulas approved).

**The Statistics review is closed.** Record: [R06 §8–§16](R06_statistics_package.md).

**R05 · Players (Keith, 2026-12-17): all seven fully approved, with ChatGPT's refinements.** Players becomes the UPS dynasty scouting headquarters.

| Group | Ruling |
|---|---|
| PL1 Destination responsibilities, with contextual action sheets | Fully approved |
| PL2 One shared profile (NFL-color header; headshots where rights permit; sections; injuries on Overview) | Fully approved |
| PL3 Discovery and Browse (complete population, presets, filters, eligibility states, Injuries) | Fully approved |
| PL4 One Compare, up to four players, with financial integrity | Fully approved |
| PL5 Watchlist: browser-local at launch, with privacy rules; sync gated | Fully approved |
| PL6 Historical player information (#1307 integrity) | Fully approved |
| PL7 Desktop and Mobile consistency (parity matrix, fixtures, four defects) | Fully approved |

**The Players review is closed.** Record: [R05 §7–§15](R05_players_package.md).

**R04 · Game Day (Keith, 2026-12-17): all six fully approved, with ChatGPT's refinements.**

| Decision | Ruling |
|---|---|
| G1 Optimal Lineup (name kept; one engine; staged; partial accept) | Fully approved |
| G2 Clear Unlocked (Undo, Discard; warn on incomplete) | Fully approved |
| G3 One bye-coverage engine on the Nov 23 rules (Weeks Ahead) | Fully approved |
| G4 Win probability, behind pregame and live analytical gates | Fully approved, with gates |
| G5 Starter scoring by position: one report, League › Franchises › Performance | Fully approved |
| G6 The Dec 16 baseline plus G1–G5; closure | Fully approved |

**The Game Day review is closed.** Record: [R04 §7–§12](R04_game_day_package.md).

**Review process (Keith, 2026-12-17).** For each decision:
1. what is being decided;
2. the recommendation and rationale;
3. alternatives, limitations and trade-offs;
4. visual evidence;
5. specific commissioner questions.

ChatGPT challenges independently. Keith classifies each decision as fully approved, partially approved or further discussion, after all decisions in an area plus a revisit, in one consolidated response.

## 4b. Parking lot (requirements that must not be lost)
| # | Item | Trigger / due | Owner |
|---|---|---|---|
| P1 | **Historical reporting architecture**: whether League › History is the right home for archives vs analytical research vs structured or customizable reports | Before the Statistics (R06) and League (R10) formal reviews | **Resolved:** direction by R06 ST3 (2026-12-17); League specifics by R10 LG7 (2026-12-18, Reports Library) |
| P2 | **Reporting inventory**: existing, proposed and data-supported reports, with audiences, purposes, dependencies and possible locations | **Reconciled 2026-12-18** (R10 §7.2, with #1619) | Desktop 2.0 design; coordinate with #1759, #1758 |
| P3 | **N9 visual evidence**: a numbered, captioned sequence through the year (15 frames) | **Delivered 2026-12-17** (15 frames, private; each labels real vs sample data). Frames 14–15 show the R02-1 proposal, not a ruling | Desktop 2.0 design |
| P4 | **UPS Bot exploration**: inventory, architecture, data, authentication, accuracy, limitations and integration options. Informational only; no competing bot, no implementation | Inventory done 2026-12-17 ([P4](P4_ups_bot_investigation.md)); AI workstream integration and corrections 2026-12-18 ([P4a](P4a_ai_workstream_integration.md)); **decided 2026-12-18 in R11 UT10** (P4a §10) | Desktop 2.0 design; operational items via Test Env |
| P5 | **Whole-product consistency review** (uses the [visual review index](13_VISUAL_REVIEW_INDEX.md); includes R12 Stage 1 theme validation): repetitive cards, excess labels, unnecessary panels, typography, duplicated information, AI-generated aesthetic | Before the Gate 1B approval (R17). **Part A (CR1–CR12) ruled 2026-12-18**; visual direction (VD1–VD3) and area approvals in progress | Desktop 2.0 design |
| P6 | **What-if playoff scenarios** using the existing validated simulation (no new model) | **R10 LG3 (2026-12-18):** staged after the forecast is reliable (P53 C7) | Desktop 2.0 design; simulation owner |
| P7 | **Calendar feed** (Apple, Google, Outlook); personalized feeds after authentication | **R10 LG9 (2026-12-18):** league-wide feed approved (P53 I4); personalized feeds in R11 | Desktop 2.0 design; Test Env for feasibility |
| P8 | **Page-view and task-completion measurement**: the requirement only; method and build later; the old rows are Keith's D4 | R11 | Test Env |
| P10 | **Competitive fairness of acquisition information**: the boundary between information availability, owner-configured research, automated insights and proactive recommendations (including newly-dropped-player alerts) | Market (R07) and Statistics (R06) | **Policy RESOLVED by R07 (2026-12-17):** facts yes, management advice no (R07 §16). Delivery details open (P48 H3) |
| P11 | **Watchlist-related personalized information** (My Team News, alerts) | Players (R05) and the identity/privacy review | Desktop 2.0 design |
| P12 | **Public-access boundaries** for the signed-out Home and its datasets | Authentication and privacy review | Keith, with Test Env |
| P13 | **Home visual refinements A–F** (R02-5) and the v3 visual evidence | v3 delivered 2026-12-17 (14 frames, private); final approval in the whole-product review (P5) | Desktop 2.0 design |
| P14 | **Direct-execution launch blockers** (R03-1): B1–B9 and S1–S10 (S8–S10 added by R03-2), each a launch requirement with its own evidence and go | Before launch. **Not authorized for implementation** | Desktop 2.0 design; TEST ENV for the private register |
| P15 | **C1 cap-check ruling** and case (a) | **Ruled 2026-12-17 (R03-2).** Remaining: reconcile the enforcement period and canon §6.A1 wording, and investigate whether MFL stops a server-written contract over the cap (evidence recorded) | TEST ENV |
| P17 | **Can expired rookie contracts be tagged?** The 2018 rulebook says tags are for "Expired Non-Rookie Contracts"; canon §C8 is silent; the 2026 tag file marks 24 MFL "Rookie"-status players eligible (some may be waiver pickups MFL labels Rookie). Canon ruling needed, from canon and historical practice, not code | Before the tag service is designed in detail | TEST ENV (canon) → Keith |
| P18 | **League tag tracker** as a full research tool, on shared Statistics and profile components; reachable from League | R10 League and R06 Statistics | Desktop 2.0 design |
| P19 | **R03-2 study refinements, frames 1–6** (official price, optional vs mandatory, conditional outcomes, price-correction vs stale vs failure, full tracker, protected deadline commitment) | Whole-product consistency review (P5) | Desktop 2.0 design |
| P20 | **Historical disciplinary reporting** (R03-3): violations by season and franchise, disciplinary fines, forfeited picks, outstanding obligations, penalties by category, recurring violations, corrected and overturned rulings. Evidence investigation only; no reconstruction project from the design session. Feeds P2 | With P2, before R06/R10; investigation via TEST ENV | Desktop 2.0 design; TEST ENV |
| P21 | **R03-3 study refinements, frames 1–5** (financial vs disciplinary split, next-consequence vs existing obligation, lifecycle per consequence, pick states incl. released, correction history, league-wide visibility, "Not verified" wording) | Whole-product consistency review (P5) | Desktop 2.0 design |
| P22 | **R03-3 dependencies**: owner- and member-safe read of posted rulings; structured penalty records; shared financial and pick-obligation records; penalty reconciliation; review-request workflow in commissioner tools; historical evidence; the ledger "Player Unknown" defect (#1502); authorization and privacy boundaries. **Not authorized for implementation** | Before launch | TEST ENV (operational); Desktop 2.0 design |
| P23 | **R03-4 study refinements, frames 1–4** (keep performance columns and grouping; one sort indicator; actionable quick views and count scope; clear filters; separate charge and cap-year columns; individual vs aggregate rounding; expiry vs release; salary relief and net impact; verified vs hypothetical; Stale state; rule help per player; correct the "every number from the server" line) | Whole-product consistency review (P5) | Desktop 2.0 design |
| P24 | **R03-4 dependencies**: current and future server pricing; contract-type and boundary validation (parity suite); price freshness and invalidation; salary removed and net cap impact; reconciliation with the cap ledger; shared integration with Cap Plan and the Workbench's successor; individual vs aggregate rounding; verified execution and read-back; removal of client-side calculations after parity. **Not authorized for implementation** | Current and end-of-season pricing before launch; later milestones staged | TEST ENV (operational); Desktop 2.0 design |
| P25 | **R03-5 study refinements, frames 1–3** (code-found vs verified equivalents; franchise identity, counted salary vs adjustments, future years, contract distribution and floor in Compare teams; games played and elite/dud percentages, definitions) | Whole-product consistency review (P5) | Desktop 2.0 design |
| P26 | **Workbench retirement gate and write-path assessment** (R03-5 Q3–Q5): parity vs FO v2 today, the seven calculations documented, transaction outcomes, permissions, history, redirect, rollback, Keith's go. **Assessment only; retirement is a separate release** | Before any retirement | TEST ENV |
| P27 | **Front Office contract and league financial exports** (possible enhancement, not a blocker) | Later | Desktop 2.0 design |
| P28 | **R03-6 dependencies**:
- server cap position for future seasons, including adjustments and IR/taxi treatment;
- future cut pricing and the auction-start boundary;
- the official tag table and hypothetical input handling;
- eligibility and limit services;
- the rookie slot scale and draft order;
- ERA eligibility;
- the league calendar as the date authority, plus not-configured dates;
- outcome definitions for reconciliation;
- shared analytics (games played, PPG, ranks, retained production) with #1759 and #1758;
- browser storage failure states.

**Not authorized for implementation** | Before launch | TEST ENV (operational); Desktop 2.0 design; Advanced Analytics; xFP |
| P29 | **R03-6 visual refinements**: answer the five owner questions; financial comparison and roster construction work together | Whole-product consistency review (P5) | Desktop 2.0 design |
| P30 | **Server-stored plans privacy gate** (commissioner ruling 2026-12-17): access controls, audit, owner notice, tamper protection, privileged paths, published statement, verification tests. Recommended basis: encrypted in the owner's browser (§12.6.9) | Before server storage is proposed for implementation | TEST ENV and the security workstream; Keith |
| P31 | **Salary floor rule reconciliation (parked, Keith 2026-12-17).** Five questions together:
1. cut penalties;
2. retained trade salary and other adjustments;
3. IR at full or reduced value;
4. timing and whether touching the floor once is enough;
5. enforcement and consequences.

**No rule change approved; current calculations preserved.** Evidence is kept privately (the floor began in 2017; the 2023 C-Town ruling; the 2026 Sex Manther example). Approximate snapshots are not compliance findings. Any change is prospective only, with its own ruling. The floor gap reads "rule pending" | Before the guide shows a floor gap as fact | Keith (rule); TEST ENV (canon) |
| P32 | **Cut-timing wording gap:** canon's first window ends at Roster Lock and the next starts at the auction start. The server uses the auction start for both, so the gap days charge the current season. Reconcile the wording; no engine change. Also verify which season a January drop before the roll-forward is recorded under | Before launch | TEST ENV |
| P33 | **R03-7 visual refinements** for the consistency review: header, money, labels, sub-tabs, density, themes, widths 1024–2560 and accessibility (acceptance 44–49) | Whole-product consistency review (P5) | Desktop 2.0 design |
| P34 | **Game Day technical verification: the consolidated acceptance checklist** (R04 §9, groups A–E; mandatory vs may-be-withheld). **Not authorized for implementation** | Before launch | TEST ENV; Advanced Analytics; xFP; Statistics; Mobile 2.0 workstream |
| P35 | **Estimated points lost to bye weeks** (desktop bye planner; kept by R04 G3) | Later | Desktop 2.0 design |
| P36 | **Historical win-probability timeline** (needs timestamped snapshots and a validated live model; never invented) | After the G4 live gate | Advanced Analytics |
| P37 | **Hypothetical bye roster simulator** (model adding or removing players and see coverage change; reuses the private-plan principles and the shared engine). Launch feasibility assessed; otherwise an enhancement | Feasibility before launch | Desktop 2.0 design; TEST ENV |
| P38 | **Advanced analytical lineup recommendations** (upside, matchup strength, xFP). Kept separate from Optimal | After the xFP and Advanced Analytics gates | Advanced Analytics; xFP |
| P39 | **Game Day visual refinements:** franchise identity, matchup score presentation, actual vs projected, live indicators, brackets, compact lineup tables, positional strengths, less dashboard styling. "Football command center" | Whole-product consistency review (P5) | Desktop 2.0 design |
| P55 | **Utility and commissioner acceptance checklist** (R11 §6, classed M / G / E / I; gates in §7). **Not authorized for implementation** | Before launch | TEST ENV; backend workstream |
| P59 | **Consolidated visual review environment** (P5 §A.3), with these contents:<br>• the nine destinations, utility and commissioner screens, and seasonal presentations;<br>• three themes side by side, widths 1024–2560 and density;<br>• realistic data and transaction and system states;<br>• the rulings, refinements, weaknesses and per-area approval status.<br>It replaces separate artifacts and PDFs | After VD1–VD3; before the V1–V12 approvals | Desktop 2.0 design |
| P60 | **Consistency acceptance checklist CR-A1 to CR-A18 (CR-A13–A18 added after VD1–VD3)** (P5 §A.4, classed M / G / E). **Not authorized for implementation** | E items before Gate 1B; G at Gate 1C; M before launch | Desktop 2.0 design; TEST ENV |
| P61 | **Identity Studio dependencies from P5:**<br>• final font selection (CR3, VD3, VD3-F; the wordmark is custom geometry and independent of the font);<br>• franchise artwork and the twelve franchise identities in three themes (CR5, CR12);<br>• the cap-stroke wordmark in the chosen direction.<br>Routed to Identity Studio (#1761); no duplicate workstream | Before the consolidated environment shows franchise art; fallbacks meanwhile | Identity Studio |
| P62 | **Waiver eligibility verification in Statistics (SV1-Q5, deferred 2026-12-18).** Whether and how Statistics shows a team-specific answer to "can I acquire this player". Until it is ruled, the approved boundary stands: "not on a UPS roster" is a fact, and only Market's server check answers Bid, Add, Locked, Restricted or Unavailable. The deferral approves no new acquisition workflow | A focused discussion before implementation | Keith; Desktop 2.0 design; TEST ENV |
| P63 | **Practice participation timeline (PV1-Q4, staged 2026-12-18).** A chronological timeline (full, limited, did not practice, missing report) with source and date, reused across destinations without inferring availability. Needs a reliable, authorized source first | Staged enhancement; not a launch blocker | Desktop 2.0 design; TEST ENV (data source) |
| P58 | **Themes and design-system acceptance checklist** (R12 §8, classed M / G / E). **Not authorized for implementation** | Stage 1 before Gate 1B; the rest before launch | Desktop 2.0 design; TEST ENV; Identity Studio |
| P57 | **Owner AI pilot (UT10)**: one shared engine; verified members; $10 monthly combined hard cap; facts, not advice. Dependencies: per-surface verification, durable call logging for the existing Discord features (a parked Project A item), the P10 reconciliation of the cap planner and trade research. **Design only: no paid testing, activation or recurring spend** | Before any pilot; 30-day review after an authorized pilot | AI Strategy workstream; TEST ENV |
| P56 | **Man Crush Monday historical review** (R11 UT8-C): reconstruct the 2014 feature and its workload; explore automation that recreates something similar without substantial commissioner effort. **No workstream, no implementation now**; the feature stays dormant | Future review | Desktop 2.0 design; editorial |
| P53 | **League acceptance checklist** (R10 §6, classed M / G / E / I; blockers in §8). **Not authorized for implementation** | Before launch | TEST ENV; backend workstream |
| P54 | **One verified ownership source** under canon §D.2 (three sources disagree today; franchise 0002 / 2017 example), plus the owner display rule (**ruled 2026-12-18**, R10 §13.1; answers #1619 D-6): an approved display-name field, every earlier franchise name with its seasons, per-owner career totals, never merged by franchise ID, searchable historical names; acceptance test 1 = Keith's franchise-name example. Needed by LG5, RD3-Q2, LG6 owner filters | Before any owner-credited history ships | TEST ENV; canon owner; #1759 |
| P52 | **Rookie Draft acceptance checklist** (R09 §6, classed M / G / E / I; blockers in §8). **Not authorized for implementation** (the isolated RD11 test build is the only routed build) | Before launch | TEST ENV; backend workstream |
| P51 | **Auction acceptance checklist** (R08 §7, classed M / G / E / I; blockers in §9). **Not authorized for implementation** | Before launch | TEST ENV; backend workstream |
| P48 | **Market acceptance register** (R07 §10: 51 checks, classed M / G / S / I; blockers in §13). **Not authorized for implementation** | Before launch | TEST ENV; backend workstream |
| P49 | **Named private trade-scenario library** (create, rename, duplicate, delete; browser-local) | Staged | Desktop 2.0 build |
| P50 | **Trade-block enhancements:** pick listings, structured needs and asks, manual sharing and Discord bump (no periodic repost) | Staged | Desktop 2.0 build; MFL support investigation |
| P47 | **Statistics acceptance framework** (R06 §10: 46 checks, classed M / G / S). **Not authorized for implementation** | Before launch | TEST ENV; Advanced Analytics; xFP; Infrastructure |
| P40 | **Players acceptance checklist** (R05 §10, groups A–G; mandatory vs staged). **Not authorized for implementation** | Before launch | TEST ENV; Mobile 2.0; Statistics |
| P41 | **Owner-private cross-device watchlist sync.** Needs the seven PL5 prerequisites | After P42 and P30 | Identity and security workstreams via TEST ENV |
| P42 | **Individual owner identity and co-owner authorization** (the site sees only the franchise today, AR04 §8.6a). Shared by P41 and P30; not a separate watchlist identity project | Investigation | TEST ENV; security |
| P43 | **Player headshots and NFL logos: sourcing and display rights.** Launch uses initials or silhouette fallbacks | Before showing imagery | Desktop 2.0 design; #1757 register |
| P44 | **Named saved comparisons**, if saved views can't carry them | Later | Desktop 2.0 design |
| P45 | **Personal acquisition budgets** (hypothetical planning only), if beyond launch scope | Assess before launch | Desktop 2.0 design |
| P46 | **Players visual refinements:** identity, headshots, NFL headers, franchise indicators, position presentation, table hierarchy, comparison charts, financial schedules, history journeys, watchlist organization, Compare label overlap, privacy wording. "Dynasty scouting headquarters" | Consistency review (P5) | Desktop 2.0 design |

**Existing trackers reused by R05:**
- private-storage encryption → **P30** (scope now includes the watchlist);
- News → **#1356**;
- valuation → **#1759**;
- xFP → **#1758**;
- historical scoring → **#1307**;
- contract reconstruction → **#1355**;
- the four profile defects → **#1756**;
- historical reporting placement → **P1/P2** (R06 and R10).

| P16 | **2027 contract season runs on today's process** (C4): the tag window opens 2027-01-08, before any launch. RR-03 and RR-05 remain the time-bound items | January 2027 | TEST ENV / Backlogs |
| P9 | **The 14 uncovered capabilities** (R01 §17): each decided in its review; none removed by a proposed disposition | R03, R04, R05, R06, R11 | Desktop 2.0 design |

## 5. Deferred-refinement list (nothing here may be lost)

| Area | Deferred refinements | Source |
|---|---|---|
| Home | Spotlight, editorial, matchup identity, pulse detail; 2027 cap $129K / $171K room; no "Extend" on 2026-ending contracts | 01 §13; Doc 7 Revision 2 |
| Front Office | Contract-preview season and years; subtotal reconciliation; all groups expanded; slide-over usability; Light gold contrast; full resulting salary schedule | 02 §13; 03 §11 |
| Game Day | Lineup editing (bench, status, validity); live scoring and freshness; Playoffs tab | 03 §12; Doc 7 Revision 2 |
| Players | Performance tab, ranks, contract labels, Compare, watchlist | 04 §8 |
| Statistics | Exact-value ranks, regular-season default, benchmark, money measures, participation states, Movers | 05 §8, §11 |
| Market | Server window state; recent production in the window | 06 §7; Doc 7 |
| Free Agent Auction | Financial lines, decision-support list, live states, commissioner compliance; restore nominate, tabs, contract type, "Just won", full lists | 08 §10; Doc 7 |
| Expired Rookie Auction | Event identification, pool columns, calendar, results | 08 §12 |
| Rookie Draft | Three experiences; hub reconciliation items; board readability; prospect research inventory; cap separation; as-of labels; pick ownership grid, rounds 3–6, taxi spots | 08 §14; Doc 7 |
| League | Forecast decision; franchise names by year; transaction contract coverage | 09 §6 |
| Utility and commissioner | Rule change dates; notification scope; commissioner default page | 10 §9 |
| Navigation | Secondary-navigation rules (N8); draft and auction history ownership (N4); Mobile 2.0 naming (N11) | R01 |
| Themes | High Contrast pass over the accepted foundations | 10 §7 |

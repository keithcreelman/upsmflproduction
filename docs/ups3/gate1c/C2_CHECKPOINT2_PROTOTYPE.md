# Gate 1C · Checkpoint 2: interactive prototype (UPS Desktop 2.0, #1739)

> **Ruled 2026-12-19 (Keith): APPROVED, subject to corrections C2-Q1 to C2-Q5 (§8).** Checkpoint 3 is authorized once the corrections are verified.

Prepared 2026-12-19 for **ChatGPT's independent assessment**, then Keith's formal ruling. Checkpoint 2 was authorized in the [checkpoint 1 ruling §8](C1_CHECKPOINT1_DESIGN_SYSTEM.md). This is design work only, on simulated data. Nothing is implemented or deployed, and Mobile 2.0 is unchanged. PR #1754 stays an unmerged draft.

The prototype and its evidence are held privately (custodian: the Gate 1B/1C design session) in one consolidated private interactive preview. Its link is in Keith's private project.

## 1. Checkpoint 1 corrections, applied first (revision 1.1, tokens 0.1.3)

| # | What changed | Proof |
|---|---|---|
| C1-Q1 | A shared `rookieSalary(slot)` function follows canon §A1. 1.04 is $12,000 and round 1 runs $5,000–$15,000. Every rookie amount comes from that function | All 72 slots checked against canon; a check fails on any rookie row not derived from the function |
| C1-Q2 | The franchise whose historical name is withheld is restored as "Former franchise A · Name pending review" | 12 franchises, ranks 1–12 and all 61 players present; the real name appears nowhere |
| C1-Q3 | "At most $X" for upper bounds; unknown amounts read "Not available" or "Not verified", never $0; "Verified subtotal" vs incomplete totals | No "$0" in 378 prototype screenshots; all 24 executable actions carry the validation note |
| C1-Q4 | Each layout pattern puts approved context beside the main content when there's room; tables are sized to their columns | 60 renders (four patterns × five widths × three themes) checked |
| CV-1 | The 17 pairs below 3:1 are each listed with their role and confirmed decorative only (dividers and banner fills) | Decorative audit in the contrast report |
| CV-2 | The specs and contrast report read without clipping; there's a full-length print PDF | 138 renders, 0 clipped |
| CV-3 | Barlow and Barlow Condensed are under the SIL Open Font License 1.1. Proposed delivery: self-hosted WOFF2 subsets, `font-display: swap`, no third-party font requests in production, and a fallback stack | Font license note |
| CV-5 | Automated token validation is reported separately from rendered accessibility, which isn't validated yet | README validation section |

Checks: formatting tests 71/71; contrast 543 pairs with 0 blocking failures; 0 hard-coded values.

## 2. The six journeys

Each journey has a scenario switcher to force every outcome, in three themes, with the "Prototype · simulated data" ribbon on every screen.

| Journey (layout pattern) | What it shows |
|---|---|
| **J1 Rookie Draft** (Live Event) | **Picking:** on the clock, choose, confirm. **Duplicate prevention:** a request key, and the button is disabled after submitting. **Locks:** a taken player is locked, and round 6 allows IDP only. **Unconfirmed submission:** it resolves to Applied or Not changed. **Contract:** "Selection confirmed" is separate from "Contract applied" or "Contract not confirmed". Salaries come from the schedule. No automatic pick, and no enforced countdown without a league vote |
| **J2 Auctions** (Live Event) | **Bids:** the public current bid, and your private proxy maximum shown only to you. **Money:** spending power "At most $X" and roster reserves. **Outcomes:** an outbid update, a rejected bid with its reason, and an unconfirmed bid with recovery |
| **J3 Front Office** (Workspace) | **Preview:** cap before and after, with dead money and Projected forward years. **Blocked actions:** each shows its reason. **Execution:** direct, with confirmation. **Unconfirmed:** "Not confirmed" with a check-status recovery. **Exception:** "Held for the commissioner" is its own scenario (FV1-Q1). Unknown amounts are never $0 |
| **J4 Alerts** (Home composition) | **Order:** required alerts first; Injury update and Outbid update below a divider. **Deduplication:** one event from two sources shows once. **States:** optional updates; an unavailable check never reads "No alerts"; "No actions required" vs "No alerts". **Commissioner:** its indicator is separate |
| **J5 Commissioner viewing** (Workspace) | Read-only. A reason is required, and the visit is recorded before anything shows (fail closed). Private bids, watchlists, notes and draft boards show as Withheld, including derived values. The commissioner's own identity stays in the header |
| **J6 Session recovery** (Live Event) | The session expires mid-task and the draft work is kept. It is restored only after the same individual owner reverifies. Another account, or a co-owner of the same franchise, sees nothing |

## 3. Checks run

| Check | Result |
|---|---|
| Every scenario in every journey, automated | 363/363 checks pass, no console errors |
| Keyboard-only pass (Tab order, Enter and Escape) | All six journeys complete. Focus now moves to each result after submitting (fixed during the run) |
| Isolation (GC-C, GC-15) | 2,747 requests, all GET to the local server or Google Fonts. A code scan found no network calls. Ribbon on every screenshot; repository status clean |
| Screenshots | 378 screenshots: every outcome in three themes at 1280, and key screens at 1024 and 1920. 127-page PDF |
| Traceability (GC-F, GC-17) | Distinct classes: 39 Demonstrated, 4 Validated, 30 Awaiting implementation, 10 TEST ENV dependency, 3 Mandatory launch blockers. **No row is marked passed for implementation** |

## 4. Proposed shared component additions (not yet made)
- Auction status labels: Leading, Outbid, Bid placed.
- A shared "Withheld" label for protected information.

These would be added to the component reference at checkpoint 3, unless the assessment says otherwise.

## 5. Not verified
- screen readers, real Safari and phones, and 200% zoom (all planned for checkpoint 3);
- authenticated behavior, MFL and server-side enforcement (implementation and TEST ENV);
- V12 artwork (initials shown as the labeled fallback);
- simulated success does not establish production readiness (GC-C).

## 6. Questions for the independent assessment
1. Does each journey cover its GC-B refinements, including failure, unconfirmed and recovery outcomes?
2. Are the privacy boundaries (J5, J6) convincing, and are any protected values still derivable?
3. Is anything marked "Demonstrated" that should be stated more cautiously?
4. Should the two proposed shared labels be added now?

## 7. Decision requested (after the assessment)
**Checkpoint 2:** approve the six journeys, approve them with changes, or list fixes. Checkpoint 3 follows: accessibility, responsive validation, the Mobile alignment plan, the Gate 2 handoff, and V12 integration when available.

## 8. Ruling (Keith, 2026-12-19): approved with corrections C2-Q1 to C2-Q5

ChatGPT supports the direction, but passing automated tests doesn't prove the right league rules are being tested. These corrections are mandatory.

| # | Ruling | What it requires |
|---|---|---|
| **C2-Q1** | **Rookie Draft eligibility.** Round 6 permits defensive players, kickers and punters. This enforces an existing ruling (Conflict 5 and RD4, Keith 2026-12-16), not a new league-rule decision | **Prototype:** correct the eligibility engine, the wording, the sample draft history and the test fixtures. **Demonstrate:** a successful selection for each eligible category, and rejection of offensive positions. **Unverifiable eligibility:** blocks the selection. **Kept:** selection and contract application stay separate; no automatic live pick or enforced countdown without league authorization. **Canon:** it still reads IDP-only; the correction is routed to TEST ENV |
| **C2-Q2** | **Front Office financial accuracy** (R03 is not reopened) | **Reconcile** against salary guarantees, penalty timing, IR treatment and roster restrictions. **Investigate** how the December release scenario splits dead money between 2026 and 2027, and whether the 27-player minimum applies at that point in the calendar. **Distinguish** prohibited transactions from permitted ones that leave a roster shortfall to resolve. **Commissioner exceptions:** confirm each is backed by an approved rule, with no invented hardship or approval process. **Expected outcomes:** calculated independently. **Amounts:** a confirmed $0 shows as $0, and zero is never substituted for an unknown. **Kept:** revalidation at execution, direct owner execution, and previews separate from confirmed outcomes |
| **C2-Q3** | **Auction status labels and bid validation** (R08 and AV1 kept) | **Shared labels:** Leading (holds the highest bid), Outbid (another franchise does), Bid placed (submission received and confirmed), Not confirmed (outcome unverified), Won (auction closed, acquisition confirmed). Submission status stays distinct from auction position. **Visibility:** public current bids for everyone; private proxy maximums for the bidding owner only, commissioner included. **Spending power** includes committed proxy maximums and reserves. **Confirmed unsuccessful bids** release their commitments. **Revalidated at submission:** increment, eligibility, spending power and closing time. **Never:** automatic resubmission of an unconfirmed bid, or an estimated maximum shown as guaranteed purchasing power |
| **C2-Q4** | **Commissioner privacy and session recovery** | **Shared label:** Withheld (intentionally protected), distinct from Not available and Not verified. **Commissioner:** seamless access from Keith's franchise session, subject to verified authorization; reason and a confirmed access-history record first; fail closed. Protected data is never sent to the commissioner interface just to be hidden, and there's no indirect disclosure through counts, derived values or logs. **Session recovery:** work goes back only to the same verified individual (not co-owners, other owners or commissioners). Before submission, pricing, eligibility, rules and deadlines are revalidated and changes during the expiry are shown. Restored work is never auto-submitted. Retention and expiry go to the authentication review. **Limit:** the prototype is not proof of production security |
| **C2-Q5** | **Evidence standards and checkpoint 3 scope** | **Checkpoint 3 covers:** keyboard and focus, screen reader, 200% zoom, five widths, real Safari and mobile browsers, rendered contrast in three themes, the corrected rule and financial scenarios, self-hosted licensed Barlow, the Mobile 2.0 alignment plan (no changes), V12, authentication, server enforcement, TEST ENV dependencies, and the Gate 2 handoff. **Ribbon:** investigate the ribbon overlapping content in PDF captures (export or interface defect). **Four evidence levels:** (1) specified or shown in a design; (2) demonstrated in the simulated prototype; (3) independently validated; (4) verified against production-connected behavior in an authorized test environment. Nothing passes on simulated evidence |

**Closure requirements for checkpoint 2:**
1. Record the rulings.
2. Reconcile the affected journeys against the full decision record.
3. Apply the targeted corrections.
4. Add regression tests.
5. Rerun the tests with no regressions.
6. Update the design system, components, acceptance register and preview.
7. Document every remaining limitation.
8. Provide before-and-after evidence.

No new visual exploration.

**Checkpoint 3** is authorized after the corrections are verified, with a comprehensive Gate 1C readiness assessment. Every outstanding item needs an owner, an acceptance criterion and an approval gate.

**Not authorized:** production implementation, live transactions, Mobile 2.0 changes, merging PR #1754, deployment, Gate 2, and closing Gate 1C without V12 approval.


## 9. Corrections applied and verified (2026-12-19)

**Regression:** the full run across all six journeys passes **507/507** (363 before). The targeted correction tests pass **141/141**. The J3 independent calculator passes **133/133** (the old build failed 54 of 81). Other results:
- 489 screenshots, with the ribbon at the top in every one.
- 0 console errors.
- 3,425 requests, all GET to the local server or Google Fonts.
- Keyboard pass 6/6.
- Repository clean.

Two older checks were replaced by stricter ones: the round 6 count, and a derived cap-room tile that C2-Q4 forbids.

| # | Finding | Correction |
|---|---|---|
| C2-Q1 | The prototype followed canon's outdated "IDP only" wording | Round 6 now accepts DL, LB, DB, PK and PN and rejects QB, RB, WR and TE. Unverifiable eligibility blocks the pick. Fixtures and sample history are corrected. **The Dec 16 ruling governs; the canon correction stays routed to TEST ENV** |
| C2-Q2 | Dead money in a December release was split between 2026 and 2027; a release at 27 that included an IR player was blocked; a "hardship" commissioner hold was invented | **December release:** canon charges the whole penalty to the following season (canon §cut timing, bucket 2), so 2026 is a confirmed $0 and 2027 carries the full amount. **27-player minimum:** it applies all season, but IR players don't count toward it. **Blocked:** dropping below 27, a player whose game has kicked off, an unknown price. **Allowed, with a follow-up alert:** the only player at a position, or exactly 27. **Commissioner hold:** the invented hardship hold is removed. The only commissioner hold left is the canon-backed verification of a retired player's cap-free release. **At execution:** the server re-prices, and nothing changes if the price moved |
| C2-Q3 | Shared auction labels were missing | The **eight AV1-Q3 statuses** are on two axes. **Submission:** Nominated, Bid placed, Not confirmed, Not changed. **Position:** Leading, Outbid, Won, Not won. A test confirms auctions never use Held, Declined or Held for the commissioner. **Spending power:** cap room less committed proxy maximums and reserves, shown as "At most". **Confirmed losses** release their commitments. **Revalidated at submission:** increment, eligibility, spending power and closing time. A test confirms there's no automatic resubmission |
| C2-Q4 | The commissioner view received protected data and hid it on screen; counts and derived cap room were shown | A shared **Withheld** label. A test confirms the simulated server response to the commissioner contains no protected data, counts or derived values. Fail-closed scenarios cover authorization and access recording. **J6:** a co-owner, another owner and the commissioner each see nothing; restored work is revalidated, changes during the expiry are listed, and nothing auto-submits |
| C2-Q5 | The ribbon overlapped content in PDFs | **Mainly an export defect:** full-page captures were taken while the page was scrolled. **One real defect:** keyboard focus could land under the ribbon; fixed. The old ribbon check missed it, and a stricter check replaced it. **Evidence levels:** TRACE now uses the four levels, and nothing is at level 4 |
| — | "Declined" outcome | Added to the shared Front Office outcome labels as the approved result when the commissioner rejects an authorized exception (R03). It's never used in auctions |

**Points for the assessment (not new rulings):**
1. **"Nominated":** the approved status had no definition. It's defined as "your nomination was received and confirmed; the player is in the auction".
2. **Named exceptions:** the complete list of commissioner-held exceptions isn't in the record yet. R03-1 limits holds to named exceptions, and the prototype shows only the canon-backed retired-player case. Writing the list goes to the Gate 2 handoff for Keith's approval.
3. **Canon conflicts for TEST ENV:** six internal canon conflicts (stale earning examples, the offseason minimum, the retirement initiator, and others) are logged in the J3 evidence. None changes a ruling.

## 10. Keith's direction on the corrections (2026-12-19)

ChatGPT reviewed the §9 correction summary and agreed with proceeding to checkpoint 3.
- **"Nominated" accepted** as defined: "your nomination was received and confirmed; the player is in the auction."
- **Commissioner exceptions:** a documented list of named commissioner exceptions is kept as a **separate acceptance requirement that must be met before implementation** (acceptance row GC-18 below). The prototype shows only the canon-backed retired-player verification until that list is approved.
- **Checkpoint 3 continues** with the approved scope. Simulated validation stays distinct from implementation verification. Discrepancies between canon and approved rulings are reported, never settled silently.
- **Restrictions unchanged:** V12 approval is mandatory before Gate 1C closes. All production, merge and deployment restrictions remain.

| # | Criterion | Gate |
|---|---|---|
| GC-18 | A documented list of named commissioner exceptions (each with its canon or ruling basis, trigger, outcome states and audit record) is approved by Keith. Until then, "Held for the commissioner" appears only for exceptions on that list | Before Gate 2 implementation of Front Office execution |

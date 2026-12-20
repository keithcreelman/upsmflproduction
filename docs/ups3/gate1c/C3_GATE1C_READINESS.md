# Gate 1C · Checkpoint 3: readiness assessment and Gate 2 handoff (UPS Desktop 2.0, #1739)

Prepared 2026-12-19 for **ChatGPT's independent assessment**, then Keith's checkpoint 3 ruling. **Design and documentation only.**

Not authorized:
- Gate 2;
- implementation, production changes or deployment;
- merging (PR #1754 stays an unmerged draft);
- Mobile 2.0 changes.

**Gate 1C cannot close without V12 approval** (C2 §8, §10).

The full assessment, the Gate 2 handoff pack (C9) and their evidence are held privately (custodian: the Gate 1B/1C design session). This document condenses them. The private copies are listed in Keith's private project.

## 0. Recommendation
**Option B: accept checkpoint 3 with six listed fixes (§7).** Once they're verified, record Gate 1C as **Conditionally Complete — V12 Pending**.

**Update 2026-12-19 (evidence refresh):** FX-2, FX-3, FX-5 and FX-6 are done. The only Keith-dependent fix left is FX-1, the manual VoiceOver pass. FX-4 is a ruling (the SVG icon set).

Everything Gate 1C can do without Identity Studio is done, and checkpoints 1 and 2 are approved with their corrections verified. The fixes change no ruling:
- one is a manual 10-minute VoiceOver pass that the checkpoint 3 scope asked for;
- the rest brought outdated evidence records up to date (done 2026-12-19) and annotated one code pattern (FX-6).

## 1. Deliverables

| # | Deliverable | Status |
|---|---|---|
| C1 | Token source | **Complete** (v0.1.4). Identity values are slots only (V12) |
| C2 | Formatting tokens | **Complete** (71/71 tests) |
| C3 | Component reference | **Complete, with deficiency** DF-02 (DF-01 and DF-06 fixed 2026-12-19) |
| C4 | Contrast report | **Complete.** 543 pairs, 0 blocking failures; rendered contrast 0 failures |
| C5 | Interactive prototype J1–J6 | **Complete.** Approved with C2-Q1 to C2-Q5; corrections verified. 535/535 checks at the final regression; all requests local |
| C6 | Responsive and accessibility validation | **Complete, with stated gaps** (§4) |
| C7 | Mobile 2.0 alignment plan | **Complete as a plan.** 37 differences classed; four decisions open (§5). No Mobile file changed |
| C8 | Identity integration contract | **Draft.** Finalized only after V12 |
| C9 | Gate 2 handoff pack | **Draft (this checkpoint)** |

**C9 in numbers:**
- **200 requirement rows** (222 after splitting 18 mixed-evidence rows) traced: requirement → component → Gate 1C evidence → one of 33 Gate 2 acceptance rows.
- **Evidence levels (C2-Q5):** level 1 = 154, level 2 = 59, level 3 = 9, **level 4 = 0**.
- **No implementation row passes on simulated evidence** (GC-17).

## 2. Acceptance

| Criterion | Status |
|---|---|
| GC-1, GC-3, GC-5, GC-6, GC-8, GC-10, GC-11, GC-15, GC-17 | **Met** |
| GC-2 | **Met,** except the identity part (V12) |
| GC-4 | **Met.** The component PDFs were regenerated from the current pages on 2026-12-19 (DF-06 closed) |
| GC-7 | **Partly met.** Contrast and keyboard pass; 200% zoom was emulated; real screen reader not yet |
| GC-12, GC-13, GC-14 | **Met as a design** (level 2). Server proof is a launch blocker |
| GC-9, GC-16 | **Open:** wait for V12 |
| GC-18 (named commissioner exceptions) | **Open: Keith.** Before Gate 2 Front Office execution |
| C1-Q1 to C1-Q4; CV-1 to CV-5 | **Met** (C1-Q3 as a design) |
| C2-Q1 to C2-Q4 | **Met in the prototype.** Canon corrections and server proof remain |
| C2-Q5 | **Partly met.** Evidence levels are applied. Real VoiceOver and a real mobile browser aren't done |

**Exit requirements (doc 16 §11):**
1. GC-1 to GC-10: all met except GC-9, with GC-7 partly met.
2. V12 approved and C8 finalized: **not yet**.
3. Keith's formal Gate 1C approval: **not yet**.

## 3. Remaining deficiencies
None changes a ruling, a token value or a layout pattern. **DF-01, DF-03, DF-05 and DF-06 were done on 2026-12-19** and are kept below for the record.

| # | Deficiency | Proposed disposition |
|---|---|---|
| DF-01 | 21 accessibility-scan findings on the shell **reference** pages: repeated landmark names where several header examples share a page, and small scaled illustrations. Product pages and journeys have 0 | **Done 2026-12-19 (FX-5):** each example renamed; the scan shows 0 findings on every page. The scaled width illustrations still clip at 200% by design (an intentional demonstration) |
| DF-02 | Barlow lacks →, ↗, ✓, ▲, ▼, ▾ and ⌕; no SVG icon set yet | Approve the icon-set proposal (DEC-1); build it in Gate 2 (FX-4) |
| DF-03 | The checkpoint 1 request log is outdated (from before the self-hosted fonts) | **Done 2026-12-19 (FX-2):** re-captured on every checkpoint 1 page; local requests only. The original is kept for history |
| DF-04 | Double announcement of J1–J3 outcomes and pop-up notices: **fixed in the prototype 2026-12-19**, not yet confirmed with a real screen reader | Manual VoiceOver pass confirms (FX-1) |
| DF-05 | The combined checkpoint 1 traceability file is outdated. It described a commissioner count that C2-Q4 removed | **Done 2026-12-19 (FX-2):** regenerated with the C2-Q4 wording, tokens 0.1.4 and an evidence level on every row |
| DF-06 | Component reference PDFs predated the corrections | **Done 2026-12-19 (FX-3):** both regenerated in three themes |
| DF-07 | A prototype default that turns a missing value into 0, harmless where used | Annotate it; Gate 2 rule: never default an unknown to 0 (FX-6) |
| DF-08 | Not demonstrated: sticky spending power, the nomination step, projected rookie ranges, broadcast and rehearsal, the league tracker, ERA rules | Built and proven in Gate 2 |
| DF-09 | The approved wording is "stronger boundaries", not "thicker borders"; High Contrast delivers it through color and the focus ring | Keith confirms (DEC-2) |
| DF-10 | Older theme blocks remain in three Gate 1B studies | Remove when those studies are next touched |

## 4. Not verified
- **Real VoiceOver, NVDA and JAWS:** an accessibility-tree audit was run instead. A 10-minute manual script is ready. Duplicate announcements were measured and fixed.
- **Real iPhone and the iOS Simulator:** the simulator isn't installed, so WebKit emulation was used. Doc 16 §6 planned real iPhone Safari; it's carried to Gate 2 Stage 2.
- **Real Safari zoom:** not done. Real Chrome zoom at 200% passed (level 3, Chrome only).
- **Signed-in behavior**, server enforcement, and MFL's auction clock and proxy behavior.
- **Physical-screen contrast.**
- **V12 artwork:** the labeled initials fallback is shown.

## 5. Decisions and conflicts

**Mobile alignment (C7).** Keith rules on each, one at a time. Any Mobile change is then approved separately by the Mobile workstream.

| # | Decision | Recommendation |
|---|---|---|
| DEC-3b (MD-2) | Vibrant scope | **A:** position colors only, on both platforms |
| DEC-3a (MD-1) | Surface palette | **A:** one hue family, with a platform card-elevation step |
| DEC-3c (MD-3) | Mobile font | **A:** system stack until the final font (P61) |
| DEC-3d (MD-4) | Mobile brand presence | **A:** decide after V12 and P61 |
| C-29 | High Contrast control border (a Desktop change) | Adopt the Mobile value; rerun contrast |

**Canon vs approved rulings.** The ruling governs, and canon catches up through TEST ENV. Each was checked against canon on `main` on 2026-12-19, and none is corrected yet.

| # | Topic | Status |
|---|---|---|
| CC-1 | **Round 6:** canon says IDP only. Ruling (2026-12-16): DL, LB, DB, PK and PN | Open (TEST ENV) |
| CC-2 | 2026 trade deadline: canon says "NFL Thanksgiving week kickoff" (L265, L1425) and lists Thu 2026-11-26 as the deadline in the Week 12 calendar (L1303). The design record uses Wed Nov 25, 2026, 8:00 PM ET from the #1750 evidence (2026-12-19 calendar correction). Owner: TEST ENV | Open |
| CC-3, CC-4 | ERA and Rookie Draft overlap; FAA length (23 references) | Open |
| CC-5 | "Alerts" terminology in help text | Open |
| CC-6 | The C2-Q2 text assumed December dead money "splits" across two seasons. Canon charges it all to the following season | Reported. The prototype follows canon; no change |
| CC-7 to CC-12 | Front Office canon conflicts: offseason minimum, cure window, stale earning examples, penalty floor, retirement initiator, a dangling reference | Open |
| CC-13 to CC-15 | Compensation picks; auction wording; founding year and eras | Open |

**V12.** Not started as a review: Identity Studio hasn't delivered an approved package.

Path: Identity Studio approves → V12 formal review (ChatGPT, then Keith) → C8 finalized → validation rerun (GC-16) → Gate 1C may close.

## 6. Gate 2 handoff (C9) summary
**Build order** (a proposal for a future Gate 2 authorization):
1. Tokens and fonts.
2. Shell and authentication.
3. Read-only destinations.
4. Transactional journeys behind server enforcement.
5. Commissioner tools.
6. Identity integration.

**Every phase depends on:**
- TEST ENV verification at level 4;
- the authentication review (before any signed-in page);
- server-side enforcement (before any transaction);
- D1 efficiency: measure `rows_read`, use indexed filters, write only changed rows, and **no production D1 in tests**;
- the Mobile workstream's separate approval for any shared-token adoption.

**25 mandatory launch blockers:**
1. The authentication review.
2. Verified commissioner authorization.
3. Commissioner privacy enforced on the server.
4. Individual owner identity, co-owners included.
5. Retained work restored only to the same verified owner.
6. Direct-execution blockers (P14).
7. The named commissioner exceptions list.
8. Revalidation at execution, with server-side blocked-action reasons.
9. One cap calculation.
10. The adjustments ledger.
11. Draft and auction server checks.
12. Pick submission parity, Desktop and Mobile.
13. No live automatic pick before a vote.
14. Server-validated auction affordability, with private proxy maximums.
15. Native desktop bids and first-come-first-served adds (or a limited-launch ruling).
16. One calendar source.
17. Win probability withheld unless validated.
18. Public-access boundaries.
19. The privacy gate for server-stored plans.
20. Rendered accessibility on the built product.
21. V12.
22. Identity by context (prominent where it should be, restrained in research).
23. One table system.
24. No duplicate content and no capability removed.
25. Vibrant and Plain independent of theme, and the same on Desktop and Mobile.

**Security, privacy and data validation:**
- **Server-side enforcement** of every check.
- **No protected data sent to the commissioner interface,** not even hidden, and nothing derivable from counts or totals.
- **Session retention and expiry** set by the authentication review.
- **Idempotency** keys, with read-back before any retry.
- **Authoritative revalidation at execution:** if anything changed, nothing executes.
- **Amounts:** "At most" for upper bounds; an unknown never shows as $0.
- **Records:** source records are never rewritten.

**33 TEST ENV dependencies:**
- 27 services and verifications;
- 6 canon correction groups (§5), 20 individual corrections;
- each is listed as its own row in the private dependency register (136 rows with the authentication-review, server-enforcement, Identity Studio, Mobile, league-vote and open-canon-question dependencies).

**Deferred, and separate decisions (not Gate 2 launch scope):**
- **League vote:** the draft clock and automatic queue picks (RD11); the late-processing lineup review (#1762).
- **Keith rulings:**
  - GC-18 named exceptions;
  - P62 waiver eligibility;
  - P17, P31 and the D6 rule part;
  - P12 public datasets;
  - the private name confirmations (CP1);
  - the LG11 evidence review (not presumed to need a vote).
- **Staged enhancements:** P63 practice timeline and the other FE rows. Each stays absent until it has its own ruling.

## 7. Fixes proposed under Option B
| # | Fix | Status |
|---|---|---|
| FX-1 | Keith runs the 10-minute VoiceOver script and records each step | **Open: the only Keith-dependent fix** |
| FX-2 | Regenerate the outdated traceability file and request log, or mark them superseded | **Done 2026-12-19** |
| FX-3 | Regenerate the component reference PDFs | **Done 2026-12-19** |
| FX-4 | Rule on the SVG icon-set proposal (DEC-1) | Open (a Keith ruling, not a fix) |
| FX-5 | Accept or fix the reference-page scan findings | **Done 2026-12-19 (fixed)** |
| FX-6 | Annotate the zero-default pattern; add the rule to Gate 2 | Done 2026-12-19 |

## 8. Outstanding items by owner
**92 items** (rebuilt 2026-12-19; it was 66). Each has an acceptance criterion and an approval gate in the private assessment.

| Owner | Items | Examples |
|---|---|---|
| Keith | 16 | Checkpoint 3, V12 and Gate 1C rulings; MD-1 to MD-4; C-29; GC-18; CP1; P12; deferred rulings; LG11; FX-1; Gate 2 authorization |
| TEST ENV | 31 | Boundaries, server checks, P14, one cap calculation, ownership register, calendar source, MFL behaviors, preview host, canon corrections |
| Authentication review | 3 | Review findings; session retention, expiry and reverification; verified commissioner authorization |
| Identity Studio | 3 | The V12 package; the final font and wordmark; answers to the C8 questions |
| Mobile workstream | 4 | 18 align rows; required contrast fixes; recording platform tokens; pick-submission parity |
| Gate 2 implementer | 23 | The 16 server-enforcement requirements; G2-01 to G2-33 at level 4; icon set; font delivery; undemonstrated behaviors; real devices and assistive technology; native bids |
| League vote | 2 | RD11; the late-processing lineup review |

## 9. Options for Keith's ruling
- **A. Accept checkpoint 3: Gate 1C Conditionally Complete — V12 Pending.**
  - The deficiencies are carried as open items.
  - Fastest, but the screen-reader pass stays untried.
- **B. Accept with the listed fixes (recommended).**
  - FX-1 to FX-6 are verified first, then the same status is recorded.
- **C. Not yet.**
  - Hold for real iPhone Safari and real browser zoom in Gate 1C.
  - This matches doc 16 §6, but it needs a device or simulator and the preview host, and it duplicates Gate 2 Stage 2.

## 10. Limitations
- **Real iPhone and real zoom** were planned and not done. They're classed as Gate 2 Stage 2 evidence; a reviewer may see that as a checkpoint 3 shortfall.
- **"Conditionally Complete" is a new status term.** It means every criterion that doesn't depend on V12 is met.
- **The traceability matrix is script-generated.** Its Gate 2 mapping is rule-based, so spot checks are invited.
- **Evidence levels are judgments.** Level 3 is used only where an independent tool produced the result.
- **TEST ENV and Identity Studio state** come from dated routing notes. Only canon on `main` and the open PR list were re-checked today.

## Matrix audit note (2026-12-19, second pass)
The traceability matrix was audited and regenerated: **200 requirements (222 rows after splitting 18 mixed-evidence rows)**; level 1 = 154, level 2 = 59, level 3 = 9, **level 4 = 0**; 25 launch blockers, each with its own acceptance row; 33 TEST ENV dependencies (6 canon groups, 20 individual corrections), each tracked as its own row; 92 outstanding items by owner. New in this pass: an independent calculation of the Front Office outcomes from canon (10 of 12 scenarios match, 0 mismatch, 2 ambiguous; level 3 means independent of the prototype, not checked against production); four open canon questions; real Chrome zoom at 200% passes; High Contrast passes 7:1. Earlier counts above are superseded by this note.

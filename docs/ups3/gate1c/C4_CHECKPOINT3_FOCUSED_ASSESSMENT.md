# Checkpoint 3 focused assessment (UPS Desktop 2.0, #1739 · Gate 1C)

**Draft, 2026-12-19. Documents only; public-safe (no owner names, private links or restricted details).** Nothing here authorizes Gate 2, and nothing is approved. Counts come from `counts.json`, written by `gen_matrix.py`. Detail: `C9_GATE2_HANDOFF.md`, `DEPENDENCY_REGISTER.md`, `MATRIX_SPOTCHECK.md`, `G1C_READINESS_ASSESSMENT.md`.

**Evidence levels.** (1) specified or shown in a design. (2) demonstrated in the simulated prototype. (3) independently validated by a tool or a separate calculation that didn't build the pages. (4) verified against production-connected behavior in an authorized test environment. **Nothing is at level 4.**

## 1. What is complete
- **Design system and components:** tokens 0.1.4, self-hosted fonts, 18 component pages plus the lab, three themes, every state. Token contrast: 543 pairs, 0 blocking.
- **Six-journey prototype on simulated data:** no network writes, a local request log, every outcome label shown.
- **Accessibility, measured:**
  - axe finds 0 on 105 page runs and 36 interaction states. The first issue's "21 findings" claim is superseded (`validation/EVIDENCE_CONSISTENCY.md`).
  - High Contrast passes 7:1 for all text (minimum 7.65:1, two methods). No token changed.
  - Real Chrome zoom at 200% passes on 96 page loads (level 3, Chrome only). 300% found two defects, now fixed.
  - Real Safari on a Mac: 59 page loads, 0 issues.
  - Keyboard: 36 of 36 journey runs pass.
- **Fixed in this pass:** duplicate announcements (J1 to J3 outcomes now speak once); pop-up notices are no longer the only carrier and pause on hover and focus; focus after a J2 status check.
- **Front Office outcomes checked independently:** a separate agent computed 12 scenarios from canon without seeing the prototype. 10 match, 0 mismatch, 2 ambiguous; 58 of 58 numeric checks agree. This is level 3 against canon, not against production. The interface behavior stays level 2.
- **Handoff pack:** every approved requirement traced to a component, evidence and a Gate 2 acceptance row; launch blockers, dependencies and security rules written down.
- **Decision packets** DEC-1 to DEC-4 exist with previews and recommendations (`decisions/INDEX.md`).

## 2. What needs Keith
Steps only Keith can do or rule on. Order for the decisions follows `decisions/INDEX.md`.

| # | Item | Where | Recommendation |
|---|---|---|---|
| 1 | Real VoiceOver pass (confirms the announcement fix) | `validation/VOICEOVER_CHECKLIST.pdf` | Run it before the ruling |
| 2 | Real iPhone Safari pass | `validation/IPHONE_CHECKLIST.md` | Needs the phone-openable preview (not yet hosted) |
| 3 | Real Safari zoom pass | `validation/zoom/SAFARI_ZOOM_MANUAL.md` | Run it on a Mac |
| 4 | Sticky-header call: at high zoom the header partly covers scroll areas. This affects the AAA focus rule only | `validation/C6_VALIDATION_REPORT.md` §1 | Accept |
| 5 | DEC-1 SVG icon set | `decisions/DEC-1_svg_icon_set.md` | B: inline SVG set |
| 6 | DEC-2 High Contrast borders, including C-29 (the approved word is "stronger boundaries", not "thicker") | `DEC-2` | B: confirm the treatment and adopt Mobile's control-border value (A, confirm as delivered, is also consistent) |
| 7 | DEC-4 commissioner exceptions list (ten open questions) | `DEC-4` | Minimal list |
| 8 | DEC-3b Mobile Vibrant scope | `DEC-3b` | A: position colors only |
| 9 | DEC-3a Mobile surfaces | `DEC-3a` | A: shared hues, a card-elevation step |
| 10 | DEC-3c Mobile font | `DEC-3c` | A: hold until P61 |
| 11 | DEC-3d Mobile brand color | `DEC-3d` | A: after V12 and P61 |
| 12 | Four canon questions: CQ-1 season of a retired-player settlement; CQ-2 a drop with an unknown price; CQ-3 a negative penalty floor; CQ-4 years served for a July cut | `DEPENDENCY_REGISTER.md` §7 | Rule before Front Office execution is built. Until then an unknown price stays blocked and the season reads Not verified |
| 13 | One franchise's color choice (brown or gold) in the identity review | Identity Studio's review | Brown, per Identity Studio |
| 14 | Two historical names, confirmed privately (CP1) | Private channel only | Stay withheld until confirmed |

## 3. What remains outstanding
- **V12 and Identity Studio.** V12 is not approved and nothing is integrated. The earliest complete draft set is 2026-12-23 or 24; no V12 date can be promised. Tracked individually: one-color variants (IS-A.d), the manifest export (IS-A.f), the P61 wordmark slot (IS-B.b), the PNG size budget with three sizes per slot (IS-D) and a 20 px recognizability check per franchise (IS-E). Dependents: GC-9, GC-16, LB-21, DEC-3d.
- **TEST ENV:** 33 dependencies as 87 member rows (27 services and verifications; 6 canon groups = 20 corrections), plus the four canon questions. None of the canon corrections is made on `main` as of this check.
- **Gate 2 implementer:** the Gate 2 acceptance rows G2-01 to G2-33 at level 4, 16 server-enforcement requirements (none built), and seven further items.
- **Launch blockers: 25.** The 21 in C9 plus LB-22 to LB-25 (identity by context, one table system, no duplicate content, Vibrant/Plain parity), added because their rows are class B. Each has its own acceptance row, owner, pass or fail test and approval gate. **0 of 25 are closed.**
- **Other owners:** the authentication review (3), the Mobile workstream (4), a league vote (2).

## 4. Counts (from `counts.json`)
| | |
|---|---|
| Requirement rows / matrix rows | 200 / 222 (18 rows split into 40) |
| Evidence level 1 / 2 / 3 / 4 | 154 / 59 / 9 / 0 |
| Class D / V / I / T / B | 51 / 123 / 99 / 43 / 34 |
| Launch blockers | 25 (G2-LB01 to G2-LB25) |
| TEST ENV dependencies | 33 (87 member rows); canon corrections 20 |
| Dependency register | 136 rows, 134 unique |
| Outstanding items by owner (92) | Keith 20; TEST ENV 35; Gate 2 implementer 23; Identity Studio 5; Mobile workstream 4; Authentication review 3; League vote 2 |

## 5. Not verified
- Anything at level 4: no authenticated MFL behavior, server enforcement, test league or production check.
- Real VoiceOver, NVDA and JAWS; real iPhone Safari; real Safari zoom; zoom on a real device.
- Physical-screen contrast and Windows High Contrast.
- V12 artwork and the identity rows that wait for it.
- MFL behaviors the Front Office check couldn't test: the 27-player minimum and IR, the offseason minimum, earned salary across seasons (TE-24).
- Canon was read at one commit; TEST ENV's current state wasn't re-checked.
- The recorded results (axe, widths, Safari, zoom, independent check) were read, not re-run, in the matrix audit.
- No phone-openable HTTPS preview of the corrected prototype exists; nothing here was opened on a phone.
- Chrome zoom is level 3 for Chrome only. Some reference pages still scroll sideways at 300%.

## 6. Recommendation
**Option B: accept checkpoint 3 with listed conditions** (VoiceOver, iPhone and Safari zoom passes recorded, and the four canon questions ruled before Front Office execution is built); then record Gate 1C as Conditionally Complete, V12 pending.
- *For:* the evidence is complete to the level this environment can reach; each condition is a short manual step or a ruling, and none changes a design.
- *Against:* the three manual passes need Keith at a Mac and a phone, and the iPhone pass needs a hosted preview that doesn't exist yet.
- **Option A** (accept now, carry the open items) is faster, but leaves the announcement fix and two browsers unconfirmed.
- **Option C** (hold) would wait for real iPhone and Safari zoom; it duplicates Gate 2 Stage 2 and changes no design.

**Limitations of this assessment:**
1. Levels are judgments. Level 3 is given only to results from something that didn't build the pages (axe, real Safari, real Chrome zoom, a pixel comparison, an independent calculation from canon).
2. The matrix is generated from the TRACE files; its Gate 2 mapping is rule-based and was spot-checked on 55 rows, with 6 mismatches in the second sample, all fixed.
3. Thirty-one launch-blocker rows aren't marked class B in the TRACE sources; the source edits are listed in `MATRIX_SPOTCHECK.md` §6.2 and not yet made.
4. The ambiguous Front Office scenarios (unknown price, settlement season) are open canon questions, not passes.
5. The "Conditionally Complete" status is new wording; Gate 1B used "Conditionally Approved".

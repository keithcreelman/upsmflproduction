# Gate 1B disposition register: final (UPS Desktop 2.0, #1739)

**Status at R17 (Keith, 2026-12-19):** Gate 1B is **Conditionally Approved — V12 Pending**. ChatGPT's refinements are applied to XA-2, 7, 10, 15, 18 and 21, IV-29, IV-31 and LR-03. Routed rows stay open with their owners: conditional closure does not mark them complete.

The working copy of this register stays private. Frame references point to private design studies.

Independent read-only re-check, 2026-12-19, of the 89-row register after the design-deficiency fixes. It is based on:
- a fresh headless capture of all eleven studies (home, fo, mk, au, gd, st, pl, rd, lg, ut, sh);
- a rerun of the P5 text, header and fact scans;
- a browser survey of corner radius and uppercase text;
- spot checks of the exported shots.

Frame references ("f") use each study's own frame numbers. No study, repository file or production system was changed.

**Columns**
- **Disposition:** what happens next, or *Closed* with its evidence.
- **Criterion:** an existing acceptance row, or a new proposed criterion `XA-n` (defined at the end).
- **Owner:** exactly one accountable workstream: Gate 1B design session · TEST ENV · Identity Studio #1761 · Gate 1C · Gate 2 build · Backlogs/data owner · League vote · Keith.

**Status words:** *Closed* (fixed and verified in the studies) · *Resolved* (no study change needed) · *Open* (work remains) · *Routed* (belongs to a later stage).

## A. Design deficiencies (Gate 1B)

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| DD-01 | Commissioner shown on every one of the commissioner's own headers in the shell study | Design deficiency | **Closed.** Every Real Deal Creel header in sh shows Commissioner. The one exception is sh f12 "Commissioner access not verified", which hides it by design | NA2; UA9 | Gate 1B design session |
| DD-02 | Sentence-case tab and section names (shell, Utilities) | Design deficiency | **Closed.** sh f4, f6, f7 and f10 read "Draft room", "Contract actions", "Cap plan", "Roster & contracts" and "Scores & schedule"; ut f10 and f20 read "Cap plan". Title Case remains only in places where it is allowed: ut f5 (the legacy MFL name map), ut f12 (MFL tool names) and the sh f14 review frame | CR-A14 | Gate 1B design session |
| DD-03 | Week 14 issue item 04 reads as published, consistently within Home | Design deficiency | **Closed.** Item 04 reads "Hawk Tuah bracket" in home f3, f4, f7, f8 and f14 and in lg f13 and f13b. "Hawktuah Bowl" stays only as the product's bracket label (HC5). The published text is kept (CP1) | LA14; GD15 | Gate 1B design session |
| DD-04 | No study-talk or codes on owner screens | Design deficiency | **Closed in the final fix pass (2026-12-19).** The fixes have before-and-after evidence, and a fresh text, header and fact scan of all eleven studies found no remaining deficiency. Earlier note:  Codes, issue numbers and "this study" wording are gone from every area study. Nine owner-text residuals remain:<br>• home f3 "(frame 4)";<br>• home f8 "The study's transaction data ends Dec 17, 2026…";<br>• home f12 "Sample frame: no real preseason state was captured…";<br>• mk f4 "…a different sample from frame 3…";<br>• pl f3 "NFL schedule captured Dec 15";<br>• pl f4 "Not captured";<br>• rd f3 "Not captured";<br>• ut f17 "not read in this copy" ×3;<br>• lg f13b "withheld in this review copy".<br>Fixes are in RECHECK_SUMMARY §3 | PA5; M1; XA-1 | Gate 1B design session |
| DD-05 | One state word: "Not available" | Design deficiency | **Closed.** "unavailable" appears 0 times in owner text in all 11 studies. home f8, f12 and f13 read "1 check not available". The "Not captured" residuals are tracked under DD-04 | NA12; XA-1 | Gate 1B design session |
| DD-06 | One projection term | Design deficiency | **Closed.** Forward projections read "Projected" (gd ×30; "MFL estimate" 25 → 0 in gd). "MFL estimate" and "Estimate" remain only as injury return-date kinds (st f6; pl f7, f13 and f18), per the PV1 follow-up | XA-2 | Gate 1B design session |
| DD-07 | One data-state treatment (Provisional, Not verified) | Design deficiency | **Closed.** One `.prov` text style; "Unverified" appears 0 times. st f9 reads "Contract circumstances · Not verified". The lg chips use the shared style, and lowercase "provisional" appears 0 times | CR-A14; R03 V4 | Gate 1B design session |
| DD-08 | → for internal go-links; › only in location paths | Design deficiency | **Closed.** No trailing "›" go-links remain; "›" survives only in crumbs (sh f10, st f15, ut f3) and the lg month pager. "↗" appears only on links that leave Desktop 2.0, and "▸" only on disclosures | XA-3 | Gate 1B design session |
| DD-09 | One stamp pattern, title row and inline | Design deficiency | **Closed in the final fix pass (2026-12-19).** The fixes have before-and-after evidence, and a fresh text, header and fact scan of all eleven studies found no remaining deficiency. Earlier note:  Title rows follow "Updated Ddd Mon D, h:mm ET · source" except:<br>• rd f5, f6, f18 and f19 ("Updated 7:15 PM", with no day);<br>• mk f2 and f7 ("· scenario").<br>Inline residuals use a date-only "(MFL, Dec 17/18)": au f11, gd f6, st f9, st f10, pl f2, f4, f7, f11, f13, f18 and f19, ut f15 and f20, and home f3, f4 and f14 ("MFL injury feed of Dec 15").<br>**Capture-time disagreements:**<br>• Dec 17: mk and home f8 read 6:00 PM ET (mk's data file records it), but fo reads "time not recorded";<br>• Dec 18: sh reads "time not recorded", but pl, rd, lg and ut read 1:53 PM ET | XA-4 | Gate 1B design session |
| DD-10 | One review-note band, above the header, with one label set | Design deficiency, evidence | **Closed in the final fix pass (2026-12-19).** The fixes have before-and-after evidence, and a fresh text, header and fact scan of all eleven studies found no remaining deficiency. Earlier note:  The shared amber band sits above the header in all 11 studies. home, fo, mk, au, gd and sh start "Scenario:"; st, pl, lg and ut start "As of …", and rd starts "Replay: …". Fix: prefix "Scenario: " in each of those studies' `scn()` helpers | T-F1 | Gate 1B design session |
| DD-11 | 3 px containers | Design deficiency | **Closed.** The browser survey finds no container of 6 px or more inside any owner frame. The only exception is the home f0 review index (10 px), which is reviewer chrome. home f9 tiles are 3 px | XA-5 | Gate 1B design session |
| DD-12 | Market action-state key = PA7 | Design deficiency | **Closed.** The mk f1, f1b and f12 key reads "Bid · Add · Locked · Restricted · On a UPS roster · May enter auction · In auction pool · Not verified", exactly PA7. "Checking" is gone | PA7; RA20; CP6 | Gate 1B design session |
| DD-13 | Round 6 wording | Design deficiency → resolved | **Resolved: the study is correct.** rd f7 "Round 6 takes defensive players, kickers and punters" matches Keith's confirmation of 2026-12-16. The canon text is stale, and its correction goes to TEST ENV. The K/P label form is tracked under DD-15 | RA9 | TEST ENV |
| DD-14 | One NFL team-code system | Design deficiency | **Closed.** MFL codes (JAC, LVR, NEP, NOS, SFO, KCC, TBB, GBP) appear 0 times in owner text. Rodriguez reads "RB · JAX" in fo, au and gd; Crosby reads "DL · LV" in fo, mk and gd | XA-6 | Gate 1B design session |
| DD-15 | One contract-type and position label set | Design deficiency | **Closed in the final fix pass (2026-12-19).** The fixes have before-and-after evidence, and a fresh text, header and fact scan of all eleven studies found no remaining deficiency. Earlier note:  Contract types and positions are unified: Lamb reads "Extension"; Crosby reads DL in home, fo, mk, gd, lg and ut; Vet-* labels appear only on "As recorded by MFL" lines in pl. Residuals: rd f1 and f5 "IDP, K, P" → "IDP, PK, PN", and rd f7 "(K, Gride)" → "(PK, Gride)" | PA13; XA-7 | Gate 1B design session |
| DD-16 | Money formats per R03 V3 | Design deficiency | **Closed.** "$0K" and decimal-K amounts appear 0 times (gone from mk, st and pl). Exact detail figures carry separators | CR-A3; R03 V3 | Gate 1B design session |
| DD-17 | As-of figures carry a time where same-day events change them | Design deficiency | **Closed for the cited case.** home f1 and f2 read "As of Tue Dec 15 · time not recorded", which invents no time. The general pattern continues under DD-09 | CR-A3; HC4; XA-4 | Gate 1B design session |
| DD-18 | Theme evidence matches the claim | Design deficiency, evidence | **Closed.** Every study exports its primary frame in Dark, Light and High Contrast at 1024, 1280, 1440, 1920 and 2560, plus at least two key frames in 3 themes at 1024 and 1920 (27–48 coverage shots per study), with PDF appendices | T-F1; CR-A15 | Gate 1B design session |
| DD-19 | Final approval of the consistent whole, then R17 Gate 1B as a whole | Decision | **Ruled 2026-12-19 (R17): Gate 1B Conditionally Approved — V12 Pending.** Present after the DD-04, DD-09, DD-10 and DD-15 residuals and the DA-03 redraw are fixed, with V12 as an explicit open dependency (IS-01) | 12 §3.1 items 4–7; T-F1 | Keith |

## B. Identity Studio (explicit open dependency)

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| IS-01 | V12 franchise identity: twelve identities in three themes, logos first, never recolored (DE1 open) | Data dependency | **Open dependency for R17.** Initials fallback until delivered; disposed at R17 (§A.19 A7) | NA8; T-D1; LA3 | Identity Studio #1761 |
| IS-02 | P61 final fonts and the cap-stroke wordmark | Data dependency | Routed; fallbacks meanwhile | CR-A16; CR-A4 | Identity Studio #1761 |
| IS-03 | Franchise mark in the account slot | Data dependency | Slot drawn ("RDC" chip); art pending | NA8 | Identity Studio #1761 |

## C. Implementation validation

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| IV-01 | One imported navigation component | Implementation | Routed. The studies still copy the header | NA1 | Gate 1C |
| IV-02 | Type scale, state component, row density, summary strip | Implementation | Routed | CR-A4; CR-A8; R03 V6; CR-A13 | Gate 1C |
| IV-03 | Date and time tokens ("Sep", "h:mm AM/PM ET", one countdown format) | Implementation | Routed. Evidence: rd "Sept" ×15 remains, a one-line fix if rd is reopened for DD-15 | XA-8 | Gate 1C |
| IV-04 | Win–loss separator token (en dash) | Implementation | Routed. lg f1, f1b and f17 still use hyphens ("30-7", "12-5"); home and gd use en dashes | XA-9 | Gate 1C |
| IV-05 | One design system (tokens, 1872 px width rule, chart and table standards) | Implementation | Routed. The 1921 px container rule is in all 10 area studies, but not in sh | T-C1; CR-A13; CR-A7 | Gate 1C |
| IV-06 | Interactive prototype for the riskiest journeys | Implementation | Routed | XA-10 | Gate 1C |
| IV-07 | Mobile 2.0 token fixes (R12 §6 item 1) | Implementation | Routed as a deliberate Mobile change; needs its own approval from Keith | T-C2 | Gate 1C |
| IV-08 | Measured contrast for every token pair; 7:1 for High Contrast text | Implementation | Routed: automated report | T-A2; CR-A11 | Gate 1C |
| IV-09 | Space-based folding as built; at most one extra spacing step; two-row fallback | Implementation | Routed. Demonstrated in sh f2, f19 and f20 | NA6; NA15 | Gate 2 build |
| IV-10 | Realistic header combinations C1–C9 at 5 widths × 3 themes in the built product | Implementation | Routed. Drawn in sh f19 | NA13; NA14 | Gate 2 build |
| IV-11 | Real Safari, Chrome and phones; owner usability tests; Lite Mode note | Implementation | Routed | T-F2; PA6 | Gate 2 build |
| IV-12 | Screen readers, keyboard, text-only and 200% zoom | Implementation | Routed. Focus order drawn in sh f11 | T-A4; NA7; CR-A11 | Gate 2 build |
| IV-13 | Signed-in behavior; signed-out boundaries | Implementation | Routed. Signed-out headers show no Alerts or franchise in 6 studies | UA2; UA3; CR-A9 | TEST ENV |
| IV-14 | Verified commissioner authorization; MFL switch kept; commissioner counts only for verified commissioners | Implementation | Routed | UA2; UA9; NA2 | TEST ENV |
| IV-15 | Owner and commissioner actions distinct, with audit records | Implementation | Routed. Drawn in ut f14 | UA5; UA12; UA13 | TEST ENV |
| IV-16 | Permissions across search, suggestions, previews and links; MFL-term search | Implementation | Routed. Drawn in ut f20 | UA3; XA-11 | TEST ENV |
| IV-17 | Alerts count equals the list; deduplication; preference storage | Implementation | Routed. Drawn in sh f4 ("counted once") | CR-A2; CR-A17; NA9; UA9 | TEST ENV |
| IV-18 | Real marker state from the one deadline source | Implementation | Routed | NA4; NA17 | TEST ENV |
| IV-19 | Backward-compatible UPS Center links | Implementation | Routed. Drawn in sh f15 | NA5 | TEST ENV |
| IV-20 | Routing and state behavior; old header snippet removed | Implementation | Routed | NA3; T-E2; XA-12 | Gate 2 build |
| IV-21 | Auction closing-time behavior | Implementation | Routed; before implementation | P51 (R08 §7) | TEST ENV |
| IV-22 | Draft and auction server checks | Implementation | Routed | RA9; RA11; RA12; PA2 | TEST ENV |
| IV-23 | Authentication review (Doc 6 D1) | Implementation | Routed; launch blocker | UA2; XA-13 | TEST ENV |
| IV-24 | Direct-execution launch blockers B1–B9, S1–S10 (P14) | Implementation | Routed; not authorized | P14 register (R03 B rows) | TEST ENV |
| IV-25 | MFL's real behavior for canceled and expired offers | Implementation | Routed | M15 | TEST ENV |
| IV-26 | P15 cap-check enforcement period and canon §6.A1 wording | Implementation | Routed | R03 Q rows; XA-14 | TEST ENV |
| IV-27 | Acceptance checklists (P14, P34, P40, P47, P48, P51, P52, P53, P55, P58, P60) | Implementation | Routed: every M item at Gate 2 | Each checklist | Gate 2 build |
| IV-28 | Retirements: Options widget, Become toggle, legacy Workbench (P26), usage counter | Implementation | Routed; each needs its own release go | P26 assessment; XA-15 | Gate 2 build |
| IV-29 | P30 privacy gate for server-stored plans | Implementation | Routed, before server storage is proposed. **R17: the full authentication and private-data safeguards are preserved** | UA4; XA-16 | TEST ENV |
| IV-30 | P42 individual owner identity and co-owner authorization | Implementation | Routed: investigation | XA-17 | TEST ENV |
| IV-31 | P12 public-access boundaries for signed-out Home and datasets | Implementation / ruling | Open ruling. **R17: the full authentication and public-access safeguards are preserved; unapproved public datasets stay withheld until Keith approves them.** home f7 now reads "which datasets may be public is not yet decided" (P12 code removed) | UA3; SA13 | Keith |

## D. Data dependencies

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| DA-01 | P54 verified ownership register | Data dependency | Open. Owner-credited history reads "Provisional · ownership not yet verified" (lg f5, f8–f12, f16; ut f2, f21) | LA2; SA13; LA14 | TEST ENV |
| DA-02 | Canon calendar corrections (23 references; stale 2026 trade-deadline canon lines) | Data dependency | Open. The studies agree on Wed Nov 25, 8:00 PM ET (sh f9, f19; mk f7, f9) | NA13; NA17 | TEST ENV |
| DA-03 | NV1-M expired-rookie trade cutoff in Market and Front Office | Data dependency → **design deficiency** | **Closed in the final fix pass (2026-12-19).** The fixes have before-and-after evidence, and a fresh text, header and fact scan of all eleven studies found no remaining deficiency. Earlier note:  mk f13, mk f13b and fo f13b draw the cutoff as a Sample on Fri Feb 12, 2027 ("no 2027 cutoff is configured"). Canon ties the cutoff to the rookie extension deadline: expired rookies can be traded "up to the extension deadline". sh f19 C2 does the same, and fo f13b's own guide lists that deadline as Thu May 27, 2027 (Calculated).<br>Fix: redraw the three frames on Thu May 27, 2027, using the same calendar event as the extension deadline (the C2 combination), and drop "no cutoff is configured".<br>Also remove the stale "(to confirm)" hedges in sh f2, f9, f19 and f20. If Keith intends a cutoff separate from the extension deadline, record that ruling instead | NA16; MA-NV1M | Gate 1B design session |
| DA-04 | Commissioner counts in Players and Rookie Draft (no data) | Data dependency | Accepted until data exists. The indicator shows without a count (pl, rd) | UA9 | TEST ENV |
| DA-05 | P24 pricing services; P28 R03-6 dependencies | Data dependency | Open, before launch | R03 B and Q rows; CR-A3 | TEST ENV |
| DA-06 | P22 R03-3 dependencies (posted rulings, penalty records, ledger "Player Unknown" #1502) | Data dependency | Open, before launch | XA-18 | TEST ENV |
| DA-07 | RR-09 (one cap calculation) and #1487 | Data dependency | Open; Gate 2. TEST ENV is accountable, and Backlogs/data owner tracks #1487 | XA-19 | TEST ENV |
| DA-08 | Forecast reliability; current forecast validation | Data dependency | Withheld until validated (lg f2b keeps a Week 11 snapshot as history) | LA9; LA10 | Backlogs/data owner |
| DA-09 | Snap source (#1757); xFP (#1758) and analytics (#1759) publication approval | Data dependency | Withheld until cleared (st f14; pl f4 "Withheld") | SA9; SA4 | Backlogs/data owner |
| DA-10 | Live win probability; pre-kickoff snapshots | Data dependency | Withheld until validated (gd f8 "Win chance withheld … if the estimate isn't validated") | GD13; P34 | Backlogs/data owner |
| DA-11 | P43 headshots and NFL logo rights | Data dependency | Initials fallback until sourced | PA1; CR-A10 | Backlogs/data owner |
| DA-12 | P16 2027 contract season on today's process (tag window opens 2027-01-08); RR-03, RR-05 | Data dependency | Time-bound, January 2027 | XA-20 | TEST ENV |

## E. League-rule decisions

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| LR-01 | RD11 proposed draft clock; automatic queue picks | League-rule decision | Own path: timing evidence and an isolated test, then a vote. rd f17 labels it a proposal | RA6; XA-21 | League vote |
| LR-02 | GV1-Q5 late-processing lineup review (#1762), default Off | League-rule decision | Own path. gd f5 reads "Off until a league vote" | GD14 | League vote |
| LR-03 | LG11 evidence-based tiebreaker review | League-rule review | Own path. **R17: a separate evidence-based review; it is not presumed to need a league vote.** The outcome decides whether a vote is needed | LG11 (R10) | Keith |
| LR-04 | P17: can expired rookie contracts be tagged? | League-rule decision | A canon ruling, prepared from canon and history | XA-22 | Keith |
| LR-05 | P31 salary-floor reconciliation (five questions) | League-rule decision | Parked; no rule change. fo f5 reads "Rule pending league decision" | XA-23 | Keith |
| LR-06 | P32 cut-timing wording (Roster Lock vs auction start) | League-rule decision | Reconcile the wording; no engine change | XA-24 | TEST ENV |
| LR-07 | D6 rule part: maximum bid and IR count wording | League-rule decision | Own path (the design part was closed by AU3) | CR-A18 | Keith |
| LR-08 | CP1: two historical franchise names, confirmed privately | League-rule decision (commissioner) | Private presentation only, never in the public repo. lg f10 still shows a withheld name, pending that confirmation | LA14 | Keith |
| LR-09 | P62 waiver eligibility in Statistics (SV1-Q5, deferred) | League-rule decision (deferred) | Focused discussion before implementation. st f8 reads "not on a roster is not 'can be acquired'" | SA15 | Keith |

## F. Future enhancements (staged; not Gate 1B or launch)

| ID | Requirement | Class | Disposition | Criterion | Owner |
|---|---|---|---|---|---|
| FE-01 | P6 what-if playoff scenarios | Future enhancement | After forecast reliability (DA-08) | XA-25 | Backlogs/data owner |
| FE-02 | P7 personalized calendar feeds | Future enhancement | After verified sign-in | XA-25 | TEST ENV |
| FE-03 | P11 Watchlist-personalized information | Future enhancement | Staged; needs a design ruling first | XA-25 | Gate 2 build |
| FE-04 | P18 League tag tracker as a full research tool | Future enhancement | Staged; needs a design ruling first | XA-25 | Gate 2 build |
| FE-05 | P20 historical disciplinary reporting | Future enhancement | Evidence investigation only | XA-25 | TEST ENV |
| FE-06 | P27 Front Office and league financial exports | Future enhancement | Later; needs a design ruling first | XA-25 | Gate 2 build |
| FE-07 | P35 points lost to byes; P36 win-probability timeline; P37 bye simulator; P38 analytical lineup recommendations | Future enhancement | Staged. P36 and P38 depend on GD13; P37 needs a feasibility check before launch | GD13 (P36, P38); XA-25 | Backlogs/data owner |
| FE-08 | P41 cross-device watchlist sync | Future enhancement | After P42 (IV-30) and P30 (IV-29) | XA-25 | TEST ENV |
| FE-09 | P44 named comparisons; P45 personal acquisition budgets | Future enhancement | Assess P45 before launch | XA-25 | Gate 2 build |
| FE-10 | P49 trade-scenario library; P50 trade-block enhancements | Future enhancement | Staged | XA-25 | Gate 2 build |
| FE-11 | P56 Man Crush Monday review | Future enhancement | A future review; no workstream | XA-25 | Keith |
| FE-12 | P57 owner AI pilot | Future enhancement | Design only; no spend | UA8 | Keith |
| FE-13 | P63 practice participation timeline | Future enhancement | Staged; needs an authorized source (pl f18 draws it) | PA17 | TEST ENV |
| FE-14 | M11 Market Trends (hidden until validated) | Future enhancement | Staged | M11 | Gate 2 build |
| FE-15 | Account sync of preferences; digests; command-line operation screens (§3.4) | Future enhancement | **Assigned: Gate 2 build backlog, post-launch; Keith sets the priority** | T-E3 (sync); XA-25 | Gate 2 build |

## New proposed acceptance criteria (XA)

Each is one testable sentence, proposed for the formal review register.

| ID | Covers | Criterion |
|---|---|---|
| XA-1 | DD-04, DD-05 | Owner screens contain no study, review or capture wording ("study", "frame N", "not captured", "this copy", "review copy"). A value that can't be shown reads "Not available", or "Not verified" for eligibility and records, never "unavailable" or "N/A". |
| XA-2 | DD-06 | Forward projections are labeled "Projected" (with "· MFL" where the source is shown). **"Estimate" is preserved for validated win-probability figures (R04 G4)**, and "Estimate" or "MFL estimate" also labels injury return dates. Unvalidated win chance stays withheld or "Not available". *(Refined at R17.)* |
| XA-3 | DD-08 | Internal go-links end in "→". "›" appears only between location-path segments and in pagers, "↗" only on links that leave Desktop 2.0, and "▸" only on disclosures. |
| XA-4 | DD-09, DD-17 | Title rows read "Updated Ddd Mon D, h:mm AM/PM ET · source". An inline figure that can change within a day reads "source · As of Ddd Mon D, h:mm AM/PM ET", or "As of Ddd Mon D · time not recorded" when no time exists. One capture shows the same time on every page. |
| XA-5 | DD-11 | Containers, cards and tiles use 3 px corners. Only controls (buttons, inputs, pills, chips) may use larger radii. |
| XA-6 | DD-14 | NFL teams display NFL standard codes (JAX, LV, NE, NO, SF, KC, TB, GB) on every page. MFL codes appear only on "As recorded by MFL" source lines. |
| XA-7 | DD-15 | Presentation is standardized: contract types display as Rookie · Auction · WW · Extension · MYM · Restructure · Tag, with loading or "N years added" as modifiers; positions display as QB, RB, WR, TE, DL, LB, DB, PK and PN, including inside rule text. **Standardization never rewrites historical source records.** Raw MFL values appear on "As recorded by MFL" lines. *(Refined at R17.)* |
| XA-8 | IV-03 | Month abbreviations are three letters ("Sep"), times read "h:mm AM/PM ET", countdowns use one format ("10h 54m"), and "Wk N" appears only under a Week heading. |
| XA-9 | IV-04 | Win–loss and score records use an en dash ("19–18") on every page. |
| XA-10 | IV-06 | Gate 1C delivers an interactive prototype that Keith reviews before Gate 2 starts. It covers **simulated draft-pick submission, auction bidding, Front Office direct execution, the Alerts panel, commissioner franchise viewing (read-only banner, own identity kept) and session-expiry recovery** (retained private work restored only to the reverified owner). All of it runs on simulated data, with no writes. *(Refined at R17.)* |
| XA-11 | IV-16 | Searching any legacy MFL page or tool name listed in "Where did everything go?" returns its Desktop 2.0 destination among the first results, subject to the same permissions. |
| XA-12 | IV-20 | After the Desktop 2.0 header ships, no production page loads the old header measurement snippet. |
| XA-13 | IV-23 | No signed-in Desktop 2.0 page is released until the TEST ENV authentication review (Doc 6 D1) is complete and every finding is closed or accepted by Keith. |
| XA-14 | IV-26 | Canon §6.A1 cap-check wording matches the enforcement behavior verified in TEST ENV, including whether MFL refuses a server-written contract over the cap. |
| XA-15 | IV-28 | Each retirement (the Options widget, the Become toggle, **the legacy Roster Workbench (P26 gate)** and the legacy usage counter) ships only with a replacement map, a rollback path and its own release go from Keith. *(Refined at R17.)* |
| XA-16 | IV-29 | No owner plan is stored on a server until a privacy review confirms owner-only access, retention and deletion, and Keith approves. |
| XA-17 | IV-30 | Per-owner permissions are enforced only for an owner identity verified against MFL franchise ownership (co-owners included). Identity is never inferred from a franchise ID. |
| XA-18 | DA-06 | Adjustments & Penalties shows posted rulings and penalty records from one verified ledger, standardized in presentation. **Historical source records are not rewritten, missing player identities are never invented** (an unresolved row reads "Player not identified · Not verified"), and **unresolved financial entries are never suppressed**: they stay visible and labeled. A missing record reads "Not verified", never "none". *(Refined at R17.)* |
| XA-19 | DA-07 | Every cap, room and roster figure on Home, Front Office, Market and Auctions comes from the one server cap calculation (RR-09). Where it can't answer, the page links to Front Office instead of showing a figure, and #1487 has a recorded resolution before Gate 2 release. |
| XA-20 | DA-12 | The January 2027 tag window opens on 2027-01-08 on today's process, with no dependency on Desktop 2.0, and RR-03 and RR-05 are resolved or explicitly deferred before that date. |
| XA-21 | LR-01 | Until a league vote approves automatic queue picks, **live production makes no automatic pick** and the live draft room shows no auto-pick control. Isolated testing, mock drafts and commissioner rehearsals may use automatic picks, and they never affect the live draft or owner-facing markers. *(Refined at R17.)* |
| XA-22 | LR-04 | Until the P17 canon ruling exists, tag eligibility for an expired rookie contract reads "Not verified" and no tag action is offered for it. |
| XA-23 | LR-05 | Until Keith rules on the five P31 questions, no salary-floor warning or block beyond current canon is shown, and Front Office reads "Rule pending league decision". |
| XA-24 | LR-06 | After TEST ENV reconciliation, cut-timing wording (Roster Lock vs auction start) reads identically in canon, Front Office and Rules & Help. |
| XA-25 | FE-01 to FE-11, FE-15 | A staged enhancement is absent from the product until it has its own recorded design ruling and acceptance rows in the formal review register. |

## Counts

**By class (89 rows):**

| Class | Rows | Closed or resolved | Open or routed |
|---|---|---|---|
| Design deficiency (DD-01 to DD-19) | 19 | 17 (DD-01 to 12, DD-14 to 18) + DD-13 resolved = **18** | 1 (DD-19 decision; DD-04, 09, 10 and 15 closed in the final fix pass) |
| Identity Studio (IS-01 to IS-03) | 3 | 0 | 3 (V12 is an explicit open dependency) |
| Implementation validation (IV-01 to IV-31) | 31 | 0 | 31 (routed; IV-31 needs a Keith ruling) |
| Data dependency (DA-01 to DA-12) | 12 | 1 | 11 (DA-03 reclassified as a Gate 1B design fix and closed) |
| League-rule decision (LR-01 to LR-09) | 9 | 0 | 9 |
| Future enhancement (FE-01 to FE-15) | 15 | 0 | 15 |
| **Total** | **89** | **19** | **70** |

**By owner (89 rows):**

| Owner | Rows |
|---|---|
| Gate 1B design session | 18 (DD-01 to 12, DD-14 to 18, DA-03) |
| TEST ENV | 28 (DD-13; IV-13 to 19, 21 to 26, 29, 30; DA-01, 02, 04 to 07, 12; LR-06; FE-02, 05, 08, 13) |
| Identity Studio #1761 | 3 |
| Gate 1C | 8 (IV-01 to 08) |
| Gate 2 build | 14 (IV-09 to 12, 20, 27, 28; FE-03, 04, 06, 09, 10, 14, 15) |
| Backlogs/data owner | 6 (DA-08 to 11; FE-01, 07) |
| League vote | 2 (LR-01, 02) |
| Keith | 10 (DD-19; IV-31; LR-03, 04, 05, 07, 08, 09; FE-11, 12) |

Total: 18 + 28 + 3 + 8 + 14 + 6 + 3 + 9 = 89.

**Completeness:** 89 of 89 rows have an acceptance criterion and a single accountable owner. 25 new criteria are proposed (XA-1 to XA-25).

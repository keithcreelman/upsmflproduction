# Gate 2 implementation and test-site proposal (UPS Desktop 2.0, #1739)

**Status: proposal for ChatGPT's independent assessment and Keith's formal authorization, 2026-12-20. It authorizes nothing.** No production change, live transaction, merge or deployment is authorized. It adds no design: it builds what Gates 1B and 1C approved. Counts come from `docs/ups3/gate1c/C3_GATE1C_READINESS.md` and `C4_CHECKPOINT3_FOCUSED_ASSESSMENT.md`.

## 1. Plain English
- You get **one private website at one address** that you open on your Mac and iPhone and use, not screenshots. It grows in **milestones**. After each one you get the same link with a new area to try.
- The first milestone is the shared shell and Home. Then Front Office, Players, Statistics, Market and Game Day, in your order.
- Every screen says what it is running on: **Simulated**, **Verified read-only** or **Authorized test transaction** (the labels already approved in C2-Q5). Nothing is shown as real that isn't.
- A "Report an issue" button on every page captures where you were, so feedback needs no screenshots.
- **Yes, an isolated foundation build can be authorized now, separately** (section 7). It needs none of the open dependencies.

## 2. What I checked (2026-12-20) and what I didn't
- **Checked in code:** the live Mobile 2.0 app lives in its own folder (`apps/mobile2027`, commit `6180ab9d`): plain static files, a build script and a preview-deploy script. It reads a fixed allowlist of public worker GET routes and refuses any other address. Desktop 2.0 can follow the same pattern without touching it.
- **Checked in the decision record:** the #1475 test environment (league 25625, the `ups-test` worker, `ups-test-db`, Pages project `ups-test-25625`) was ruled the 2.0 test environment on 2026-11-26, with builds at a `/m2/` path that is **public by link and hidden from search**. That is not private. Section 3 handles it.
- **Not verified:** whether the Cloudflare account can put Access in front of a Pages project on the free plan (I did not change or query the account); how the Gate 2 code would be structured beyond the pattern above; any effort figure (section 8 is an estimate, ±50%); anything on a real iPhone.

## 3. The test site: one private persistent address
| Option | What it is | Private? | iPhone | Real data | Verdict |
|---|---|---|---|---|---|
| **A · Pages project behind Cloudflare Access (recommended)** | A new Pages project (for example `ups-desktop2-test`), a one-time email code for Keith (and anyone he names) | **Yes** | Yes (type a code once) | Public league data via the worker; the test league for transactions | Needs a Cloudflare account change and Keith's go. Free-plan terms to confirm |
| B · Pages, public by link, hidden from search (the existing 11-26 ruling) | Same, with no login | **No** (anyone with the link) | Yes | Simulated data only | Fast, and fine for Simulated data. Never for signed-in or owner data |
| C · The private claude.ai page (exists now) | A static copy of the Gate 1C prototype | Yes (Claude sign-in) | Probably (untested here) | Simulated only, no network | Use today for the manual iPhone and VoiceOver passes. It can't host a real build |

**Recommendation: A, with C used immediately for the pending manual passes.** Persistence: one address that never changes; each milestone replaces the content and keeps a **phase list** page, so earlier milestones stay reachable. Every page shows its build ID (commit and date) so a bug report names exactly what you saw. Rollback is redeploying the previous build; nothing touches production.

## 4. What is real: three data tiers, shown on every screen
| Tier | Source | Allowed in | Proof needed before it carries the label |
|---|---|---|---|
| **T0 Simulated** | Fixtures made for the prototype | All milestones | None; always labeled |
| **T1 Verified read-only** | The public worker GET routes Mobile 2.0 already uses, or tracked league snapshots in the repo; shown only after the figure is checked against its source | From the Home milestone, route by route | Each route: a named source, a time stamp, an efficient query measured on a local replica (`docs/D1_QUERY_RULES.md`), and a check against the current app. **Reads of the production worker are metered D1 reads, so each route is opted in by Keith**; snapshots first |
| **T2 Authorized test transaction** | League 25625 only, through the test worker | Only after server enforcement exists in the test environment (phase 4) | **Keith's explicit go for each write.** A production roster, cap, trade, contract or Discord write is never a test |

Signed-in owner behavior is a gate, not a preview feature: until the **authentication review (LB-01)** is complete, the test site uses a labeled "viewing as" franchise picker over T0/T1 data and never an owner's session.

## 5. Build sequence: preview milestones ahead of release gates
Your priority order maps onto the C9 phases without reordering any dependency. A milestone is something you can open; a **release gate** (the level-4 evidence in C9) is separate and later.

| # | Milestone (you open it) | Content | Data tier | What it needs |
|---|---|---|---|---|
| **M0** | Foundation | Hosting and the phase list; the token package, fonts, formatting library and icon set; the component library as built, not pictured; the "Report an issue" button; regression tests wired to every commit | T0 | Authorization of the foundation (section 7); Access go for private hosting |
| **M1** | Shared shell + Home | Navigation, the three themes, Alerts, markers, preferences, retained work; Home with its approved sections | T0, then T1 for read-only league data | M0; DEC-1 icons; P42/LB-04 for real identity only |
| **M2** | Front Office | Roster, cap and contract views; the simulated release/cut flows with the verified calculations | T0/T1; **no execution** | M1; one cap calculation (LB-09); the four canon questions CQ-1..4 before execution; GC-18 list before execution (LB-07) |
| **M3** | Players | Player pages, contract cards, search and compare | T1 | M1; P22/P24/P28 pricing items where used |
| **M4** | Statistics | Tables, charts, win probability and leaders | T1 (the highest read-cost area: precomputes, no scans of history) | M1; snap and xFP clearance for any forecast, otherwise withheld |
| **M5** | Market | Auctions, free agents and rookie draft views | T0/T1; **no bids or picks** until phase 4 | M1; server enforcement for any action |
| **M6** | Game Day | Scores, matchups and live views | T1 | M1; the MFL clock and score-change classes (TE items) |
| **Gates** | Phase 2 authentication, phase 4 transactions (T2), phase 5 commissioner tools, phase 6 artwork | As in C9 §4 | T2 where a write exists | LB-01, server enforcement, LB-03, V12 |

Artwork: the slots render the **labeled initials fallback** from M1, so artwork drops in without rework. The artwork from ChatGPT is imported, checked and integrated only **after V12 is approved** (C8, GC-16, G2-30).

## 6. Feedback, regression and independent acceptance
**Feedback ("Report an issue" on every page).** It records the page, area, build ID, theme, viewport, the franchise you were viewing as and a note, and optionally a screenshot.
- *M0 (no server needed):* it opens your iPhone share sheet or copies a formatted report. Nothing is stored anywhere.
- *Later (needs a small route on the test worker, a separate go):* it stores the report in the test database so I can sort and fix by area. No production database, and no owner data in a report.
- Reports go to a private list, never to a public issue.

**Automated regression on every commit** (the Gate 1C tools become a standing suite): token and format unit tests, axe on every page in three themes, keyboard walks, width renders at 1024 to 2560, contrast, the J1 to J6 journey checks, and the request log (no network write from a read-only build). Tests run only through the safe runner on a clean worktree, and **no production D1** is touched.

**Independent acceptance per milestone.** A reviewer that did not build it checks the milestone against its G2 rows and records each row's evidence level. Level 4 is awarded only in the test environment. ChatGPT may review a milestone summary; you rule on what you approve.

## 7. Can an isolated foundation build be authorized separately? Yes: "Gate 2 Foundation (F0)"
**Proposed scope (all independent of the open dependencies):**
- A new folder for Desktop 2.0 (name proposed: `apps/desktop2027`) on a branch and a **draft PR that is never merged to main**.
- Phase 1 of C9: the token package, fonts (already self-hosted), the formatting library and the icon set, with the C-29 and DEC-1 outcomes applied once ruled.
- The component library, the shell and Home on **simulated data only**, the feedback button, and the regression suite.
- The private-host build and the preview-deploy script, written but **not run** until you authorize the hosting step.

**Hard boundaries:** no worker change, no database access, no sign-in, no Mobile 2.0 file touched, no shared canon or rules file edited, no production read or write, no deployment.

**What waits, and why:**
| Waits for | Items |
|---|---|
| Authentication review (LB-01) | Real sign-in, owner identity, commissioner verification |
| Server enforcement in the test environment | Any transaction (draft, bids, execution) |
| V12 approval | Real franchise artwork |
| Your DEC-1..DEC-4 rulings | Icon set and High Contrast token details (small; the pipeline carries a switch) and the Mobile alignment |
| TEST ENV canon corrections and CQ-1..4 | Rules text and Front Office execution |

## 8. Effort estimate (unvalidated; ±50%)
Assumes AI-assisted building with separate review and your turnaround of about a day per preview. These are working days of build time, not calendar dates.
| Item | Estimate |
|---|---|
| M0 Foundation, including private hosting | 4 to 6 days |
| M1 Shell + Home | 5 to 8 |
| M2 Front Office (read-only and simulated flows) | 6 to 9 |
| M3 Players | 5 to 7 |
| M4 Statistics | 6 to 10 |
| M5 Market (views only) | 5 to 8 |
| M6 Game Day | 4 to 7 |
| Regression and acceptance reviews | about 20% on top of each |
| Gates (authentication, transactions, commissioner, artwork) | Not estimated: they depend on TEST ENV and V12 timing |
The first usable site is about a week after M0 is authorized; the seven early areas are roughly 6 to 9 weeks end to end. **That total is a judgment, not a measurement.** I'd re-estimate after M0 with real velocity.

## 9. Remaining Gate 1C and V12 items
- **Gate 1C validation left:** your VoiceOver, iPhone Safari and Safari zoom passes (use the private claude.ai page now), the sticky-header call, and the C-29 / DEC rulings. Hosting (option A) also closes TE-27, the private phone-openable host Gate 1C lacks.
- **V12:** not approved. ChatGPT is producing first-pass artwork from the sanitized package. My part is import, checks (hash, contrast, 20 px, color distance, matchup, export), manifest integrity and integration. The earliest V12 review follows your review and owner approval; **Gate 1C closes only after V12**. The foundation build does not wait on it.

## 10. Authorization requests (each separate; none is given)
| # | Ask | Scope | Recommendation |
|---|---|---|---|
| **A1** | Authorize **F0 Foundation** (section 7) | Code on a branch, draft PR, simulated data, no deploy | **Yes** |
| **A2** | Authorize the **private host** (Cloudflare Pages + Access, option A) and the first deploy of M0 | Account change; one project; no production data | **Yes, after A1** |
| **A3** | Per-milestone preview go | Each milestone link to your phone | Per milestone |
| **A4** | **T1 read opt-in**, per route | Production worker GETs or snapshots, measured | Snapshots first; routes one by one |
| **A5** | Feedback route on the test worker | A small write route on `ups-test` | Later, with its own go |
| **A6** | Independent acceptance reviews, including ChatGPT summaries | Per milestone | **Yes** |
| **A7** | Gates (authentication, transactions, commissioner tools, artwork) | As C9 | Not requested now |

## 11. Risks
- **Scope drift:** a "foundation" can quietly grow; the boundaries in section 7 are the control, and each milestone is reviewed against its rows.
- **Metered D1 reads** from the Statistics area; measured and precomputed first, and no scans of history.
- **Two copies of shared engines** (eligibility, contract, cap) drifting from Mobile; the plan uses one shared copy per C7 and the Mobile workstream's approval.
- **Private hosting depends on an account change** I haven't verified; option C covers the manual passes meanwhile.

**Decision needed:** one choice: **authorize A1 now (recommended), with A2 to follow once you've seen the foundation plan accepted.**

## 12. Ruling recorded: Gate 2 A1 (Keith, 2026-12-20)
**A1 is approved as a limited authorization. It does not declare Gate 1C closed, and V12 approval is still mandatory before Gate 1C closure.**

| Authorized now | Separately authorized later (not given) |
|---|---|
| Isolated F0 foundation on a draft branch: reusable architecture, shared design system, tokens, self-hosted fonts, formatting, shared components, navigation, themes, shell, Home, simulated data and test states, user feedback, automated regression | Private hosting (A2) and deployment to the test site |
| Verification that branch commits, draft PRs and workflows cannot trigger a production deployment | Additional implementation milestones |
| Preparation of the A2 hosting proposal, including whether routine simulated updates can be authorized collectively | Actual data access, authentication, test transactions, commissioner operations, production release |
| Private import and validation of the returned franchise identity artwork; private review screens for Desktop and Mobile | Any Mobile 2.0 modification, merge or deployment |
| Preparation of the branding-workstream requirements (creative generation stays with ChatGPT) | |

Conditions: build real reusable code, not a prototype; keep previously approved functionality and design; reuse shared logic (no competing engines); keep Simulated, Verified read-only and Authorized test-transaction data distinct; measure velocity in F0 and re-estimate; escalate architectural conflicts; do not redesign or replace artwork (report concerns and recommended corrections); preserve owner approvals, artwork authority and publishing safeguards. **No production change, live transaction, Mobile 2.0 modification, merge or deployment is authorized.**

Next deliverable: the first working foundation build with acceptance results, the A2 private-hosting proposal, and progress on the integrated franchise identity review.

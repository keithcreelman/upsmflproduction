# R11 · Utility pages and commissioner workspace: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, prepared 2026-12-18. **This package approves nothing.** No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

**Process:** decisions are ruled **one at a time, in order** (UT1 → UT11). Each is answered "Fully approve", "Partially approve" (with comments), "Discuss further", or "Defer / parking lot". ChatGPT's assessment is reconciled whenever Keith supplies it.

**Sources:**
- [Area review 10](../area_reviews/10_utility_commissioner_onboarding.md), the first pass.
- Document 2 §10–§11, Document 5 and Document 6 (D1–D5).
- R01 §17–§18 (capabilities #6, #7, #12, #13 and #14; N6, N7, N9, N10, N11).
- [P4 · UPS Bot investigation](P4_ups_bot_investigation.md).
- Register items P7, P8, P12, P30 and P42.
- Items routed here from R03, R04, R06, R08, R09 and R10.

**Today, on `main`** (checked 2026-12-18):
- **Commissioner page:** `site/commish/commish_settings.html` has nine tools: Health, MFL Settings, Auction War Room, Update League Calendar, Discord Routing, Missed Nominations, Rule Proposals, Kill Switches and Contract Revert.
- **Trade review:** `site/commish/trade_review_queue.html`.
- **Header items:** the "Become Commish / Become Owner" toggle, the Lite Mode toggle and the app-view beacon.
- **Options widget:** `site/ups_options_widget.js` (theme, countdown, and bug report with attachments).
- **Issue report:** `site/ups_issue_report.html`.
- **Dormant pages:** MCM (`site/hpm-mcm.html`, `site/mcm/`) and cameos (`site/cameos/`).
- **Not on desktop:** a rules page, a settings page or a search page.
- **Mobile 2.0:** the rulebook (`site/m/views/rules.js`), player search, and commissioner links in `site/m/app.js`. Mobile 2.0 has no settings or notification view.

## 0. Settled: preserved, not reopened
| Source | Settled |
|---|---|
| R01 §18 | The utility bar (Search, Needs You, Calendar, Rules & Help, UPS Center, account menu); Classic MFL in the account menu and footer |
| R01 N7 | A dedicated commissioner entry plus contextual shortcuts, with verified authorization and an audit trail |
| R01 N10 | Transition program: "Where did everything go?", MFL-term search, **no intrusive tours**, the existing bug report as the feedback channel, a pilot that includes a Lite Mode owner, privacy-conscious measurement, explore the UPS Bot |
| R01 N6, N9, N11 | One deadline source; themes, density and saved views are remembered; terminology shared with Mobile 2.0 |
| Doc6 D1, D2, D3 | A standalone site, with an authentication review before any build; the Classic link turns Lite Mode on; direct execution (R03-1) |
| R07 / P10 | Facts yes, management advice no |
| R08 AU8 | A complete auction commissioner workspace, required for the full launch |
| R09 RD2 | The Rookie Draft Commissioner Console, mandatory at launch |
| R10 LG9 | The league-wide calendar feed. R11 covers only its personalization and placement |
| R10 LG5 | Owner-centric historical identity; the existing owner-name rules apply |

## 1. Decision inventory
| # | Decision | Type | Recommendation (short) |
|---|---|---|---|
| **UT1** | Rules & Help | Design | A searchable rulebook reusing the Mobile 2.0 rules data, one rule per answer with its section. **Last-changed date shown where it's known, "date not recorded" otherwise.** Also: "Where did everything go?", one how-to per owner journey, a glossary, and a read-only mirror of the rule proposals |
| UT2 | Settings › Notifications | Design | On-site notifications at launch, plus the Discord DMs that exist today, kept and made configurable (#6 lineup DM, #7 on-the-clock DM, auction notices AU6). A Discord digest later. Facts only (P10) |
| UT3 | Settings › Appearance, Saved views, Accessibility | Design | Light, Dark and High Contrast; Comfortable or Compact; saved views; reduce motion; larger text. **Remembered across seasons.** High Contrast waits for R12 |
| UT4 | First visit | Design | One welcome screen, with no tour. Document 5 §4's five-step tour is retired so it matches N10 |
| UT5 | Commissioner workspace map | Design | Every current tool maps to one tab (AR10 §5), plus an Overview. The seasonal consoles (RD2, AU8) open from here. **Requests** is restated under direct execution as exceptions and repairs only. A list of command-line operations that need screens is assembled |
| UT6 | Commissioner landing | Design | Keep Home, with a commissioner section. The Overview is one click away |
| UT7 | "Become Commish" (#12) | Design | Moves into the commissioner entry, shown only to verified commissioners. It depends on the authentication review (D1) and on P42 |
| UT8 | The four discretionary widgets (#13) | Design (one ruling each) | **Bug report:** kept as the N10 feedback channel. **Options widget:** retired once each of its functions has its approved home. **MCM:** retire, or keep dormant. **Cameos:** retire. Each is a separate yes or no |
| UT9 | Page-view measurement (#14, P8) | Requirement + privacy | Approve the requirement only: aggregate counts per page or journey step per day; no franchise, device or session IDs; commissioner-only; a small write budget. The old per-franchise rows and the old header snippet get a separate decision. The method goes to TEST ENV |
| UT10 | UPS Bot (P4, corrected by [P4a](P4a_ai_workstream_integration.md)) | Design direction | **Restated 2026-12-18:** Desktop 2.0 builds no assistant of its own. A (search, inline reasons, rules search) is Desktop 2.0's deterministic baseline. B ("ask about the rules", cited) and C (live data) are surfaces of the existing shared AI core (Commissioner Desk, draft #1478), owned by the AI workstream, not an extension of the Discord explainer. Commissioner questions are the Desk's scope, hosted in the Commissioner workspace (UT5). **No transactions in any option.** Open for UT10: signed-out access, website vs Discord order for the owner surface, owner-surface spend ceiling; the advice-vs-facts conflict (P4a §7 #4) is routed to the AI workstream |
| UT11 | Search, account menu and personal calendar feed | Design | Search across franchises, players, features and MFL terms. The account menu holds sign-in, Classic MFL and Lite Mode. Personal calendar feeds wait for authentication (LG9 and P7). Public-access boundaries follow P12 |

**Not raised (with reasons):**
- **Franchise Appearance (D4, D5)** stays parked until D4 and D5 are taken. D5, on names and people in franchise art on public pages, is also the publication rule that R10's LG5 identity ruling depends on (R10 §5).
- **R12 Themes** (the High Contrast pass) is a separate area.
- **Authentication and write-path security** go to TEST ENV, not here.

## 2. Next
UT1 is presented first, in full, once Keith opens R11.

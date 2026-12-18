# R11 · Utility pages and commissioner workspace: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, prepared 2026-12-18. **Ruled 2026-12-18 (§3): UT1–UT9 and UT11 approved; UT10 pending reconciliation with the AI workstream ([P4a](P4a_ai_workstream_integration.md)).** §1 is the original inventory, superseded where §3 differs. **These are design approvals only.** No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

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

## 2. Next (superseded by §3)
UT1 was presented first. All rulings arrived together on 2026-12-18.

## 3. Rulings (Keith, 2026-12-18)
| # | Ruling | Recorded detail |
|---|---|---|
| UT1 Rules & Help | **Fully approved** | Searchable rulebook; owner how-to guides; glossary; transition guide; read-only rule proposals. Common questions, MFL terminology, contextual explanations of prohibited actions. **Official rules, historical versions, proposed amendments and explanatory guidance are visibly distinct.** One authoritative rules source |
| UT2 Notifications | **Fully approved** | Unified website notifications; existing Discord functionality preserved. Preferences for required actions, transactions, draft activity, player news, league activity and editorial publications. Immediate kept apart from optional digests; no duplicate messages; private information protected. **Required obligations stay in Needs You regardless of preferences.** Facts yes, prescriptive advice no |
| UT3 Appearance, saved views, accessibility | **Fully approved, with a limit** | **Exactly three themes: Dark, Light and High Contrast. No further themes.** Comfortable and Compact; larger text; reduced motion; saved views; remembered preferences; reset to default. Theme verification belongs to R12 |
| UT4 First visit | **Fully approved** | One dismissible welcome screen, no mandatory tour. Optional contextual walkthroughs, accessible transition guides, Classic MFL and Lite Mode access, the existing feedback mechanism. A Lite Mode owner in the pre-launch pilot |
| UT5 Commissioner workspace | **Fully approved** | Eight sections: Overview; League administration; Transactions and repairs; Seasonal events; Rules and compliance; Communications; System health; Audit history. **All current commissioner capabilities preserved.** Recurring command-line and manual operations inventoried for possible screens. **Under direct execution, routine owner contract actions never become approval requests;** exception and repair functions stay. Verified permissions, explicit administrative context, transaction safeguards, recorded reasons for overrides |
| UT6 + UT7 Landing and seamless access | **Fully approved (Keith's revised direction)** | The commissioner reaches the commissioner workspace **while signed in as his own franchise, without a manual "Become Commish"**. Commissioner authorization verified independently; owner and administrative permissions kept separate; commissioner actions identified and audited; confirmation for sensitive operations; owner-privacy restrictions kept; direct access to the Overview and contextual shortcuts. Authentication and upstream MFL dependencies go through TEST ENV. **A design requirement, not authorization to bypass MFL security or weaken authentication** |
| UT8-A Bug report | **Retain as is** | The existing simple form, a discreet entry under Rules & Help, optional screenshots, the existing feedback process. **No ticketing system or admin dashboard** |
| UT8-B Options widget | **Retirement approved** | Only after theme selection, countdowns and the bug-report link work in their approved homes. Production retirement needs separate release approval |
| UT8-C Man Crush Monday | **Deferred; preserved dormant** | A separate future review (P56): reconstruct the 2014 feature, its workload, and how automation could recreate something similar without substantial commissioner effort. No workstream, no implementation now |
| UT8-D Video cameos | **Standalone retirement approved; content preserved** | Future personalized video may appear inside editorial or seasonal-event experiences |
| UT9 Usage measurement | **Requirement approved, subject to TEST ENV assessment** | Lightweight aggregate measurement for pages, features and journeys. **No owner-level browsing histories, franchise, device or session identifiers, or private management activity.** Page views kept apart from unique users; what is measured is explained; within a database-write budget. Existing tracking records and the legacy counter need separate assessment and authorization |
| UT10 UPS Bot | **Pending** | Reconciliation with the existing AI workstream is returned in [P4a](P4a_ai_workstream_integration.md). Search, rules and contextual help (A) stay approved through UT1, UT11 and N10. **The expanded AI assistant is not approved** |
| UT11 Search, account menu, calendar feeds | **Fully approved** | Global search across players, franchises, **authorized** owner information, rules, reports, website features and MFL terms. Results respect permissions and link straight to the workspace. Account menu: settings, franchise access, verified commissioner access, Classic MFL, Lite Mode, authentication controls. **Personal calendar subscriptions** need verified authentication, revocable access and privacy protections. The league-wide feed stays approved |

**Superseded recommendations:**
- **UT1:** the "last-changed date" recommendation is absorbed into the rule that versions are distinct. A historical version shows its dates where known; it never invents a date (#1487).
- **UT6/UT7:** my "keep Home, Overview one click away" and "Become Commish inside the commissioner entry" are replaced by seamless access.
- **UT8-C:** my "retire or keep dormant" is resolved as dormant, with a review.

## 4. Cross-check: contradictions and overlaps (reported, not auto-accepted)
| # | Item | Finding | Handling |
|---|---|---|---|
| 1 | UT6/UT7 vs today's identity model | Today commissioner abilities exist only as franchise 0000, reached by a real MFL identity switch (2026-06-20 design, at Keith's request that it change MFL abilities, not just the view). Seamless access means UPS must verify commissioner authority **and** carry out commissioner-level upstream operations while the browser is signed in as an owner franchise | **Material dependency, not a contradiction.** TEST ENV assesses how this is possible without weakening MFL security. If it is not possible for some operations, the fallback comes back to Keith. No fallback is silently introduced, and the existing switch is not removed until the replacement is proven |
| 2 | UT3 vs live Mobile 2.0 | Mobile 2.0 offers "Match my phone", Light, Dark and High contrast, plus a "Vibrant / Plain" position-color choice | "Match my device" selects Light or Dark and is not a fourth theme. Vibrant/Plain is a palette option, not a theme. Both go to R12 as one question (R12-T2); Mobile 2.0 is preserved either way (LG10) |
| 3 | UT3 vs the Identity Project (#1761) | Franchise colors and league branding must render inside the three themes, never as extra themes | Recorded as an R12 rule; Identity Studio is told |
| 4 | UT8-A vs #1466 / #1473 | Owner bug-report planning includes private storage and an in-app sheet | Reuse is fine; **no ticketing system or admin dashboard** is carried into Desktop 2.0 from that planning |
| 5 | UT9 vs today's app-view beacon | Today's header beacon and its stored rows predate the privacy rule | Not changed by this ruling; separate assessment and go (TEST ENV) |
| 6 | UT1 historical versions | Dated rule versions exist only for some seasons (#1487) | Historical versions show "date not recorded" where unknown; nothing inferred |
| 7 | UT11 "authorized owner information" | Depends on the R10 display rule and P54 | Search shows owner display names only to signed-in members, and only approved ones |
| 8 | UT5 commissioner capabilities vs the AI Desk | The Commissioner Desk (#1478, dark) would sit in this workspace | Placement only; enabling it stays with the AI workstream (P4a) |
| 9 | UT2 vs Discord notices | Existing Discord DMs and posts continue; the website adds its own | Duplicate suppression is an acceptance item (P55 B4). Routing ownership stays with the existing Discord flows |

## 5. Capability reconciliation (Gate 1A, today's Desktop, Mobile 2.0)
| Capability (Gate 1A ref) | Today on Desktop | Mobile 2.0 | Desktop 2.0 home | Status |
|---|---|---|---|---|
| Rulebook (#6) | None on desktop (canon only) | Rules tab (`rules_data.js`) | Rules & Help (UT1) | Kept, same data |
| Notifications (#7) | Discord DMs and posts only | None | Settings › Notifications (UT2) | New, Discord preserved |
| Theme | Options widget, Light/Dark, resets each season | System, Light, Dark, High contrast; Vibrant/Plain | Settings › Appearance (UT3), R12 | Kept, remembered |
| Countdowns | Options widget | Home | Needs You, Calendar | Moved, then widget retired (UT8-B) |
| Bug report (#13) | Options widget, issue report page | — | Rules & Help (UT8-A) | Kept as is |
| MCM, cameos (#13) | Dormant pages | — | None | MCM dormant (P56); cameos standalone retired, content kept |
| Become Commish (#12) | Header toggle | Commissioner links | Seamless verified access (UT6/7) | Replaced only after it's proven |
| Commissioner tools (9 tools, trade review queue) | Commish Settings | Links | Commissioner workspace, 8 sections (UT5) | All preserved |
| Usage counts (#14) | App-view beacon | — | Aggregate measurement (UT9) | Pending TEST ENV |
| Search | None | Player search | Global search (UT11) | New |
| Calendar feeds | None | — | League feed (LG9); personal feeds gated (UT11) | League feed approved |
| First visit | None | — | Welcome screen (UT4) | New |
| UPS Bot | Discord only | — | UT10 pending (P4a) | Not approved |

**Nothing is retired without its gate (§7).**

## 6. P55 · Utility and commissioner launch acceptance checklist
Classes: **M** = must pass before launch; **G** = gated on a named dependency; **E** = staged enhancement; **I** = information (owner notices).

| Group | # | Item | Class |
|---|---|---|---|
| A Rules & Help | A1 | Search returns rule text with its section and citation from the one rules source | M |
| | A2 | Official, historical, proposed and guidance labels are visually distinct, and a proposal is never shown as a rule | M |
| | A3 | Glossary and MFL-term search find "Where did everything go?" entries | M |
| | A4 | A blocked action explains why, using the server's own reason | G (server-side reasons) |
| | A5 | Historical versions show dates only where recorded | G (#1487) |
| B Notifications | B1 | Each category can be set separately; immediate kept apart from digest | M |
| | B2 | Needs You shows every obligation even with every notification off | M |
| | B3 | Discord notices behave exactly as today unless the owner changes a preference | M |
| | B4 | One event produces no duplicate message across the site and Discord | M |
| | B5 | No notification contains another owner's private data or advice | M |
| C Appearance | C1 | Exactly three themes; each surface complete in each (R12) | M |
| | C2 | Comfortable/Compact, larger text, reduced motion, saved views, reset to default | M |
| | C3 | Preferences remembered across seasons and visits | M |
| D First visit | D1 | One dismissible welcome; never shown again once dismissed; no forced tour | M |
| | D2 | Classic MFL and Lite Mode reachable from the welcome and the account menu | M |
| | D3 | Pilot includes a Lite Mode owner | M |
| E Commissioner | E1 | Eight sections; every current tool mapped, none lost | M |
| | E2 | Routine owner contract actions never create approval requests | M |
| | E3 | Overrides require a recorded reason; every commissioner action is audited | M |
| | E4 | Sensitive operations confirm; owner and commissioner permissions never mix | M |
| | E5 | Seamless commissioner access while signed in as an owner franchise | G (TEST ENV authentication review) |
| | E6 | Command-line operations inventory delivered; screens staged | E |
| F Widgets | F1 | Bug report reachable under Rules & Help with screenshots | M |
| | F2 | Options widget retired only after F1, C1 and countdowns are confirmed in their homes, with a release go | G |
| | F3 | MCM stays dormant and untouched; cameo content preserved | M |
| G Measurement | G1 | Aggregate counts only; no franchise, device or session identifiers or browsing histories | G (TEST ENV) |
| | G2 | Page views and unique users distinguished; an explanation page exists | G |
| | G3 | Database writes stay within the approved budget (measured) | G |
| H Search and account | H1 | Search covers players, franchises, rules, reports, features and MFL terms; results respect permissions | M |
| | H2 | Owner names appear only to signed-in members and only as approved display names | G (P54) |
| | H3 | Personal calendar feeds gated by verified sign-in; revocable | G (authentication) |
| I Owner notices | I1 | Owners are told where each old item moved and that Classic MFL stays | I |

## 7. Dependencies, staged enhancements and retirement gates
- **Dependencies:**
  - the TEST ENV authentication review (E5, H3, the personal feeds);
  - the UT9 method and write budget;
  - server-side eligibility reasons (A4);
  - #1487 (A5);
  - P54 (H2);
  - R12 (C1);
  - the AI workstream for UT10 (P4a).
- **Staged:**
  - screens for command-line operations (E6);
  - digests (B1 later phase);
  - optional walkthroughs;
  - MCM revival (P56);
  - personalized video inside editorial or seasonal events.
- **Retirement gates:**
  - **Options widget:** F1, C1 and countdowns are proven in their homes, then a separate release go.
  - **Become Commish toggle:** seamless access is proven (E5), then a release go.
  - **Legacy usage counter and stored rows:** a separate assessment and authorization.
  - **Cameo standalone page:** content preserved first.

## 8. Routed to TEST ENV (public summary only)
- Seamless commissioner access (UT6/UT7): authentication and upstream MFL dependencies.
- Usage measurement method, privacy and write budget (UT9), plus the legacy counter assessment.
- Personal calendar feed authentication (UT11).
- Notification delivery and duplicate suppression with existing Discord flows (UT2).
- The Options widget and toggle retirement gates (release approvals).

## 9. Status
R11 is **ruled except UT10**. UT10's findings are returned in P4a; its final ruling waits for Keith's and ChatGPT's review. R12 Themes is prepared in parallel ([R12](R12_themes_package.md)).


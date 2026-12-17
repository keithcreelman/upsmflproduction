# Approval register · UPS Desktop 2.0

The single record of what Keith has approved, what needs refinement, and what is undecided. Updated after every review session. A design approval never approves a financial, roster or contract rule.

**Statuses:**
- **Approved:** Keith approved this scope, on this date.
- **Refine:** direction accepted, with changes required.
- **Undecided:** not yet reviewed, or a decision is open.
- **Not authorized:** must not start.

## Gates

| Item | Status | Date | Note |
|---|---|---|---|
| Gate 1A · product discovery | **Approved** | 2026-12-15 | `docs/ups3/gate1a/` |
| Prime Time visual identity | **Refine** | 2026-12-15 | Retained as the working foundation. No third wholesale redesign. |
| Gate 1B · visual direction | **Undecided** | — | Under review, area by area. Gate 1B package: draft PR #1754 (not to be merged yet). |
| Gate 1B · product map and page specifications | **Refine** | 2026-12-16 | Nine destinations and the information hierarchy agreed in general. Treated as a working product definition, refined in the area reviews. |
| Gate 1B · component and visualization audit | **Refine** | 2026-12-16 | Basis for targeted refinements. Its rules are principles, not hard limits; no bland over-correction. |
| Gate 1C · design system and prototype | **Not authorized** | — | — |
| Gate 2 · build | **Not authorized** | — | — |
| Production changes or deployments | **Not authorized** | — | — |

## Elements retained by Keith (2026-12-15)

| Element | Status |
|---|---|
| Nine primary destinations, with the names Front Office and Game Day | Approved as the working baseline |
| Rookie Draft and Free Agent Auction as top-level destinations | Approved as the working baseline |
| Season-aware Home; lifecycle strip (may be compact) | Retained |
| Mobile 2.0 colors and condensed type; franchise identities; headshots | Retained |
| Multiyear contracts shown beside production | Retained |
| Multi-opponent Game Day; IDP, K and P treated as first-class positions | Retained |
| Bijan player-page direction; playoff Home with matchup and draft-pick implications | Retained |
| Hard-coded logo crops and derived palettes | **Not retained.** Replaced by Franchise Appearance settings (requirement only). |

## Design principles as ruled (Keith, 2026-12-16)

| Principle | Ruling |
|---|---|
| One primary purpose per page; advanced detail progressively disclosed | Agreed, but owners must not have to go elsewhere for every basic question |
| Useful summary vs duplication | Home may carry a concise standings snapshot, cap summary or matchup preview without reproducing the League, Front Office or Game Day workspace |
| One lead element | A design principle, not an inflexible restriction |
| Repeated information | Acceptable when it gives useful context; remove unnecessary duplication rather than enforce a one-location rule |
| Prime Time treatments to keep | Player profile; franchise-specific matchup presentation |
| Themes | Light, Dark and High Contrast must each be a properly designed experience |
| Classic MFL | Straightforward access to genuine factory MFL is preserved; owners must not feel forced to adopt Desktop 2.0 |
| Navigation structure | Four layers (utility bar, primary navigation, page tabs, footer) and the nine destinations accepted as the working baseline. Same structure all year; the season changes what is prominent, not where things are. Header stays compact: no crowding with badges, icons, slogans or repeated labels |
| UPS Center and UPS Wire | Utility bar, Home and footer accepted as the working direction, but they must not feel like minor external links. Home gets an editorial placement for current coverage (reviewed with Home) |
| Seasonal cues | Kept, used sparingly: only when they convey useful information (Rookie Draft: Live or On the Clock; Free Agent Auction: Open or Live; Market: an important active window if warranted). No countdowns or year-round badges on navigation items |
| Discoverability | Search with MFL terms, "Where did everything go?", contextual help, familiar terms, direct links to common tasks, optional first-use guidance (never an intrusive tutorial at each sign-in). "Two clicks" is a guide, not a restriction; success is measured on real owner workflows |
| League branding | The league is **UPS**: never expanded into another name. Product names: UPS Desktop 2.0, UPS Mobile 2.0, UPS Center, UPS Wire. The slogan "What can Brown do for you?" is used selectively (welcome screen, league information, occasional editorial or special events), never on every page |
| League logo and franchise identities | **Separate workstream** (UPS Identity & Design Studio, 2026-12-16): discovery and future planning only, never a dependency for Desktop 2.0. Desktop 2.0 keeps the placeholder league mark and existing franchise art and is not redesigned around any proposed logo. The AI Design Studio is not implemented. **No logo approved.** A league-level asset controlled by the commissioner, separate from Franchise Appearance. Brown and gold evaluated as accents only; the Mobile 2.0-derived visual identity remains the foundation |

## How each area is reviewed (Keith, 2026-12-16)

The Gate 1B documents are reference material, not something presented back. Each area review is **one concise package** covering:

1. What the page is supposed to accomplish.
2. Its proposed navigation and tabs.
3. What owners see by default.
4. What is available through deeper exploration.
5. What existing functionality is preserved.
6. What is new.
7. A visual study.
8. One representative owner workflow.
9. Significant dependencies or unresolved decisions.
10. The recommendation, and the specific feedback needed from Keith.

Technical evidence stays available as supporting material. Area packages live in [`area_reviews/`](area_reviews/); visual studies stay private.

**Independent challenge (Keith, 2026-12-16, second review).** ChatGPT reviews each package independently. Each package then records this session's response to that review:
- what it agrees with and what it disagrees with;
- unnecessary complexity;
- existing functionality that already solves the problem;
- better alternatives;
- technical or data limits;
- decisions that need Keith.

Suggestions are not turned into requirements automatically. Keith decides.

## Product areas (reviewed one at a time, in this order)

The first pass is complete as of 2026-12-17. The consolidated inventory and the formal review agenda are in [Document 10](10_FIRST_PASS_INVENTORY_AND_REVIEW_AGENDA.md).

| # | Area | Purpose agreed | Specification | Design | Workflow demonstrated | Status |
|---|---|---|---|---|---|---|
| 0 | Navigation and site structure | Agreed 2026-12-16 | Document 1, [area review 00](area_reviews/00_navigation_and_site_structure.md) | Private study, 2026-12-16 | Finding a familiar MFL page | **Approved as the working baseline** (2026-12-16), refined in each page review |
| 1 | Home | [Area review 01](area_reviews/01_home.md), with the review response in §11 | Document 2 §1 | Private study, 2026-12-16, plus four screenshots for independent visual review | Sunday-morning in-season check | **Conceptual structure accepted for continued refinement (2026-12-16); editorial lead rule settled. Independent visual review 2026-12-16: overcorrected, so **targeted visual refinement required** (spotlight, editorial, matchup identity, pulse detail; see §13); final visual approval pending** |
| 2 | Front Office | [Area review 02](area_reviews/02_front_office.md), with the review response in §12 | Document 2 §2 | Private focused study, 2026-12-16 (six frames, Dark and Light) | Extension (J3) | **Roster design and functional structure accepted as the working visual foundation (2026-12-16 visual review). Corrections required: contract-preview season and years, subtotal reconciliation, all groups expanded, slide-over usability, Light gold contrast (§13)** |
| 3 | Game Day | [Area review 03](area_reviews/03_game_day.md) | Document 2 §3 | Canvas boards v2 (Dark, Light, High Contrast); focused study to follow | Lineup (J1), Sunday scores (J2) | **Under visual review.** Working direction 2026-12-16: inline lineup editing on My Matchups (one editor shared with the Lineup tab); taxi tab replaced by Front Office's promotion sheet opened in context. Owner score shown once (revises Document 2 §3); My Matchups stays default in playoffs . **Functional direction accepted 2026-12-16** (Option B, playoff default, shared editor, contextual promotion, scoreboard + By game, compact ticker); final visual pending the refinement cycle (03 §12) |
| 4 | Players | [Area review 04](area_reviews/04_players.md) | Document 2 §4 | Studies 3, R1B; study after §3 ruling | Find a player, compare, shortlist | **Architecture and functional visual direction accepted 2026-12-16**, subject to the refinements in §8 (Performance tab, ranks, contract labels, Compare, watchlist). Games-played investigation approved and running separately |
| 5 | Market | [Area review 06](area_reviews/06_market.md) | Document 2 §5 | Private study, 2026-12-16 (seven frames, revised); V2 accepted as a working foundation, refinements recorded (06 §7) | Bids (J7), trade (J9) | **Architecture accepted as a working foundation (2026-12-16).** Product direction: native desktop bids and first-come adds (read-only panel kept until backend validations and approvals); one trade engine; planning while closed (working preference). Area review 06 §6 |
| 6 | Rookie Draft | [Area review 08](area_reviews/08_seasonal_events.md) §5 | Document 2 §6 | Studies 6A–C, R3; focused study to follow | J11 | **First pass done** (study v1 2026-12-16; Round 6 K/P confirmed; three-experience requirements and hub reconciliation recorded, 08 §13–14) |
| 7 | Free Agent Auction (with the Expired Rookie Auction as a mode) | [Area review 08](area_reviews/08_seasonal_events.md) §3–4 | Document 2 §7 | Studies 5A–C, R2; focused study to follow | J10 | **First pass done** (FAA study v1; Conflicts 1–4 resolved; refinements recorded 08 §9–10). **ERA accepted as a working foundation** (08 §11–12) |
| 8 | Statistics | [Area review 05](area_reviews/05_statistics.md) | Document 2 §8 | Private study, 2026-12-16 (twelve frames, Dark and Light) | Research a question; compare | **Working foundation accepted 2026-12-16** (V2 visual direction accepted the same day; Movers lenses added, 05 §11), with refinements (05 §8): exact-value ranks, UPS regular season default, visible benchmark, research journeys on one table, precise money measures, participation states. Open: games-played ruling (PR #1755), source provenance (#1757) |
| 9 | League | [Area review 09](area_reviews/09_league.md) | Document 2 §9 | League and Utility study v1 (private, 2026-12-17) | J12 | **First pass done 2026-12-17** |
| 10 | Utility, settings, commissioner, onboarding | [Area review 10](area_reviews/10_utility_commissioner_onboarding.md) | Document 2 §10, Document 5 | League and Utility study v1, frames 4–5 | J13–J15 | **First pass done 2026-12-17** |
| 11 | Franchise Appearance | [Area review 10](area_reviews/10_utility_commissioner_onboarding.md) §6 | Document 2 §11 | — | J14 | Requirement only, by design until D4 and D5 |
| 12 | Themes: Light, Dark, High Contrast | — | Document 1 §2 | Study R6 | — | Undecided |

## Decisions (Document 6), taken one at a time in this order

| # | Decision | Recommendation | Status |
|---|---|---|---|
| D1 | Where Desktop 2.0 lives; owner and commissioner sign-in | Its own site, sharing Mobile 2.0's sign-in | **Approved 2026-12-16, architectural direction only.** Standalone UPS site sharing authentication, services, rules and data with Mobile 2.0; today's desktop runs until Desktop 2.0 passes testing and owner review. **Not approved:** implementing the existing sign-in drafts, any authentication build, any deployment. A separate authentication review (11 topics, Document 6 D1) comes first |
| D2 | What "Classic MFL" opens | Link turns Lite Mode on (transition) | **Option A approved 2026-12-16 as the transition direction** (product direction only; no MFL header change or deploy). Transition mechanics to be verified, not assumed. Option B (factory-default MFL after retirement) is a future decision |
| D3 | Which contract actions apply immediately at launch | Keep today's split; desktop made truthful | **Ruled 2026-12-17 (formal design and launch scope): direct execution of every owner contract action from launch**; all safeguards mandatory; commissioner for genuine exceptions only. Not authorization to implement, merge or deploy. C2 answered by R03-2 (choose, then lock). C1 server-side cap enforcement approved as a direction, and case (a) confirmed, 2026-12-17. Period and canon §6.A1 to reconcile via TEST ENV. Record: R03 §12.1–12.2 |
| D4 | Franchise art and colors authority | Hybrid | Undecided; hybrid is the working direction (owner and commissioner control; MFL art as the start; no conflicting identity; no automatic MFL overwrite) |
| D5 | People and names in franchise art on public pages | Members only | Undecided |
| D6 | Maximum bid reading; IR in the 27 | "After this player", IR excluded (separate rule change) | Undecided. Keith's **preliminary** preference: after-acquisition, IR and taxi per canon. No server or canon change approved |

## Revision 2 regressions to restore in the next refinement (not new builds)

Keith confirmed these must be restored (2026-12-16), including auction nominations and nominations remaining, rookie draft pick ownership, full draft rounds and the applicable rules, actual lineup management, and relevant live scoring and freshness information.

| Area | Restore | Status |
|---|---|---|
| Free Agent Auction | Nominate and nominations left; tabs; contract type; "Just won"; full lists | To restore (confirmed) |
| Rookie Draft | Pick ownership grid; "Your picks"; rounds 3–6 and the applicable rules; taxi spots | To restore (confirmed) |
| Game Day | Lineup editing with bench, status and validity; live scoring and freshness line; Playoffs tab | To restore (confirmed) |
| Home | Correct 2027 cap ($129K, $171K room); no "Extend" on contracts ending in 2026 (tag or auction only) | Open |
| Market | Window state from the server; recent production over games in the window | Open |

## Rule and data items kept separate from design

| Item | Status | Where |
|---|---|---|
| Single-week records (Statistics) | Wrong for WR, K and DB; not shown until corrected | Document 3 §B |
| Maximum bid, $160K vs $161K | Analysis delivered; **no server change** under Desktop 2.0; ruling is D6 (preliminary preference only). Four limits kept distinct (A.10) | Document 6, Appendix A |
| IR in the 27-player count | Undecided (part of D6); canon line 420 says IR does not count, the server counts it | Document 6, Appendix A |
| Replacement-level / scarcity method | Proposal only, not approved; the rank 1 − rank 12 chart is invalid | Document 3 §B |
| xFP values | Not approved for display (only the Over Expectations definition is approved) | — |
| 2027 League Calendar (contract deadline and event dates) | Commissioner configuration needed before any 2027 extension | #1750, draft #1751 |
| Problems found in today's products (cap, week and season, 2027 calendar, contract outcomes, receipts, fail-open checks, tag pricing, authentication, privacy) | Tracked in their own workstreams; **never bundled into a Desktop 2.0 PR** | [Readiness register](08_READINESS_REGISTER.md) |
| Personal names in a public data file | Added to the security and repo-cleanup workstream; detail private | RR-01 |

## Visual review findings retained for the next targeted refinement (2026-12-16)

Recorded from the independent review of the ten exported screens. They come back as one focused revision per area. **They do not hold up Game Day.**

**Home** ([area review 01 §13](area_reviews/01_home.md)):
- personality restored through data, not panels: franchise marks, score bugs per opponent, actual vs projected;
- compact playoff bracket path with Hawktuah Bowl and draft-pick stakes;
- story headlines lead the editorial section, with optional approved art;
- League pulse names the real assets;
- the "Next week" row is removed;
- the "four ending contracts" is withdrawn (Front Office's 18 is correct; 2 are tag candidates).

**Front Office** ([area review 02 §13](area_reviews/02_front_office.md)):
- previews anchored to the action's contract season, showing every affected year (2029 for a 2-year extension);
- an unset deadline is never shown as a date;
- a reconciliation footer (contract salaries − taxi − IR relief + adjustments = cap counted);
- all position groups expanded and remembered;
- photos optional, off by default in the roster;
- slide-over close, Esc, focus and scroll return;
- specific action labels;
- request detail where a receipt never reads as applied;
- Light gold darkened to #875800 (4.42 fails AA).

**Game Day** ([area review 03 §12](area_reviews/03_game_day.md)), retained 2026-12-16:
- one shared calculation for every total;
- lock state derived from kickoff;
- separate Scored, Projected remaining and Projected final columns;
- official vs unsaved lineup labeled;
- per-change swap deadline;
- on-screen sample and replay badges;
- default lineup columns capped at four, with the slot picker as the comparison;
- opponent lineup visibility to verify;
- promotion sheet content;
- postgame substitutions per matchup;
- a sports bracket with a placement strip;
- the scoreboard alignment defect and written-out results;
- character through scoreboard type, marks and margin color.

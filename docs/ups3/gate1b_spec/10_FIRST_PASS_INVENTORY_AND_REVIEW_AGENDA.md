# Document 10 · First-pass coverage inventory and formal review agenda

UPS Desktop 2.0 (#1739). Prepared 2026-12-17, when the first pass was completed. **Design only.** Gate 1B is under review. Gate 1C, Gate 2, implementation, merging and deployment are not authorized. #1754 stays unmerged. Status words: **Accepted** (Keith accepted it as a working foundation or baseline) · **Visuals pending** (the direction is accepted, and a targeted visual refinement is needed before final approval) · **First pass done** (reviewed and recorded, awaiting the formal review) · **Not started**.

Previews are private studies, created as Keith-only artifacts. The links are kept privately, never in GitHub.

## 1. Coverage inventory (every surface in scope)

| # | Surface | Review | Design status | Preview | Open items |
|---|---|---|---|---|---|
| 0 | Navigation and site structure | 00 | **Accepted** (working baseline, 2026-12-16) | Navigation study (private) | Refined in each page review; header stays compact |
| 1 | Home | 01 §11–13 | **Visuals pending** (structure accepted; targeted visual refinement required) | Home study (private) | Spotlight, editorial, matchup identity, pulse detail; 2027 cap figures; no "Extend" on 2026-ending contracts |
| 2 | Front Office | 02 §11–13 | **Visuals pending** (roster accepted as the visual foundation; corrections required) | Front Office study (private) | Contract-preview season and years, subtotal reconciliation, all groups expanded, slide-over usability, Light gold contrast |
| 3 | Game Day | 03 §10–12 | **Visuals pending** (functional direction accepted) | Game Day study (private) | Restore lineup editing, live scoring and freshness, Playoffs tab |
| 4 | Players | 04 §7–8 | **Visuals pending** (architecture and functional direction accepted) | Players study (private) | Performance tab, ranks, contract labels, Compare, watchlist |
| 5 | Statistics | 05 §8, §11 | **Accepted** as the working foundation (V2), refinements recorded | Statistics study (private) | Exact-value ranks, regular-season default, benchmark, money measures; games-played (PR #1755), provenance (#1757) |
| 6 | Market | 06 §6–7 | **Accepted** as a working foundation (V2), refinements recorded | Market study (private) | Server window state; recent production in the window; native bids after backend validation |
| 7 | Injuries, UPS Wire and UPS Center | 07 | **First pass done** (no rename; placed inside other areas, no standalone page) | Shown inside the Home, Players and Game Day studies | Injury impact reporting definitions |
| 8a | Free Agent Auction | 08 §3–4, §9–10 | **First pass done**; refinements recorded, Conflicts 1–4 resolved | Free Agent Auction study v1 (private) | Financial presentation lines; decision-support list; live states; commissioner compliance; D6 |
| 8b | Expired Rookie Auction | 08 §11–12 | **Accepted** as a working foundation | Expired Rookie Auction study v1 (private) | Event identification, pool columns, calendar, results; ERA money/roster checks are a backend dependency |
| 8c | Rookie Draft | 08 §5, §13–14 | **First pass done**; requirements recorded (three experiences, hub reconciliation) | Rookie Draft study v1 (private) | Commissioner console, TV presentation, owner view; board readability; prospect research inventory; cap separation |
| 9 | League | 09 | **First pass done** (2026-12-17) | League and Utility study v1, frames 1–3 (private) | Forecast, franchise naming, transaction coverage |
| 10 | Utility, Settings, onboarding, commissioner workspace | 10 | **First pass done** (2026-12-17) | League and Utility study v1, frames 4–5 (private) | Rules dates, notifications scope, commissioner default |
| 11 | Franchise Appearance | 10 §6; Doc 2 §11 | **Not started** (requirement only, by design until D4 and D5) | — | Identity standards from the UPS Identity Project (#1761) |
| 12 | Themes: Light, Dark, High Contrast | 10 §7 | **Partly**: every study in Dark and Light; High Contrast not started beyond Game Day boards | Gate 1B visual studies (Game Day boards) | High Contrast pass over the accepted foundations |

Every surface in scope has had its first pass. Nothing remains unreviewed. Franchise Appearance stays a requirement by design.

## 2. Deferred refinements (recorded, no new visual revision yet)
- **Targeted refinement cycle** (one cycle, before the formal review of these areas): Home, Front Office and Game Day, including the Revision 2 regressions (Document 7) and the Players §8 refinements.
- Recorded refinements: Statistics §8 and §11, Market §7, Free Agent Auction §10, Expired Rookie Auction §12, Rookie Draft §14.
- High Contrast pass over the accepted foundations.

## 3. Unresolved decisions (Keith; one at a time)
| Decision | Where |
|---|---|
| D3 · Which contract actions apply immediately at launch (preliminary direction recorded) | Document 6 |
| D4 · Franchise art and colors authority (hybrid is the working direction) | Document 6 |
| D5 · People and names in franchise art on public pages | Document 6 |
| D6 · Maximum bid reading; IR in the 27 (preliminary preference only) | Document 6 |
| Rookie Draft: an optional commissioner-only timer? (owner clock and auto-pick stay off without a rule) | 08 §14 |
| League: keep or remove the playoff forecast | 09 §6 |
| League: franchise names by year; transaction contract coverage | 09 §6 |
| Utility: rule change dates; notification scope; commissioner default page | 10 §9 |

## 4. Dependencies (owned elsewhere; not Desktop 2.0 work)
| Dependency | Owner |
|---|---|
| Round 6 canon correction (IDP, kickers and punters), confirmed accurate; applying it is a separate step | Test Env |
| Rookie pick route: on-clock pick check (D5), Round 6 check (offense only; unknown positions fail closed) | Test Env |
| Rookie contract stamping status and repair | Test Env |
| Expired Rookie Auction money and roster checks | Test Env |
| FAA maximum-bid presentation fields (D6) | Test Env (backend) |
| 2027 League Calendar configuration (#1750, #1751) | Commissioner + Test Env |
| Historical playoff seeds (#1329) | Backend |
| Games-played definition (PR #1755), source provenance (#1757), xFP (#1758), Advanced Analytics (#1759) | Their workstreams |
| Franchise visual identity standards (#1761) | UPS Identity Project |
| Hosting and sign-in (D1, architectural direction approved; authentication review first) | Separate review |

## 5. Formal commissioner review agenda

Order: foundations first, then the pages owners use weekly, then seasonal events, then League and utility, then the remaining decisions. **Each step ends in one decision.** A step does not start until its preparation is done.

| Step | Keith reviews | Preparation before the step | The one decision |
|---|---|---|---|
| 1 | Navigation and site structure: final header, nine destinations, utility bar | None | Approve the navigation for Gate 1B (yes / changes) |
| 2 | Home, refined visual (Dark and Light; phone-openable) | Targeted refinement cycle | Approve the Home visual |
| 3 | Front Office, corrected roster and contract previews; extension journey (J3) | Targeted refinement cycle | Approve the Front Office visual |
| 4 | Game Day: lineup editing, live scoring, playoffs | Targeted refinement cycle | Approve the Game Day visual |
| 5 | Players: profile, Compare, watchlist | Players §8 refinements | Approve the Players visual |
| 6 | Statistics V2 with refinements | §8 and §11 refinements; games-played ruling applied | Approve Statistics |
| 7 | Market: bids and trade journeys | §7 refinements | Approve Market |
| 8 | Free Agent Auction and Expired Rookie Auction | §10 and §12 refinements | Approve the auction pages |
| 9 | Rookie Draft: commissioner console, TV presentation, owner room | §14 requirements drawn as a revision | Approve the three-experience draft design |
| 10 | League: standings, franchise page, history, calendar | None beyond study v1 | Keep or remove the playoff forecast |
| 11 | Utility pages and the commissioner workspace | None beyond study v1 | Approve the commissioner workspace mapping |
| 12 | Themes: High Contrast across the accepted foundations | High Contrast pass | Approve the theme set |
| 13 | D3 · contract actions at launch | Document 6 summary refreshed | D3 |
| 14 | D4 · franchise art authority | Identity Project input | D4 |
| 15 | D5 · people and names on public pages | — | D5 |
| 16 | D6 · maximum bid reading and IR | Appendix A refreshed | D6 |
| 17 | Gate 1B as a whole | All steps above recorded | Approve Gate 1B (Gate 1C still a separate authorization) |

Smaller questions (the remaining rows of §3) are raised inside their area's step only if Keith wants them. Otherwise they keep the recommended default and are recorded.

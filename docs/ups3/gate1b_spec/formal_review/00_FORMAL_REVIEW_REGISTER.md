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
| R01 | Navigation and site architecture | Accepted as the working baseline 2026-12-16 | **N1, N2, N4, N7, N11 APPROVED 2026-12-17** (N1: nine destinations with **Auctions**). **Open:** N3, N5, N6, N8, N9, N10. R01 as a whole is not yet approved | [R01](R01_navigation_package.md) §14–17 |
| R02 | Home | Structure accepted; targeted refinement v2 prepared 2026-12-17 (01 §14) | Not reviewed | To prepare |
| R03 | Front Office | Visual foundation accepted; targeted refinement v2 prepared 2026-12-17 (02 §14) | Not reviewed | To prepare |
| R04 | Game Day | Functional direction accepted; targeted refinement v2 prepared 2026-12-17 (03 §13) | Not reviewed | To prepare |
| R05 | Players | Accepted subject to refinements | Not reviewed | To prepare |
| R06 | Statistics | Accepted as the working foundation (V2) | Not reviewed | To prepare |
| R07 | Market | Accepted as a working foundation (V2) | Not reviewed | To prepare |
| R08 | Free Agent Auction + Expired Rookie Auction | FAA first pass done; ERA accepted as a working foundation | Not reviewed | To prepare |
| R09 | Rookie Draft | First pass done; requirements recorded | Not reviewed | To prepare |
| R10 | League | First pass done | Not reviewed | To prepare |
| R11 | Utility pages and commissioner workspace | First pass done | Not reviewed | To prepare |
| R12 | Themes | Partly (High Contrast not started) | Not reviewed | To prepare |
| R13–R16 | D3, D4, D5, D6 | See Document 6 | Not decided | One at a time |
| R17 | Gate 1B as a whole | — | **Not approved** | Last |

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

## 4a. Formal approvals (2026-12-17)
- **N1:** nine destinations; Free Agent Auction renamed **Auctions** (holds FAA and ERA).
- **N2:** Players and Statistics separate, with shared components.
- **N4:** one view each for draft and auction history, reachable from the event pages and League › History.
- **N7:** a commissioner entry plus contextual tools, with verified authorization.
- **N11:** consistent terminology, data and rules across Desktop and Mobile (not identical layouts).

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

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
| R01 | Navigation and site architecture | Accepted as the working baseline 2026-12-16 | **Not approved.** Package delivered 2026-12-17; questions N1–N11 open | [R01](R01_navigation_package.md) |
| R02 | Home | Structure accepted; visuals pending | Not reviewed | To prepare (after the visual corrections) |
| R03 | Front Office | Visual foundation accepted; corrections pending | Not reviewed | To prepare |
| R04 | Game Day | Functional direction accepted; visuals pending | Not reviewed | To prepare |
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

## 3. Gate 1A → Gate 1B capability cross-check
Being completed on 2026-12-17. Results and any capability without a home are recorded here before R02 starts.

## 4. Settled rulings (never reopened)
- D1 architectural direction only (2026-12-16).
- D2 Option A as the transition direction.
- UPS Center placement (utility bar, Home editorial, footer).
- Sparing season cues.
- Branding: the league is "UPS", no banner, slogan used selectively.
- The four seasonal-event conflicts (area review 08 §12).
- Round 6 eligibility: IDP, kickers and punters; offense ineligible; "IDP" in UPS usage includes K/P (08 §14).
- Commissioner-entered draft picks are deliberate live-draft practice.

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

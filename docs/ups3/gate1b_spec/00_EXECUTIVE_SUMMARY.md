# UPS Desktop 2.0 · Gate 1B specification · Executive summary

Issue #1739. Prepared 2026-12-15. **Proposal for Keith's review.**

**Gates:** Gate 1A approved. Gate 1B under review. Gate 1C, Gate 2, a full prototype and any production change are **not authorized**. Prime Time stays the working visual foundation; there is no third wholesale redesign. The design canvas stays private. Nothing in this package changes a league rule, a cap calculation or a server.

## Status after Keith's review (2026-12-16)

- **D1 approved as architectural direction only:** a standalone UPS website sharing authentication, services, rules and data with Mobile 2.0; today's desktop keeps running until Desktop 2.0 passes testing and owner review. No authentication build or deployment is approved; a separate authentication review comes first ([Document 6, D1](06_DECISIONS.md#d1--where-desktop-20-lives-and-sign-in)).
- The product map and page specifications are a **working product definition**; the component audit is the basis for targeted refinements. Its rules are principles, not hard limits.
- D2 to D6 stay open. Keith's directions on D2, D3, D4 and D6 are recorded beside each decision.
- Problems found in today's products are tracked in the [readiness register](08_READINESS_REGISTER.md), in their own workstreams, never in a Desktop 2.0 PR.
- Reviews now go one area at a time, as one concise package each ([`area_reviews/`](area_reviews/)). First: [navigation and site structure](area_reviews/00_navigation_and_site_structure.md), with decision D2.
- **Later the same day:** D2 Option A approved as the transition direction (product direction only); the navigation structure accepted as the working baseline; seasonal cues kept but sparing; the league is **UPS** (never expanded), with the slogan used selectively ([league branding](09_LEAGUE_BRANDING.md)); a league logo is being explored, none approved. Next area: [Home](area_reviews/01_home.md).
- **Second review the same day:**
  - Home's five-section structure is accepted for continued refinement; final visual approval is pending. The response to ChatGPT's independent review is in area review 01 §11.
  - Branding moves to a separate, non-blocking workstream.
  - Next area: [Front Office](area_reviews/02_front_office.md), with D3, contract execution policy, as a separate decision.
- **Fourth review the same day:**
  - The Home editorial lead rule is settled.
  - The Front Office specification is accepted as the working direction for visual refinement; the focused study is done.
  - D3 has a preliminary direction (extension direct), still subject to evidence and an explicit go.
  - Next area: Game Day.
- **Visual review the same day** (ten screens, reviewed independently):
  - Home needs targeted refinement to restore its sports personality without clutter.
  - Front Office's roster is accepted as the working visual foundation, with corrections.
  - Both are retained for one focused revision each.
  - [Game Day](area_reviews/03_game_day.md) is now in review.
- **Game Day rulings (2026-12-16):**
  - Working direction: inline lineup editing on My Matchups, with one editor shared with the Lineup tab.
  - The taxi tab is replaced by Front Office's promotion sheet, opened in context.
  - Recommended in response:
    - the owner's score shown once;
    - My Matchups stays the default in the playoffs;
    - one scoreboard table carries both head-to-head and All-Play.
  - Game Day remains under visual review.
- **Game Day visual review (2026-12-16):**
  - Functional direction accepted, with Option B (your score once).
  - Refinements are retained for the targeted cycle.
  - [Players](area_reviews/04_players.md) has started with a relationship map. Recommendation: one shared player table and one Compare across Players and Statistics, and one shared profile everywhere.
- **Players architecture accepted (2026-12-16):** Option A.
  - The visual study covers scouting, IDP and specialists, the profile, another team's player, Compare, a tagged watchlist, and Players vs Statistics.
  - A games-played definition question was found (MFL zero rows vs participation) and is recorded as a data discrepancy to investigate.
- **Players visual review (2026-12-16):** functional direction accepted with refinements (area review 04 §8). Games-played investigation approved, running separately.
- **Statistics review opened (2026-12-16):** builds on the existing desktop Stats Workbench; adds Trends, Value, a Performance tab and stated analytical rules (area review 05).
- **Statistics accepted as the working foundation (2026-12-16, second review):** refinements recorded in area review 05 §8; data-source questions tracked in #1757; existing profile defects in #1756.
- **Market review opened (2026-12-16):** inventory, challenges and a four-frame private study in area review 06.
- **Statistics V2 accepted as the working visual foundation (2026-12-16):** Movers lenses (opportunity, waiver, role, contract escalation, final year and auction path) added as saved views (05 §11).
- **Injuries, UPS Wire and UPS Center:** investigation in area review 07 (reuse the shared injury resolver and the Wire index; no new posting paths).
- **Movers accepted as the working functional direction; Market architecture accepted as a working foundation (2026-12-16):** position-specific opportunity, contract reconciliation (0 unresolved of 486), games-played coverage (99.6% agreement; no top-24 change), desktop acquisitions as product direction only (05 §12, 06 §6). UPS Center and UPS Wire keep their names (07 §1).
- **Statistics V4 and Market V2 accepted as working foundations (2026-12-16):** refinements recorded (05 §13, 06 §7), with no new visual revision. Games played: MFL score weeks now (labeled), verified participation as the long-term standard (method direction only).
- **Seasonal events first pass (2026-12-16, area review 08):** 8 defects found in code (2 matter before the 2027 events), 4 rule-document conflicts with options and recommendations, and spec corrections.

---

## What is in the package

| Document | What it answers | Read time |
|---|---|---|
| [1 · Product map and navigation](01_PRODUCT_MAP.md) | Every page, tab, slide-over and modal, and how they connect | 10 min |
| [2 · Page specifications](02_PAGE_SPECIFICATIONS.md) | For each page: purpose, questions, actions, default vs optional, seasons, roles, what is kept and new, readiness. Includes the full extension journey (§2.8) and Franchise Appearance (§11) | 25 min |
| [3 · Component and visualization audit](03_COMPONENT_AUDIT.md) | 302 components on the 30 boards: keep, refine, move, merge, collapse or remove; which charts earn a place; the visual rules | 10 min |
| [4 · Delivery and dependency matrix](04_DELIVERY_MATRIX.md) | What is reuse, integration, backend fix, new, decision or deferred, with files, issues and test approach | 10 min |
| [5 · Owner journeys and onboarding](05_OWNER_JOURNEYS_AND_ONBOARDING.md) | 15 owner tasks end to end; Classic MFL to 2.0 guide; first use; testing with owners | 10 min |
| [6 · Decisions](06_DECISIONS.md) | Six decisions, one at a time, each with a recommendation; Appendix A: the maximum-bid analysis | 10 min + appendix |
| [Approval register](07_APPROVAL_REGISTER.md) | What is approved, to refine, undecided or not authorized | 2 min |
| [Readiness register](08_READINESS_REGISTER.md) | Correctness, security and integrity problems in today's products, with issues, severity and sequence | 5 min |
| [Area reviews](area_reviews/) | One concise package per product area, reviewed one at a time | 5 min each |
| [League branding](09_LEAGUE_BRANDING.md) | Name, slogan, existing art, logo exploration | 3 min |

The row-by-row component evidence ([3A](03A_COMPONENT_MATRICES.md)) is reference only.

---

## What we found (plain English)

1. **Most of what owners need already exists somewhere.** Mobile 2.0 is the best starting point for Market, Game Day and the player page; today's desktop Front Office is the best starting point for cap planning and contract eligibility. Desktop 2.0 is mostly an integration job, not a rebuild.
2. **Some numbers on the study boards were wrong, and pages compute some figures themselves.** The Home board counted taxi players in the 2027 cap ($137K instead of $129K). Home, Game Day and Mobile 2.0 give three different lineup counts. These need one server calculation each before any page shows them.
3. **Desktop tells owners the wrong thing about contracts.** An extension from desktop is saved for the commissioner but shown as a failure, and the owner cannot see the request again. The same extension applies immediately on the phone. Every action must say up front whether it applies now or goes to the commissioner, and show its result.
4. **Some checks let actions through when they cannot read their data** (for example, the rule that a player won in the Expired Rookie Auction cannot be dropped). These are corrected on the server, separately, before Desktop 2.0 shows the actions.
5. **2027 is not set up yet.** Until the 2027 League Calendar is entered, owner extensions are refused and some screens treat the deadline as open.
6. **Game Day does not yet do its first job.** Neither study board lets an owner set a lineup. That is the first refinement for Game Day.
7. **Revision 2 dropped things owners need**, mainly the auction's Nominate button and the draft's pick ownership grid. They come back.
8. **The "AI dashboard" look comes from repetition**: the same number in up to nine places, a row of tiles on every page, a bordered card around everything. Document 3 sets nine visual principles, starting with a clear lead element per page.
9. **Maximum bid ($160K vs $161K):** the canon itself is ambiguous, and the server shows one number while enforcing the other. No visible, recorded 2026 bid fell in the $1K gap; hidden proxy bids and refused bids could not be checked. This is a rule decision (D6) with a separate correction, **not** part of Desktop 2.0.
10. **Franchise art:** banners print owner names and must not appear on public pages. Franchise Appearance is specified as a requirement only, with UPS holding identity for UPS pages and MFL art as the starting point.

**Lite Mode is not Light theme.** Lite Mode means factory MFL and becomes the "Classic MFL" link; Light, Dark and High Contrast are Desktop 2.0 themes.

---

## What stays the same

- No existing function is removed because its current presentation was wrong. Every removal in Document 3 is a design note, a redundant badge, or a placeholder; moved items say where they go.
- Design feedback is not treated as approval of any financial or roster rule.
- Today's desktop keeps running inside MFL until Desktop 2.0 passes the owner test.

---

## How the review proceeds

(Recorded on #1739.)

1. Review the product map (Document 1) and the page specifications (Document 2).
2. Then one product area at a time, in the order in the approval register: purpose, specification, design, and the owner workflow demonstrated.
3. Decisions are taken one at a time, in Document 6's order.
4. Each approval is recorded in the approval register with its date and scope.

---

## Decision needed next

**D2 · What "Classic MFL" opens**, presented in the navigation review. Recommendation: the link turns Lite Mode on for the transition; a minimal MFL header once the old desktop is retired. (D1 was approved on 2026-12-16 as architectural direction only.)

---

## Not verified

Signed-in behavior on any surface; real Safari and phones; live D1 settings and the 2027 calendar values; the live Mobile 2.0 configuration; that the deployed Worker equals the repository code for every route named; MFL's own auction-funds formula.

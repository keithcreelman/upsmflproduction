# UPS Desktop 2.0 · Gate 1B specification · Executive summary

Issue #1739. Prepared 2026-12-15. **Proposal for Keith's review.**

**Gates:** Gate 1A approved. Gate 1B under review. Gate 1C, Gate 2, a full prototype and any production change are **not authorized**. Prime Time stays the working visual foundation; there is no third wholesale redesign. The design canvas stays private. Nothing in this package changes a league rule, a cap calculation or a server.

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

The row-by-row component evidence ([3A](03A_COMPONENT_MATRICES.md)) is reference only.

---

## What we found (plain English)

1. **Most of what owners need already exists somewhere.** Mobile 2.0 is the best starting point for Market, Game Day and the player page; today's desktop Front Office is the best starting point for cap planning and contract eligibility. Desktop 2.0 is mostly an integration job, not a rebuild.
2. **Some screens would show wrong numbers today.** Home counts taxi players in the 2027 cap ($137K instead of $129K). Home, Game Day and Mobile 2.0 give three different lineup counts. These need one server calculation each before any page shows them.
3. **Desktop tells owners the wrong thing about contracts.** An extension from desktop is saved for the commissioner but shown as a failure, and the owner cannot see the request again. The same extension applies immediately on the phone. Every action must say up front whether it applies now or goes to the commissioner, and show its result.
4. **Some checks let actions through when they cannot read their data** (for example, the rule that a player won in the Expired Rookie Auction cannot be dropped). These are corrected on the server, separately, before Desktop 2.0 shows the actions.
5. **2027 is not set up yet.** Until the 2027 League Calendar is entered, owner extensions are refused and some screens treat the deadline as open.
6. **Game Day does not yet do its first job.** Neither study board lets an owner set a lineup. That is the first refinement for Game Day.
7. **Revision 2 dropped things owners need**, mainly the auction's Nominate button and the draft's pick ownership grid. They come back.
8. **The "AI dashboard" look comes from repetition**: the same number in up to nine places, a row of tiles on every page, a bordered card around everything. Document 3 sets nine visual rules, starting with one lead element per page.
9. **Maximum bid ($160K vs $161K):** the canon itself is ambiguous, and the server shows one number while enforcing the other. In 2026 no bid fell in the $1K gap, so no result changed. This is a rule decision (D6) with a separate correction, **not** part of Desktop 2.0.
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

## Decision needed first

**D1 · Where Desktop 2.0 lives, and sign-in.** Recommendation: its own site, sharing Mobile 2.0's sign-in, with today's desktop kept running until the replacement passes owner testing. Details and trade-offs in [Document 6](06_DECISIONS.md#d1--where-desktop-20-lives-and-sign-in).

---

## Not verified

Signed-in behavior on any surface; real Safari and phones; live D1 settings and the 2027 calendar values; the live Mobile 2.0 configuration; that the deployed Worker equals the repository code for every route named; MFL's own auction-funds formula.

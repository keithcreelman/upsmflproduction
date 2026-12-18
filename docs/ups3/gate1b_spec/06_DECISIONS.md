# Document 6 · Decisions that need Keith

Part of the UPS Desktop 2.0 Gate 1B specification (#1739).

Only decisions that change what gets built or what owners experience are listed. Each has options, trade-offs and one recommendation. They are meant to be taken **one at a time, in this order**; later decisions depend on earlier ones. Nothing here changes a league rule by itself: a rule change follows the normal canon and validation process as its own change.

| # | Decision | Recommendation | Status (2026-12-16) | Blocks |
|---|---|---|---|---|
| D1 | Where Desktop 2.0 lives, and how owners and the commissioner sign in | Its own site, sharing Mobile 2.0's sign-in | **Approved, architectural direction only** (see D1) | Every owner action; the commissioner workspace; Classic MFL mechanics |
| D2 | What "Classic MFL" opens | A link that turns Lite Mode on, for the transition | **Option A approved 2026-12-16 as the transition direction** (product direction only); B stays a future decision | Account menu, onboarding |
| D3 | Which contract actions apply immediately at launch | Keep today's split; show it truthfully on desktop | **Ruled 2026-12-17 (design and launch scope): every owner contract action executes directly from launch.** Not authorization to implement, merge or deploy. See R03 §12.1 | Front Office, Needs You, commissioner queue |
| D4 | Which system owns franchise art and colors | Hybrid: UPS owns it, MFL art is the starting point | Open; hybrid is the working direction | Franchise Appearance, every page showing a franchise |
| D5 | Pictures of people and names in franchise art on public pages | Members only; public pages show the mark or text | Open | Franchise Appearance, League › Franchises |
| D6 | Maximum bid reading and IR in the 27-player count | "After this player", IR excluded; a separate rule change, not Desktop 2.0 | Open; Keith's preliminary preference recorded, nothing approved | Free Agent Auction spending power (display only) |

**Pending elsewhere, not repeated here:** entering the 2027 League Calendar (contract deadline, auction, draft and trade dates). Until it is entered, owner extensions are refused for 2027. The choice is already on #1750 / draft #1751.

---

## D1 · Where Desktop 2.0 lives, and sign-in

**Facts**
- Today's desktop runs inside MFL's pages: UPS adds its header and hubs to MFL's frame, and owner actions use the owner's MFL sign-in.
- Mobile 2.0 is its own site. Its UPS sign-in (#1549, #1550, #1476) is drafted but not deployed.
- There is no commissioner sign-in design for a site outside MFL.
- The Gate 1A preliminary preference was a standalone site.

| Option | What owners notice | Trade-offs |
|---|---|---|
| **A. Its own site, sharing Mobile 2.0's sign-in (recommended)** | One address for UPS on desktop and phone; full layout control; no MFL header around it | Owner actions wait for the UPS sign-in release; the commissioner needs a sign-in design; Classic MFL needs D2. Read-only pages can be built and previewed before sign-in exists. |
| B. Stay inside MFL's frame | Works with today's MFL sign-in; no new sign-in needed | MFL's frame limits layout and loading; two header systems to maintain; harder to share code with Mobile 2.0 |
| C. Its own site for reading; actions open inside MFL | Two experiences for one task | Splits every action flow in two; confusing outcomes |

**Recommendation: A.** Keep today's desktop running inside MFL until Desktop 2.0 passes the owner test, so nothing is removed before its replacement works.

### Ruling (Keith, 2026-12-16): Option A approved as the architectural direction only

- Desktop 2.0 is a standalone UPS website. It shares an appropriate authentication system, services, business rules and data with Mobile 2.0.
- Today's desktop keeps running inside MFL until Desktop 2.0 has passed testing and owner review.
- **Not authorized by this ruling:** implementing the existing sign-in drafts (#1549, #1550, #1476), any authentication build, or any deployment. The shared sign-in must be secure, not a reuse of whatever exists today.
- **Required before any authentication implementation: a separate review** covering:
  1. owner authentication;
  2. commissioner authentication;
  3. role-based permissions;
  4. session security;
  5. credential handling;
  6. session expiration and revocation;
  7. account recovery;
  8. compatibility with Mobile 2.0;
  9. hosting and operating costs;
  10. the security findings from the D10 investigation;
  11. test environment isolation.

  The review's security detail stays in the private security plan; only its outcome is recorded publicly.

---

## D2 · What "Classic MFL" opens

**Facts**
- Lite Mode today turns off the UPS layer so MFL shows its own pages, with two survivors: a "Full Site" pill and the UPS contract popup on player names.
- If Desktop 2.0 is its own site, MFL's league pages still carry today's UPS header. A plain link would open the **old UPS desktop**, not factory MFL.
- Actions taken on MFL's own pages (trades, add/drop, MFL's auction page, the draft room) do not go through UPS checks. The commissioner's after-the-fact monitors remain.

| Option | What owners notice | Trade-offs |
|---|---|---|
| **A. The Classic link turns Lite Mode on (recommended for the transition)** | One click to factory MFL, as today | Small change; Lite Mode's safeguards must keep working; per-browser setting |
| B. Replace MFL's header with a minimal one once Desktop 2.0 ships | MFL pages are factory by default | Larger change to every MFL page; best once the old desktop is retired |
| C. Leave as is | "Classic" opens the old UPS desktop | Confusing; two UPS desktops |

**Recommendation: A now, B when the old desktop is retired.** Also: keep the UPS contract popup on Classic pages (it is how contracts stay visible; **correction 2026-12-16:** in Lite Mode today it is not read-only, see below), and tell owners in plain words that actions on Classic pages skip UPS checks.

**Keith, 2026-12-16 (direction):** Lite Mode is factory MFL; Light is a Desktop 2.0 theme. Straightforward access to the genuine factory MFL experience must be preserved, and owners must not feel forced to adopt Desktop 2.0. Light, Dark and High Contrast must each be a properly designed experience.

### Ruling (Keith, 2026-12-16): Option A approved as the transition direction

- The Classic MFL link takes owners directly to the familiar factory MFL site by enabling the existing Lite Mode behavior. Owners who prefer MFL keep straightforward access; no owner is forced into Desktop 2.0 before they are comfortable.
- Keep the read-only UPS contract popup where appropriate. **Correction found while verifying (2026-12-16):** in Lite Mode today the popup is not read-only. It carries the same roster and contract actions as the phone sheet (drop, taxi, IR, extend, restructure, MYAC, MYM, tag), and those go through the UPS server. Whether Classic MFL keeps those actions or shows the popup read-only is decided with D3 at the Front Office review; nothing changes until then. Say clearly that actions taken directly on MFL's own pages may not pass through the additional UPS checks. Existing commissioner monitoring and enforcement stay.
- **Verify, do not assume,** that Lite Mode can be switched on reliably from a standalone site: browser settings, MFL sign-in state, and the way back to Desktop 2.0. Findings go in [area review 00 §11](area_reviews/00_navigation_and_site_structure.md#11-classic-mfl-transition-what-is-verified).
- **Option B** (MFL factory by default after the old desktop is retired) remains a future decision; it is **not** approved.
- This is a product direction only. It does not authorize changing the current MFL header or deploying anything.

---

## D3 · Which contract actions apply immediately at launch

### Ruling (Keith, 2026-12-17): direct execution from launch. Supersedes the option table, the recommendation and the preliminary direction below
**Every owner-authorized contract action supports direct execution from day one** of Desktop 2.0 and Mobile 2.0: veteran and rookie extensions, MYM, MYAC, restructures, franchise tags, rookie fourth-year options, and every other existing owner contract action.
- There is no phased approach, and nothing stays commissioner-mediated because that is how it works today.
- Every action uses shared backend services for eligibility, pricing and safeguards.
- Every approved safeguard stays mandatory: authorization, server validation, deadlines, cap checks, duplicate protection, MFL read-back, audit and accurate receipts.
- The commissioner handles only genuine exceptions, disputes, corrections and actions league rules reserve.
- An action that can't yet run safely is a **launch requirement**, not a reason to keep manual approval.

This is a formal design and launch-scope ruling. **It is not authorization to implement, merge or deploy**, and today's behavior does not change.

**Reaffirmed and extended 2026-12-17 (R03-2 rulings, [R03 §12.2.1](formal_review/R03_front_office_package.md)).**
- **Server-side cap enforcement** is approved as a direction for every directly executed owner action, while the cap applies. It is never applied in the offseason or to future years. The period and canon §6.A1 are reconciled through TEST ENV first.
- **Outcome states:**
  - "Not changed" only when it is established that nothing was sent, or after an authoritative rejection;
  - "Not confirmed" when the outcome is uncertain;
  - never a silent conversion to a commissioner request. This settles case (a).
- **Safeguards on every action:** fresh-state validation, recovery and reconciliation.
- The January 2027 tag window stays a separate operational workstream.

The record of the ruling is in [R03 §12.1](formal_review/R03_front_office_package.md):
- the league-rule check (no rule requires commissioner approval of an owner contract action);
- challenges C1–C8 (C1 cap checks and C2 tag reversibility need Keith's ruling);
- blockers B1–B9 and S1–S7;
- the restated fallbacks;
- the launch acceptance criteria.

Earlier analysis follows, for history.

**Facts**
- Today, **extensions and MYM** apply immediately for owners through owner routes on the phone app and Mobile 2.0, with a read-back from MFL.
- **Restructure, tag, MYAC and rookie option** are saved for the commissioner to enter (rookie option is not saved at all on desktop today; #1749 fixes that and awaits release).
- Desktop Front Office sends **extensions** down the saved-for-commissioner path and shows the owner a failure message.
- Owners cannot see their saved requests again.

| Option | What owners notice | Trade-offs |
|---|---|---|
| **A. Keep today's split, and make desktop truthful (recommended)** | Extend and MYM apply now on every device; other actions say "Sent to the commissioner" before confirming, and show status afterwards | Needs the owner request view and applied or declined status; no new owner write paths |
| B. Hold everything for the commissioner on desktop | Desktop and phone disagree | Simplest for desktop, but a step backwards from what owners already have on the phone |
| C. Add owner routes for restructure, tag and MYAC before launch | Everything applies immediately | Each needs its own server pricing, checks, tests and go; delays launch |

**Recommendation: A.** Later owner routes are added one kind at a time, each with its own approval.

### Conditions Keith set on D3 (2026-12-16); D3 remains open

- **Moving desktop extensions onto the owner route is a material change in behavior, not an integration detail.** A request that is held for the commissioner today would apply immediately. That is true even though the owner route already exists on another platform.
- Before any routing change, D3 must state the approved **execution policy for each contract action** (extension, MYM, restructure, tag, MYAC, rookie option), including the **fallback** when the immediate path is unavailable.
- The owner must always know which of four states an action is in: **applied**, **recorded for the commissioner**, **declined**, or **not confirmed**.
- Request status, retries and reconciliation must be verified so that a retry or a delayed answer can never create a **duplicate financial or contract transaction**.

The D3 decision record will therefore be a per-action table (policy today, proposed policy, fallback, owner-visible states, duplicate protection, evidence), brought back when Front Office is reviewed.

### Preliminary direction (Keith, 2026-12-16); D3 remains open

- **Extension:** direct application through the validated owner route.
- **MYM:** keep today's direct application.
- **Restructure, tag, MYAC:** commissioner review.
- **Rookie option:** commissioner review, after #1749.
- **Classic MFL popup:** keep its existing actions.

This is a product direction only. Changing routes, releasing PRs or changing any hold needs the 11-item evidence checklist and Keith's explicit go.

There are five owner-facing outcomes: applied, recorded for commissioner, declined, not confirmed, not changed. "Not changed" means definitively refused before anything was written or recorded. It is never used for a timeout after sending.

The existing fallbacks to a commissioner request were reconciled on 2026-12-16. Details and the open choice on the desktop MYM "no answer" case are in [area review 02 §12.5](area_reviews/02_front_office.md#125-d3--preliminary-direction-keith-2026-12-16).

---

## D4 · Which system owns franchise art and colors

**Facts**
- MFL stores an icon, a logo, a name and an abbreviation per season. It has no colors or crop, and files can be overwritten in place.
- UPS has no storage, colors or settings for franchise identity today.
- Mobile 2.0 must show the same identity.

| Option | Trade-offs |
|---|---|
| A. MFL owns it; UPS reads | Simplest, but cannot hold crops or colors, and an MFL image address is not stable |
| B. UPS owns it and pushes to MFL | Full control, but the push uses an undocumented import and records every owner change as the commissioner |
| **C. Hybrid (recommended)** | UPS owns identity for UPS pages (desktop and Mobile 2.0, one shared source). MFL art is imported as the starting point and fallback. Changes made in MFL are flagged ("adopt or ignore"), never applied automatically. Pushing back to MFL is deferred until proven in the test league and approved. |

**Recommendation: C.** Franchise name and abbreviation stay in MFL (they drive trades and contract matching).

**Keith, 2026-12-16: hybrid is the working direction; D4 remains open.**
- Owners control their artwork, crop, positioning, zoom and franchise colors. The commissioner has equivalent administrative capabilities.
- Existing MFL artwork is the starting point.
- One shared franchise identity across Desktop 2.0 and Mobile 2.0 is desirable, but there must be **no conflicting identities** and **no automatic overwrite of MFL settings**.
- Authority, storage, moderation and permission details come back for review when the Franchise Appearance area is reached.

**Ruling (Keith, 2026-12-18, R13): fully approved and closed.**
- **Authority:** Identity Studio holds authority over franchise artwork and league branding.
- **Owner control:** owners control their own team identities within approved league standards. Redesigns are opt-in.
- **MFL artwork:** existing approved MFL artwork stays available until a replacement is separately approved.
- **One identity record** across Desktop, Mobile, Discord and Draft Night. Historical branding is preserved.
- **MFL artwork is never overwritten automatically.**
- **Routed to Identity Studio:** storage, moderation, permissions and synchronization.
- **Not a launch requirement:** completing all twelve redesigns.

---

## D5 · Pictures of people and names in franchise art on public pages

**Facts**
- Nine of the twelve current banners print an owner's name; at least one appears to include a real person; one carries a profane slogan.
- Desktop 2.0 pages may be visible to signed-out visitors.

| Option | Trade-offs |
|---|---|
| **A. Members only (recommended)** | Art that contains a person or a name is shown to signed-in members only; public pages show the mark or text. Never children's images on any public page. Requires a "contains a person or a name" flag at upload. |
| B. Allow everywhere | Exposes personal details publicly |
| C. Ban people and names entirely | Removes art owners chose; heavier moderation |

**Recommendation: A.** Until Franchise Appearance exists, Desktop 2.0 uses ring marks only, and banners are not used on any public page.

**Ruling (Keith, 2026-12-18, R14): fully approved and closed under a simplified policy.** This supersedes option A above.
- **Artwork:** owner-approved franchise artwork may be shown publicly, including artwork with personal names or likenesses. The owner's approval of their team image is sufficient; there is **no separate artwork consent process**.
- **Members:** owner names and verified career histories are shown normally to signed-in league members.
- **Public visitors** receive no private personal information or owner-identifying records outside approved franchise branding.
- **Earlier rulings preserved:** the historical ownership and franchise-name rulings (R10 LG5, §13.1) stand.
- **Intent:** protect personal information from outsiders without restricting the league experience.
- **Carried forward:** the R10 §13 protection that children's data, private messages and contact details are never shown anywhere was approved with LG5 and remains. It is a data protection, not a consent step.

---

## D6 · Maximum bid reading, and IR in the 27-player count

Full analysis: [Appendix A](#appendix-a--maximum-bid-160k-vs-161k). **This is a league-rule decision, not part of Desktop 2.0.** Desktop 2.0 will display whatever the server enforces; it changes no calculation.

**Facts**
- The canon does not say whether the player being bid on counts toward the 27. Its first example leaves him out; its second example's wording counts him.
- The server shows one number and enforces another: for 0008 it displays **$160K** and allows **$161K**.
- The server counts IR players toward the 27; the canon says they do not. If 0008's IR players are still on IR in July, the difference grows to **$5K**.
- No visible, recorded 2026 bid fell inside the $1K window. Hidden proxy maximums and refused bids could not be evaluated, so this does not prove no owner was affected.

| Option | Effect for 0008 (all IR activated / IR kept) | Trade-offs |
|---|---|---|
| **a. "After this player", IR excluded (recommended)** | $161K / $175K | Reserves only money that is actually needed; matches the server's enforced path and the canon's IR rule; canon examples must be corrected |
| b. Canon wording literally (before this player) | $160K / $174K | Matches the first example; reserves $1K for the spot the purchase itself fills |
| c. Leave as is | Shows $160K, enforces $161K (or $179K with IR) | Owners see one number and get another |

**Recommendation: a.** Then two separate changes, each with its own approval: a canon and rulebook edit, and an isolated server correction (exclude IR, show and enforce one number, never round a displayed bid up).

**Keith's preliminary preference (2026-12-16), not a ruling:** the after-acquisition reading: reserve money only for the roster requirements that remain after the player being bid on is acquired. In the example, $161K appears logically correct, provided every other applicable constraint is satisfied. IR and taxi exclusions follow the established canon. **The rule decision stays separate from Desktop 2.0; no server or canon change is approved.** Keith also asked that four different limits never be conflated ([A.10](#a10-four-different-limits)) and that the historical finding be qualified ([A.7](#a7-historical-and-future-impact)).

**Ruling (Keith, 2026-12-18, R15): fully approved and closed as a Desktop design decision under R08 AU3.**
- **Bids:** current bids are public. Private proxy maximums stay confidential.
- **Bidding allowance:** an owner's allowance counts their full active proxy commitments, without double counting.
- **One authoritative server calculation** serves Desktop and Mobile. Each auction applies its own financial and roster restrictions.
- **Unverified calculations** are never shown as a confirmed executable bid allowance.
- **No competing proxy maximum is disclosed** through commissioner tools, reports, APIs or shared views.
- **TEST ENV** keeps calculation validation and enforcement.
- **The league-rule wording** (canon examples, IR in the 27) stays outside Desktop 2.0.

---

## Not asked now (deferred, or already ruled)

| Item | Status |
|---|---|
| xFP values on owner pages | Not approved for display (already ruled); only the Over Expectations definition is approved |
| Replacement level / positional scarcity method | Proposal only; not shown until evaluated |
| Draft and auction grades; trade valuation | Tabled |
| Owners seeing APW and the dynasty value blend | Ask when the Player and Market pages are reviewed |
| News source terms | Check before the News tab is built |
| Mock draft tendencies file | Privacy review when the Rookie Draft area is reviewed |
| Franchise Appearance details (moderation, ownership change, banner ratio, push to MFL) | Ask when Franchise Appearance is designed, after D4 and D5 |

---

## Appendix A · Maximum bid: $160K vs $161K

Checked 2026-12-15 from the repository at `4c21c4dc` (the max-bid code is identical on `main` `4788424e` and the Mobile 2.0 Beta `6180ab9d`) and public MFL exports pulled that day. Read-only: no code change, no D1, MFL or Discord write.

### A.1 Governing rule text (`docs/league_context_v1.md`)

§F, lines 2392–2407:

```
For the bid sheet's expected-bid math, each franchise's available cap at a moment in time:

available_cap_remaining = $300,000
                        − sum(active_roster_salaries)        # tagged players included; taxi excluded
                        + sum(IR_refunds_50%)
                        + sum(positive_cap_adjustments_owed) # trade cap acquired, IR refunds
                        − sum(outstanding_cap_charges)       # drop penalties, traded-away cap

Then for the FA Auction:
max_bid_remaining = available_cap_remaining
                  − ($1K × roster_slots_needed_to_reach_minimum_27)
```

Line 2425: *"Practical bid sheet rule: compute `roster_slots_needed = max(27 − active_count, sum(min_positional_gaps))` to avoid overbidding."*

Related rules:
- Line 161: minimum roster **27 at close of auction**; the roster floats during it. Line 160: maximum **35** during the auction.
- Line 164: "Owner is responsible for managing minimum-roster headroom — system doesn't enforce that."
- Line 420: IR players "do NOT count against active roster max — **and do NOT count toward the 27 minimum either** (Keith 2026-08-18)."

Notes:
- Line 2392 frames §F as bid-sheet planning math, not an enforcement rule.
- "IR refunds" appears on two lines (2397 and 2398), so a literal sum would count them twice. That is a wording defect.
- The formula has no term for money in bids you are currently leading; the server adds one.

### A.2 The canon's worked examples

**F1** (26 players, $230K committed): "max_bid_remaining = $70K − ($1K × 1) = $69K … while reserving $1K for the 27th-roster-spot minimum."

| Step | Canon wording (before this player) | After this player |
|---|---|---|
| Available | $70K | $70K |
| Spots counted | 27 − 26 = 1 | 27 − (26 + 1) = 0 |
| Reserve | $1K | $0 |
| **Max bid** | **$69K** | **$70K** |

Under the canon reading, an owner who wins at $69K has 27 players and $1K left that no rule needs: the reserved $1K was for the spot the purchase itself fills.

**F2** (26 players, needs 3 more at RB and flex): "max_bid = $70K − ($1K × 3) = $67K (reserve $3K for the **other 2** mandatory pickups)." The arithmetic reserves three spots; the wording says the reserve is for the *other two*, which counts the player being bid on and gives **$68K**. **F2 contradicts itself**, so the canon does not settle the question.

### A.3 Current server calculation

All in `worker/src/index.js`:

| Lines | What it does |
|---|---|
| 27197–27204 | Cap hit: taxi $0; IR 50%; otherwise full salary |
| 27206–27254 | Counts every non-taxi player toward the roster, **including IR** (line 27215); IR and taxi do not fill lineup positions |
| 27256–27265 | Reserve = $1K × max(27 − roster count, lineup gaps) |
| 27267–27271 | Adds one hypothetical player at the bid position (this is the "+1") |
| 27295–27339 | Bid eligibility: **max bid = available − reserve after adding this player**; refuses a bid above it |
| 27398–27400 | Available = cap − salaries − salary adjustments − money in bids you lead |
| 27404, 27433 | Team Budgets "Max Bid → 27-man" column: reserve **without** the +1 (the canon reading) |
| 27406–27412 | Per-position max bid: reserve **with** the +1 (the enforced number) |
| 28408–28452 | Applies eligibility to in-app bids and nominations only; if a lookup fails, the bid proceeds. Bids placed on MFL's own auction page never pass through it |

The pages:
- Desktop auction hub (`site/auction/auction_hub.js`) and the phone app (`site/m/views/auction.js`) **limit the bid** to the +1 number, but the hint says "$11K held in reserve" (the canon reserve) beside a $161K limit.
- The Team Budgets column on desktop, phone and the commissioner page shows the canon number. The commissioner page rounds to the nearest $1K, so it can show $1K more than any legal bid.
- Mobile 2.0 has no auction max-bid code; its market screens already exclude IR from the 27.
- The value-model script `pipelines/etl/scripts/build_roster_fit.py` uses the canon reading with IR counted (calibration only).

In formula form:
```
board_27 = available − $1K × max(27 − N,       gaps now)              # shown
enforced = available − $1K × max(27 − (N + 1), gaps after this player) # enforced
N counts every non-taxi player, including IR
```

### A.4 0008 roster and cap assumptions (2027 offseason, contracts on file 2026-12-15)

- **16 contracts count toward the 2027 cap: $129K.** Three taxi players ($8K) are off the cap and do not count toward the 27.
- Room: $300K − $129K = **$171K**.
- Lineup gaps with all 16 active: punter 1, linebacker 1, defensive back 2 (flex, superflex and defensive flex are covered), **4 in total**.
- Four of the 16 are on IR today (Puka Nacua, TreVeyon Henderson, Trey Benson, Brian Robinson).

| Scenario | Inputs | Canon wording | Server shows | Server enforces | Recommended |
|---|---|---|---|---|---|
| **A: IR players activated by July** | N = A = 16, gaps 4, room $171K | **$160K** | $160K | **$161K** | **$161K** |
| **B: all four still on IR** | cap $111K, room $189K; counted toward 27: 12; gaps 6 | $174K | $178K | $179K | $175K |

Not included, and each would move every number: 2027 charges held in the UPS ledger (cut penalties, nomination fines), the 2027 first-round rookie salary ($5K–$15K by slot), tags, extensions, restructures and cuts before July, and any salary adjustments posted at rollover.

### A.5 Classification

**An off-by-one in the roster reserve, caused by two conflicting readings of the rule.** The differing term is 27 − 16 = 11 spots versus 27 − (16 + 1) = 10. Every input is a whole $1K, so it is **not rounding**.

Two separate defects sit beside it:
1. **IR counted toward the 27** (line 27215), against canon line 420. Adds $1K per IR player while the roster term decides the reserve.
2. **Display rounding**: the commissioner page rounds to the nearest $1K and the phone shows tenths of a $1K, so a displayed figure can exceed the highest legal bid. The legal bid is always the amount rounded **down** to $1K.

### A.6 Boundary test cases

A = players toward 27 under the canon (no taxi, no IR); N = non-taxi including IR (what the server counts); F = available money.

| # | Case | Inputs | Canon | Server enforces | Server shows | Recommended |
|---|---|---|---|---|---|---|
| 1 | Canon F1 | A = N = 26, gaps 0, F $70K | $69K | $70K | $69K | $70K |
| 2 | Canon F2, bidding on a needed RB | A = N = 26, gaps 3 → 2, F $70K | $67K | $68K | $67K | $68K |
| 3 | F2 team bids on a position it does not need | gaps 3 → 3 | $67K | $67K | $67K | $67K |
| 4 | Exactly 27 | A = N = 27, F $50K | $50K | $50K | $50K | $50K |
| 5 | 30 players | A = N = 30, F $20K | $20K | $20K | $20K | $20K |
| 6 | 0008, Scenario A | A = N = 16, gaps 4 → 3–4, F $171K | $160K | $161K | $160K | $161K |
| 7 | 0008, Scenario B | N = 16, A = 12, gaps 6 → 5–6, F $189K | $174K | $179K | $178K | $175K |
| 8 | 0008 with its three taxi players | as 6 | $160K | $161K | $160K | $161K (taxi never counts) |
| 9a | Lineup gaps exceed roster gap; bid fills a gap | A = N = 25, gaps 5 → 4, F $50K | $45K | $46K | $45K | $46K |
| 9b | Same team bids on a position with no gap | gaps 5 → 5 | $45K | $45K | $45K | $45K |
| 10 | Leading three open auctions | A = N = 20, gaps 2, room $100K, $30K in leading bids | $63K | $64K | $63K | $64K |
| 11 | Negative room | A = N = 12, gaps 6, room −$11K | −$26K | $0 (blocked) | $0 | −$25K shown; no bid allowed |
| 12 | Adjustment not a whole $1K | A = N = 26, F $64,550 | $63K legal | $64K legal | commissioner page shows $64K | $64K |
| 13 | One IR player with an odd salary | N = 26, A = 25, F $70.5K | $68K legal | $70K legal | $69.5K | $69K |
| 14 | 27 including one IR | N = 27, A = 26, F $10K | $9K | $10K | $10K | $10K |
| 15 | 35 including IR | N = 35 | n/a | refused "roster full" | — | IR does not count against the 35 (canon line 420), so the canon allows a bid the server refuses |

Optional refinement, separate decision: count auctions you are currently leading as filled spots. Both readings today reserve $1K for each of them (case 10).

### A.7 Historical and future impact

**2026 Free Agent Auction (Jul 25 – Aug 4), reconstructed from the public record:**
- 354 bids and nominations checked; the two readings differed in 268, always by exactly $1K. No franchise had IR players during the auction.
- **Visible recorded prices inside the $1K window: 0.** No visible, recorded 2026 bid would have been allowed under one reading and refused under the other.
- **This does not prove that no owner was affected.** Hidden proxy maximums and bids that were refused (by UPS or by MFL) are not in the public record and could not be evaluated. An owner whose bid was refused, or who capped a proxy bid at the displayed figure, would not appear here.
- Seven visible prices exceeded **both** UPS limits by $1K–$18K, so the UPS reserve was not the limit that decided bids in 2026; MFL's own funds check was. MFL's exact formula is unverified.
- Not checkable: hidden proxy maximums, refused bids, and whether in-app bidding was switched on.

**2027 (contracts on file 2026-12-15):** every team starts the auction below 27, so the reading shifts **every** team's limit by $1K at the start. It matters most where the limit is small: HammerTime (negative room) and C-Town Chivalry (about $34K). If today's IR players are still on IR in July, Pure Greatness, Long Haulers and Real Deal Creel would each differ by $5K.

| Franchise | Canon (A) | Enforced (A) | Canon (B, IR kept) | Enforced (B) |
|---|---|---|---|---|
| L.A. Looks | $163K | $164K | $168K | $170K |
| CBP | $79K | $80K | — | — |
| Gride | $86K | $87K | $104.5K ($104K legal) | $106.5K ($106K legal) |
| Pure Greatness | $131K | $132K | $160K | $165K |
| HammerTime | −$26K | $0 (blocked) | −$9.5K | $0 (blocked) |
| Long Haulers | $128K | $129K | $164.5K | $169K |
| Sex Manther | $182K | $183K | $201K | $203K |
| Real Deal Creel | $160K | $161K | $174K | $179K |
| C-Town Chivalry | $34K | $35K | $34K | $36K |
| Blake Bombers | $102K | $103K | $116K | $118K |
| Cleon Ca$h | $149K | $150K | $159K | $162K |
| Hawks | $66K | $67K | $69K | $72K |

### A.8 Recommended authoritative calculation

```
available = $300K cap
          − salaries of active, non-IR, non-taxi players under contract
          − 50% of IR players' salaries                  (taxi = $0)
          − net salary adjustments for the season        (charges minus credits, counted once)
          − your own current high bids                   (live auction only)
counted   = active players excluding taxi AND IR          (canon line 420)
gaps'     = starting-lineup gaps left after adding this player (IR and taxi cannot start)
max bid   = available − $1K × max(27 − (counted + 1), gaps')
legal bid = max bid rounded down to $1K; if negative, no bid until you clear cap
```

**Plain English:** the most you can bid on a player is your available money minus $1K for every spot you would **still** have to fill after winning him. Taxi and IR players do not count toward the 27, and only lineup holes still open after he is added count.

For 0008 this gives **$161K** (IR activated) or **$175K** (IR kept).

**Process if Keith rules for a change** (each step separate):
1. Record the ruling in the decision register.
2. **Canon and rulebook PR (docs only):** amend §F to say "after this player"; correct F1 to $70K and F2 to $68K; state "IR refunds" once; add the live-bid term; reconcile line 164 with the server's in-app check; regenerate the owner rulebook data (which shows the $69K example).
3. **Isolated server PR:** exclude IR from the count; show and enforce one number; show the after-this-player reserve in the hint; round displayed figures down; port the change to `build_roster_fit.py`; the 15 cases above as tests; preview on non-production data; merge and deploy only on Keith's go.
4. **No data repair:** no stored value depends on this, and no 2026 visible outcome changes.

### A.9 Not verified

- The 2027 ledger charges, first-round rookie salary, tags and restructures before July.
- Whether today's IR players will still be on IR in July 2027.
- MFL's own auction-funds formula, and whether MFL enforces its "no more than $X" hint.
- That the deployed Worker equals the repository code for these functions.

### A.10 Four different limits

Keith asked that these never be conflated. Each answers a different question, and each has a different owner.

| # | Limit | Question it answers | Where it lives today | Enforced? |
|---|---|---|---|---|
| 1 | **Recommended spending power** | How much can I sensibly spend and still fill a legal roster? | A planning figure (canon §F frames its formula as bid-sheet math). Canon line 164: minimum-roster headroom is the owner's responsibility | No. Advice only |
| 2 | **Maximum bid under the UPS reserve calculation** | What is the most UPS lets me bid on this player? | The Worker's auction eligibility check (A.3), used by in-app bids and nominations | Yes, for in-app bids only, and only when its lookups succeed (A.3, lines 28408–28452) |
| 3 | **Hard cap and roster enforcement** | Would this acquisition put me over the $300K cap or the 35-player maximum? | Cap and roster rules (canon §F, lines 160–161) | Yes, as league rules; checked at different points by different code paths |
| 4 | **MFL's own bidding restrictions** | What will MFL itself accept? | MFL's auction funds check | Yes, by MFL; its exact formula is unverified, and it applies to bids placed on MFL's own pages |

The D6 question is only about **limit 2** (and whether limit 1's planning figure should use the same reading). It does not change limits 3 or 4. Desktop 2.0 would label each figure it shows with which of these it is.


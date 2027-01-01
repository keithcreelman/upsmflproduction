# Document 2 · Page specifications

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md) and [Document 1](01_PRODUCT_MAP.md).

**Status:** proposal for Keith's review. Nothing here is built. A design approval does not approve any financial, roster or contract rule. Existing functions stay unless this document names where they move.

---

## 0. How to read a page specification

Each page uses the same template, so you can compare pages quickly.

| Field | What it answers |
|---|---|
| **Path · audience** | Where it lives and who it is for |
| **Purpose** | One sentence: why the page exists |
| **Questions it answers** | What an owner comes to find out |
| **Actions** | What an owner can do here (write actions go through the one confirm modal) |
| **Shown by default** | What is visible on arrival |
| **Optional** | Tabs, ⊕ expandable sections, column picker, or a link elsewhere |
| **Filters and sorting** | The controls |
| **Interactive parts** | Slide-overs, modals, editors |
| **Next steps** | Where an owner goes from here |
| **Seasonal states** | How the content changes through the league year |
| **Owner · Commissioner · Signed out** | What differs by role |
| **Keeps (today) · New** | Existing functions carried over, and functions that do not exist today |
| **Depends on** | Backend fixes, decisions and data needed first |
| **Readiness** | One of the five labels below |

**Readiness labels** (the delivery categories A–G are in [Document 4](04_DELIVERY_MATRIX.md)):
- **Ready:** existing data and code can be reused with presentation work only.
- **Integration:** the function exists on another surface (desktop, the phone app or Mobile 2.0) and must be brought into one place.
- **Backend fix first:** the screen must not ship until a calculation or guard is corrected.
- **Decision first:** waiting on a ruling from Keith ([Document 6](06_DECISIONS.md)).
- **New build:** does not exist anywhere today.

### Rules every page follows

**Status (Keith, 2026-12-16):** these specifications are a **working product definition**, refined through the area-by-area reviews. Rules 4 and 6 are design principles, not inflexible restrictions.

1. **One calculation per number.** Cap, roster count, eligibility, deadlines and the current week come from one server calculation, never a page's own arithmetic. The same number may appear in more than one place when it gives useful context; it must always be the same value. (On the study boards, Home showed 0008's 2027 commitments as $137K while Front Office showed $129K, because the Home board counted taxi players. The correct figure is $129K: taxi is off the cap.)
2. **Truthful outcomes.** Every write ends in one of three plain results: **Applied**, **Sent to the commissioner** (with the time saved), or **Not changed** (with the reason). If the result could not be confirmed, it says "Sent, not confirmed — don't send it again" and offers a status check.
3. **Facts, estimates and proposals look different.** Plain data carries no badge. Estimates, proposals and unverified figures are labeled, and unapproved metrics (xFP values, scarcity by replacement level, grades) are not shown.
4. **A clear lead element per page (principle).** Each page has one primary purpose, and what serves it is easiest to see. This is not a rule against strong secondary content: Prime Time's player profile and franchise-specific matchup presentation are examples worth keeping. See [Document 3 §C](03_COMPONENT_AUDIT.md).
5. **No owner names** on any page (franchise names only). Franchise art follows §11.
6. **Useful summaries, not duplicated workspaces (principle).** Advanced detail is progressively disclosed, but owners should not have to navigate elsewhere for every basic question. Home may carry a concise standings snapshot, cap summary or matchup preview, each linking to its full workspace; it does not reproduce the League, Front Office or Game Day workspace. Unnecessary duplication is removed; repetition that gives useful context is acceptable.
7. **Whole-product visual standards (P5 CR1–CR12, ruled 2026-12-18).** Every page follows the [P5 Part A rulings](formal_review/P5_consistency_review_package.md) and its acceptance criteria CR-A1 to CR-A12. Where those rulings are more specific, they refine rules 1–6:
   - **Kind of page (CR1):**
     - Workspace: Front Office, Market, the Auctions Prepare tab, the Rookie Draft room and commissioner tools.
     - Research: Statistics, Players and League history.
     - Editorial: Home and UPS Center.
     - Live Event: Game Day live, the Auctions Room, Draft Night and the playoffs.
   - **States (CR9)** extend rule 2's results to the standard set: draft, processing, completed, not confirmed, rejected, not changed and partially completed. Loading, empty, unavailable, stale, provisional, restricted and error are separate system states.
   - **Money (CR4)** extends rule 3 to every figure:
     - the cap year is always named;
     - each figure is labeled confirmed, provisional, estimated or unavailable;
     - executable amounts are exact dollars;
     - league rounding is shown where it applies.
   - **Visual direction (VD1–VD3, ruled 2026-12-18):** Broadcast is the primary identity.
     - Front Office influence in Front Office, Statistics and Market.
     - Almanac influence in UPS Center and history.
     - Broadcast on Home, Game Day, Auctions and Draft Night.
     - Horizontal primary navigation with contextual secondary navigation.
     - Sentence case for ordinary navigation, controls and table headings.
     - The final font pairing is VD3-F.
   - CR2–CR12 are approved as standards, but their visual evidence is still under review.
   - **Needs You** counts required obligations only; optional alerts are notifications (CR-A17).

---

## 1. Home

**Path · audience:** `/` · every owner; signed-out visitors see a reduced version.

**Purpose:** tell an owner, in one glance, what needs them now and what is next, then send them to the page where they act.

**Questions it answers:** Do I need to do anything? How is my week going? What is the next league date? What just happened in the league?

**Actions:** none directly. Every item links to the page that owns the action (Game Day for lineup, Front Office for contracts, Market for bids and trades).

| | |
|---|---|
| **Shown by default** | ① **Needs You** (lead element): illegal or incomplete lineup with the first lock time, bids losing, offers waiting, contract deadlines, held requests and their status. ② **This week** (in season): my matchups with live scores and players left; in the playoffs, my path and what is at stake. **Next event** (offseason): the event, its date, and what I must prepare. ③ **My snapshot** (concise, each item links to its workspace): standings position, cap this season and next, next matchup preview in season. ④ **League pulse**: the 5 latest moves. ⑤ **UPS Center**: the current issue, one card. |
| **Optional** | League year strip ⊕ (one line collapsed: phase and next date). Calendar peek (from the utility bar). |
| **Filters and sorting** | None. Needs You is ordered by deadline. |
| **Interactive parts** | Player and franchise slide-overs from any name. |
| **Next steps** | Game Day › Lineup, Front Office › Contract Actions, Market › My Bids or Offers, the event hub that is open, League › Transactions. |
| **Owner · Commissioner · Signed out** | Owner: own franchise. Commissioner: the same Home for their own team, plus one chip "N held requests" that opens the workspace; no admin panels on Home. Signed out: league pulse, standings snapshot and UPS Center; no Needs You, lineup or cap. |
| **Keeps (today)** | Identity bar, matchups and live score, lineup summary, league pulse, news, waivers panel (read-only), draft-pick note. |
| **Moves away** | KPI tile rows (cap, record, All-Play) → each page's header line. Standings, Week scores, champions → League. Matchup analytics (positional chart, sparklines) → Game Day. 2027 cap and expiring contracts → Front Office. "On The Block" editor → Market › Trade Block (it writes to MFL and posts publicly to Discord, so it needs that warning). Endpoint-health footer → Commissioner › Data Quality. |
| **New** | UPS Center card; a phase-driven spotlight from the calendar, not a month rule; held-request status in Needs You. |
| **Depends on** | One week resolver and one lineup count (Home, Game Day and Mobile 2.0 give three different counts today). One cap module (taxi excluded). The calendar for phase. An owner view of held receipts. |
| **Readiness** | **Integration**, with **Backend fix first** for the lineup count, week and phase. |

**Seasonal states (Home spotlight)**

| Phase | Spotlight |
|---|---|
| Season close (late Dec to the contract window) | Final result, champion, draft order |
| Contract season (Jan 8 to the September deadline) | Contract decisions and deadlines, three-season cap |
| Rookie Draft and Expired Rookie Auction (May) | On the clock; my picks; auction window |
| Free Agent Auction (late July to early August) | Room, max bid, nominations left |
| Cutdown | Roster above the limit, by date |
| Regular season | My matchups |
| Trade deadline week | Offers and the countdown to MFL's lock |
| Playoffs (weeks 15–17) | Bracket path, lineup for teams still playing, draft-position stakes |

---

## 2. Front Office

**Path · audience:** `/front-office` · owners for their own franchise. The commissioner can view any franchise (read-only "view as" unless a tool says otherwise).

**Purpose:** manage the roster as a set of contracts: see what each player costs now and later, and take every contract action in one place.

**Questions it answers:** What is my cap now and for the next two seasons? Who is expiring, and what can I do with each? What does an extension cost and change? What picks and penalties do I carry?

**Lead element:** the roster table. Cap room for the current season is the one large number.

### 2.1 Roster & Contracts (default tab)

| | |
|---|---|
| **Shown by default** | Roster by position group: player, position, NFL team, status (IR, taxi), this season's points, contract (type, years left, salary this season, next two seasons), and an eligibility chip that says what can be done ("Extend by Sep 5", "Tag candidate", "Must go to auction"). Header line: cap used and room, roster count against the limit for today's date, loaded contracts "3 of 5", cap floor. |
| **Optional** | Column picker ⊕ (guaranteed amount, TCV, acquisition, position subtotals, weekly trend on a shared scale). Saved views. Position-group salary subtotals ⊕. |
| **Filters and sorting** | All · Expiring · IR & taxi · Eligible for an action; position; sort by any column. |
| **Interactive parts** | Player slide-over (contract tab first). Action modals (§2.7). |
| **Next steps** | Cap Plan with the player's action preloaded; Contract Actions; Market › Trade Builder with the player selected. |
| **Keeps (today)** | The desktop Front Office roster, contract columns, eligibility logic and the disabled-action-with-reason pattern. |
| **New** | Roster count against the dated limits (27 minimum, 35 then 30), the cap floor and the loaded count in the header; subtotals shown. |
| **Readiness** | **Integration.** Cut prices need one source. |

### 2.2 Cap Plan

| | |
|---|---|
| **Shown by default** | This season and the next two: committed, adjustments, room, with the contracts that make up each figure. |
| **Optional** | Saved scenarios ⊕: "what if" for extend, drop, restructure, MYAC and tag. Scenarios are private and never change anything. |
| **Interactive parts** | Scenario editor; each scenario line links to the action that would make it real. |
| **Depends on** | One cap module; the correct tag price; the next-season adjustments ledger (today only the season after next is partly read). |
| **Readiness** | **Integration**, with **Backend fix first** for tag price and the ledger. |

### 2.3 Contract Actions

| | |
|---|---|
| **Shown by default** | What I can do now and by when, grouped by kind: extensions, tags, restructures, MYM, MYAC, rookie options. Each row shows the deadline from the one calendar. **My requests**: every request I sent, with its status (applied, sent to the commissioner, refused) and time. |
| **Actions** | Open the action modal for any eligible player. |
| **New** | The owner view of held requests (today an owner who submits from desktop cannot see the request again). |
| **Depends on** | Keith's ruling on which kinds apply immediately and which go to the commissioner in 2027 ([Document 6](06_DECISIONS.md), D3). The 2027 contract deadline entered in the commissioner calendar (until then the extension route refuses every request). |
| **Readiness** | **Backend fix first + Decision first.** |

### 2.4 Draft Picks · 2.5 Adjustments & Penalties · 2.6 Activity & History

| Tab | Shown by default | Readiness and dependencies |
|---|---|---|
| **Draft Picks** | Picks I own by season and round, with origin (traded from whom). No projected slots: slots come only from MFL draft results. | **Integration.** Forfeited picks need a display. |
| **Adjustments & Penalties** | This season's charges and credits, and next season's ledger, each linked to its transaction. | **Backend fix first.** Some penalties are attributed to "Player Unknown"; older seasons have gaps. |
| **Activity & History** | My moves, contract history, held receipts and outcomes. | **New build.** The contract log is commissioner-only today. |

### 2.7 Action modals

All use the one confirm modal: what changes, the cap effect this season and the next two, the deadline, and whether it applies now or goes to the commissioner. Then one of the three outcomes.

| Modal | Applies now or held (today) | What must be fixed before Desktop 2.0 shows it |
|---|---|---|
| Extend | Phone app and Mobile 2.0: **applied** through the owner route. Desktop: **held**, and the screen calls it a failure. | Use the owner route on desktop; correct the copy; add the cap-after table; 2027 deadline set. |
| Restructure | Held | Owner receipt view; cap-after in the sheet. |
| Tag / Untag | Held | Tag price fix (it is calculated in three places); 2027 tag pipeline and window gate. |
| MYM | Applied (owner route) | Copy into the shared sheet; parity tests. |
| MYAC | Held | No link from an auction win today; add it. |
| Rookie option | **Refused and not saved** on desktop; the owner is told to message the commissioner | Must save the request, or say clearly it is not available. First real cases arrive in the 2027 offseason. |
| Drop | Applied | The Expired Rookie Auction no-drop check lets drops through when it cannot read data; penalty preview must match the server. |
| IR | Applied | Copy into the shared sheet. |
| Taxi (demote / promote) | Applied | Call-up record is a warning only; the Game Day taxi tab is broken. |

**Readiness for Front Office overall:** **Integration**, with **Backend fix first** for the modals and **Decision first** for which kinds are held.

### 2.8 End-to-end owner experience: extending a player

This is the full flow the specification requires, shown as it works today and as proposed.

**Today (desktop):**
1. The owner opens Front Office, finds a final-year player, and opens the action sheet.
2. The sheet shows the new contract and says it "will write to MFL". It does **not** show the cap effect; the owner must open Cap Planning separately.
3. On submit, the server saves the request for the commissioner and changes nothing.
4. The owner sees a browser alert ("saved, no contract has changed yet") and then a red "Extension submit failed" message. Two contradictory messages.
5. The owner cannot see the request again. They learn the outcome only when the commissioner applies it and a public Discord post appears, or the roster changes. A declined request has no message at all.

On the phone app and Mobile 2.0, the same extension applies immediately, with a clear result ("Extended — MFL shows his new contract").

**Proposed (Desktop 2.0):**

| Step | Owner sees | Behind it |
|---|---|---|
| 1. Notice | Needs You on Home: "Puka Nacua: extend by Sun Sep 5, 2027". Also the eligibility chip on his Front Office row. | The one deadline source. Eligibility from the server. |
| 2. Compare | Front Office row → **Extend**. The modal shows both options side by side: 1 year at $32K (TCV $54K, guaranteed $40.5K) or 2 years at $42K a year (TCV $106K, guaranteed $79.5K), the loaded count after, and the cap for this season and the next two **after** each option. | Server extension preview; cap module. |
| 3. Plan (optional) | "Try in Cap Plan" opens a private scenario with the option preloaded. Nothing changes. | Local scenario. |
| 4. Confirm | One confirm step that states whether this **applies now** or **goes to the commissioner**, before the owner presses it. | Keith's 2027 ruling (D3). |
| 5. Result | One of: **Extended** (the new contract shown); **Sent to the commissioner** (time saved, request listed in Contract Actions › My requests); **Not changed** (the reason, such as "the price changed: review the new terms"); **Sent, not confirmed** (don't resend; status button). | Owner route with read-back; receipts readable by the owner. |
| 6. Follow-up | The request's status updates in My requests and in Needs You. If it was held, the owner gets a notice when it is applied or declined. | Receipt status (applied, declined) does not exist yet. |

**Blockers:** the 2027 deadline must be entered; the held-vs-applied ruling; the owner receipt view; receipt status values. None of these is a visual task.

---

## 3. Game Day

**Path · audience:** `/game-day` · owners; signed-out visitors see scores only.

**Purpose:** set a legal lineup and follow this week's games.

**Questions it answers:** Is my lineup legal and complete? Who is on bye, Out or IR? When does each player lock? How am I doing against each opponent? What do I need from players still to play?

**Lead element:** in season, my live score against each opponent; before kickoff, the lineup validity line.

| Tab | Shown by default | Readiness |
|---|---|---|
| **My Matchups** (default in season) | Each opponent this week with live score, players left, projection. Below: **my lineup, editable inline**: starters, bench underneath, status flags (bye, Out, IR, questionable), swap on unlocked players, and a validity line ("Valid: QB 2, RB 3 …" or what is missing), next lock time, and "Updated 2:41 PM". | **Backend fix first.** The lineup-week check lets submissions through when it cannot tell the week; desktop does not read the lineup back after saving. |
| **Lineup** | This week and future weeks; flex, superflex and defensive-flex slots. | **Integration.** Only Mobile 2.0 can set future weeks; the desktop week list is hard-coded. |
| **Scoreboard** | **One 12-row table**: team, score (live), players left, projected, record this week, All-Play rank. Replaces both the game grid and the All-Play bars on the boards. | **Integration.** Desktop has no league scoreboard today. |
| **Playoffs** (default weeks 15–17) | Brackets, my path, and what each result means for draft position. | **Backend fix first.** Two bracket sources disagree; Mobile 2.0 shows "No games this week" in week 15 (cause not proven). |

| | |
|---|---|
| **Optional** | Box score ◧ and matchup detail ◧ per game. "What the bench left" ⊕ appears only after the week is final, never beside the live lineup. |
| **Next steps** | Player slide-over; Front Office (move to IR or taxi, with a link); League › Standings. |
| **Seasonal states** | Before kickoff: lineup first. Live: scores first, lineup below. Final: results and "what the bench left". Playoffs: bracket. Offseason: **new** recap state (last season's result and the next kickoff date). |
| **Owner · Commissioner · Signed out** | Owner: lineup edit for own team. Commissioner: same, plus lineup rulings in the workspace. Signed out: scores and scoreboard only. |
| **Keeps (today)** | Multi-opponent weeks, live scoring, box scores, lineup submit. |
| **New** | Inline lineup with validity check; one scoreboard table; offseason state. |
| **Depends on** | One week resolver; lineup read-back on desktop; desktop refresh freeze fix (the Mobile 2.0 fix was released 12-14, desktop is separate); the taxi tab sign-in fix. |
| **Readiness** | **Backend fix first.** |

> Both current Game Day boards fail the page's first job: neither lets an owner set a lineup. The revision-2 board hides "Lineup" behind a button and shows no bench or status. This is the first refinement for Game Day (see [Document 3](03_COMPONENT_AUDIT.md)).

---

## 4. Players

**Path · audience:** `/players`, `/players/:id` · everyone; owner actions require sign-in.

**Purpose:** find any player and understand him: production, contract, availability and history.

**Questions it answers:** Who is this, who owns him, what does he cost, how is he producing, and can I get him?

| Item | Shown by default | Readiness |
|---|---|---|
| **Browse & Search** (default) | Searchable list with position, NFL team, franchise (or "Free agent"), contract, status, this season's points. | **Integration.** Season and league are hard-coded in the current workbench; list reads are expensive (#1315). |
| **Player page** | Overview only: header (owner, contract, status), a stat line, the weekly chart, contract summary, next games. Tabs: Contract · Game log · Schedule · News · History · Compare. **Each tab holds its own content** (the revision-2 board renders every tab on Overview; that is the main refinement). | **Integration + Backend fix first** (playoff weeks, injury staleness). |
| **Compare** | Up to four players, same season and scoring era. | **Integration.** |
| **Shortlists** | Private lists that feed the Auction and Rookie Draft queues. | **New build.** Local or synced storage is a decision (sign-in). |
| **News & Injuries** | Latest news and injury status. | **Decision first.** The news source's terms must be checked. |

| | |
|---|---|
| **Actions** | Add to shortlist; Bid or Add (→ Market); Propose trade (→ Trade Builder with him selected); contract action (→ Front Office, own players only). |
| **Filters and sorting** | Position (offense, IDP, K, P all first-class), NFL team, availability, franchise, contract type, status; sort by any column. |
| **For another team's player** | The owning franchise, his contract and whether he is on their trade block. |
| **Owner · Commissioner · Signed out** | Signed out: read only, no actions. Owner: actions above. Commissioner: same. |
| **Not shown** | xFP values (not approved); the dynasty value blend and APW for owners until ruled. |

---

## 5. Market

**Path · audience:** `/market` · owners.

**Purpose:** acquire players during the season: blind bids, first-come adds and trades.

**Questions it answers:** Which window is open right now? What can I afford and how many spots do I have? Did my bids win? What offers are waiting?

**Lead element:** a status strip (cap room, roster count, current window and its countdown, all from the server) above the free-agent pool.

| Tab | Shown by default | Readiness |
|---|---|---|
| **Free Agents** (default) | Pool with position, NFL status, bye, kickoff lock, recent production **counting only games in the window** (today "Last 4 PPG" averages games played, so one-game players rank first). Bid or Add per row. | **Integration.** Desktop has no free-agent screen today (it opens the old phone page). |
| **My Bids** | Blind-bid groups: order, amounts, paired drops, and the checks run before submit. A shared drop is a note, not a block (released 12-10). | **Integration + Backend fix first.** The safeguards run only in the app; the server check is advisory. |
| **First-Come Adds** | Leads on Tuesday and Wednesday, until each player's kickoff. | **Backend fix first.** The server has no cap or roster check for first-come adds; the kickoff lock lets unknown times through. |
| **Trade War Room** | Builder · Offers (in, out, pending) · Trade Block · My Trade History. The builder shows both rosters, the partner's block, lineup impact by position and resulting cap room. | **Backend fix first.** A desktop counter-offer leaves the original pending; the server does not read the trade lock. |
| **Waiver Results** | Last run's results for me and the league: who won, at what price, which of my bids lost and why. | **New build.** MFL clears the bid plan after the run, so a snapshot is needed. |

| | |
|---|---|
| **Seasonal states** | Waiver windows by day: by rule, Tuesday is first-come adds and blind bids open Thursday. The chip must come from the server's live state, never a date guess. Offseason: trades only; the pool links to the Free Agent Auction. |
| **Owner · Commissioner · Signed out** | Signed out: the pool, read only. Commissioner: same as an owner, plus the trade review queue in the workspace. |
| **Keeps (today)** | Blind-bid groups and checks, trade builder, offers, trade block, trade history. |
| **New** | Status strip; Waiver Results; lineup impact in the builder (exists in Mobile 2.0). |
| **Warn the owner** | The trade block writes to MFL and posts publicly to Discord; the screen must say so before posting. |

---

## 6. Rookie Draft

**Path · audience:** `/rookie-draft` · owners.

**Purpose:** prepare for, run and review the rookie draft.

**Questions it answers:** Which picks do I own, and where do they fall? Who is available? When am I on the clock? What did each team take?

| Tab | Default when | Shown by default | Readiness |
|---|---|---|---|
| **Prep** | January to draft day | **Pick ownership grid** (every team, every round, with "from" notes), my picks with slot salaries, big board, my queue, open taxi spots (rounds 2–6 are taxi-eligible), Round 6 drawing status. | **Backend fix first.** "Projected Slot" is inferred from standings, which breaks the rule that slots come only from MFL draft results; remove it. The Round 6 shuffle has unequal odds. |
| **Draft Room** | Draft day | Clock, board, best available, queue, make pick. | **Backend fix first.** The Round 6 IDP-only block lets picks through on a lookup error; no read-back from MFL after a pick. Autopick message is misleading. |
| **Results** | After the draft | The class by team, rookie contracts, a "Mine" view, all rounds. | **Ready** (facts). Grades: **Decision first.** |
| **Past Drafts** | — | → League › History › Drafts. | **Integration.** |
| **Rules** | — | → Rules & Help, rookie draft section. | Ready. |

| | |
|---|---|
| **Actions** | Reorder queue; make pick; trade a pick (→ Trade Builder with the pick preloaded). |
| **Optional** | Mock draft ⊕ (**Decision first**: it relies on a file keyed to owners that needs a privacy review); draft history per pick ⊕. |
| **Owner · Commissioner · Signed out** | Signed out: board and results only. Commissioner: draft settings and Round 6 drawing in the workspace. |
| **Keeps (today)** | Draft hub, pick clock, queue, board, results, pick trading. |
| **Restore from revision 1** | Pick ownership grid; "Your picks" view; rounds 3–6 in results. |
| **Depends on** | 2027 draft date in the calendar; data and league ID not hard-coded to 2026; the big-board generator checked into the repo and scheduled. |

---

## 7. Free Agent Auction (and Expired Rookie Auction)

**Path · audience:** `/auction` · owners.

**Purpose:** prepare for and run the summer auction, and the Expired Rookie Auction in May.

**Questions it answers:** How much can I spend, and on how many players? Who will be in the auction? What did similar players cost? Am I winning? Do I still have to nominate today?

**Lead element:** during the auction, my open bids and the nominate action; before it, the spending-power ledger.

| Tab | Default when | Shown by default | Readiness |
|---|---|---|---|
| **Prep** | Season end to auction start | **Spending power** ledger (cap, committed, adjustments, room, reserve, max bid, explained line by line), shortlist, lineup needs, candidates with **contract type** (tagged must enter, extension-eligible may not, rookies go to the Expired Rookie Auction). | **Decision first.** The max bid has two readings ([Appendix A](06_DECISIONS.md#appendix-a--maximum-bid-160k-vs-161k)). |
| **Auction Room** | During the auction | Open auctions, my bids (winning or outbid), **Nominate** with "Nominations left today: n" and whether I am still required to nominate, closing next, recently won sales. "Budgets now" ⊕: room, max legal bid and open spots for every team. | **Integration + Decision first.** The eligibility check lets bids through when it cannot read data; desktop Nominate still opens MFL's page, which skips the two-per-day limit. |
| **Results** | After the auction | Acquisitions with current contract after MYAC, spend by team, my ledger. Link to Front Office › Contract Actions for contract lengths (only during the August–September window). | **Backend fix first.** The MYAC hand-off is a held receipt with no notice to the owner. |
| **Comparables** | Always | Past prices by position and tier. | **Ready** (precomputed file). |
| **Expired Rookie Auction** | May | Its own prep, room and results. | **Backend fix first.** Its no-drop check lets drops through on a lookup error. No board exists yet. |

| | |
|---|---|
| **Actions** | Nominate; bid; add to shortlist. |
| **Owner · Commissioner · Signed out** | Signed out: open auctions and results, read only. Commissioner: auction settings and calendar in the workspace. |
| **Keeps (today)** | Auction hub, spending power, outbid list, open-auctions table, comparables, team budgets. |
| **Restore from revision 1** | Nominate and nominations left; contract type column; "Just won"; full candidate lists (not capped at 18). |
| **Depends on** | Max-bid ruling and a separate server correction; 2027 auction dates entered; IR treatment ruling. |

---

## 8. Statistics

**Path · audience:** `/stats` · everyone.

**Purpose:** research player production under UPS scoring.

**Questions it answers:** Who is producing at each position, over what span? How do two players compare? What does a metric mean, and how reliable is it?

**Lead element:** the research table.

| Tab | Shown by default | Readiness |
|---|---|---|
| **Research Table** (default) | Every scored position; custom columns; filters; sorting; saved views; CSV export. Clicking a player opens the player slide-over; a separate checkbox adds him to Compare. Opens on the owner's most-used position, not always RB. | **Ready** (table). The player drawer is **Backend fix first** (about 84,000 rows read per open, #1315). |
| **Leaders** | Season and weekly leaders by position. | **Integration.** Playoff weeks need a ruling (#1307). |
| **Compare** | Up to four players; guards against comparing across scoring eras; "not qualified" state. | **Integration.** |
| **Charts** | Scatter and trends from the current table selection, with axis values, medians as reference lines and labels. | **Ready**, estimates labeled. |
| **Methods & Glossary** | Each metric: definition, source, coverage, approval status. | **New build** (content). |

| | |
|---|---|
| **Not shown** | xFP values (not approved). Scarcity by "rank 1 minus rank 12" (invalid method). Replacement level (proposal only). Single-week records until corrected (wrong for WR, K and DB). Points per $1K is descriptive only, never a grade. |
| **Data gaps** | Sack fumbles, safeties, blocked kicks and 2026 routes are not in the database; coverage is shown on Methods. |
| **Owner · Commissioner · Signed out** | Same for all; saved views sync only when signed in. |

---

## 9. League

**Path · audience:** `/league` · everyone.

**Purpose:** the league's shared record: standings, scores, franchises, transactions, history and calendar.

| Tab | Shown by default | Readiness |
|---|---|---|
| **Standings** (default) | Division, overall, All-Play; playoff picture ⊕. | **Ready** (current season). Historical seeds: **Backend fix first** (#1329). |
| **Scores & Schedule** | Every week, every matchup. Shares data with Game Day. | **Integration.** |
| **Playoff picture and forecast** ⊕ | Clinch and elimination; forecast labeled as an estimate with its update time. | **Decision first.** The forecast has been stale since week 11. |
| **Franchises** | One page per franchise: identity, roster, cap outlook, picks, history, head-to-head against me. | **New build.** Attribution rulings needed. |
| **Transactions** | Every move, filterable by type, team and week, including contract moves. | **Integration.** Contract moves need an owner-readable source; moves made directly in MFL are missing from the contract log. |
| **History** | Champions · Records · Rivalries & Head-to-Head · Drafts · Auctions · Trades · Contracts · Season by Season. Each sub-tab holds only its own content. | **Integration / New build.** Head-to-head data exists only for 2012 and 2020–2026; the gap is stated inline. |
| **Calendar** | Every league date from the one deadline source; subscribe link. | **Backend fix first.** No 2027 events yet (#1750, #1751). |

| | |
|---|---|
| **History rules** | Champions shows the table, a caption and an optional chart; nothing else. Franchise records are "slot" records (a franchise can change owners); the caveat is shown. Records across scoring eras are split or normalized. No owner names; a withheld name shows as "Name withheld" with a footnote. |
| **Owner · Commissioner · Signed out** | Same for all. Head-to-head "against me" needs sign-in. |

---

## 10. Utility bar, Settings, Rules & Help, Commissioner

| Item | Purpose and default | Readiness |
|---|---|---|
| **Search** | One box for players, franchises, pages, rules and Classic MFL names ("Lineup Submission" finds Game Day › Lineup). Grouped results. | **Integration** (players, rules exist) / **New build** (franchise and feature index). |
| **Needs You** | Action items with deadlines; the same list leads Home. | **Integration + New build.** No notification store; held receipts not readable by owners. |
| **Calendar** | The next 30 days from the one deadline source. | **Backend fix first** (2027 dates). |
| **Rules & Help** | Searchable rulebook, "Where did everything go?", how-to guides, glossary. Reuses the Mobile 2.0 rules search. | **Integration.** Desktop has no rules page today. |
| **Settings** | Appearance: theme (**Light, Dark, High Contrast**) and density (Comfortable, Compact). Notifications. Saved views. Accessibility. | **Integration** (theme) / **New build** (density, notifications). Desktop theme resets each season today. |
| **Classic MFL ↗** | Opens MFL's own pages (what Lite Mode shows today). | **Decision first** (see [Document 6](06_DECISIONS.md), D2). |
| **Sign out** | — | Depends on the sign-in decision. |

> **Lite Mode is not Light theme.** Lite Mode = factory MFL, reached through Classic MFL. Light = a Desktop 2.0 theme.

**Commissioner workspace** `/commissioner` (commissioner only):

| Tab | Purpose | Readiness |
|---|---|---|
| Held Requests | Approve, apply or decline owner requests, with notes; the owner sees the outcome. | **Decision first, then Integration.** |
| Contract Log | Every submission and its outcome. | **Integration.** |
| Trade Review | Staged and three-team trades. | **Integration.** |
| Calendar & Deadlines | Set the dates that drive every countdown and gate, including each season's contract deadline. | **Backend fix first.** |
| Data Quality | Integrity checks and reconciliation flags; endpoint health moves here from Home. | **New build.** |
| Rulings | Lineup rulings, forfeits, flags. | **Integration + New build.** |
| Franchise Appearance (admin) | §11. | **Decision first.** |
| Announcements | Site notices; UPS Center links. Weekly UPS Center announcements go to #ups-wire only. | **Decision first / Integration.** |

**Depends on (all of §10):** the hosting and sign-in decision ([Document 6](06_DECISIONS.md), D1). If Desktop 2.0 leaves MFL's frame, the commissioner needs a sign-in design that does not exist today.

---

## 11. Franchise Appearance (requirement only; not to be built yet)

**Path · audience:** `/settings/franchise-appearance` for owners (own franchise); commissioner admin for any franchise. Shared with Mobile 2.0.

**Working direction (Keith, 2026-12-16):** owners update their artwork, drag and reposition the icon, adjust crop and zoom, and choose franchise colors; the commissioner has equivalent administrative controls. The **UPS league logo** is a separate league-level asset controlled by the commissioner only, never by franchise owners.

**Purpose:** let each franchise control its own identity (mark, banner and colors) safely, replacing the hard-coded crops and derived palettes in the studies.

### 11.1 What MFL supports today (verified 2026-12-15)

- MFL stores a franchise **icon** (small), **logo** (large), **name** and **abbreviation**. It has no colors and no crop.
- Owners upload on MFL's Franchise Setup page only if the commissioner allows it. Only the commissioner's franchise import can write these fields by API, and whether it accepts image fields is unverified.
- MFL keeps a record per season, but files can be overwritten in place, so an MFL image address is not a stable identity.
- MFL images send no cross-origin header, so a browser cannot crop them directly; they must be copied through the server.

### 11.2 Requirements

| Requirement | Detail |
|---|---|
| Upload | Mark and banner; PNG, JPEG or WebP checked by file content; size and pixel limits; SVG and animated images refused. |
| Crop, zoom, pan | Drag to position, zoom slider, fixed shapes for mark (square) and banner (ratio set by Gate 1B, stored so it can change later). Warn when the crop will look blurry. |
| Colors | Primary and secondary (optional accent) by picker or hex; "suggest from my art" as a starting point only. |
| Contrast | Computed per theme by one shared function (the Mobile 2.0 team-color function): text ≥ 4.5:1 (7:1 in High Contrast), marks ≥ 3:1, and a fallback when two franchises' colors are too close. Color is never the only cue. |
| Preview in context | Standings row, matchup header (both teams), dense table row, franchise page banner, Mobile 2.0 team tile, Discord thumbnail; each in Light, Dark and High Contrast; signed-out and member views. |
| Reset | To the MFL art, or to any earlier version. |
| Permissions | Owner: own franchise only, proven from the session, never from the request. Commissioner: any franchise, recorded as acting for that franchise; can hide a version from public pages. Signed out: public versions only. |
| History | Versions stamped by season; history pages show the art each franchise had **that season**. Past seasons seeded once from MFL's per-season exports. |
| Audit | Every change records who, when, before and after. Owners see their own history. No IP addresses stored. |
| Privacy | Originals stored privately; derivatives stripped of location and metadata. A version that contains a person or a name is shown to members only; public pages show the mark-only or text fallback. Never children's images on a public page. **Superseded 2026-12-18 by D5 (R14):** owner-approved artwork, including names or likenesses, may be public; no separate artwork consent. Kept: originals private, metadata stripped, and never children's data (R10 §13). |
| Storage | Not the public repository (git keeps images forever). A private storage bucket served through the server is the recommended option. |

### 11.3 Recommended authority (decision D4 in [Document 6](06_DECISIONS.md))

**Hybrid:** UPS holds the authoritative identity for UPS pages (both desktop and Mobile 2.0, through one shared resolver). MFL's art is imported as the starting point and the fallback. A change made in MFL is flagged ("Changed in MFL on <date>: adopt or ignore"), never applied automatically. Pushing UPS art back to MFL is deferred until it is proven in the test league and Keith approves.

**Blockers:** the sign-in decision (owners and commissioner); a privacy review of the current banners before any public use (several print an owner's name, and at least one appears to show a real person).

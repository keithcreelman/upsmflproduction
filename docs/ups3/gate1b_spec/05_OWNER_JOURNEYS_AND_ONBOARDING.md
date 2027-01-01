# Document 5 · Owner journeys and onboarding

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Page names follow [Document 1](01_PRODUCT_MAP.md).

**Status:** proposal. The journeys describe the intended Desktop 2.0 experience. Each one also says what happens **today**, so the gap is visible. Where an action writes to MFL, the write behavior is the existing behavior. Desktop 2.0 changes how it is presented, never the rule.

---

## 1. The three outcomes every action ends in

Every action that changes league data ends in one of three plain outcomes, shown in the same words everywhere. Mobile 2.0 uses this wording today.

| Outcome | What the owner sees | What it means |
|---|---|---|
| **Applied** | "Done. MFL shows the change." | UPS wrote it to MFL and read it back. |
| **Sent to the commissioner** | "Received [time]. The commissioner enters this change; nothing has changed yet." | A receipt is saved. The owner can see it under Front Office › Contract Actions › My requests. |
| **Not changed** | "Nothing was changed: [reason]." | Refused before any write (rules, deadline, price moved), or MFL refused it. |

A fourth state exists only when the answer is lost: **"Sent, not confirmed. Don't send it again; check again in a minute."** The page then checks MFL by itself.

Before the owner confirms, the confirm step always says which outcome to expect: "This applies immediately" or "This is sent to the commissioner." That ends today's desktop problem, where a confirm sheet says a request "will write to MFL" and then only a receipt is saved.

---

## 2. Common journeys, start to finish

Each journey lists the clicks, what the owner sees at each step, and how they learn the result. "Today" names the current path.

### J1 · Set my lineup (weekly, in season)
1. **Home** shows "Lineup: 1 problem" in Needs You. Click it → **Game Day › Lineup**, this week.
2. The page shows the 18 slots grouped Offense, K/P and Defense. Any problem is marked on its slot: an empty slot, a player on bye, Out, or already locked.
3. Click a slot → eligible bench players for that slot, with projection and kickoff time. Pick one.
4. **Save lineup** → the confirm step shows the changes → Save.
5. Result: **Applied** ("MFL shows your lineup"), and the problem disappears from Needs You.

Today: Game Day, phone or Mobile 2.0, or MFL's Lineup Submission. All write to MFL directly.

### J2 · Follow my scores on Sunday
1. **Game Day › My Matchups** (the default in season) shows my 2–3 opponents in one row: score, projected final and players still to play.
2. Click a player → box-score slide-over: NFL stat line, UPS points and the scoring breakdown.
3. Click an opponent → matchup detail: both lineups side by side.

Today: Game Day and MFL Live Scoring.

### J3 · Extend a player (contract season)
1. **Front Office › Roster & Contracts.** Rows that can take an action carry a chip ("Extend", "Tag candidate", "Rookie option"). Filter: *Eligible for an action*.
2. Click the player → player slide-over opens on **Contract**: current deal, years left, guarantees, and **What you can do now**, with the deadline.
3. Click **Extend** → the extend modal:
   - **eligibility**, each check in plain words (final year, on your roster, not already extended, loaded-contract limit, deadline);
   - the **options with exact cost** (1 more year at $X; 2 more years at $Y per year; loaded split if allowed);
   - the **cap effect** for this season and the next two;
   - the **exact new contract line** that will be written;
   - **what will happen:** "Applies immediately" or "Sent to the commissioner".
4. **Confirm** once (the button locks until there is an answer).
5. Result in one of the three outcomes. The request and its outcome appear in **Front Office › Contract Actions › My requests**, and the cap plan updates.

Today:
- **Phone and Mobile 2.0:** the owner extension route writes to MFL and reads back ("Extended: MFL shows his new contract").
- **Desktop Front Office:** saves a receipt for the commissioner, but its confirm text says it will write to MFL.
- **The owner cannot see the held receipt afterwards:** only the commissioner's Contract Log shows it.

Desktop 2.0 uses the owner route and shows the receipt to the owner. No new rule is involved and containment does not change.

### J4 · See the cap consequences before deciding
1. **Front Office › Cap Plan** shows this season and the next two: committed, room, and the biggest changes.
2. **Try a change** ⊕ → pick a player and an action (extend, drop, restructure). The plan shows the before and after side by side. Nothing is sent.
3. **Save as scenario** keeps it on this device. **Take this action** opens the same confirm modal as J3.

Today: Front Office Cap Planning has saved scenarios (local only).

### J5 · Tag, restructure, MYM, MYAC, rookie option
These follow J3 exactly: player slide-over → action → modal (eligibility, cost, cap effect, outcome) → result → My requests. Today's outcome per action:

| Action | Today's owner outcome | Desktop 2.0 |
|---|---|---|
| Tag | Sent to the commissioner (receipt) | Same, stated up front |
| Restructure | Sent to the commissioner (receipt) | Same, stated up front |
| MYM | Applied through the owner MYM route (enabled for the league); receipt fallback | Same |
| MYAC | Sent to the commissioner (receipt) | Same, stated up front |
| Rookie option | Desktop only. Owner submissions are refused and nothing is saved; a fix that saves a receipt is in review (#1749) | Shown once that fix is released |

### J6 · Drop a player, or move him to IR or taxi
1. Player slide-over → **Drop** (or **Place on IR**, **Move to taxi**).
2. The modal shows the cap penalty estimate, the roster count after, and any rule that blocks the move (for example, taxi eligibility).
3. Confirm → **Applied**. Roster moves write to MFL.

### J7 · Place blind bids (Thursday to Sunday)
1. **Market › Free Agents**. Filter by position, sort by recent points. Click **Bid**.
2. The bid goes into **Market › My Bids**, into a group. Each group is a ranked list: the owner wins at most one player per group, and the order decides, not the amount.
3. Each group shows the drop if won, plus checks in plain words:
   - **fits** your room;
   - **can never fit** (that group is held);
   - **same drop as another group** (a note, never a block);
   - a full roster needs a drop.
4. **Submit groups that fit** → fresh read of pending bids from MFL → one send → **Applied** per group.

Today: phone and Mobile 2.0 (desktop bid writes were removed in August 2026). Desktop 2.0 must carry the Mobile 2.0 safeguards, or move them into the server, before desktop bidding returns.

### J8 · Add a free agent first-come (Sunday after the run)
**Market › First-Come Adds** → **Add** → choose a drop if the roster is full → confirm → **Applied**. The new contract is always $1K, one year.

### J9 · Make, answer or counter a trade
1. **Market › Trade War Room › Builder**: pick the team, add players, picks or cap money from either side.
2. The page shows each side's contracts by season, the **three-season cap impact** for both teams, and the **checks** (cap, roster limits, loaded contracts, lineup advisory, trade deadline).
3. **Send** → the confirm modal → **Applied** ("Offer sent; it's in MFL's pending trades").
4. The other owner sees it in **Offers** (and a Discord DM that links straight there), and can **Accept**, **Counter** or **Reject**. Accept re-runs the checks.

Today: the desktop Trade War Room, Mobile 2.0 and the phone.

### J10 · Free Agent Auction
1. **Prep** (June–July): spending power (the maximum bid, with its arithmetic), shortlist, lineup needs, comparable prices.
2. **Auction Room**: what closes next, where I lead or am outbid, and nominations owed today. **Nominate** and **Bid** use the confirm modal.
3. **Results**: what I won and what it cost, beside the rest of the league.

### J11 · Rookie Draft
1. **Prep**: build a queue from the big board; see my picks and their slot salaries.
2. **Draft Room**: when I'm on the clock, Needs You and Discord tell me. Pick from my queue or best available → confirm.
3. **Results**: my class and their rookie contracts.

### J12 · Check the playoff picture or history
**League › Standings** → **Playoff picture** ⊕ · **League › History** → Champions, Records, Rivalries, Season by Season.

### J13 · Look up a rule
**Search** "tag price" → the rule section in **Rules & Help**, with a link to the page where the rule is used (for example Front Office › Contract Actions).

### J14 · Change my franchise appearance
**Account menu › Franchise Appearance** → upload icon or banner → drag and zoom → pick colors (the contrast check runs live) → preview in standings, a matchup, a table and the franchise page → **Save**, or **Reset to current artwork**. This is a requirement only; it is not built (Document 2 §11).

### J15 · Go to Classic MFL
**Account menu › Classic MFL ↗** (also in the footer) opens the same league in MFL's own pages, in a new tab.

Two things the owner is told on the way out: Classic pages are MFL's own, so actions taken there (trades, add/drop, MFL's auction page, the draft room) do not go through UPS checks; and the UPS contract popup still works there (today it also offers contract and roster actions in Lite Mode; whether Classic keeps them is decided with D3). How the link reaches factory MFL while MFL's pages still carry the old UPS header is decision D2 in [Document 6](06_DECISIONS.md#d2--what-classic-mfl-opens).

---

## 3. Classic MFL to Desktop 2.0: "Where did everything go?"

| In Classic MFL (or today's UPS page) | In Desktop 2.0 |
|---|---|
| Lineup Submission | Game Day › Lineup |
| Live Scoring | Game Day › My Matchups (mine) · Game Day › Scoreboard (everyone) |
| Add/Drop Players | Market › Free Agents (bids) · Market › First-Come Adds |
| Blind Bid Waiver Request | Market › My Bids |
| Propose Trade · Pending Trades · Trade Bait | Market › Trade War Room › Builder · Offers · Trade Block |
| IR / Taxi Squad moves | Player slide-over actions (from any page), or Front Office › Roster & Contracts |
| Rosters (all teams) | League › Franchises |
| Standings · Schedule | League › Standings · League › Scores & Schedule |
| Transactions | League › Transactions |
| Draft Room | Rookie Draft › Draft Room |
| Auction Room | Free Agent Auction › Auction Room |
| Player Search / Stats | Players (finding a player) · Statistics (research) |
| League Calendar | Calendar (utility bar) · League › Calendar |
| Message Board | Discord ↗ (UPS's community lives there) |
| Franchise Setup (name, logo) | Account menu › Franchise Appearance (proposal) |
| Today's UPS Home Hub | Home |
| Today's UPS Front Office / Roster Workbench | Front Office |
| Today's UPS Rookie Draft Hub · Auction Hub | Rookie Draft · Free Agent Auction |
| Today's Lite Mode | Classic MFL ↗ |

This table becomes a page in **Rules & Help**. Search also answers the Classic MFL names: typing "lineup submission" opens Game Day › Lineup.

---

## 4. Onboarding and discoverability

| Element | What it is | Default |
|---|---|---|
| **First-use tour** | Optional. Five short steps (Home → Needs You → Front Office → Game Day → Classic MFL link), skippable, replayable from Rules & Help, never shown again at sign-in once dismissed | Shown once per owner |
| **"Where did everything go?"** | The table in §3, with a search box | Linked from the tour and from Rules & Help |
| **Contextual help** | One-line "?" popovers on rule-driven numbers (max bid, cap room, tag price, earned salary), each linking to the rule | Next to the number |
| **Familiar words** | Use league vocabulary (blind bids, first-come, taxi, MYM, MYAC, ERA) and spell it out once per page | Everywhere |
| **Empty states** | Say why something is empty and when it fills ("No offers. Trading reopens Jan 8.") | Everywhere |
| **Search** | Players, franchises, pages, rules, and Classic MFL page names | Utility bar |
| **Classic MFL** | One click, always | Account menu and footer |

---

## 5. Testing the journeys with owners who aren't in development sessions

- **Who:** 3–4 owners who have not seen the studies, on their own devices (at least one on a laptop at 1366 px wide, and one who mostly uses Classic MFL).
- **How:** a moderated 20-minute session on a clickable preview with **test-league data only**. Give the task, not the path ("Extend Puka Nacua for one year and tell me what your 2028 cap will be"). No hints.
- **Tasks:** J1, J3 (with J4), J7, J9, J13, plus finding "Pending Trades" by its Classic MFL name.
- **Measures:**
  - completed without help (yes/no);
  - wrong turns;
  - time;
  - whether the owner can say, afterwards, whether the action was applied or sent to the commissioner.
- **Pass bar:** every task completed by at least 3 of 4 owners. Any outcome misunderstood is a fail, whatever the time.
- **When:** after page specifications are approved and before Gate 2. This is a preview test, not a production change.

**Navigation success (Keith, 2026-12-16)** is measured on real owner workflows (can an owner finish the task unaided, and how long did it take), not on click counts. "Two clicks" is a guide for common tasks; complex decisions may properly take several steps. The goal is that owners discover most functionality without the commissioner's help.

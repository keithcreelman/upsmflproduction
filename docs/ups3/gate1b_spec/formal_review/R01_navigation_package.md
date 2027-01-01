# Formal review R01 · Navigation and site architecture

> **Decision queue CLOSED 2026-12-17.** Keith ruled on all eleven decisions (§18). The final rulings in §18 supersede the recommendations and open questions earlier in this document. Gate 1B as a whole is not approved.

UPS Desktop 2.0 (#1739). Prepared 2026-12-17 for Keith's structured commissioner review. **Design only.** Gate 1B is under review. Gate 1C, Gate 2, implementation, merging and deployment are not authorized. #1754 stays unmerged.

**Status today:** the navigation was **accepted as the working baseline** on 2026-12-16 ([area review 00](../area_reviews/00_navigation_and_site_structure.md)). That was a working-direction acceptance, **not formal approval**. This package is the evidence for the formal decision. Its visuals are a private study (five frames); the link is kept privately.

---

## 1. Purpose and primary owner journeys
Navigation must let an owner who knows MFL, the current UPS desktop or Mobile 2.0 find every task, all year, without relearning the site each season. Primary journeys: the twelve in §6.

## 2. Current functionality (three products)
| Product | How owners navigate today |
|---|---|
| **UPS desktop** (inside MFL; header code read 2026-12-16) | Top header: Home · Game Day · UPS Center · Front Office · Trade War Room · Player Acquisition · Rookie Draft Hub · Auction Hub · Standings · Stats · Commish Settings (commissioner) · MFL Legacy Links menu · Lite Mode. MFL's own menus are underneath |
| **Mobile 2.0** (code read 2026-12-17) | Bottom bar: **Home · Lineup · Rosters · Contracts · Live Scoring**, plus More (sign-in, rules). Home tiles reach Events (Free Agent Auction, Expired Rookie Auction, Rookie Draft, tagging and deadlines), Market (waivers, trades), Standings, Stats, Taxi & IR. **Correction:** area review 00 §9 described Mobile 2.0 as four tabs (Home, Team, Market, League). That is not what the current code shows |
| **Classic MFL** | MFL's factory menus. Lite Mode (a per-browser setting on one MFL host) hides all 34 UPS blocks |

## 3. Proposed Desktop 2.0 navigation (sitemap: visual frame A)
Four layers:
1. **Utility bar:** Search, Needs You, Calendar, Rules & Help, UPS Center ↗, account menu, Commissioner (commissioner only).
2. **Nine destinations:** Home, Front Office, Game Day, Players, Market, Rookie Draft, Free Agent Auction, Statistics, League.
3. **Page tabs:** each with its own address.
4. **Footer:** Classic MFL ↗, UPS Center ↗, Discord ↗, Mobile 2.0, About this data.

Shared objects:
- player slide-over → full player page;
- franchise slide-over → League › Franchises page;
- one confirm modal;
- the deadline chip;
- saved views.

Seasonal workspaces are Rookie Draft (Prep, Draft Room, Results, History; plus the commissioner console and TV presentation) and Free Agent Auction (Prep, Auction Room, Results, Comparables, Expired Rookie Auction). The commissioner workspace is listed in [area review 10 §5](../area_reviews/10_utility_commissioner_onboarding.md). The full tab list is [Document 1 §3](../01_PRODUCT_MAP.md).

## 4. Coverage: today → Desktop 2.0 (visual frame B)
| Change | Items |
|---|---|
| **Retained** (same name) | Home, Game Day, Front Office |
| **Renamed** | Rookie Draft Hub → Rookie Draft; Auction Hub → Free Agent Auction (ERA becomes its tab); Stats → Statistics; Lite Mode → Classic MFL ↗ (Light is a theme) |
| **Merged / consolidated** | Trade War Room + Player Acquisition → Market. Commish Settings + Trade Review Queue → Commissioner workspace. MFL Legacy Links → each task's own page, with every MFL page still reachable via Classic MFL ↗ |
| **Moved** | Standings → League › Standings. UPS Center: top nav → utility bar, Home editorial and footer |
| **New on desktop** | Players (Mobile 2.0 has it), Rules & Help, Search, Needs You, the Calendar panel, the commissioner Overview |
| **Removed** | None by ruling. The Gate 1A cross-check (register §3) found **14 capabilities with no Gate 1B home**. Each is assigned to its area's package. The one touching navigation is **"Become Commish"**, which goes to the commissioner entry in the utility bar |
| **Deferred** | Franchise Appearance (requirement only, D4/D5) |

## 5. Challenges to the proposal (my own assessment, not a defense)

**C1 · Are nine destinations right?** Nine is the upper limit. It fits at 1280 px and at 1024 px only with tight spacing. Two of the nine (Rookie Draft, Free Agent Auction) are busy for a few weeks a year.
- **Alternative 8:** one "Draft & Auctions" destination holding Rookie Draft, Free Agent Auction and Expired Rookie Auction.
- **Alternative 7:** also merge Players and Statistics.
- **Assessment:** the draft and the auction are UPS's marquee events, with year-round research (history, comparables, pick ownership) and you want a marquee draft experience. Hiding them a level down costs discoverability in the weeks they matter. **Keep nine.** The genuine weakness: outside their windows, those two tabs are research pages most owners rarely open. That is acceptable, because the order never changes.

**C2 · Players vs Statistics.** This is the real confusion risk. Players (Browse), Market (Free Agents) and Statistics (Research Table) all list players, so "best available WR" has three plausible homes.
- **Assessment:** keep them separate, but give each one job:
  - **Players** answers "who is this and can I get him" (identity, contract, availability, actions);
  - **Statistics** answers "who performed" (research);
  - **Market › Free Agents** answers "add him now".
- Every list uses the same row component and the same Bid / Add / Trade-for buttons, and any player name opens the same player page.
- **Merging** Players and Statistics would make one huge page. It would also discard the accepted Statistics foundation.

**C3 · Market vs Free Agent Auction.** "Market" is ambiguous in July, when the auction *is* the market for free agents.
- **Assessment:** keep the names. Market is in-season acquisition and trades all year; the auction is a dated event. In July, Market › Free Agents shows "Waivers open after the auction" with a link to the auction.
- **Alternative:** rename Market to "Trades & Waivers". It is clearer, but longer, and it breaks alignment with Mobile 2.0's Market tile.

**C4 · Rookie Draft vs League (history).** The draft's history appears in both places: Rookie Draft › History and League › History › Drafts. Two copies drift apart.
- **Assessment:** one owner. Rookie Draft › History owns draft history, because owners research it while preparing. League › History › Drafts opens the same view.
- This revises Document 1 §3.6, where "Past Drafts → League". Auctions work the same way: FAA › Comparables and Results own auction history, and League › History › Auctions opens it.

**C5 · Calendar placement.** It appears in three places: the utility-bar panel (next 30 days), League › Calendar (the full year) and Commissioner › Calendar & Deadlines (editing).
- **Assessment:** this is correct. Each is the same source at a different depth.
- **Alternative:** a top-level Calendar destination (a tenth). Rejected: dates are glanced at, not worked in.

**C6 · Standings, playoff picture, forecast and history.** Playoff information appears in three places: League › Standings › Playoff picture, Game Day › Playoffs, and the Rookie Draft order.
- **Assessment:** split by time:
  - **Through week 14:** League › Standings shows the race (clinch and elimination from the server; the forecast is held for decision).
  - **Weeks 15–17:** Game Day › Playoffs shows the brackets, including the Hawktuah Bowl (the toilet bracket, picks 1.01–1.06), "my path" and what each result means for draft order.
  - **Rookie Draft Prep** shows the order as "estimate" until final.
- One shared "what each result means" component feeds all three. League history stays separate (League › History).

**C7 · UPS Center and UPS Wire.** UPS Center moved out of the top navigation into the utility bar, a Home editorial placement and the footer. You accepted that as the working direction, provided it stays discoverable.
- **Risk:** a utility-bar link is quieter than a top tab. The Home editorial placement carries the weekly issue.
- **UPS Wire** has no destination of its own. It appears in the Home pulse and on player pages.

**C8 · Commissioner access.** One utility-bar entry, shown only to the commissioner, plus a "Commissioner" link inside each seasonal page during its event (Rookie Draft console, auction views).
- **Assessment:** this is right for a single commissioner. Because you enter most draft picks live, the Rookie Draft console must also be reachable in **one** step from Rookie Draft on draft day, not only from the workspace.

**C9 · Is secondary navigation consistent?** Not fully today:
- League › History, Market › Trade War Room and the Standings views each add a third level;
- seasonal pages change their landing tab.

**Proposed rules:**
1. At most three levels: destination › tab › view.
2. The third level is always a row of view chips, never a second tab bar.
3. Tab order never changes. The season only picks which tab opens.
4. The address keeps the tab, so a bookmark or back button returns exactly.
5. The same name means the same thing on Desktop and Mobile.

## 6. Year-round behavior (visual frame D)
The nine destinations never move or rename. Home always comes first, and its lead section follows the phase.

| Phase | Lead and cue |
|---|---|
| Regular season | Lineup status, bids losing, offers |
| Playoffs and Hawktuah Bowl | Bracket path and draft-order effect |
| Contract offseason | Contract deadlines |
| Expired Rookie Auction | "Live" on Free Agent Auction |
| Rookie Draft | "On the clock" or "Live" on Rookie Draft |
| Free Agent Auction | "Open" or "Live" |
| Preseason | Cutdown, MYAC, first waiver run |

Cues are used sparingly, per your ruling.

## 7. Owner journeys (visual frame E)
Meaningful interactions are counted from Home. Fewer clicks is not the goal; finding the right place is.

| # | Journey | Path | Steps | Ambiguity |
|---|---|---|---|---|
| 1 | Set a lineup before kickoff | Home (Needs You) → Game Day › My Matchups → edit inline → Save | 4 | Same editor as the Lineup tab |
| 2 | Find and acquire a waiver player | Market › Free Agents → filter → Bid → bid group (drop, order) → Submit | 6 | Players and Statistics also list available players; all Bid buttons go to Market › My Bids. Native desktop bids wait on backend validation |
| 3 | Research a player and his contract | Search → player page → Contract | 3 | A name always opens the same player page |
| 4 | Prepare a trade | Player slide-over "Trade for" → Builder (preloaded) → assets → cap check → Send | 5 | Picks are in Front Office and in the Builder; one trade engine |
| 5 | Current and future cap room | Front Office › Cap Plan | 2 | Three different numbers (cap room, auction spending power, maximum bid), each labeled |
| 6 | Extend an eligible player | Needs You → Contract Actions → Extend → terms → preview → Confirm | 5 | The outcome depends on D3 |
| 7 | Prepare for the Rookie Draft | Rookie Draft › Prep → My picks, prospects → queue | 3+ | The Players shortlist feeds the draft queue |
| 8 | Free Agent Auction | Free Agent Auction › Auction Room → nominate or bid → Confirm | 4 | Market points to the auction in July |
| 9 | Playoff scenarios and draft-pick effects | League › Standings (to week 14) or Game Day › Playoffs (weeks 15–17) | 2–3 | C6 |
| 10 | A past champion or old transaction | League › History › Champions; League › Transactions | 3–4 | Trades appear in both History › Trades and Transactions |
| 11 | A rule question | Rules & Help or Search → answer | 3 | A "?" on pages opens the same rule |
| 12 | Return to Classic MFL | Account menu or footer → Classic MFL ↗ | 2 | Opens in Lite Mode in a new tab, with a one-line note that UPS checks don't apply there |

**Highest-confusion journeys:** 2, 5 and 9. These are the ones to test with owners.

## 8. Transition and adoption (visual frame F)
A single welcome screen is **not sufficient on its own**. Owners who prefer Lite Mode want MFL as it is, and owners who move need to find things they already know. Proposed layers, none intrusive:
1. A welcome screen shown once, which can be reopened.
2. "Where did everything go?" in Rules & Help.
3. Search that knows MFL page names.
4. For the first season, a "formerly: Auction Hub" line on each renamed page.
5. A contextual "?" next to rule-driven figures.
6. A one-page guide that can be printed or shared in Discord.
7. Classic MFL ↗ always in the account menu and footer.

There is no tour and no pop-ups. Light is a theme; Lite Mode is reached through Classic MFL.

## 9. Alternatives considered
- Seven or eight destinations (C1).
- Seasonal destinations that appear only in season: rejected, because the navigation would change shape.
- An "Events" hub, as on Mobile Home: rejected for desktop for the same discoverability reason as C1.
- Calendar as a destination (C5).
- Market renamed "Trades & Waivers" (C3).

## 10. Dependencies, rules and data limits
- **D1** (hosting and sign-in: architectural direction only; authentication review first) decides the account menu, sign-out and how the commissioner entry is shown.
- **D2 Option A** decides what Classic MFL opens.
- The one deadline source drives the cues and landing tabs.
- **Not verified:** real Safari, phone widths of the shell, signed-in behavior.

## 11. Questions for Keith (answer individually)
| # | Question | Recommended | Why | Alternatives and consequences |
|---|---|---|---|---|
| N1 | Keep nine primary destinations? | **Yes, nine** | Draft and auction are marquee events with year-round research | 8 (Draft & Auctions merged): calmer bar, but the draft and auction are one level deeper in their weeks. 7 (also Players + Statistics): one very large page, and the Statistics foundation reworked |
| N2 | Players and Statistics: separate, each with one job (C2)? | **Separate, shared row component and buttons** | Clear jobs; keeps the accepted Statistics foundation | Merge: fewer places to look, a much heavier page |
| N3 | Keep the name "Market"? | **Yes, with the July pointer to the auction** | Matches Mobile 2.0; one word | "Trades & Waivers": clearer but longer, and breaks Mobile alignment |
| N4 | Draft and auction history owned by their event pages, with League › History opening the same views? | **Yes** | One copy, no drift; owners research during prep | League owns them: history in one place, but research is one step further away during prep |
| N5 | Playoff information split by time: Standings to week 14, Game Day › Playoffs in weeks 15–17 (incl. Hawktuah Bowl), one shared "what each result means"? | **Yes** | Matches what owners do each week | Everything in League: one place, but far from the weekly lineup |
| N6 | Calendar as a utility panel + League › Calendar + commissioner editing (no tenth destination)? | **Yes** | Dates are glanced at | Top-level Calendar: more visible, a crowded bar |
| N7 | Commissioner entry in the utility bar, plus one-step console links on seasonal pages during events? | **Yes** | Draft-night speed | Workspace only: tidier, slower on draft night |
| N8 | Adopt the five secondary-navigation rules (C9)? | **Yes** | Consistency across all nine | Leave it per page: flexible, inconsistent |
| N9 | Season picks the landing tab (order never changes)? | **Yes** | Time-sensitive work is easy to find | The same default all year: predictable, less helpful |
| N10 | Transition layers in §8 (welcome + guide + "formerly" lines + MFL-name search + Classic always visible)? | **Yes** | One welcome screen alone is not enough | Welcome only: lighter, risks lost owners |
| N11 | Use identical names on Desktop and Mobile 2.0 where the same thing appears? | **Yes** | One vocabulary | Separate vocabularies: each optimized, more confusing |

After N1–N11 are answered, a final step asks for the **formal navigation approval for Gate 1B** (yes, or changes).

## 12. Acceptance criteria (revised 2026-12-17: design vs implementation)
**Design acceptance** (can be judged now, from documents and static studies):
1. Every capability in today's desktop header, Mobile 2.0 and the Gate 1A inventory has a named home, or an individual disposition (§17).
2. The nine destinations are fixed in order and name all year (N1).
3. Every page and tab has an address in the design.
4. All twelve journeys have a complete path in the design, with no dead ends and each ambiguity named.
5. Classic MFL ↗ is in the account menu and footer on every page design.
6. Secondary navigation follows the pattern guide adopted in N8.
7. Season cues and landing defaults follow the priority adopted in N9.
8. Terminology matches Mobile 2.0 where the same thing appears (N11).

**Implementation acceptance** (cannot be marked passed from static studies; judged only on a built test version):
1. Real owner usability tests of journeys 2, 5 and 9, plus a Lite Mode owner.
2. Back, bookmarks and deep links restore the exact view.
3. Verified commissioner authorization for every commissioner entry.
4. Sign-in and sign-out under the D1 authentication review.
5. Real Safari and Chrome, desktop and phone widths.
6. Transactions completing end to end on test data: bids, adds, trades, contract actions.
7. Season cues switching from the one deadline source on the right dates.

## 13. Independent challenge
Keith will ask ChatGPT to challenge this package. I will answer each point, agreeing only where its argument is better, and record disagreements here with both positions.

---

## 14. Formal rulings · 2026-12-17

| # | Ruling (Keith) |
|---|---|
| **N1 · APPROVED** | Nine primary destinations: **Home · Front Office · Game Day · Players · Market · Rookie Draft · Auctions · Statistics · League**. "Free Agent Auction" is renamed **Auctions**. It holds the Free Agent Auction and the Expired Rookie Auction, each keeping its own rules and workflow |
| **N2 · APPROVED** | Players and Statistics stay separate. They share the player data, profile, table, research and comparison components. Players is scouting and discovery; Statistics is analytical research. No duplicate capabilities or inconsistent calculations |
| **N4 · APPROVED** | Draft and auction history are reachable from their event pages **and** from League › History. There is one underlying view for each capability, never two implementations |
| **N7 · APPROVED** | A dedicated commissioner entry, plus contextual access from each workspace. The live Rookie Draft console is especially important. All access is subject to **verified commissioner authorization** |
| **N11 · APPROVED** | Desktop and Mobile 2.0 use consistent terminology, definitions, data and rules. This does **not** mean identical navigation, layouts or interactions |

**Navigation principles (Keith):**
- Predictable order all year.
- Seasonal events are made more prominent without rearranging anything.
- Everything important is reachable when an event is inactive.
- Seasonal defaults never override bookmarks, saved preferences or the current navigation state.
- **League always provides standings, playoff scenarios and brackets.** Game Day may surface the same components during the playoffs; the information does not move seasonally.

**For the record (not reopening N1):** before the ruling I would have challenged "Auctions" on two points:
- In-season blind bidding is also bidding, so a new owner might look there for waivers.
- "Auctions" drops the words "Free Agent" that owners use today.

Both are handled without changing the ruling: the tabs are named "Free Agent Auction" and "Expired Rookie Auction", Market › Free Agents says where waivers are, and Search knows "Auction Hub". Gate 1A's argument for the rename also stands: one destination with two events is more honest than a name that covers only one.

## 15. Contradictions corrected (revision 2 of the visuals)
| # | Was | Now |
|---|---|---|
| 1 | The ERA row said "Sat before Memorial Day weekend" | The pool forms Fri 12:05 AM ET after the Thursday deadline; **nominations run Memorial Day Monday 6 AM → Thursday 6 AM ET** (the 2026-05-27 ruling; 08 §2) |
| 2 | Home said "bids losing" | Home shows only your own bids ("2 bids in"). Blind bids stay confidential and are never shown as losing (01 §11) |
| 3 | Game Day landed on Playoffs in weeks 15–17 | **My Matchups stays the default all season**, with a playoff strip linking to the bracket (03 §11). Brackets always live in League |
| 4 | The sitemap showed First-Come Adds as its own tab | **Merged into Free Agents** (06 §6): one pool, and the action button follows the window (Bid, Add, Locked) |
| 5 | The Classic MFL note said "actions there skip UPS checks" | Precise: MFL's own lineup, add/drop, trade and bid pages use MFL's rules, not UPS checks. The UPS contract popup, which survives Lite Mode, still sends roster and contract actions through the UPS server (00 §11) |
| 6 | The comparison and journey tables clipped their right columns | Fixed column widths; text wraps |
| 7 | "Nothing disappears without a home" | "None removed by ruling, but 14 Gate 1A capabilities still need a home." Each has a disposition in §17 |

**Also corrected in §5:** C6 and N5 earlier proposed moving playoff information by season. That is withdrawn under Keith's principle: League is the permanent home.

## 16. The six open decisions · consolidated response

### N3 · Market
**The complete experience:**
- **Free Agents (default):** one pool that already includes first-come adds. Each row's single action follows the authoritative window:
  - **Bid** during blind-bid days (Thu–Sun, processed 9 AM ET);
  - **Add** after the Sunday run until that player's kickoff;
  - **Locked** or **Unavailable**, with the reason.

  Eligibility (roster, cap, position) is shown before the action and revalidated by the server at submit.
- **My Bids:** conditional bid groups (ranked, with drops), the checks run before submit, and "processed Thu 9 PM" style status. Only your own bids, never others'.
- **Trade War Room:** Builder, Offers (in, out, pending), Trade Block and My Trades. One trade engine, with a cap check.
- **Waiver Results:** the last run, winning results only, after processing.
- **Offseason:** Free Agents says "Waivers open the first Thursday after the Free Agent Auction", with a link to Auctions. The Trade War Room stays open within the trade season window, and planning works while windows are closed (06 §6 working preference).

**Names compared:**

| Name | For | Against |
|---|---|---|
| **Market** | Short. Covers acquiring *and* trading. Already Mobile 2.0's word (N11 favors it). Common in sports ("the trade market") | Vague to a brand-new owner until they open it once |
| Transactions | Familiar from MFL | Collides with League › Transactions (the log). Sounds like history, not action |
| Player Acquisition | Today's desktop label | Leaves out trades. Long |
| Trades & Waivers | Precise | Long (the bar is tight at 1024 px). "Waivers" misses first-come adds and trade-block browsing |

**Recommendation:** keep **Market**, with a one-line page subtitle, "Free agents, waivers and trades". Search answers "add/drop", "waivers", "trade". **Where I disagree with ChatGPT** (if it leans to "Trades & Waivers"): precision in the label costs width and N11 alignment, and owners learn a one-word destination after one visit. The subtitle carries the precision.

### N5 · Playoff and competitive information
**I agree with ChatGPT and your principle:** League is the permanent home, and Game Day, Home and Rookie Draft surface the same components (visual frame N5).

| Capability | Home |
|---|---|
| Standings: overall, division, All-Play | League › Standings, as view selectors |
| Clinch, elimination, seeding implications | League › Standings › Playoff picture, computed by the server |
| Playoff probabilities and forecast movement | League › Standings › Playoff picture, using the **existing season simulation** (no new model), labeled "estimate", with its run time, and hidden when older than the latest completed week |
| Championship and Hawktuah Bowl brackets | League › Standings › Brackets, always |
| Draft-order implications, including traded picks | League › Standings › Draft order: projected (estimate) vs official, with "picks at stake" for every franchise ("You own Gride's 1st") |
| Live matchup implications | Game Day › My Matchups ("if it ends now") |
| Historical playoff results | League › History |

Game Day's playoff strip, Home's one line and Rookie Draft Prep's order all reuse these components.

**Where I disagree with ChatGPT:** probabilities should not show at all when the simulation is stale. A stale estimate on the permanent home is worse than none.

### N6 · Calendar and deadlines
**I agree with your challenge.** "Glanced at" was wrong for UPS: twelve of sixteen phases are offseason or transition phases, and six deadlines cost money or players when missed (Gate 1A §2). Recommendation: **League › Calendar is a working tool**, not a list (visual frame N6).
- **Views:** *Mine* (default) · *League* · *Year*.
- Mine adds franchise-specific obligations: your contract decisions, MYM deadlines (14 days from acquisition), rookie options, auction nominations, roster cutdown.
- **Every date carries a status:** Official (configured or ruled), Calculated (from a canon rule), Provisional, or Not configured. 2027 is mostly Calculated today (RR-03).
- **Every item has an action:** "Extend before Thu May 27" opens Front Office › Contract Actions with the player filtered.
- **One source** feeds the Calendar, Needs You (the Mine items needing action now), the utility panel (next 30 days), Home's deadlines and the Discord reminders (#1750). Commissioner › Calendar & Deadlines edits it.
- **Subscribe:** a league-dates feed is feasible, and MFL already exports its calendar in that format. A personal feed needs a private link per owner, so it waits for the sign-in review.
- No tenth destination (N1 is approved). Calendar is reachable in one step from every page (utility bar), and the full tool is in League.

### N8 · Secondary navigation
**I withdraw my own rigid rule.** A universal three-level cap and mandatory view chips would force pages into one template. I replace them with a **pattern guide** (visual frame N8):

| Element | When to use it |
|---|---|
| **Tab** | A different job; has its own address |
| **Filter** | Narrows the same list; kept in the address |
| **View selector** | The same data shown another way |
| **Contextual action** | Something you do to a row |
| **Slide-over** | Inspect without leaving |
| **Dedicated page** | It has its own structure or must be shareable: a player, a franchise, the draft console, a long trade |

Six worked examples are in the frame: Front Office, Statistics, Market, Auctions, Rookie Draft, League History. Depth is judged by whether a level does a different job. A fourth level is allowed when it is a dedicated page, for example League › History › Drafts › a season.

### N9 · Seasonal defaults and personalization
The priority, highest first:
1. bookmark or deep link;
2. the owner's saved preference;
3. the tab last used on that page during the current phase;
4. the seasonal default;
5. the system default.

The season **suggests** through Home's lead and the cue. It never redirects. When a phase changes, a returning owner still gets their last tab, plus a one-line suggestion ("Draft day: open the Draft Room").

**Competitive situation on Home:** yes, using official facts only:
- in the race → lineup and race line first;
- clinched → seeding;
- eliminated → draft position and picks at stake.

Never a "tanking" label, never a prediction, and the owner can pin their own order. **Where I add to ChatGPT:** this must use the server's clinch and elimination status, not the simulation, so Home never changes on an estimate.

### N10 · Transition, help and adoption
A deliberate program, with nothing permanent cluttering normal work:

| Layer | Design |
|---|---|
| Classic MFL | Always in the account menu and footer. Opens in Lite Mode, with the precise note (§15 #5) |
| First visit | One screen, can be reopened |
| Old-to-new guide | Searchable, in Rules & Help. Built from Document 5 §3 and today's header |
| MFL-term search | "Lineup Submission", "Add/Drop", "Auction Hub" |
| "Formerly" lines | On renamed pages, for the first season only, then removed |
| Contextual help | A "?" next to rule-driven figures. Glossary terms explained on hover or tap |
| Short walkthroughs | Opt-in, 3–5 steps, only for complex transactions (extension, restructure, MYAC, bid groups, a trade with a cap check), started from the action itself |
| Launch communications | Drafted for Keith: pre-launch note, launch post with the one-page guide, a short tip for the first weeks. **Sending anything needs Keith's go** |
| Feedback | "Report a problem" in Rules & Help and on each page. It reuses the existing bug-report flow (7 reports filed in 2026) |
| Pilot | 2–3 owners chosen by Keith, **including at least one Lite Mode owner**, test the twelve journeys on the test environment before general release (implementation acceptance §12) |

### Questions (one at a time)
| # | Question | Recommended |
|---|---|---|
| N3 | Keep "Market" with the subtitle "Free agents, waivers and trades"? | Yes |
| N5 | League as the permanent home of every competitive component, other pages reusing them; probabilities hidden when stale? | Yes |
| N6a | Calendar as a working tool (Mine · League · Year, a status on every date, an action on every item)? | Yes |
| N6b | Subscription: league dates first, personal feed after the sign-in review? | Yes |
| N8 | Replace the strict three-level rule with the pattern guide? | Yes |
| N9a | The five-step landing priority (bookmark > preference > last used > seasonal > system)? | Yes |
| N9b | Home ordered by official clinch and elimination status (no predictions; owner can pin)? | Yes |
| N10a | The transition program as listed? | Yes |
| N10b | A pilot of 2–3 owners you choose, including a Lite Mode owner? | Yes |

## 17. The 14 capabilities without a home · individual dispositions
None is deferred or removed silently. Each is decided in the named review.

| # | Capability | Disposition (Keith's direction 2026-12-17) | Review |
|---|---|---|---|
| 1 | ⚡ Optimal lineup | In the one lineup editor; stages changes only, never auto-saves | R04 Game Day |
| 2 | Clear all | Lineup editor | R04 |
| 3 | Byes solver | Game Day › Lineup (future weeks) | R04 |
| 4 | Bye planner | Game Day › Lineup (future weeks) | R04 |
| 5 | Live win probability | Reconcile with the existing season simulation and the Advanced Analytics work (#1759) before any display. No new model here | R04, dependency on #1759 |
| 6 | Pre-kickoff lineup Discord DM | Settings › Notifications (with the deep link and franchise names Gate 1A asked for) | R11 |
| 7 | On-the-clock DM toggle | Settings › Notifications | R11 |
| 8 | Owner violations view | Front Office (Activity & History) | R03 |
| 9 | Starter scoring by position vs all teams | Reachable through the appropriate Statistics and Game Day views | R06 / R04 |
| 10 | Team-color player header | Coordinate with the Identity Project (#1761) | R05 |
| 11 | Tag tracking | Front Office (Contract Actions) | R03 |
| 12 | "Become Commish" | The commissioner entry, with verified authorization | R11 |
| 13 | Four discretionary widgets | Explained below; Keith decides each in R11 | R11 |
| 14 | Page-view measurement | A measurement *requirement* is separate from re-enabling the old beacon. Coordinated with Test Env (privacy, infrastructure cost, data use) | R11; Test Env |

**Page-view measurement (#14), Test Env input 2026-12-17.** A private, low-cost approach is viable. The recommended R11 question is to approve the **requirement**:
- aggregate counts per page or journey step per day only;
- no franchise, device or session identifiers;
- commissioner-only and never published, because a 12-owner league makes low counts identifying;
- an explicit database write budget, under 1% of the daily limit.

The method (a database counter, Cloudflare Web Analytics or Workers Analytics Engine; free-plan fit unverified) and any build are later decisions. The old collection is not reused. Reading the old per-franchise rows is a separate decision for Keith (Gate 1A D4). Release-side dependency: the old header measurement snippet should be removed in any header rebuild, and Keith pastes header changes himself.

**The four widgets** (facts from the repo, read 2026-12-17; decided later, one at a time):
- **MCM voting ("Man Crush Monday"):** a weekly social ballot of eight with "nominate someone" and results. Its policy flags are adults only and respectful only. The repo's vote file holds zero votes. Gate 1A found it dormant.
- **Bug-report widget:** a "report a problem" form with issue types per module and screenshot attachments. **7 reports were filed in 2026.** It is the natural feedback channel for N10.
- **Cameos:** a folder of personalized video clips, with one 2026 file. Gate 1A found it dormant and unreachable.
- **Options widget:** a header widget combining the theme setting, kickoff and deadline countdowns, a trade-lock check and the bug-report entry. Its functions already have Desktop 2.0 homes: theme in Settings, dates in the Calendar and deadline chip, bug report in Help. The decision is about the widget, not its functions.

---

## 18. Final rulings · 2026-12-17 (navigation decision queue closed)

| # | Subject | Ruling |
|---|---|---|
| N1 | Primary navigation | **Fully approved.** Nine permanent destinations: Home · Front Office · Game Day · Players · Market · Rookie Draft · Auctions · Statistics · League. Auctions holds the Free Agent Auction and the Expired Rookie Auction (distinct rules, workflows and windows). Names and order stay fixed all year |
| N2 | Players and Statistics | **Fully approved.** Separate destinations with shared components, profiles, data, calculations and comparison. Players = discovery, scouting, ownership, availability. Statistics = analytical research. No duplicate functions or competing metric definitions |
| N3 | Market | **Fully approved.** The name is "Market", with the subtitle "Free agents, waivers and trades". The Trade War Room stays a recognizable workspace inside Market. Market covers Free Agents (blind bids and first-come adds), My Bids (conditional groups and priorities), Trade War Room (builder, offers, trade block, history), Waiver Results, and offseason planning **without unauthorized submission**. Links to player research and to Auctions are kept |
| N4 | Shared historical views | **Fully approved.** One view per historical draft and auction capability, reachable from the event workspace and League › History. This sets shared access and implementation, **not** the final placement of all future reporting |
| N5 | Competitive intelligence | **Partially approved.** League is the permanent home for league-wide competitive information. Shared components surface on Home, Game Day, Front Office and Rookie Draft. Preserved: standings and All-Play; playoff probabilities and forecast movement; clinch and elimination; championship and Hawktuah Bowl brackets; seeding and draft-order implications; current and original pick ownership; other franchises' outcomes that affect picks an owner holds. **Explore** interactive what-if scenarios using the existing validated simulation, with no independent model. Distinguish mathematical outcomes from statistical forecasts, and current forecasts from historical or outdated snapshots. **Deferred:** historical reporting architecture (see the parking lot) |
| N6 | Calendar | **Fully approved** as an interactive franchise-management tool. It shows my obligations, league events and the full year; direct action links; required, optional and informational items; completed vs outstanding; official, calculated, provisional and unconfigured dates; recently changed deadlines with their history; commissioner management; and the existing Discord reminders. **One authoritative deadline source** feeds the Calendar, Needs You and reminders. Evaluate a common feed for Apple, Google and Outlook. Personalized feeds are subject to authentication and privacy |
| N7 | Commissioner access | **Fully approved.** A dedicated entry plus contextual shortcuts. Owner and commissioner actions stay distinct, with verified authorization and audit records. The live Rookie Draft console is a priority workflow |
| N8 | Secondary navigation | **Fully approved:** the flexible pattern approach (tabs, filters, view selectors, slide-overs, dedicated pages, expandable sections, configurable columns and saved views). Consistency means a shared design language, not identical layouts. Game Day, Front Office, Statistics, Rookie Draft and Auctions each get their own hierarchy. **Before Gate 1B approval:** a whole-product consistency review (repetitive cards, excess labels, unnecessary panels, inconsistent typography, duplicated information, remaining AI-generated aesthetic) |
| N9 | Seasonal defaults | **Fully approved, with visual demonstrations required.** Priority: deep links and bookmarks > saved preferences > recent selections in the session or phase > seasonal defaults > system defaults. Obsolete browsing history does not override a materially changed phase. The primary navigation is fixed. Home is personalized while respecting official status and preferences, with **no automatic rebuilding/contending labels from predictions**. Themes, density, optional columns, saved views and collapsed sections are remembered. **Urgent official obligations stay discoverable regardless of layout preferences** |
| N10 | Owner transition | **Fully approved.** Classic MFL access; an optional welcome; MFL-term search; a searchable "Where did everything go?"; temporary "formerly" labels; contextual explanations; optional short walkthroughs; illustrated guides and possibly short videos; the existing bug report; Discord launch communications; a small pilot including at least one Lite Mode owner; privacy-conscious adoption and task-completion measurement. No intrusive tours. **If owners keep struggling with a basic task, fix the design before adding instructions.** **Added:** explore integrating the existing UPS Bot as an on-demand informational assistant (see the parking lot) |
| N11 | Desktop and Mobile terminology | **Fully approved.** Consistent terminology, rules, definitions, metrics and data. Layouts and navigation are not forced to be identical |

These are not reopened unless a material conflict, dependency or implementation constraint emerges.

**The 14 uncovered capabilities** carry into their assigned area reviews (§17). A written proposed disposition **is not approval to remove** a capability. The discretionary widgets are evaluated individually. Operational defects and infrastructure go through Test Env.

## 19. NV1 final visual rulings (Keith, 2026-12-19): acceptance additions
NV1 and NV1-Q1..Q5 are fully approved. Record: [P5 §A.18a](P5_consistency_review_package.md). NV1-Q2 supersedes the external UPS Center ↗ in the utility bar. The owner indicator's name ("Needs You" or "Alerts") is pending the terminology comparison. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| NA1 | One reusable navigation component; nine destinations in the approved order; Mobile 2.0 navigation preserved | NV1 |
| NA2 | Separate owner (Needs You / Alerts) and Commissioner indicators | NV1, UV1-Q1 |
| NA3 | Filters, sorting, scroll position and appropriate unsaved work are preserved; retained private work stays protected until the same owner is reverified | NV1 |
| NA4 | Live markers only: Game Day Live; Rookie Draft Live or On the clock; Auctions Open or Live by stage; Market and Front Office Deadline today; none permanent; simultaneous events supported; removed when the condition ends; never from rehearsals; never counted | NV1-Q1 |
| NA5 | UPS Center is an internal reading experience (no ↗), one content source, old issues and links preserved, publishing separate from reading, not a tenth destination | NV1-Q2 |
| NA6 | Folding follows available space; destinations, Search, the owner indicator, account and authorized Commissioner access always visible; More only when populated; no excessive text shrinking | NV1-Q3 |
| NA7 | Responsive validation covers long franchise names, simultaneous markers, large counts, accessibility settings and all five widths | NV1, NV1-Q3 |
| NA8 | Header identity: approved logo first, full name when space permits, initials as fallback, theme variants kept, all twelve validated; when viewing another franchise the header keeps the commissioner's own identity and a separate read-only banner names the viewed one | NV1-Q4 |
| NA9 | One notifications panel, no bell: required actions first, optional notices below a divider, dismissible and configurable, timestamped and linked, deduplicated, facts only, commissioner items separate, unavailable checks never shown complete | NV1-Q5 |

## 20. NV1-T and header overflow rulings (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.18d](P5_consistency_review_package.md). From here on, "Needs You" in R01 and the other checklists reads as **"Alerts"**; the counting rules are unchanged. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| NA10 | The owner indicator is "Alerts" in the header, panel, Home, help content and accessibility labels; Mobile 2.0 navigation unchanged | NV1-T |
| NA11 | Uncounted notices are "Injury update" and "Outbid update" (never "alert") | NV1-T |
| NA12 | "No actions required" while optional updates remain; "No alerts" only when both sections are empty and every applicable check completed; an unavailable check never yields "No alerts" | NV1-T |
| NA13 | The single-row header holds for every realistic combination of markers, deadline indicators, Alerts and Commissioner counts drawn from the verified league calendar, at five widths and three themes | NV1 overflow |
| NA14 | One simple fallback, used only when necessary (accessibility zoom, long franchise names, legitimate simultaneous indicators); none for impossible combinations | NV1 overflow |

## 21. NV1-S, NV1-M and NV1-F (Keith, 2026-12-19): acceptance additions
Record: [P5 §A.21](P5_consistency_review_package.md). **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| NA15 | At most one extra spacing reduction; type size, readability and hit areas unchanged; when that is not enough, the two-row fallback, never a crowded row; Alerts and Commissioner always visible and separate | NV1-S |
| NA16 | Market shows "Deadline today" on the expired-rookie trade cutoff day, worded distinctly from the general trade deadline; it shares one calendar event with Front Office, is removed once passed, and is never counted in Alerts | NV1-M |
| NA17 | Markers come from actual configured deadlines; an open action window is never shown as a deadline; automatic events are distinct from owner obligations; legitimate overlaps use the same pattern | NV1-F |


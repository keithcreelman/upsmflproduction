# Formal review R01 · Navigation and site architecture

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

## 12. Acceptance criteria (formal approval means all of these hold)
1. Every capability in today's desktop header, Mobile 2.0 and the Gate 1A inventory has a named home, or a recorded deferral or removal ruling.
2. The nine destinations (or the number chosen in N1) are fixed in order and name all year.
3. Every page and tab has an address. Back and bookmarks return exactly.
4. All twelve journeys complete with the paths above, with no dead ends. Journeys 2, 5 and 9 are tested with owners.
5. Classic MFL ↗ is reachable in two steps from every page.
6. Secondary navigation follows the rules adopted in N8.
7. Season cues appear only during their event windows, from the one deadline source.
8. Names match Mobile 2.0 where the same thing appears (if N11 is adopted).

## 13. Independent challenge
Keith will ask ChatGPT to challenge this package. I will answer each point, agreeing only where its argument is better, and record disagreements here with both positions.

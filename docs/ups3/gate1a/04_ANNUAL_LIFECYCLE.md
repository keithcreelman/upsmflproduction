# 04 · The UPS league year, and what each phase asks of an owner

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

**Sources:**
- Dates come from `docs/league_context_v1.md` §3 (Annual Calendar) and §1 (Player Lifecycle).
- Later rulings come from the commissioner decision register and are cited by ID.
- Surfaces were taken from the Gate 1A code inventory and direct observation on 2026-12-15 (test league 25625, owner view).

**What this is not.** This document records what an owner must decide in each phase and where today's products answer it. It does not ship a calendar, and it does not change any deadline. Dates marked *(computed)* follow a rule in canon. MFL's live calendar wins when they differ (canon §3 source ranking).

---

## 1. The shape of the year

The UPS year has **two halves of nearly equal weight**. The rejected gates designed only for the second half.

| Half | Months | What owners are doing | Product weight today |
|---|---|---|---|
| **Building** (offseason) | Jan → early Sep | Contract decisions, tags, the Expired Rookie Auction, the Rookie Draft, the Free Agent Auction, multi-year contracts, cutdown | Spread across Front Office, CCC, Rookie Draft Hub, Auction Hub, Trade War Room and MFL native pages. Mobile 2.0 offseason build items are on hold (BL-M70 step 7). |
| **Competing** (season) | Sep → early Jan | Lineups, blind bids, FCFS, trades until the deadline, IR/taxi, playoffs | Game Day, Standings, Stats, Mobile 2.0 Home/Team/Market/League, UPS Center |

**Finding.** A UPS owner makes most of their *irreversible, money-bearing* decisions in the building half:
- extensions;
- tags;
- restructures;
- auction bids;
- multi-year contracts;
- rookie picks.

The competing half is higher frequency but lower stakes per action. A desktop product built around the weekly matchup underserves the decisions that define a dynasty salary-cap league. This is the single biggest reason the rejected directions felt generic.

---

## 2. Phase map (2027 cycle as the worked example)

| # | Phase | When (2027) | Owner decisions | Deadline behavior | Today's surfaces |
|---|---|---|---|---|---|
| P1 | **Season close and awards** | Week 17 finals, Thu 2026-12-31 → early Jan | Celebrate or commiserate; review the season; first look at next year's cap | Final standings set the 2027 Rookie Draft order (bracket mapping, canon §A1). Toilet side → picks 1.01–1.06. | Standings, Hall of Champions panel, UPS Center/Wire, Discord |
| P2 | **Offseason opens** | **Fri 2027-01-08 8:00 PM ET** (DR-OFFSEASON-OPEN-2027-01) | Queue offseason contract actions. Queue scope is **not yet ruled** (DR-TAGQUEUE-SCOPE-2027-01). | Two gates: the UPS queue opens first; MFL writes come only after the 2027 league is verified active | Not yet built on desktop or Mobile 2.0 |
| P3 | **Contract offseason**: extensions, restructures (≤3 per season), 1st-round rookie options, tag planning | Jan → Thu before Memorial Day | Who to extend, restructure, tag, cut; how to shape cap for the auction | Restructure window: offseason → September contract deadline (§C5). Tags lock at the deadline unless locked early (§C8). | Front Office (Contracts, Cap Planning), CCC tag tracking, Trade War Room pre-trade extension, MFL native |
| P4 | **Annual roll-forward** | Mar 1–15 | None (system event); owners see salaries advance | All contracts decrement one year (§C7) | Not surfaced as an event |
| P5 | **NFL league year and NFL Draft** | NFL dates (Mar / late Apr) | Rookie scouting starts in earnest; trade picks | — | Rookie Draft Hub (prospects, history, tendencies) |
| P6 | **Tag + rookie extension deadline** | **Thu 2027-05-27**, locks 12:00 a.m. ET Fri *(computed: Memorial Day − 4)* | Final tags (1 offense + 1 defense/ST); extend expiring rookies or lose them to ERA | Midnight auto-drop of non-extended expired rookies builds the ERA pool (`ups_era_pool`) | CCC, Front Office, worker cron; Discord deadline DM |
| P7 | **Expired Rookie Auction (ERA)** | Sat before Memorial Day weekend, overlapping the draft *(2025+ pattern)* | Bid on the ERA pool; at most 1 nomination per 12-hour window; no mandatory nominations | ERA winners cannot be cut until the FA Auction closes | Auction Hub › Expired Rookie tab |
| P8 | **Rookie Draft** | **Sun 2027-05-30** *(computed: Memorial Day − 1)* | Pick, trade picks, taxi vs active (Round 1 must stay active; Round 6 IDP only, pick not tradeable) | 6 rounds × 12. Slots come from MFL draft results only. | Rookie Draft Hub (Live Draft, Historical Picks, Team Tendencies, R6 Order, Future Picks, Calculations, mock simulation); MFL draft room |
| P9 | **Auction prep and roster lock** | ~3 days before the auction (Wed) | Cuts before the cut deadline (cut-then-rebid rule), cap room, target lists | Auction Roster Lock; cutdown day is planned but not settled (§A2) | Front Office, Auction Hub (when live) |
| P10 | **Free Agent Auction (FAA)** | Last weekend of July, **Saturday start, 12-day window** | 2 nominations per ET day until a legal lineup can be fielded (max 2 always); proxy bids in $1K steps; reach the $260K floor at some point; stay ≤ $300K; 27-player floor at close | 24-hour lock per player; nomination fines (§F Rule 2); 9 AM / 9 PM ET reports | Auction Hub (FA Auction), MFL `O=43`, Discord auction posts (~27 `@everyone` a day, measured during the 2026 auction) |
| P11 | **Post-auction contracts (MYAC)** | Auction close → September contract deadline | Convert 1-year wins to 2–3 years, veteran or loaded (≤5 loaded on roster) | Default 1-year `Vet-FAA` contract written at win | Front Office MYAC, worker finalize |
| P12 | **Waivers begin** | 1st Thursday after the FAA completes | Blind bids Thu–Sun 9 AM ET; FCFS after the run | Bid groups are ranked lists | Mobile 2.0 Market › Bids (live), desktop Player Acquisition |
| P13 | **September contract deadline (cutdown)** | Last Sunday before NFL Week 1 *(2026: Sep 6)* | Final roster ≤ 30 active; taxi demotions; QB starter cap (≤ 4) and 5-QB max measured; MYAC/extension/restructure windows close | Roster max drops to 30 (a manual commissioner step in MFL) | Front Office, Game Day Taxi, MFL |
| P14 | **Regular season** | NFL Weeks 1–14 | Weekly lineup (18 starters incl. SuperFlex, K, P, IDP, Defensive Flex); 2–3 games per week; blind bids; IR/taxi; trades; MYM (14 days from acquisition); in-season extensions | MYM and preseason extension deadlines at the first Thursday kickoff (Week 3, Week 5) | Game Day, desktop Home, Standings, Stats, Trade War Room, Mobile 2.0 (Home, Team, Market, League), UPS Center weekly |
| P15 | **Trade deadline** | Thanksgiving week; MFL stops trades at the first "No Trades Allowed" event (2026: Tue Nov 24 12:00 PM ET) | Buy or sell; final trades | Owner-facing time = MFL's actual lock (ruling, #1360) | Trade War Room, Mobile 2.0 trades (tabled for 2.0) |
| P16 | **Playoffs** | Weeks 15–17 (single matchup per round); toilet bracket = Hawktuah Bowl | Lineups; consolation picks for draft order | Seeds by All-Play rules (DR-SEEDING-TIEBREAK-01) | Standings Playoff Picture, UPS Center playoff preview. Mobile 2.0 Scores read "No games this week" in Week 15 (observed 12-15). |

**What the table shows:**
- Twelve of the sixteen phases are offseason or transition phases.
- Six have hard deadlines that cost an owner money or a player when missed (P6, P8, P10, P11, P13, P15).
- The deadline dates come from more than one place today (canon notes several resolvers). Desktop 2.0 must read one source for every countdown (`reference_contract_deadline_one_resolver`; DR-TAGDEADLINE-RECORD-02).

---

## 3. The Free Agent Auction as a product (P9 → P12)

The FAA is the league's biggest single event. It decides a large share of every roster's cap, and it produced about 27 automated `@everyone` pings a day (measured during the 2026 auction). Today it is split across the Auction Hub, MFL's native auction page, Discord and Front Office.

| Stage | Owner question | Data that exists | Today | Gap |
|---|---|---|---|---|
| **Prep: pool** | Who will be available? | Expiring contracts from the prior-season roster; ERA leftovers; cut list | Front Office filters; no "projected pool" view | No owner-facing projected pool before the auction opens |
| **Prep: needs** | Which positions must I fill to field 18 starters and reach 27? | Roster, lineup slots, taxi/IR | Auction Hub Summary/Tracker show roster needs, but only once the auction is on | No needs view in the weeks of prep before the auction opens |
| **Prep: spending power** | How much can I spend, now and against the $260K floor? | Cap math (ΣROSTER + adjustments; IR 50%, taxi $0) | Front Office Cap Planning; Home KPI | Cap math is computed in three or more places (BL-S03/S04) |
| **Prep: history** | What did similar players cost? | MFL `auctionResults` 2019–2025 (1,357 wins verified); lot-level 2019–25 | Commissioner-only analytics (ruling 07-13) | No owner-safe "comparable prices as % of cap" view. Earlier years need the auction-history load (GAP-01, held). |
| **Prep: values and targets** | Who do I want and at what ceiling? | External ADP/dynasty boards; UPS value models are commissioner-only | ADP tab in Stats | No owner shortlist or saved targets anywhere |
| **Live: nominate** | Have I met today's 2? Can I nominate a 3rd? (No.) | Live MFL `AUCTION_INIT` feed; anchored ET-day windows | Desktop: a link out to MFL `O=43`; mobile 1.0 nominates in-app; Tracker shows every owner's X/2 | The 2-a-day ceiling is a link disable on desktop. A 3rd nomination made on MFL only alerts the commissioner. |
| **Live: bid** | Am I winning? When does it lock? Can I afford it? | Live lots, 24-hour locks, proxy bids | Auction Hub (in-app bid modal, flag-gated; else MFL link); Summary shows cap room and "Max Bid → 27-man / → 35-man"; Discord narration | Board runs up to ~5 min behind (poll) with a live overlay; technical labels persist; in-app bidding is described as fragile |
| **Results** | What did I get, and what did the league pay? | Live engine tables (2026 bid-level in D1) | Discord, MFL | No results recap page |
| **Post-auction contracts** | 1, 2 or 3 years? Loaded? | MYAC rules; ≤5 loaded | Front Office MYAC | Deadline is the September contract deadline; the countdown is not on one screen |

**Design implication (to validate in 1B, not decided here):** the FAA needs a dedicated event experience with four states:
1. **Prep:** weeks before.
2. **Live:** 12 days.
3. **Results:** the day after close.
4. **Contracts:** until the September deadline.

It should not be a tab inside a generic page.

---

## 4. The Rookie Draft as a product (P5 → P8, plus post-draft)

| Stage | Owner question | Data that exists | Today |
|---|---|---|---|
| **Prospects** | Who is in this class? | `prospect_profile.json` (age, NFL draft capital, combine); 258 2026 prospects in the hub | Rookie Draft Hub |
| **Rookie ADP** | Where is the market? | External ADP boards | Stats › ADP; hub |
| **Pick ownership** | Which picks do I own, this year and future? | MFL picks; Future Draft Picks tab | Rookie Draft Hub › Future Draft Picks; Front Office |
| **Draft capital** | How strong is my capital vs others? | Slot salaries (canon §A1 table); historical slot hit rates | Hub › Calculations / tiers (descriptive) |
| **Needs** | Which positions does my roster need in 2–3 years? | Contracts by year, ages | Not joined to the draft board today |
| **Prep and mock** | What happens if…? | Mock Draft Simulation (consensus rank + owner tendencies; browser-only state) | Hub (observed 12-15) |
| **Live board** | Who's on the clock, who's gone? | MFL live picks | Hub Live Draft: 6 × 12 board with success/bust percentages per cell; DM toggle; Sync MFL |
| **Pick trades** | Can I move up or down? | Trade War Room handles picks; draft-day trade history 2018–2025 | War Room (separate page) |
| **History** | How have picks at this slot turned out? | 1,007 picks 2012–2026 with 3-year outcomes | Hub › Historical Picks, Team Tendencies |
| **Post-draft** | Taxi or active? Did we draft well? | Taxi rule (one rule); grades (method not formally reviewed) | Game Day › Taxi; hub grades |

**Observed strength.** The Rookie Draft Hub is the richest event experience in the desktop product. It has a live board, a mock simulator, history and tendencies, and copy with a recognizable UPS voice. Its header read "UPS League 74598" while browsing the test league, and its data was generated 2026-04-20. Desktop 2.0 should **preserve and elevate** it, not replace it. The main gaps are joins:
- roster needs next to the board;
- pick trades inside the draft experience;
- a post-draft evaluation that comes back a season later.

---

## 5. What a season-aware product must get right (validation of the hypothesis)

The hypothesis was "persistent navigation + season-aware content + dedicated event experiences". The evidence:

| Test | Evidence | Verdict |
|---|---|---|
| Do priorities really change by phase? | Sixteen phases with different decisions and deadlines (§2). Football Manager and Madden both drive their home screen from the phase (B3 §4.3). | **Supported** |
| Do event experiences beat permanent tabs? | Existing UPS: the Rookie Draft Hub (event-shaped) is the strongest desktop page. The Auction Hub was stuck loading in December, when no auction exists. FM22 Deadline Day hub, Madden FA Frenzy and Draft Ticker, NFL.com draft tracker (B2 §3, B3 A8). | **Supported**, with a caveat: events need a "between events" state (history, prep), not a broken page |
| Should navigation itself change by season? | FM26 moved navigation and was reverted in FM27 for lost context (B3 §1.2, §4.2). Keith's standing rule: predictable navigation. | **Not supported.** Keep navigation **fixed**. Let the *home* and *section landing* content change. |
| Does an action-first home help? | The existing desktop owner home already leads with "NEEDS YOU". FM's own usage data made the inbox the home. | **Supported**, but the current home disagrees with Game Day about the same lineup (observed 12-15: "13 of 18 fillable" vs "6/18 filled" vs "0/18 set"). A season-aware home is only useful if every number on it comes from one source. |

**Refined recommendation:**
- **Fixed** primary navigation.
- A **phase-aware home** with "what needs me before the next deadline" plus one phase spotlight.
- **Event hubs** (Contract Offseason, Rookie Draft, FAA, Trade Deadline, Playoffs) that are always reachable. Each shows *prep / live / results / history* by date.
- **One deadline resolver** feeding every countdown.

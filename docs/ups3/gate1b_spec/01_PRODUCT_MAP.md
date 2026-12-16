# Document 1 · Product map and navigation

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

**Status:** working product definition (Keith, 2026-12-16: nine destinations and the hierarchy agreed in general; refined through the area reviews, starting with [navigation and site structure](area_reviews/00_navigation_and_site_structure.md)). Gate 1B is under review; Gate 1C, Gate 2, a full prototype and any production change are not authorized. Nothing here is built.

---

## 1. How to read this map

Every item has one **type**. The type says how an owner reaches it and how it behaves.

| Type | Symbol | What it means for the owner |
|---|---|---|
| Full page | ▣ | Has its own address, can be bookmarked and shared, and the back button returns to it. |
| Tab | ▭ | A view inside a page. It changes the address (so it can be bookmarked) but keeps the page header. |
| Slide-over | ◧ | A panel from the right over the current page, used to inspect something without losing your place. Closing it returns you exactly where you were. It has its own address so it can be linked. |
| Modal | ◻ | A focused step that must be finished or cancelled. Used only for confirming an action that changes league data. |
| Expandable section | ⊕ | Collapsed by default. It opens in place, and the page remembers whether it is open. |
| Contextual link | → | A link that opens another destination with the right player, team or filter already chosen. |
| External | ↗ | Leaves Desktop 2.0: Classic MFL, UPS Center, Discord. Opens in a new tab and is always labeled. |

**Rules that apply everywhere**
- The nine primary destinations never move or change name. What changes with the season is the **default tab** and the **content** of a page, never the navigation.
- **Seasonal cues, used sparingly** (Keith, 2026-12-16): a short text cue appears on a destination only when it tells the owner something useful right now: Rookie Draft "Live" or "On the clock"; Free Agent Auction "Open" or "Live"; Market only for an important active window. No countdowns, and no badge on every item through the year.
- **Branding:** the league is **UPS**, shown by the league mark in the utility bar (no banner, no slogan, no expanded name). The slogan "What can Brown do for you?" appears only where it fits (welcome, league information, occasional editorial or special events).
- Every player name opens the **player slide-over**. Every franchise name opens the **franchise slide-over**. Both have a "Full page" link.
- Every action that changes league data goes through the **one confirm modal** (§5), which says before you confirm whether the change applies now or goes to the commissioner.
- Lineup is set in **Game Day**. Contracts are managed in **Front Office**. Bids and trades are made in **Market**, **Free Agent Auction** or **Rookie Draft**. Other pages show status and link there; they do not duplicate the controls.

---

## 2. Utility bar (always present, top right)

| Item | Type | What it does |
|---|---|---|
| **Search** | ◧ | One box for players, franchises, pages ("cap plan", "taxi"), rules ("tag price") and Classic MFL names ("Lineup Submission"). Results are grouped by kind. Enter opens the top result. |
| **Needs You** (count badge) | ◧ | Your action items with their deadlines: illegal lineup, bids losing, offers waiting, contract deadlines, held requests. Each item opens the screen where you act. The same list leads Home. |
| **Calendar** | ◧ | The next 30 days of league dates from the one deadline source; "Full calendar" → League › Calendar. |
| **Rules & Help** | ▣ | The rulebook (searchable), "Where did everything go?", how-to guides and a glossary. |
| **Account menu** (franchise mark) | menu | My franchise → League › Franchises › yours · **Settings** ▣ · **Franchise Appearance** ▣ · **Classic MFL** ↗ · Sign out |
| **Commissioner** | ▣ | Shown only to the commissioner. The commissioner workspace (§4). |

**Settings** ▣ (tabs ▭): Appearance (theme: **Light, Dark or High Contrast**; density: Comfortable or Compact) · Notifications (on-site and Discord digest choices) · Saved views (Statistics, Players and Front Office column sets) · Accessibility (reduce motion, larger text).

**Franchise Appearance** ▣: icon, banner, crop and zoom, colors, previews in real contexts, reset, and history (see [Document 2 §11](02_PAGE_SPECIFICATIONS.md#11-franchise-appearance-requirement-only-not-to-be-built-yet) and decisions D4–D5 in [Document 6](06_DECISIONS.md)).

> **Lite Mode is not Light theme.** Lite Mode today is the original factory MFL experience. In Desktop 2.0, that is **Classic MFL ↗**, always one click away in the account menu and in the footer. **Light** is a Desktop 2.0 theme, alongside Dark and High Contrast.

---

## 3. The nine destinations

### 3.1 Home ▣  `/`
One page, with no tabs. The content follows the league calendar.

| Section | Type | Default |
|---|---|---|
| Needs You | section | Visible. If there is nothing to do, it says so in one line. |
| This week (in season) or Next event (offseason) | section | Visible: my matchups, or the next event with its date. |
| My snapshot | section | Concise summaries, each linking to its workspace: standings position (→ League › Standings), cap this season and next (→ Front Office › Cap Plan), next matchup preview in season (→ Game Day). A summary, not a copy of the workspace. |
| League year strip | ⊕ | Collapsed to one line showing the current phase and the next date. |
| League pulse (recent trades, signings, results) | section | The 5 most recent items; "All transactions" → League › Transactions. |
| UPS Center: current issue | ↗ | One card linking out. |

Contextual links out: Game Day, Front Office › Contract Actions, Market › My Bids, the current event hub.

### 3.2 Front Office ▣  `/front-office`
| Tab ▭ | Default content | Inside it |
|---|---|---|
| **Roster & Contracts** (default) | My roster by position: production, contract, next two cap years, eligibility | Column picker ⊕, saved views, filters (All, Expiring, IR & taxi, Eligible for an action) |
| **Cap Plan** | This season plus the next two, committed vs room | Saved scenarios ⊕; "what if" previews of extend, drop, restructure and MYAC (local only) |
| **Contract Actions** | What I can do now and by when (extensions, tags, restructures, MYM, MYAC, rookie options) | My requests and their status (applied / sent to commissioner / refused) |
| **Draft Picks** | Picks I own, by season and round, with their origin | → Rookie Draft for order and slots |
| **Adjustments & Penalties** | This season's charges and next season's ledger | Each line links to its transaction |
| **Activity & History** | My moves, contract history, held receipts | Filter by type and season |

Slide-overs ◧: player (contract tab first) · franchise. Modals ◻: extend · restructure · tag · MYM · MYAC · rookie option · drop · move to IR or taxi · activate or promote. Lineup status is shown read-only, linking to Game Day.

### 3.3 Game Day ▣  `/game-day`
| Tab ▭ | Default content |
|---|---|
| **My Matchups** (default in season) | My 2–3 opponents this week, live scores, players still to play, projections |
| **Lineup** | Set this week and future weeks; flex and superflex slots; lock, injury and bye states |
| **Scoreboard** | Every game this week, plus All-Play standing |
| **Playoffs** (default in weeks 15–17) | Brackets, my path, and what each result means for draft position |

Slide-overs ◧: player box score · matchup detail. Offseason state: last season's final result and the next kickoff date. The lineup tools remain available for the first week once rosters are set.

### 3.4 Players ▣  `/players`
| Item | Type |
|---|---|
| **Browse & Search** (default): filter by position, NFL team, availability, contract and status | ▭ |
| **Player page** `/players/:id`: Overview · Contract · Game log · Schedule · News · History · Compare | ▣ with ▭ |
| **Compare** (up to 4 players) | ▭ |
| **Shortlists** (private to me; feed FAA and the Rookie Draft queue) | ▭ |
| **News & Injuries** | ▭ |

From a player: → Market (bid or add), → Free Agent Auction (shortlist), → Front Office (contract action), → Statistics (the same player in the research table).

### 3.5 Market ▣  `/market`
| Tab ▭ | Default content |
|---|---|
| **Free Agents** (default) | Available players with Bid / Add buttons and the waiver window state |
| **My Bids** | Blind-bid groups: order, amounts, drops, and the checks run before submit |
| **First-Come Adds** | Open only after the Sunday run, until each player's kickoff |
| **Trade War Room** | Sub-tabs: Builder · Offers (in, out, pending) · Trade Block · My Trade History |
| **Waiver Results** | Last run's outcomes for me and the league |

Modals ◻: submit bid groups · add/drop · send, accept, counter or withdraw a trade. League-wide transactions live in League; Market links there.

### 3.6 Rookie Draft ▣  `/rookie-draft`
The landing tab follows the phase.

| Tab ▭ | When it is the default |
|---|---|
| **Prep**: big board, my queue, my picks with slot salaries, draft order, Round 6 drawing, mock draft | January to draft day |
| **Draft Room**: clock, board, best available, queue, pick | Draft day |
| **Results**: the class by team, rookie contracts | After the draft, through the season |
| **Past Drafts** | → League › History › Drafts |
| **Rules** | → Rules & Help, anchored to the rookie draft section |

Slide-over ◧: prospect. Modal ◻: make pick · trade pick (→ Trade War Room with the pick preloaded).

### 3.7 Free Agent Auction ▣  `/auction`
| Tab ▭ | When it is the default |
|---|---|
| **Prep**: spending power, shortlist, lineup needs, market prices, who could reach the auction | Season end to auction start |
| **Auction Room**: open auctions, my bids, nominate, closing next | During the auction |
| **Results**: acquisitions, spend by team, my ledger | After the auction |
| **Comparables**: past prices by position and tier | Always available |
| **Expired Rookie Auction** | During May; its own prep, room and results |

Modals ◻: nominate · bid. Slide-over ◧: auction detail (bid history).

### 3.8 Statistics ▣  `/stats`
| Tab ▭ | Content |
|---|---|
| **Research Table** (default) | Every scored position, custom columns, filters, sorting, saved views, CSV export |
| **Leaders** | Season and weekly leaders by position (UPS points) |
| **Compare** | Up to 4 players across chosen metrics |
| **Charts** | Scatter and trend views, built from the current table selection |
| **Methods & Glossary** | Each metric's definition, source, coverage and approval status |

Slide-over ◧: player (→ full player page).

### 3.9 League ▣  `/league`
| Tab ▭ | Content |
|---|---|
| **Standings** (default) | Division, overall and All-Play; playoff picture ⊕ |
| **Scores & Schedule** | Every week, every matchup |
| **Franchises** | One page per franchise `/league/franchises/:id`: identity, roster, cap outlook, picks, history, head-to-head against me |
| **Transactions** | Every move, filterable by type, team and week |
| **History** | Sub-tabs: Champions · Records · Rivalries & Head-to-Head · Drafts · Auctions · Trades · Contracts · Season by Season |
| **Calendar** | Every league date for the year from the one deadline source; subscribe link ↗ |

External ↗: UPS Center · Discord.

---

## 4. Commissioner workspace ▣  `/commissioner` (commissioner only)
| Tab ▭ | Purpose |
|---|---|
| **Held Requests** | Owner contract requests waiting on the commissioner: approve, apply, refuse, with notes |
| **Contract Log** | Every contract submission and its outcome |
| **Trade Review** | Staged and three-team trades |
| **Calendar & Deadlines** | Set the dates that drive every countdown and gate, including the contract deadline each season |
| **Data Quality** | Integrity checks and reconciliation flags |
| **Rulings** | Lineup rulings, forfeits and flags |
| **Franchise Appearance (admin)** | Edit any franchise's identity, with the same tools as owners plus history |
| **Announcements** | Site notices; links to UPS Center publishing |

Acting as an owner ("view as") is read-only unless a specific tool says otherwise.

---

## 5. Shared objects (used on many pages, built once)

| Object | Type | Used by |
|---|---|---|
| Player slide-over | ◧ | Every page that lists players |
| Franchise slide-over | ◧ | Standings, matchups, trades, history |
| Confirm modal | ◻ | Every action that changes league data. It shows the cost, the cap after, whether the change applies now or goes to the commissioner, and the result in one of three outcomes: **applied**, **sent to commissioner**, or **not changed** (with the reason). |
| Deadline chip | inline | Reads the one deadline source, everywhere a date appears |
| Needs You list | section / ◧ | Home and the utility bar |
| Saved view | control | Front Office, Players, Statistics |

---

## 6. Address scheme (proposal)

`/` · `/front-office/{roster|cap|actions|picks|adjustments|activity}` · `/game-day/{matchups|lineup|scoreboard|playoffs}` · `/players`, `/players/:id/{tab}` · `/market/{free-agents|bids|adds|trades|results}` · `/rookie-draft/{prep|room|results}` · `/auction/{prep|room|results|comparables|era}` · `/stats/{table|leaders|compare|charts|methods}` · `/league/{standings|scores|franchises|transactions|history/*|calendar}` · `/rules` · `/settings/*` · `/franchise-appearance` · `/commissioner/*`. Slide-overs append `?player=` or `?team=`, so any view can be shared exactly.

**Hosting (D1, approved 2026-12-16 as architectural direction only):** Desktop 2.0 is a standalone UPS website sharing authentication, services, rules and data with Mobile 2.0; today's desktop keeps running inside MFL until Desktop 2.0 passes testing and owner review. Sign-in is not designed or built until the separate authentication review ([Document 6, D1](06_DECISIONS.md#d1--where-desktop-20-lives-and-sign-in)).

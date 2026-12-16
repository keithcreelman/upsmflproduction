# Area review 04 · Players

UPS Desktop 2.0 (#1739). Prepared 2026-12-16. **This step is relationships first:** how Players relates to Statistics, Market, Front Office, Game Day and the shared player profile, and whether each capability needs its own page. No visual study until Keith rules on §3. Gate 1B is under review; this approves nothing by itself.

Reference: [Document 2 §4 Players](../02_PAGE_SPECIFICATIONS.md#4-players) and §8 Statistics, component rows PL and PL2 in [Document 3A](../03A_COMPONENT_MATRICES.md).

---

## 1. What exists today (verified on `main`, 2026-12-16)

| Surface | File | What it does |
|---|---|---|
| **Shared player profile (desktop)** | `site/shared/player_profile_master.js` | One profile modal already used by Front Office and the Rookie Draft hub. Tabs: Bio, Stats, Game Log and News. Has stat templates per position group (QB, RB, WR, TE, IDP, K, P), a UPS-season vs full-season toggle, and a contract strip (TCV, AAV, salary, years left, penalty, acquisition) |
| **Player sheet (phone)** | `site/m/player_sheet.js`, `site/m/player_search.js`, `site/m/views/players.js` | Phone search and player sheet |
| **Player scoring research** | `site/reports/player_scoring/` | The research table behind Statistics, with its own data dictionary |
| **Shared player facts and actions** | `site/shared/player_facts.js`, `player_actions_native.js`, `player_popup_bridge.js` | Shared facts and the native MFL actions bridge |
| **Server** | `worker/src/player_seasons.js`, `player_status.js`; `/api/player-bundle` (needs `&L=`) | Season rows and status |

**Finding:** the "shared player profile" is not new work. Desktop already has one component used in two places. Desktop 2.0 should promote it to the one profile every page opens, as the player slide-over with a full-page link, rather than design a second one.

## 2. Where each capability belongs: page, tab, profile section, or filter

The question asked for each capability: does it need its own page, or does it belong inside an existing workflow?

| Capability | Verdict | Lives in | Why |
|---|---|---|---|
| **Player profile** (who he is, owner, contract, production, schedule, injury, history) | **Shared component, not a page of its own** | Slide-over everywhere; the full page is the same component at full width | One profile, already built. Every page that lists players opens it |
| **League-wide discovery and ownership** ("who is he, who owns him, can I get him?") | **Players page, default view** | Players › Browse | The only place that covers every player regardless of owner |
| **Production research** (sortable metrics, custom columns, charts) | **Statistics page** | Statistics › Research Table | A different job: measuring, not finding. See §3 |
| **Weekly trends and recent form** | **Profile section**, plus one column | Profile › Game log and weekly chart; a "last 4 played" column in tables | A trend is about one player. A page of trends duplicates Statistics |
| **Position-specific metrics, all nine positions** | **Profile section + Statistics columns** | The profile's per-position template (exists); Statistics column sets per position | Already built per position group |
| **Contract and acquisition** | **Profile section** | Profile › Contract (first tab when opened from Front Office) | Front Office owns *my* contracts; the profile shows anyone's |
| **NFL schedule and matchup context** | **Profile section** | Profile › Schedule (next games, bye) | Matchup strength is not shown until validated (§4) |
| **Injury status** | **Field everywhere**, plus a filter | Flag in every list; Players filter "Injury status changed" | Not a page |
| **News** | **Profile section** (when approved) | Profile › News | The news source is still a decision (#1356). Not a page |
| **Dynasty and roster-building relevance** | **Profile section** with validated facts only | Profile › Overview: age, years of contract left, positional rank history, draft capital | The dynasty value blend is not ruled, so it is not shown |
| **Player comparison** | **One component, opened from anywhere** | A Compare tray: add from Players, Statistics, Market or the profile; opens side by side | **Today's spec lists Compare in both Players and Statistics.** That is duplication: build one |
| **Free agents and acquisition** | **Market** | Market › Free Agents | Players' "Free agent" filter shows them; **Bid or Add** links to Market's flow. Players does not rebuild bidding |
| **Trade** | **Market › Trade War Room** | "Propose trade" from profile or list → builder with him selected | Already specified |
| **Contract actions on my players** | **Front Office** | Profile button → Front Office action sheet | One action sheet (Front Office §12.3) |
| **Lineup decisions** | **Game Day** | Slot picker plus profile | Game Day review §12.3 |
| **Shortlists** | **Players**, consumed by events | Players › Shortlists; read by the Auction and Rookie Draft queues | Owned where players are found. Storage (local vs synced) is a decision |

**Result:** Players is a page with **two jobs**: discovery and ownership, and shortlists. Everything else is either the **shared profile** or **another page's existing workflow**. Players never re-implements Market, Front Office or Game Day actions; it links into them with the player preselected.

## 3. The main challenge: Players vs Statistics

They overlap: both are player tables with filters, and both opened Compare.

| Option | What it means | For | Against |
|---|---|---|---|
| **A · Two destinations, one table component** (recommended) | Players opens on *ownership* columns (owner, contract, status, availability, season points). Statistics opens on *production* columns (per-position metrics, spans, charts). Same table, filters and Compare tray underneath, so a column set can be switched in either | Keeps the navigation baseline (nine destinations); each page has a clear first question; no duplicate code | Two entry points to similar tables. Owners must learn which is which |
| B · Merge Statistics into Players as a "Research" tab | One destination | Fewer pages | Changes the approved navigation baseline; the research desk becomes a tab inside a scouting page and loses its own identity; heavier default page |
| C · Keep them fully separate (today's spec) | Two tables, two Compares | — | Duplicated build and divergent behavior |

**Recommendation: A.** It is the smallest change that removes the duplication without reopening navigation.

## 4. Data readiness for Keith's coverage list

| Coverage item | Status | Note |
|---|---|---|
| Ownership and rosters | **Validated** (MFL) | List reads are expensive today (#1315): needs a precomputed list before build (D1 rules) |
| Current and historical production | **Validated** (MFL points; per-player seasons) | Playoff weeks in season totals need a ruling (#1307) |
| Weekly trends, recent form | **Validated** | "Last 4" must count games played only |
| Position metrics: QB, RB, WR, TE | **Available** (nflverse box scores; UPS points themselves come from MFL) | 2026 routes are not in the database |
| Position metrics: DL, LB, DB | **Available** (nflverse) | Sack fumbles and safeties are not in the database |
| Position metrics: K, P | **Partly** | Blocked kicks are missing; field-goal distance detail is to be confirmed |
| Contract and acquisition | **Validated** (D1 contracts) | Some guarantees and acquisition notes are marked UNVERIFIED (PL-10, PL-11) |
| NFL schedule | **Validated** | |
| Matchup strength | **Unavailable** | No approved method |
| Injury status | **Validated, with a known defect** | MFL's export keeps lapsed designations, so a date check is required |
| News | **Decision first** | Source terms (#1356) |
| Dynasty value blend, APW | **Not ruled**; not shown to owners | |
| xFP | **Unavailable** until independently validated and approved | Only the Over Expectations definition is approved |
| Points per $1K | Descriptive only, never a grade | |

## 5. Where adding information would hurt (my challenge)

- **The profile must not become a wall.** The revision-2 board rendered every tab on Overview; that was its main defect. Overview gets five things:
  - header (owner, contract, status);
  - one stat line;
  - the weekly chart;
  - next games;
  - actions.
  
  Everything else sits behind its tab.
- **No "Players" versions of Market or Front Office features.** A free-agent list with bid buttons already exists in Market, and contract actions already exist in Front Office. Players links to them.
- **Matchup context stays out until validated.** A wrong "easy matchup" signal on a lineup or waiver decision is worse than none.
- **One Compare**, limited to four players, the same season and the same scoring era. That guard already exists in the Statistics spec.

## 6. Next step

After Keith rules on §3, the visual study will show:
- Browse with ownership columns, including IDP, K and P;
- the shared profile as a slide-over and full page;
- a profile for another team's player, with "Propose trade";
- the Compare tray;
- a shortlist feeding the Free Agent Auction queue.

Light and Dark, labeled samples on screen.

**Decision for Keith (one):** §3: two destinations sharing one table component and one Compare (**A**, recommended), or merge Statistics into Players (B)?

---

## 7. Ruling and independent review · 2026-12-16

**Ruling (Keith):** **Option A is approved as the working direction.** Players and Statistics stay separate destinations. Underneath, they share:
- table components;
- player data;
- filtering;
- the player profile;
- Compare.

Sharing components does not mean identical screens:
- **Players** is a scouting environment.
- **Statistics** is an analytics and research environment, and more than a sortable list.

**Game Day clarification (recorded in 03):**
- Locks follow MFL's authoritative lock and eligibility, not the scheduled kickoff alone.
- Opponent lineup visibility is validated before it's exposed. See §7.2: an existing ruling applies.

### 7.1 Shared profile: one identity, opening view by context

There is one profile component (today's `player_profile_master.js`, extended) and one set of facts and actions on desktop and Mobile 2.0. Layout differs by device.

| Opened from | Opens on | Why |
|---|---|---|
| Front Office | **Contract** | Matches Mobile 2.0; the owner came to act on a contract |
| Players | Overview | The person is the question |
| Game Day | **Game log**, this week first | A lineup decision needs this week and recent games, not the contract |
| Market (free agents) | Overview, with recent games | Acquisition is about form and fit; cost comes from Market's own sheet |
| Market (trade builder) | **Contract** | A trade is a contract transfer |
| Statistics | Game log | The research question is production |
| Rookie Draft | Prospect view (existing rookie fallback) | No UPS history yet |
| Free Agent Auction | **Contract history** + Overview | What he cost before and what his deal is worth |

**Challenge:** the opening tab is the only thing that varies. Actions, figures and section order are identical everywhere, so an owner never wonders why the same player looks different on two pages.

### 7.2 Opponent and matchup context: what already exists (verified on `main`)

| Item | Exists? | Where | Status |
|---|---|---|---|
| Fantasy points allowed by NFL team and position, all nine groups (for DL/LB/DB, the offense faced) | **Yes** | `worker/src/fpa_engine.js` (v `fpa2-2026-10-13`); `/api/fantasy-points-against`, `/api/fpa-detail`, `/api/fantasy-sos`, `/api/lineup-matchups`; Mobile Stats "Pts Agst" | Reviewed 2026-10-12. Only final games count; byes never divided by; points go to the team faced that day. Tested. **Descriptive** |
| Positional defense rank ("rank vs RB") | **Yes** | Same engine (allowed ÷ usual), `defRatings` in `/api/lineup-matchups` | A 2019–2025 backtest found it **predicts next-game outcomes barely better than chance** (QB, TE, DL and DB at 52–55%; none for RB, WR, LB, K or P). **Descriptive only** |
| Recent production allowed | **Partial** | `/api/lineup-matchups?last=N` (last N NFL weeks) | The backtest locked the default to full season |
| MFL's own pass and rush defense ranks | **Yes** | MFL `nflSchedule` (per game) | MFL-provided, descriptive |
| Schedule, kickoff and bye | **Yes**, live from MFL | `nflSchedule`, `nflByeWeeks`; kickoff cached one hour | No explicit handling of rescheduled games beyond MFL's current kickoff |
| Opponent lineup privacy | **Ruled** | "No lineup privacy" (Keith 2026-12-04, `lineup_wiring.js`) | Still verify MFL's own visibility before showing a *submitted* opponent lineup pre-kickoff |

**Recommendation:**
- Show points allowed and MFL's defense ranks as **described facts**: "LAC allowed RBs 24.1 a game, 9th most (weeks 1–14)".
- Put them in the profile's Schedule tab and in Game Day's optional columns.
- Never say "easy" or "hard", and never color-grade a matchup.
- Label the period every time.

### 7.3 Recent form and games played: a data question found during this review

Today's shared recent-form code (`site/m/season_scoring.js`) has two rules:
- recent form = the **last N final NFL weeks**;
- games = **weeks MFL posted a score row, 0.0 included**.

**What I found** (cached MFL weekly scores, weeks 12–14):
- MFL posts about 190–206 zero-score rows a week.
- Only 31–38 of those players appear in that week's nflverse stat lines.
- So many zero rows are probably players who did not play: inactive, injured or practice squad. Counting them as games would lower their per-game figures.

**But nflverse is not a participation record either.** It only lists players who recorded a stat, so a defender who played and recorded nothing is missing from it too.

**Neither source alone separates "played, scored 0" from "did not play".**

- **Classification:** data discrepancy, to investigate. It is reported here, not fixed.
- **Proposal:** test a participation source (snap counts) against MFL zero rows for a sample of weeks, then decide the definition.
- **Until then, the study labels its definition on screen:**
  - "G = games with a recorded stat line";
  - "Last 4 = last four games he played, zeros included".
- **Every table also states:**
  - the season;
  - the weeks;
  - whether playoff weeks are included (not, in the study);
  - the sample size.

### 7.4 Watchlist: one list with tags (challenge)

**Recommendation:** one private watchlist, with tags for FA Auction, Trade target, Waivers and Rookie Draft. The general watchlist is the "All" view.

Why one list:
- The same player changes purpose: a trade target becomes an auction target when his contract ends.
- Separate lists would mean copying him from list to list.
- Each event page reads only its own tag.

Rules:
- **Nothing is ever submitted from the list.** Nominate and Bid open the normal sheet with the player chosen.
- A player tagged for the auction shows in the auction queue only **once MFL lists him in the pool**. A final-year contract can still be extended or tagged.
- Private unless explicitly shared. Storage and sync stay a separate decision.

### 7.5 Other challenges

- **"Free agent" is a roster fact, not an action.** The filter reads "Not on a roster". Whether you can bid, add or nominate comes from Market's live window.
- **The precomputed list:**
  - It is a **read model** for browsing. It carries its build time on screen ("as of 6:02 AM").
  - It is never consulted for transaction eligibility; every action re-reads live state.
- **Compare across seasons or eras:** allowed, never blocked.
  - Each column is labeled ("2023 · pre-superflex"), and the "best" highlighting is dropped for that row.
  - Across positions, it shows only points, per game and contract; position-only stats show within a position.
  - The selection persists across pages in the session.
- **Unavailable vs zero:**
  - Safeties, sack fumbles and blocked kicks are in the nflverse source but not yet stored in the league database (`nfl_player_weekly` is at its column cap; migration 0114 lists them as "must land later", in `_ext`). Until they're loaded, they show "not stored yet", never 0.
  - 2026 routes and xFP show "Not available", never 0.
  - xFP keeps **Actual PPG | xFP PPG | Over Expectations**, with Not available until approved.
  - The dynasty valuation blend stays out.
- **Not added:** a separate "news" page and a separate trend page. Both live in the profile and in Statistics.

### 7.6 Visual study (private, seven frames)

1. Scouting across the league (WR shown; all nine positions as equal chips).
2. Linebacker research with defensive columns, plus kicker and punter tables.
3. Full profile of my player (Bijan Robinson): contract, acquisition history, week by week, xFP layout.
4. Another franchise's player as a slide-over (Jahmyr Gibbs, Pure Greatness), with Propose trade disabled and the reason given (trading closed).
5. Compare: four running backs, production and contract obligations.
6. The tagged watchlist feeding the Free Agent Auction.
7. Players vs Statistics: the same data with different jobs (PPG vs salary scatter, weekly heat map).

**Real data:**
- 2026 MFL weekly points, weeks 1–14;
- rosters, salaries and contracts;
- injuries;
- franchise marks;
- nflverse box-score stats;
- Bijan's history from the validated board.

**Samples, labeled on screen:** watchlist notes and auction-pool status. Headshots are placeholders.

### 7.7 Status

- Players architecture is accepted as the working direction. **Visual approval is pending.**
- The Home, Front Office and Game Day refinements remain recorded.

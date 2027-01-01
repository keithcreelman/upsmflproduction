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

---

## 8. Visual review rulings and refinements · 2026-12-16

**Ruling (Keith):** the Players architecture and its functional visual direction are **accepted, subject to the refinements below.** These are for the targeted revision cycle; other area reviews continue without waiting for it.

### 8.1 Games played: Option A approved

- **The intended definition:** an NFL game in which the player participated, regardless of whether his fantasy production was positive, negative or zero. MFL stays the authority for UPS scoring; participation sets only the denominator.
- **Run as a separate investigation** with its own evidence, branch and report (`docs/data_investigations/`). It covers:
  - offensive, defensive and special-teams participation;
  - participation without a box-score stat;
  - zero and negative games;
  - active-not-played, inactive and injured players;
  - kickers, punters and returners;
  - mid-season team changes;
  - historical coverage;
  - impact on season PPG, last-four PPG, ranks and salary efficiency.
- **Until it reports,** every screen labels games as "weeks with an NFL stat line" and never calls them verified games played. Last four games played and last four NFL weeks stay separate measures.
- **No production change is authorized.**
- **Investigation reported (2026-12-16, draft PR #1755, `docs/data_investigations/games_played_2026-12-16.md`):**
  - An MFL 0.0 row means *played, scored nothing*: 2,583 of 2,584 ID-matched 2026 zero rows have NFL gamebook snaps. I recounted this from the report's cached files; the one exception is Joe Flacco, Week 1. MFL posts no row in a bye week.
  - **This corrects my studies.** The Players and Statistics studies counted games as "weeks with an NFL stat line." That undercounts games: blocking tight ends, defenders without a tackle and special-teams players play without a stat line. MFL score rows are the better interim count. The studies' hatched "no stat line" cell becomes "no MFL score (did not play)".
  - "Last 4 games played" and "last 4 NFL weeks" differ for 196 of 461 rostered players, confirming they need separate labels.
  - The report recommends competition ranks with a shared "T-", consistent with §8.3.
  - The decision (keep MFL rows audited against gamebook snaps, or build the snap correction) is in the report §9 and awaits Keith.

### 8.2 Profile Performance section (the football analysis)

- **The profile gains a Performance tab,** demonstrated in the Statistics study frame 3:
  - splits for the season, the last four games played, the last four NFL weeks, and the same weeks last season;
  - usage by week on a fixed scale;
  - a game-by-game box score.
- **The position stat templates the existing profile already has** (`player_profile_master.js` `RAW_TMPL` / `GL_TMPL`) carry forward and improve.

Metrics inventory, verified on `main` 2026-12-16:

| Position | Default (stored, shown today) | Research (stored, optional) | Held: known data problem | Not stored |
|---|---|---|---|---|
| QB | Att, Cmp, Cmp%, Pass yds, TD, INT, rush att/yds/TD | Air yards, red zone, EPA/CPOE (season), pressured/hurried (PFR 2018+) | Sack yards stored negative (audit C3) | Sack fumbles (in nflverse) |
| RB | Carries, rush yds, Y/car, targets, rec, rec yds, TD | Target share (computed), red zone, YBC/YAC per carry, broken tackles | — | Weekly receiving YAC (in nflverse) |
| WR / TE | Targets, rec, yds, TD, target share | Air-yard share, aDOT (season), red zone, routes/YPRR | Routes arrive only after the season ends | Weekly receiving YAC |
| DL | Solo, assists, TFL, sacks, QB hits | PD, FF, FR, INT, sack yards, snaps | Pressures and missed tackles (20 stub player-games; repair prepared, not applied) | Safeties, blocked kicks |
| LB | Solo, assists, TFL, sacks, INT, PD | Coverage allowed (PFR), snaps | Same pressure/missed-tackle repair | Safeties |
| DB | Solo, assists, INT, PD | Coverage allowed, snaps | Same | Safeties |
| K | FG made/att by distance, XP | Exact average FG distance | Recon 84% exact | Missed-FG distance, blocks |
| P | Punts, gross yds, inside 20 | Touchbacks, inside 5/10/15 | "Net" is not the official NFL net (touchbacks not charged); recon 31% exact | Hang time, fair catches |

- **Snaps:**
  - Stored in `nfl_player_snaps` for 2013–2025, from nflverse snap counts compiled by Pro Football Reference.
  - 2026 coverage and the source's acceptability are part of the games-played investigation.
- **xFP:** offense only, held until approved. The profile shows Actual PPG | xFP PPG Not available | Over Expectations Not available.
- **Existing defects found** (fixes for today's product, outside Desktop 2.0; not changed here):
  1. The desktop profile's "Tkl" is solo tackles only. MFL's TK counts solo + with-assist.
  2. Punter Net Avg in the Raw Stats table is always "—".
  3. The "UPS Season" tooltip says it matches PFR season totals, but it drops NFL Week 18 for 2021 onward.
  4. The bundle never reads `nfl_player_weekly_ext` or the routes table. QB hits are selected but never displayed.

  Any tackles column must say which definition it uses. The Players study's "Tackles" was NFL combined (solo + assists).

### 8.3 Discovery

- **Each row supports:**
  - add/remove Compare (checkbox);
  - add/remove watchlist tags (☆);
  - open the profile (name);
  - find by NFL team or UPS franchise (one search box);
  - change sort and rank basis;
  - configure columns per position;
  - page through the complete population. The study showed leaders only.
- **Ranking rules: today they disagree.**

| Surface | Rule |
|---|---|
| Mobile live | Ordinal rank, broken by PPG → points → id. No ties. |
| Historical seasons | Dense rank on totals, playoff weeks included |
| Player Scoring report | `DENSE_RANK` |
| AP wins | Competition `RANK()` |

- **Recommendation:**
  - One rule everywhere: **competition ranking with a visible T** (1, 2, T-3, T-3, 5).
  - Two named ranks: **Points rank** (everyone with a stat line) and **PPG rank** (only players with at least half the window's weeks, rounded up). That is the rule Mobile 2.0 already uses, 7 games for weeks 1–14.
  - Every table states its season, weeks, and whether UPS playoff weeks are included.
- **Position-specific columns:**
  - Each position gets its own column set in the product (Statistics study frame 2).
  - The LB filter will not show kicker and punter tables beneath it.
- **Unavailable data:** one explanatory indicator per metric, in the column header, with one note. It is not repeated on every row.

### 8.4 Contract presentation (canon §6.C1, §C5.1)

| Label | Definition | Gibbs (2026 view) |
|---|---|---|
| 2026 salary (cap hit) | This season's salary | $31K |
| Future salaries | Each later contract year | 2027 $31K |
| Remaining salary | This season + later years | $62K |
| Total contract value (TCV), as recorded | Fixed at signing or extension; includes years already played; re-based only by a restructure | $73K (includes 2025's $11K) |
| AAV, as recorded | The token set at signing or extension; never recomputed; live MFL tokens can be unreliable | $31K |
| Guarantee | 75% of TCV, **not** of the remaining salary | $54.8K |
| Cost to release now | Guarantee − salary earned, with the canon's exceptions and timing bucket. Server value from the drop preview (`computeDropPenalty`); never estimated in the browser | From the drop preview |
| Next season's commitment | 2027 salaries on the roster | $31K |

- **My errors in the Players study:**
  - Compare showed "Total value $73K" beside the remaining years without saying what TCV includes.
  - It colored the cheapest 2026 salary green, as if cheapest meant best.

  Both are fixed in the Statistics study's Compare (frame 7).
- **Data question noted, not resolved:** Smith-Njigba is recorded as `Vet-Ext2-FL` with years $14K / $1K / $55K (restructure 2025). The FL suffix and the year shape should be checked against canon before the profile shows them.

### 8.5 Compare

- **Keep the single shared tool.**
  - Optional position-specific rows; for receivers: targets per game, target share, air-yard share, yards after catch.
  - Weekly charts on one identical scale with aligned weeks. Bye (B), no stat line (dashed) and a played zero (red) are distinct.
  - "Highest" marks a factual leader. A salary row may say "Lowest" as a fact, never as "best".
- **Scoring-era labels come from the canon's era table, never fixed years in the page.**
  - Superflex era: **2022 onward**. TE premium: **2025 onward**.
  - My footer's "2023 · pre-superflex" was wrong; the corrected example is "2021 · before Superflex (2022)".
  - The canon itself marks the TE premium vote year "verify".

### 8.6 Watchlist (one private list with tags: approved)

- **Defects in my study:**
  - The FA Auction chip was selected (4), but the table showed all six entries. My build didn't filter.
  - The downstream auction example listed three of the four tagged players (it dropped Alex Singleton).

  In the revision, the chip filters the table, and the auction view lists every tagged player with his status.
- **Add, edit and remove.**
  - ☆ on any row, profile or Compare opens a small menu of tags (check or uncheck) with an optional private note.
  - Removing the last tag removes the player. The watchlist page edits tags and notes in place.
- **Status wording:**
  - "Contract ends after 2026, may reach the auction" is a *possible* target.
  - "In the auction pool (MFL)" is *confirmed* for nomination.
  - These are two different labels; only the second offers Nominate.
- **"Why one list, not five" moves out of the owner screen.** It lives here.
- **Storage (investigated, decision later).** No watchlist exists in the code today. What does exist:
  - The Rookie Draft queue is device-local `sessionStorage` per franchise, lost when the tab closes.
  - Trade-bait notes are server-side in D1 (`ups_trade_bait_notes`, keyed league/season/franchise/player) and shared by Mobile and Desktop.
  - MFL has a native `myWatchList` export/import that nothing uses.

  Options for syncing Mobile 2.0 and Desktop 2.0:

| Option | Syncs Mobile and Desktop | Tags and notes | Cost |
|---|---|---|---|
| A: MFL native watch list | Yes, plus MFL's own apps | No | MFL write per change |
| B: a D1 table keyed by franchise + player (like trade-bait notes) | Yes | Yes | Small writes per change |
| C: device only | No | Yes | None |

  **Preliminary recommendation: B.**
  - Privacy follows the franchise, so co-owners of one franchise would share the list. That needs Keith's confirmation.
  - The storage decision stays separate, as ruled.

### 8.6a Watchlist identity (investigated 2026-12-16, after Keith's working preference)

**Keith's working preference:** a private **owner-level** watchlist that can eventually sync across desktop and mobile. A franchise-shared list is a different product and must not be substituted silently.

**What the site can identify today:** the franchise, not the person.

- **Desktop pages on MFL:** they pass the MFL session to the worker. The worker checks it with MFL's `myleagues` export and keeps only the matching league's franchise ID and name (`worker/src/index.js` about 16371–16410; same pattern in `admin_authority.js` and `trade_authz.js`). MFL's answer carries no user ID, username or email, and the worker never stores the session value.
- **Mobile 1.0, Mobile 2.0 Beta and the test-only session design:** all resolve to the same franchise identity.
- **Co-owners can't be told apart.** The league has had co-owned franchises, and two co-owners resolve to the same franchise whether they share a login or not.
- **The only per-person mapping** is the Discord bot's `discord_owners` table (Discord user → franchise, several people per franchise). The website never learns a visitor's Discord identity.
- **Caveats:**
  - A commissioner session can act as another franchise.
  - Pages served outside MFL depend on the session being passed in.
  - The mobile session lives on one device.

**Options (no storage decision requested yet):**

| Option | Private to one owner? | Syncs desktop and mobile | Limitation |
|---|---|---|---|
| Device-only list | Yes, per device and browser | No | Lost when storage is cleared; a co-owner on another device has their own |
| Franchise list (D1, like trade-bait notes) | **No:** shared by everyone who signs in as the franchise | Yes | A different product (shared franchise watchlist); it would need to be labeled as shared |
| Owner identity added first, then an owner list | Yes | Yes | Needs a new per-person identity (for example linking an MFL sign-in to a person through Discord or a UPS account). That is separate identity work, and it touches auth, so it needs its own review |
| Device-only now, moved to an owner list when identity exists | Yes | Later | Two steps; the move needs the owner's confirmation |

**What the earlier preliminary pick, "B (D1 by franchise)", turns out to mean:** it is the shared-franchise product, so it no longer stands as a recommendation for an owner-private list.

### 8.7 Statistics direction

Accepted direction; the dedicated review is in [area review 05](05_statistics.md).

### 8.8 Visual identity

- Existing franchise assets stay as placeholders.
- The horizontal banners don't read well at table size. That supports the separate franchise identity project.
- No logo work here, and Desktop 2.0 is not delayed for it.

### 8.9 Status

- Players architecture and functional visual direction are accepted, subject to these refinements.
- The games-played investigation is approved; the definition needs its evidence before implementation.
- Gate 1B remains under review. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized.

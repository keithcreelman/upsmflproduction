# UPS 3.0 · Design Gate 1, revised after rejection (REJECTED)

> **REJECTED by Keith, 2026-12-15.** The "Ledger" direction is not approved. Keith: plain is not professional, dense is not sophisticated, and removing visual elements is not a design strategy. Kept for historical reference only. Do not build from it.
> The initiative is renamed **UPS Desktop 2.0** (formerly "UPS 3.0"); UPS Mobile 2.0 is the existing mobile product. The replacement Gate 1 is split into 1A (product discovery), 1B (visual direction) and 1C (integrated prototype). See [`README.md`](README.md).

**Status:** rejected 2026-12-15. Was a draft for Keith's review.
**Replaces the direction in:** [`GATE1.md`](GATE1.md). That document is unchanged and kept as the record of the rejected version. Keith rejected it on 2026-12-10 in #1739: its three concepts looked like generic AI dashboards. That rejection controls this revision.
**Scope:** research, assessment, information architecture (IA), a shared design system, one direction and one clickable prototype. No deploy. `/m/` and `/m2/` are untouched. No production reads or writes. The Market bid-group warning is a separate workstream (PR #1712) and is not covered here.

**Contents.** 1 Method and limits · 2 Competitive teardown · 3 Current UPS desktop · 4 UPS 2.0 mobile · 5 Opportunities, ranked · 6 Direction · 7 IA · 8 Design system · 9 Prototype · 10 Rationale trace · 11 Open decisions

---

## 1. Method and limits

| Source | How it was examined | Limits |
|---|---|---|
| ESPN | Keith's signed-in league in Chrome, read-only. Checked My Team, Scoreboard, Box score, Standings, Players, Player card, Activity, History. | Desktop only (see below). |
| Yahoo | Keith's signed-in leagues, read-only. Checked My Leagues, League home, Matchups, Playoffs, Transactions, Commissioner updates, Standings, All-time, My Team, Matchup, Players, Player card. | Desktop only. |
| CBS | Keith's signed-in league, read-only. Checked League home, My Team, Live scoring, Transactions, History (Overview, All-time standings, Record book). | Desktop only. |
| Sleeper | **Not used hands-on.** Keith has no account. Documentation only: trading help and product pages. | No authenticated evidence. |
| Fantrax | **Not used hands-on.** Keith has no account, and the public feature page needs JavaScript to render text. | No evidence at all. |
| UPS desktop (MFL, league 74598) | Read-only, using Keith's commissioner session. Checked Home, Game Day, Front Office (Rosters, Contracts, player drawer) and Standings. | The commissioner session is franchise 0000, so Home and Game Day showed no team. No write buttons were pressed. |
| UPS 2.0 Beta | Signed out, at desktop width, plus Keith's own phone screenshots from 12-10. | Signed-out views only. |

- **Mobile limitation.** The Chrome window could not be resized below 1075 px, so no competitor phone layout was captured with a real sign-in. Mobile conclusions rest on UPS 2.0, which is the mobile reference Keith named, plus the competitors' desktop patterns.
- **Screenshots.** 57 screenshots and a per-screen log are stored privately in `~/Code/MFL/ups3_research_private/` (custodian: Keith). They show other leagues' managers and team names, so they stay out of this public repository. This document names a screenshot file where a finding depends on it.

---

## 2. Competitive teardown

### 2.1 What each product does best (and worst)

**ESPN: the densest lineup table** (`espn_myteam_lineup`, `espn_players_*`, `espn_player_card`)
- **One roster with column sets.** Overview, Stats, Schedule, News, Projections and Ranks are tabs. Each tab changes the columns, never the rows.
- **Clear table structure.** A grouped header row (Starters | NFL Week | Season), a slot column, a Move button on each row, and a totals row after starters and after bench.
- **Player card opens over the list.** It is a modal that keeps your place, with an arrow to step to the next player. The header shows owner or waiver status, the injury band with expected return, and rank, average and % rostered.
- **Waiver state in the status column,** e.g. "WA (Wed)".
- **Worst:** promos and an ad slot take about 200 px above the fold. History is shallow: a trophy podium and final standings only.

**Yahoo: the best matchup and the best change history** (`yahoo_matchup_spine`, `yahoo_recent_transactions`, `yahoo_commish_updates`, `yahoo_player_card`)
- **Mirrored matchup with a position spine** down the center: `stat line | player | proj | pts  POS  pts | proj | player | stat line`. You read one position at a time across both teams.
- **Transactions group add and drop together,** with + and − markers and tabs All / Added / Dropped / Trades / Bids.
- **Commissioner audit log.** Every settings change is listed as "X changed from A to B", with who and when. This is a strong trust pattern for a league with many rules.
- **Player card keeps the list's other players in a left rail.** Its tabs are Game Log, Season, Forecast, History and League Availability.
- **Standings carry roster-management columns:** waiver budget and moves.
- **Worst:** a roughly 240 px video/ad banner. Roster rows are about 74 px tall, so the lineup is less dense.

**CBS: the best history and the best live progress** (`cbs_history_overview`, `cbs_alltime_standings`, `cbs_live_scoring`, `cbs_myteam_table`, `cbs_transactions`)
- **History.** Overview | Year by Year | Record Book | Team Histories, a trophy shelf per team, and all-time standings with **manager tenure ranges** (e.g. "(2004-26)"). This is the closest analog to UPS's owner-attribution work.
- **Live scoring** shows P / YTP / PMR: players playing, yet to play, and player minutes remaining. A persistent scoreboard strip shows every matchup.
- **Densest roster table:** no headshots, about 47 px rows, 11 column-set views, and grouped column headers.
- **Transactions mark your own team** with a left bar.
- **Worst:** a hero banner and ads. The auto-written league feed sits in the center column of home, competing with scores and standings. Record-book bar charts add little over a ranked table.

**Sleeper (documentation only)**
- Trading is a conversation: offers can be accepted, declined, countered or modified (add a pick or FAAB), and offers can expire.
- A trade block includes picks and posts to league chat.
- Chat sits at the center of the product.
- UPS has Discord for conversation, so chat is out of scope here. The useful pattern is "counter by editing the current offer".

**Fantrax:** no evidence. This is not a gap in UPS's direction: Fantrax's reputation for deep custom-league settings is exactly what UPS covers with its own rules canon.

### 2.2 Patterns ranked by fit for UPS

| Pattern | Seen in | Fit for UPS | Used in prototype |
|---|---|---|---|
| Column-set views on the same roster rows | ESPN, CBS, UPS FO (Performance \| Contract) | High: UPS has more columns than any competitor (contracts, multi-year cap) | Team: Lineup · Season · Contracts · Cap plan · Draft picks |
| All-matchup scoreboard strip | ESPN, CBS | High. UPS variant: rank all 12 scores, because all-play is a core UPS metric | Home and Matchup strip |
| Position spine matchup | Yahoo | High. UPS variant: one tab per opponent (2–3 games a week) | Matchup |
| Live progress counts | CBS | High | "6 final · 7 playing · 5 to play" |
| Player card over the list, with prev/next | ESPN, Yahoo, UPS FO drawer | High | Drawer (desktop), sheet (phone) |
| Grouped add+drop transactions, own-team bar | Yahoo, CBS | High | League › Transactions |
| History with tenure and record book | CBS | High: UPS already stores this | History (champions now, rest planned) |
| Settings/rules change log | Yahoo | High: UPS rules change by ruling | Planned under Rules (Gate 2) |
| Waiver status as text in the status column | ESPN, Yahoo | High | Market status column |
| Roster-management columns in standings | Yahoo | Medium. UPS variant: cap space | Standings "Space" column |
| Hero art, promo banners, ads, video | All | Anti-pattern | Not used |
| Auto-written league feed on home | CBS | Low: UPS Center already does this better | Link only |
| Chat-centered product | Sleeper | Out of scope: Discord | Not used |

---

## 3. Current UPS desktop (MFL-hosted): assessment

**What works (keep)**
- **Standings is the strongest screen** (`ups_standings`). It has views (Full League, Divisions, Playoff Picture, Forecast, Weekly, Trends), a status line ("Through week 14 of 14 · final scores · seeds are set"), seed badges, a cut line, all-play, all-time AP rank, and PF per week.
- **Front Office has the deepest data in fantasy football** (`ups_fo_*`). It has a Performance | Contract column toggle, contract columns no competitor offers (TCV, GTD, earned through week N, per week, drop penalty), rich filters, and a provenance line saying where each number came from.
- **The player drawer** (`ups_fo_player_drawer`) keeps the table visible. It has Contract History and Transaction Log tabs.

**What fails**
1. **Home is a poster, not a home.** A roughly 430 px AI-art champion hero fills the first screen. Live scores, your matchup and deadlines are not visible. For the commissioner session the team area shows "Loading My Team…" and then a franchise picker.
2. **Navigation has 14 top-level targets in two rows** (10 tabs, 2 dropdowns, Become Owner, Lite Mode). They mix daily tasks (Game Day), seasonal hubs (Auction Hub, Rookie Draft Hub), tools (Commish Settings) and legacy links. There is no single place for "my team".
3. **Performance.** The Front Office roster takes about 20 s to load. Names are shown "Last, First" and wrap to 2–3 lines, which wastes the density the table could give.
4. **Language.** The drawer copy is engineer-facing ("Drop fires §D1 cap penalty"). League KPI tiles (358/360 active, $3.39M allocation) answer commissioner questions on an owner screen.
5. **Visual system.** Each hub has its own styling, so it does not feel like one product.

---

## 4. UPS 2.0 mobile: what to preserve

UPS 2.0 is the positive reference for phone. Keep:

| Keep | Why |
|---|---|
| Four-tab bottom bar: Home · Team · Market · League | Matches thumb reach and the owner's four jobs. |
| Segmented sub-tabs (Team: Roster · Performance · Contracts · Trades; League: Scores · Standings · Schedule · Transactions) | Same idea as desktop column sets, at phone scale. |
| Freshness line "✓ Data as of … · Week 15" | Trust. Competitors show nothing comparable. |
| Contract-first player profile (Contract · Stats · Schedule · News · More) | The UPS differentiator, put first. |
| Deadline bar ("Next · Dec 17, 9 AM ET · 2d left · 2 actions") and Extend/MYM chips | Turns rules into tasks. |
| Multi-year contract columns with expiry groups ("Expires 2026 · 18 players · $171K") | Unique to UPS. Desktop reuses the same grouping. |
| Honest empty and error states ("The lineup isn't empty…") | Better than any competitor seen. |
| Position-colored pills, 44 px touch targets, system fonts, tabular numbers | Matches iOS conventions. |

What 2.0 should **not** become on desktop: at desktop width it renders as a 440 px column centered with about 320 px empty on each side (`ups2_team_roster`). Stretching it would mean wide cards with less information per screen than the MFL desktop it replaces.

---

## 5. Opportunities, ranked

Ranked by owner value × how often it is used ÷ build risk.

1. **One home that answers "how am I doing right now, and what do I need to do?"** Your score against each of this week's opponents, all-play rank, live progress counts, a needs-attention queue (empty slots, questionable starters, next deadline, roster at 30/30), and standings. This replaces the champion poster.
2. **Roster table with column sets** (Lineup · Season · Contracts · Cap plan · Picks) and inline Move. This merges Game Day lineups and Front Office into one Team page.
3. **Multi-opponent matchup.** No competitor handles 2–3 head-to-head games a week. UPS shows one tab per game, each with a position spine, plus all-play against everyone.
4. **Market with cap and roster consequences before you act:** "If won: 31/30 active, $23K cap space". This applies to first-come adds and blind bids.
5. **Trade builder with multi-year cap impact** and the canon validations: the cap is a hard stop, exactly at the cap is allowed, and roster counts warn only.
6. **Contract-first player drawer/sheet** with prev/next through the current list.
7. **League history in the CBS model,** using UPS's owner-attribution data: tenure, all-time all-play and head-to-head, record book.
8. **Transactions with contract events as first-class types** (extension, MYM, restructure, tag) next to adds, drops and trades.
9. **Rules change log** (Yahoo commissioner audit pattern) linked to the decision register.
10. **Owner-facing wording** throughout, with technical detail moved to Help.

---

## 6. The one direction: "Ledger"

A UPS desktop that reads like a well-set financial ledger, and a UPS phone app that is UPS 2.0 grown up. Both share the same words, numbers, components and colors.

- **Desktop is dense and analytical.**
  - Full-width tables, 36 px rows, grouped column headers, sticky headers, and right-aligned tabular numbers.
  - One persistent product bar with seven destinations, plus a scoreboard strip wherever scores matter.
  - Cards appear only where content is a different kind of thing. Elsewhere, panels with a thin header bar.
  - KPI tiles are replaced by a single **ledger line**: *Cap space $24,000 ▬ · Used $276,000 of $300K · Active 30/30 · Taxi 3/10 · IR 2/15 · 2027 committed $129,000*.
- **Phone builds on 2.0:** the same four tabs, segments, row lists and sheets. Desktop-only depth (Cap plan, grouped headers, side-by-side trade) becomes a step-by-step flow on phone (trade: Partner → You send → You get → Review).
- **Shared across both:**
  - the same route names;
  - the same terms (Cap space, Active 30/30, Taxi, IR, all-play, WW, Expires after 2027);
  - the same pills and chips;
  - the same calculations (cap after IR half and taxi $0, all-play %);
  - the same sample-data and "nothing is sent" disclosures.
- **No decoration:** no hero art, gradients, illustration or oversized numbers apart from the live score. Color is reserved for position, state (win/lose, warning, error) and your own team (a pale yellow row, like CBS's own-team marker).

---

## 7. Information architecture

### 7.1 Desktop (≥ 1024 px)

```
Top bar:  UPS · season · week + live clock · global player search · signed-in team
Product:  Home | Team | Matchup | Market | Trades | League | History      Rules · Commish (commissioner only)

Home       scoreboard strip · your week (one row per opponent) · league games · activity
           right rail: needs attention · standings by division · your team ledger line
Team       team switcher · ledger line · views: Lineup | Season | Contracts | Cap plan | Draft picks
           Lineup: Starters (18 UPS slots) / Bench / Taxi / IR, Move inline, totals row
Matchup    week stepper · team picker · scoreboard strip · opponent tabs (Game 1 of 2…) · spine
Market     Players | Bids | Watch list · filters · sortable table · bid panel docked right
Trades     your roster | partner roster | offer panel with checks and 2026-2028 cap impact
League     Standings | Scores | Transactions | Divisions   (+ Schedule, Playoffs in Gate 2)
History    Champions · Title leaders · (Gate 2: franchises, all-time, record book, drafts)
Player     right drawer over any list: Contract | Performance | Game log | News, prev/next
```

### 7.2 Phone (< 768 px)

```
Bottom tabs: Home | Team | Market | League   (same as 2.0)
Home     your week by opponent → Matchup (pushed screen with back) · needs attention · all-play row · activity
Team     segments Lineup | Season | Contracts | Trades (Trades pushes the trade flow)
Market   segments Players | Bids
League   segments Standings | Scores | Transactions | History
Player   bottom sheet: Contract | Performance | Game log | News, actions pinned at bottom
```

### 7.3 How desktop and phone map

| Desktop | Phone |
|---|---|
| Home | Home |
| Team › Lineup / Season / Contracts | Team › Lineup / Season / Contracts |
| Team › Cap plan, Draft picks | Team › Contracts (cap plan folds into the contract groups in Gate 2) |
| Matchup | Home › your game → Matchup |
| Market | Market |
| Trades | Team › Trades → 4-step flow |
| League, History | League segments |
| Drawer | Sheet |

---

## 8. Shared design system

**Color.** UPS 2.0 tokens, light and dark, via `light-dark()`:

| Token | Light | Use |
|---|---|---|
| `--bg` / `--sf` / `--s2` | #e9eef6 / #fff / #f2f5fa | page / surface / header bands |
| `--tx` / `--mu` | #0f213f / #4a6184 | text / secondary |
| `--ac` | #1d4ed8 | links, selection, primary action |
| `--ok` / `--wn` / `--cr` | #0b6b49 / #8a5300 / #b4232d | winning, fits / warning, questionable / error, over cap, out |
| `--me` | #fff7d6 | your team's rows |
| `--nav` | #0f213f | top bar only |
| Position | QB #c2185b · RB #00695c · WR #0b57d0 · TE #b34700 · K/P #4b5b73 · IDP #6a2fc9 | pills only |

**Type.**
- System font stack, with `font-variant-numeric: tabular-nums` everywhere.
- Desktop body 14/13 px. Table headers 11 px uppercase.
- Page title 22 px. The live score is the only display size (34 px desktop, 28 px phone).

**Spacing.**
- Desktop: 4/8/12/14 px rhythm, 36 px table rows, 44 px nav.
- Phone: 44 px minimum targets, 52 px rows.

**Components (one definition, both layouts).**
- Position pill, injury chip (Q/D/O/IR), contract-type chip.
- Player cell (pill · name link · NFL team).
- Ledger line, scoreboard strip, opponent tab.
- Data table: grouped header, group band, totals row, own-team row, sort state.
- Segmented control, filter chips, stepper.
- Message box (ok / warn / error, with a bold one-line headline).
- Drawer and sheet, toast.
- Sample badge, freshness line.

**Writing.**
- Owner language, and American spelling.
- Never invent a number: xFP and Over Expectations say "Not available"; cut cost says "Worker"; win probability is omitted because UPS has no approved model.
- Each disclosure is one line.

---

## 9. The prototype

**Files:** [`gate1r/prototype/`](gate1r/prototype/) (`index.html`, `app.js`, `data.js`, `build_fixture.py`). Screenshots: [`gate1r/screens/`](gate1r/screens/), desktop at 1366 px and phone at 375 and 320 px.

**Data, honestly labeled**
- **Real (test league 25625, MFL read-only export, 2026-12-15):** franchises, divisions, schedule weeks 1–14, rosters, salaries, contracts, future draft picks and transactions. Champions and title leaders come from the public UPS site data.
- **Sample:** points, projections, injuries, and taxi/IR placements. Standings and all-play are computed from those sample points.
- **Topped-up rosters.** Test-league rosters are partial copies, so each team is topped up to a legal 28-player active roster with sample rows. Those rows are flagged "sample row" in Contracts.
- **Labeling.** The sample status is shown on every scored screen and in the phone header band.
- **Sample clock.** Week 14 is live, Sunday 3:40 PM.

**Journeys to try**
1. **Home → Open matchup → Game 2 tab → tap any player → next player arrow.** Shows the multi-opponent spine and the drawer.
2. **Team → Move on a starter → a green "Here" on the bench → toast.** Locked players can't move; if no legal swap exists, it says so.
3. **Team → Contracts / Cap plan.** Shows expiry groups, the 2026–2029 salary by season, and room under $300K by position group.
4. **Market → WR → Bid → set an amount → choose a drop → Save to Bids → Bids tab.** The roster and cap checks change as you edit.
5. **Trades → tick players on both sides.** The cap check turns red when a team goes over, and Send offer disables.
6. **League → Standings / Transactions › Mine;** History.
7. **Preview: Phone** (or open on a phone). Repeat 1, 4 and 5 using the bottom tabs. The trade becomes a 4-step flow.

**Local only.** Every action is local: lineup moves, bids and offers are held in page memory and are never sent to MFL or the Worker.

**Not verified:**
- real Safari on an iPhone (headless WebKit at 375/320 only);
- authenticated MFL behavior;
- real live-scoring timing;
- screen-reader passes;
- performance on production-sized data.

---

## 10. Rationale trace

| Decision | Traced to |
|---|---|
| Seven-item product bar instead of 14 targets | UPS desktop finding 3.2; ESPN/Yahoo/CBS all use ≤ 8 product destinations |
| Home = your week + needs attention, no hero | UPS finding 3.1; ESPN/Yahoo/CBS banners are the main thing all three get wrong |
| Scoreboard strip ranked by score with all-play record | ESPN/CBS strip + UPS canon (all-play is core; wild cards use all-play) |
| Opponent tabs on Matchup | UPS canon: 2–3 head-to-head games per regular-season week. No competitor supports this |
| Position spine | Yahoo `yahoo_matchup_spine` |
| P / YTP counts | CBS `cbs_live_scoring` |
| Column sets on the roster | ESPN `espn_myteam_lineup`, CBS `cbs_myteam_table`, UPS FO Performance \| Contract |
| 18 UPS slots incl. SF, PK, PN, IDP, Defensive Flex | `docs/league_context_v1.md` starting lineup |
| Ledger line instead of KPI tiles | Keith 12-10: no generic dashboard tiles; FO tiles answered commissioner questions |
| Taxi $0, IR half, hard cap, exactly-at-cap allowed | `docs/league_context_v1.md` roster/cap rules; trade cap hard stop ruling |
| FCFS add = $1,000 · 1 yr · WW; bids become 2026 salary; groups are not priorities | `docs/league_context_v1.md` §A4, §A5 |
| Contract-first player sheet | UPS 2.0 `ups2_player_profile` |
| Drawer with prev/next | ESPN arrow, Yahoo rail, UPS FO drawer |
| Grouped transactions, own-team marker | Yahoo `yahoo_recent_transactions`, CBS `cbs_transactions` |
| History in CBS form | CBS `cbs_history_overview`, `cbs_alltime_standings`; UPS owner-attribution work (#1329) |
| xFP "Not available", no win probability | Hard rule: no invented stats or models |
| Phone keeps 2.0's tabs, segments, freshness line | Keith 12-10: 2.0 looks good; built for mobile |

---

## 11. Open decisions (one at a time, in this order)

1. **Approve "Ledger" as the single UPS 3.0 direction,** based on this document and the prototype. Recommended: approve, so Gate 2 can scope a build plan. Nothing is built or deployed before that.
2. Later, only after 1:
   - whether desktop Home replaces the MFL home page or sits beside it during transition;
   - where Rules and the change log live;
   - Gate 2 data needs, starting with live scores and contract history from the Worker.

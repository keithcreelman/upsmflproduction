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

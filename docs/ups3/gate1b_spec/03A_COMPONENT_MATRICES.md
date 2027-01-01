# Document 3, Appendix · Full component and visualization matrices

Reference material for [Document 3](03_COMPONENT_AUDIT.md). You do not need to read this to review Document 3; it holds the row-by-row evidence behind the counts and findings there.

**Coverage:** all 30 Gate 1B study boards (the original 14 and the 16 revision-2 boards), in three groups. Each group has a component matrix (A) and a visualization audit (B).

**Notes on references:** row IDs (for example `FO2-05`, `ST2-14`, `v06-04`) are stable component IDs used in review. Letters such as "report A" or "D §3" refer to the private research notes behind this specification (data validation and method studies); they are not public. Generator names (`gen_*.py`) refer to the private board generators. Franchise names appear; owner names do not. Franchise-art privacy remarks are kept general here and handled in the private privacy review.

---

## Home, Front Office, Player, Market, Trade Room, Main (10 boards)

### A. Component disposition matrix

Key:
- **Y / N / Partly** answer the yes/no columns.
- **"Table better?"** applies only to charts. n/a otherwise.
- **Data reliability** uses the brief's categories, plus WRONG or UNVERIFIED where a validation report says so.

#### 01_Main: system, navigation, franchise identity

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| MAIN-01 | 01_Main | Top bar: UPS wordmark + tagline | hero/header | Where am I? | Y | N | Y | Y (global) | Every board | Default | n/a | n/a | REFINE | Global header | A cheap identity anchor: one 48 px row. **Correction (Keith, 2026-12-16):** the league is "UPS" only; drop the expanded name and the unverified founding date; the league mark replaces the wordmark once approved. |
| MAIN-02 | 01_Main | Primary nav, 9 destinations, status pills (MAY 30, JULY, WK 15; red when live) | nav | Where do I go for X; what is live? | Y | Y | Y | Y | Every board | Default | n/a | Computed by rule (dates) | KEEP | Global nav | Matches the fixed nine-destination map. The pills are the only phase signal non-Home pages need. |
| MAIN-03 | 01_Main | Global search "players, teams, rules" | action | Find a player, team or rule fast | Y | Y | Y | Y | Every board (v2 shortens it to "Search") | Default | n/a | n/a | REFINE | Utility bar › Search (players, franchises, features, rules) | Add "features" scope. Keep the full placeholder at ≥1366. |
| MAIN-04 | 01_Main | "Rules & Calendar" text link | nav | Where are rules and dates? | Y | Partly | Y | Y | Every board; the phase strip repeats the dates | Default | n/a | n/a | REFINE | Utility bar › Calendar (slide-over) + Rules & Help, as two entries | One link serves two different jobs; the site map splits them. |
| MAIN-05 | 01_Main | My-franchise pill (mark + name) | nav | Whose view is this? | Y | Partly | Partly (doesn't look like a menu) | Y | Every board | Default | n/a | n/a | REFINE | Utility bar › Account menu (settings, appearance, Classic MFL, sign out) + Front Office shortcut | It should open the account menu, not only show identity. |
| MAIN-06 | 01_Main | "The UPS year" phase strip (10 phases, current in gold, dates) | nav / progress | Where are we in the league year; what's next? | Y | N | Partly (20 labels in one 1440 row) | Partly (Home yes; every page no) | Every board (full in v1, compact in v2); Home Offseason clock; MAIN-10 | Default on Home (collapsible); a single chip elsewhere | n/a | Computed by rule. "Trade deadline Nov 24" conflicts with MFL (A #8) | COLLAPSE | Home › lifecycle strip (collapsible). Other pages: one "Playoffs · Wk 15" chip that opens Calendar | A 10-step timeline on every page is chrome. v2's compact pill form is the right shape. |
| MAIN-07 | 01_Main | Board title and intro "Prime Time: a league of twelve franchises" | hero/header | (designer framing) | N for owners | N | Y | N | — | Remove from product | n/a | n/a | REMOVE | #1739 decision record | An annotation, not product. |
| MAIN-08 | 01_Main | Data-kind badge legend (ACTUAL, COMPUTED, SCHEDULED, REPLAY, NOT AVAILABLE) | badge / legend | Can I trust this number? | Partly | N | N (needs the legend) | N as page chrome | v1 boards carry 3–8 badges each | Expandable (glossary) | n/a | n/a | REFINE | Statistics › Methods & glossary. Inline badges only for Estimate, Proposed, Unverified, Not available, Replay and Live (the v2 rule) | Badging plain facts trains owners to ignore badges; v2 already fixed this. |
| MAIN-09 | 01_Main | "Navigation in context" panel | panel (annotation) | Why nine tabs? | N for owners | N | Y | N | `_SITEMAP_DRAFT.md` | Remove from product | n/a | Proposal | REMOVE | Decision record | Design rationale. |
| MAIN-10 | 01_Main | "The UPS year strip" explanation panel | panel (annotation) | How to read the strip | N | N | Y | N | MAIN-06 | Remove from product | n/a | Ruling cited | REMOVE | Decision record. The ruling ID moves into Calendar source lines | Rationale only. |
| MAIN-11 | 01_Main | Type, color and imagery spec (187.8 sample, fonts, position swatches with hex) | panel (spec) | — | Y (for build) | N | Y | N (as product) | — | Design-system doc | n/a | n/a | MOVE | Design-system spec | A spec, not a page. |
| MAIN-12 | 01_Main | Position chip (QB pink, RB mint, WR blue, TE orange, K/P gray, defense purple) | badge/chip | What position? | Y | N | Y | Y | Every table | Default | n/a | n/a | KEEP | All tables | Strong and consistent. As text color on white it fails contrast (FOC-01). |
| MAIN-13 | 01_Main | Headshot → MFL photo → initials badge; NFL logo → code fallback | badge | Who is this? | Y | N | Y | Y | Everywhere | Default | n/a | n/a | KEEP | All player cells | A good fallback chain. |
| MAIN-14 | 01_Main | Franchise identity card ×12 (56 px mark, code, palette swatches, banner, record row, Keep/Adapt note) | panel | What does each franchise look like? | Partly | N | Y | N (as an owner screen) | League › Franchises header | Dedicated (admin) | n/a | Proposal (palettes derived from banners) | MOVE | Commissioner › Franchise appearance admin | A commissioner review sheet. |
| MAIN-15 | 01_Main | Full franchise banner image | hero/header (image) | Whose franchise page is this? | Partly | N | Y | Only on the franchise page | FO v1 header backdrop; Main cards | Default on League › Franchise page only | n/a | Owner-made images; privacy review open | REFINE | League › Franchises › header, after the privacy review and with nameplates cropped or swapped | 9 of 12 print an owner's name; at least one appears to show a real person; one has a profane slogan. |
| MAIN-16 | 01_Main | Palette hex swatches | badge | — | N for owners | N | N | N | — | Admin | n/a | Proposal | MOVE | Commissioner › Franchise appearance admin | Hex codes are admin data. |
| MAIN-17 | 01_Main | Franchise mark with color ring (18–96 px) | badge | Which team? | Y | N | Partly (helmets look alike at 18–22 px) | Y | Everywhere | Default | n/a | Owner-made image (privacy review needed) | KEEP | All franchise references, always with a name or code | Marks alone don't identify a team (peer table, trade cap table). |
| MAIN-18 | 01_Main | Franchise stripe row (4 px color stripe + mark + name + record) | list row | Which team; how good? | Y | N | Y | Y | Standings, wire | Default | n/a | Validated record | KEEP | Tables and lists | A light identity treatment; right for tables. |
| MAIN-19 | 01_Main | "How a mark is used" spec panel | panel (spec) | — | Y (for build) | N | Y | N | — | Design doc | n/a | n/a | MOVE | Design-system spec | The rule "banner once; stripe and mark in tables" is right. Record it in the spec. |
| MAIN-20 | 01_Main | Recommendations panel ("FOR KEITH") | panel | Identity decisions | Y (for the decision) | Y (Keith) | Y | N | — | Decision record | n/a | Proposal | MOVE | #1739 decision record | Decisions go in a record, not a board. |

#### 02_Home_Playoffs

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HP-01 | 02_Home_Playoffs | Title "Week 15 · Playoffs begin" + date + "Home changes with the league year…" | hero/header | What week and phase is it? | Y | N | Y | Y | Phase strip | Default | n/a | Validated record | REFINE | Home › header | Keep the title and date. Drop the design-annotation sentence. |
| HP-02 | 02_Home_Playoffs | Matchup hero (round badge, two 84 px marks, seed, W–L, All-Play, avg/wk, VS, season series) | hero | Who do I play, and how do we compare? | Y | Partly | Y | Partly (compact yes, full no) | Game Day › My Matchups; FO header (record, seed) | Default as a compact card | n/a | Validated record | REFINE | Home › This-week card (opponent, seed, kickoff, lineup status, Set lineup). Full hero → Game Day › My Matchups | Home orients and routes; the broadcast hero is Game Day's job. |
| HP-03 | 02_Home_Playoffs | Team sparklines, Weeks 1–14 (each scaled to its own min–max, end dot) | sparkline | Is each team trending up? | Partly | N | N (the two scales differ silently) | N | Game Day | Expandable | Yes (the last-3 numbers already answer it) | Validated weekly scores | MOVE | Game Day › matchup preview, with a shared, labeled y-scale | Two sparklines on different scales invite a false comparison. |
| HP-04 | 02_Home_Playoffs | "Last 3" weekly scores | list | Recent form | Y | N | Y | Partly | — | Expandable | n/a | Validated record | MOVE | Game Day › matchup preview | Matchup detail. |
| HP-05 | 02_Home_Playoffs | Season-series chips (W Wk 3 218.9–212.9 …) + "Season series 1–2" | badge/chip | Have I beaten them? | Y | N | Y | Partly | League › H2H | Expandable | n/a | Validated record | MOVE | Game Day › matchup preview; League › Rivalries/H2H | A good fact for the matchup page. |
| HP-06 | 02_Home_Playoffs | Hero actions: Matchup preview, Set lineup | action | — | Y | Y | Y | Y | Needs You "Open lineup" (duplicate CTA) | Default | n/a | n/a | MERGE | Home › This-week card (one Set lineup CTA) | Two Set-lineup buttons on one screen. |
| HP-07 | 02_Home_Playoffs | Positional butterfly bars "Starters' points per week" (9 positions × 2 teams) | chart (diverging bar) | Where does this matchup tilt? | Y | Partly | Partly (losing side grayed; league average not drawn) | N on Home | FO-15 (same metric, own team) | Expandable | Partly: a 9-row table with a difference column is as clear | Computed by rule; validated (A) | MOVE | Game Day › matchup preview › expandable | Good analysis on the wrong page. |
| HP-08 | 02_Home_Playoffs | "Where this game is decided" narrative | panel (text) | The one-line takeaway | Y | N | Y | N on Home | HP-07 | Expandable | n/a | Computed by rule | MOVE | Game Day › under HP-07, as a fixed template | Free-form stat prose reads as AI copy; template it and keep it to one sentence. |
| HP-09 | 02_Home_Playoffs | Needs You queue (Week 15 lineup; injury check naming 5 players; offseason opens + 18 expiring) | list + actions | What requires my attention? | Y | Y | Y | Y | HP-06 CTA; HP-13 (150.6 / 189.9); HP-18 | Default, top of page | n/a | Validated record | KEEP | Home › Needs You (top-left) + utility-bar slide-over | This is Home's purpose. Promote it; add pending bids, trade offers and held contract receipts; move non-actionable dates to Coming up. |
| HP-10 | 02_Home_Playoffs | Two full brackets (UPS Championship, Toilet Bowl) | chart (bracket) | Who plays whom; what's my path? | Y | N | Y | Partly | Standings seed column; hero seed | Compact on Home; full on a dedicated page | n/a | UPS seeds validated. Toilet seed-to-franchise mapping UNVERIFIED (A) | REFINE | Home › "Your path" line. Full brackets → Game Day › Playoffs/Bracket and League › Playoff picture | Two full brackets take a full-width band; the owner needs a path and a stake. |
| HP-11 | 02_Home_Playoffs | "Your stake" note (you own Gride's 1st; the Toilet Bowl decides 1.01) | panel (text) | Why should I care about the other bracket? | Y | N | Y | Y | FO2-13 | Default | n/a | Pick ownership validated. Rule from canon (1.01 = Toilet Bowl champion). Seeds UNVERIFIED | KEEP | Home › Your path / stakes | The best personal-relevance line on the page. Canon names this bracket the Hawktuah Bowl. |
| HP-12 | 02_Home_Playoffs | Week 14 scores in round-robin pods (score, pod W–L, weekly All-Play) | list/table | How did everyone do last week? | Partly | N | Partly ("AP 9–2" needs the subtitle) | N in the playoffs | League › Scores; Game Day | Dedicated | n/a | Validated record | MOVE | League › Scores & Schedule | Last week's league scores aren't the current situation. |
| HP-13 | 02_Home_Playoffs | Week 14 commentary ("lowest score… best lineup 189.9") | text | How did I do? | Partly | N | Y | N | Needs You repeats 150.6 / 189.9 | Expandable | n/a | Validated record | MOVE | Game Day › last-week recap | A duplicate, and discouraging on Home. |
| HP-14 | 02_Home_Playoffs | Final regular-season standings (seed, W–L, All-Play, points, max, efficiency) | table | Final standings and seeds | Y | N | Partly (Eff. undefined) | N on Home | League › Standings; bracket seeds | Dedicated | n/a | Validated. Sorts seed 6 above seed 5 (A) | MOVE | League › Standings (sort by seed in the playoffs) | Duplicates the bracket on Home. |
| HP-15 | 02_Home_Playoffs | "Full standings" button | action | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Home › Your path → League › Standings | The link stays when the table moves. |
| HP-16 | 02_Home_Playoffs | League wire (7 latest adds, drops, bids, IR) | list | What are other teams doing? | Y | N | Y | Y (league pulse) | League › Transactions | Default, 5 rows | n/a | MFL transactions; rows not validated (A) | COLLAPSE | Home › League pulse (5 rows + link) | Good pulse; cap its length and include trades. |
| HP-17 | 02_Home_Playoffs | "Your 2027 cap, first look" ($137K, 19 players, progress bar, "$163K open before the auction") | KPI tile + progress bar | How much room do I have next year? | Y | Partly | Y | N (in the playoffs) | FO header; FO-14; HO-03 | Dedicated (FO) | n/a | **WRONG**: includes $8K taxi. Should be $129K, 16, $171K | MOVE | Front Office › Cap Plan and FO header | Wrong, and off-purpose on a playoff Home. |
| HP-18 | 02_Home_Playoffs | "Biggest expiring contracts" (4 players) | list | Which big contracts end? | Y | Partly | Y | N | HO-04; FO2-11 | Dedicated | n/a | Values validated. Label **WRONG**: sorted by points, omits Etienne $19K and Shipley $11K | MOVE | Front Office › Contract Actions | Duplicates FO, and the label misleads. |
| HP-19 | 02_Home_Playoffs | UPS Center card ("Published today", Read in UPS Center) | panel | What's the league story this week? | Y | Partly | Y | Y | — | Default | n/a | n/a | KEEP | Home › current UPS Center issue (external link) | In the site map; small. |
| HP-20 | 02_Home_Playoffs | Recent champions (2022–2025) | list | Who won lately? | Partly | N | Y | N | League › History | Dedicated | n/a | Validated record | MOVE | League › History › Champions | History, not the current situation. |
| HP-21 | 02_Home_Playoffs | Plain-fact badges (ACTUAL ×4, COMPUTED ×2) | badge | Is this real? | N | N | N | N | All v1 boards | — | n/a | — | REMOVE | — | v2 rule: badge only non-plain data. |

#### 03_Home_Offseason

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HO-01 | 03_Home_Offseason | Title "Contract season" + phase-state note | hero/header | What phase is it? | Y | N | Y | Y | Strip | Default | n/a | n/a | KEEP | Home header | — |
| HO-02 | 03_Home_Offseason | DEADLINE badge: "Tags and rookie extensions lock Thu May 27" | badge + text | What's the next hard deadline? | Y | Y | Y | Y | Offseason clock | Default | n/a | Computed by rule (from canon) | MERGE | Home › Needs You top item, with a countdown | A deadline is a Needs You item, not a separate hero. |
| HO-03 | 03_Home_Offseason | Three 56 px KPIs (2027 committed $137K; Expiring 18; 2027 picks 1) | KPI tile ×3 | Where do I stand for 2027? | Y | N | Y | Partly | FO header; HP-17; FO2-13 | Default as one line | n/a | $137K **WRONG** (taxi): $129K / 16 | REFINE | Home › one-line franchise snapshot linking to FO | Giant numerals for three facts that live in FO. |
| HO-04 | 03_Home_Offseason | Decision-candidates table (5 players: salary, rank, points, "possible paths") | table | What contract decisions do I face? | Y | Y | Y | Partly (the count yes, the table no) | FO2-11; FO2-04 | Dedicated | n/a | **Inconsistent with the rules engine**: "extend" offered for contracts that expire after 2026 (Lamb, Brissett, Witherspoon, Mann); FO v2 and report C say tag or auction | MOVE | FO › Contract Actions (default tab in the offseason). Home shows "5 decisions due by May 27" | One eligibility source must feed both; today they disagree. |
| HO-05 | 03_Home_Offseason | CTAs: Open Front Office · Contracts, Tag prices, Rules | action | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Home › Needs You item actions | — |
| HO-06 | 03_Home_Offseason | Offseason clock (5 dated events with notes) | list | What happens when? | Y | Partly | Y | Y | Phase strip; Calendar | Default (calendar peek) | n/a | Computed by rule. "12-day window" **WRONG** (about 10 days, A) | KEEP | Home › Calendar peek (next 3) + Calendar slide-over | The right component; fix the auction text and show a source per date. |
| HO-07 | 03_Home_Offseason | League 2027 commitments (12 bars vs a $300K line) | chart (bar) | Who has auction money; who must cut? | Y | Partly | Y | Partly | FAA Prep "2027 room by team" | Expandable on Home; default on FAA Prep | About equal: a sorted table with a "room" column works as well | **WRONG** (includes taxi; HammerTime −$24K should be −$11K) | MOVE | Free Agent Auction › Prep › spending power. Home › League pulse one line ("1 team over the 2027 cap") | Cap pressure drives auction prep, not orientation. |
| HO-08 | 03_Home_Offseason | "What changed on Home" panel | panel (annotation) | — | N | N | Y | N | — | Remove from product | n/a | n/a | REMOVE | Decision record | A design note. |
| HO-09 | 03_Home_Offseason | SCHEDULED / COMPUTED badges | badge | — | Partly | N | N | Partly | — | — | n/a | — | REFINE | Keep "Scheduled" only on unconfirmed dates (the auction) | — |

#### 04_FrontOffice (original)

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FO-01 | 04_FrontOffice | Franchise header: 96 px mark, banner backdrop at 55 %, name, record, All-Play, seed, division | hero/header | Which franchise; how is it doing? | Y | N | Y | Y | HP-02; Main card | Default, shorter | n/a | Record validated. The banner needs the privacy review | REFINE | FO › header, no banner, about 60 % of the height | v2 already removed the banner; keep that. |
| FO-02 | 04_FrontOffice | Header cap box (Cap used 2026 $292K / $8K room; 2027 committed $137K / 19; Roster 30 +4 IR +3 taxi) | KPI tile ×3 | Can I afford moves; am I legal? | Y | Partly | Y | Y | FO-14; HP-17; HO-03 | Default | n/a | $292K validated. $137K **WRONG** (fixed in v2) | KEEP | FO › header | The right three numbers. Add the roster limit, cap floor and loaded count (3 of 5). |
| FO-03 | 04_FrontOffice | Sub-tabs (Roster & contracts, Cap plan, Trades, Draft picks, Activity, Lineup) | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | REFINE | FO tabs per the site map (the v2 set) | Trades belong in Market; Lineup is a read-only link to Game Day. |
| FO-04 | 04_FrontOffice | Show filters (All 37 / Expiring 18 / IR & taxi) | action | — | Y | Y | Y | Y | — | Default | n/a | Validated counts | KEEP | FO › Roster & Contracts | Good quick filters. |
| FO-05 | 04_FrontOffice | Roster & contracts table grouped by position (11 columns) | table | What do I have, what does it cost, how is it producing? | Y | Y (row → slide-over) | Y | Y | Player page | Default | Table is right | Validated record (points, contracts) | KEEP | FO › Roster & Contracts (default) | The core of Front Office. |
| FO-06 | 04_FrontOffice | Status column (Active / IR / TAXI) | badge | Roster slot | Y | N | Y | Y | Injury letter | Default | n/a | Validated record | REFINE | Same | Show only non-Active. "Active" ×30 is noise. |
| FO-07 | 04_FrontOffice | Injury letter beside the NFL team (Q, D, IR, IR-R) | badge | Is he hurt? | Y | Partly | Partly (single letters) | Y | Home Needs You | Default | n/a | Validated (MFL injuries; the lapsed-designation caveat applies) | KEEP | Same, with a tooltip | Compact. |
| FO-08 | 04_FrontOffice | Weekly-points sparkline per row (14 bars, per-row scale, opacity by value) | sparkline | Is he producing consistently? | Partly | N | N (each row scaled to its own max; bye, not rostered and 0 look alike) | Partly | PL-07 | Expandable (column preset) | Yes: Points, Per wk and Rank already answer it | Values validated; misleading encoding | REFINE | FO › Roster › "Production" view preset, with a shared scale per position and distinct marks for bye / not rostered / zero | A 5-point defender's spark looks as full as a WR2's. |
| FO-09 | 04_FrontOffice | Contract cell (type, years left, "Final year" in gold) | table cell | What kind of contract; when does it end? | Y | N | Y | Y | FO2-11 | Default | n/a | Validated record | KEEP | Same | The plain-language type names work. |
| FO-10 | 04_FrontOffice | 2026 / 2027 / 2028 salary columns | table columns | Future cap by player | Y | Partly | Y | Y | Cap plan | Default | n/a | Validated (year schedules) | KEEP | Same | The most useful columns on the page. |
| FO-11 | 04_FrontOffice | Guaranteed column | table column | What would a cut cost? | Partly | N | N (whole-contract note, not the remaining amount) | Y | PL-10 | Expandable | n/a | UNVERIFIED (contract note; not authoritative, A) | REFINE | FO › Columns ▾ (off by default), as "GTD at signing (note)" or a computed remaining guarantee | Owners will read it as the cut cost. |
| FO-12 | 04_FrontOffice | Position-group header rows with counts | table group | Depth by position | Y | N | Y | Y | — | Default | n/a | Validated record | REFINE | Same | Add the group salary subtotal (computed in the code, never shown). |
| FO-13 | 04_FrontOffice | Selected-player action sheet (Bijan: 3 mini KPIs, note, "What you can do today" with disabled-with-reason rows) | panel + actions | What can I do with this player now? | Y | Y | Y | Y | PL-10; PL-04 | Slide-over on row click | n/a | Validated. "Trading closed Nov 24" conflicts with MFL (A #8) | REFINE | FO › player slide-over (site map) | The disabled-with-reason-and-date pattern is the best on these boards. Make it a slide-over, not a permanent column. |
| FO-14 | 04_FrontOffice | Cap, three seasons (3 vertical bars to $300K) | chart (bar) | How does my cap look over 3 years? | Y | Partly | Partly (no cap line, floor or room on the bars) | Y | FO-02 | Default in Cap Plan | Yes: a three-figure strip with room reads better | 2027 / 2028 **WRONG** in v1 (taxi) | MOVE | FO › Cap Plan as a number strip (committed, room, floor $260K, adjustments) | A chart of three numbers that duplicates the header. |
| FO-15 | 04_FrontOffice | "Where your points come from" (9 bullet bars vs league-average tick + rank) | chart (bullet bar) | Where is my roster weak? | Y | Partly (auction and waiver targeting) | Partly | Partly | HP-07 (same metric) | Expandable | Bullet bar fine; a ranked table is equal | Computed by rule. P shown "8th" is tied 8th / 9th (A) | MOVE | Free Agent Auction › Prep › needs (default). FO › Cap Plan expandable | Planning analysis; its own caption says "the auction plan starts here". |
| FO-16 | 04_FrontOffice | Data-kind badges (ACTUAL, COMPUTED) | badge | — | N | N | N | N | — | — | n/a | — | REMOVE | — | v2 rule. |

#### 05_Player (original)

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PL-01 | 05_Player | Breadcrumb | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Player page | — |
| PL-02 | 05_Player | Player hero (200 px headshot, team-color gradient, 2.2× logo watermark at 16 %, 64 px name, bio) | hero | Who is he? | Y | N | Y | Y | — | Default, shorter | n/a | Validated (bio) | REFINE | Player page header, about 60 % of the height | The poster treatment pushes the data below the fold. |
| PL-03 | 05_Player | Ownership pill ("Your player · acquired Nov 10") | badge | Whose is he? | Y | N | Y | Y | PL-11 | Default | n/a | Validated record | KEEP | Header | For other teams' players, show the owning team and contract here. |
| PL-04 | 05_Player | Hero actions (Start in Week 15, Compare, Contract options) + phase note | action | What can I do? | Y | Y | Y | Y | FO-13 | Default | n/a | The trade date conflicts (A #8) | KEEP | Header | Disabled-with-reason states match FO-13. |
| PL-05 | 05_Player | Six KPI tiles (2026 points, per game, top-12 weeks, best week, career, xFP) | KPI tile ×6 | How good is he this year? | Y | N | Mostly ("top-12 weeks" needs a definition) | Y | PL-07, PL-08 and PL-09 repeat them | Default as 4 inline stats | n/a | Validated / computed by rule | REFINE | Player › Overview stat line | Six bordered tiles for six numbers; an inline stat row reads faster. |
| PL-06 | 05_Player | xFP tile "Not available" | KPI tile | Is he over-performing? | N as shown | N | Y | N in a prime slot | PL2-06 | Expandable | n/a | Unapproved (values not approved) | MOVE | Statistics › Methods & glossary; Player › "About this data" | A headline tile that says nothing. |
| PL-07 | 05_Player | 2026 week-by-week bars (14 columns, value labels, rank under each bar, average line, color = franchise that had him) | chart (bar) | How consistent was he; how did he do for me? | Y | Partly (start/sit, trade evaluation) | Partly (the two franchise colors are 1.09:1 apart) | Y | PL2-02; FO-08 | Default on Overview | No: a 14-week pattern is a chart's job | Validated. Wk 10 shown RB14 but tied 13th (A) | KEEP | Player › Overview | Use one color and a labeled divider at the trade week; show ties as T13. |
| PL-08 | 05_Player | Career in UPS table with inline bars | table + progress bar | Long-run value | Y | N | Y | Y | — | History tab | Table alone is enough; the bar for a 13-game season misleads | Validated record | REFINE | Player › History | Drop the bar or switch it to points per game. |
| PL-09 | 05_Player | Peer table: top 12 RBs (points, per game, top-24 weeks, swing SD, salary, points per $1K) | table | How does he compare, and at what price? | Y | Partly | Partly (SD and pts/$1K need captions; Team column is marks only) | Partly | Statistics leaders | Compare tab | Table is right | Computed by rule. Pts per $1K is descriptive only | MOVE | Player › Compare; Statistics › Leaders | Research, not the profile overview. Label pts/$1K "Descriptive". |
| PL-10 | 05_Player | Contract card (type, 3-bar year chart, total, average, guaranteed) | panel + chart | What does he cost, and when does it end? | Y | Partly | Y | Y | FO row; FO-13; PL-11 | Default summary | Yes: "$14K → $56K → expires" is a three-cell strip | Validated. GTD from the note (UNVERIFIED) | REFINE | Overview contract summary; full Contract tab | A bar chart for two numbers is decoration. |
| PL-11 | 05_Player | "How he got here" timeline (drafted, extended, restructured, traded) | list (timeline) | How was he acquired? | Y | N | Y | Y | TR-04 | Latest event on Overview; full on the History tab | n/a | Validated, except "extended before 2026" UNVERIFIED | KEEP | Player › History | Owners value provenance. |
| PL-12 | 05_Player | "More on this player" placeholder list | panel | — | N | N | Y | N | v2 tabs | Remove | n/a | — | REMOVE | — | Superseded by the v2 tabs. |
| PL-13 | 05_Player | Data-kind badges (ACTUAL, COMPUTED) | badge | — | N | N | N | N | — | — | n/a | — | REMOVE | — | v2 rule (v2 drops them). |

#### 02_Player_v2 (new components, then components carried from v1)

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PL2-01 | 02_Player_v2 | Sticky section tabs (Overview, Contract, Performance, Game log, Schedule, News, History, Compare) | nav | Where is X about him? | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Player page | Right structure, but Overview renders every tab's content, so the tabs add length without disclosure. |
| PL2-02 | 02_Player_v2 | Game log 2026 (NFL box score, target share, UPS points, franchise mark) | table | What did he do each week? | Y | Partly | Y | Y (in its tab) | PL-07 (same UPS points) | Dedicated tab | Table is right | MFL points validated; nflverse box score | MOVE | Player › Game log | Duplicates the chart on Overview. |
| PL2-03 | 02_Player_v2 | Next games (Weeks 15–17 opponent, kickoff) | list | Who does he face next? | Y | Partly | Y | Y | Game Day | Default | n/a | Validated (NFL schedule) | KEEP | Player › Overview; full Schedule tab | Short and useful. |
| PL2-04 | 02_Player_v2 | "Opponent defense ranks are not shown" note | text | — | N | N | Y | N | PL2-06 | Expandable | n/a | n/a | COLLAPSE | Player › "About this data" | A disclaimer. |
| PL2-05 | 02_Player_v2 | News and status (green injury line; PROPOSED licensed feed; UPS Center mentions) | panel | Is he healthy; any news? | Y | Partly | Y | Y | — | Default (status line) | n/a | Injury validated. Feed is a proposal (#1356) | KEEP | Overview status line; News tab | Keep the injury line at the top; the feed waits on #1356. |
| PL2-06 | 02_Player_v2 | "What this page shows" data-status checklist | panel | Which numbers are validated? | Partly | N | Y | N as a panel | MAIN-08; PL-06 | Expandable | n/a | n/a | MOVE | Player › "About this data" footer; Statistics › Methods | Useful once, noise on every visit. |
| PL2-07 | 02_Player_v2 | "Quick profile · Mobile 2.0" mock | panel (annotation) | — | N | N | Y | N | — | Remove from product | n/a | n/a | REMOVE | The concept → FO / Players slide-over | A design note; desktop gets its own slide-over. |
| PL2-08 | 02_Player_v2 | "Profile stat set by position" (9 chips + stat lists) | panel (spec) | — | Y (for build) | N | Y | N | Statistics | Spec doc | n/a | Proposal | MOVE | Design spec; Statistics › Methods | A spec, not product. |
| PL2-09 | 02_Player_v2 | Breadcrumb | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Same as PL-01 | — |
| PL2-10 | 02_Player_v2 | Player hero (unchanged) | hero | Who is he? | Y | N | Y | Y | — | Default | n/a | Validated | REFINE | Same as PL-02 | — |
| PL2-11 | 02_Player_v2 | Ownership pill + hero actions (unchanged) | badge + action | Whose is he; what can I do? | Y | Y | Y | Y | — | Default | n/a | Validated | KEEP | Same as PL-03 / PL-04 | — |
| PL2-12 | 02_Player_v2 | Six KPI tiles (COMPUTED badge removed; xFP tile kept) | KPI tile ×6 | — | Y | N | Mostly | Y | — | Default | n/a | Mixed | REFINE | Same as PL-05 / PL-06 | Badge reduction is right; the xFP tile still wastes a slot. |
| PL2-13 | 02_Player_v2 | Week-by-week chart (unchanged) | chart | — | Y | Partly | Partly | Y | — | Default | No | Validated (Wk 10 tie) | KEEP | Same as PL-07 | — |
| PL2-14 | 02_Player_v2 | Career table with bars (unchanged) | table | — | Y | N | Y | Y | — | History tab | Table | Validated | MOVE | Player › History (as PL-08) | — |
| PL2-15 | 02_Player_v2 | Peer table (unchanged) | table | — | Y | Partly | Partly | Partly | — | Compare tab | Table | Computed / descriptive | MOVE | Same as PL-09 | — |
| PL2-16 | 02_Player_v2 | Contract card (unchanged) | panel + chart | — | Y | Partly | Y | Y | — | Default summary | Yes | Validated / GTD UNVERIFIED | REFINE | Same as PL-10 | — |
| PL2-17 | 02_Player_v2 | "How he got here" timeline (unchanged) | timeline | — | Y | N | Y | Y | — | History tab | n/a | Validated / partly UNVERIFIED | KEEP | Same as PL-11 | — |

#### 09_FrontOffice_v2 (new components, then components carried from v1)

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FO2-01 | 09_FrontOffice_v2 | Header with no banner: Cap used $292K / $8K room; 2027 committed $129K / 16 contracts / "taxi $8K off cap"; Roster 30 +4 +3 | hero/header + KPI ×3 | Can I afford moves; am I legal? | Y | Partly | Y | Y | FO2-09 | Default | n/a | Validated (A) | KEEP | FO header | Correct numbers, banner gone. Add the loaded count and cap floor. |
| FO2-02 | 09_FrontOffice_v2 | Sub-tabs (Roster & contracts, Contract actions, Cap plan, Adjustments, Draft picks, Lineup, History) | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | FO tabs | Matches the site map. Lineup is a read-only link. |
| FO2-03 | 09_FrontOffice_v2 | Columns ▾ and View preset ▾ ("Contracts + production") | action | Show me only what I need | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | FO › Roster | The right disclosure tool. Use it to hide the sparkline and GTD by default. |
| FO2-04 | 09_FrontOffice_v2 | Eligibility chips in the contract cell (Extend, Tag candidate, Must go to auction, Extend? unverified, Rookie option) | badge/chip | What can I do with this contract? | Y | Y | Y (except "Extend? unverified") | Y | FO2-11 | Default in the offseason | n/a | Computed by rule; Cousins UNVERIFIED | KEEP | FO › Roster (offseason only) | A strong signal. Hide it in season; replace "unverified" with a "checking…" state that resolves on open. |
| FO2-05 | 09_FrontOffice_v2 | Contract decision sheet "Extend Puka Nacua", with an eligibility checklist ("same checks the server runs") | action sheet | Can I extend him, and if not, why? | Y | Y | Y | Y | FO2-04 | Modal or side sheet, opened on demand | n/a | Computed by rule (matches `extension_previews_2026.json`). The 2027 deadline isn't configured, so the server refuses until it is set (C) | KEEP | FO › Contract Actions › action sheet opened from a row | The best component on the boards, but it shouldn't occupy the sidebar during Week 15. |
| FO2-06 | 09_FrontOffice_v2 | Cost option cards (1 more year $32K; 2 more years $42K/yr; TCV, GTD, 2028 cap effect) | KPI tile ×2 + action | What does each option cost? | Y | Y | Y | Y | — | Inside the sheet | n/a | Computed by rule | KEEP | Sheet | Clear choices. Promote the loaded 2-year option from a footnote to a third card. |
| FO2-07 | 09_FrontOffice_v2 | "What happens when you confirm" (3 outcome states) | list | What will happen when I press Confirm? | Y | N | Y | Y | MK-08 | Expandable before confirm; the receipt after | n/a | n/a | COLLAPSE | Sheet › "How this is sent" | Honest; show it on demand, then show the actual receipt. |
| FO2-08 | 09_FrontOffice_v2 | Route note ("Same owner extension route… today's desktop… wrongly says it writes to MFL") | text | — | N for owners | N | N | N | — | Remove from product | n/a | n/a | REMOVE | Decision record / fix PR | An internal engineering note. |
| FO2-09 | 09_FrontOffice_v2 | Cap, three seasons ($292K / $129K / $14K, taxi notes) | chart (bar) | 3-year cap | Y | Partly | Partly | Y | FO2-01 | Cap Plan | Yes | Validated | MOVE | FO › Cap Plan number strip | Same as FO-14, now correct. |
| FO2-10 | 09_FrontOffice_v2 | "Where your points come from" | chart (bullet bar) | Where am I weak? | Y | Partly | Partly | Partly | HP-07 | Expandable | Equal | Computed; P still "8th" | MOVE | FAA › Prep › needs | Same as FO-15. |
| FO2-11 | 09_FrontOffice_v2 | "Expiring and eligible" list (7 players, status chip, rule sentence) | list | What contract decisions do I face in 2027? | Y | Y | Y | Y | FO2-04; HO-04 | Default in Contract Actions | n/a | Computed by rule. Cousins UNVERIFIED. Lamb's tag price depends on final tiers | MOVE | FO › Contract Actions (default tab in the offseason). Home Needs You links here | The correct version of HO-04. It lists 7 of 18 expiring; add "show all 18". |
| FO2-12 | 09_FrontOffice_v2 | Salary adjustments · 2026 (3 lines, $44K total, 2027-ledger note) | list | Why is my cap higher than my salaries? | Y | N | Y | Y | FO2-01 cap used | Dedicated tab | n/a | Validated ($44K; MFL standings salary = $292,000) | MOVE | FO › Adjustments & Penalties | Explains $292K; it belongs in a tab. |
| FO2-13 | 09_FrontOffice_v2 | Draft capital (2027 R1 from Gride; "slot set by MFL"; $5K–$15K by slot) | panel | What picks do I own? | Y | N | Y | Y | HP-11 | Dedicated tab | n/a | Validated; correctly no inferred slot | MOVE | FO › Draft Picks; Rookie Draft › Prep › my picks | Follows the no-inferred-slot rule. |
| FO2-14 | 09_FrontOffice_v2 | Show filters (unchanged) | action | — | Y | Y | Y | Y | — | Default | n/a | Validated | KEEP | Same as FO-04 | — |
| FO2-15 | 09_FrontOffice_v2 | Roster & contracts table (unchanged columns) | table | — | Y | Y | Y | Y | — | Default | Table | Validated | KEEP | Same as FO-05 | — |
| FO2-16 | 09_FrontOffice_v2 | Status / injury badges (unchanged) | badge | — | Y | N | Partly | Y | — | Default | n/a | Validated | REFINE | Same as FO-06 / FO-07 | — |
| FO2-17 | 09_FrontOffice_v2 | Row sparklines (unchanged) | sparkline | — | Partly | N | N | Partly | — | Preset | Yes | Validated; misleading scale | REFINE | Same as FO-08 | — |
| FO2-18 | 09_FrontOffice_v2 | Contract cell, salary columns, group rows (unchanged) | table cells | — | Y | Partly | Y | Y | — | Default | n/a | Validated | KEEP | Same as FO-09 / FO-10 / FO-12 | — |
| FO2-19 | 09_FrontOffice_v2 | Guaranteed column (unchanged) | table column | — | Partly | N | N | Y | — | Columns ▾ | n/a | UNVERIFIED | REFINE | Same as FO-11 | — |

#### 10_FrontOffice_v2_compact (differences only: light theme, compact density, 1366 px)

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FOC-01 | 10_FO_v2_compact | Position colors used as text and bar color on white (sparklines, "Where points come from" labels, position-group labels) | theme tokens | Can I read it in daylight? | Y | N | N (K/P labels nearly vanish) | Y | All light boards | Setting | n/a | n/a | REFINE | Settings › Theme › Light: darker light-theme position tokens (chips keep the vivid fill + dark ink) | Contrast on white: RB 1.58:1, TE 1.78, WR 1.95, QB 2.45, DL/LB/DB 2.30, K/P 1.35. |
| FOC-02 | 10_FO_v2_compact | IR / injury text pink `#FF9DB0`; IR/TAXI badge colors hard-coded dark | badge | Is he hurt? | Y | N | Partly | Y | — | Default | n/a | n/a | REFINE | Theme tokens | IR text is 1.96:1 on white. |
| FOC-03 | 10_FO_v2_compact | Active sub-tab: ink `#06102E` on `#2753E6` | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | REFINE | Use the theme's `acink` (white) | 3.09:1, below 4.5:1 for 13 px text (the v1-style subnav ignores the token). |
| FOC-04 | 10_FO_v2_compact | Franchise header stays a dark slab (hard-coded) inside the light theme | hero/header | — | Y | N | Y | Y | — | Default | n/a | n/a | REFINE | Decide: a franchise-color header in every theme, or a light variant | Deliberate branding or a theme bug; document whichever it is. |
| FOC-05 | 10_FO_v2_compact | Compact density (4 px cell padding, 12.5 px text) | density | Can I see more rows? | Y | N | Y | Y | — | Setting | n/a | n/a | REFINE | Settings › Density: a one-line contract cell ("Ext 2 · 2 yrs") and icon-size chips in compact | Rows barely shrink; the multi-line contract cells and chips set the row height. |
| FOC-06 | 10_FO_v2_compact | 1366 width, 320 px sidebar | layout | — | Y | N | Y | Y | — | Default | n/a | n/a | KEEP | — | Fits without horizontal scroll. The sparkline column is squeezed (fine once it's behind a preset). |
| FOC-07 | 10_FO_v2_compact | Full two-row top bar at 1366 (the compact top-bar variant exists in `gen2_common` but isn't used) | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | REFINE | Ship the compact top bar with compact density | Saves about 46 px of chrome at small widths. |

#### 11_Market_v2

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| MK-01 | 11_Market_v2 | Page header (Market · Week 15, title, rule sentence) | hero/header | What's open now? | Y | N | Y | Y | — | Default | n/a | Computed by rule (§A4, §A5) | REFINE | Market header | Replace the rule sentence with a live state line and a help link. |
| MK-02 | 11_Market_v2 | Window chips ("Blind bids open · run Sun 9 AM", "First-come: Sun after the run") | badge | Can I bid or add right now? | Y | Y | Y | Y | — | Default | n/a | **WRONG state for Tue Dec 15**: by rule first-come adds are open now and blind bids open Thursday | REFINE | Market header, driven by `/api/waivers/state` | A window chip that's wrong is worse than none. |
| MK-03 | 11_Market_v2 | Sub-tabs (Player pool, My bids, First-come adds, Trade War Room, Transactions) | nav | — | Y | Y | Partly ("My bids" is active, yet the pool and the first-come card also show) | Y | — | Default | n/a | n/a | REFINE | Market › Free Agents · My Bids · First-come adds · Trade War Room · Waiver results. Transactions → League, linked | Tabs must match what's shown. Waiver results is missing. |
| MK-04 | 11_Market_v2 | Player pool table (Last 4 PPG, 2026 points, Games, Bid / Compare) | table + action | Who is worth adding? | Y | Y | Partly | Y | Players › Browse | Default | Table is right | Computed by rule, **flawed**: "Last 4 PPG" averages only the weeks played. 1st and 2nd are one-game samples (Sterling Shepard, Nnamdi Madubuike); 3rd is an NFL free agent (Aaron Rodgers, team "FA"). "Games" is the season count, not the window | REFINE | Market › Free Agents (default) | Require a minimum number of games in the window. Show games-in-window, NFL status, bye and kickoff lock. |
| MK-05 | 11_Market_v2 | "All players" / Position filters | action | — | Y | Y | Y | Y | — | Default | n/a | n/a | KEEP | Same | Matches 2.0 #1746. |
| MK-06 | 11_Market_v2 | Bid-group cards (ranked bids, amounts, "Drop if won", fit note in green / gold / red) | list + action | Will my bids work? | Y | Y | Y | Y | — | Default (My Bids) | n/a | Computed by rule (mirrors the 2.0 checks; example plan) | KEEP | Market › My Bids, as a cart beside the pool | Correctly shows the shared-drop note (a note, not a block) and the never-fit hold. |
| MK-07 | 11_Market_v2 | "Submit groups that fit" | action | — | Y | Y | Y | Y | — | Default | n/a | Rule #1712 | KEEP | Same | — |
| MK-08 | 11_Market_v2 | "Before you submit" safeguards list | list | How is this sent safely? | Partly | N | Y | Partly | FO2-07 | Expandable | n/a | Describes 2.0 client code; desktop must port it (C §2.3) | COLLAPSE | My Bids › "How bids are sent" | Reassurance on demand. |
| MK-09 | 11_Market_v2 | First-come add card (one player, $1K, "needs a drop", Add) | action | Can I add someone right now? | Y | Y | Y | Y | — | Default in its tab | n/a | Computed by rule (§A5) | MOVE | Market › First-come adds | On a Tuesday this is the live action, and it's buried bottom-right. |

#### 12_TradeRoom_v2

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TR-01 | 12_TradeRoom_v2 | Replay header (REPLAY tag, title, explanation, accent bar) | hero/header | What am I looking at? | Y | N | Y | Y | — | Default | n/a | Replay of a validated trade | REFINE | Trade War Room header: partner, status, deadline state | The REPLAY tag is right for the study; the product header needs state, not a story. |
| TR-02 | 12_TradeRoom_v2 | Lifecycle pills (Draft → Sent → Accepted → In MFL) | progress | Where is this trade? | Y | N | Y | Partly | — | Default in Offers / History | n/a | Validated | MOVE | Trade War Room › Offers and History (per offer) | In Build, all-green steps contradict "Build". |
| TR-03 | 12_TradeRoom_v2 | Sub-tabs (Build, Offers (0), History, Rules) | nav | — | Y | Y | Y | Y | — | Default | n/a | n/a | REFINE | Builder · Offers in/out · Trade block · Trade history. Rules → Rules & Help | Trade block is missing; Rules is global. |
| TR-04 | 12_TradeRoom_v2 | You receive / You send tables (asset, contract status, 2026–2028 salary) | table | What moves, and what does it cost each year? | Y | Y | Y | Y | — | Default | Table is right | Validated contracts, but as of Dec 15, not Nov 10 | KEEP | Builder | Core. |
| TR-05 | 12_TradeRoom_v2 | Pick rows ("by slot") | table row | — | Y | N | Y | Y | FO2-13 | Default | n/a | Correct (no inferred slot) | KEEP | Builder | Follows the no-inferred-slot rule. |
| TR-06 | 12_TradeRoom_v2 | Cap impact, three seasons (net change per team; red for more salary) | table | How does this change my cap? | Y | Y | Partly (deltas only; no resulting room) | Y | FO Cap Plan | Default | Table is right | Computed by rule. The replay mixes Dec 15 contracts into a Nov 10 trade (Kyler Murray at $0). Deltas: 0008 +$28K / +$61K / −$9K | REFINE | Builder side panel | Show resulting room vs $300K and the loaded count. Color "more salary" neutrally; it isn't good or bad. |
| TR-07 | 12_TradeRoom_v2 | Checks (cap, roster, loaded 5, lineup advisory, trade deadline) | list | Is this trade legal? | Y | Y | Y | Y | FO2-05 pattern | Default | n/a | Computed by rule | KEEP | Builder side panel | Remove "server routes don't read it yet" from owner copy; track it in an issue. |
| TR-08 | 12_TradeRoom_v2 | Add to this trade (+ Player or pick, + Cap money up to 50 %, + Extend a player) | action | — | Y | Y | Y | Y | — | Default | n/a | Rule (canon) | KEEP | Builder | — |

---

### B. Visualization audit

Each entry answers: purpose; metric and exact calculation (from the generator); source; coverage; limitations; decision it supports; why a chart beats a table or number (or not); default visible?; validated and approved?

**V1. Phase strip ("The UPS year"), on every board**
- **Purpose:** show the current phase and the next dates.
- **Calculation:** none. A static list of 10 phases (`PHASES` in `gen_common`). The current index is hard-coded per board (2 = Playoffs, 4 = Contract season).
- **Source:** canon dates; a ruling for Jan 8; "Nov 24" from the Gate 1A doc.
- **Coverage:** one league year.
- **Limitations:**
  - It can't show overlapping windows (FCFS vs blind bids, contract season vs tag window).
  - "Trade deadline Nov 24" conflicts with MFL: 6 trades were accepted after it, and canon says Thanksgiving kickoff, Nov 26 (A #8).
  - The auction and contract deadline say only "Late July" and "Sept".
- **Decision:** none directly; it orients.
- **Chart or table?** A timeline beats a list only on Home. Elsewhere a single chip is enough.
- **Default:** Home only, collapsible.
- **Validated and approved:** partly (dates computed by rule; one conflicting).

**V2. Home hero team sparklines (02)**
- **Purpose:** season trend for both teams.
- **Calculation:** `spark(vals)`. vals = weekly team score, Weeks 1–14 (`fx_weeks.fs`). Each line is min–max normalized to its own range; the end dot marks Week 14.
- **Source:** MFL weeklyResults. **Coverage:** 14 weeks.
- **Limitations:**
  - Two independent y-scales sit side by side, so the shapes can't be compared.
  - There's no axis and no average.
  - It duplicates "Last 3".
- **Decision:** weak, maybe matchup confidence. A chart doesn't beat the last-3 numbers plus the season average here.
- **Default:** no. **Validated:** values yes; the encoding is misleading.

**V3. Positional butterfly, "Starters' points per week" (02)**
- **Purpose:** where the matchup tilts.
- **Calculation:** `PS.avg[fid][pos]` = average weekly starter points per position group, Weeks 1–14 (`fx_possplit`).
  - Bar width = value ÷ the max over all 18 values (both teams, 9 groups). The bars are comparable across rows.
  - The leading side gets its franchise color; the trailing side is gray.
  - The narrative deltas are simple differences, e.g. QB 39.4 − 29.3 = +10.1, and defense (19.7 + 19.0 + 21.3) − (13.4 + 19.9 + 19.1) = +7.6.
- **Source:** weekly starters. **Coverage:** 14 weeks, both teams.
- **Limitations:**
  - Season averages hide injuries and trades: 0008's RB room changed on Nov 10.
  - The league average is computed but not drawn.
  - Gray for the trailing side reads as "missing".
- **Decision:** which lineup slot to worry about. Doesn't drive a playoff lineup much.
- **Chart or table?** Marginal: the diverging layout makes the RB gap pop, but a 9-row table with a difference column is equally clear.
- **Default:** expandable on Game Day. **Validated:** yes (A).

**V4. Brackets (02)**
- **Purpose:** the playoff path.
- **Calculation:** none. Seeds come from fixed maps (`SEED`, `TSEED`); the records from standings.
- **Source:** standings and canon §F.1.3. Toilet Bowl seeds: MFL's bracket export has no franchises, so the mapping is UNVERIFIED.
- **Limitations:** the Toilet Bowl drawing omits the Week 16 game between the Week-15 losers that sets 1.05 / 1.06 (canon line 137).
- **Decision:** none; it's context. A bracket beats a table for paths, which is legitimate.
- **Default:** compact "your path" on Home; full on Game Day and League.
- **Validated:** UPS side yes; Toilet Bowl mapping unverified.

**V5. Week 14 pods (02)**
- **Purpose:** last week's league results.
- **Calculation:**
  - Pods are built by graph connectivity of that week's games.
  - Pod W–L compares scores within the pod.
  - "AP" = 11 − the index in the week's score ranking. Ties aren't handled: `rank.index` returns the first position.
- **Source:** wr_14. **Limitations:** tie handling; "AP" isn't explained. **Decision:** none on Home.
- **Chart or table?** It is effectively a table, which is fine in League.
- **Default:** League › Scores. **Validated:** yes.

**V6. Standings with All-Play, Max and Efficiency (02); All-Play also in the hero, FO header and pods**
- **Calculation:**
  - All-Play = the regular-season record if a team played all 11 others every week.
  - Max = optimal-lineup points.
  - Eff. = points ÷ max.
- **Source:** leagueStandings. **Limitations:** "Eff." isn't defined on the page; the sort is by W–L, not seed. **Decision:** none in the playoffs.
- **Default:** League. **Validated:** yes; the seed sort is wrong.

**V7. 2027 cap progress bar (02)**
- **Calculation:** `CAP['0008'].c27 / 300000`, where c27 = the sum of the 2027 year salary for contracts with cy ≥ 2, **including taxi**.
- **Limitations:**
  - The number is wrong ($137K vs $129K).
  - It excludes the 2027 R1 rookie salary and next-season ledger charges without saying so.
- **Chart or number?** A single number with "room" is enough; the bar adds nothing.
- **Default:** no (FO). **Validated:** no (WRONG).

**V8. League 2027 commitments (03)**
- **Purpose:** league cap pressure.
- **Calculation:** per team `CAP[f].c27`. Width = value ÷ $330K. A white tick marks $300K. The bar is red if over $300K. Bar colors are franchise colors.
- **Source:** salaries export. **Coverage:** 12 teams.
- **Limitations:**
  - It includes taxi (every bar moves; HammerTime −$24K becomes −$11K).
  - It ignores adjustments, rookies and cuts.
  - Franchise colors carry no meaning in a ranked bar.
- **Decision:** auction strategy (who can outbid me).
- **Chart or table?** A sorted bar with a cap line is fine, but a single neutral color plus a "room" label would serve better.
- **Default:** FAA Prep. **Validated:** no (WRONG as a cap figure).

**V9. FO roster sparklines (04, 09, 10)**
- **Purpose:** weekly consistency per player.
- **Calculation:**
  - `spark(r.wk)` draws 14 bars, each `v / max(row)` × 22 px. Opacity is 0.45 + 0.55 × v/max.
  - None (no score) leaves a gap.
  - Color = position.
- **Source:** weekly player scores (fx_me). **Coverage:** 37 players × 14 weeks.
- **Limitations:**
  - Each row is scaled to itself (James Pearce's 5.0 season looks "full").
  - Opacity double-encodes height.
  - Bye, not-on-roster and didn't-play are indistinguishable.
  - Weeks before acquisition show as gaps (Bijan Weeks 1–9 were with another team).
- **Decision:** start/sit and drop candidates, weakly.
- **Chart or table?** The table already has Points, Per week and Rank. The spark adds only "boom/bust" shape, which a "Top-24 weeks" count would give better.
- **Default:** behind a "Production" view preset. **Validated:** values yes; the encoding is misleading.

**V10. Cap, three seasons (04, 09)**
- **Calculation:**
  - 2026 = Σ ROSTER salaries + $44K adjustments (hard-coded) + ½ IR.
  - 2027 / 2028 = c27 / c28 (v1 includes taxi; v2 excludes it).
  - Bar height = value ÷ $300K in a 120 px well.
- **Limitations:** no cap line, no $260K floor, no room label on the bars. 2026 mixes "cap used" (with adjustments) against "contracts on file" for later years, so the bars aren't like for like.
- **Decision:** whether I can absorb a contract.
- **Chart or numbers?** Three numbers plus room in a strip is clearer; a chart of three bars invites false comparisons.
- **Default:** Cap Plan. **Validated:** v2 yes; v1 no.

**V11. "Where your points come from" (04, 09, 10)**
- **Calculation:**
  - `PS.avg['0008'][g]` per group. Width = v ÷ 80 (capped).
  - A tick marks the league average `PS.lg[g]`.
  - Rank = 0008's position among 12 teams by average, descending. Ties fall in sort order: P 6.857 shows "8th" but is 9th by exact value or T8 rounded (A).
  - Green if rank ≤ 4, red if ≥ 9.
- **Limitations:**
  - It reflects the current roster's history, not the 2027 roster.
  - The fixed 80-point scale compresses K/P.
  - The good/bad color thresholds are arbitrary.
- **Decision:** auction and waiver targeting by position.
- **Chart or table?** The bullet bar works; a ranked table with "vs league" works equally well.
- **Default:** FAA Prep (needs). **Validated:** values yes; the rank tie is wrong.

**V12. Player week-by-week bars (05, 02 v2)**
- **Calculation:**
  - Weekly UPS points are hard-coded from `fx_stats`. Height = v ÷ 40 × 190 px.
  - Rank under each bar = the weekly RB rank (`WR[pid]`), green if ≤ 12.
  - The dashed average line is hard-coded at 20.4.
  - Bar color = the franchise that rostered him that week.
- **Source:** MFL playerScores. **Coverage:** Weeks 1–14 (bye Week 11).
- **Limitations:**
  - The two franchise colors (`#2BB3A3` vs `#2FAE6B`) are 1.09:1 apart, so the legend can't be decoded.
  - The Week 10 tie is shown as RB14; it should be T13.
  - Ranks are among all RBs (rostered or not), which the label doesn't say.
- **Decision:** start/sit, extension and trade value.
- **Chart or table?** Yes, a chart beats a table here: shape over 14 weeks is the point.
- **Default:** yes (Overview). **Validated:** yes, except the tie.

**V13. Career inline bars (05, 02 v2)**
- **Calculation:** width = season points ÷ 400.
- **Limitations:** 2026 is partial (13 games), so the bar implies a decline.
- **Chart or table?** No; the table alone is enough. Use per-game if a bar is kept.
- **Default:** History tab. **Validated:** values yes.

**V14. Contract year bars (05, 02 v2)**
- **Calculation:** hard-coded heights (25 % and 100 %) for $14K and $56K, with an empty 2028 cell.
- **Limitations:** decorative; no cap context.
- **Decision:** extension timing.
- **Chart or table?** No. A three-cell strip ("2026 $14K · 2027 $56K · expires") is clearer.
- **Default:** summary yes. **Validated:** values yes; GTD UNVERIFIED.

**V15. Peer table, top 12 RBs (05, 02 v2)**
- **Calculation (`LEAD['RB'][:12]`):**
  - points; per game;
  - "top" = weeks ranked in the top 24;
  - sd = population standard deviation of weekly points;
  - salary;
  - pts per $1K = points ÷ (salary ÷ 1000).
- **Limitations:**
  - Pts per $1K is descriptive only, not a value claim. Rookie-scale contracts dominate it (Bucky Irving 126.3).
  - SD penalizes high scorers.
  - The Team column is marks with no names.
- **Decision:** context for extension or trade.
- **Table:** correct as a table.
- **Default:** Compare tab. **Validated:** yes (A); pts per $1K descriptive only.

**V16. KPI tiles (05, 02 v2)**
- **Calculation:**
  - Top-12 weeks = count of weeks with weekly rank ≤ 12 (5 of 13); top-24 = 11 of 13.
  - Career = Σ 2023–2026 season points (1,197.3).
  - Best week = the max (39.3).
- **Limitations:** "top-12" needs a definition; career mixes a partial season.
- **Decision:** quick quality read. Numbers, not charts, are right.
- **Default:** a 4-number stat line. **Validated:** yes. The xFP tile is unapproved by design.

**V17. Trade cap impact (12)**
- **Calculation:**
  - `yr(pid, j)` = salary for 2026 + j from the current salaries export: year tokens indexed by CL − cy + j; 0 when the contract ends.
  - Delta = Σ received − Σ sent.
  - 0008: 2026 +$28K ($83K in vs $55K out), 2027 +$61K ($71K vs $10K), 2028 −$9K.
  - Red where a team takes on more salary.
- **Limitations:**
  - The replay uses Dec 15 contracts for a Nov 10 trade (Kyler Murray waived Dec 3, counted at $0).
  - Pick salaries are excluded.
  - It shows no resulting room.
  - Red/green implies a judgment.
- **Decision:** whether I can afford the trade.
- **Table:** correct as a table.
- **Default:** yes. **Validated:** computed by rule, with mixed dates.

**V18. Market "Last 4 PPG" ranking (11)**
- **Calculation:** for each player not on any roster, at a league position: the mean of the non-null weekly scores in Weeks 11–14. "Games" = the count of non-null weeks all season.
- **Limitations:**
  - No minimum sample. The top three are 1-game, 1-game and 1-game, and the third, an NFL free agent, can't score.
  - There's no NFL status or lock.
  - "Games" doesn't match the window.
- **Decision:** who to bid on. A table is right.
- **Default:** yes. **Validated:** no (method flaw found here).

**V19. Bid fit checks (11)**
- **Calculation:** static example notes mirroring the 2.0 checks.
  - Room $8K = $300K − $292K.
  - Group 3: $12K > $8K + $1K (Joe Milton's salary freed) → never fits → held.
- **Limitations:**
  - These are client-side checks; the worker treats cap and roster checks as advisory (C §2.2).
  - Group 3 also names Joe Milton as its drop but carries no shared-drop note. It's held, so that's harmless, but it's inconsistent.
- **Decision:** what to submit. Text plus color is right.
- **Default:** yes. **Validated:** rules match the #1712 and DR-BIDGROUPS-SHAREDDROP-01 rulings.

**V20. Extension option cards (09, 10)**
- **Calculation:** the WR schedule is +$10K for 1 year and +$20K for 2.
  - 1 more year → 2028 $32K; TCV $54K; GTD $40.5K.
  - 2 more years → $42K/yr; TCV $106K; GTD $79.5K.
  - The loaded variant is $84K over 2028–29, each year ≥ $17K.
- **Source:** the extension engine; identical to `extension_previews_2026.json` (C).
- **Limitations:** the 2027 deadline isn't configured, so the server refuses until it is set. The `Ext:` lineage suffix is unverified.
- **Decision:** extend or not. Cards are the right form.
- **Default:** in the sheet. **Validated:** computed by rule.

**V21. Eligibility checklist and chips (09, 10, 12)**
- **Calculation:** the canon rules R1–R7 mirrored as ✓ / ◐ / ✕.
- **Limitations:**
  - It shows ✓ for "Final year" although today the server would refuse with `not_final_year` until 2027 is the active season.
  - Cousins is unverified (needs D1 `ups_extension_master`).
- **Decision:** whether an action is possible. A checklist beats any chart.
- **Default:** in the sheet. **Validated:** rules yes; state partly.

---

---

## Game Day, Statistics, History, plus the Light and High Contrast Game Day variants (8 boards)

### A. Component disposition matrix

Column key: **U** = useful, **Act** = actionable, **Clear** = understandable without explanation, **Here** = belongs on this page, **Vis** = default visible / expandable / dedicated page, **Tbl>Chart** = would a table beat the chart.

#### Game Day · original (06_GameDay, Week 13 final)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| GD1-01 | GD1 | Global top bar + 9-destination nav with status pills, search, Rules & Calendar, franchise chip | nav | Where can I go; what's next? | Y | Y | Y | Y | Every board | Default | n/a | Rule (calendar) | KEEP | Global shell | Shared chrome that works. |
| GD1-02 | GD1 | "The UPS year" lifecycle strip (10 phases) | nav | Where are we in the season? | Partly | N | Y | N | Every board | Default (should be collapsed) | n/a | Rule | MOVE | Home › lifecycle strip (collapsible); Calendar slide-over | A full-width Home answer repeated on a page about this week's games. |
| GD1-03 | GD1 | Header: "Game Day · Week 13", FINAL badge, All-Play explainer sentence, ◀ Week 12 / Week 14 ▶ | hero/header + action | Which week am I looking at? | Y | Y | Y | Y | Nav pill "FINAL" | Default | n/a | Validated | KEEP | Game Day › My Matchups › header | Week navigation is essential; the All-Play explainer belongs in a "?" tip. |
| GD1-04 | GD1 | "Your week" tile: 56-px 187.8, 1–2 this week, 3–8 All-Play (9th), 208.7 best lineup | KPI tile | How did my week go? | Y | N | Mostly ("best lineup" undefined here) | Y | 187.8 appears 9 times on the board; 208.7 in GD1-08; 3–8/9th in GD1-09 | Default as one line | n/a | Validated (A) | MERGE | My Matchups › header line "187.8 · 1–2 · All-Play 3–8 (9th)" | The facts fit in one summary line beside the opponent cards. |
| GD1-05 | GD1 | Opponent cards ×3: W/L chip, my vs their score, margin, opponent "Optimal", selected border | panel + action | Did I beat each opponent, and by how much? | Y | Y (selects the comparison) | Y | Y | GD1-10 score grid | Default | n/a | Validated | REFINE | My Matchups › top row | Core facts; drop the opponent "Optimal" line (detail-level) and the split bar. |
| GD1-06 | GD1 | Two-color split bar in each opponent card (my share of combined points) | progress bar | None | N | N | N (no legend) | N | GD2-06 | — | Single number better | Computed | REMOVE | — (the margin is already printed) | Decoration: a share of combined points means nothing to an owner. |
| GD1-07 | GD1 | "Position by position: you vs Gride": 18-row side-by-side lineup, center POS chip, bold = higher score | table | Where did I win or lose the matchup? | Y | Indirect | Partly: rows pair different positions (Rodriguez RB vs Golden WR) under one chip, and bold implies a slot "win" | Y | GD2-07 | Default | Table is right | Validated scores; the pairing is a design choice | REFINE | My Matchups › default, opponent selector swaps the right column | Group by unit as GD2 does and drop per-row winner styling: flex slots make row pairs arbitrary. |
| GD1-08 | GD1 | "What the bench left": +20.9 (34-px gold), "2–1 instead of 1–2" counterfactual, bench top 6 with gold = MFL-optimal starter | panel (analytical) | Did I set the right lineup? | Y | Y (learning for next week) | Mostly (legend in footnote) | Y, after final only | 208.7 in GD1-04 | Expandable | List is right | Validated (MFL `opt_pts`, `optimal`) | COLLAPSE | My Matchups › "Lineup review" expandable, final weeks only | Valuable hindsight; secondary to the current matchup, and meaningless mid-game. |
| GD1-09 | GD1 | All-Play Week 13: 12 ranked bars (me and opponents in team colors, others navy) | bar chart | Where would my score rank against all 11 teams? | Y | N | Y | Secondary | GD1-04; GD2-12; Standings All-Play | Expandable | Yes (bars span 68–100% of max; the answer is one rank) | Validated | COLLAPSE | Game Day › Scoreboard (All-Play column); one line in the header | Twelve near-equal bars restate "9th, 3–8". |
| GD1-10 | GD1 | League scores grid: 18 pair cards, mine first, then by margin | list/grid | How did the rest of the league do? | Y | N | Y | Scoreboard tab | GD2-13; Home league pulse | Dedicated tab | Yes (see D) | Validated | MOVE | Game Day › Scoreboard (default view) | In a 3-opponent week every team's single score is printed three times. |
| GD1-11 | GD1 | "During games" panel: three paragraphs describing live behavior, LIVE STATE badge | panel (annotation) | None (designer note) | N | N | Y | N | — | — | n/a | n/a | REMOVE | Spec/handoff notes | A spec note rendered as UI; GD2 shows the live state itself. |
| GD1-12 | GD1 | ACTUAL / COMPUTED / LIVE STATE badges on 5 panels | badge | Is this number real? | Partly | N | N ("COMPUTED" vs "ACTUAL" unexplained) | N | ST1-11, HI1-10 | — | n/a | n/a | REMOVE (replace) | Quiet source line; badges only for ESTIMATE / REPLAY / NOT AVAILABLE / PROPOSED (v2 rule) | Badge noise on plain facts. |

#### Game Day · revision 2 (13_GameDay_v2, Week 14 live replay)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| GD2-01 | GD2 | Global top bar; Game Day nav pill "LIVE" | nav | Is anything live right now? | Y | Y | Y | Y | — | Default | n/a | Live | KEEP | Global shell | A good cross-page signal. |
| GD2-02 | GD2 | NFL ticker: 16 games, finals as logo + score, kickoff for unplayed, red "NFL · WEEK 14" label | list (ticker) | Which NFL games are done and which are left? | Partly | N | Partly (finals show logos with no abbreviations) | Partly | GD2-07 Game column; GD2-09 | Default as a thin strip | n/a | NFL results | REFINE | Game Day header strip: only games involving my or my opponents' starters, with abbreviations | Broadcast-ticker styling; most of its value is already in the lineup and Still to play. |
| GD2-03 | GD2 | Header: LIVE badge, "Week 14 · Sunday", REPLAY tag and replay sentence, ESTIMATE tag on projections | header + badge | Live? Which week? Are projections estimates? | Y | N | Y | Y | — | Default | n/a | Live; projections = MFL estimate | REFINE | My Matchups › header; add "Updated hh:mm" freshness line; replay sentence is study-only | ESTIMATE is labeled correctly; the LIVE badge fails contrast (C2). |
| GD2-04 | GD2 | Buttons: Lineup · Full box scores · Week 15 ▸ | action | How do I change my lineup? | Y | Y | Y | Y | — | Default | n/a | — | REFINE | Inline edit on unlocked rows in My Matchups; Lineup tab for future weeks | The page's first job (set my lineup) sits behind a secondary button. |
| GD2-05 | GD2 | Score bugs ×2: mark, name, 46-px score, players to play, projected final, center margin NOW and projected margin | KPI/hero | Am I winning each game, and will I? | Y | Y (prompts late swaps) | Y | Y | GD2-13 cards; GD2-12; GD2-10 totals | Default | Number is right | Live + MFL projection (estimate) | KEEP | My Matchups › top | The single most important live widget, and the natural opponent selector. |
| GD2-06 | GD2 | Score-bug bottom split bar (current-points share) and team-color gradient fills | progress bar / decoration | None | N | N | N | N | GD1-06 | — | Number is right | Computed | REFINE | Remove, or replace with a projected-margin marker | The same decorative share bar as GD1-06. |
| GD2-07 | GD2 | Lineup vs opponent table grouped Offense · 9 / K · P / Defense · 7 with slot rules, lock or kickoff state, points or italic projection, opponent column | table | Who has scored, who is left, and how do we compare? | Y | Y | Y | Y | GD1-07 | Default | Table is right | Live; projections estimate | KEEP | My Matchups › default | Clear, rule-aware and live-aware; add bench, injury status and swap controls (D). |
| GD2-08 | GD2 | Opponent toggle pills (vs SXM / vs LAL) | action | Switch opponent | Y | Y | Y | Y | Score-bug selection | Default | n/a | — | KEEP | My Matchups | Needed in 2- and 3-opponent weeks; also make the score bugs clickable. |
| GD2-09 | GD2 | Still to play: starters for me and both opponents, grouped by kickoff, with projections | list | What's left, and when? | Y | Y (late swaps) | Partly (mine vs theirs shown only by an 18-px franchise mark) | Y | Ticker; lineup Game column | Default (right rail) | List is right | Live + estimate | REFINE | My Matchups › right rail | High value; split "Yours" vs "Theirs" per kickoff and show the net projected swing. |
| GD2-10 | GD2 | Box score by unit: Offense / K·P / Defense / Total × me + 2 opponents, current and projected | table | Which unit is winning or losing? | Partly | N | Partly (column heads are logos only) | Partly | Score bugs; lineup | Expandable | Table is right | Live + estimate | COLLAPSE | Matchup detail slide-over | Curiosity, not a decision input. |
| GD2-11 | GD2 | NOT AVAILABLE note: "NFL stat lines … need the nflverse weekly feed" | badge/note | Why no stat lines? | N | N | Y | N | ST2-07 | — | n/a | n/a | COLLAPSE | Methods/Help; keep per-player stat lines on the roadmap for the box-score slide-over | A placeholder for a future capability, not a component. |
| GD2-12 | GD2 | All-Play right now: 12 bars (fill = current, outline = projected), logo only, no team names | bar chart | Where would I finish against everyone? | Y | N | N (no names; outline barely visible, fails on light) | Secondary | GD1-09; Standings | Expandable | Yes: ranked table with current, projected, rank | Live + estimate | COLLAPSE | Game Day › Scoreboard (All-Play column); header line "All-Play now: 10th" | A clever encoding that can't be read without names. |
| GD2-13 | GD2 | League scoreboard: 12 pairing cards, "x left", mine highlighted | list/grid | How is the rest of the league doing? | Y | N | Y | Scoreboard tab | GD1-10; GD2-12 | Dedicated tab | Yes: one 12-row team table | Live | MOVE | Game Day › Scoreboard | Each team's score is printed twice; it needs its own tab. |

#### Statistics · original (13_Statistics)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ST1-01 | ST1 | Global top bar | nav | — | Y | Y | Y | Y | Every board | Default | n/a | — | KEEP | Global shell | — |
| ST1-02 | ST1 | Lifecycle strip | nav | Where are we in the season? | Partly | N | Y | N | Every board | — | n/a | Rule | MOVE | Home (collapsible) | Not a research question. |
| ST1-03 | ST1 | Header "Statistics · 2026", explainer, Season ▾, Weeks 1–14 ▾, Export CSV | header + action | Which season and weeks? | Y | Y | Y | Y | ST2 filter rail | Default | n/a | — | MERGE | Statistics › Research table toolbar (ST2) | The same controls exist in ST2. |
| ST1-04 | ST1 | Position pills (9) | nav | Which position? | Y | Y | Y | Y | ST2-04 | Default | n/a | — | KEEP | Statistics › Research table | Fine as is. |
| ST1-05 | ST1 | Sort chips (Points, Per game, Top-24 weeks, Best week, Steadiest, Points per $1K) + "All players" toggle | action | Rank by what? | Y | Y | Partly ("Steadiest", "Top-24 weeks" undefined) | Y | ST2 header sorting | Default | n/a | Computed | MERGE | Sortable column headers (ST2-09) | Chips duplicate column sorting and hide which column is active. |
| ST1-06 | ST1 | Leaders table, top 15 per position (Pts, /G, Top-N weeks, Best, SD, $) | table | Who leads the position? | Y | Partly | Mostly | Y | ST2-09 | Default | Table is right | Validated (A, RB recomputed) | MERGE | Statistics › Leaders tab = preset view of the ST2 table | 15 rows is a leaderboard, not a research environment. |
| ST1-07 | ST1 | Weekly heat-map columns (14 cells per row, shaded by weekly rank vs N/2 and N), ON by default | heat map | When did he score, and how often startable? | Y | Partly | N (caption said "rank" but cells show points) | Y as an option | ST2-11; Player game log | Expandable (toggle) | Numbers plus shading are fine | Rule; thresholds arbitrary (QB 24, WR 36 here vs QB 12, WR 24 in ST2) | COLLAPSE | Research table › "Weekly" view toggle, off by default | Useful for scanning, but it eats half the table width by default. |
| ST1-08 | ST1 | Compare: selected player vs position leader, 6 paired bars + 14-week grid | comparison (bars) | How does X stack up against the leader? | Partly | Partly | Partly (opacity encodes the "winner") | Y | ST2-14 | Default on selection | Yes (ST2 table) | Computed | MERGE | Statistics › Compare (ST2-14) | Only compares with the leader; paired bars of mixed units invite false ratio reading. |
| ST1-09 | ST1 | "How fast each position drops": 9 dot-plot small multiples of top-15 season points, label "#1 → #12: −N" | small multiples | Which positions are scarce? | Potentially high | Y (draft/auction priority) | N (no axes; fixed 0–420 scale; subtitle says #1–#15, label says #1→#12; label collides with chip) | Not by default | D §3d proposal table | Dedicated (Charts), PROPOSED | Yes: a replacement-level table per position | **Invalid method** (rank 1 − rank 12; D: overstates TE ~2×); proposal only | MOVE | Statistics › Charts › "Positional scarcity" behind PROPOSED, after Keith rules on the replacement method | A real question answered with the wrong measure; must not appear as fact. |
| ST1-10 | ST1 | Single-week records, 2026 (9 rows) | table | Who had the biggest week? | Y (context) | N | Y | Partly | History › Records | Expandable | Table is right | **WRONG** for WR, K, DB (computed only from top-15 season scorers; A) | MOVE | Statistics › Leaders › "Best single week" (all players); link from League › History › Records | Fun but secondary, and currently wrong. |
| ST1-11 | ST1 | ACTUAL / COMPUTED badges (5) | badge | — | N | N | N | N | GD1-12 | — | n/a | — | REMOVE (replace) | Quiet source line | Same as GD1-12. |

#### Statistics · revision 2 (01_Statistics_v2)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ST2-01 | ST2 | Global top bar | nav | — | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Global shell | — |
| ST2-02 | ST2 | Lifecycle strip with "Collapse ▲" | nav | Where are we in the season? | Partly | N | Y | N | Every board | Collapsed | n/a | Rule | MOVE | Home; collapsed by default elsewhere | The collapse control is right; the default isn't. |
| ST2-03 | ST2 | Eyebrow "STATISTICS · RESEARCH", H1 "Player research · 2026", explainer; toolbar: Heat map, Scatter, Franchise comparison, Export CSV | header + action | What is this, and what can I do? | Y | Y | Y | Y | — | Default | n/a | — | REFINE | Statistics › Research table | Drop the eyebrow (it repeats the nav); keep the toggles next to the table they change. |
| ST2-04 | ST2 | Position pills + "24 players shown" | nav | Which position; how many rows? | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Research table | The count helps. |
| ST2-05 | ST2 | Saved views (All players, My roster, Available to add, IDP tacklers, Hot: last 4 weeks, + Save current view) | nav/list | Where do I start? | Y | Y | Y | Y | Sitemap "Saved views" | Default (left rail) | n/a | — | KEEP | Research table › left rail; Saved views tab | Presets make a research tool approachable; rename "Hot" to "Last 4 weeks". |
| ST2-06 | ST2 | Filters: search, Ownership (All/Free/Owned/Mine), Time range (Weeks 1–14 / Last 4), Season, Split, Min games | panel + action | Narrow the pool | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Left rail | The right controls; "Free" should read "Available", as in Market. |
| ST2-07 | ST2 | Columns chooser (UPS scoring, Contract, NFL box score, Opportunity, Snap share "not loaded", Expected points NOT AVAILABLE) | action | Which stats to show? | Y | Y | Y | Y | — | Collapsed popover | n/a | Mixed | REFINE | "Columns" popover | Good; grey out unavailable groups without a badge. |
| ST2-08 | ST2 | Sources panel (MFL weekly scores; nflverse weekly; updated Tuesday; Definitions) | panel | Where do the numbers come from? | Y | N | Y | Partly | — | Footer + Methods | n/a | — | MOVE | Statistics › Methods & glossary; one-line footer under the table | Right content, too much weight for a rail panel. |
| ST2-09 | ST2 | Research table: sticky player column, sortable headers, team, UPS pts, G, PPG, Swing, Salary, Yrs, Pts/$1K, 6–9 position box-score columns; my rows tinted | table | Everything about players at a position | Y | Y (feeds Market and Players) | Y (abbreviations need header tips) | Y | Players › Browse | Default | Table is right | UPS points validated; nflverse box score | KEEP | Statistics › Research table (default) | The page's stated purpose, done right. |
| ST2-10 | ST2 | "Owner" column (team mark + abbreviation) | table column | Who has him? | Y | Y | Header label is wrong | Y | — | Default | n/a | Validated | REFINE | Rename "Franchise" | It shows a team, not an owner; the label invites owner identity. |
| ST2-11 | ST2 | Heat-map mode: 14 week cells shaded by weekly rank among all scorers at the position (top N/2, top N, below); replaces box-score columns; legend | heat map | When and how often did he deliver a startable week? | Y | Partly | Y (with legend) | Y | ST1-07; Player game log | Toggle, off | Shading aids table scanning | Rule; N = 12/24 is a design choice, not a ruled starter count | KEEP | Research table › Weekly view toggle | Right as opt-in; tie N to the ruled starter count once decided. |
| ST2-12 | ST2 | Pts / $1K column (tooltip "not a valuation") | table column | What did his salary buy? | Partly | Partly | N ("descriptive" lives only in a tooltip) | Y | Compare row | Default in Contract group | n/a | Descriptive only | REFINE | Contract column group, header "Pts per $1K (descriptive)" | Minimum-salary players (Irving $2K → 126.3) dominate the sort and read like valuations. |
| ST2-13 | ST2 | Compare tick column (☐, up to 3) | action | Pick players to compare | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Research table | Simple and discoverable. |
| ST2-14 | ST2 | Compare table: up to 3 players × UPS PPG, Last 4, Games, Swing, position box score, Salary, Pts/$1K; Clear | table (comparison) | How do these players differ? | Y | Y | Y | Y | ST1-08; Players › Compare | Default when ≥1 ticked | Table is right | Mostly validated; nflverse | REFINE | Statistics › Compare; drawer under the table | Remove "Actual PPG": in code it is the same `r.ppg` as "UPS points per game". |
| ST2-15 | ST2 | xFP PPG / Over expectation rows reading "Not available" for each player, plus NOT AVAILABLE note | placeholder rows | Over or under expected? | Not now | N | Y | N | ST2-07 | — | n/a | **xFP unapproved for display** | COLLAPSE | One line in Methods & glossary; return the rows when approved | Three empty rows lead the comparison and advertise an unapproved metric. |
| ST2-16 | ST2 | Workload vs scoring scatter: x = opportunity per NFL game by position, y = UPS PPG; compared players large, mine green, center crosshair | scatter | Is his scoring backed by volume? | Y | Partly | N (no tick values; crosshair at axis midpoint, not median; RB color #37E8A8 vs "your players" #3EE08A is 1.08:1, indistinguishable) | Y as a chart | Live workbench scatter (B §1.4, median quadrants) | Dedicated (Charts) or off by default | Chart is justified | MFL + nflverse; only the 24 displayed rows, so the range is truncated | MOVE | Statistics › Charts (any two columns, median lines, full population); off by default on the table | A legitimate view that needs axes, medians and the full pool before anyone can trust it. |
| ST2-17 | ST2 | "Franchise comparison" button | action | Compare teams' stats | Partly | ? | Target unclear | Partly | League › Franchises | — | n/a | — | REFINE | Statistics › Compare (franchise mode) or League › Franchises | Name the destination. |

#### History · original (14_History)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HI1-01 | HI1 | Global top bar | nav | — | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Global shell | — |
| HI1-02 | HI1 | Lifecycle strip | nav | — | Partly | N | Y | N | Every board | — | n/a | Rule | MOVE | Home | Not a history question. |
| HI1-03 | HI1 | League sub-nav: Standings, Scores, Playoffs, History, Records, Rules | nav | Where in League? | Y | Y | Y | Y | HI2-03 | Default | n/a | — | REFINE | League tabs per sitemap | Records belongs inside History; Franchises and Transactions are missing. |
| HI1-04 | HI1 | Hero: "UPS HISTORY · 2011–2025", 44-px "The best team won 4 of 15 titles", explainer, average rank 2.6 | hero | Does the best team win? | Interesting | N | Y | Partly | HI1-06/07 | Caption | n/a | Validated except the average (2.6 → 2.5; A) | REFINE | History › Champions: plain H1 "Champions" + one-sentence takeaway | One editorial story shouldn't be the page title. |
| HI1-05 | HI1 | KPI tiles ×3: Seasons 15; Most titles 3 (Blake Bombers); Lowest AP champ 6th (Gride, 2022) | KPI tile | Quick trivia | Low | N | Y | Partly | Champions table | Caption | One line is better | Validated | COLLAPSE | Champions table caption | "Seasons 15" is filler; the other two fit in a caption. |
| HI1-06 | HI1 | Champion vs best regular season: paired bars per season (dark = best All-Play team, team color = champion), axis starts at .400, rank chip | bar chart | Did the best regular-season team win? | Y | N | Partly (two color systems; truncated axis exaggerates) | Y, optional | HI1-07 (same numbers) | Expandable | Yes; the rank column carries the story | Validated; the .400 baseline misleads | MERGE | Champions table › "Show chart" (zero-based HI2 version) | It duplicates the table, with a distorting axis. |
| HI1-07 | HI1 | Every champion table (season, champion name that season, AP%, AP rank, best AP team, AP%) | table | Who won each year? | Y | N | Y | Y | HI1-06 | Default | Table is right | Validated; 2024 rank **WRONG** (tied 3rd; A) | KEEP | League › History › Champions (default) | The core of the page. |
| HI1-08 | HI1 | 2026 All-Play so far: 12 bars, W–L, % | bar chart | Who is best this season? | Y | N | Y | N (current season) | Standings; GD All-Play | Elsewhere | Yes (a sortable Standings column) | Validated | MOVE | League › Standings (All-Play column) | Current standings, not history. |
| HI1-09 | HI1 | "Also in History" bullet list + slot/owner disclaimer | list | What else is there? | Low | N | Y | N | HI2-04 | — | n/a | — | MERGE | History sub-nav (HI2-04); disclaimer to "About the data" | Navigation already does this job. |
| HI1-10 | HI1 | ACTUAL / COMPUTED badges | badge | — | N | N | N | N | GD1-12 | — | n/a | — | REMOVE (replace) | Quiet source line | Same as GD1-12. |

#### History · revision 2 (16_History_v2)

| ID | Board | Component | Type | Owner question | U | Act | Clear | Here | Duplicated where | Vis | Tbl>Chart | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HI2-01 | HI2 | Global top bar | nav | — | Y | Y | Y | Y | — | Default | n/a | — | KEEP | Global shell | — |
| HI2-02 | HI2 | Lifecycle strip (collapsible) | nav | — | Partly | N | Y | N | Every board | Collapsed | n/a | Rule | MOVE | Home | Same as ST2-02. |
| HI2-03 | HI2 | League sub-nav: Standings, Scores, Playoffs, History, Rules | nav | Where in League? | Y | Y | Y | Y | — | Default | n/a | — | REFINE | League tabs per sitemap; add Franchises, Transactions, Calendar | Close to the sitemap; Franchises sits under History and Transactions is absent. |
| HI2-04 | HI2 | History pills: Franchises, Champions, Records, Rivalries, Drafts, Auctions, Trades, Contracts, Season by season | nav | What history can I browse? | Y | Y | Y | Y | HI1-09 | Default | n/a | — | KEEP | League › History sub-tabs (move Franchises up to League) | The structure that lets Champions stay focused. |
| HI2-05 | HI2 | Hero headline (as HI1-04), average 2.5 | hero | Does the best team win? | Interesting | N | Y | Partly | HI2-07/08 | Caption | n/a | Validated | REFINE | Champions: H1 + one-sentence takeaway | Same as HI1-04. |
| HI2-06 | HI2 | KPI tiles ×3 | KPI tile | Trivia | Low | N | Y | Partly | Table | Caption | One line is better | Validated | COLLAPSE | Champions table caption | Same as HI1-05. |
| HI2-07 | HI2 | Champion vs best regular season: zero-based bars, dashed .500 line, "=" for ties | bar chart | Did the best regular-season team win? | Y | N | Partly (three encodings; the champion legend swatch is one accent color but the bars use 15 team colors or gray) | Y, optional | HI2-08 | Expandable | Yes | Validated; the method is sound (All-Play is fair across eras, D §2) | MERGE | Champions table › "Show chart" | The axis is now honest, but it duplicates the table directly below. |
| HI2-08 | HI2 | Every champion table with "3=" ties and "Name withheld (0003)" / "(0007)" | table | Who won each year? | Y | N | Mostly ("(0003)" is a slot ID owners won't read) | Y | HI2-07 | Default | Table is right | Validated; withheld names per privacy rule | KEEP | History › Champions (default) | Show "Name withheld" with a footnote instead of the slot ID. |
| HI2-09 | HI2 | 2026 All-Play so far | bar chart | Who is best this season? | Y | N | Y | N | Standings; GD All-Play | Elsewhere | Yes | Validated | MOVE | League › Standings | Same as HI1-08. |
| HI2-10 | HI2 | All-time All-Play: top 3, #12 below a dashed rule, best-single-season line | list (leaderboard) | Which franchise has been best over time? | Y | N | Y | Records tab | — | Records tab | Yes (all 12 rows) | Validated (D); keyed by franchise slot, and CBP's slot changed owners 4 times | MOVE | History › Records › "All-time All-Play" (12-row table with a slot caveat) | A good fair-across-eras record; the top-3 teaser on Champions is a dashboard habit. |
| HI2-11 | HI2 | Rivalries cards ×2: pair, uppercase headline ("Bombers lead 5–1 in playoffs", "Two different stories"), lines, note "Both slots have had one owner since 2011" | panel | Who has the edge in a rivalry? | Y (league identity) | N | Y | Rivalries tab | — | Dedicated tab | Yes (H2H table with a picker) | Validated (D §4) | MOVE | History › Rivalries/H2H: pick any two franchises; featured pairs below | Real content on the wrong tab; the headlines read as copywriting; the owner-tenure note belongs in a methods line. |
| HI2-12 | HI2 | Comparing eras: average points per team per week 2011–2026, 2018 and 2022 highlighted, explanation | bar chart | Why can't raw points be compared across years? | Y (context) | N | Y | Partly | — | Expandable | Chart is fine (a trend) | Validated (D §2); 2026 is weeks 1–14 only, unlabeled | MOVE | History › Records › expandable "Why records are split by era" | It justifies the records method; it isn't about champions. |
| HI2-13 | HI2 | "What History can show": coverage matrix (6 topics × 3 periods; Full / Partial / In MFL, not stored chips) + footnote | table (status chips) | How complete is the data? | Partly (trust) | N | Mostly; a "Full" chip overlaps "champions" | N | D §1 | Expandable | Table is right | Validated (D, simplified) | MOVE | History › "About the data" expandable; inline partial-coverage notes on each tab; full matrix in Commissioner › data-quality | Owners need the caveat where it bites (Rivalries, Trades), not an inventory panel. |

**Disposition counts (76 rows):**

| Disposition | Count | Rows |
|---|---|---|
| KEEP | 20 | GD1-01, GD1-03, GD2-01, GD2-05, GD2-07, GD2-08, ST1-01, ST1-04, ST2-01, ST2-04, ST2-05, ST2-06, ST2-09, ST2-11, ST2-13, HI1-01, HI1-07, HI2-01, HI2-04, HI2-08 |
| REFINE | 17 | GD1-05, GD1-07, GD2-02, GD2-03, GD2-04, GD2-06, GD2-09, ST2-03, ST2-07, ST2-10, ST2-12, ST2-14, ST2-17, HI1-03, HI1-04, HI2-03, HI2-05 |
| MOVE | 17 | GD1-02, GD1-10, GD2-13, ST1-02, ST1-09, ST1-10, ST2-02, ST2-08, ST2-16, HI1-02, HI1-08, HI2-02, HI2-09, HI2-10, HI2-11, HI2-12, HI2-13 |
| COLLAPSE | 9 | GD1-08, GD1-09, GD2-10, GD2-11, GD2-12, ST1-07, ST2-15, HI1-05, HI2-06 |
| MERGE | 8 | GD1-04, ST1-03, ST1-05, ST1-06, ST1-08, HI1-06, HI1-09, HI2-07 |
| REMOVE | 5 | GD1-06, GD1-11, GD1-12, ST1-11, HI1-10 |

None of the five REMOVE rows takes away a capability. They are a decorative share bar, a designer annotation rendered as UI, and three sets of source badges that a quiet source line replaces.

---

### B. Visualization audit

| # | Board · component | Purpose | Metric and exact calculation (from the generator) | Source | Coverage | Limitations | Decision it supports | Why a visual beats a table or number (or not) | Default visible? | Validated / approved? |
|---|---|---|---|---|---|---|---|---|---|---|
| V1 | GD1-06 / GD2-06 split bars | None stated | Bar width = mine ÷ (mine + opp) (GD1); flex = current points per side (GD2) | MFL week scores | Per matchup | Share of combined points has no league meaning; not labeled | None | It doesn't; the margin number is already shown | Should not be | Numbers valid; the encoding has no meaning |
| V2 | GD1-09 All-Play Week 13 | Rank my score among 12 | Sort the 12 week-13 scores (`fx_weeks.fs[f]['13']`) descending; width = score ÷ max; W–L = teams beaten | MFL weeklyResults | Week 13, all 12 teams | Zero-based bars of 158–232 look nearly equal | None directly (context) | A table is better: the answer is "9th, 3–8" | No (expandable) | Validated (A); All-Play is a league rule, not an estimate |
| V3 | GD1-08 bench left | Lineup hindsight | +opt − mine (208.7 − 187.8); gold = player flagged in MFL `optimal`; counterfactual W–L = 208.7 vs each opponent's actual score | MFL `opt_pts`, `optimal` | Final weeks | MFL's optimal is hindsight and ignores lineup locks and information available at the time | Future lineup choices | A number plus a list is right; no chart needed | Expandable, final only | Validated (A) |
| V4 | GD1-07 position-by-position | Slot comparison | Both lineups sorted by position order then score; row i pairs my i-th starter with theirs; bold = higher | MFL starters | 18 starters | Flex slots make rows pair different positions; the per-row "win" is meaningless | Which units cost me | A table is right; the row-win encoding is the problem | Yes (after refinement) | Scores validated; pairing is design |
| V5 | ST1-07 heat map | Weekly consistency | Cell = weekly UPS points; color: rank ≤ N/2 bright, ≤ N blue, else dark; N = QB 24, RB 24, WR 36, TE 12, K/P 12, IDP 24; rank from `fx_stats.wr` | MFL playerScores | Top 15 per position | N is arbitrary and differs from ST2; v1 caption said "rank" while showing points (A) | Start/sit trust, trade targets | Shading helps scan 14 numbers; it should be opt-in | Was default on; should be off | Values validated; thresholds not ruled |
| V6 | ST1-08 compare vs leader | Player vs leader | Six metrics: bar = value ÷ max(a, b); winner at full opacity; SD and salary "lower is better" | MFL + salaries | Selected vs #1 only | Fixed opponent (the leader); mixed units; opacity carries the meaning | Weak | A table (ST2-14) is clearer | Yes in v1 | Computed; not reviewed |
| V7 | ST1-09 position drop-off | Scarcity | Top 15 by season points; x = i ÷ 14, y = pts ÷ 420 (one fixed scale); label = pts(#1) − pts(#12) | MFL ps_ytd | Top 15 per position | **Invalid**: rank 12 is the last starter only at K and P (D §3); TE scarcity overstated ~2×; no axes; subtitle and label disagree (#15 vs #12) | Draft and auction priorities | A replacement-level table (PPG of the last starter, top-12 mean − replacement) is clearer than dots | No: Charts, PROPOSED only | Numbers match (A); **method invalid; replacement level is a PROPOSAL** |
| V8 | ST1-10 single-week records | Records | Max weekly points among top-15 season scorers per position | MFL playerScores | Top 15 only | Misses non-leaders: WR, K, DB are wrong (DeVonta Smith 50.2, Jason Myers 25.0, Talanoa Hufanga 29.5) | None | A table is right | No | **WRONG** (A) |
| V9 | ST1/ST2 derived columns (Top-N weeks, SD/"Swing", Pts/$1K, Last 4) | Consistency and cost | Top = weeks inside top N; SD = standard deviation of weekly points; Pts/$1K = pts ÷ (salary ÷ 1000); Last 4 = mean of last 4 weeks | MFL + salaries | Season to date | Pts/$1K explodes at $1–2K salaries; SD rewards low-scoring steady players; N not ruled | Roster and trade research | Columns are right | Yes; Pts/$1K labeled descriptive | Pts/$1K approved as **descriptive only**; others computed by rule |
| V10 | ST2-11 heat map (toggle) | Weekly consistency | Rank per week among **all** UPS scorers at the position (DE/DT→DL, CB/S→DB) from `fx_core.ws`; shade 2 if rank ≤ N/2, 1 if ≤ N, else 0; N = QB 12, RB 24, WR 24, TE 12, K/P 12, IDP 24 | MFL weekly scores | Displayed 24 rows | N is a proxy for "startable" without a ruling; D shows RB/WR starters run 30–40 deep | Start/sit, trades | Shading aids scanning; opt-in is right | Off (correct) | Computed; thresholds unratified |
| V11 | ST2-14 compare table | Side-by-side | UPS PPG (or Last 4), Last 4, Games, SD, position box-score columns from nflverse season totals, Salary, Pts/$1K; xFP rows hard-coded "Not available" | MFL + nflverse | Up to 3 players | Duplicate PPG row; xFP rows advertise an unapproved metric; nflverse lacks sack fumbles (QB ~2 pts high per strip-sack, B) | Trade and waiver choices | A table is the right form | On selection | Box-score values unvalidated here; xFP **unapproved** |
| V12 | ST2-16 scatter | Volume vs output | x = position opportunity ÷ NFL games (RB carries + targets; WR/TE targets; QB attempts + carries; K FG + XP att; P punts; IDP solo + assists); y = UPS PPG; axes to max × 1.08; crosshair at 50% of each axis | nflverse + MFL | Only the 24 displayed rows | No tick labels; crosshair isn't the median; truncated population; y uses UPS games, x uses NFL games; color collision (RB vs "mine", 1.08:1) | Buy-low/sell-high hunches | A scatter is the right form for two variables, with real axes | Should be off by default (Charts) | Not validated; descriptive |
| V13 | GD2-05 score bug | Live margin | lead = cur(me) − cur(opp); proj margin = prj(me) − prj(opp), where prj = current + MFL weekly projection for unplayed starters | MFL live + projections | Each matchup | Projections are an estimate; no freshness time shown | Late swaps; how worried to be | Big numbers are right here; it's the page's hero | Yes | Live scores reconcile (Week 14 final 150.6 matches A); projections labeled ESTIMATE |
| V14 | GD2-12 All-Play now | Live All-Play rank | Sorted by current; fill = cur ÷ max(prj); outline = prj ÷ max(prj) at 60% opacity | Live + projections | 12 teams | No names; outline invisible for light team colors and on the light theme | None directly | A ranked table (current, projected, rank) is better | No (Scoreboard tab) | Live + estimate |
| V15 | GD2-10 unit box score | Unit breakdown | Per unit: cur = Σ finals of done starters; proj = cur + Σ projections of not-done starters | Live + projections | Me + opponents | Column heads are logos only | Little | A table is right | Expandable | Live + estimate |
| V16 | GD2-09 still to play | Remaining exposure | Not-done starters for me and both opponents, grouped by kickoff slot, with projection | Live + projections | Starters only (no bench) | Mine vs theirs is hard to tell apart | Late swaps (with a bench view) | A grouped list is right | Yes | Live + estimate |
| V17 | GD2-02 NFL ticker | NFL game state | Games sorted done first, then kickoff; final score or kickoff time | NFL results | All 16 games | Logo-only finals; duplicates the Game column | Little | A filtered strip or the lineup column is enough | Thin strip | Factual |
| V18 | HI1-06 champion vs best AP | Does the best team win? | Per season: bar 1 = best All-Play team's win share (`lp`), bar 2 = champion's (`cp`); height = (x − .40) ÷ .60; chip = champion's AP rank; gold when rank 1 | allplay_history.json + champions_panels.json | 2011–2025 | **Truncated axis** (.400) exaggerates 2018's .937; mixed color semantics | Context, bragging rights | The table carries it; the chart adds only the pattern | Was default | Validated except 2024 rank (T3) |
| V19 | HI2-07 same, revised | Same | Height = x × 100% (zero-based); dashed .500 line; "=" for ties | Same | Same | Three encodings in one glyph pair; legend swatch mismatch | Same | Same: optional toggle on the table | Should be expandable | Validated; method sound (D §2) |
| V20 | HI1-08 / HI2-09 2026 All-Play | Current AP standings | Width = AP% ÷ max; W–L and % printed | MFL leagueStandings | 2026 weeks 1–14 | Current season on a history page | Standings context | Belongs as a sortable Standings column | No (move) | Validated (A) |
| V21 | HI1-04 / HI2-05 hero stat | One headline insight | best_won = count(champion AP rank = 1) = 4; average champion AP rank = 2.5 (v2) | Same as V18 | 2011–2025 | Editorial framing; 2010 excluded without saying why on the board (A: UNVERIFIED) | None | A caption sentence is enough | Caption | Validated (v2 figure) |
| V22 | HI2-10 all-time All-Play | Best franchise over time | Hard-coded from D: L.A. Looks .569 (1,251–947–2), CBP .562, C-Town Chivalry .559, Hawks .381; best season Sex Manther 2018 .937 | allplay_history.json (D) | 2011–2025 regular season | Keyed by **franchise slot**: CBP's slot changed owners 4 times, so it isn't one team's record | Bragging rights | A full 12-row table is better than a top-3 teaser | Records tab | Validated (D) |
| V23 | HI2-11 rivalries | H2H story | Bombers vs L.A. Looks bracket meetings 5–1 (3 finals); Pure Greatness vs C-Town: regular season 18–7, bracket 4–1 C-Town | h2h_history.json (D) | Regular-season pairs only 2012 and 2020–2025; playoffs 2010–2025 | Coverage gaps must travel with the card; "true rivalry" is an owner-tenure claim | Bragging rights | Cards are fine for features; the tab needs a pair picker + table | Rivalries tab | Validated (D) |
| V24 | HI2-12 comparing eras | Explain era splits | Hard-coded average points per team per week, 2011–2026 (D: points_for ÷ regular weeks); 2018 and 2022 highlighted; height = v ÷ 220 × 110 px | standings + live 2026 | 2011–2026 | 2026 is a partial season (weeks 1–14), unlabeled | How to read records | A chart works for a 16-point trend | Expandable on Records | Validated (D) |
| V25 | HI2-13 coverage matrix | Data trust | 6 topics × (2011–19, 2020–25, 2026) → Full / Partial / In MFL, not stored | D §1 (simplified) | 2011–2026 | Simplifies a 10-column matrix; chip overlaps text | Trust in History numbers | A table is right; it belongs in "About the data" | Expandable | Validated (D) |

**Visualizations that earn a default place:** V13 (score bug) and the V9 columns. V16 (still to play) qualifies once it adds a bench. Everything else is opt-in or belongs on another tab.

---

---

## Free Agent Auction and Rookie Draft (12 boards)

### A. Component disposition matrix

Two shared rows cover chrome that appears on all twelve boards. Every other row is one component on one board. IDs: `07-xx` to `12-xx` are original boards, `v03-xx` to `v08-xx` are revision 2.

Key for the yes/no columns: Y = yes, P = partly, N = no.

| ID | Board | Component | Type | Owner question it answers | Useful? | Actionable? | Understandable without explanation? | Belongs on this page? | Duplicated where? | Default / expandable / dedicated | Table better than chart? | Data reliability | Disposition | Target placement | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S-01 | All 12 | Global top bar with destination status chips ("Rookie Draft DONE", "FAA LIVE", "WK 15") | nav | Where am I, and is anything live? | Y | Y | Y | Y | — | Default | n/a | Computed by rule (calendar) | KEEP | Global nav | A status chip on the destination is a cheap, effective "live now" signal. |
| S-02 | All 12 | Phase strip "The UPS Year" (v1: full 10-step strip; v2: one line, collapsible) | nav / progress | Where are we in the league year? | P | N | Y | P | Home lifecycle strip; repeated on every board | v2 compact; collapsed off Home | n/a | Computed by rule. v1 states are inconsistent: 09 highlights "Contract deadline" on a December board; 10 highlights "Playoffs" | COLLAPSE | Home › lifecycle strip (default); other pages one collapsed line | Repeating the whole year on every event page is chrome; v2's compact form is the right default. |
| 07-01 | 07 FAA Prep | Event header (PREP chip, eyebrow, 40px uppercase title, diagonal stripe texture, "as of" line) | hero | Which auction, when, on what basis? | Y | N | Y | Y | Every event board | Default | n/a | Scheduled (calendar) | REFINE | FAA › Prep header | Keep the "contracts on file Dec 15" basis line; drop the stripe texture and shrink the title. |
| 07-02 | 07 FAA Prep | KPI "Your room $163K" | KPI tile | How much can I spend? | Y | P | Y | Y | FO Cap Plan; Home | Default | n/a | Computed by rule, **wrong**: counts taxi. Correct: $171K (A) | MERGE | FAA › Prep › Spending power ledger (v03-02) | Superseded by the v2 ledger, which shows the arithmetic. |
| 07-03 | 07 FAA Prep | KPI "Max bid today $156K" | KPI tile | What is the most I can bid on one player? | Y | Y | P ("room − $1K × 7") | Y | v03-01, v03-02 | Default | n/a | Computed by rule, **wrong**: $161K worker or $160K canon literal; decision pending | MERGE | FAA › Prep header, single hero number | The one number that belongs in the header, once the formula is ruled. |
| 07-04 | 07 FAA Prep | KPI "Roster gap 8" | KPI tile | How many players must I add? | Y | Y | Y | Y | v03-05 note | Default | n/a | Computed by rule, **wrong**: 11 (taxi excluded) | MERGE | FAA › Prep › Lineup needs row | Belongs beside positional needs, not in its own tile. |
| 07-05 | 07 FAA Prep | Sub-nav (Auction board · My plan · Nominations · Results · History · Rules) | nav | How do I reach the other auction views? | Y | Y | P ("My plan" vs "Auction board" off-season) | Y | **Missing on all three v2 FAA boards** | Default | n/a | — | REFINE | FAA tabs: Prep · Live room · Results · Comparables/history · Expired Rookie Auction · Rules | v2 removed FAA tabs entirely; restore them with the sitemap names. |
| 07-06 | 07 FAA Prep | Rules strip (5 bordered big-text tiles) | KPI tile ×5 | What are the auction rules? | Y | N | Y | P | v03-04; Rules page | Expandable | n/a | Canon (A Task 2: OK) | COLLAPSE | FAA › Prep › "Rules that bind you", collapsed; full text in Rules | Five big-number tiles holding rule text read as template filler; a short list does the job. |
| 07-07 | 07 FAA Prep | "Who could reach the auction" (top 22, by 2026 points, with contract Type) | table | Which players might be available, and who holds them? | Y | P | Y | Y | v03-06 | Default | n/a | Validated values, **wrong scope**: 5 Rookie-Draft contracts go to May's Expired Rookie Auction (ERA), not July (A §A3) | MERGE | FAA › Prep default (into v03-06) | v2 fixes the scope; carry over v1's Type column (a tagged player must enter the auction). |
| 07-08 | 07 FAA Prep | "What players cost last July" by position, plus "QBs took 40%" note | table | What will players cost? | Y | Y | Y | Y | v03-08; 09-04 | Default | Table is right | Validated, except Median is the lower-middle value (QB shows $5K; true $9K) | MERGE | FAA › Prep › Market prices (v03-08) | v2 corrects the median; keep the QB-share sentence as a one-line takeaway. |
| 07-09 | 07 FAA Prep | "2027 room by team" (12 horizontal bars) | bar chart | How much money do my rivals have? | Y | Y | Y | Y | v03-07 | Default | Sorted numbers carry it; bar optional | Computed by rule, **wrong**: taxi counted, order changes (A) | MERGE | FAA › Prep › Competing budgets (v03-07) | Superseded. |
| 08-01 | 08 FAA Live | Event header "Day 3 · 9 PM report" | hero | What's happening now? | Y | N | Y | Y | v04-01 | Default | n/a | Replay | REFINE | FAA › Live room header | "9 PM report" sounds like a newsletter rather than a live room; v2's header is closer. |
| 08-02 | 08 FAA Live | KPIs Won 29 · Leading 30 · Your money $116K | KPI tile ×3 | How far along is the auction; how exposed am I? | P | N | P ("Leading 30" is unclear) | Y | v04-01 | Default | n/a | Replay, **wrong**: 42 open lots, committed differs (A) | MERGE | FAA › Live room header (v04-01, trimmed) | Keep only my committed money and open-lot count. |
| 08-03 | 08 FAA Live | Sub-nav + "Nominate a player · 2 left today" button | nav / action | Can I nominate now, and how many are left? | Y | Y | Y | Y | **None in v2** (v2 shows only "2 of 2 used") | Default | n/a | Replay, **wrong**: 0 left that day (A) | KEEP | FAA › Live room header action, default | Nominating is mandatory and fined (canon §A2); v2 lost the action. |
| 08-04 | 08 FAA Live | "On the clock" (16 rows: high bid, leader, time to win, Bid) | table | What closes next, and where can I bid? | Y | Y | Y | Y | v04-05 | Default | n/a | Replay, **wrong**: 12 lots missing, 6 prices off (A) | MERGE | FAA › Live room › All open auctions (v04-05) | v2 shows all 42 lots with filters. |
| 08-05 | 08 FAA Live | "Money committed by team" (solid = won, striped = leading) | stacked bar chart | Who has money tied up? | P | P | P (striped legend) | Y | Nothing in v2 Live | Expandable | Table better: room left and max bid per team | Replay, **wrong** values (A) | REFINE | FAA › Live room › "Budgets now", expandable: room left and max legal bid per team | The owner question is "who can still outbid me?", and committed spend only hints at it. |
| 08-06 | 08 FAA Live | Bid panel (selected player: your high bid, time to win, proxy ceiling, raise input, "before you confirm" checklist) | panel / action | Should I raise my max on this player? | Y | Y | Y | Y | v04-06 | Default (on selection) | n/a | Replay; proxy ceiling not in the records | MERGE | FAA › Live room › Auction detail (v04-06) | Carry the confirm checklist (cap after bid, max bid, $260K floor) into v2's "Place bid". |
| 08-07 | 08 FAA Live | "Just won" (latest 6 sales) | list | What just sold, and for how much? | Y | P (price discovery) | Y | Y | **None in v2** | Expandable rail | n/a | Replay | KEEP | FAA › Live room › "Recently won", collapsible | A price signal during the auction; v2 dropped it. |
| 09-01 | 09 FAA Results | Event header FINAL | hero | — | Y | N | Y | Y | v05-01 | Default | n/a | Validated dates | REFINE | FAA › Results header | Same treatment as 07-01. |
| 09-02 | 09 FAA Results | KPIs Players 182 · Money $1,315K · You $189K | KPI tile ×3 | How big was the auction, and what did I spend? | P | N | Y | Y | v05-01; 09-07; v05-04 | Default | n/a | Validated (A Task 1) | MERGE | FAA › Results header (v05-01) | Two of three repeat the spend table. |
| 09-03 | 09 FAA Results | Sub-nav | nav | — | Y | Y | Y | Y | — | Default | n/a | — | REFINE | FAA tabs as 07-05 | — |
| 09-04 | 09 FAA Results | "Where the money went" (100% stacked bar by position + legend) | stacked bar chart | Which positions absorbed the money? | P | N | Y | P | 07-08 "QBs took 40%" | Expandable | One sentence plus a 9-row table is enough | Validated | MOVE | FAA › Comparables/history, expandable (multi-year) | A market pattern that helps the next Prep more than a results review. |
| 09-05 | 09 FAA Results | "The biggest buys" top 15 with Per $1K and position-colored mini bars | table + bars | Who were the big buys, and how did they score? | Y | N | P (bars imply a value grade) | Y | v05-02 | Default | Table yes; drop the bars | Validated prices and points; Per $1K is descriptive only | MERGE | FAA › Results › All acquisitions (v05-02) | The mini bars turn a descriptive ratio into a visual value ranking, which is not approved. |
| 09-06 | 09 FAA Results | "Your next step: contract lengths" (my wins + Front Office button) | panel / action | Which of my wins can I lengthen? | Y | Y | Y | N | FO Contract Actions | Default only during the Aug–Sept window | n/a | Scheduled; **stale** list: includes players since traded, dropped or converted (A) | MOVE | Front Office › Contract Actions (MYAC); Needs You item during the window | The action belongs where contracts are managed; Results links to it only while the window is open. |
| 09-07 | 09 FAA Results | "Spend by team" (12 bars, players won) | bar chart | Who spent the most? | P | N | Y | Y | v05-03 | Default rail | Fine as numbers with thin bars | Validated | MERGE | FAA › Results rail (v05-03) | — |
| 10-01 | 10 RD Pre | Event header with "nothing here guesses it from standings" (radial glow + grid texture) | hero | Which draft, when, and how is the order set? | Y | N | Y | Y | Every event board | Default | n/a | Scheduled; rule statement correct | REFINE | RD › Prep header | Keep the rule statement; drop the texture. |
| 10-02 | 10 RD Pre | KPI "Your picks 1" | KPI tile | How many picks do I have? | Y | N | Y | Y | 10-06 highlight, 10-09 row, 10-08 panel | Default | n/a | Validated (futureDraftPicks) | MERGE | RD › Prep › My picks list | The same fact appears four times on the page. |
| 10-03 | 10 RD Pre | KPI "Gride's seed TB 5" | KPI tile | Where might my pick land? | P | N | N (seed is not slot) | P | 10-08 | Expandable | n/a | **Unverified**: MFL's bracket export has seeds without franchises (A) | MERGE | RD › Prep › My picks › per-pick detail, after verification | Close to the "no slot from standings" rule; state it as a bracket fact only, inside the pick detail. |
| 10-04 | 10 RD Pre | KPI "Draft in 166 days" | KPI tile | When is the draft? | P | N | Y | Y | Phase strip; Calendar | Default (as text) | n/a | Scheduled (canon date) | REFINE | RD header subtitle | A date line, not a tile. |
| 10-05 | 10 RD Pre | Sub-nav (Draft board · My picks · Prospects · Results · History · Rules) | nav | — | Y | Y | Y | Y | v06-02, v08-02 (different sets) | Default | n/a | — | REFINE | RD tabs per sitemap, one set for every state | Three RD boards show three different tab sets. |
| 10-06 | 10 RD Pre | "Who owns every 2027 pick" (original team × Rounds 1–5, logo when traded, Holds) | table / grid | Who holds which pick, and which could I trade for? | Y | Y (trade target) | P (logos only; "own" is faint) | Y | 10-09; FO Draft Picks; Trade War Room | Dedicated tab, default Dec–May | Table is right | Validated ownership; seed row order unverified | KEEP | RD › Prep › Pick ownership tab (default Dec–May) | The authoritative ownership view; v2 has only a tab label for it. Add abbreviations next to logos. |
| 10-07 | 10 RD Pre | "What a first-round pick costs" (12-column chart, $15K → $5K) | column chart | What will my pick cost on the cap? | Y | N | Y | P | v06-03 salary per pick; Rules | Expandable | A one-line rule or table is better | Canon §A1 (validated) | COLLAPSE | RD › Rules (salary table); salary shown on each pick in My picks | A chart of a fixed linear schedule adds nothing over one line. |
| 10-08 | 10 RD Pre | "Your pick rides on Gride" (explanation + Toilet Bowl bracket and prospect board buttons) | panel | What does my pick depend on? | Y | P | Y | Y | 10-03 | Default (My picks) | n/a | Canon rule (Toilet Bowl winner = 1.01); seed unverified | REFINE | RD › Prep › My picks › per-pick detail | Good plain English; make it one line per pick and show no projected slot. |
| 10-09 | 10 RD Pre | "Pick holders" (segmented bars, firsts colored) | bar chart | Who has the most draft capital? | P | P | P | Y | 10-06 Holds column | Expandable | Table better | Validated counts | MERGE | RD › Prep › Pick ownership › "Holds · firsts" columns | Repeats the grid's Holds column as a second graphic. |
| 10-10 | 10 RD Pre | "Every 1.01 in UPS" (2012–2025: player, 3-yr points, years, rank in class) | table | How good has the top pick been? | P | N | P ("rank in class") | N | Past drafts | Dedicated / expandable | Table is right | Partly validated (3 of 14 rows, A); 3-yr points cross scoring eras | MOVE | RD › Past drafts › Slot history (also League › History › Drafts) | Valuable history, but not prep; cross-era totals need the same caveat v08-04 uses. |
| 11-01 | 11 RD Live | Event header "Round 1 · Pick 10" | hero | Which pick is on the clock? | Y | N | Y | Y | v07-02 | Default | n/a | Replay (validated) | MERGE | RD › Live room › On-the-clock banner (v07-02) | v2's banner adds team and time left. |
| 11-02 | 11 RD Live | KPIs Picks made 9/72 · Your next 2.06 · Last pick 7 min | KPI tile ×3 | How far along, and when am I up? | P | N | P | Y | Board; v07-03 strip | Default | n/a | Replay; "7 min" is 7.6 (A) | MERGE | RD › Live room: "Your next pick 2.06 · 8 picks away" only | "Last pick took 7 min" is trivia. |
| 11-03 | 11 RD Live | Sub-nav | nav | — | Y | Y | Y | Y | — | Default | n/a | — | REFINE | RD tabs (10-05) | v2 Live has no tabs at all. |
| 11-04 | 11 RD Live | Draft board, Rounds 1–3 (position stripe, ON THE CLOCK tile, my picks outlined) | grid | What has been taken, and where am I? | Y | N | Y | Y | v07-04 | Default | Grid is right | Replay (validated) | MERGE | RD › Live room › Full board (v07-04) | v2 shows all six rounds and "board only". |
| 11-05 | 11 RD Live | Best available (consensus rank, NFL draft, age, Queue) | table / action | Who should I take? | Y | Y | Y | Y | v07-05; v06-06 | Default | n/a | Outside opinion; aggregation unvalidated (B) | MERGE | RD › Live room › Best available (v07-05) | Same component; v2 version carries forward. |
| 11-06 | 11 RD Live | Latest picks (5, with times) | list | What just happened? | P | N | Y | Y | Board | Expandable | n/a | Replay (validated) | COLLAPSE | RD › Live room rail, collapsed | The board already shows each pick; the times are the only new information. |
| 11-07 | 11 RD Live | "Picking for you" (text panel) | panel | What happens if I miss my clock? | P | N | Y | P | v06-04 / v07-06 queue note; Rules | Expandable | n/a | — | MERGE | RD › Live room › Your queue (one-line note) | A text-only panel with internal language ("Mobile 2.0"). |
| 12-01 | 12 RD Post | Event header FINAL | hero | — | Y | N | Y | Y | v08-01 | Default | n/a | Validated | REFINE | RD › Results header | — |
| 12-02 | 12 RD Post | KPIs Picks 72 · Top rookie 187 · Your class 377 | KPI tile ×3 | How did the class, and my picks, do? | P | N | Y | Y | 12-05 row 1; 12-07 my row | Default | n/a | Validated | MERGE | RD › Results header: "Your class 377 pts · 5 picks" only | "72 picks" is a constant; "Top rookie" is row 1 of the table. |
| 12-03 | 12 RD Post | Sub-nav | nav | — | Y | Y | Y | Y | — | Default | n/a | — | REFINE | RD tabs (10-05) | — |
| 12-04 | 12 RD Post | "Every pick, by rookie-season points" (72 columns, position colors, gold outline on mine) | column chart | Where in the draft did value come from? | P | N | N (no axis; IDP and offense mixed) | Y | v08-03 table | Expandable | Table plus round summary is better | Validated points | COLLAPSE | RD › Results › expandable "All picks as a chart", under the full table | The pattern is interesting, but there's no axis, IDP and offensive scoring scales mix, and the gold outlines are hard to see. |
| 12-05 | 12 RD Post | "Best rookie seasons" top 12 (pick, team, points, salary) | table | Who hit? | Y | N | Y | Y | v08-03 | Default | Table | Validated | MERGE | RD › Results › All picks table, sorted by points | One sortable 72-row table replaces the top 12 and the Rounds 1–2 list. |
| 12-06 | 12 RD Post | "Your 2026 picks" (5, with points) | list | How did my picks do? | Y | N | Y | Y | **None in v2** | Default | n/a | Validated | KEEP | RD › Results › "Mine" filter (default on) or rail | v2 dropped the owner's own picks. |
| 12-07 | 12 RD Post | "Class points by team" (12 bars, pick count) | bar chart | Which team drafted best? | P | N | P (not normalized for pick count) | Y | **None in v2** | Expandable | Table better | Validated sums | COLLAPSE | RD › Results › expandable "By team" | Sums mix IDP with offense and reward having more picks (Gride 10 picks); reads as an unapproved draft grade. |
| v03-01 | 03 FAA Prep v2 | Room header + KPIs (Your room $171K · Max legal bid $161K · Players to add 11) | hero + KPI | What can I spend, and how many must I add? | Y | Y | Y | Y | v03-02 ledger; v03-05 note | Default | n/a | Computed by rule (A-corrected); $160K vs $161K decision pending | REFINE | FAA › Prep header: max legal bid only, with "how it's worked out" | All three numbers repeat in the ledger and the needs note on the same screen. |
| v03-02 | 03 FAA Prep v2 | "Spending power" ledger (cap − signed − taxi note − reserve = max legal bid) + DECISION chip + "not yet counted" | panel (calculation) | How is my max bid worked out? | Y | Y | Y | Y | v03-01 | Default rail | A ledger is right | Computed by rule over validated inputs; excludes 2027 ledger charges and R1 rookie (stated) | KEEP | FAA › Prep rail, default | The best component on these boards: it shows the arithmetic and the exclusions. Move the DECISION text to the decision record. |
| v03-03 | 03 FAA Prep v2 | "Your shortlist" (starred players, Remove) | list / action | Who am I targeting? | Y | Y | Y | Y | Players › Shortlists | Default rail | n/a | User data | REFINE | One shortlist (Players › Shortlists) shown here filtered to auction-eligible players | Don't build a second, auction-only shortlist system. |
| v03-04 | 03 FAA Prep v2 | "Rules that bind you" (5 bullets) | list | Which rules constrain me? | Y | N | Y | Y | Rules page; 07-06 | Expandable | n/a | Canon, but drops "until you can field a legal lineup" and the hard maximum of 2 (§A2) | REFINE | FAA › Prep rail, collapsed | Fix the copy: nominations are required only until the roster is legal, and a third nomination is blocked. |
| v03-05 | 03 FAA Prep v2 | "Lineup needs for 2027" (9 position tiles: ✓ or −n, "start 1–2") | badge tiles | Which positions must I buy? | Y | Y | Y | Y | v03-01 "11" | Default | One line of chips is better | Computed by rule (canon §B4); gaps are hand-entered in the mock | REFINE | FAA › Prep default: "Short for a legal lineup: P 1 · LB 1 · DB 2 · 11 players to reach 27" | Nine tiles, six of them checkmarks, spend space on non-needs. |
| v03-06 | 03 FAA Prep v2 | "Who could reach the auction" (position pills, star, scrolling table) | table / action | Who will be available? | Y | Y | Y | Y | Players browse | Default | n/a | Validated; ERA rookies correctly excluded | REFINE | FAA › Prep default | Restore contract Type ("Tagged 2026 → must enter"). Render every row (the code caps each filter at 18). Add age. |
| v03-07 | 03 FAA Prep v2 | "Competing budgets · 2027 room" (grey = signed, color = room, red = over) | stacked bar chart | Who can outspend me? | Y | Y | P (legend in footnote) | Y | League › Franchises; FO Cap Plan (own team) | Default, lower | Numbers first; bar optional | Computed by rule (A-corrected); excludes ledger charges and rookies | REFINE | FAA › Prep default; same data drives Live "Budgets now" | Useful. Lead with the number, add each team's max legal bid and open spots, and drop the two-tone fill. |
| v03-08 | 03 FAA Prep v2 | "What players cost in 2026" (won, median, top-5 avg, top, $10K+) | table | What should I expect to pay by position? | Y | Y | Y | Y | Comparables/history | Default (Prep) | Table is right | Validated; descriptive; median corrected | KEEP | FAA › Prep › Market prices; multi-year in Comparables/history | Make the decimals consistent ($63.8K next to $9K). |
| v04-01 | 04 FAA Live v2 | Room header + 5 KPIs (Open now 42 · You lead 3 · $98K · You won 3 · $66K · Committed $164K · Nominations 2 of 2) | hero + KPI | Where do I stand right now? | Y | P | Y | Y | v04-02, v04-03, v04-04 | Default | n/a | Replay from MFL bid records (A-corrected, not re-checked) | REFINE | Live header: Max legal bid now · Nominations left today + Nominate button · Committed | Five tiles repeat the rails; the action-driving numbers are max bid and nominations left. |
| v04-02 | 04 FAA Live v2 | "You lead" list | list | Where am I winning? | Y | P | Y | Y | Table "Mine" filter + Leading chips; header | Default rail | n/a | Replay | MERGE | Live room rail "My auctions" (Outbid first, then Leading) | Same rows as the Mine filter. |
| v04-03 | 04 FAA Live v2 | "Outbid" list (your high, leader, time left) | list (alert) | Where must I act? | Y | Y | Y | Y | Table chips | Default, top of rail | n/a | Replay | KEEP | Live room rail top; also Needs You | The highest-value alert in the room. |
| v04-04 | 04 FAA Live v2 | "Spending power · at this moment" ledger (max legal bid "—", NOT AVAILABLE) | panel (calculation) | How much can I bid now? | Y | Y | Y | Y | v04-01 | Default rail | Ledger | Not available in the replay; computable live by the worker formula (A Task 2) | KEEP | Live room rail | In production this holds the most important number; the design should show it filled in. |
| v04-05 | 04 FAA Live v2 | "All open auctions" (Closing in 6 h / All / Mine; time left colored; Leading/Outbid chips; Bid $nK) | table / action | What's open, what's closing, where should I bid? | Y | Y | Y | Y | — | Default | n/a | Replay | KEEP | Live room default | The core of the room. Add position filter and search. |
| v04-06 | 04 FAA Live v2 | "Auction detail" (high bid, leader, closes-in tiles; max bid input + Place bid; bid history; 2025 season line) | panel / action | Should I bid on this player, and how much? | Y | Y | Y | Y | — | Default (on selection) | n/a | Replay; 2025 line from `player_points_history.json` | REFINE | Live room right rail | Add the v1 confirm checklist (cap after bid, floor on track, roster reserve). |
| v05-01 | 05 FAA Results v2 | Header + 4 KPIs (Players won 182 · Total $1,315K · Your spend $189K · Top price $88K) | hero + KPI | How big was it, and what did I spend? | P | N | Y | Y | v05-03, v05-04, table row 1 | Default | n/a | Validated | REFINE | FAA › Results header: total and your spend only | "Your spend $189K" appears four times on this board; "Top price" is row 1. |
| v05-02 | 05 FAA Results v2 | "All acquisitions" (13 team pills, 10 position pills, 3 sort pills; price, date, points, Pts/$1K, Now on) | table | How did every acquisition turn out? | Y | P | Y | Y | — | Default | Table | Validated prices and points; Pts/$1K descriptive only | REFINE | FAA › Results default | Replace 26 pills with Team/Position selects and a "Mine" toggle. Add current contract (years, salary after MYAC). |
| v05-03 | 05 FAA Results v2 | "Spend by team" (FAA only) + ERA note | bar chart | Who spent the most? | P | N | Y | Y | v05-01; v05-04 | Default rail | Fine as numbers with thin bars | Validated | KEEP | FAA › Results rail | The ERA note explains the $189K vs $198K gap honestly. |
| v05-04 | 05 FAA Results v2 | "Real Deal Creel · 2026 auction" ledger (FAA 19 · $189K; ERA 5 · $9K; still on roster 7 of 19; both $198K) | panel | What did I spend across both auctions, and what's left of it? | Y | N | Y | Y | v05-01; v05-03 | Default rail | Ledger | Validated (A Task 1) | KEEP | FAA › Results rail | "Still on your roster 7 of 19" is a real evaluation fact. |
| v06-01 | 06 RD Pre v2 | HQ header + KPIs (Your picks 5 · Rookie salaries $24K · Prospects 258) | hero + KPI | What do I hold and what will it cost? | Y | P | Y | Y | v06-03 | Default | n/a | Canon salaries; replay of May 23 | REFINE | RD › Prep header: salaries total only | "258 prospects" is a count of the database, not an owner fact. |
| v06-02 | 06 RD Pre v2 | Sub-nav (Scouting board · My picks · Pick ownership · Simulate · History · Rules) | nav | — | Y | Y | Y | Y | v08-02 (different set); v07 none | Default | n/a | — | KEEP | RD tabs; use this set in every state | Best of the three sets; matches the sitemap. |
| v06-03 | 06 RD Pre v2 | "Your picks" (slot, contract note, salary) | list | What do my picks cost and allow? | Y | Y | Y | Y | v06-01 | Default rail | n/a | Canon §A1 (validated) | KEEP | RD › Prep rail | Compact and clear; absorbs 10-07 and 10-08. |
| v06-04 | 06 RD Pre v2 | "Your queue" (ordered; Remove; autopick note) | list / action | Who will be picked for me? | Y | Y | Y | Y | v07-06 | Default rail | n/a | User data | KEEP | RD › Prep and Live rails (same queue) | — |
| v06-05 | 06 RD Pre v2 | "Round 6" (IDP only; pick not tradeable; random order; taxi-eligible) | list | What's special about Round 6? | P | N | Y | P | Rules; v06-03 note | Expandable | n/a | Canon §A1 (IDP only from 2025; taxi-eligible ratified 2026-07-17) | COLLAPSE | RD › Rules; tooltip on any 6.xx pick | Static rule text shouldn't sit in a default rail card. |
| v06-06 | 06 RD Pre v2 | "Scouting board" (Cons., Range, NFL draft, age, size, college, + Queue; position pills) | table / action | Who are the prospects, and how are they rated? | Y | Y | P ("Cons." and "Range" are jargon) | Y | Players browse (rookies); v07-05 | Default | n/a | Outside opinion; consensus aggregation unvalidated (B); source count computed but hidden | REFINE | RD › Prep › Scouting board default | Show the number of sources (IDP ranks often rest on one), spell out the headers, and fix the ", 225" size format and missing ages. |
| v06-07 | 06 RD Pre v2 | "What 1.07 has produced" (2013–2023: player, games, 3-yr points; median 568) | table | What does my slot usually yield? | P | N | Y | P | 10-10; Past drafts | Expandable | Table | History file (unvalidated for these years); crosses scoring eras | MOVE | RD › Prep › My picks › per-pick "Slot history", expandable | Mixes the scoring eras that v08-04 says are not comparable. |
| v06-08 | 06 RD Pre v2 | "Everything in today's Draft Hub" (13-row migration inventory with status chips) | table | (Keith's design question, not an owner's) | P (for Keith) | N | Y | N | Decision record | Dedicated, internal | Table | Decision status | MOVE | Gate 1B decision record / Commissioner workspace | Migration bookkeeping on an owner page. |
| v07-01 | 07 RD Live v2 | HQ header + KPIs (9 of 72 · Your next 2.06 · 8 picks away · Your picks left 3) | hero + KPI | How far along, and when am I up? | P | N | Y | Y | v07-03 strip; board | Default | n/a | Replay (validated) | REFINE | Live header: title only | The strip directly below answers "when am I up" better. |
| v07-02 | 07 RD Live v2 | On-the-clock banner (team, progress bar of 25:00, countdown 20:43) | hero / progress bar | Who's picking, and how long is left? | Y | N | P ("MFL setting (MFL's own timer is off)") | Y | v07-03 | Default | Progress bar is right | Replay; limit is the league setting | KEEP | RD › Live room top | The right use of a big number and a progress bar. Plain copy: "25-minute pick clock". |
| v07-03 | 07 RD Live v2 | Upcoming picks strip (next 10 slots, NOW / YOU) | list | When am I up, and who picks before me? | Y | N | Y | Y | v07-01; board | Default | n/a | Replay | KEEP | RD › Live room under the clock | Replaces the header KPI. |
| v07-04 | 07 RD Live v2 | Full board, 6 rounds (last name, position, "Board only ⤢") | grid | What is the draft state? | Y | N | P (last names only) | Y | — | Default | Grid | Replay (validated) | KEEP | RD › Live room default | Add full name on hover/tap. |
| v07-05 | 07 RD Live v2 | Best available (Cons., NFL draft, age, Queue) | table / action | Who should I take? | Y | Y | Y | Y | v06-06 | Default | n/a | Outside opinion | REFINE | RD › Live room default | Add the Prep board's position filter and range/source columns; show my position needs. |
| v07-06 | 07 RD Live v2 | "Your queue" (example) | list / action | Who will be picked for me? | Y | Y | Y | Y | v06-04 | Default rail | n/a | Example data | KEEP | RD › Live room rail | — |
| v07-07 | 07 RD Live v2 | Actions (Draft a player · disabled; Propose a pick trade; Message the league) | action | What can I do right now? | Y | Y | Y | Y | Trade War Room | Default rail | n/a | — | REFINE | RD › Live room rail | Draft and pick trade are right. Define "Message the league" (Discord? MFL message board?) before it appears. |
| v07-08 | 07 RD Live v2 | Latest picks (4, with times) | list | What just happened? | P | N | Y | Y | Board | Expandable | n/a | Replay | COLLAPSE | RD › Live room rail, collapsed | Same as 11-06. |
| v08-01 | 08 RD Post v2 | HQ header + KPIs (Picks 72 · Played 66 · Top rookie 187) + "no hit or bust grades" note | hero + KPI | How did the class do? | P | N | P ("Played" = scored at least once?) | Y | v08-03 | Default | n/a | Validated points; "played" definition unverified | REFINE | RD › Results header: "Your class: pts · picks" | Keep the honest "no grades" line; replace the constants with the owner's own result. |
| v08-02 | 08 RD Post v2 | Sub-nav (Draft board · My picks · Results · History · Rules) | nav | — | Y | Y | Y | Y | v06-02 (different set) | Default | n/a | — | REFINE | Same tab set as v06-02 | Inconsistent tab sets across states. |
| v08-03 | 08 RD Post v2 | "Rounds 1–2 · what each pick has done" (pick, team, salary, games, points, per game, rank at position) | table | How did each pick do? | Y | N | Y | Y | — | Default | Table | Validated points; "games" = weeks with any UPS score (definition unverified) | REFINE | RD › Results default: all 72 picks, round filter, Mine on by default | Stopping at Round 2 hides late-round hits (4.08 David Bailey, 153 pts) and the owner's later picks. |
| v08-04 | 08 RD Post v2 | "Against recent classes" (median rookie-year PPG by round, 2023–2026, "played/drafted") | table (comparison) | Is this class better or worse than usual? | P | N | P | P | Past drafts | Expandable | Table is right | Computed. 2026 uses weekly scores through Week 14; 2023–25 use the history file's `ppg_y1`; not validated | COLLAPSE | RD › Results, expandable; or Past drafts | Interesting context, not an owner action; check the method before showing it by default. |

#### Disposition counts (87 rows)

| Disposition | Count | Where |
|---|---|---|
| KEEP | 19 | Spending-power ledgers, outbid alert, live auctions table, pick ownership grid, queues, on-the-clock banner and strip, full board, price table, my-picks lists, ERA-aware result ledgers |
| REFINE | 31 | Headers, sub-navs, KPI sets, candidate table, budgets, scouting board, results tables, actions |
| MERGE | 23 | v1 components superseded by v2 versions; duplicate KPIs; pick holders into the grid |
| MOVE | 5 | Contract-lengths step → Front Office; position spend → Comparables/history; 1.01 history → Past drafts; slot history → per-pick detail; Draft Hub migration inventory → decision record |
| COLLAPSE | 9 | Phase strip off Home; rules tiles; salary chart; latest picks ×2; Round 6 card; 72-bar chart; class points by team; recent-class comparison |
| REMOVE | 0 | No real capability needs to go; everything moves, merges or collapses |

---

### B. Visualization audit

Each entry lists: **purpose**, **metric**, **source**, **coverage**, **limitations**, **decision it supports**, **visualization vs table**, **default visible?** and **validated/approved?**

1. **2027 room by team (07-09) / Competing budgets (v03-07)**
   - Purpose: see which rivals can outspend you.
   - Metric: `room = $300K − Σ 2027 salaries on file` (v1 included taxi, which was wrong; v2 excludes taxi). v2 stacks grey = signed and color = room; red = negative.
   - Source: MFL rosters/salaries, 2026-12-15.
   - Coverage: 12 teams, 2027 contracts only.
   - Limitations: excludes 2027 ledger charges (in-season cut penalties, nomination fines), 2027 rookies, tags and extensions. These change room by tens of thousands before July. Negative room is legal before the auction.
   - Decision: how aggressive to be on top players; who will bid them up.
   - Viz vs table: a sorted list of numbers does the work; a thin single-color bar helps you scan, but the two-tone stack needs a footnote legend. Better: number + "open spots" + max legal bid per team.
   - Default: yes (Prep, lower section).
   - Validated? Computed by rule; v2 figures A-corrected, not re-checked here.

2. **Money committed by team (08-05)**
   - Purpose: who has money tied up mid-auction.
   - Metric: won $ (solid) + currently-leading $ (striped), divided by 1,500 for width.
   - Source: replay of MFL auction records at Jul 27 9 PM.
   - Coverage: 12 teams.
   - Limitations: values wrong in v1 (12 lots missing). Committed spend is not the same as ability to bid; room and roster reserve decide that.
   - Decision: whom to fear on a nomination.
   - Viz vs table: the stripe encoding is hard to read; a table of "room left · max legal bid · open spots" answers the real question.
   - Default: no (expandable).
   - Validated? No; v2 dropped it.

3. **Where the money went (09-04)**
   - Purpose: market share by position.
   - Metric: Σ winning bids by position ÷ total ($1,315K).
   - Source: MFL `auctionResults`, Jul 25–Aug 3, 2026.
   - Coverage: 182 FAA wins (ERA excluded).
   - Limitations: one season only; K/P/DB segments too thin to label.
   - Decision: planning budget split for the next auction.
   - Viz vs table: one sentence ("QBs took 40%") plus the 9-row table is enough. A single 100% bar is acceptable in Comparables/history if it shows several seasons side by side.
   - Default: no.
   - Validated? Yes (A).

4. **Per $1K mini bars (09-05) and Pts/$1K column (v05-02)**
   - Purpose: describe points returned per $1K spent.
   - Metric: `2026 UPS points through Week 14 ÷ (winning bid / 1000)`; v1 bar width = per/15, capped at 100%, colored by position.
   - Source: auctionResults + YTD scores.
   - Coverage: v1 top 15; v2 all 182.
   - Limitations: Week 14 cutoff. Ignores games missed, roster status (bench vs started), contract length, MYAC changes and positional scoring scales (a $1K kicker looks efficient). Approved as **descriptive only**.
   - Decision: none directly. It's for reflection, not valuation.
   - Viz vs table: the bar makes it look like a value grade. Keep the number in a sortable column with its tooltip; no bar.
   - Default: column yes; bar no.
   - Approved? Descriptive only; no valuation approved.

5. **Spend by team (09-07, v05-03)**
   - Purpose: who spent most.
   - Metric: Σ FAA winning bids; players won.
   - Source: auctionResults.
   - Coverage: 12 teams, FAA only (v2 notes ERA separately).
   - Limitations: none material; v2's ERA note is correct (A Task 1).
   - Decision: none; context.
   - Viz vs table: thin bars are fine; numbers are primary.
   - Default: rail, yes.
   - Validated? Yes.

6. **First-round salary chart (10-07)**
   - Purpose: show rookie cost by slot.
   - Metric: canon schedule $15K (1.01) down $1K per slot to $6K (1.10), $5K (1.11–1.12).
   - Source: canon §A1.
   - Coverage: Round 1 only.
   - Limitations: none; it is a fixed rule.
   - Decision: cap planning for a pick.
   - Viz vs table: a chart of a linear rule adds nothing; show the salary on each pick (v06-03) and the table in Rules.
   - Default: no.
   - Validated? Canon (yes).

7. **Pick holders (10-09)**
   - Purpose: who holds the most 2027 picks.
   - Metric: count of picks held; Round 1 picks colored.
   - Source: MFL `futureDraftPicks`.
   - Coverage: Rounds 1–5 (Round 6 not tradeable).
   - Limitations: counts treat a 5th-rounder like a 1st. Slot values are unknown until the season ends, and must not be inferred from standings.
   - Decision: finding a trade partner with surplus picks.
   - Viz vs table: two columns ("Holds", "Firsts") on the ownership grid say the same thing.
   - Default: no.
   - Validated? Yes (A).

8. **Pick ownership grid (10-06)**
   - Purpose: who owns each original team's pick, by round.
   - Metric: holder per (original team, round).
   - Source: futureDraftPicks.
   - Coverage: 2027, Rounds 1–5.
   - Limitations: row order uses Toilet Bowl/Championship seeds, and the seed-to-franchise mapping is unverified (A). Logos alone are hard to read; "own" is faint.
   - Decision: pick trades; knowing whose result your pick depends on.
   - Viz vs table: it is a table; keep it.
   - Default: yes in Dec–May.
   - Validated? Ownership yes; seeds unverified.

9. **Draft boards (11-04, v07-04) and upcoming strip (v07-03)**
   - Purpose: draft state at a glance.
   - Metric: none (each cell: pick, team, player, position stripe).
   - Source: MFL `draftResults` timestamps (replay).
   - Coverage: v1 Rounds 1–3; v2 all 6.
   - Limitations: v2 cells show last names only.
   - Decision: what's gone; when I'm up.
   - Viz vs table: the grid is the standard draft-room form and beats a list.
   - Default: yes.
   - Validated? Yes (A).

10. **Pick clock progress bar (v07-02)**
    - Purpose: time left for the team on the clock.
    - Metric: elapsed ÷ 25:00 limit; countdown = limit − elapsed.
    - Source: league setting; replay timestamps.
    - Coverage: current pick.
    - Limitations: copy mentions MFL's own timer being off, which owners don't need.
    - Decision: whether to have my queue ready / when to watch.
    - Viz vs table: a progress bar is the right form for elapsed time.
    - Default: yes.
    - Validated? Replay values follow from validated timestamps.

11. **Every pick by rookie-season points (12-04)**
    - Purpose: where value came from across 72 picks.
    - Metric: 2026 UPS points through Week 14 per pick, bar height = points ÷ max.
    - Source: draftResults + YTD scores.
    - Coverage: 2026 class.
    - Limitations:
      - No y-axis or values; you have to hover to read a bar.
      - Rounds 4–6 are mostly IDP, whose scoring scale differs from offense, so late-round purple bars look as productive as first-rounders.
      - The gold outline marking my picks is barely visible.
      - Points include weeks on other teams' rosters.
    - Decision: none; it's an evaluation of the class.
    - Viz vs table: a sortable table with a round filter, plus per-round medians, answers more precisely. The chart is a fine optional view.
    - Default: no (expandable).
    - Validated? Points yes (A).

12. **Class points by team (12-07)**
    - Purpose: which team's picks produced most.
    - Metric: Σ 2026 points of each team's draftees; pick count shown.
    - Source: as 11.
    - Coverage: 12 teams.
    - Limitations: not normalized for pick count or pick position; mixes IDP and offense. It reads as a draft grade, and draft ratings are unapproved.
    - Decision: none.
    - Viz vs table: table, with points per pick, collapsed.
    - Default: no.
    - Validated? Sums yes; any "grade" reading is unapproved.

13. **Against recent classes (v08-04)**
    - Purpose: is the 2026 class tracking above or below past classes?
    - Metric: median rookie-year points per game played, by round. Small figure = players with any score ÷ drafted.
    - Sources: 2026 from weekly scores (`fx_core.ws`, weeks with a non-null score, through Week 14); 2023–2025 from `rookie_draft_history.json` field `ppg_y1`.
    - Coverage: 2023–2026, 6 rounds.
    - Limitations:
      - Two different definitions of "games" and "played". A non-null week may be a 0.0 score, so "scored at least once" may be overstated.
      - 2026 is partial-season.
      - Round mix is not position-controlled.
      - Medians over about 12 players are unstable.
      - The note that scoring levels "jumped in 2018 and 2022" is not checked here.
    - Decision: none; context.
    - Viz vs table: a table is right.
    - Default: no.
    - Validated? No.

14. **Slot history: Every 1.01 (10-10) and What 1.07 has produced (v06-07)**
    - Purpose: what a slot historically returns.
    - Metric: UPS points in first 3 seasons; games; v2 median over 11 drafts (568).
    - Source: `rookie_draft_history.json`.
    - Coverage: 1.01 2012–2025; 1.07 2013–2023.
    - Limitations:
      - Crosses the 2018 and 2022 scoring changes and the pre-2018 roster structure (canon notes different roster math pre-2018).
      - Small n (11–14); a median hides a 95-to-888 spread.
      - "Rank in class" is undefined on the board.
      - Only 3 of 14 1.01 rows were validated.
    - Decision: how much to value a slot in a pick trade.
    - Viz vs table: table is right.
    - Default: no (per-pick expandable / Past drafts).
    - Validated? Partly. Hit/bust tiers are correctly left out.

15. **Consensus rank and range (v06-06, v07-05, 11-05)**
    - Purpose: outside opinion on prospect order.
    - Metric: consensus = `rookie_adp_rank` (median across available sources); range = min–max of up to 5 sources (FantasyCalc, KTC, Sleeper, FantasyPros, DynastyProcess superflex).
    - Source: `rookie_prospects_2026.json`, May 11, 2026.
    - Coverage: 258 prospects.
    - Limitations:
      - v1 says "median of six public rankings", while the v2 range uses five sources, so the source sets don't match.
      - The source count (`nsrc`) is computed but not shown. IDP players show a single value (e.g., Sonny Styles "15"), meaning one source.
      - The caveat "Superflex sources rank QBs higher" reads as a warning, but UPS starts a SuperFlex (canon §B4), so superflex is the right format.
      - Aggregation unvalidated (B).
    - Decision: queue order; who to take.
    - Viz vs table: table.
    - Default: yes, labeled outside opinion.
    - Approved? Outside opinion only; not a UPS value. Consistent with the ruling that owners see ADP, not valuation tools.

16. **Rank at position and per game (v08-03)**
    - Purpose: compare rookies within position.
    - Metric: rank by 2026 points among 2026 draftees at the same position; points ÷ weeks with a score.
    - Source: draftResults + weekly scores.
    - Coverage: shown for Rounds 1–2 only.
    - Limitations: "games" definition as in 13; rank is by total, not per game.
    - Decision: none; evaluation.
    - Viz vs table: table.
    - Default: yes.
    - Validated? Points yes; games definition unverified.

17. **Price-by-position tables (07-08, v03-08)**
    - Purpose: expected cost by position.
    - Metric: won count, median (v2 true median), top-5 average, top, count ≥ $10K.
    - Source: auctionResults 2026.
    - Coverage: 182 FAA wins.
    - Limitations: one season; price is not value (stated).
    - Decision: budgeting by position.
    - Viz vs table: table.
    - Default: yes (Prep).
    - Validated? Yes (v1 median error fixed in v2).

18. **Spending-power ledgers (v03-02, v04-04) and max-bid KPI (07-03, v03-01)**
    - Purpose: show the maximum legal bid and how it is derived.
    - Metric: `max = (cap − signed 2027 salaries, taxi excluded) − $1K × max(27 − (roster + 1), lineup deficit)` (worker). Canon literal reserves one more spot ($160K vs $161K).
    - Source: rosters; worker formula (A Task 2).
    - Coverage: own team.
    - Limitations: excludes 2027 ledger charges (unknown; not read from D1), the R1 rookie, tags and extensions. The live version also subtracts the money you're currently leading with.
    - Decision: every bid.
    - Viz vs table: a ledger beats both chart and single number because it shows the work.
    - Default: yes.
    - Validated? Computed by rule; the formula choice is an open decision.

19. **Lineup needs tiles (v03-05)**
    - Purpose: positional gaps for a legal lineup.
    - Metric: required starters per canon §B4 vs signed players (taxi excluded).
    - Source: canon + rosters; the mock hard-codes the gaps.
    - Coverage: own team.
    - Limitations: real min/max per position depends on flex choices; the gaps need computing live.
    - Decision: which positions to target.
    - Viz vs table: one line of "short" chips beats nine tiles.
    - Default: yes.
    - Validated? Rule yes; values hand-entered.

20. **Time-left coloring (08-04, v04-05)**
    - Purpose: urgency.
    - Metric: lot closes 24 h after the high bidder last changed. Colors: red < 1 h (v2) / < 3 h (v1); gold < 6 h.
    - Source: replay.
    - Limitations: thresholds differ between versions.
    - Decision: which lot to act on first.
    - Viz vs table: inline color in a table is right.
    - Default: yes.
    - Validated? v2 A-corrected.

---

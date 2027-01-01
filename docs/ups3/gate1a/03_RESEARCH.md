# 03 · Competitive and analytics research

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

## Method and evidence labels

| Label | Meaning |
|---|---|
| **DIRECT** | We loaded the public page ourselves on 2026-12-15 (no login, optional cookies declined), or used the product directly. Desktop captures at 1440 px and phone captures at 390 px are kept privately. |
| **SECONDARY** | Official docs, developer blogs, press reviews, community guides or search snippets, read but not used. Each finding names its source in the private research notes. |
| **PRIOR** | The two rejected Gate 1 teardowns (ESPN, Yahoo, CBS desktop with Keith's sign-in; Sleeper docs). Kept as evidence, not direction. |

**Access limits respected:**
- **Never fetched:** Pro Football Reference, Sports Reference, Stathead and FBref (their terms forbid AI access).
- **Blocked, not worked around:** Spotrac desktop (CloudFront), the Sports Interactive manual and several review sites.
- **Fantrax** and **Dynasty Daddy** render only with JavaScript; their findings rely on public pages, vendor marketing and the public sitemap.
- **NFL.com Fantasy** moved its leagues to ESPN in 2026.

## Coverage

| Group | Products | Evidence |
|---|---|---|
| Fantasy platforms | ESPN, Yahoo, CBS, Sleeper, Fantrax, NFL.com (migrated) | PRIOR + SECONDARY; Fantrax one DIRECT rules page |
| Dynasty and valuation | KeepTradeCut, Dynasty Daddy, DynastyProcess, Dynasty Nerds, **League Tycoon** (the only contract + salary-cap dynasty product found) | KTC DIRECT; others mostly SECONDARY |
| Fantasy research | FantasyPros, RotoWire, PFF, PlayerProfiler | FantasyPros DIRECT (leaders); others SECONDARY |
| Cap and contract | Over the Cap, Spotrac | DIRECT (Spotrac desktop blocked; mobile loaded) |
| Sports analytics | NFL Next Gen Stats, ESPN NFL stats, NFL.com stats, Baseball Savant, NBA.com stats | DIRECT |
| Events | NFL.com draft tracker and playoff picture, ESPN draft and Playoff Machine | DIRECT + SECONDARY |
| Management games | **Football Manager** (FM24 → FM27), **Madden Franchise** (24 → 27), Out of the Park Baseball; NeonSportz (Madden league tooling) | SECONDARY (official feature pages, reviews, community) |

---

## 1. What we learned, by owner question

### "What do I need to do now?" (home)

**Football Manager (SECONDARY).**
- FM26 merged the inbox and home into one "Portal", because its own data showed players lived in the inbox.
- FM26's redesign went badly wrong: too many clicks, stacked pop-ups, a broken back button and lag.
- FM27 undid much of it. It restored full-screen views, a chosen landing screen per section, editable bookmarks and actions inside messages.
- **Lesson:**
  - an action-first home is right;
  - moving navigation around is wrong;
  - comparisons must stay side by side.

**ESPN (PRIOR).** Its home leads with this week's tasks. ESPN and Yahoo both offer per-category alert settings.

**UPS today (DIRECT).** The desktop owner home already leads with "NEEDS YOU". It lacks contract prompts, and its lineup count disagrees with Game Day.

### "Can I afford it, and where is my cap cliff?"

- **Spotrac (DIRECT, mobile):**
  - cap outlook bars for this year and the next two, each split into active, dead and reserve against a cap line, with "space · league rank";
  - a multi-year grid with players as rows and seasons as columns, with a pill marking when each deal ends;
  - a scenario view (cut / trade / restructure / extend) with savings in green and cost in red, and actions that are no longer possible marked as such.
- **Over the Cap (DIRECT):**
  - 2026–2035 year tabs and a one-sentence cap summary;
  - a dead-money scenario dropdown;
  - contract history normalized to the cap ("APY as % of cap at signing", and what each deal actually paid).
  - Its Valuation widget showed "$0 / test", a broken module left on the page.
- **FM Squad Planner (SECONDARY):** this season plus the next two, built from contract expiry, private to the user, with shortlist and youth players addable. **The closest analog to a UPS owner's core question.**
- **League Tycoon (SECONDARY):** a team page lists the players eligible for an extension or tag with the cost and an action button. Cap impact shows before you confirm, and drop penalties are listed per player.
- **UPS today:**
  - Front Office Cap Planning already projects three seasons and previews actions;
  - Mobile 2.0 Contracts shows "If cut now · 2026 · 2027 · 2028".
  - UPS's math is canon-exact. Neither Spotrac nor Over the Cap can claim that; both estimate from reported terms.

### "Is this player good, and is his contract worth it?"

- **Baseball Savant (DIRECT):**
  - percentile bars grouped by skill, on a POOR–AVERAGE–GREAT scale;
  - an explicit "Not qualified" state instead of a misleading number;
  - rolling averages against the league average;
  - comparison of up to 9 players.
- **Next Gen Stats (DIRECT):** expected next to actual, with a +/- column, sortable tables and a glossary. Codes in the headers are not defined inline.
- **KeepTradeCut (DIRECT):**
  - one value per player, a tier and a 30-day trend;
  - value-history charts;
  - "Value Adjacent" players;
  - a liquidity score built from real trades.
  - It knows nothing about salary.
  - An interrupting modal appears on entry.
- **Spotrac contract page (DIRECT):** each money figure carries a position rank ("QB #1 · % of cap QB #9").
- **NFL.com Draft Model popover (DIRECT):** the best model disclosure found. It states the inputs, the scale, the comparison group and which values are estimated.
- **Gap no product fills (B1):** no product joins production to a multi-year salary. "Points per cap dollar", surplus, earned vs guaranteed, and IDP/K/P value are all missing from every valuation tool.

### "Who do I bid on and how much?" (Free Agent Auction)

- **Sleeper (SECONDARY):** one nomination at a time; budgets vanish after the draft; no salary cap is planned.
- **League Tycoon (SECONDARY):** bids combine salary and contract years, with limits on long contracts.
- **Madden FA Frenzy and Draft Ticker; FM22 Deadline Day hub, FM27 escalating window (SECONDARY):**
  - the market window is an *event* with a countdown and a ticker;
  - the window gets a temporary hub.
- **Pattern to adopt:** every team's cap left and a "max bid that still fills a legal roster", next to each bid. UPS's $260K floor and 27-player minimum make this more valuable than anywhere else.

### "Who do I draft?" (Rookie Draft)

- **NFL.com Draft Tracker (DIRECT):**
  - pick rows that expand, with "acquired via" for traded picks;
  - team needs beside best available.
- **Madden (SECONDARY):** talent shown as tiers and ranges rather than exact ratings; regional scouts; mock drafts.
- **FM (SECONDARY):** saved scouting briefs, several named shortlists, and honest uncertainty (star ranges).
- **UPS today (DIRECT):** the Rookie Draft Hub already has a live 6×12 board with success/bust percentages per cell, a mock simulator, 1,007 historical picks and team tendencies. It leads all the products reviewed on draft history for one league.

### "Should I accept this trade?"

- **Sleeper (SECONDARY):**
  - a counter edits the current offer;
  - an expiring offer shows a countdown that resets when the offer changes;
  - owners see how many teams are interested in a player.
- **NeonSportz for online Madden leagues (SECONDARY):** the closest analog to UPS. It shows both teams' cap after a trade, with a warn-or-block check, review votes and a trade block whose posts expire.
- **KTC trade calculator (DIRECT):** a value adjustment for the side giving up the best player; shareable trade links.
- **Avoid:** a single "fairness verdict" that ignores salary. UPS has also ruled out trade verdicts (#1636) and tabled valuation (#1637).

### "How is my franchise doing, historically?" (identity and history)

- **League Tycoon Hall of Fame (SECONDARY):** all-time standings, a head-to-head record against every opponent, a trophy case.
- **CBS (PRIOR):** history with owner tenure.
- **Dynasty Daddy (DIRECT home page):** a "Fantasy Wrapped" season recap shown as a takeover.
- **FM (SECONDARY):** club history, records and legends screens.
- **UPS:** 16 seasons of All-Play, champions, finishes and rookie drafts. DynastyProcess is the only other tool using All-Play, and only to project finishes. **No product measures luck across 15 years by comparing All-Play and head-to-head records.**

### "How do I read this table?" (analytics presentation)

**Adopt:**
- sticky headers and a frozen player column;
- grouped header bands;
- a full name for every abbreviation;
- the scoring basis stated above the table;
- a "data as of" stamp;
- the whole league on one page rather than paginated (FantasyPros, NBA.com, ESPN; DIRECT).

**Avoid:**
- undefined codes (NFL.com, the NGS headers, ESPN's "z");
- charts without a league-average or cap reference line;
- walls of 15+ money columns (Over the Cap).

---

## 2. Patterns to adopt (with why)

| # | Pattern | Source (label) | Owner benefit, and why it fits UPS |
|---|---|---|---|
| 1 | **Action queue home** with deadlines and items you can act on | FM Portal (SEC), ESPN (PRIOR), UPS NEEDS YOU (DIRECT) | UPS has six money-bearing deadlines a year. Missing one costs a player or cap. |
| 2 | **Three-season cap outlook vs the cap line**, with league rank | Spotrac (DIRECT), FM Squad Planner (SEC) | The defining dynasty-cap question. UPS can compute it exactly. |
| 3 | **Eligible-action list with cost and cap-after, before confirming** | League Tycoon (SEC), Spotrac scenarios (DIRECT) | Replaces guessing which players are extension/tag/restructure eligible, and why. |
| 4 | **Contract + production on one row** (points per $1K, position rank of each figure) | OTC Valuation idea (DIRECT), no fantasy product (B1) | Only UPS has the contract and the scoring for the same league. It is the unique asset. |
| 5 | **Percentile bars with a "not qualified" state** | Baseball Savant (DIRECT) | Shows elite vs expensive at a glance without false precision. |
| 6 | **Expected next to actual, with a model disclosure popover** | NGS, Savant, NFL.com Draft Model (DIRECT) | Separates fact from estimate. UPS's xFP and simulation need exactly this framing. |
| 7 | **Event hubs with prep / live / results / history states** and a ticker | FM Deadline Day, Madden FA Frenzy (SEC), NFL draft tracker (DIRECT) | The auction, rookie draft and trade deadline are the league's occasions. |
| 8 | **Cap-normalized history** (% of cap at signing; earned before exit) | Over the Cap (DIRECT) | Makes a 2014 deal and a 2026 deal comparable over 16 seasons. |
| 9 | **Actions wherever the player appears** (extend, cut, trade, shortlist) | OOTP, FM (SEC) | Ends the "open Front Office in another tab" journey. |
| 10 | **Notifications that open the screen where you act** | UPS trade-offer DMs (DIRECT code) | Already proven in UPS; extend it to every alert. |
| 11 | **Saved views and named shortlists** with a reset to default | FM, KTC settings (SEC/DIRECT) | Serves analytical owners without burdening casual ones. |
| 12 | **Win-now vs long-term view switch** of a roster | Dynasty Nerds (SEC) | One roster, two lenses: this season's lineup vs 2028's cap. |
| 13 | **Rivalry and record books** (H2H vs every franchise, trophy case) | League Tycoon (SEC), CBS (PRIOR) | Identity from UPS's own history, not decoration. |
| 14 | **Searchable rules glossary that links to your eligible players and the action** | FMPedia (SEC) | UPS rules are complex (restructure, FL/BL, tag tiers, taxi). |
| 15 | **Team identity for orientation**: franchise mark on rows, team-color hero on player and team pages | Spotrac, ESPN (DIRECT); Mobile 2.0 player card (DIRECT) | Rejected Ledger lacked it. It helps scanning, not just looks. |

## 3. Patterns to avoid (with why)

| Pattern | Seen at | Why avoid |
|---|---|---|
| Moving navigation by phase; tiles that double as nav; stacked pop-ups instead of side-by-side | FM26 (reverted in FM27) | Owners lose their place. Comparison needs side by side. |
| Required contract actions that appear only on an event or narrative trigger | Madden 27 (re-sign complaints, SEC) | UPS deadlines are rules. Every action needs a direct path. |
| Opaque or broken models left on the page | Spotrac Market Value ("simple but effective"), OTC "$0 / test" (DIRECT) | Erodes trust in every other number. |
| Single trade-fairness verdict that ignores salary | KTC-style calculators (DIRECT) | Wrong in a cap league; UPS has also ruled out verdicts. |
| Undefined stat codes; charts without reference lines | NFL.com, NGS, ESPN, OTC (DIRECT) | Casual owners can't read them; analytical owners can't trust them. |
| Interrupting modals and ads on entry | KTC, Spotrac, NBA.com (DIRECT) | Not a UPS risk, but a reminder that a polished look comes from layout, not chrome. |
| Invented meters (morale, approval) | Madden, FM (SEC) | UPS has no such data. Inventing it violates the no-invented-stats rule. |
| Mobile-only or web-only features | Fantrax, Sleeper (SEC) | UPS today has exactly this problem (waivers on phone only). |
| Pagination for a 12-team league | ESPN, NBA.com (DIRECT) | The whole league fits on one page. |
| Fixed team colors that break legibility | FM skins (SEC) | Mobile 2.0 already solves it with contrast-adjusted team colors. |

## 4. What UPS can do that no product reviewed does

1. Production joined to real multi-year salary for IDP, K and P too (B1 §5).
2. A rule-exact multi-year cap with what-if moves (B1, B2 §5.3).
3. A contract timeline per player across 16 seasons, normalized to the cap.
4. A luck measure across 15 years (All-Play vs head-to-head).
5. Each franchise's decision record (extensions, tags, auction buys, drafts) and how it paid off. This is a governance and privacy question; see the decisions in [`00`](00_EXECUTIVE_SUMMARY.md).
6. Event pages backed by the league's own history: slot hit rates on the draft board, comparable prices as % of cap on the auction board.

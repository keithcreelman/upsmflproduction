# UPS 3.0 · Design Gate 1

Issue: #1739 · Branch: `claude/ups-3-web-redesign` (based on `0e58bbf6`) · Written 2026-12-10
Status: **Gate 1 proposal. Nothing here is built, deployed or approved.**

Everything in the prototypes is sample data for a made-up team ("Harbor Hawks"). No
number, rule, price or ranking in them is a UPS fact. xFP shows "Not available".

---

## 1. Phase 0 · What the test site actually runs

The stable test site `https://ups-test-25625.pages.dev/` is **not one app built from one
commit**. It is three pieces, proven byte-for-byte on 2026-12-10:

| Piece | Path | Source commit | How it is built | Proof |
|---|---|---|---|---|
| Classic phone app | `/m/` | `4dd2f59` (branches `claude/test-env-isolation`, `claude/test-env-owner-mym`; not on `main`) | `scripts/test_env/build_test_site.mjs` copies `site/m` and the shared scripts it uses, swaps the production Worker and league 74598 for the test Worker and league 25625, adds `_headers` (CSP, noindex) and an idempotency shim | 58 of 58 served files identical to a local rebuild |
| UPS 2.0 app | `/m2/` | `0e58bbf65685025529f9799e77566c11945e6b10` | `apps/mobile2027/scripts/build.mjs --test` | Manifest digest `a2880071…139ee0`, 61 files identical to a local rebuild |
| Root | `/` | n/a | `index.html` redirects to `./m/` | fetched |

- Pages project `ups-test-25625`: direct upload (no Git connection). Production deployment
  `98101c8b`, branch `main`. Publishing is `wrangler pages deploy … --project-name ups-test-25625`.
  **This redesign must never run that command.**
- Test Worker `ups-test`: version `42e17c04`, built from `90f954e1`, deployed 2026-12-04.
  It answers with `x-ups-env: test` and `x-ups-league: 25625`.
- `0e58bbf` is 132 commits ahead of / 340 behind `main`. `4dd2f59` is not an ancestor of `main`.

**Baseline for UPS 3.0:** the `/m2/` source (`0e58bbf`), because it holds the newest
reusable logic (contract, cap, planner, standings, ranks). The `/m/` source stays
read-only reference.

## 2. Isolation

| Rule | How it is met |
|---|---|
| Own branch | `claude/ups-3-web-redesign`, own worktree. No merge to `main` or any integration branch. |
| No deploy over stable test, Beta or production | Every workflow that runs on push is limited to `main`. Gate 1 ships no site at all. |
| Preview (Gate 2) | A new Pages project, proposed name `ups3-design-preview`, never `ups-test-25625`. It needs Keith's go before it is created. |
| Data | Gate 1 uses fixtures only. Gate 2 reads the test Worker (league 25625) only. |
| Writes | None in Gate 1 or Gate 2. A new site address can **read** the test Worker but cannot sign in or write until the Worker's allowed-site list and sign-in return address include it. That is a test-Worker change and needs its own go. |

## 3. Discovery

### 3.1 What exists today (summary)

- **Phone (classic, `site/m`)**: Home, My Team (Lineup, Roster, Contracts), Players, League
  (Standings, Trade, Draft, Auction, Stats), Scores, More (Rules).
- **Phone (UPS 2.0, `apps/mobile2027`)**: no framework, one state object, hash routing only for the
  player card, allow-listed reads, tokens for color, three skins (light, dark, high contrast).
- **Desktop (inside MFL)**: about 15 pages loaded through the MFL header: Team Ops, Game Day,
  UPS Center, Front Office (two versions, about 600 KB each), Trade War Room, Rookie Draft Hub,
  Auction Hub, Standings, Stats Workbench, Reports, commissioner tools.

### 3.2 Problems the redesign should fix

1. **Same job, many screens.** Lineup is in 3 places, trades in 4, contracts in 3, player profile in 2.
2. **Desktop lives inside MFL's page chrome.** No real URLs, no deep links, layout fights MFL's CSS.
3. **Giant single files** (two of about 600 KB) that no one can review safely.
4. **League 74598 is hard-coded in about 30 files**, which is why the test build has to rewrite text.
5. **Permission checks differ by page.** Commissioner checks are not done the same way everywhere.
6. **Phone and desktop are separate products** with separate bugs.

### 3.3 Assumptions challenged

| Assumption in #1739 | Challenge | Proposal |
|---|---|---|
| 8 top-level sections (Home, My Team, Players, Transactions, League, Research, Resources, Commissioner) | Too many for a phone bar and for memory. Resources and Research overlap. Commissioner is a role, not a section. | **6 sections**: Home, My Team, Players, Moves, League, Research. Rules and help live under Research. Commissioner tools appear inside each section for commissioners only. |
| Transactions as a section name | Owners think in actions (bid, trade, extend), not a ledger. | **Moves**: what I can do now, pending items, then the ledger. |
| Command palette as an extra | On desktop it is the fastest way to everything; on a phone it is the search box. | Ship it in the first shell. Same index on both. |
| Comparison drawer | Useful, but only for players. | Player compare only. It opens from any player row. |
| Separate mobile site | Two products drift. | One responsive app, one set of URLs. No forced phone redirect. |
| Build on the existing pages | Their structure is the problem. | New shell in its own folder. Reuse the **logic** modules, not the screens (section 5). |

## 4. The three concepts

Prototypes: a private design canvas shared with Keith (15 screens: Home desktop + phone,
My Team, Player profile phone, one decision workflow, for each concept).

| | A · Franchise HQ | B · Newsroom & Score Center | C · Data-first Front Office |
|---|---|---|---|
| Idea | Your club first: what needs you, how you are doing, what to do next | The league as a live broadcast; your team is the lead story | A dense, keyboard-driven workspace for cap and roster decisions |
| Look | Warm light ground, team color, Barlow | Dark, signal orange, Oswald headlines, score ticker | Graphite light, IBM Plex Sans + Mono, spreadsheet density |
| Home | "Needs you" queue, matchup, one suggested move, position ranks | Score ticker, lead story, matchup, playoff race | KPI strip, action queue table, watchlist, ledger |
| Decision workflow | Free agents + bid cart | Trade offer review with league checks | Trade analyzer + multi-year cap planner (clickable scenarios) |
| Best at | Weekly owner routine, phone | Game days, engagement, sharing | Offseason contracts, cap planning, power users |
| Weak at | Live game days feel quiet | Contract and cap work; dark-only | Casual owners; heavy on a phone |

### Recommendation: **A as the base, with C's tables and B's live mode**

- **A** is the shell, home and navigation. It answers the owner's first question ("what do I
  need to do?") on any screen size.
- **C**'s table system powers the desktop workspaces: Contracts, Cap planner, Free agents,
  Trade analyzer. Same tokens as A, denser spacing setting.
- **B**'s score ticker and matchup view become Home's **game-day mode** from kickoff to the final
  whistle, and the Wire stories feed "Around the league".

## 5. Architecture

### 5.1 Options

| | 1 · Incremental shared components | 2 · Isolated new shell (recommended) |
|---|---|---|
| What | Add new components into `site/m`, `apps/mobile2027` and the MFL desktop pages | New app in `apps/ups3/`; old sites keep running untouched |
| Risk to live pages | High: every change touches pages owners use | None until a deliberate switch |
| Speed to a coherent product | Slow: old layouts constrain every screen | Faster: one shell, one URL scheme |
| Reuse | Screens and logic | Logic modules only (contract, adjust, model, roster, planner, standings, ranks, format, market helpers), copied in or imported |
| Rollback | Per change | Old sites stay live, so rollback is a link |

### 5.2 Shell

- **Plain modules, no heavy framework**, same as UPS 2.0: small render functions, one store,
  hash-free path routes (`/team/0008/contracts`, `/player/15283`, `/moves/trade/new`).
  A framework (Preact or Lit, about 10 KB) is the fallback if render code grows past what plain
  modules handle well; decide at Gate 2.
- **Routes are the product.** Every entity has a URL: team, player, trade, matchup, rule.
  A shared link opens the same thing on a phone or a desktop.
- **Data layer**: one client for the Worker, read-only list of allowed routes, league id from
  config, never from text in a file. Each answer carries its "as of" time so screens can say "stale".
- **Writes** go only through the existing canon services (contract, extension, MYM, trades,
  bids). The client shows a preview, then a confirmation, then the server result. The server
  decides permissions; the client never assumes them.

### 5.3 Responsive layout

| Width | Layout |
|---|---|
| 320 to 767 | One column, bottom bar (Home, My Team, Players, Moves, More), search at the top |
| 768 to 1023 | Collapsed side rail with icons and labels, two columns where useful |
| 1024 to 1439 | Side rail, main area + one side panel (drawer for a selected row) |
| 1440 to 1920+ | Side rail, max content width 1440, side panel stays open; tables show more columns, never stretch text |

Sticky first column in wide tables. Touch targets at least 44 px. Keyboard: `⌘K` search,
`J/K` rows, `Enter` open, `Esc` close drawer.

### 5.4 Design tokens

One token set, three themes (light, dark, high contrast), two density settings (comfortable,
compact). Color roles: ground, surface, ink, muted, line, team color, action, risk, ok,
selected. Position colors kept from UPS 2.0. Type scale 12/13/15/17/22/32. Every state has a
design: loading, empty, error, stale data, signed out (read only), not eligible, not available.

### 5.5 Accessibility

Contrast at least 4.5:1 for text in all three themes; focus rings always visible; reduced
motion turns off ticker scroll and transitions; tables use real headers; charts have text
equivalents.

## 6. Route and feature matrix (first pass)

| Today | 3.0 home | Decision |
|---|---|---|
| Phone Home, desktop Team Ops | Home | Consolidate |
| Lineup (3 places) | My Team › Lineup | Consolidate |
| Roster, Contracts, Front Office (2), Roster Workbench | My Team › Roster, Contracts, Cap planner | Consolidate; retire the old desktop pages after parity |
| Player card (2 versions) | Player page, tabs Contract, Performance, Schedule, News, More | Consolidate |
| Trade War Room, phone Trade, 2-way and 3-way trade flows | Moves › Trades | Consolidate |
| Auction Hub, waivers, free agents | Moves › Free agents and bids | Consolidate |
| Rookie Draft Hub | League › Draft | Keep, restyle |
| Standings, Scores, Game Day | League › Standings, Scores; Home game-day mode | Consolidate |
| UPS Center, Wire | Home › Around the league; League › Stories | Keep content, new layout |
| Stats Workbench, Reports | Research | Keep, restyle later |
| Rules | Research › Rules | Keep |
| Commissioner settings and tools | In context for commissioners | Defer to after owner parity |
| MCM and one-off pages | Not moved | Defer or retire (Keith decides each) |

## 7. Data the design needs that the test Worker does not have

| Need | Where it shows | Status |
|---|---|---|
| One "my team summary" call (record, rank, cap by year, roster counts, loaded contracts) | Home, My Team | Missing; today the client builds it from several calls |
| Per-team deadline list | "Needs you" queue | Missing |
| League activity feed | Around the league, ledger | Missing |
| Tag price estimate | Contract tab | Missing |
| Position season stats, player seasons, MYM used, lineup check | Player page, lineup | On `main`, not on the test Worker |
| xFP | Player page | Not approved; shows "Not available" |
| Test D1 data | Everything historical | Test database has tables but no rows; Gate 2 needs a sanitized fixture or a read-only snapshot plan |

## 8. Roadmap

| Gate | What | Needs Keith's go for |
|---|---|---|
| **1 (this)** | Research, three concepts, recommendation, architecture, plan | Choosing the direction |
| 2 · Clickable shell | `apps/ups3/` shell, tokens, routes, Home + My Team + Player on fixtures and test-Worker reads; preview on a new Pages project | Creating the preview project |
| 3 · Read parity | All owner read screens on league 25625; signed-out mode; phone and desktop checks at 320/390/768/1024/1440/1920 | Test-Worker change for sign-in on the new address |
| 4 · Test writes | Lineup, bids, trades, contracts through canon services on league 25625 | Each test write |
| 5 · Owner beta | Opt-in link for owners, old sites unchanged | Release |
| 6 · Retire duplicates | Old pages removed one by one after parity | Each removal |

Independent review: an outside review (Codex) of this document and the Gate 2 shell before
any owner sees it.

## 9. Risks

1. **Composite baseline.** Two source commits feed the test site; neither is `main`. Rebasing 3.0
   onto `main` later means picking up 340 commits.
2. **Sign-in on a new address** needs Worker changes; until then the preview is read only.
3. **Empty test database** limits what the preview can show truthfully.
4. **Scope creep**: commissioner tools and history pages could double the work; they are deferred.
5. **Two old sites stay live** during the build, so fixes may need to land twice for a while.
6. **Client-side identity storage** in the UPS 2.0 code base should be reviewed before any of it is reused.

## 10. Open decisions (one at a time, in this order)

1. **Direction**: A with C's tables and B's live mode (recommended), or one concept as drawn.
2. Six sections instead of eight.
3. New shell in `apps/ups3/` (recommended) or incremental components.
4. Preview Pages project name and creation.
5. Test data: sanitized fixture or read-only snapshot.

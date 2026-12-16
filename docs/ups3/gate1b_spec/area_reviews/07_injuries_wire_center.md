# Area review 07 · Injuries, UPS Wire and UPS Center on the website

- **Status:** investigation (2026-12-16), at Keith's direction: "Investigate how existing injury reporting, UPS Wire and UPS Center can be integrated meaningfully into the website."
- **Scope:** documentation only. No posting path, schedule, worker route or article is changed. Gate restrictions are unchanged.

## 1. Fix the names first

One label currently means three different things:

| Today | What it is |
|---|---|
| "UPS Center" (header tab) | The whole published-content hub: every article family. It was renamed from "UPS Wire" on 2026-09-17 |
| "UPS Center: Week N" | The weekly show issue (recap and preview) |
| "UPS Wire" | The hub's code name (`site/wire/`) and the Discord channel #ups-wire, where issues are announced |
| "League wire" (spec, Home) | The league's transaction feed |

**Proposed glossary:**
- **UPS Center** is the weekly issue.
- **Wire** is the article hub, including previews, Trade Desk and dispatches.
- **Transactions** is the league feed.

The specification and the navigation use these three names consistently. The rename itself is a branding/content decision for Keith and is not assumed here.

## 2. What already exists (reuse, don't rebuild)

| Piece | Exists today | Reuse in Desktop 2.0 |
|---|---|---|
| **Injury chip** | One shared resolver (`site/shared/injury_status.js`, fed by `/api/player-status`): MFL first, the official NFL report as cross-check, one chip per player, a "sources disagree" note only on the player page. Already used by Game Day, Front Office, the phone app and the Beta | Every injury chip on every page (Players rows, Market, trade builder, lineups) uses this resolver. No page reads MFL injuries directly |
| **Injury history and §G3 rulings** | An hourly injury poll stores status history. Lineup compliance books violations. A public Saturday injury report and automatic rulings post to Discord | Read-only views: the player page shows the status history; the commissioner workspace shows rulings. No second poster |
| **Injured-reserve announcements** | One announcer for app moves, a commissioner backfill and a detector for native MFL moves | No change. Front Office's IR action keeps using it |
| **News** | `/api/nfl-reported` (reporters' posts and team sites), `/api/nfl-news` and `/api/nfl-depth`. The Beta's News tab uses them. #1356 still records the source question | The player page's News section uses these after #1356 is closed. Document 4 still lists the older `/api/player-news`, which must be reconciled first |
| **Wire article index** | `site/wire/index.json`: families, `publishedAt`, `featured`, sections, read time. Articles are self-contained HTML, shown inside MFL through a sandboxed loader | Home's editorial card and a Wire page read this index. No second article registry |
| **UPS Center weekly issue** | Built as a **draft** PR each week by a local job. Publishing is a separate commit by Keith, then one #ups-wire announcement with approved wording and a guard against posting twice | The website shows the published issue only. It never builds, publishes or announces |

## 3. Proposed integration (where each appears)

| Place | Injuries | Wire / UPS Center |
|---|---|---|
| **Home** | "Needs You" includes a starter who is Out or on IR, by the same resolver, before lineup lock | The settled editorial rule (area review 01): the current UPS Center issue or a featured Wire story leads only inside its window, never over a deadline or live game |
| **Front Office** | The chip on each roster row. IR eligibility and the IR action stay as today | — |
| **Game Day** | Chips plus "inactive" when the official list arrives. The lineup assistant warns about a starter who is Out | Link to this week's UPS Center preview, when published |
| **Players / profile** | The chip, status history and news (after #1356) | "Mentioned in": Wire articles that name the player, from the index's player tags. **Needs a tag field (new)** |
| **Market** | Chips on free agents and in the trade builder | Trade Desk articles linked from History for the trade they cover (new tag) |
| **Statistics** | The weekly states already separate inactive, IR and did-not-play (§8.6) | — |
| **League** | — | The Wire hub page: an article list by family and week, plus the reader (same sandbox and rules) |

## 4. Challenges

1. **Don't re-host the article reader casually.** Articles are generated HTML shown in a sandbox with five enforced content rules (`check-wire`, currently red for stale styles: #1731). A Desktop 2.0 reader must keep the same sandbox and rules, or link out to the existing reader.
2. **"No tag" is not "healthy".** When the official report isn't out yet or is stale, the chip says so. A news outage must not look like "no news" (#1356).
3. **No new posting paths.**
   - Weekly issues announce to #ups-wire only, once.
   - The injury report and IR posts already have their own guarded announcers.
   - The website adds reading, not posting.
4. **Player tags for "Mentioned in" are new data.** They are added at article build time from the player IDs the article already uses, not by matching names in text.
5. **Health privacy.** Injury data shown is the public NFL/MFL designation only, never details from league chat.

## 5. Decisions (later, one at a time)

None now. When Home and Players are revisited:
1. the naming glossary (§1);
2. the Wire hub's place (League page vs header link);
3. the news source (#1356).

# Area review 07 · Injuries, UPS Wire and UPS Center on the website

- **Status:** investigation (2026-12-16), at Keith's direction: "Investigate how existing injury reporting, UPS Wire and UPS Center can be integrated meaningfully into the website."
- **Scope:** documentation only. No posting path, schedule, worker route or article is changed. Gate restrictions are unchanged.

## 1. Names (revised 2026-12-16 after Keith's review: no rename)

The earlier draft proposed a naming glossary. **Withdrawn:** products are not renamed because of internal code names.

**Owner-facing usage, checked in the published record (`site/wire/index.json`, 2026-12-16):**
- 13 live weekly issues are titled "UPS Center: Week N" (Week 1 through the Week 14 / Week 15 playoff preview).
- Each is announced in #ups-wire as "UPS Center: Week N".
- 14 season-review articles are live.
- The header tab reads "UPS Center".

**Keith's working preference, which this review adopts:**

| Name | Is |
|---|---|
| **UPS Center** | The primary league news and editorial destination. The weekly issue keeps its "UPS Center: Week N" identity |
| **UPS Wire** | The league's reporting and analytical content identity (articles, the #ups-wire channel) |
| **Transactions** | The factual league activity feed |

The code name `site/wire/` is internal and needs no change.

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
| **UPS Center (top level)** | — | Direct access stays one click away: the header link. UPS Center lists the current issue, recent UPS Wire coverage by family and week, and the existing reader (same sandbox and rules). It is **not** placed several levels inside League |

## 3b. Ruling · 2026-12-16

- UPS Center and UPS Wire keep their existing owner-facing identities.
- Reuse:
  - the publication infrastructure (article index, reader, publication workflow, notification guards);
  - the shared injury status resolver.
- The Injury Luck Index and the advanced-analytics workstream establish the injury-impact outputs. Desktop 2.0 consumes those validated outputs and builds no model.

## 3a. Injury impact reporting (clarified by Keith 2026-12-16)

"Injury report" here also means existing analytical work that quantifies what injuries cost UPS franchises:
- games missed;
- production lost;
- replacement production;
- franchise-level impact;
- All-Play or matchup impact;
- cap implications.

**Existing work (not duplicated here):**
- **The Injury Luck Index review packet (2026-12-14).** A private report, 2026 weeks 1–13. Its method decisions were taken on 2026-12-14. Still open: an early-exit hand-check, and where the earlier exploratory versions live.
- **The Player Value and Competitive Impact session (#1759, draft PR #1760).** It covers replacement level, All-Play impact and the value framework.

Both are owned by those workstreams. Desktop 2.0 builds no injury-impact model.

**Where validated reports would appear (presentation only):**

| Place | What | Condition |
|---|---|---|
| Franchise page (League) | The team's injury impact for the season: games missed by starters, points lost against realistic replacement | Once the report is validated and Keith approves publication |
| Front Office | A one-line summary on the team header, linking to the report | Same |
| Player profile | Games missed and status history (already designed); the player's share of his team's injury impact | Same |
| UPS Center | The report as a UPS Wire article or recurring section | Through the existing publication workflow only |
| Statistics | Weekly states already separate inactive, IR and did-not-play | Now |

Cap implications use the shared cap module (injured reserve at half). No page computes its own.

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
1. the news source (#1356);
2. publication of the injury-impact report (owned by its workstream).

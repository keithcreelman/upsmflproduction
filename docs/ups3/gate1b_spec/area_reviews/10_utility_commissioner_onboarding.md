# Area review 10 · Utility pages, Settings, onboarding, commissioner workspace, Franchise Appearance and themes

UPS Desktop 2.0 (#1739). First pass, 2026-12-17. Reference: [Document 1 §2](../01_PRODUCT_MAP.md), [Document 2 §10–11](../02_PAGE_SPECIFICATIONS.md#10-utility-bar-settings-rules--help-commissioner), [Document 5](../05_OWNER_JOURNEYS_AND_ONBOARDING.md). Gates unchanged; nothing is built.

## 1. Utility bar
Search, Needs You, Calendar, Rules & Help, UPS Center ↗ and the account menu. These were accepted in the navigation baseline ([area review 00](00_navigation_and_site_structure.md)). Nothing new here beyond the pages below.

## 2. Rules & Help
| Part | Design | Reuse / new |
|---|---|---|
| Rulebook | Searchable; one rule per answer, with its section and the date it last changed | Reuse Mobile 2.0's rules search (`site/m/views/rules.js`). Desktop has no rules page today |
| "Where did everything go?" | Classic MFL page name → Desktop 2.0 location | New (content from Document 5 §3) |
| How-to guides | One per owner journey (lineup, extension, bids, trade, auction, draft) | New content; the journeys are in Document 5 |
| Glossary | All-Play, MYM, MYAC, taxi, tag tier and similar | New. Wording names positions explicitly, e.g. "IDP, kickers and punters" (the Round 6 lesson, area review 08 §14) |

## 3. Settings
Appearance (Light, Dark, High Contrast; Comfortable or Compact), Notifications (on-site and Discord digest, new), Saved views (Statistics, Players and Front Office column sets) and Accessibility (reduce motion, larger text). The choice is saved: today the desktop theme resets each season.

## 4. First visit (onboarding)
One welcome screen: the nine destinations, Needs You, and Classic MFL always one click away. Search and "Where did everything go?" are offered first. **No multi-step tour or pop-ups**; help is contextual. The slogan may appear here, once.

## 5. Commissioner workspace
Every tool in today's Commish Settings page (`site/commish/commish_settings.html`) and the separate trade review queue maps to one tab. Nothing is dropped.

| Today | Desktop 2.0 tab | Status |
|---|---|---|
| Health | Data Quality (endpoint health moves here from Home) | Reuse |
| MFL Settings | Settings | Reuse |
| Auction War Room | Free Agent Auction › Commissioner | Reuse |
| Update League Calendar | Calendar & Deadlines | Reuse; 2027 dates need the backend first |
| Discord Routing | Announcements | Reuse; weekly UPS Center posts go to #ups-wire only |
| Missed Nominations | Rulings | Reuse; amounts come from canon only |
| Rule Proposals | Rulings › Proposals | Reuse |
| Kill Switches | Settings › Safety | Reuse; commissioner only |
| Contract Revert | Contract Log | Reuse |
| Trade Review Queue | Trade Review | Reuse |
| Owner requests | Requests | Decision first (D3) |

Overview tab: what needs the commissioner today, each item opening its tab. The seasonal consoles (Rookie Draft console, FAA and ERA commissioner views) open from here and from their own pages. **Depends on:** the hosting and sign-in direction (D1, architectural only). No new write route is assumed for any tab.

## 6. Franchise Appearance (requirement only)
This is unchanged: Document 2 §11, decisions D4 (authority, hybrid working direction) and D5 (people and names on public pages). Visual standards come from the separate UPS Identity Project (#1761). Nothing is designed here until D4 and D5 are taken.

## 7. Themes
Light, Dark and High Contrast. Every first-pass study was rendered in Dark and Light. High Contrast exists only in the Game Day canvas boards and study R6, so a High Contrast pass across the accepted foundations is a refinement item.

## 8. Visual study (private)
These are frames 4 and 5 of the League and Utility study (Rules & Help, Settings and first visit in Light; the commissioner workspace in Dark).

## 9. Open questions (formal review, one at a time)
1. Rules & Help: should the rulebook show the date each rule last changed (recommended), even where the canon history is incomplete?
2. Notifications: on-site only at launch (recommended), with the Discord digest later?
3. Commissioner Overview: should it be the commissioner's default page instead of Home (recommended: no, keep Home, with a commissioner section)?

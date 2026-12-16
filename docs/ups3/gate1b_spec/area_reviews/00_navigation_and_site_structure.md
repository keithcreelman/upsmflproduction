# Area review 00 · Navigation and site structure

UPS Desktop 2.0 (#1739). Prepared 2026-12-16 for Keith's review. **Gate 1B is under review; this approves nothing by itself.** Reference: [Document 1](../01_PRODUCT_MAP.md), [Document 5 §3](../05_OWNER_JOURNEYS_AND_ONBOARDING.md#3-classic-mfl-to-desktop-20-where-did-everything-go). The visual study is private and shared with Keith directly.

---

## 1. What it is supposed to accomplish

- An owner can reach any task in two clicks or fewer from anywhere.
- An owner always knows where they are, and what needs them.
- The structure is the same all year. The season changes what a page shows first, not where things are.
- Factory MFL is always one click away, so no owner feels forced to use Desktop 2.0.
- Every view has its own address, so a link in Discord or a bookmark opens exactly that view.

## 2. Proposed navigation and tabs

The site has four layers, top to bottom:

| Layer | Contents |
|---|---|
| **Utility bar** | UPS mark (→ Home) · Search · **Needs You** (count) · Calendar · Rules & Help · UPS Center ↗ · account menu (franchise mark) · Commissioner (commissioner only) |
| **Main navigation** (nine destinations, fixed order and names) | Home · Front Office · Game Day · Players · Market · Rookie Draft · Free Agent Auction · Statistics · League |
| **Page header and tabs** | Page title, then that page's tabs. Each tab has its own address. The season sets which tab opens first. |
| **Footer** | Classic MFL ↗ · UPS Center ↗ · Discord ↗ · Mobile 2.0 · About this data |

**Account menu:** My franchise · Settings (theme: Light, Dark, High Contrast; density) · Franchise Appearance (requirement only, not built) · **Classic MFL ↗** · Sign out.

**Season cue (new):** a small status marker on a destination while its event is live (for example "Live" on Rookie Draft on draft day, "Open" on Free Agent Auction during the auction). Destinations never move or reorder.

The page tabs for every destination are in [Document 1 §3](../01_PRODUCT_MAP.md#3-the-nine-destinations); they are reviewed with each area, not here.

## 3. What owners see by default

- They land on **Home**.
- Above every page: the utility bar with the Needs You count and their franchise mark, then the nine destinations with the current one underlined.
- Below the main navigation: the page's tabs, with the season's default tab selected.
- One line in the footer for Classic MFL, UPS Center and Discord.

## 4. Deeper exploration

- **Search:** players, franchises, pages, rules, and **Classic MFL page names** ("Lineup Submission" finds Game Day › Lineup).
- **"Where did everything go?":** the Classic MFL to Desktop 2.0 table, inside Rules & Help.
- **Calendar panel:** the next 30 days of league dates; "Full calendar" opens League › Calendar.
- **Needs You panel:** every action item, each opening the screen where you act.
- **Commissioner workspace:** one entry in the utility bar, shown only to the commissioner.

## 5. Existing functionality preserved

Everything in today's desktop UPS header has a home:

| Today's desktop header | Desktop 2.0 |
|---|---|
| Home | Home |
| Game Day | Game Day |
| UPS Center | UPS Center ↗ in the utility bar, a Home card and the footer |
| Front Office | Front Office |
| Trade War Room; Player Acquisition (Add/Drop, Trade Block) | Market (Trade War Room, Free Agents, First-Come Adds, Trade Block) |
| Rookie Draft Hub · Auction Hub | Rookie Draft · Free Agent Auction |
| Standings · Stats | League › Standings · Statistics |
| Commish Settings | Commissioner workspace |
| MFL Legacy Links: Submit Lineup, Add/Drop, Taxi Squad, Injured Reserve, Trades | Game Day › Lineup; Market; player actions and Front Office; Market › Trade War Room. Every MFL page stays reachable through Classic MFL ↗ |
| MFL Legacy Links: All Reports, Transactions, Processed Waivers, Starting Lineups, Live Scoring, Weekly Summary, Standings | League › Transactions; Market › Waiver Results; Game Day › Scoreboard; League › Standings. MFL's report list stays in Classic MFL ↗ |
| MFL Dashboard · Log In / Out · Help Center · My Support Tickets | Classic MFL ↗ · account menu › Sign out · Rules & Help (links to MFL's Help Center and tickets ↗) |
| Lite Mode | Classic MFL ↗ (mechanics are decision D2) |

The MFL menu names map the same way ([Document 5 §3](../05_OWNER_JOURNEYS_AND_ONBOARDING.md#3-classic-mfl-to-desktop-20-where-did-everything-go)).

## 6. What is new

- One standalone site (D1 direction) with an address for every page, tab and slide-over.
- One search across players, teams, pages, rules and old MFL names.
- Needs You and Calendar in the utility bar, on every page.
- Season cues on destinations.
- One commissioner workspace in place of separate commissioner pages.
- Light, Dark and High Contrast themes, each designed in its own right and remembered across seasons (today's desktop resets the theme each season).

## 7. Visual study (private)

One page with four frames, in the Prime Time foundation:
1. The site structure: the nine destinations and their tabs on one screen.
2. The page shell in season (Game Day selected, Needs You showing 2), at 1280 px wide.
3. The page shell in the offseason (Front Office › Contract Actions), with the account menu open showing Classic MFL.
4. The same shell in Light, Dark and High Contrast, and at 1024 px wide.

The study uses franchise names and text marks only: no owner names, no league art, no player photos. Numbers in it are placeholders, labeled as such.

## 8. Representative owner workflow: "Find a page I know from MFL"

1. An owner used to MFL's **Lineup Submission** types "lineup" into Search.
2. The top result reads **Game Day › Lineup**, with "MFL: Lineup Submission" beneath it.
3. Enter opens Game Day on the Lineup tab for this week. The main navigation shows Game Day as current, and the address can be bookmarked.
4. If the owner wants MFL's own page instead: account menu › **Classic MFL ↗** opens the league in factory MFL in a new tab. On the way out they are told, in one line, that actions on MFL's own pages skip UPS checks.

## 9. Dependencies and unresolved decisions

| Item | Effect on this area | Status |
|---|---|---|
| **D2: what Classic MFL opens** | Whether the link reaches factory MFL or today's UPS desktop | **Decision needed now** (below) |
| Authentication review (D1 condition) | Sign in and out, how the commissioner entry is shown, and the account menu's sign-out behavior | Later; separate review |
| One deadline and season source (readiness RR-03, RR-04) | Season cues, the Calendar panel and the default tabs | Existing workstreams |
| Shared words with Mobile 2.0 | Mobile 2.0 has four tabs (Home, Team, Market, League). Desktop's Front Office and Game Day both map to Mobile's Team. Recommendation: keep page and tab names identical where the same thing appears, and show the mapping in "Where did everything go?" | Asked at the Front Office and Game Day reviews |
| Web address and hosting cost | The site's address and what hosting costs | Part of the authentication and hosting review |

## 10. Recommendation and feedback needed

**Recommendation:** approve the four-layer structure as the working navigation: utility bar, nine fixed destinations, page tabs with addresses, and the footer.

**Decision D2: what "Classic MFL" opens.** Recommendation **A for the transition:** the Classic MFL link turns Lite Mode on and opens factory MFL in a new tab, as one click today. **B later:** once the old desktop is retired, MFL's pages get a minimal header so they are factory by default. Keep the read-only UPS contract popup on Classic pages, and say plainly that actions there skip UPS checks. Options and trade-offs: [Document 6 D2](../06_DECISIONS.md#d2--what-classic-mfl-opens).

**Feedback needed from Keith (three items):**
1. **UPS Center placement:** today it is in the top navigation. The proposal puts it in the utility bar, as a Home card and in the footer. Is that prominent enough?
2. **Season cues** ("Live" or "Open" on a destination during its event): keep or drop?
3. **Anything missing** from §5: a menu item you use today that has no clear home.

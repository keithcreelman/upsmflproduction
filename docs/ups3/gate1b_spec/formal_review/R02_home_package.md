# Formal review R02 · Home

**Stage:** prepared for formal commissioner review on 2026-12-17. It is a design package only: nothing here is approved, implemented or released. Gate 1B is not approved. Gate 1C, Gate 2, implementation, merging and deployment remain unauthorized.

**Sources:**
- area review [01_home.md](../area_reviews/01_home.md) §1–14, including the rulings of 2026-12-16 (§12) and targeted refinement v2 (§14);
- the R01 final rulings ([R01 §18](R01_navigation_package.md));
- the Gate 1A cross-check ([01_GATE1A_CROSSCHECK.md](01_GATE1A_CROSSCHECK.md)).

**Format:** each decision in §10 follows the process Keith set on 2026-12-17: what is decided, the recommendation and rationale, alternatives and trade-offs, visual evidence, and questions.

## 1. Purpose and primary owner journeys
Home answers three questions in under ten seconds:
1. **Does anything need me?**
2. **What is happening to my team right now?**
3. **What is happening in the league?**

It is a starting point, not a workspace. Every item opens the place where the work is done.

| Journey | Path from Home |
|---|---|
| Fix a lineup problem before kickoff | Needs You → Game Day › Lineup |
| Follow my games on a Sunday | Spotlight (score bug per opponent) → Game Day › My Matchups |
| See what a playoff or Hawktuah Bowl result means for me | Spotlight bracket path → League › Standings › Brackets / Draft order |
| Act on a contract deadline | Needs You → Front Office › Contract Actions |
| Take my turn in a live event | Spotlight (on the clock, nominations left) → Rookie Draft or Auctions |
| Read this week's UPS Center | Editorial section → the issue |
| See what other owners just did | League pulse → League › Transactions |

## 2. Current functionality
| Today's desktop (Prime Time Home) | Mobile 2.0 Home | Classic MFL |
|---|---|---|
| Franchise banner, record line, "2-game pod week" | Live scoring card | MFL's standard league home page, with UPS blocks hidden in Lite Mode |
| Needs You (partial) | Tiles routing to Events (Auction Room, ERA, FAA, Rookie Draft, tags and deadlines), Market, Standings, Stats, Trades, Waivers, Taxi & IR | |
| KPI tiles | | |
| League Pulse | | |
| Calendar (next 7 days) | | |
| Submitted-lineup grid | | |
| Champion poster | | |
| Player News | | |
| On The Block panel and editor | | |
| Waivers panel (read-only) | | |
| UPS Center link | | |

## 3. Proposed Desktop 2.0 Home
The page has five sections in a fixed order. The spotlight is always second; only its contents change by phase (01 §11.2).

| # | Section | Content | Settled by |
|---|---|---|---|
| 1 | **Needs You** | Actionable, time-sensitive items with a deadline and a button. A compact line when nothing is due. Checks that are unavailable or stale are stated, and never shown as "clear" | 01 §12 |
| 2 | **Spotlight** | Three templates: **Matchup** (score bug per opponent; bracket path and stakes in the playoffs), **Live event** (Rookie Draft, Expired Rookie Auction and Free Agent Auction, each with its own rules), **Deadline checklist** (contract season, cutdown) | 01 §12, §13 |
| 3 | **UPS Center and Wire** | Lead headline with section, dek and read time; up to three secondary headlines; complete without an image. It moves directly under Needs You only under the editorial lead rule | 01 §12 (settled) |
| 4 | **My snapshot** | Three or four phase-specific lines, each opening its workspace. No duplicated matchup row | 01 §11.4, §13.5 |
| 5 | **League pulse** | Five recent items with franchise marks, actual assets and time. Routine IR and taxi moves stay out of the default five. Links to League › Transactions | 01 §12, §13.4 |

**Changes in this package to match the R01 rulings:**
- The playoff link goes to **League › Standings › Brackets** (N5: League is the permanent home). Game Day › My Matchups stays Game Day's default.
- The nav bar shows **Auctions** (N1).
- In the offseason frame, the spotlight ("Next event") is back in second place, above UPS Center.
- The phase strip caption now states the editorial lead rule.
- "Hawks Bowl" is corrected to "Hawktuah Bowl".

**Personalization (N9, approved):**
- Home respects saved preferences.
- Home is ordered by **official** clinch and elimination status, never by predictions or "rebuilding/contending" labels.
- Urgent official obligations stay visible whatever the owner's layout. What an owner may change on Home is decision R02-1.

## 4. Feature coverage
| Today | Desktop 2.0 | Class |
|---|---|---|
| Champion poster | Season-close spotlight; League › History › Champions | Improved |
| Needs You | Section 1 plus the utility bar count; three check states | Improved |
| KPI tiles | My snapshot plus each page's header line | Consolidated |
| League Pulse | Section 5 | Improved |
| Calendar (7 days) | Utility bar Calendar (30 days, Mine) plus League › Calendar (N6) | Improved |
| Submitted-lineup grid | Needs You lineup item; the editor is in Game Day | Consolidated |
| Banner, record line, pod week | Snapshot record line; the spotlight shows each opponent | Retained (no banner, D5) |
| Live scoring card (Mobile) | Matchup spotlight | Retained |
| On The Block | Market › Trade Block | Consolidated |
| UPS Center link | Section 3, utility bar, footer | Improved |
| **Player News** | No Home section today (ambiguous in the cross-check) | **Decision R02-2** |
| **Waivers panel (read-only)** | No Home section today (ambiguous) | **Decision R02-3** |
| **Signed-out Home** | Not designed | **Decision R02-4** |
| Commissioner "held requests" chip | Not shown in Home; it waits on the owner receipt view (RR-07) and the commissioner entry (N7) | Deferred to R11 |
| Live win probability (capability #5) | Not on Home until R04 decides it | Deferred to R04 |

Nothing is removed by this package.

## 5. Visual studies (private)
**Home study, revision R02:**
- H1: regular season, Week 13, Dark;
- H2: playoffs, Week 15, Dark;
- H3: offseason, Dark;
- H4: trade-deadline night, Light;
- the phase-order strip.

Each frame carries a badge saying what is real. The files are in Keith's private research folder (`gate1b/formal_review/R02_home/`).

**Also needed for Home:** the N9 sequence (same owner through the year, pinned sections, urgent deadlines despite preferences, franchise circumstances) is being built as a separate private study. It is the visual evidence for R02-1.

## 6. Design rationale and information hierarchy
- **Obligation before information.** Needs You is first because missing a deadline costs money or players. Everything else is optional reading.
- **One fixed frame, changing contents.** Owners learn where things are once. The season changes what the spotlight says, not where it is.
- **Personality from data, not panels** (01 §13.1). This includes:
  - franchise marks;
  - the score bug;
  - real bracket stakes ("You own Gride's 1st");
  - real headlines;
  - real assets in the pulse.
- **One calculation per number.** All-Play, cap, roster count and the lineup count come from the same source as their workspace. Where that source does not exist yet, Home links instead of showing a figure that could disagree.

## 7. Alternatives considered
| Alternative | Why not |
|---|---|
| A dashboard of tiles the owner arranges freely | Hides obligations; makes every Home different, so help and screenshots stop matching. The 2026 KPI tiles were the main source of clutter |
| A separate layout per phase (seven designs) | Seven layouts to build and test; owners relearn the page each phase (01 §11.2) |
| Home as a news front page with UPS Center first | Reading would displace deadlines. The editorial lead rule gives the same effect only when nothing is urgent |
| Mobile 2.0's tile grid on desktop | It is a router, not a summary. Desktop has the room to answer the three questions directly |

## 8. Critical self-assessment
- **Generic stack risk.** Five stacked sections can still read like a portal. The N8 whole-product consistency review (parking lot P5) must judge Home alongside the other pages, especially its repeated card frames and section labels.
- **Three-opponent weeks are dense.** Three score bugs plus a bracket path may push the editorial section below the fold at 1280 px. This is not yet tested at 1024 px.
- **Empty Needs You on most days.** The compact line is correct, but owners may stop looking at it. The utility bar count carries urgency on every page.
- **Honest gaps look like defects.** "Couldn't check lineups" is truthful but may generate bug reports until the one lineup count exists.
- **Temporary lettered marks** replace franchise art until the privacy decision (D5) and the Identity Project (#1761). Home's personality partly depends on that work.
- **Pick stakes are rule explanations.** "Win: 1.05 · Lose: 1.06" is the bracket rule, not an assignment. Owners may read it as final. Every instance carries the note.

## 9. Dependencies, rules and data limits
| Dependency | Effect on Home |
|---|---|
| One lineup count (#1648–#1653) | Needs You lineup item; until then Home says when it couldn't check |
| One cap calculation (RR-09) | Snapshot cap lines; until then a link to Front Office |
| Owner receipt view (RR-07) | Contract request status; until then Home says nothing about requests |
| One deadline source (N6; RR-03, #1750) | Needs You deadlines, the spotlight checklist, the calendar |
| Member-safe contract log projection | Completed contract actions in the pulse |
| QB limits checked only at the September deadline, with no code check today | Home never implies a QB check |
| Pick slots only from MFL's draft order | Bracket stakes stay rule explanations until MFL records the order |
| Franchise art (D5) and the Identity Project (#1761) | Lettered marks until then |
| Season simulation freshness | Home shows no probabilities (N5 keeps them in League, hidden when stale) |

## 10. Decisions for Keith

### R02-1 · What an owner may change on Home
**Deciding:** how far N9's personalization applies to Home.

**Recommendation:**
- Needs You is always first and cannot be hidden.
- The spotlight is always second.
- An owner may collapse UPS Center, My snapshot or League pulse, and may pin one of them directly under the spotlight.
- **An urgent official obligation always appears**, expanded, in Needs You and in the utility bar count, whatever the owner has collapsed. "Urgent" means due within 72 hours, or any live event that needs the owner now (on the clock, mandatory nomination).
- The preference is remembered per owner (after sign-in) or per browser (signed out).

**Why:** this is the smallest personalization that answers N9. It keeps Home predictable for help, screenshots and the pilot, and it cannot hide a deadline.

**Alternatives:**
- Full drag-and-drop reordering: maximum control, but it breaks the "spotlight is always second" rule and makes support harder.
- No personalization: simplest, but contradicts N9.
- Collapse only, without pin: fine, but pinning UPS Center is the most likely real wish.

**Visual evidence:** the N9 sequence frames "Home priorities and pinned sections" and "Urgent deadlines despite customized preferences" (in preparation).

**Questions:**
1. Is collapsing plus one pin enough?
2. Is 72 hours the right urgency threshold? It is an internal default, like the editorial rule's values.

### R02-2 · Player news on Home
**Deciding:** whether today's Player News panel keeps a place on Home.

**Recommendation:** no news section on Home.
- News about the owner's **starters** that affects a lineup (out, doubtful, questionable) is already a Needs You lineup item.
- All other news lives in Players › News & Injuries and on each player profile.

**Why:**
- A general news feed duplicates Players and competes with UPS Center for the reading slot.
- The news source itself is still open (#1356).

**Alternatives:**
- A one-line "3 news items on your players" in My snapshot, linking to Players filtered to my roster. That costs one line and keeps a path for owners who used the panel.
- Keep a full panel. Most clutter, and it duplicates Players.

**Visual evidence:** H2 shows the lineup item naming three questionable starters.

**Question:** no section, or the one-line link in My snapshot? I lean to no section, with the one-line alternative acceptable.

### R02-3 · The read-only waivers panel
**Deciding:** where an owner sees waiver status on Home.

**Recommendation:** no waivers panel.
- During the blind-bid window, the Needs You compact line or My snapshot shows **only the owner's own bids**, for example "2 bids in · next run <time from the one deadline source>".
- After the run, winning results appear in the pulse.
- Bidding itself is in Market › My Bids. Native desktop bids remain a read-only panel there until backend validation.

**Why:**
- It shows the owner's status without exposing anything about other owners' bids.
- It does not need a panel that is empty six days a week.

**Alternatives:**
- Keep a read-only panel. It duplicates My Bids.
- Nothing on Home. An owner can forget a bid group is pending.

**Visual evidence:** not yet shown in the frames. It would be one snapshot line in H1.

**Question:** a snapshot line for the owner's own bids, yes or no?

### R02-4 · Home when not signed in
**Deciding:** what a visitor or signed-out owner sees.

**Recommendation:** a league Home with no franchise-specific content:
- UPS Center and Wire;
- this week's scoreboard or, in the offseason, the next league event;
- the League pulse;
- a sign-in prompt.

No Needs You and no snapshot. All access rules follow the D1 authentication review.

**Why:** owners often land signed out (a new browser, a phone link). The page should still be useful, and it must not guess the franchise.

**Alternatives:**
- Redirect straight to sign-in. Simple, but it hides public league content.
- Show the last-used franchise from the browser. That risks showing one owner's data to another on a shared computer.

**Visual evidence:** not yet drawn. One frame would be added if Keith wants to see it before ruling.

**Question:** a league Home with a sign-in prompt, or straight to sign-in?

### R02-5 · Visual direction
**Deciding:** whether revision v2 restores enough personality (01 §13) to be the working visual direction for Home.

**Recommendation:** accept v2 as the working visual direction. Final visual approval waits for the whole-product consistency review (P5), where Home is judged alongside the other pages, so it is not polished in isolation.

**Why:** the §13 corrections are all present:
- franchise marks;
- the score bug;
- the bracket path with UPS stakes;
- headline-led editorial;
- an asset-level pulse;
- the 18-contract figure.

The remaining risk (a generic stack) is a cross-product question.

**Alternatives:**
- Ask for a v3 now. That risks polishing Home in isolation and diverging from the other pages.
- Final approval now. It is premature before P5.

**Visual evidence:** H1–H4, revision R02.

**Question:** accept v2 as the working direction, with final approval after P5?

## 11. Acceptance criteria
**Design acceptance** (judged from the documents and studies):
1. The five sections are in a fixed order, and the spotlight is second in every phase frame.
2. Needs You shows three honest states. It never shows other owners' blind bids, and never shows "losing".
3. Each spotlight template is shown for its phases, and each live event keeps its own rules text.
4. Every number names its source and matches its workspace's figure: All-Play, cap, contracts (18 · 2 tag candidates), lineup count.
5. Playoff and bracket links go to League (N5), and Auctions appears in the bar (N1).
6. The personalization rules (R02-1) are shown, including an urgent deadline appearing despite collapsed sections.
7. Every item in §4 has a home or a recorded decision.

**Implementation acceptance** (cannot pass from static studies):
1. Owner usability: the pilot owners answer the three questions within ten seconds on their own franchise.
2. Needs You checks run against live data, and an unavailable check is visibly reported.
3. Personalization persists across sessions after sign-in, and resets correctly when signed out.
4. Real Safari and Chrome at 1024, 1280 and phone widths.
5. Signed-out behavior follows the authentication review.
6. Every link opens the right page and filter, including deep links back to Home.

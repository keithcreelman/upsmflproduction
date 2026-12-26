# P5 · Whole-product consistency review and final visual approval: decision inventory

UPS Desktop 2.0 (#1739), Gate 1B, prepared 2026-12-18. **Part A (CR1–CR12) was ruled on 2026-12-18; nothing else in this package is approved.** Earlier functional approvals are **not** final visual approval. Gate 1C, Gate 2, implementation, merging, deployment and production changes are not authorized. PR #1754 stays an unmerged draft.

**Process (Keith, 2026-12-18):**
- The complete inventory is presented first (this document).
- Each decision then comes with recommendations, alternatives, known weaknesses and visual evidence, and is ruled one at a time with Keith and ChatGPT.
- Full approvals, partial approvals and deferrals are recorded.
- Unresolved items are revisited before Gate 1B is declared ready.
- Evidence is organized through the [visual review index](13_VISUAL_REVIEW_INDEX.md).

**Order:**
- **Part A** (cross-cutting rules) is ruled first, because every corrected study must apply them.
- **Part B** (final visual approval per area) follows, one area at a time, on corrected studies.
- **Part C** is the return pass over anything left unresolved, then R17.

## Part A · Cross-cutting decisions (revised 2026-12-18 after Keith's direction)
**Keith's direction (2026-12-18):**
- Judge the visual design as a whole, rather than only making existing components consistent.
- Avoid excessive cards, rounded containers, nested panels, decorative badges and unnecessary headings.
- Prioritize density, readability and meaningful hierarchy, and give data-heavy workspaces room.
- Distinguish operational workspaces, research tools, editorial content and live events.
- Keep one coherent identity without forcing one layout everywhere.
- Say where earlier studies need substantial improvement, not just standardization.
- **Existing personal-data protections are confirmed preserved.**

Each decision showed the existing design, its weaknesses, the recommended revision and alternatives on a private evidence board.

### Rulings (Keith, with ChatGPT's formal review, 2026-12-18): CR1–CR12 fully approved, with the refinements below
**Evidence status:**
- **CR1:** the visual evidence was reviewed (ChatGPT reviewed the CR1 screenshot package directly).
- **CR2–CR12:** approved as **conceptual standards only**. Their dedicated visual evidence has not been reviewed, so they are **not complete**. Each is demonstrated in the visual direction comparison (below) and then in the consolidated review environment.

**Numbering:** Keith's ruling numbers are authoritative. They replace the provisional CR2–CR12 list in this package's inventory: labels and badges fold into CR2 and CR9, and CR7 is now the professional visual identity.

| # | Decision | Ruling (summary) | Status |
|---|---|---|---|
| **CR1** | Layouts and containers | Four flexible patterns: Workspace, Research, Editorial, Live Event. No unnecessary containers, but purposeful cards stay. Comfortable and Compact density kept. Home's personality and the competitive atmosphere of live events strengthened. Corrections required: the Needs You inconsistency, provisional cap-room labeling, subjective Market terms, chart-axis overlap, and the win-probability sample and calibration labels | **Approved; visual evidence reviewed.** Corrections applied in the comparison (§A.2) |
| CR2 | Visual hierarchy | Clear priorities instead of equal prominence. No redundant headings or excessive dividers. Expressive uppercase only for editorial and sporting content. Urgent obligations and active events come first | Approved as a standard; visual evidence pending |
| CR3 | Typography | Shared display, interface and numeric roles. At most two primary families, with accessibility fallbacks. Sports personality, aligned numerals, readable tables. Two or three alternatives before final selection, coordinated with Identity Studio | Approved as a standard; alternatives presented (§A.1, VD3) |
| CR4 | Financial formatting | One standard everywhere. Compact figures for summaries; exact dollars for executable transactions and detailed breakdowns. The cap year always named. Confirmed, provisional, estimated and unavailable distinguished. Precision kept, and league-required rounding shown explicitly. Authoritative shared calculations | Approved as a standard; visual evidence pending |
| CR5 | Franchise identity | Branding by context: more prominent on Home, Game Day and live events; restrained in research. Historical identities and owner-era attribution kept. NFL teams distinct from UPS franchises. Identity Studio keeps artwork authority | Approved as a standard; visual evidence pending |
| CR6 | Duplication | No competing systems, calculations or redundant content. Useful contextual information and actions kept. Canonical destinations, shared components, consistent definitions. No capability removed only because related information appears elsewhere | Approved as a standard; visual evidence pending |
| CR7 | Professional visual identity | Three genuinely distinct directions, compared on identical representative screens with realistic data. They explore typography, navigation, spacing, density, color, branding and editorial presentation. No generic AI dashboard look. UPS should feel like a professional sports platform, a sophisticated franchise-management environment and a serious football research platform | Approved; **comparison presented 2026-12-18** (§A.1) |
| CR8 | Tables | One configurable table system: column order and visibility, multi-column sort, filters, saved views, frozen player names, persistent headers, export where appropriate. Table state kept when a profile opens. Position-specific metrics, definitions and conditional formatting. Realistic data-heavy tables at several desktop widths. Accessibility and performance kept | Approved as a standard; visual evidence pending |
| CR9 | Status and transaction states | Standard states: draft, processing, completed, not confirmed, rejected, not changed, partially completed. Loading, empty, unavailable, stale, provisional, restricted and error kept distinct. Submission is never shown as confirmed execution. Drafts and filters survive recoverable errors. No unsafe duplicate submissions. Persistent financial receipts and clear recovery steps | Approved as a standard; visual evidence pending |
| CR10 | Navigation | All nine destinations kept. Persistent search, Needs You, franchise context, account access and verified commissioner tools. Consistent secondary navigation and contextual seasonal emphasis. Filters, selections and scroll position kept. Horizontal, sidebar and hybrid compared within CR7 (ChatGPT prefers horizontal; final choice after the visual comparison). Mobile 2.0 navigation unchanged | Approved as a standard; layouts compared (§A.1, VD2) |
| CR11 | Seasonal events | Operational workspaces, broadcast presentations and Home spotlights kept distinct. Stronger auctions, Rookie Draft, Round 6 Order Reveal, Game Day, Championship and Hawktuah Bowl. Scores, clocks, franchise identities and event stages come first. Privacy and transaction safeguards kept. Complete auction, draft-selection and playoff-matchup sequences demonstrated. Only approved, rights-cleared imagery and highlights | Approved as a standard; one event (auction room) in the comparison; full sequences pending |
| CR12 | Themes and accessibility | Light, Dark and High Contrast; Vibrant and Plain position colors; both densities where applicable. Real contrast pairs, keyboard focus, charts, controls and franchise branding validated. Approved targets kept, including 7:1 text in High Contrast. Switching themes never removes functionality. All twelve franchise identities validated. Mobile accessibility corrections approved separately | Approved as a standard; visual evidence pending |

### A.1 · Visual direction comparison (CR7, with CR3 and CR10 alternatives), presented 2026-12-18
**What was presented:** a private comparison page, with one PDF export of the same frames for ChatGPT.
- **Six representative screens:** Home, Front Office, Statistics, Market, Game Day (live) and a seasonal event (the Free Agent Auction room).
- **Three directions, each shown on every screen.**
- **Controls:** the three themes, widths 1024, 1280, 1440, 1920 and 2560, any navigation layout on any direction, Comfortable and Compact density, and side-by-side view.
- **Data:** only real captures from the earlier studies. Nothing was invented.

| Direction | Typography (two families) | Navigation | Character |
|---|---|---|---|
| **A · Broadcast** | Barlow Condensed (display) + Barlow (interface, figures) | Horizontal | Sports network: dark score and clock bands, franchise color where it marks a team, dense tables underneath |
| B · Front Office | IBM Plex Sans + IBM Plex Mono (figures) | Sidebar | Operations desk: ledger density, mono figures, most restrained |
| C · Almanac | Newsreader serif (display) + Public Sans | Hybrid | Publication and research journal: front-page editorial, ink charts, ruled tables |

**Recommendation:** A · Broadcast, with horizontal navigation and its own type pairing.
- **Why A:** it is the only direction that meets CR1, CR5, CR8 and CR11 together.
- **Trade-offs accepted:**
  - less ledger precision than B;
  - less editorial depth than C;
  - the broadcast band stays dark in the Light theme (a brand choice).
- **Known weaknesses of A:**
  - uppercase discipline in workspaces;
  - a risk of a familiar sports-site look, which UPS's own identity must offset;
  - a crowded header at 1024;
  - Barlow's tabular figures need checking in real browsers;
  - only the Real Deal Creel pilot direction colors exist (artwork pending approval).

**Decisions (one at a time):**

| # | Decision | Recommendation | Status |
|---|---|---|---|
| VD1 | Base visual direction | A · Broadcast | **Fully approved 2026-12-18**, with influences by area (§A.5) |
| VD2 | Navigation layout | Horizontal | **Fully approved 2026-12-18** (§A.5) |
| VD3 | Typography | The chosen direction's pairing | **Fully approved as a framework 2026-12-18**; the final font is decided in VD3-F (§A.6) |

### A.2 · CR1 corrections applied in the comparison
| Finding | Correction |
|---|---|
| Needs You inconsistency | The header count always matches the page. No count is shown when nothing is required. **Superseded in §A.5:** outbid alerts are optional notifications, not Needs You items |
| Provisional cap-room labeling | Every cap figure names its year and status: 2026 confirmed (MFL record, dated); 2027 and 2028 provisional |
| Subjective Market terms | "Best recent free agents" becomes "Highest recent points per game"; "Opp/G" becomes "Opportunities/G", defined under the table |
| Chart-axis overlap | Axis titles sit outside the tick labels |
| Win-probability labels | "Pre-kickoff win chance", made before the first game and not updated during play. Test sample stated: 222 matchups, 444 estimates, and the 70–80% band result |

### A.3 · Consolidated visual review environment (after VD1–VD3)
One private, phone-openable review environment replaces the growing set of separate artifacts and PDFs.

**Coverage:**
- the nine primary destinations;
- utility and commissioner screens;
- seasonal presentations.

**Features:**
- all three themes, side by side;
- widths 1024, 1280, 1440, 1920 and 2560;
- density controls where applicable;
- realistic datasets;
- the relevant transaction and system states (CR9);
- the formal rulings, outstanding refinements and known weaknesses;
- each area's visual approval status.

The comparison page is its first part: the same controls and data, extended to every area after the direction is chosen.

### A.4 · Acceptance criteria from CR1–CR12 (specification; passed at Gate 2)
Classed as in the other checklists: **M** = mandatory at launch, **G** = Gate 1C design system, **E** = Stage 1 design evidence before Gate 1B.

| # | Criterion | Class | Source |
|---|---|---|---|
| CR-A1 | Every page is identified as Workspace, Research, Editorial or Live Event and follows that pattern. No card inside a card; cards only for peer objects | E, G | CR1 |
| CR-A2 | The Needs You count equals the Needs You list on every page and state | M | CR1 |
| CR-A3 | Every money figure shows its cap year and status (confirmed, provisional, estimated, unavailable). Executable amounts are exact dollars. League rounding is shown where it applies. Figures come from the shared calculation | M | CR4 |
| CR-A4 | At most two primary font families, with aligned numerals in every table and system-font fallbacks | G | CR3 |
| CR-A5 | Uppercase display type only for editorial and sporting content. One heading per section where several sections exist | E, G | CR2 |
| CR-A6 | Franchise identity follows the context table (Home, Game Day and live events prominent; research restrained). Historical names and owner eras kept. NFL teams never styled as UPS franchises | M | CR5 |
| CR-A7 | One table system with: column order and visibility, multi-column sort, filters, saved views, frozen player column, persistent headers, export, and state kept across profile opens | M | CR8 |
| CR-A8 | The standard transaction and system states, with no "submitted" shown as "confirmed", duplicate-submission protection, persistent financial receipts and recovery steps | M | CR9 |
| CR-A9 | Nine destinations; persistent search, Needs You, franchise context, account access, verified commissioner entry; filters, selections and scroll position kept; Mobile 2.0 navigation unchanged | M | CR10 |
| CR-A10 | Seasonal events demonstrated as complete sequences (auction, draft selection, playoff matchup) with rights-cleared imagery only | E | CR11 |
| CR-A11 | Measured contrast for every token pair, keyboard focus, charts, controls and all twelve franchise identities in three themes; 7:1 text in High Contrast; no function lost on a theme change | E, M | CR12 |
| CR-A12 | No competing calculations or duplicate content; no capability removed only because related information appears elsewhere | M | CR6 |
| CR-A13 | Each area follows its VD1 influence (§A.5) inside one design system: one header, one color system, one type system | E, G | VD1 |
| CR-A14 | Sentence case for navigation, tabs, controls, table headings, panel titles and status chips. Condensed display type only for titles, headlines, scores, clocks and event presentation | E, G | VD1, VD3 |
| CR-A15 | Horizontal primary navigation, demonstrated at 1024, 1280, 1440, 1920 and 2560, with no overflow. Contextual sidebars only where justified (commissioner workspace). Mobile 2.0 unchanged | E, M | VD2 |
| CR-A16 | The chosen fonts pass three checks before adoption: aligned figures measured in every face used for numbers, licenses verified from source, and download size and loading measured | G | VD3 |
| CR-A17 | Needs You counts required obligations only, as one global count that is identical on every page at the same moment. Optional alerts (outbid, news) and unavailable checks are shown distinctly and not counted | M | R02, UT2 |
| CR-A18 | Auction spending power shows private proxy exposure (AU3). Figures from incomplete data carry their bound ("at least", "upper bound") | M | R08 |

**Studies needing substantial improvement (CR1 board, four studies re-read):**
- **Market free agents and the FAA/ERA studies:** rebuild on the workspace pattern.
- **Home:** recompose, keeping the approved order and functions.
- **Game Day analysis:** recompose around charts, and add a true live-event frame.
- **Front Office roster:** refine only.
- **Other areas** are assessed against their kind at their V decision.

## Part B · Final visual approval by area (after Part A)
| # | Area | Refinements to apply | Evidence status |
|---|---|---|---|
| V1 | Navigation and shell | R01 header, N9 sequence; CR10 | Needs a corrected study (R12, R11 utility bar) |
| **V2** | **Home** | R02-5 A–F (P13); CR1–CR12 | **HV1 approved with refinements 2026-12-18** (§A.8a); HC1–HC5 applied; HR1–HR3 applied 2026-12-19 (§A.18e) |
| V3 | Front Office | P19, P21, P23, P25, P29, P33 | Needs a corrected consolidated study |
| V4 | Game Day | P39 | Needs a corrected study |
| V5 | Players | P46 | Needs a corrected study |
| V6 | Statistics | R06 §8, §11 | Needs a corrected study |
| V7 | Market | R07 §7; remove "lot" | Needs a corrected study |
| V8 | Auctions (FAA, ERA) | R08 §10 (1–7); D6 display | Needs corrected studies |
| V9 | Rookie Draft and Draft Night | R09 §10 and the RD3 refinements | Needs a corrected study; RD3 broadcast study exists |
| V10 | League | R10 §10; LG5 and D5 display | Needs a corrected study |
| V11 | Utilities and commissioner workspace | R11 (UT1–UT11; eight-section map) | Needs new studies |
| V12 | Franchise identity presentation | D4, D5, CR5 | Depends on Identity Studio approvals; fallback presentation can be approved now |

## Part C · Return pass
Any partial approval or deferral from Parts A and B is revisited, then [R17](12_GATE1B_REMAINING_SEQUENCE.md) (Gate 1B as a whole).

## Known weaknesses of this review
- **Most studies predate later rulings**, so each area needs a corrected study before its V decision.
- **Sample data** is used where nothing real was captured. It is labeled, never invented as real.
- **Static evidence** says nothing about behavior, performance or real browsers (Stage 2).
- **Identity Studio art:** only the Real Deal Creel pilot *direction* is approved (2026-12-17: name kept, RD heritage mark, lime and carbon). The RD artwork awaits Keith's separate approval, and publication needs its own approval, so it appears in private frames only. The cap-stroke wordmark is a chosen direction; its artwork is not approved, so frames show plain "UPS". The wordmark is custom geometry and does not depend on the CR3 font choice. Franchise starting palettes in the Identity Studio draft are not owner choices; CR12 validation uses neutral monograms.
- **Carbon tiles on dark pages** need a #5C606A keyline (carbon on the dark page is 1.1:1). The comparison draws Real Deal Creel as lime tiles, so no carbon tile appears.

### A.5 · Rulings VD1–VD3 (Keith, 2026-12-18, after ChatGPT's independent review of the 34-page PDF)
These rulings set the design direction only. They are not final visual approval, Gate 1B closure, implementation, merge or deployment.

**VD1, fully approved.**
- **Primary identity:** A · Broadcast.
- **Borrowed from the other directions:**
  - Front Office: analytical precision, efficient workspaces and readable tables.
  - Almanac: editorial sophistication, historical storytelling and UPS Center presentation.
- These are complementary approaches within one design system, not extra themes.

| Area | Design influence |
|---|---|
| Home | Broadcast |
| Front Office · Statistics · Market | Front Office |
| Game Day · Auctions · Draft Night | Broadcast |
| UPS Center · historical storytelling | Almanac |

**VD1 refinements:**
- less uppercase and condensed type;
- a stronger personality and editorial character on Home;
- readability and efficiency first in analytical workspaces;
- franchise artwork added as Identity Studio delivers it;
- no generic sports-site look;
- all approved functionality and the four CR1 page patterns preserved.

**VD2, fully approved.** Persistent horizontal primary navigation with contextual secondary navigation.
- The nine destinations keep their approved order.
- Useful content width is preserved, especially for data-heavy workspaces.
- Contextual sidebars are allowed where justified, such as the Commissioner workspace.
- Active destinations, subsections and live events are clearly marked.
- Commissioner access stays seamless, under the approved safeguards.
- Secondary utilities consolidate at narrower widths.
- Navigation is demonstrated at all five widths.
- Mobile 2.0 does not change.

**VD3, fully approved as a framework; the final font is subject to visual review.**
- **Working candidate:** Barlow Condensed + Barlow.
- **Compared on identical screens:**
  - A: Barlow Condensed + Barlow;
  - B: Roboto Condensed + Inter;
  - C: Oswald + IBM Plex Sans.
- Claude may challenge these and propose stronger combinations.
- **Requirements:**
  - at most two primary families;
  - aligned figures in every financial and statistical table;
  - condensed type mainly for headlines, scores and event presentation;
  - sentence case for ordinary navigation, controls and table headings;
  - readability in all three themes;
  - coordination with Identity Studio;
  - license and performance verification before adoption.

**Required corrections from ChatGPT's review, reconciled against the formal rulings:**

| Finding | Rule it breaks | Status |
|---|---|---|
| Market showed five tabs | R07 MK1: Free Agents · My Bids · Trade War Room · Results | **Confirmed regression; corrected** in every direction's Market frame |
| Auction "held by my leading bids" used public high bids | R08 AU3: spending power counts the full exposure of private proxy maximums | **Confirmed; corrected.** The panel reads "Committed: my leading bids at my private maximums (at least)". The replay has public bids only, so the commitment is a minimum and available money an upper bound |
| Replay figures lost their upper-bound label | R08 study: two salaries unrecoverable, counted $0; missing salary never raises available funds | **Confirmed; corrected.** The upper-bound label is restored in the clock band and the panel, naming both players |
| Needs You counted 4 optional outbid alerts | R02 (Needs You = obligations) and UT2 (required vs optional notifications) | **Confirmed regression; corrected.** Outbids are marked "optional · not in Needs You". At that moment Needs You shows 1: the one required obligation, a roster short of a legal lineup before Week 1 (LB 2, DB 2). That is the same item as Home frame 11, because Needs You is one global count (corrected 2026-12-18 when Home was reconciled). This supersedes the A.2 Needs You row, which wrongly called outbids required |
| Artwork, typography, money and status labels | CR3–CR5, CR9; Identity Studio status | The RD pilot is relabeled "direction; artwork pending approval". Exact dollars are used for auction amounts. Year and status appear on every cap figure |

### A.6 · The UPS direction and typography comparison (presented 2026-12-18)
**What was presented:** the private comparison page, updated, with a 28-page PDF of screenshots.
- **The combined UPS direction** on the same six screens and real data:
  - the Broadcast header and colors on every screen;
  - the Front Office layout and density in Front Office, Statistics and Market;
  - the Broadcast layout on Home, Game Day and the Auction room;
  - sentence case for navigation, tabs, table headings, panel titles, buttons and chips;
  - condensed display type kept for titles, headlines, scores and clocks.
- **Typography switch:** four options on identical screens. Option D is Claude's challenger, Archivo (one variable family, with its width axis for display).
- The original A, B and C remain as reference.

**Typography measurements (Chrome, 2026-12-18):**

| | A Barlow Condensed + Barlow | B Roboto Condensed + Inter | C Oswald + IBM Plex Sans | D Archivo |
|---|---|---|---|---|
| Aligned figures, display face | Yes | Yes | **No** (Oswald ignores tabular figures: "1111" 61 px vs "0000" 87 px at 40 px) | Yes |
| Aligned figures, interface face | Yes | Yes | Yes | Yes |
| Four table digits at 40 px (digit width only; a whole table widens by less, since labels, padding and text columns don't change) | 84 px | 104 px (+23%) | 96 px (+14%) | 91 px (+8%) |
| Latin download, two weights each | 61 KB | 94 KB | 54 KB | 90 KB |
| Header at 1280 | Fits | Tight; the Home snapshot wraps | Fits | Fits |

**Not verified yet:**
- licenses, checked from the source repositories;
- contrast in all three themes;
- real Safari.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| VD3-F | Final font pairing | A · Barlow Condensed + Barlow, with D · Archivo as the fallback | **Fully approved 2026-12-18** (§A.7) |

**Known weaknesses of the combined direction:**
- The Almanac influence isn't shown yet: UPS Center and history get their own study.
- Uppercase remains in the score band only.
- The header at 1024 is tight with every typography option.
- Only the RD pilot direction exists for franchise color.
- The commissioner sidebar isn't drawn.
- Table behavior is drawn, not working.

### A.7 · VD3-F ruling (Keith, 2026-12-18); the visual direction decisions are closed
**Fully approved: Barlow Condensed + Barlow**, including ChatGPT's validation requirements.

| Face | Used for |
|---|---|
| Barlow Condensed | Scores, clocks, prominent headlines and live-event presentation |
| Barlow | Navigation, tables, financial figures, controls and general content |
| Archivo | Approved fallback if Barlow fails technical validation |

**Validation required before adoption** (CR-A16):
- licensing and download performance;
- rendering in Chrome and Safari;
- numerical alignment, with stable live scores and clocks;
- readability across three themes, five widths and both densities;
- coordination with Identity Studio;
- accessibility and contrast.

Final sizes, weights and spacing remain subject to per-area visual review. No further typography exploration unless validation finds a material issue.

**ChatGPT:**
- It confirmed the combined direction is an improvement and that the four regressions are addressed.
- It clarified that Inter's digits are 23% wider, which doesn't mean tables are 23% wider. Recorded: the measurement compares digit widths only.

**The VD1–VD3 and VD3-F group is closed.** The combined Broadcast, Front Office and Almanac approach is preserved.

### A.8 · V2 Home final visual review (presented 2026-12-18)
**What was presented:**
- The fourteen Home frames, from the Week 13 regular season through preseason, redrawn in the approved direction. They are in the same private review environment, with a 22-page PDF of screenshots.
- Functions, order and content follow R02, so nothing functional is reopened.

**Changes from v4:**
- one carbon header with sentence-case navigation;
- Barlow fonts and sentence-case section headings;
- one context line instead of the hero band (CR1);
- matchups no longer a card inside a card;
- 3 px corners, and colored franchise rings removed.

**Inherited defects corrected:**
- **Frame 11:** money counts private maximums (AU3), the upper bound is restored, and a missing deadline label ("undefined") is fixed.
- **Frame 12:** the Needs You count was 2 and is now 1, because an unavailable check is not a required obligation (CR-A17).

**Cross-check:** at the same Jul 29 moment, Home showed 1 required item and the auction room showed 0. The auction frame now shows 1 (see §A.5).

**Known weaknesses:**
- Frames 1 and 2 mix later as-of tags in the snapshot.
- Frame 5 is partial.
- The data words "RELEASE" and "ADD" stay uppercase.
- The Almanac influence on UPS Center is limited to the headline and deck.
- **Not verified:** measured contrast, real Safari, T5, T2, and the twelve franchise identities.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| HV1 | Final visual approval of Home (V2) in the approved direction | Approve, with the weaknesses above carried as refinements | **Fully approved with refinements 2026-12-18** (§A.8a) |

### A.8a · HV1 ruling (Keith, 2026-12-18)
**Fully approved: Home's final visual foundation**, including ChatGPT's refinements. These are targeted refinements, not another Home redesign.

| # | Required correction | Status in the review study (2026-12-18) |
|---|---|---|
| HC1 | Restore "provisional" on 2027 cap room until adjustments are reconciled | **Applied** in frames 1, 2, 4 and 8 |
| HC2 | Reconcile 17 versus 18 expiring contracts against the authoritative source | **Reconciled.** MFL (checked Dec 18) has 17 Real Deal Creel contracts in their final year. The 18 came from the Dec 15 capture. Will Shipley was released Dec 15, and the three Dec 17 blind-bid swaps were one-for-one. Frame 8 now shows 17, tagged "MFL, Dec 17" |
| HC3 | Checklist distinguishes required actions, optional decisions and automatic outcomes; Etienne's automatic return to auction is not an owner decision | **Applied** in frame 8: three optional items, one automatic, one required. Needs You counts 0 required |
| HC4 | Historical replays use consistent as-of dates or prominently disclose mixed dates | **Applied** as disclosure in frames 1 and 2. The product rule stays: one server time per page (CR9) |
| HC5 | Standardize terminology: Hawktuah Bowl, Rookie Draft › Prepare, transaction labels | **Applied**: "Hawktuah Bowl" replaces "Hawk Tuah bracket", "Prepare" replaces "Prep", and the pulse labels are sentence case (Add, Release, Trade) |

| # | Visual refinement (carried to implementation review) | Status |
|---|---|---|
| HR1 | Strengthen UPS Center's editorial personality through the approved Almanac influence | Applied 2026-12-19 (§A.18e) |
| HR2 | Reduce repetitive horizontal dividers; improve hierarchy | Applied 2026-12-19 (§A.18e) |
| HR3 | Comfortable reading widths and purposeful spacing at wide desktop sizes | Applied 2026-12-19 (§A.18e) |
| HR4 | Preserve seasonal adaptability, personalization, the Needs You hierarchy and the factual notification policy | Standing constraint |

Accessibility, browser behavior, franchise artwork and functional implementation remain subject to their own validation stages.

### A.8b · Data capture finding while applying HC2 (2026-12-18)
**The problem.** The Home and Front Office study data was an MFL capture from Dec 15, taken before Will Shipley's release that evening, but several frames labeled it "Dec 17". It was checked against MFL on Dec 18:
- Real Deal Creel released Shipley on Dec 15 ($11K salary).
- The Dec 17 blind bids swapped Higbee, Carter and Witherspoon for D.J. Wonnum, Mack Wilson and Jordan Howden. Net 2026 salary change: $0.
- MFL as of Dec 17:
  - 36 players, with 29 of 30 on the active roster;
  - 17 contracts ending;
  - 2026 cap: $219K roster + $18K IR relief + $44K adjustments = **$281K counted, $19K room**. The Dec 15 capture had $292K and $8K; the same formula reproduces it.
- The 2027 and 2028 commitments are unchanged, because every player involved was in his final year.
- Shipley's drop penalty falls on the **2027** cap (canon C1 and T4.1, a cut after the auction start). MFL has not posted it yet, which is one more reason 2027 room is provisional (HC1).

**Corrected in the studies:**
- **Home frame 3** (Dec 16): contracts ending 17; League pulse rebuilt from MFL transactions.
- **Home frame 4** (Dec 17):
  - cap 2026 $281K counted, $19K room;
  - contracts ending 17;
  - roster 29 of 30;
  - latest blind-bid results;
  - League pulse rebuilt (Dec 17 blind-bid run, an injured-reserve move, Dec 15–16 releases).
- **Home frame 7:** League pulse rebuilt.
- **Home frame 1:** tags relabeled as the Dec 15 capture.
- **Front Office:** all frames, refreshed rows (§A.10).
- The three new rows' points, per-game figures and ranks come from MFL. The method was checked first: it reproduces the earlier rows exactly (Carter 100.5 points, 7.7 per game, LB20; Witherspoon DB21; Higbee TE26).

### A.10 · V3 Front Office final visual review (presented 2026-12-18)
**What was presented:**
- The thirteen R03 frames (1–6 and FO-N1 to N6), redrawn in the approved direction:
  - Front Office influence (VD1): a calm, dense workspace whose only display moment is the franchise line;
  - one carbon header (VD2);
  - Barlow, with Barlow Condensed only for the franchise name and group headings (VD3-F).
- Neutral carbon themes, shared with Home, replace the navy palette.
- Sentence case, 3 px corners, and lime for the current tab.
- Nothing functional is reopened.
- Private environment page plus a 20-page PDF.

**Corrections in the same pass:**
- Data refreshed to MFL as of Dec 17 (§A.8b).
- 2027 room is marked provisional (HC1).
- **Needs You:** 0 in frames 4, 7, 8 and 13 (was 1, 1, 1 and 2). Tags, extensions and the rookie option are optional: HC3, canon C6 and T3.7, and CR-A17. This now matches Home frame 8.
- **Frame 5:** the stale-scenario reason is now true.
- **IR activation:** reads "one spot open (29 of 30)".

**Known weaknesses:**
- The Display panel is drawn open in frame 1.
- The "ends after 2026" highlight is loud across 17 rows.
- Group headings are condensed.
- The scenario bar repeats the frame date.
- Tables stretch at 1920 (the same issue as Home HR3).
- **Not verified:** measured contrast, real Safari, the twelve franchise identities, and authenticated behavior.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| FV1 | Final visual approval of Front Office (V3) in the approved direction | Approve, with the weaknesses above carried as refinements | **Fully approved 2026-12-18** (§A.10c), after partial approval (§A.10a) and R03 reconciliation (§A.10b) |

### A.10a · FV1 ruling (Keith, 2026-12-18): partially approved
**Approved:** the Front Office visual foundation: typography, ledger-style presentation, navigation and overall direction.

**Withheld:** final visual approval. Several screens conflict with the approved R03 rulings, because the study predated them. Mandatory corrections:

| Ruling | Required correction |
|---|---|
| R03-1 | Restore direct execution from launch. Remove obsolete commissioner-request workflows for owner-authorized actions |
| R03-2 | Restore choose-then-lock, private choices, league-visible finalized tags, official pricing safeguards and automatic deadline execution |
| R03-3 | Restore the Adjustments & Penalties workspace, league-wide transparency of posted rulings, correction history, review requests and structured penalty records |
| R03-4 | Restore one If Cut Now column, with server-priced future cut timing and financial impact details in the player panel |
| R03-5 | Confirm every legacy Workbench capability is accounted for in its approved destination |
| R03-6 | Restore Cap Plan › Offseason, private planning, scenario comparisons, planning-versus-execution safeguards and the approved privacy requirements |
| R03-7 | Remove the obsolete My Requests tab and apply the approved financial, status, header and layout standards |

**Standing rule:** unavailable or unverified records are never treated as confirmation that no records exist.

**Data:** the corrected Dec 17 study figures are accepted for the design study ($281K counted, $19K room, active roster 29, 17 expiring, 2027 room provisional). They remain subject to the authoritative calculation and reconciliation requirements.

**Visual refinements:**
- Default the Display panel to closed.
- Reduce the highlighting of expiring contracts.
- Optimize column spacing at wide desktop sizes.
- Use condensed type selectively.
- Correct the purple background artifacts in the PDF's modal and slide-over frames.

**Process correction (applies to every remaining area):** later formal rulings take precedence over earlier study designs, and a reskin of an outdated study is not sufficient. Before each area review is presented, its screens are reconciled against the area's complete set of approved decisions, and any omissions or regressions are identified first.

### A.10b · Front Office reconciled to R03 (2026-12-18); FV1 re-presented
**The reconciliation came first, as the process rule requires.** Every approved R03 item was checked against the thirteen frames: 60 items in all.
- **Before the correction:** 18 regressions, 22 omissions, 11 partial, 6 conforming and 3 not shown.
- **Fixed:** all regressions and omissions. One partial item remains: roster construction (R03-6), which is drawn only in part.

**Corrections:**
- **R03-1:** no commissioner-request flow for owner-authorized actions. "Held for the commissioner" is used only for named exceptions.
- **R03-2:** tags are choose (private, changeable) then lock (final, league-visible). The server locks automatically at the deadline, and the official price comes from the server.
- **R03-3:** a real Adjustments & Penalties workspace. MFL's ledger for Real Deal Creel has nine 2026 rows totaling $44,000, which matches the header. It also shows the rulings ladder, a sample ruling with its correction history, and a review request. The rulings standing reads "Not verified", never "none".
- **R03-4:** one If cut now column, with the cut timing and the three measures in the player panel. Every price is "priced by the server".
- **R03-5:** each Workbench capability is mapped to its approved destination. Four are not drawn in this study: Compare teams, scoring history, byes, and Cap Plan › Seasons.
- **R03-6:** Cap Plan › Offseason has private plans and a comparison, the privacy statement, and a date-ordered decision guide.
- **R03-7:** My requests is removed; outcomes appear in Overview and Activity & History. One header structure is used across tabs.

**Visual refinements:**
- the Display panel is closed by default;
- the "expiring" highlight is removed;
- wide tables are spaced out and capped;
- condensed type is used only for the franchise name;
- the magenta artifacts are fixed (they came from the screenshot script dropping the frame's positioning).

**Frames:**
1. Roster & Contracts
2. Player panel
3. Extend
4. Contract Actions › Overview
5. Cap Plan › Offseason: plans
6. Compact roster
7. Tags: choose, then lock
8. League tag tracker
9. Adjustments & Penalties
10. Filters
11. If cut now
12. Commissioner view-as
13. Cap Plan › Offseason: guide

**Open points surfaced by the reconciliation:**
- whether "Declined" is reserved for commissioner exceptions (the R03-2 table lists Applied, Not confirmed and Not changed);
- whether If cut now is off by default on the roster;
- acceptance item 4 still says outcomes appear "in My requests".

**Status:** FV1 re-presented for final visual approval (private environment page plus a 22-page PDF).

### A.10c · FV1 final ruling (Keith, 2026-12-18): fully approved; Front Office visual review closed
**FV1 is fully approved, with ChatGPT's refinements.** FV1-Q1 (outcome terminology), FV1-Q2 (If cut now visible by default, owner can hide it) and FV1-Q3 (results in Contract Actions, durable record in Activity & History) are also fully approved; they are recorded in R03 §12.7.4, and acceptance item 4 is corrected.

**Tracked refinements (carried to implementation; none authorized for removal):**

| # | Refinement |
|---|---|
| FR1 | Unconfirmed transactions stay Not confirmed. They may raise a commissioner reconciliation alert, never an approval request |
| FR2 | The Cap Plan comparison shows contract salaries and penalties separately; their combined impact belongs in the cap calculation |
| FR3 | Roster construction (R03-6, drawn only in part) stays a tracked requirement |
| FR4 | Four Workbench capabilities not drawn in the study stay tracked requirements: Compare teams, scoring history, byes, and Cap Plan › Seasons |
| FR5 | If cut now is visible by default in the standard roster view (the study drew it off; FV1-Q2 governs) |

**The Front Office visual review is closed.** Next: V7 Market and V8 Auctions, reconciled against every approved R07 and R08 ruling before presentation.

### A.11 · V7 Market and V8 Auctions: reconciled, then presented (2026-12-18)
Both areas were reconciled against every approved ruling before any evidence was made, as FV1's process rule requires. The full tables are kept privately with the studies.

| Area | Items checked | Regression | Omission | Partial | Conforms | Not shown | Still partial after the fixes |
|---|---|---|---|---|---|---|---|
| V7 Market (R07, Market–Auctions boundary, P5 cross-area) | 89 | 27 | 14 | 32 | 13 | 2 | Profile and Compare not drawn; table controls are static |
| V8 Auctions (R08 AU1–AU12, AU9-Q, D6, P51, P5 cross-area) | 70 | 23 | 12 | 23 | 10 | 2 | Per-event bookmarks; research columns; commissioner Configuration and Recovery listed but not drawn |

**Market regressions corrected:**
- **Navigation:** the old study said "Free Agent Auction" in the navigation.
- **Bid previews:** the old study showed only first-choice results. The preview now shows every outcome, with the open spot and each drop counted once.
- **Over-cap plans:** the old study had a server refusal. Now there is a warning at submit, and MFL refuses at the run.
- **Bid results:** another team's win is no longer labeled Confirmed proof. Explanations are Confirmed, Inferred or Unknown.
- **Privacy:** the old study described a server snapshot of bid plans.
- **Trade lineup impact:** the summed-points estimate is replaced by a server replay of both teams' legal lineups.
- **Trades after the deadline:** the Offers frame was dated after the deadline. It is now a labeled Nov 24 scenario.
- **Data:** the old study used the Dec 15 capture labeled as later dates.

**Auctions regressions corrected:**
- **Navigation:** the old study said "Free Agent Auction" in the navigation, and its tabs were wrong.
- **Needs You:** it was hard-coded. Now the FAA replay shows 1, matching Home frame 11, and the ERA replay shows 0, matching Home frame 10.
- **Cut-then-rebid:** it was labeled "commissioner-enforced", and the pre-auction reset was still there (AU9-Q).
- **Cutdown deadline:** it said 3 days before; it is now 48 hours (AU10).
- **Target prices:** they were missing.
- **ERA money:** it said "MFL cap only" (AU11).
- **ERA clock:** it reset on each new high bid (AU12).
- **Outcome terms:** they weren't the approved set.
- **"Lot":** it appeared 18 times and is removed.

**Cross-page fix:** Home frame 11 now labels roster salaries "at least $262,000", because the same two salaries are unrecoverable.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **MV1** | Final visual approval of Market (V7) | Approve; the open points from the reconciliation go one at a time | **Fully approved with refinements 2026-12-18 (§A.11a), with MV1-Q1..Q7** |
| **AV1** | Final visual approval of Auctions (V8) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-18 (§A.11a), with AV1-Q1..Q6** |

### A.11a · MV1 and AV1 rulings (Keith, 2026-12-18): 15 rulings, all approved

| Decision | Ruling |
|---|---|
| **MV1** Market visual direction | Fully approved with refinements |
| **MV1-Q1** Terminology | Fully approved |
| **MV1-Q2** Trade acceptance and execution | Fully approved |
| **MV1-Q3** Blind bidding statuses | Fully approved |
| **MV1-Q4** Market Trends | Fully approved |
| **MV1-Q5** Trade deadline | Fully approved |
| **MV1-Q6** Recently Released | Fully approved |
| **MV1-Q7** Historical traded salaries | Fully approved |
| **AV1** Auctions visual direction | Fully approved with refinements |
| **AV1-Q1** Needs You obligations | Fully approved |
| **AV1-Q2** Nomination allowances | Fully approved |
| **AV1-Q3** Auction transaction statuses | Fully approved |
| **AV1-Q4** Auction day numbering | Fully approved |
| **AV1-Q5** ERA bidding clocks | Fully approved |
| **AV1-Q6** Results layout | Fully approved |

**MV1 refinements.**
- Reduce explanatory clutter. Technical notes move into contextual help or documentation.
- Research stays objective, with no owner-management advice.
- Complete the shared Player Profile and Compare integration.
- Clearly separate confirmed cap room, projected cap room and unresolved penalties.
- Preserve all previously approved functionality and implementation validation requirements.

**MV1-Q1 (terminology).**
- An owner's decision on a trade offer: **Reject offer** (action) and **Rejected** (status).
- **Declined** is reserved for authorized commissioner exception requests.
- **Not changed** and **Not confirmed** keep their FV1-Q1 meanings.

**MV1-Q2 (trades).** Acceptance and execution are separate statuses.
- **Acceptance:** Awaiting acceptance · Partial acceptance — awaiting a response from [Franchise] · Accepted · Rejected.
- **Execution:** Completed · Trade incomplete — processing issue · Not confirmed · Not changed.
- The commissioner does not approve trades. Commissioner involvement is limited to troubleshooting and resolving technical exceptions.
- **Incomplete transactions:**
  - identify which operations succeeded;
  - notify affected parties;
  - preserve the agreed terms;
  - prevent duplicate submissions and automatic reversals.
- This supersedes the study's "Partly applied", and "Applied" for trades.

**MV1-Q3 (blind bids).**
- Statuses: Draft · Submitted · Submission not confirmed · Processing · Won · Not won · Cancelled.
- Submitting a bid does not mean the player was acquired.
- Bid privacy is preserved. Reasons for unsuccessful bids are never invented.

**MV1-Q4 (Market Trends).**
- A secondary view under Results; no fifth primary tab.
- Candidate reports:
  - historical winning bids by position;
  - weekly waiver spending;
  - franchise acquisition activity;
  - average and median acquisition costs;
  - production after acquisition;
  - historical trade activity;
  - seasonal acquisition trends.
- It reuses authoritative components from Statistics and the League Reports Library.
- It stays hidden until the data and calculations are validated. Not a launch blocker.

**MV1-Q5 (trade deadline).**
- Outstanding and partially accepted offers can no longer be accepted once the official deadline passes. This is enforced server-side.
- Expired offers stay in history, and private unsubmitted drafts are kept.
- Expired offers are never reactivated or resubmitted automatically. Owners may recreate them when trading reopens, with fresh validation.
- Any unresolved execution that began before the deadline is verified.
- MFL's actual behavior must be confirmed before an offer is shown as cancelled.

**MV1-Q6 (Recently Released).**
- A predefined Free Agents filter, not a duplicate permanent table.
- Fields:
  - player and position;
  - releasing franchise;
  - release time;
  - previous contract;
  - acquisition eligibility;
  - next eligible acquisition window;
  - available statistics.
- Factual notifications are allowed and available equally to all owners. Acquisition recommendations are not allowed.

**MV1-Q7 (historical traded salaries).**
- Four labels: Verified amount · Verified $0 · Amount not verified · Not available.
- Missing amounts are never assumed to be zero.
- Historical trades are preserved, incomplete financial reports are identified, and records are reconciled where possible.
- For new trades, authoritative financial calculations remain mandatory before execution.

**AV1 refinements.**
1. **Spending power.** One authoritative maximum bid for the selected player. Expandable details show:
   - current cap commitments;
   - private maximum proxy commitments;
   - required roster reserves;
   - remaining roster requirements;
   - the effect of acquiring the player.

   This follows AU3 and D6.
2. **Bid validation example (PDF page 7).** A historical upper-bound estimate cannot establish that a $4,000 bid is affordable. The replay shows Not verified, and real bidding requires authoritative server-side validation.
3. **Live usability.**
   - Countdowns and spending power stay visible while scrolling.
   - Filters: All players, Leading, Outbid and Watchlist.
   - Submitting a bid is clearly distinct from winning a player.
   - Less explanatory clutter during live events.
   - A visually distinct commissioner workspace.
4. **Privacy.** An owner's maximum proxy bid is private; other owners see the public current bid only. Commissioner tools, reports and exports never reveal private proxy maximums.

**AV1-Q1 (Needs You).**
- Roster-construction needs are separate from genuine league obligations.
- An incomplete roster during the auction is not automatically a required action.
- Mandatory nominations and applicable official compliance deadlines are required actions.
- Outbid notifications stay optional.
- Reconciled across Home, Auctions and the global Needs You count.

**AV1-Q2 (nomination tracker).**
- A league-wide factual tracker showing:
  - nominations completed;
  - remaining nomination allowances;
  - the next nomination window;
  - required versus optional nominations.
- It respects each auction's rules, including the final-day nomination waiver.
- No violation is declared before its deadline. Official penalties and rulings stay separate.

**AV1-Q3 (auction statuses).**
- Statuses: Nominated · Bid placed · Leading · Outbid · Won · Not won · Not confirmed · Not changed.
- Routine nominations and bids need no commissioner approval.
- An unconfirmed transaction is never retried automatically. An acquisition is never shown as successful before verification.

**AV1-Q4 (day numbering).**
- Auction day numbers are factual context and never imply a fixed duration.
- The final nomination deadline is distinct from the end of bidding. After nominations close, the page shows "Final bidding underway".
- The ERA may show its defined windows (for example, Window 4 of 6).
- All dates and closing times come from authoritative sources.

**AV1-Q5 (ERA bidding clock).**
- The existing 36-hour bidding rule is preserved.
- TEST ENV verifies MFL behavior for:
  - initial nominations;
  - new leading bids;
  - proxy maximum increases;
  - unsuccessful competing bids;
  - bids near closing;
  - Desktop and Mobile synchronization;
  - connection interruptions.
- MFL's confirmed closing time governs the live display. If MFL contradicts the approved rule, the discrepancy returns to Keith before implementation.

**AV1-Q6 (Results).**
- Three secondary views: My Results · League Results · Auction Summary. My Results is the default for signed-in owners.
- Searchable and sortable acquisition information, franchise comparisons, appropriate charts, and links to the shared player and franchise profiles.
- Original winning bids are kept separate from later contract elections and salary schedules.
- Historical comparisons use the shared History and League Reports Library components.
- Factual only: no management advice and no owner grades.

**Scope.** These approvals cover design and visual direction only. They do not authorize implementation, merging, deployment, league-rule changes or Gate 1B closure. All R07 and R08 approvals not explicitly superseded above are preserved.

**Open points the rulings did not address (kept, not re-asked):**
- the Market Restricted state, which has no known in-season case and stays generic;
- Needs You reconstruction in scenario frames, which is disclosed per frame.

### A.11b · MV1 and AV1 refinements applied (2026-12-18); the Market and Auctions visual reviews are closed
Each ruling was reconciled against the frames before the evidence was rebuilt. The tables are private, next to each study: 37 MV1 rows and 32 AV1 rows, appended to the earlier 89- and 70-item tables.

**Market (MV1 and MV1-Q1 to Q7).** Before: 12 regressions, 8 omissions, 10 partials. All corrected.
- **Cap strip:** split into confirmed 2026 room ($19K, MFL, Dec 17), projected room after the submitted group, and unresolved (Shipley's 2027 drop penalty, not yet posted).
- **Technical notes:** moved into a collapsed "How this works".
- **New frame 12:** the shared player profile and a three-player Compare.
- **New frame 1b:** the Recently released (14) filter with the eight MV1-Q6 fields. Fields not captured show Not verified or Not captured, never invented.
- **Bid groups:** use the MV1-Q3 statuses. A stale edit keeps the earlier submitted version.
- **Trades:**
  - separate acceptance and execution statuses;
  - Reject offer;
  - offers open at the deadline are kept as "Expired at deadline — no longer eligible", never "cancelled";
  - an incomplete three-team trade lists which steps succeeded.
- **Market trends:** removed.
- **History:** receipts read Completed, with "Amount not verified" for traded salary.

**Auctions (AV1 and AV1-Q1 to Q6).** Before: 9 regressions, 4 omissions, 12 partials. All corrected.
- **Money:** one maximum bid for the selected player (an upper bound in the replay), with collapsed details for commitments, private maximums, reserves, remaining needs and the effect of the acquisition.
- **Bid-sheet check:** now "Affordability: Not verified".
- **Room:**
  - a pinned bar keeps the countdown and the maximum visible (new frames 1b and 8b);
  - All players / Leading / Outbid / Watchlist filters;
  - "Submitting is not winning" is stated.
- **Commissioner workspace:** a distinct band; private maximums never appear.
- **Needs You:** 0 in every frame. The short roster shows as roster-construction information.
- **Statuses:** the eight AV1-Q3 statuses, with no Held or Declined.
- **Day numbers and clocks:** "day 5", never "of 10"; Final bidding underway after nominations close; ERA Window n of 6.
- **Results:** three views (new frames 6b, 6c and 11b), with charts drawn from the study's real data.

**Home, made consistent across pages.**
- **Frame 11:** Needs You 0. The roster construction is information. The maximum bid is ≤ $8,000 for the player selected in the room, matching the Auctions room at the same moment: $300,000 − ≥ $262,000 − $9,000 − $18,000 − $3,000.
- **Frame 10:** Leading.
- **Frame 4:** confirmed 2026 cap room labeled apart from provisional 2027 and the unresolved penalty. The pending group reads "Submitted".

**Spelling.** The status is written "Canceled" under the standing American-spelling rule. The ruling text spells it "Cancelled". This is a spelling choice, not a change of term.

**Still partial (recorded, not blocking):**
- Market table controls are drawn, not working.
- The profile's Game log, Contract history and News tabs aren't drawn.
- Auctions League Results lists 8 of 182 acquisitions.
- Watchlist counts aren't drawn.

**Not verified:** contrast, real Safari, keyboard behavior, a real phone, and signed-in MFL behavior.

**Routed to TEST ENV:** shared note, 2026-12-18 (R07 §18, R08 §14).

**Closed:** the V7 Market and V8 Auctions final visual reviews. Implementation validation, Gate 1B closure, merging and deployment remain unauthorized.

**Next:** V4 Game Day, reconciled against R04 and every later ruling before its evidence is presented.

### A.12 · V4 Game Day: reconciled, then presented (2026-12-18)
The study was reconciled before any evidence was made. 103 approved items were checked against the old Game Day studies, the R04 study and the direction-board frame. The sources were:
- R04 G1–G6, §7–§12, and the P34 checklist;
- P5 CR1–CR12, CR-A and VD1–VD3-F;
- HV1;
- FV1-Q1;
- MV1/AV1 cross-cutting rules: Needs You counts obligations only, and help is contextual.

**Before:** 45 conform · 10 regressions · 17 omissions · 24 partial · 7 not shown (behavior only).

**Regressions corrected:**
- "Best projected" → **Optimal Lineup** (G1).
- The taxi sheet's "Recorded for commissioner" → FV1-Q1 terms, with routine promotions executing directly. Its roster moved from the Dec 15 figure (30 of 30) to Dec 17 (29 of 30).
- The old navy palette and uppercase badges → the approved look.
- A hard-coded Needs You count → 0, derived from a legal saved lineup.
- Inline notes → collapsed help.
- Full starter-scoring report inside Game Day → a compact comparison with a link to the report.

**Omissions drawn:**
- Optimal Lineup: accept or reject each change, the tiebreak rule, and Mobile 2.0 shown as plan only.
- Clear unlocked, with Undo and Discard, and confirmation of an incomplete lineup.
- "No byes remain".
- Win chance: the withheld state, the separate live gate, and its reuse on the Scoreboard and for hypothetical lineups.
- Fresh, stale and unavailable states.
- Week navigation, matchup detail and the off-season state.

**Still partial (8):**
- the future-week editor;
- the recent-4 column;
- the bye and eliminated playoff-strip variants (Home frame 5 has them);
- the off-season values;
- box score by unit;
- bye-coverage drill-down;
- the Needs You categories for bye coverage;
- 1440 and 2560 widths.

**Data:** MFL public exports, read Fri Dec 18, 1:53 PM ET:
- Week 15: Real Deal Creel 0.0 at Pure Greatness 14.0; projected 189.4 vs 197.9; Optimal Lineup 192.7 (+3.3);
- brackets, injuries and byes;
- Week 14 final, including the hindsight review;
- Week 13 live replay from the Dec 15 capture.

Staged changes, save outcomes and the Week 15 win chance (no pre-kickoff snapshot) are labeled Sample.

**Open points (presented one at a time after GV1):**
1. Questionable starters in Needs You. Home frame 4 counts them; canon §G3 and AV1-Q1 suggest not.
2. "Couldn't confirm" (R04) vs "Not confirmed" (FV1-Q1).
3. Opponent lineup visibility before kickoff (the league's on-site setting is not verified).
4. Win-chance snapshot basis.
5. "Recorded" vs "Held for commissioner" in the taxi sheet.
6. Hawktuah Bowl placement-game names.

The full list and the reconciliation table are private, next to the study.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **GV1** | Final visual approval of Game Day (V4) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-18 (§A.12a), with GV1-Q1..Q7** |

### A.12a · GV1 rulings (Keith, 2026-12-18): eight rulings, all approved

| Decision | Ruling |
|---|---|
| **GV1** Visual direction | Fully approved with refinements and Mobile lineup arrangement parity |
| **GV1-Q1** Questionable starters | Fully approved |
| **GV1-Q2** Unconfirmed submissions | Fully approved |
| **GV1-Q3** Opponent lineup visibility | Fully approved |
| **GV1-Q4** Win-probability snapshots | Fully approved |
| **GV1-Q5** Late-processing lineup review | Fully approved, subject to league vote |
| **GV1-Q6** Placement-game names | Fully approved |
| **GV1-Q7** Lineup slot ordering | Fully approved |

**GV1 refinements.**
- Clearly identify whose score, projected margin and win probability is shown. Correct the ambiguous "Trailing by 14.0" under the leading opponent's score.
- Scores, the next kickoff, unsaved-change indicators and submission controls stay accessible while scrolling.
- Position filters and collapsible bench sections.
- Locked and unlocked players clearly distinguished.
- When a transaction is unconfirmed, "Check submission status" replaces premature retry controls.
- Unsaved lineup changes survive live-score refreshes.
- Incomplete projection coverage is identified. A missing projection is never shown as zero.
- Scoreboard win-probability placement reconciled against the earlier R04 rulings.
- All eight outstanding partials and the existing implementation validation criteria are preserved.

**Mobile lineup arrangement parity.**
- Desktop follows the approved Mobile arrangement logic.
- On submission, earlier-kickoff players go into eligible position-specific slots wherever possible, keeping Flex, Superflex and Defensive Flex for later-kickoff players.
- Selected starters are never changed and locked players are never moved.
- One shared engine.

**GV1-Q1 (Needs You).**
- Questionable starters are injury alerts, not required lineup obligations.
- Doubtful players get prominent warnings. They count as required only when league rules require action.
- Out players, bye-week starters and empty slots count when they create a rule-defined obligation.
- Approved Discord reminders are preserved.
- Reconciled across Home, Game Day and the global count.

**GV1-Q2 (unconfirmed submissions).**
- **Applied:** MFL confirms the submitted lineup.
- **Not confirmed:** the outcome can't be verified.
- **Not changed:** it is confirmed that the requested changes didn't occur.
- The requested changes are preserved. The original transaction is verified before another submission is allowed.
- This supersedes R04's "Couldn't confirm".

**GV1-Q3 (opponent lineups).**
- Existing MFL visibility rules are preserved.
- Owners see their own submitted lineups and private drafts.
- Opponent submitted lineups follow the league's visibility settings.
- Opponent unsaved changes stay private.
- No indirect exposure through projections, APIs, notifications or snapshots.
- Desktop and Mobile parity is validated through TEST ENV.

**GV1-Q4 (win probability).**
- **Two separate measures:**
  - **Pre-kickoff:** an immutable snapshot taken before the matchup begins. It keeps the lineups, projection inputs, timestamp and model version.
  - **Live:** an updated estimate from actual scores and remaining projections.
- A missing pre-kickoff estimate is never reconstructed from post-kickoff information.
- Estimates are clearly distinguished from facts.
- Each model is validated separately. Unvalidated measures are withheld, and the earlier analytics gates are preserved.
- Historical movement and model-accuracy reporting are possible future enhancements.

**GV1-Q5 (late-processing lineup review).**
- A new proposed league feature, developed separately, disabled in production until a league vote approves it.
- Commissioner setting, default Off.
- **Recorded for each submission:**
  - the owner's timestamp;
  - an independently verifiable server receipt;
  - the exact lineup;
  - the official kickoff;
  - MFL's response and reason.
- **Qualifying cases:** verified submissions received in the final 60 seconds before kickoff that MFL rejects for processing timing are preserved. They go to an auditable commissioner review once enabled.
- **Safeguards:**
  - the original submission can't be modified;
  - device timestamps are never the only evidence;
  - an MFL lock is never overridden automatically;
  - a genuinely late submission never qualifies.
- This is not a deadline extension. Routine lineup actions, taxi promotions and IR activations still execute directly.
- Tracked separately from Gate 1B and the implementation roadmap: **#1762**.

**GV1-Q6 (placement games).**
- The UPS Championship and Hawktuah Bowl identities are kept.
- Placement games get descriptive names unless a league-approved name exists.
- Draft-pick implications are shown separately, from verified rules, with projected outcomes distinguished from the officially finalized draft order.
- Terminology is consistent across Home, Game Day, League and Rookie Draft.

**GV1-Q7 (shared lineup arrangement).**
- The existing Mobile functionality is the authoritative starting point.
- All selected starters are preserved.
- Position eligibility and kickoff locks are respected.
- Earlier kickoffs take position-specific slots; later kickoffs keep the flex flexibility.
- Ordering is deterministic.
- Reconstructed display positions are distinguished from the positions MFL actually records.
- Desktop never recreates the logic independently.

**Scope.** Design direction only. Production implementation, merging, deployment, league-rule changes and Gate 1B closure are not authorized. Earlier R04 rulings not explicitly superseded are preserved.

**Applied across pages (2026-12-18):**
- **Home frames 3 and 4:** questionable starters are shown as an "Injury alert", not counted, so Needs You is 0 in frames 3–5.
- **Home frame 6:** keeps its urgency example with a rule-defined obligation (an empty starting slot, labeled SAMPLE).

### A.12b · GV1 refinements applied (2026-12-18); the Game Day visual review is closed
The study was reconciled against GV1 and GV1-Q1 to Q7 first: 21 rows were added to the private table. Before: 5 regressions, 3 omissions, 10 partials and 3 preserve items. All are drawn or preserved.
- **Whose numbers:** every score, margin and win chance names its franchise ("Real Deal Creel trails by 14.0").
- **Scrolling (new frame 1b):** a pinned bar keeps both scores, the next kickoff, "2 unsaved changes · kept during refresh" and the save controls in view.
- **Lineup tables:**
  - position filters;
  - collapsible Bench, Taxi and IR;
  - "Locked · kicked off" vs "Unlocked";
  - missing projections show as "— No projection", with a coverage count.
- **Unconfirmed save:** the only action is "Check submission status".
- **Win chance:**
  - Week 15 pre-kickoff is **Not available**, because no snapshot was recorded before Thursday's kickoff; it is not reconstructed.
  - Live is withheld (not validated).
  - Week 13 replay figures are labeled Sample.
  - The Scoreboard column matches R04 G4.
- **Shared arrangement (new frame 3b):** computed with the existing shared engine that Mobile uses (`site/shared/lineup_flex.js` `arrange()`, called from `site/m/views/lineup.js`), run read-only on the real Week 15 starters.
  - Rousseau (Sat 8:20 PM) takes a DL slot, Mafe the other DL, and Crosby (Sun 4:25 PM) Def flex.
  - Same starters; no locked player moves.
  - Marked as display order, since MFL records starters, not slots.
- **Engine finding (routed to TEST ENV):** players with the same kickoff can swap display slots on a second pass, which contradicts the engine's stated idempotence. Starters never change. Not fixed here.
- **Placement games:** "7th-place game", "5th-place game" and "3rd-place game". Pick implications are in their own table, marked Projected vs Official.
- **Late-processing review:** appears only as a collapsed help line saying it is proposed and Off (#1762).
- **Home, made consistent:** "7/8 Game" is now "7th-place game", with picks marked projected (frames 3–5). Questionable starters are injury alerts (§A.12a). Home shows no win chance.

**Still partial (preserved):** the eight R04 items:
- future-week editor;
- recent-4 column;
- bye and eliminated strip variants;
- off-season values;
- box score by unit;
- bye drill-down;
- bye Needs You categories;
- 1440 and 2560 widths.

**Not verified:** the league's opponent-visibility setting, contrast, real Safari, keyboard behavior and signed-in behavior.

**Closed:** the V4 Game Day final visual review. **Next:** V6 Statistics, reconciled first.

### A.13 · V6 Statistics: reconciled, then presented (2026-12-18)
**Reconciliation.** Done before any evidence was made: 118 approved items, checked against the old Statistics and R06 studies and the direction-board frame. The sources were R06 ST1–ST7 and every later R06 section, P5 CR and VD, and the MV1, AV1 and GV1 cross-cutting rules. Players, Game Day and League were included where they touch Statistics.

**Before:** 44 conform · 19 regressions · 20 omissions · 26 partial · 9 not shown (behavior only).

**Regressions corrected:**
- Elite / starter / dud tiers had been drawn as live columns. ST4 approved them as a direction only, so they now read "Not available"; Boom% and Bust% are unchanged.
- Snap share and defensive opportunity now read "Source review" (ST6).
- Points rank and PPG rank sit side by side.
- "Regular season" is the default label; games are "MFL score weeks".
- Saved views are browser-local and private, not "saved per owner".
- Movers say signals, not causes.

**Omissions drawn:**
- secondary views under More views;
- Records and Methods;
- points per week;
- starter scoring at its League › Franchises home;
- freshness, empty, stale and unavailable states.

**Still partial:**
- table controls drawn, not working;
- Watchlist round trip;
- percentile columns;
- the Points against, Schedule, Pace and ADP views;
- the production-splits table;
- 1440 and 2560 widths;
- the loading state.

**Data:**
- MFL public exports read Fri Dec 18, 3:14 PM ET: 2026 and 2025 weekly scores through Week 14.
- nflverse box scores from Dec 16; movers and waiver lenses computed Dec 16, with ownership re-read Dec 18.
- The figures reproduce R06 and R04 exactly.
- Since Dec 15, MFL changed 14 Week 14 scores and added 4 rows.

**Open points (one at a time after SV1):**
1. Whether the snap-based lenses launch before the source review (#1757).
2. Boom% and Bust% values weren't captured.
3. Auction path for seven other contract types (Not verified).
4. Owner credit on records, pending League LG5.
5. The server's "can you acquire him" answer (Not verified).
6. A visible correction trail.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **SV1** | Final visual approval of Statistics (V6) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-18 (§A.13a), with SV1-Q1..Q4 and Q6; SV1-Q5 deferred (parking lot P62)** |

### A.13a · SV1 rulings (Keith, 2026-12-18): six approved, one deferred
ChatGPT independently reviewed the 23-page Statistics study first.

| Decision | Ruling |
|---|---|
| **SV1** Visual direction | Fully approved with refinements |
| **SV1-Q1** Snap-based research | Fully approved |
| **SV1-Q2** Boom% and Bust% | Fully approved |
| **SV1-Q3** Contract expiration and auction paths | Fully approved |
| **SV1-Q4** Historical owner credit | Fully approved |
| **SV1-Q5** Waiver eligibility verification | **Deferred**: parking lot P62, a focused discussion before implementation |
| **SV1-Q6** Statistical correction history | Fully approved |

**SV1 refinements.**
- Reconcile the full ranking population with filtered result counts. The running-back frame said 158 with an MFL score and 109 meeting the seven-game minimum, but its footer said 158.
- Reconcile the minimum-game filter in Waiver candidates. Two players showed two games under a three-game minimum.
- Distinguish NFL appearances from MFL scoring weeks wherever both apply.
- Source restrictions apply to derived rankings, filters and signals, not only to visible columns.
- Player names and key ranks stay visible during horizontal scrolling.
- Opening a player profile preserves filters, sorting and scroll position.
- Weekly heat maps are understandable without relying on color alone.
- Owners can inspect individual players and the underlying values in charts.
- All outstanding partial screens and implementation requirements are preserved.
- Nothing here authorizes publishing unapproved advanced analytics.

**SV1-Q1 (snap-based research).**
- The planned snap-based capabilities are preserved, and the source review (#1757) is prioritized.
- Cleared measures launch independently.
- Snap-based metrics, and every ranking, filter and signal derived from them, are withheld until the sources are cleared.
- Once cleared, Statistics, Players and Market use the same authoritative data.
- Snap clearance does not block the rest of Statistics.

**SV1-Q2 (Boom% and Bust%).**
- The existing measures stay, with their current definitions, until replacements are formally approved.
- The elite, starter-level and dud-week classifications continue in Advanced Analytics (#1759).
- Existing and proposed methods are compared on historical evidence before anything is retired.
- No new thresholds or formulas are approved.

**SV1-Q3 (contract expiration and auction paths).**
- Factual contract research uses the authoritative Front Office contract and eligibility engines.
- **Kept distinct:**
  - expiring contracts;
  - available retention options;
  - tag eligibility;
  - rookie extension eligibility;
  - potential auction entry;
  - confirmed auction eligibility;
  - unverified contract circumstances.
- Filters: contract type, expiration year, salary, remaining years, production and franchise.
- An expiring contract is never classified automatically as auction-bound.

**SV1-Q4 (historical owner credit).** The R10-LG5 owner-centric model applies throughout Statistics.
- Historical accomplishments are credited to the owner responsible at the time.
- An owner's career combines their franchise names across renames.
- A former owner's history stays separate from later owners of the same franchise.
- Production while rostered is distinguished from production while started.
- One authoritative ownership registry.
- Owner names are shown to signed-in league members; personal information is protected from outsiders.

**SV1-Q5 (waiver eligibility verification): deferred.**
- No final ruling. It is in the parking lot (P62) for a focused discussion before implementation.
- The approved Market and Statistics boundaries stay as they are: "not on a roster" is a fact, and only Market's server check answers whether a team can act.
- The deferral does not approve a new acquisition workflow.

**SV1-Q6 (statistical correction history).**
- One centralized, auditable Stat Corrections history, reached from Statistics and the League Reports Library.
- **Each record keeps:**
  - the original value;
  - the corrected value;
  - the source;
  - the detection date.
- Verified corrections flow automatically into the affected rankings, PPG and historical reports.
- Affected matchup results, standings and playoff implications are identified.
- Official scoring corrections are distinguished from internal data or calculation fixes.
- Historical corrections are preserved where supporting records exist.
- The primary Statistics tables stay uncluttered.
- One shared correction record serves the whole site.

**Preserved gates.** Advanced Analytics (#1759), xFP (#1758), historical coverage (#1307) and the data-source approvals (#1757) are unchanged.

**Scope.** Design direction only. Production implementation, merging, deployment, new analytical methods and Gate 1B closure are not authorized. Earlier R06 rulings not explicitly superseded are preserved.

### A.13b · SV1 refinements applied (2026-12-18); the Statistics visual review is closed
The study was reconciled against SV1 and SV1-Q1..Q6 first: 33 rows were added to the private table. Before: 5 conform, 3 regressions, 13 omissions, 10 partial and 2 not shown. All are drawn or preserved.
- **Counts:** every table has a Show control ("Meets the 7-week minimum" | "All with an MFL score"), and its footer names the group the rows come from. Running backs: "Rows 1–22 of 109 shown · 49 below hidden · Show all 158".
- **Minimum games:** Waiver candidates shows 2 players and hides the 2 below the 3-week minimum with a count. The Movers and Waiver candidates counts are MFL score weeks (weeks with an MFL score row), and are now labeled that way.
- **NFL games vs MFL score weeks:** headers read "G · MFL wks" or "G · NFL games". Per-game usage divides by NFL games. The profile game log and Compare show both.
- **Snap-based sources (SV1-Q1):** IDP rising is measured by defensive snaps, so 5 IDP rows are withheld from Waiver candidates. Two snap-derived Movers signals and the Role change lens read Source review. Snap filters are drawn disabled. Methods lists everything withheld.
- **Scrolling and return:** checkbox, ranks and player stay frozen (new frame 1b at 1024 px, scrolled). The profile crumb returns to the same row with filters and sort kept.
- **Without color:** heat-map cells carry text (T12, T24, BYE, INA, IR, —, 0.0, a minus sign). The finish strip uses bar heights and offers "View as numbers". Grayscale checks are included.
- **Charts:** a Value chart point opens its tooltip (player, team, salary, PPG, MFL score weeks), a merged point expands to its list, and a Chart | Table toggle is drawn.
- **Boom% and Bust% (SV1-Q2):** unchanged; tiers read "In development · Advanced Analytics · not approved", with no numbers.
- **Contract research (SV1-Q3):** the seven contract circumstances are separate columns, with six filters. Engine-dependent eligibility reads "From Front Office engine · Not verified here". Confirmed auction eligibility reads Not verified.
- **Owner credit (SV1-Q4):** Records show owner credit as Not verified (the ownership registry was not read), and split points while rostered from points while started. An owner-career panel across a franchise rename is labeled Sample.
- **Waiver eligibility (SV1-Q5, deferred):** the boundary is unchanged, with a one-line "parked" note.
- **Stat Corrections (SV1-Q6), new frame 15:** 18 real corrections found Dec 18 (14 changed Week 14 scores and 4 added rows since the Dec 15 read). 4 touched a UPS starter on 3 franchises; no matchup result changed; playoff seeding reads Not verified. Primary tables show only a small marker (once, on the DL tie it created).

**Still partial (preserved):** table controls drawn, not working; Watchlist round trip; percentile columns; the Points against, Schedule, Pace and ADP views; the production-splits table; 1440 and 2560 widths; the loading state.

**Not verified:** owner credit values, eligibility answers from the Front Office engine, confirmed auction eligibility, playoff-seeding effects of corrections, contrast, real Safari, keyboard behavior and signed-in behavior.

**Routed to TEST ENV:** snap-source review (#1757), ranking populations, Boom% and Bust% comparison (#1759), the Front Office eligibility engine, the ownership registry, the shared correction record, and P62.

**Closed:** the V6 Statistics final visual review. **Next:** V5 Players, reconciled first.

### A.14 · V5 Players: reconciled, then presented (2026-12-18)
**Reconciliation.** Done before any evidence was made: 156 approved items. The sources were R05 PL1–PL7, §8–§14 and P40 (groups A–G), P44–P46, the #1756 profile defects, R10 LG5, and the cross-area rulings through SV1 (R06 §17).

**Before:** 30 conform · 24 regressions · 44 omissions · 47 partial · 11 not shown (behavior only).

**Regressions corrected:**
- a fixed Needs You count;
- "Free Agent Auction" in the navigation;
- a permanently disabled News tab;
- unsourced history lines;
- uncleared headshots;
- players with no MFL score shown as zero;
- snap data before #1757 clears;
- the #1756 defects.

**Frames:** 15, plus 9 width and theme variants:
- Browse;
- free agents and presets;
- profile Overview, Performance, Game log, Contract and History;
- the full-page profile;
- Compare (four players and two);
- Watchlist and its privacy;
- Injuries;
- the blind-bid sheet;
- the defects, states and identity fallbacks.

**Still partial:**
- the rookie prospect view (carried to V9);
- the exact names of the eight acquisition states and the six injury scopes, which are not enumerated in the record;
- the Front Office contract model;
- contract history before 2025 (#1355);
- table controls drawn, not working;
- 1440 and 2560 widths and Mobile layouts;
- P44 and P45 (parked);
- two column sets;
- practice participation (no source).

**Data:**
- MFL weekly scores read Fri Dec 18, 3:14 PM ET;
- rosters, contracts and injuries read Dec 18, 1:53 PM ET;
- trades and auctions from Dec 15;
- nflverse from Dec 16;
- Watchlist content is Sample.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **PV1** | Final visual approval of Players (V5) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-18** (§A.14a) |

### A.14a · PV1 rulings (Keith, 2026-12-18): all six fully approved
ChatGPT independently reviewed the 25-page Players study first.

| Decision | Ruling |
|---|---|
| **PV1** Final visual approval | Fully approved with ChatGPT's refinements |
| **PV1-Q1** Acquisition eligibility and injury filters | Fully approved |
| **PV1-Q2** Contract classification and salary accuracy | Fully approved |
| **PV1-Q3** Injury expected-return dates | Fully approved |
| **PV1-Q4** Practice participation | Fully approved |
| **PV1-Q5** Stat corrections | Fully approved |

**PV1 refinements.**
- Preserve NFL team branding within player profiles. Headshots are introduced once an approved image source is available.
- Frame 14: the Submit bid button was drawn enabled. Submission must satisfy the applicable live Market eligibility checks.
- Commissioner franchise switching never exposes or modifies another owner's private Watchlist.
- Contract information reconciles with Front Office's authoritative calculations.
- Internal issue numbers, development terminology and redundant explanatory text are removed from owner-facing screens.
- The outstanding accessibility, responsive layout and browser validation requirements are retained.

**PV1-Q1 (eligibility and injury filters).**
- **The eight acquisition states:** Bid · Add · Locked · Restricted · On a UPS roster · May enter auction · In auction pool · Not verified.
- Ownership is distinguished from trade eligibility.
- All actionable eligibility comes from the authoritative server.
- **The six injury filters:** All players · UPS rostered · My roster · Free agents · Watchlist · Recently changed.
- Shared definitions across Desktop and Mobile.
- Injury alerts alone do not count toward Needs You.

**PV1-Q2 (contracts).**
- The Jaxon Smith-Njigba discrepancy is investigated through the existing contract reconciliation workstream.
- Recorded MFL information is preserved. Contracts are derived independently from historical transactions and the applicable rules.
- The original contract structure is distinguished from the remaining salary schedule.
- Discrepancies are flagged, never silently corrected.
- One authoritative contract record serves every destination.
- A data validation issue, not a visual design blocker.

**PV1-Q3 (expected-return dates).**
- Distinguish confirmed return dates, estimates, unconfirmed MFL dates, known placeholders and unavailable information, each with source and date.
- A passed expected-return date never implies the player is healthy.
- Injury designation, UPS roster status and lineup eligibility stay separate.

**PV1-Q4 (practice participation).**
- A chronological practice participation timeline is approved once a reliable, authorized source is established.
- It distinguishes full participation, limited participation, did not practice and missing reports, with source and date.
- It is reused across the relevant destinations without inferring availability.
- A staged enhancement (parking lot P63), not a launch blocker.

**PV1-Q5 (stat corrections).**
- One shared, auditable correction record distinguishes:
  - official MFL scoring corrections;
  - internal UPS data corrections;
  - underlying statistical source corrections;
  - unclassified corrections.
- **Each record keeps:** original and corrected values, player, season, week, statistic, source, detection date and verified downstream impact.
- The latest verified figures display normally; correction history is available from the player Game Log and the shared reporting catalog.
- The SV1-Q6 ruling applies. A complete historical correction inventory is not required before launch.

**Preserved.** Every earlier R05 and cross-area ruling. SV1-Q5 stays deferred (P62).

**Scope.** Design direction only. Production implementation, merging, deployment and Gate 1B closure are not authorized. PR #1754 stays unmerged.


### A.14b · PV1 refinements applied (2026-12-18); the Players visual review is closed
The study was reconciled against PV1 and PV1-Q1..Q5 first: 27 rows were added to the private table. Before: 1 conform, 7 regressions, 6 omissions, 9 partial and 4 not shown. All are drawn or preserved. The study now has 19 frames and 12 width and theme variants.
- **Branding:** NFL team-colored profile headers stay. Headshots wait for an approved source, with an initials fallback.
- **Frame 14, blind bid:** Submit bid is disabled and reads "Checking eligibility with Market…". It becomes available only after Market confirms eligibility. No server answer is drawn; eligibility reads Not verified.
- **Commissioner acting as another franchise (new frame 16):** "Watchlists are private to each owner. Not shown while acting as another franchise." Watch controls are disabled, and the commissioner's own Watchlist is unchanged. The earlier privacy wording that contradicted this is corrected.
- **Contracts:** every contract figure reads "Contract from Front Office · As recorded by MFL"; extension and pre-restructure terms read Not verified.
- **Owner-facing text:** a check of the rendered text of all 19 frames finds no internal issue numbers or development terms. Reviewer notes keep them.
- **Q1:** the eight acquisition states and the six injury filters use the approved names. Every free-agent action reads Not verified until Market answers. Ownership is shown apart from trade eligibility.
- **Q2, Jaxon Smith-Njigba:** MFL's figures are kept as recorded and flagged "Contract under review": a front-loaded label, but yearly salaries of $14K, $1K and $55K. The original structure and the remaining schedule are separate blocks (frames 6 and 17), and the flag also appears in Browse and Compare. Routed to the contract reconciliation workstream.
- **Q3, expected-return dates:** the five kinds are drawn, with source and date, plus a "Date passed · status unchanged" example. Lineup eligibility has its own column in Injuries.
  - **Feb 15, 2027:** 158 of the 492 rows in MFL's Dec 18 injury report carry this date, including all 17 retired players. The study labels it a known placeholder. **Keith to confirm this reading.**
- **Q4, practice participation:** the real player reads "Practice reports aren't available yet". The Wednesday–Friday timeline design is drawn for an example player and labeled Sample (P63).
- **Q5, stat corrections:** the shared record has the four types.
  - The 14 Week 14 scores MFL changed are labeled official MFL scoring corrections, because MFL changed its own published score.
  - The 4 added rows are unclassified, because a late-posted score can't be told apart from a correction.
  - A corrected week in the Game Log (frame 19) opens its history.
  - **Keith to confirm this classification.**

**Still partial (preserved):**
- the rookie prospect view (carried to V9);
- the Front Office contract model;
- contract history before 2025;
- table controls (drawn, not working);
- the 1440 and 2560 widths and Mobile layouts;
- P44 and P45 (parked);
- practice data (P63).

**Not verified:**
- Market's live answers;
- Front Office's own contract calculation;
- NFL game status;
- the statistic behind each correction;
- acting-as permissions;
- contrast, keyboard and screen reader;
- real Safari and signed-in behavior.

**Routed to TEST ENV:**
- the Smith-Njigba contract reconciliation;
- Market eligibility gating and the eight states;
- Watchlist privacy under franchise switching;
- the injury filters and return-date kinds;
- P63;
- the shared correction record;
- headshot sourcing (P43).

**Closed:** the V5 Players final visual review. **Next:** V9 Rookie Draft, reconciled first.

### A.14c · PV1 follow-up rulings (Keith, 2026-12-19): both fully approved
These resolve the two readings §A.14b asked Keith to confirm. The Players visual review stays closed; neither clarification needs another visual approval.

**1. Expected-return dates: "Through season end".**
- MFL's February 15 date represents the end-of-season timeframe. Display **Through season end**, not a specific return date, "Unknown" or "Known placeholder".
- Identify it as an MFL estimate, and keep the original MFL date.
- Never imply a confirmed return date.
- Use the applicable season's calendar; February 15 is not hard-coded.
- Injury, retirement, roster and lineup eligibility stay separate statuses.
- **Supersedes** the "known placeholder" label in §A.14b. The return-date kinds become: confirmed return date · estimate · through season end (MFL estimate) · unconfirmed MFL date · unavailable.

**2. Scoring-correction classifications.**
- **Official scoring correction:** independently confirmed.
- **MFL score updated:** an existing MFL score changed.
- **MFL score added:** a previously missing score appeared.
- **UPS data correction:** an internal calculation or data issue was corrected.
- MFL is authoritative for league scoring, but an observed change is never assumed to be an official NFL stat correction.
- Original and revised values, source, detection date and verified downstream impact are kept.
- **Supersedes** the four types listed in §A.14a (PV1-Q5) and the classifications in §A.14b. The 14 changed Week 14 scores are "MFL score updated"; the 4 added rows are "MFL score added". One definition list serves Statistics (SV1-Q6), Players and the reporting catalog.

**Scope.** Design direction only. No implementation, merge or deployment is authorized.

### A.15 · V9 Rookie Draft: reconciled, then presented (2026-12-19)
**Reconciliation.** Done before any frame was redrawn: 133 approved items. The sources were:
- R09: §0 settled, RD1–RD14, the RD3 Draft Night rulings and Q1–Q6, P52, §5, §7, §8 and §10;
- the cross-area rulings that touch the draft: R01, R02 (urgent obligations), R03, R05 PL2/X22, R07, R08, R10 LG5, CR1–CR12, VD1–VD3-F, HV1, FV1, MV1/AV1, GV1, SV1 and PV1.

**Before:** 27 conform · 35 regressions · 29 omissions · 36 partial · 6 not shown (behavior only).

**Regressions and omissions corrected (main):**
- the four tabs Prepare · Draft Room · Results · History replace the old tab set;
- the Commissioner Console is a separate mode, not an owner tab;
- an invented count, an invented prospect row and a hard-coded elapsed time are removed;
- issue numbers, development terms and redundant explanations are removed from owner-facing screens (PV1);
- "Hold" becomes "Stop" in the commissioner views;
- Select stays disabled until the server confirms the pick and the player's eligibility;
- the pick-ownership check and unverified forfeits are stated plainly;
- being on the clock counts toward Needs You (R02 urgent obligation);
- the board fits at 1024 px;
- the TV ticker no longer overlaps;
- the TV on-the-clock screen gains a Round 1 strip;
- the post-draft report gains rookie salary by franchise.

**Frames:** 17, plus 1024, 1920, Light and High Contrast variants:
1. Prepare › My picks
2. Prospects
3. Prospect profile
4. Board and private queue (the commissioner's view included)
5. Draft Room at pick 1.09
6. Pick sheet
7. Outcomes
8. 2027 pick ownership
9. 2026 results with contract check
10. History
11. Commissioner console
12. TV on the clock
13. TV reveal
14. Broadcast controls
15. TV post-draft report
16. TV Round 6 reveal (Sample)
17. Page states

**Data:**
- MFL 2026 draft results, captured Dec 15;
- MFL rosters, future picks and players, read Fri Dec 18, 1:53 PM ET;
- the league draft history file (2012–2017 from the league workbook);
- the 2026 prospect list built May 11, 2026;
- the replay moment is Sun May 24, 7:15 PM ET;
- the queue, board tiers, broadcast state and the Round 6 reveal order are Sample.

All 71 rostered 2026 rookies carry the schedule salary, and 16 picks changed hands.

**Still partial:**
- Mobile 2.0 and the phone 1.01 issue;
- college and combine values (no cleared source);
- hit rates and owner credit (ownership registry not read);
- headshots and highlights (no approved source);
- franchise artwork (Identity Studio);
- table controls;
- the 1440 and 2560 widths;
- authentication, sync, rehearsal and real-device TV and casting.

**Reminder to TEST ENV:** canon still says Round 6 excludes kickers and punters, contrary to Conflict 5 (Keith, 2026-12-16) and RD4. Already routed; not re-asked.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **RV1** | Final visual approval of Rookie Draft (V9) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-19** (§A.15a) |

### A.15a · RV1 rulings (Keith, 2026-12-19): all six fully approved
ChatGPT independently reviewed the 25-page Rookie Draft study first.

| Decision | Ruling |
|---|---|
| **RV1** Final visual approval | Fully approved with ChatGPT's refinements |
| **RV1-Q1** Prospect availability and eligibility | Fully approved |
| **RV1-Q2** Selection and contract confirmation | Fully approved |
| **RV1-Q3** Draft Night broadcast | Fully approved |
| **RV1-Q4** Mock drafts and commissioner rehearsal | Fully approved |
| **RV1-Q5** Desktop and Mobile usability | Fully approved |

**RV1 refinements.**
- Elevate Draft Night into a professional, distinctive UPS sporting presentation.
- Feature all franchises equally in the shared broadcast.
- Readable draft-board layouts at narrower widths.
- Distinguish confirmed selections from confirmed rookie contracts.
- Make commissioner rehearsal and live environments unmistakably different.
- Show the actual mock draft experience.
- Preserve the proposed draft-clock functionality without activating enforcement before a league vote.
- Complete specific Mobile draft submission studies and validation.

**RV1-Q1 (prospect eligibility).**
- **Draft-specific statuses:** Available · Selected · Selection pending · On a UPS roster · Restricted · Not verified.
- Authoritative server checks for player eligibility, current pick ownership, round restrictions and previously confirmed selections.
- Private rankings and notes are kept when a prospect becomes unavailable.
- NFL draft position is distinguished from personal rankings.
- No new league eligibility rules.

**RV1-Q2 (selection and contract confirmation).** Selection confirmation and rookie contract application are separate events.
- The draft advances once MFL confirms the selection.
- The rookie contract is applied automatically from the authoritative salary schedule, then verified against MFL.
- Unsuccessful or unconfirmed contract applications go to commissioner attention.
- A confirmed selection is never reversed or duplicated because its contract application failed.
- The correction audit history is kept.
- A contract failure does not unnecessarily delay the draft.

**RV1-Q3 (Draft Night presentation).** The broadcast continues as a distinctive UPS event, incorporating:
- franchise identity and animated pick announcements;
- player headshots and biographies;
- college production and combine results;
- roughly 20-second, rights-cleared highlights;
- the historical performance of players taken at the same draft position;
- historical owner draft performance across franchise name changes;
- factual draft trends and pick trades;
- league-wide and individual franchise recaps.

The approved standard and compact modes, manual commissioner controls and revocable read-only viewer access are kept. Contextual content rotates during natural downtime; there are no intermissions. Where content is unavailable, useful verified information is substituted rather than unavailable-data notices. Official reporting stays separate from editorial coverage. The broadcast never delays draft activity.

**RV1-Q4 (mock drafts and rehearsal).** Distinct owner mock draft and commissioner rehearsal experiences. Owner mock drafts are private and hypothetical. Rehearsals are isolated from production, live Discord and actual league transactions.
- **Test scenarios:**
  - owner and commissioner selections;
  - traded picks and Round 6 eligibility;
  - duplicate submissions;
  - connection failures;
  - rookie contract applications and errors;
  - Draft Night broadcast functionality;
  - the proposed draft clock, actively-shopping and automatic queue selection.
- The proposed clock and automatic-selection rules stay subject to a league vote; RD11's approval boundaries are kept.

**RV1-Q5 (Desktop and Mobile).** Reliable owner pick submission on both Desktop and Mobile is a full-launch requirement. Each device's layout provides:
- persistent current-pick information;
- searchable prospects;
- accessible private rankings and queues;
- a rookie contract preview before submission;
- duplicate-submission prevention;
- unsent selections kept through refreshes;
- MFL status verified before an unconfirmed submission is retried;
- shared authoritative draft results across devices.

Private board and queue synchronization follow the approved identity and privacy requirements.

**Preserved.** RD1–RD14 and RD3-Q1..Q6. The artwork, media rights, Advanced Analytics, identity and TEST ENV dependencies stay open. Visual approval is distinct from implementation validation.

**Scope.** Design direction only. No production implementation, deployment or activation is authorized. PR #1754 stays unmerged.


### A.15b · RV1 refinements applied (2026-12-19); the Rookie Draft visual review is closed
The study was reconciled against RV1 and RV1-Q1..Q5 first: 40 rows were added to the private table. Before: 5 conform, 4 regressions, 6 omissions and 25 partial. All are drawn or preserved. The study now has 23 desktop frames and 3 Mobile frames (375 px, with 320 px variants), 35 shots in all.
- **Draft Night:** the TV frames are rebuilt as a broadcast. A new frame shows the pick announcement as six keyframes, from the sting to the lower third with the contract.
- **Equal franchises:** every TV screen carries twelve equal franchise tiles; only the on-the-clock state is marked, and the viewer's franchise is never highlighted. The recap gives all twelve franchises equal space.
- **Narrow widths:** the board by round at 1024 px and by franchise at 768 px.
- **Selection vs contract:** separate indicators on the outcomes, results and commissioner frames. A Sample case shows 1.05's contract needing attention after the draft moved on, with its correction history.
- **Live vs rehearsal:** a red Live band on the console and broadcast controls. The rehearsal frame has a striped violet band and border, and lists the scenarios.
- **Mock draft:** a new private, hypothetical owner mock frame with simulated picks for the other franchises.
- **Draft clock:** shown as "proposed, not enforced" under Elapsed. The clock, actively shopping and automatic queue picks read "Proposed · league vote".
- **Mobile:** current pick, search, queue, a contract preview, a submission gated on the server check, an unsent pick kept through reloads, and "Checking MFL before retry".
- **Q1:** the six draft statuses as ruled. My rank is separate from NFL draft position. A taken prospect stays on the private board, struck through, with the note kept.
- **Q3:** the downtime rotation uses real content: the 16 traded picks, and earlier picks at the same slot with their first three seasons, from the league's draft history file.

**Not verified:**
- owner credit across franchise renames;
- private board and queue sync between devices;
- whether each 2026 contract was applied on draft night;
- real devices, signed-in MFL behavior, Safari and TV casting.

**Closed:** the V9 Rookie Draft final visual review. Visual approval is not implementation validation. **Next:** V10 League, with UPS Center and History, reconciled first.

### A.16 · V10 League, with UPS Center and History: reconciled, then presented (2026-12-19)
**Reconciliation.** Done before any frame was redrawn: 135 approved items. The sources were R10 (the League rulings including LG5, with its acceptance checklist and parking items) and the cross-area rulings that touch League: R02 Home, R04 Game Day, R06 §17, R09 History, R11, CR1–CR12, VD1–VD3-F, HV1, GV1, SV1 (SV1-Q4 owner credit; SV1-Q6 Stat Corrections in the Reports Library), PV1 (§A.14a–c) and RV1.

**Before:** 14 conform · 12 regressions · 77 omissions · 26 partial · 6 not shown (behavior only).

**Corrected (main):**
- Standings follow MFL's bracket seeds, C1–C6 then H1–H6. Real Deal Creel is seed 5 as a division winner, not 6th by record.
- The approved shell, "Auctions", Needs You obligations only.
- The Week 11 forecast reads "Not current".
- Placement games have descriptive names; pick implications read Projected.
- Owner-centric history: one owner's renamed franchises form one career, and two owners of the same franchise stay separate.
- A Reports Library with seven categories, including the Stat Corrections entry.
- Calendar labels, and owner-name visibility by viewer.

**Frames:** 17, plus 1024, 1920, Light, Dark and High Contrast variants:
1. Standings
2. Playoff picture and both brackets
3. Weekly
4. Scores & Schedule
5. Franchise profile
6. Franchise slide-over
7. Transactions with the pick trace
8. Champions
9. Owner careers
10. Records and rivalries
11. Reports Library
12. 2025 season
13. UPS Center
14. Calendar
15. Trackers and the rulebook link
16. Who sees owner names
17. States

**Data:**
- MFL standings, brackets, live scores, transactions and future picks, read Fri Dec 18, 1:53 PM ET.
- MFL weekly results for 2026 (Dec 18, 3:14 PM ET) and for 2025.
- 2026 trades, read Dec 18.
- The league history files and the published UPS Center index, from main on Dec 18.
- Standings recomputed from Weeks 1–14 match MFL exactly.

**Still partial:**
- the per-record Stat Corrections list (it lives in Statistics);
- 2025 seeds (MFL's 2025 bracket not captured: "Unavailable").

**Not verified:**
- ownership and tenure (owner names withheld behind a placeholder);
- forecast accuracy;
- the effect of stat corrections on seeding;
- signed-in MFL behavior, real Safari, Mobile and the 1440 and 2560 widths.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **LV1** | Final visual approval of League, UPS Center and History (V10) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-19** (§A.16a) |

### A.16a · LV1 rulings (Keith, 2026-12-19): all five fully approved
ChatGPT independently reviewed the 26-page League study first.

| Decision | Ruling |
|---|---|
| **LV1** Final visual approval | Fully approved with ChatGPT's refinements |
| **LV1-Q1** 2010 championship and founding season | Fully approved |
| **LV1-Q2** Historical forecasts | Fully approved |
| **LV1-Q3** Points against | Fully approved |
| **LV1-Q4** Stat Corrections placement | Fully approved |

**LV1 refinements.**
- Clearly distinguish official playoff seeding, overall record rankings and All-Play rankings.
- Mark unverified owner-attributed championships, records and career totals as provisional until P54 is resolved.
- Incorporate approved Identity Studio artwork and historical franchise names.
- Give championships, rivalries and historical achievements greater visual personality.
- Develop UPS Center as a distinctive publication, including the actual article-reading experience and the historical archive, not merely an issue directory.
- The Reports Library carries searchable report descriptions, coverage periods, availability and canonical destinations.
- Historical forecasts are preserved without being presented as current.

**LV1-Q1 (official founding season and historical eras).** UPS was founded in 2010.
- **2010:** the inaugural UPS Redraft Auction season, a redraft auction league that familiarized owners with auction-based fantasy football before the move to dynasty.
- **2011 onward:** the Dynasty era.
- The 2010 championship is part of official UPS history and the winning owner's lifetime championship total.
- Separate dynasty-era championship and performance views where appropriate. Materially different formats are never combined without clear labeling.
- Reconcile with historical records, owner careers, franchise profiles, championship totals and Identity Studio's founding-year references.
- ChatGPT confirmed frame 8 already displays the 2010 champion (R-11); the reported omission is reconciled in §A.16b.

**LV1-Q2 (historical playoff forecasts).** A Forecast History report shows how playoff and championship probabilities evolved through each season.
- Original snapshots, calculation dates and model versions are kept.
- Historical forecasts are compared with actual outcomes.
- Missing snapshots are identified, never reconstructed with hindsight.
- Outdated probabilities are never presented as current.
- One authoritative forecast history serves League, franchise profiles and UPS Center.
- The Week 11 forecast is kept as a historical snapshot. Current forecast validation remains outstanding.

**LV1-Q3 (points against and multi-opponent weeks).**
- **Default standings:** total points scored, points per week, average opponent score.
- **Optional columns and detail:** total points against and average scoring differential.
- Opponent averages come from actual scheduled matchups, each opponent counted once per matchup. The matchup-based differential uses consistently weighted figures.
- Official MFL historical totals are kept and the definitions documented.
- Weekly points scored are never compared directly with cumulative points against across multiple opponents.

**LV1-Q4 (Stat Corrections).**
- Stat Corrections sits under Statistical research and methodology in the centralized Reports Library. No additional category.
- Statistics is the canonical home of the league-wide correction report.
- **Shown in context in:** Players (individual player statistics), Game Day (matchup scoring) and League History (official results, standings and records).
- One authoritative correction record with the PV1 classifications (§A.14c). No duplicate records.

**Preserved.** Every earlier R10, privacy, owner identity, historical reporting and cross-area ruling. The deferred tiebreaker review (LG11) and SV1-Q5 (P62) stay deferred and are not reopened.

**Scope.** Design direction only. No production implementation, deployment or activation is authorized. PR #1754 stays unmerged.


### A.16b · LV1 refinements applied (2026-12-19); the League, UPS Center and History visual review is closed
The study was reconciled against LV1 and LV1-Q1..Q4 first: 17 rows were added to the private table. Before: 2 conform, 3 regressions, 5 omissions and 7 partial. All are drawn. The study now has 20 frames and 11 variants.
- **Three orders:** Standings shows playoff seed (official, from MFL's bracket), record rank and All-Play rank as separately labeled orders.
- **Provisional:** every owner credit reads "Provisional · ownership not yet verified".
- **Names and art:** each season shows its historical team name. No finished franchise artwork is approved yet (only one franchise's direction and colors), so the approved fallback monograms stay.
- **Personality:** a 16-pennant trophy case, a best-season record plaque, and four rivalry cards with series records.
- **UPS Center:** a front page with an archive by season and week, and a reading view of the real Week 14 issue. Its prose is withheld in the study because it names owners; the real headings and tables are shown.
- **Reports Library:** each entry shows a description, coverage, availability and destination, with a search example.
- **Forecasts:** dated snapshots, never current; a new Forecast history view keeps the Week 11 snapshot. Model versions read Not verified.
- **Q1:** 2010 carries a "Redraft auction" label, and an "All UPS seasons · Dynasty era 2011–" toggle is added. Totals: 16 titles and 11 champion owners overall; 15 and 10 in the Dynasty era.
  - **R-11 reconciled:** frame 8 already credited R-11 in both the finishes list and titles by owner. The omission reported earlier is in the current site's owner-keyed champions panel (15 titles, no 2010 row), which this design does not use. Routed to TEST ENV.
- **Q3 (2026, from MFL weekly results):** every team played 37 matchups. Example, Real Deal Creel: 3,009.5 points scored (214.96 a week), opponents averaged 211.06 (7,809.3 ÷ 37), an average differential of +5.3 per matchup. An All-Play rank error in the old franchise frame (7th; it is 5th) was also corrected.
- **Q4:** Stat Corrections sits under Statistical research and methodology, and correction markers appear in Standings, the weekly grid and the reading view.

**Two points to put to Keith, one at a time:**
- The study hides two offensive historical team names on screen pending a ruling. This is a study choice, not an approved fallback.
- The Reports Library's seventh category was approved earlier as "Advanced analytics"; LV1-Q4 calls it "Statistical research and methodology". It is drawn as that same seventh category, not an eighth; the label needs confirming.

**Not verified:**
- historical ownership (P54);
- the model version of both saved forecasts;
- current forecast validation;
- signed-in MFL behavior, real Safari, Mobile and the 1440 and 2560 widths.

**Closed:** the V10 League, UPS Center and History final visual review. **Next:** V11 Utilities and Commissioner, reconciled first.

### A.17 · V11 Utilities and Commissioner: reconciled, then presented (2026-12-19)
**Reconciliation.** Done before any frame was redrawn: 143 approved items. The sources were R11 UT1–UT11 with P55 (E1–E6), and the cross-area rulings that touch utilities and the commissioner: R01 utility bar, R02 Needs You, R03 commissioner "view as", R08 AU8, R09 RD2 Console, R10 LG5 and privacy, CR1–CR12, VD1–VD3-F, PV1 (no private data exposed when switching franchises), RV1 (rehearsal vs live) and LV1 (Reports Library metadata).

**Before:** 9 conform · 14 regressions · 69 omissions · 41 partial · 10 not shown (behavior only).

**Corrected (main):**
- The commissioner workspace uses the eight-section map. All ten of today's commissioner tools have a home, and none is dropped.
- Search results respect what each viewer may see.
- The rulebook visually separates the official rule, explanation, worked example, earlier versions and proposals.
- A read-only list of open proposals and decided changes.
- Settings: Notifications, Appearance ("Match my device" by default) and Privacy.
- Commissioner "view as" is read-only. Private owner items are withheld, and the visit is recorded in the audit history.
- The live and rehearsal draft consoles are unmistakably different.
- **Fallbacks:** none removed or introduced. Today's MFL identity switch stays in the commissioner's account menu until a replacement is proven.

**Frames:** 18, plus Light, High Contrast, 1024 and 1920 variants:
1. Search typeahead
2. Search results
3. Rulebook
4. Proposals and changes
5. Where did everything go?
6. Settings: notifications
7. Settings: appearance
8. Settings: privacy
9. First-visit welcome
10. Account menu and sign-in
11. Commissioner overview
12. The eight-section map
13. Transactions and repairs
14. A fine excuse with its audit history
15. Viewing as a franchise
16. Seasonal events
17. Communications and system health
18. States

**Data:**
- rulebook v16 from main (Dec 18);
- MFL rosters, players and league, read Fri Dec 18, 1:53 PM ET;
- today's commissioner page from main.

**Not verified:**
- live Discord routing, safety switches and data health;
- whether seamless commissioner sign-in is feasible (TEST ENV authentication review);
- measured contrast;
- the 1440 and 2560 widths;
- real Safari;
- owner names (withheld);
- vote dates.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **UV1** | Final visual approval of Utilities and Commissioner (V11) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-19** (§A.17a) |

### A.17a · UV1 rulings (Keith, 2026-12-19): all five fully approved
All five are subject to the refinements and validation requirements below.

| Decision | Ruling |
|---|---|
| **UV1** Final visual approval | Fully approved with ChatGPT's refinements |
| **UV1-Q1** Commissioner attention | Fully approved (ChatGPT's refined recommendation) |
| **UV1-Q2** Pending blind bid privacy | Fully approved (ChatGPT's refined recommendation) |
| **UV1-Q3** Commissioner access transparency | Fully approved (ChatGPT's refined recommendation) |
| **UV1-Q4** Auction War Room franchise research | Fully approved (ChatGPT's refined recommendation) |

**UV1 refinements.**
- Preserve the eight-section Commissioner workspace and all existing administrative capabilities.
- Seamless commissioner access from Keith's franchise session, subject to verified authorization. The existing MFL commissioner switch is kept where necessary until a replacement is validated.
- Prevent direct and indirect exposure of private owner information.
- Publish accurate privacy protections and technical limitations.
- Consequential administrative changes need previews, appropriate confirmation and audit records.
- Permissions are enforced across search results, suggestions, previews and direct links.
- Communications need explicit confirmation before publishing. Rehearsal and test activity never generate live Discord messages.
- Simplify the first-visit welcome screen; comprehensive guidance stays in Rules & Help.
- Preserve the approved integration with the existing AI workstream. AI stays outside the Desktop 2.0 launch requirements.

**UV1-Q1 (commissioner attention).**
- Separate Needs You and Commissioner indicators.
- Commissioner counts are actionable administrative responsibilities, not informational alerts.
- Underlying issues are deduplicated across administrative sections.
- Commissioner counts are visible only to verified commissioners.
- Both indicators stay independently visible in Keith's authorized franchise session.
- Routine owner transactions need no commissioner approval.

**UV1-Q2 (pending blind bid privacy).** Competing franchises' private blind-bid information is inaccessible to the commissioner:
- targeted players;
- bid amounts and priorities;
- conditional drops;
- the number of pending bids;
- calculations that could indirectly reveal pending bids.

Published transaction results remain accessible. The protections apply across commissioner tools, franchise viewing, reports, exports, search, APIs and derived calculations. Failed or unconfirmed transactions can still be investigated, using only the information needed to resolve them. Any proposed exceptional access to protected information needs separate review and safeguards. Keith keeps normal access to his own bids as a franchise owner.

**UV1-Q3 (commissioner access transparency).** Three tiers:
1. Ordinary viewing of information available to all league members: no notification or audit entry.
2. Read-only commissioner franchise viewing: recorded in the affected owner's access history.
3. Commissioner modifications or exceptional interventions: recorded, and the affected owner is notified.

An owner-accessible history under Settings › Privacy shows:
- the date and time;
- the commissioner's identity;
- the reason for access;
- whether information was viewed or changed;
- the details of administrative changes.

Exceptional access to protected information triggers an owner alert and is independently auditable. Ordinary read-only viewing generates no Discord notifications. The privacy controls for watchlists, cap plans, draft boards and private bids are kept. Protections and their limitations are published without overstating what has been implemented or verified.

**UV1-Q4 (Auction War Room franchise research).** Useful franchise research is preserved and expanded without another standalone destination or duplicated calculations.

**Canonical homes:**
- Current roster and contractual commitments: League › Franchises.
- Cap room and expiring contracts: Front Office › Compare Teams.
- Historical auction spending: Auctions › History.
- Integrated auction preparation and franchise research: Auctions › Prepare.
- Historical draft tendencies: Rookie Draft › History.
- Historical owner performance: League › History.

Auctions › Prepare compares all twelve franchises:
- available cap room;
- roster composition and positional vacancies;
- expiring contracts;
- historical auction spending by position;
- historical winning bid amounts;
- nomination tendencies;
- historical owner spending patterns;
- previous auction acquisitions and subsequent player performance.

Owner tendencies follow the verified owner identity across franchise name changes, not the permanent MFL franchise ID. Every owner has equal access to factual competitive research. There are no predicted competing bids, no personalized acquisition recommendations and no advice on exploiting another owner's tendencies.

**Preserved.** All outstanding launch blockers, dependencies and separately gated enhancements.

**Scope.** Design direction only. No production implementation, deployment, merging or additional workstreams. PR #1754 stays an unmerged draft.


### A.17b · UV1 refinements applied (2026-12-19); the Utilities and Commissioner visual review is closed
The study was reconciled against UV1 and UV1-Q1..Q4 first: 37 rows were added to the private table. Before: 6 conform, 2 regressions, 14 omissions, 14 partial and 1 not shown. The two regressions were the pending-bids line reading "To be ruled" and the commissioner count shown in two sections for one issue. All are drawn. The study now has 22 frames and 18 variants.
- **Privacy page (new):** Rules & Help › Privacy lists each protection, every line marked "Designed · not verified".
- **Permissions:** search suggestions leave out private items, and two direct links to private items are denied (new frame).
- **Communications:** posting needs a confirmation dialog. Rehearsal and test show a preview only and never post. UPS AI is labeled a separate project, outside launch.
- **Welcome:** cut to three points and two buttons. The MFL identity switch stays in the account menu.
- **Q1:** Needs You and Commissioner appear as separate indicators in every frame of Keith's session. The Commissioner badge sits only where an issue lives. Informational items are listed, not counted.
- **Q2:** when viewing a franchise, pending bids read Withheld, including their number and the cap room after bids. Investigating an unconfirmed bid shows only what is needed to resolve it. Exceptional access is stated as needing its own review; no mechanism is drawn.
- **Q3 (new frame):** an owner's Access history with the three tiers. A commissioner change now notifies the owner.
- **Q4 (new frame):** Auctions › Prepare › Franchise research, with real MFL values for all twelve franchises. "Where did everything go?" and the workspace map now place the Auction War Room research.

**Cross-area corrections found** (the closed studies were not edited; they are tracked for the consolidated environment and the shell consolidation):

| # | Area | Correction |
|---|---|---|
| UX1 | Market | My Bids states that the commissioner cannot see pending bids (UV1-Q2) |
| UX2 | Market | Saving a Trade Block that posts to Discord shows a confirmation first (UV1) |
| UX3 | Front Office, Rookie Draft, League | Commissioner "view as" takes a reason and writes the owner's access history (UV1-Q3) |
| UX4 | League | The Reports Library names "Front Office › Compare Teams", not "Cap Plan › Compare teams" (UV1-Q4) |
| UX5 | Auctions | One missed nomination is counted once in the Commissioner indicator (UV1-Q1) |
| UX6 | Auctions | Prepare gains the franchise research comparison (UV1-Q4) |

Home, rehearsal and proxy maximums already conform. No study shows the commissioner pending bids, or a commissioner count inside Needs You.

**Not verified or not demonstrated:**
- 2027 cap room and open roster spots (owned by Front Office and League › Franchises; not recalculated);
- owner tenure (Provisional);
- access-history and investigation rows (all Sample);
- what MFL's own commissioner pages show;
- the 1440 and 2560 widths, real Safari and phones.

**Closed:** the V11 Utilities and Commissioner final visual review. **Next:** V1 shell consolidation, reconciled first.

### A.18 · V1 Navigation and shell consolidation: reconciled, then presented (2026-12-19)
**Reconciliation.** Done before any frame was drawn: 98 approved navigation and shell items. The sources were R01 (N1–N9), VD2, CR10 and the related CR-A rows, the HV1 header items, the shell parts of every area ruling, and UV1-Q1. A cross-study audit checked the header of all ten area studies.

**Before:** 23 conform · 11 regressions · 11 omissions · 49 partial · 4 not shown (behavior only).

**Cross-study inconsistencies found** (to be corrected in the consolidated environment; UX1–UX6 from §A.17b included):

| Study | Inconsistency |
|---|---|
| All but Utilities | "Help" instead of "Rules & Help". UPS Center missing from the bar. Calendar and Help fold into More at 1280. No study draws 1440 or 2560 |
| Home | Unapproved markers "Playoffs", "Deadlines" and "Cutdown"; "Your pick" instead of "On the clock" |
| Game Day | A "Playoffs" marker in 12 frames |
| Market | Needs You still counts a Questionable starter (stale since GV1-Q1); UX1, UX2 |
| Auctions | A replaced footer with no Mobile 2.0 link; no Commissioner indicator in the commissioner frames; the "Open" state never used; UX5, UX6 |
| Front Office | No Commissioner indicator in the view-as frame; UX3 |
| Rookie Draft | No indicator in two frames; "acting as" wording instead of "viewing as"; UX3 |
| Players | The commissioner privacy frame says "Acting as", puts that franchise in the account slot and has no indicator |
| League | Calendar and Rules & Help unreachable below 1400 px (no More menu); UPS Center lacks ↗; UX3, UX4 |
| Utilities | A "0" chip on Needs You (against §A.2); UPS Center lacks ↗; one extra footer link |

**Frames:** 14, plus 13 width and theme variants, with all five widths drawn:
1. The shell at 1280
2. The five-width header comparison, measured: no overflow; the tightest strip has 6 px to spare at 1024
3. The More menu
4. Needs You in four states
5. The Commissioner indicator, owner versus commissioner
6. Calendar
7. Permission-aware search
8. Account menus: the MFL switch kept, and view-as with a reason
9. Live markers
10. Secondary navigation and the one sidebar
11. Keyboard focus
12. Shell states
13. Three themes with computed contrast
14. What each study changes

**Not verified:**
- real keyboard behavior and screen readers;
- Safari and phone review;
- real sign-in and commissioner verification;
- contrast on a physical screen (ratios are computed).

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **NV1** | Final visual approval of the navigation and shell (V1) | Approve; the open points go one at a time | **Fully approved with refinements 2026-12-19** (§A.18a); the Alerts terminology comparison is pending |

### A.18a · NV1 rulings (Keith, 2026-12-19): all six fully approved
| Decision | Ruling |
|---|---|
| **NV1** Final visual approval | Fully approved with refinements |
| **NV1-Q1** Live navigation markers | Fully approved (ChatGPT's refined recommendation) |
| **NV1-Q2** UPS Center | Fully approved (ChatGPT's refined recommendation) |
| **NV1-Q3** Responsive navigation | Fully approved (ChatGPT's refined recommendation) |
| **NV1-Q4** Franchise identity | Fully approved (ChatGPT's refined recommendation) |
| **NV1-Q5** Notifications | Fully approved (ChatGPT's refined recommendation), plus a terminology request: Keith prefers **"Alerts"** to "Needs You". A visual comparison of both terms across the product is presented before the name is finalized |

**NV1.**
- One reusable navigation component across Desktop 2.0.
- The nine primary destinations in the approved order.
- Separate owner and commissioner indicators.
- Responsive behavior, accessibility and simultaneous event markers are validated.
- Filters, sorting, scroll position and appropriate unsaved work are preserved.
- Retained private work is protected until the original owner's identity is reverified.
- Every identified cross-area correction is applied, UX1–UX6 included.
- The 49 partial and four undemonstrated requirements are classified, never silently closed.
- Mobile 2.0's approved navigation is preserved.

**NV1-Q1 (live markers).**
- Game Day: Live.
- Rookie Draft: Live or On the clock.
- Auctions: Open or Live, reflecting the actual stage.
- Market and Front Office: Deadline today, when applicable.
- No permanent seasonal badges or generic deadline markers.
- Simultaneous events are supported.
- Markers disappear automatically when their conditions end.
- Rehearsals never activate owner-facing markers.
- Informational markers never increase the required-action count.

**NV1-Q2 (UPS Center).**
- UPS Center is an internal reading experience in Desktop 2.0, with its distinctive Almanac-inspired editorial identity.
- One published-content source across all surfaces.
- Historical issues, article links and backward compatibility are preserved.
- No external-link indicator in internal navigation.
- Public-access and privacy boundaries are preserved.
- Publication management stays separate from reading.
- Not a tenth primary destination.
- **Supersedes** the "UPS Center ↗" external link in R01's utility bar.

**NV1-Q3 (responsive navigation).**
- Folding depends on the available space, not rigid thresholds.
- **Always visible at supported desktop widths:** primary destinations, Search, the owner-action indicator, account access and authorized Commissioner access.
- Secondary utilities consolidate into More when necessary; More appears only when populated.
- Text is not excessively shrunk.
- Longer franchise names, simultaneous markers, larger counts and accessibility settings are validated, at all five desktop widths.
- Mobile 2.0 is preserved, not unintentionally redesigned.

**NV1-Q4 (franchise identity).**
- The approved franchise logo comes first, with the full franchise name whenever space permits and initials when artwork is unavailable.
- No rigid 1800 px threshold.
- Original artwork and appropriate theme variants are preserved, and all twelve identities are validated.
- When the commissioner views another franchise, the header keeps Keith's own franchise identity, and a separate read-only banner names the viewed franchise.
- Identity Studio keeps artwork authority.

**NV1-Q5 (notifications).**
- One consolidated panel, with no separate notification bell.
- Required actions come first; optional notifications sit below a divider.
- Only genuine required actions count in the header.
- Optional notifications can be dismissed and configured.
- Timestamps and direct links.
- Notices are deduplicated across surfaces where appropriate.
- Facts are permitted; management recommendations are not.
- Commissioner responsibilities stay entirely separate.
- An unavailable compliance check never appears complete.

**Scope.** Design direction only. No implementation, merge or deployment is authorized. PR #1754 stays an unmerged draft.


### A.18b · NV1 applied (2026-12-19): shell study, cross-area corrections and classification
**Reconciled first:** 54 NV1 rows were added to the private shell table before redrawing. Before: 18 conform, 4 regressions, 14 omissions and 18 partial. The four regressions were UPS Center drawn with ↗, fixed folding thresholds, the franchise name hidden below 1800 px, and the 1800 px rule itself.

**Shell study:** 18 frames and 18 variants.
- **Expired session:** an unsent draft is kept and hidden, and only the same owner gets it back after signing in.
- **Markers:** the ruled markers, shown two and three at once and before, during and after an event; a rehearsal shows none.
- **UPS Center:** the reader inside Desktop 2.0. The real Week 14 issue's existing link resolves, and ↗ is gone from every internal item.
- **Folding:** step by step, only while the header doesn't fit, at all five widths, with stress cases and 200% zoom.
- **Identity:** all twelve franchises with fallback initials, and the read-only banner when viewing another franchise.
- **Panel:** one notifications panel with Dismiss and Configure, a time and a link on each item, and duplicates counted once.

**Classification of the 49 partial and 4 not-shown items** (none silently closed; reasons in the private table):

| Class | Count |
|---|---|
| Demonstrated now | 28 |
| Needs validation (TEST ENV) | 12 |
| Behavior only (implementation) | 8 |
| Needs real device or browser | 3 |
| Needs Identity Studio | 1 |
| Staged enhancement | 1 |

**Cross-area corrections applied to all ten area studies** (UX1–UX6 and the §A.18 audit), each with a new PDF:
- **Every study:** one canonical header; "Rules & Help"; UPS Center internal with no ↗; the standard footer; More only when populated; no count shown at zero.
- **Home:** unapproved markers removed; "Your pick" → "On the clock".
- **Game Day:** "Playoffs" removed from 12 frames; Live only while games are in progress.
- **Market:** Needs You no longer counts a Questionable starter (12 frames); UX1; UX2.
- **Auctions:** the standard footer restored, plus the approved AU2 Classic MFL backup link, which stays (consistency finding C6); the Commissioner indicator in all 18 frames, since they are viewed as the commissioner's franchise; UX5; UX6; leftover issue numbers removed from three owner frames.
- **Front Office, Players, Rookie Draft and League:** "Viewing as" banners with a reason and the access-history note (UX3); the header keeps the commissioner's own franchise; "acting as" wording removed.
- **League:** Calendar and Rules & Help reachable at every width; UX4.
- **Utilities:** the "0" chip and an extra footer link removed.

**Still tracked:**
- The area studies show folding at fixed widths. Space-based folding is demonstrated in the shell study and becomes an implementation requirement (NA6).
- Market "Deadline today" and Auctions "Open" are drawn in the shell study, but no area frame falls on those stages, so none was invented.
- Commissioner counts are not drawn in Players and Rookie Draft (no data).
- Rookie Draft's 768, 375 and 320 px headers are unchanged.
- League's "Compare teams ↗" sub-tab label is unchanged.

**Decisions for Keith:**
- **Owner indicator name:** "Alerts" or "Needs You". The comparison is presented; see §A.18c.
- **Commissioner at 1024 px, worst case:** with three simultaneous markers and counts of 12 and 99+, the header is 125 px too wide after every folding step. No fallback was invented.

**Not verified:**
- real Safari and phones;
- text-only zoom;
- anything signed in.

### A.18c · "Alerts" or "Needs You": the terminology comparison (presented 2026-12-19)
Keith prefers "Alerts" (NV1-Q5). The same header and panel were drawn with each word, at 1024 and 1440 px, in dark and light themes, with a product-wide usage table.

| | "Needs You" | "Alerts" |
|---|---|---|
| Header width with a count | 83 px | 58 px. The same items fold at 1024 and 1440 either way |
| What it promises | Exactly what is counted: actions the owner must take | Familiar, but in most products "alerts" covers every notification, which works against "only required actions count" |
| Collisions | None | "Injury alert" is a ruled, uncounted term (GV1-Q1, PV1-Q1). It and "Outbid alert" would need renaming, e.g. "Injury note" and "Outbid update" |
| Panel and empty state | "Needs You · 1"; "Nothing needs you" | "Alerts · 1 action required"; "No alerts" or "No actions required" |
| Existing use | Every approved study and acceptance checklist | New. Mobile 2.0 has no such label today (checked in its code on `main`) |

The comparison is drawn, not decided.

| # | Decision | Recommendation | Status |
|---|---|---|---|
| **NV1-T** | The owner indicator's name | "Alerts", if the injury and outbid terms are renamed to keep the counted meaning clear (Keith's preference, at a modest cost); otherwise "Needs You" | **Fully approved 2026-12-19: Alerts** (§A.18d) |

### A.18d · NV1-T and the responsive header overflow (Keith, 2026-12-19): both fully approved
**NV1-T · Alerts terminology** (with ChatGPT's refinements):
- "Alerts" replaces "Needs You" throughout Desktop 2.0.
- Only required owner actions add to the header count.
- Required actions come first, followed by optional updates.
- Informational notices are called "Injury update" and "Outbid update".
- **"No actions required"** shows when optional updates remain.
- **"No alerts"** shows only when both sections are empty and every applicable check completed successfully.
- The Commissioner indicator stays independent.
- The terminology is reconciled across the approved studies, specifications, help content and accessibility labels.
- Mobile 2.0's approved navigation is preserved.

This **supersedes the term** "Needs You" (and "Injury alert" and "Outbid alert" for uncounted notices) wherever it appears in earlier rulings and checklists. The rules behind those terms are unchanged. Earlier records keep their original wording as history; the term is read as "Alerts".

**Responsive header overflow** (ChatGPT's revised recommendation):
- Realistic league-calendar scenarios come first.
- The three-marker stress case does not reflect the approved UPS calendar:
  - Rookie Draft: Memorial Day Sunday.
  - Expired Rookie Auction nominations: Memorial Day Monday, per Keith's ruling of May 27, 2026 establishing Monday-morning nominations.
  - Free Agent Auction: late July into August.
  - Game Day: the NFL season.
- The older statement that the ERA and the Rookie Draft overlap appears to be superseded.

**Required follow-up:**
1. Verify the historical event timestamps and the authoritative calendar rules.
2. Reconcile the outdated ERA and Rookie Draft overlap references; canon corrections go through TEST ENV.
3. Identify and test every realistic combination of live markers, deadline indicators, Alerts and Commissioner counts.
4. Keep the single-row header as the standard.
5. Keep a simple responsive fallback only when necessary: accessibility zoom, longer franchise names, legitimate simultaneous indicators.
6. Validate all five widths and all three themes.
7. Add no design complexity for impossible event combinations.

**Supersedes** the §A.18b open decision "Commissioner at 1024 px, worst case", which was based on an impossible combination.

### A.18e · Applied (2026-12-19): Alerts, Home refinements, coverage and the realistic calendar header
**Alerts (NV1-T)** is applied in all eleven studies: header, panel, Home section, help content, Settings › Notifications, the Privacy page and screen-reader labels.
- "Injury update", "Outbid update" and "No actions required" are used where those notices appear.
- The rendered studies contain no owner-facing "Needs You", "Injury alert" or "Outbid alert". The remaining instances are reviewer notes recording the rename.
- Mobile 2.0 is untouched.
- The commissioner's reconciliation alert belongs to the Commissioner indicator and keeps its name.

**Home HR1–HR3**, reconciled first (52 rows: 18 conform, 18 omissions, 10 partial, 6 not shown; no regressions):
- **HR1:** the Almanac front-page treatment from the League study is brought to Home. It uses only published issue text, checked against the issues.
- **HR2:** row and heading rules are removed in favor of heading weight and grouping. Two rules remain: the Alerts divider and the masthead rule.
- **HR3:** from about 1700 px, content keeps a set width and reading lines a set length; League pulse becomes a third column.
- **New frame:** a frame showing the Alerts panel open.

**Coverage (Stage 1):** every area's primary frame is drawn in three themes at all five widths. Two or more further key frames per area are drawn in three themes at 1024 and 1920. Wide screens keep a set content width.

**Fixes found and made:**
- Front Office: a table overflowed at 1024.
- Market: a button was clipped.
- Auctions: four places clipped or overlapped at 1024.
- Rookie Draft: the Results columns were clipped at 1024.
- Utilities: the search suggestions were misplaced at 1920.

**Calendar evidence** (MFL draft results and auction transactions; private file `CALENDAR_EVIDENCE.md`):
- **Rookie Draft:** Memorial Day Sunday in 2023–2026; in June before 2023.
- **ERA:** ended at least three days before the draft in 2021–2024. In 2025 its window overlapped the draft, though no bids were placed during the draft. The first 2026 nomination came on Monday after the draft.
- **FAA:** opened between July 25 and August 3, ended between August 4 and August 13 (2021–2026), and never overlapped the ERA or the draft.
- **Outdated references:** 23 found. The canon references go to TEST ENV; R09 is corrected here.

**Realistic header combinations** (C1–C9), drawn for the commissioner's header with high-end counts at all five widths and three themes:
- **One row** at 1280–2560 in every case.
- **At 1024:** C4 (draft running into Monday's ERA opening) and C6 (FAA on a Front Office deadline day) fit only with one more spacing step, which leaves text size unchanged.
- **C2** (the rookie extension deadline, if Market also shows a deadline) needs a second row at exactly 1024.
- **Impossible, so not drawn:** Game Day with the draft or an auction; Game Day with Deadline today; three markers at once.
- **Simple fallback:** a second row for Search, Alerts, utilities, account and Commissioner. It appears only when one row still doesn't fit after every fold step: browser zoom, long franchise names, or C2 at 1024.

**Open decisions (one at a time):**
1. The extra spacing step (NV1-S).
2. Whether the expired-rookie trade cutoff shows as Market "Deadline today".
3. Whether a Front Office deadline can fall inside the FAA. None did in 2021–2026.

**Not verified:** Safari, phones, screen readers, measured contrast, signed-in behavior.

### A.19 · What remains before Gate 1B can close (updated 2026-12-19, after NV1-T)
Measured against [12_GATE1B_REMAINING_SEQUENCE.md §3.1](12_GATE1B_REMAINING_SEQUENCE.md). This supersedes the first version of this section. That version listed HR1–HR3 and NV1-T as open and the theme coverage as partial (consistency findings C4 and C5).

**A. Outstanding design requirements (Gate 1B)**

| # | Requirement | State |
|---|---|---|
| A1 | Every area ruled and recorded | **Done:** R01–R12; V1 (NV1, NV1-T), V2 (HV1, HR1–HR3 applied), V3–V11 |
| A2 | D4, D5, D6 | **Done** (2026-12-18) |
| A3 | Stage 1 coverage | **Done for key frames:** each area's primary frame in three themes at all five widths; two or more other key frames in three themes at 1024 and 1920 (§A.18e). Secondary frames are drawn in their designed theme only; this is recorded, not a gap in the rulings |
| A4 | Whole-product consistency pass | **Audit done** (§A.20): 16 design fixes being applied; then one final approval of the consistent whole |
| A5 | Small open decisions, one at a time | NV1-S spacing step; Market "Deadline today" for the expired-rookie trade cutoff; a Front Office deadline inside the FAA; HC5 vs a published issue title (§A.20 C2); two LV1 points; three Rookie Draft details; Market Restricted state; Game Day taxi wording |
| A6 | Parking lot classified | **Done** (P62 deferred, P63 staged) |
| A7 | V12 franchise identity | **Waiting on Identity Studio** (#1761, P61; DE1 open). Initials until then |
| A8 | R17 Gate 1B as a whole | Presented after A4, A5 and the V12 disposition |

**B. Later: implementation and technical validation (not Gate 1B)**
- **TEST ENV:**
  - canon calendar corrections (23 references);
  - the authentication review;
  - server checks for drafts and auctions;
  - Alerts deduplication and preference storage;
  - backward-compatible UPS Center links;
  - real marker state.
- **Gate 1C:**
  - the design system (tokens, components, one content width, automated contrast);
  - an interactive prototype.
- **Gate 2:**
  - every M item;
  - real browsers and devices, screen readers, zoom and signed-in behavior;
  - space-based folding as implemented (NA6);
  - retirements, each with its own release go.
- **Data:** P54 ownership register, P24, RR-09, #1487.
- **League-rule path:** RD11, LG11, P17, P31, P32, the D6 rule part.

### A.20 · Whole-product consistency audit (2026-12-19)
All eleven rendered studies were compared against Part A, VD1–VD3, VD3-F and every area ruling. The full table is in the private review folder.

**Findings by class:**
- **16 design fixes (Gate 1B).** Being applied to every study.
- **7 implementation items (Gate 1C/2).** Design-system tokens and components.
- **11 accepted variations.** Each is intended by a ruling.

**The design fixes:**
- **Franchise name:** the area studies still hid it below 1800 px, against NV1-Q4. The shell header is reused.
- **Content width:** one rule replaces eight different caps. Above 1920 px, content sits in one centered 1872 px column with the header aligned to it. Reading text stays at 72 characters or fewer, and tables are sized to their columns.
- **Codes on owner screens:** issue numbers and ruling codes are removed in Statistics, Auctions, Game Day and Front Office; the PV1 rule now applies everywhere.
- **Status labels:** one sentence-case treatment, and "Not available" throughout.
- **Franchise initials:** one set.
- **Commissioner indicator:** shown in every frame of the commissioner's own session (UV1-Q1).
- **Viewing-as banner:** one wording.
- **Tab casing:** sentence case for tabs, sub-tabs and panel titles (CR-A14). The nine destination names and the product names stay as they are.
- **Smaller fixes:** 3 px corners, the Light Auctions footer, no ↗ on internal links, button wording.

**Possible contradictions:**
- **C1, Home frame 8:** it showed "No actions required" beside a required check that is not configured. NV1-Q5 governs, so it is corrected to show the check as unavailable. A genuine study error, not a ruling conflict.
- **C2, the bracket name:** HC5 ("Hawktuah Bowl") conflicts with the title of a published issue ("Hawk Tuah bracket"). **For Keith.** Does HC5 cover product labels only, leaving published issue text as printed?
- **C3, Market tab names:** R07 MK1 named the Market tabs; CR-A14, approved later, sets sentence case. MK1 ruled the structure, not the casing, so CR-A14 applies. Not a contradiction.
- **C4 and C5, this package:** §A.19 was stale. Corrected.
- **C6, the Auctions footer:** the AU2 Classic MFL backup link is an approved fallback and stays; §A.18b's wording is corrected.

### A.21 · Final navigation and consistency rulings (Keith, 2026-12-19): all ten fully approved
| Decision | Ruling |
|---|---|
| **NV1-S** Responsive header spacing | Fully approved |
| **NV1-M** Expired-rookie trade deadline | Fully approved |
| **NV1-F** Front Office deadlines during the FAA | Fully approved |
| **CP1** Historical franchise names | Fully approved, subject to individual commissioner approval |
| **CP2** Reports Library category | Approved: **Statistics & Methods** |
| **CP3** Rookie Draft event indicators | Fully approved |
| **CP4** Undrafted rookie acquisition eligibility | Fully approved |
| **CP5** Projected rookie salaries | Fully approved |
| **CP6** Market Restricted status | Fully approved |
| **CP7** Game Day taxi-squad transactions | Fully approved |

**NV1-S.**
- One additional reduction in spacing between navigation items is allowed.
- Typography, readability and clickable areas are preserved.
- The approved two-row fallback is preferred over an overcrowded single row.
- Alerts and Commissioner stay visible and separate.
- Folding and the fallback are decided by available space, not fixed breakpoints.
- **Correction:** the 2026 trade deadline was **Wed Nov 25, 8:00 PM ET** (reconciled against #1750). The calendar evidence is corrected; the stale canon lines go to TEST ENV.

**NV1-M.**
- Market shows "Deadline today" when the expired-rookie trade cutoff applies, clearly distinguished from the general trade deadline.
- Market and Front Office reference the same authoritative calendar event.
- The indicator is removed when the deadline passes.
- The deadline does not add to the Alerts count.

**NV1-F.**
- Design around realistic UPS calendar scenarios, and accommodate legitimate future overlaps without a separate pattern.
- Indicators are derived from actual configured deadlines.
- An open action window is not a deadline.
- Automatic events stay distinct from owner obligations.

**CP1.**
- Original historical source records are preserved.
- Commissioner-approved neutral display names are used where appropriate.
- The two identified historical names are presented to Keith **privately**, never in this public repository, for confirmation before their display changes.
- All historical statistics, championships, records and owner accomplishments are preserved.
- Owner career records continue to combine across franchise name changes.
- Historical records are never rewritten automatically.

**CP2.**
- **Statistics & Methods** is the seventh Reports Library category. It covers statistical research, advanced analytics, methodology, scoring definitions, stat corrections and model validation.
- No eighth category and no duplicated reporting. Statistics stays the canonical home of its reports.

**CP3.**
- Preparation availability gets no extra navigation indicator.
- Live and On the clock are kept for actual draft activity.
- Preparation, rankings and queues stay inside Rookie Draft.
- Informational availability is never confused with a required owner action.

**CP4.**
- Rookie Draft eligibility is distinct from Market acquisition eligibility.
- **Locked** is used only when an actual temporary acquisition restriction exists, with the reason and the acquisition pathway.
- Eligibility is rechecked when the draft concludes.
- **Not verified** is shown when the authoritative check can't complete.
- The approved acquisition statuses are kept; no new states.

**CP5.**
- Projected salaries and possible ranges are shown before draft positions are official. They are derived from the approved salary schedule and the possible draft positions, and narrow as the order is established.
- Once the order is official, the exact scheduled salary is shown.
- Projected obligations are distinct from confirmed contracts and cap commitments.
- The shared Front Office calculation framework is reused.
- No contract exists before a confirmed selection.

**CP6.**
- Restricted stays an acquisition state, used only when a verified league rule prevents the acquisition. The actual reason is given.
- **Locked** means temporarily unavailable. **Restricted** means a league rule prohibits it. **Not verified** means eligibility can't be established.
- One shared authoritative eligibility service.
- No invented restrictions and no new league rules.

**CP7.**
- Routine owner-authorized taxi promotions and demotions execute directly, without commissioner approval.
- **Outcomes:** Applied · Not confirmed · Not changed · Held for the commissioner, which is used only for authorized exceptions.
- **"Recorded for commissioner" is removed** as an outcome.
- Transaction and audit history are preserved.

**Superseded or settled by these rulings:**
- §A.19's open small decisions.
- §A.20 C2, the bracket name: governed by CP1's principle. Published source records are preserved, and the display name is the commissioner-approved one.
- The pending LV1 points (hidden historical names → CP1; seventh category label → CP2).
- The three Rookie Draft details (→ CP3, CP4, CP5).
- The Market Restricted state (→ CP6).
- The Game Day taxi wording (→ CP7).

**Scope.** No implementation, merge, deployment, production change or new workstream is authorized. PR #1754 stays an unmerged draft.

### A.22 · R17 Gate 1B closure ruling (Keith, 2026-12-19)
**Ruling: Option A, conditional closure.** ChatGPT's independent review and refinements are incorporated. **Gate 1B is recorded as Conditionally Approved — V12 Pending.** The basis was the [readiness assessment](15_R17_READINESS_ASSESSMENT.md), and the 89 rows are tracked in the [disposition register](14_GATE1B_DISPOSITION_REGISTER.md).

**Reconciliation applied before recording closure** (register rows refined; no visual review reopened):

| Item | Refinement |
|---|---|
| XA-2 | "Estimate" is kept for validated win-probability figures (R04 G4). The studies already show win chance as withheld or Not available, so no study change was needed |
| XA-10 | The Gate 1C interactive prototype covers simulated draft-pick submission, auction bidding, Front Office direct execution, Alerts, commissioner franchise viewing and session-expiry recovery |
| XA-15 | The legacy Roster Workbench is explicitly included in the retirement safeguards |
| XA-21 | No unapproved automatic picks in live production; isolated testing, mock drafts and commissioner rehearsals are kept |
| XA-7, XA-18 | Presentation is standardized without rewriting historical source records, inventing missing player identities or suppressing unresolved financial entries |
| P12, P30 | The full authentication, public-access and private-data safeguards are kept; unapproved public datasets stay withheld |
| LG11 | Kept as a separate evidence-based tiebreaker review, without presuming it needs a league vote. Owner: Keith |

**What closure preserves:** every approved functional requirement, visual standard, acceptance criterion and outstanding dependency. Routed requirements are **not** completed by this closure; they stay open with their owners.

**Mandatory V12 condition.** Coordinated with the existing Identity Studio workstream (#1761); no parallel identity system. V12 must demonstrate:
- all twelve approved franchise identities;
- appropriate presentation in Dark, Light and High Contrast;
- consistent use throughout Desktop 2.0 and the shared components;
- preserved artwork authority and privacy rules;
- appropriate fallbacks where necessary.

Placeholder initials are not final artwork approval. V12 needs its own formal review and approval before the condition clears and Gate 1C is finalized.

**Next:** the [Gate 1C proposal](16_GATE1C_PROPOSAL.md) goes to ChatGPT for independent assessment, then to Keith for authorization.

**Not authorized:** Gate 2, production changes, deployment, merging, Mobile 2.0 changes and new workstreams. PR #1754 stays an unmerged draft.

### A.9 · Remaining area inventory (after Home)
| # | Area | Approved basis | Outstanding visual refinements | Evidence state | Influence |
|---|---|---|---|---|---|
| V1 | Navigation and shell | R01; VD2; CR10 | Commissioner sidebar; More menu content; Live marker rules; header at 1024 with long franchise names | Header drawn on six screens; no dedicated study | — |
| V3 | Front Office | R03-1 to R03-7 | P19, P21, P23, P25, P29, P33: preview season and years, subtotals, expanded groups, slide-over, Light gold contrast, full salary schedule | One screen in the comparison; needs Cap Plan, Contract Actions and slide-over | Front Office |
| V4 | Game Day | R04 G1–G6 | P39: lineup editing, live freshness, Playoffs tab | One screen in the comparison | Broadcast |
| V5 | Players | R05 PL1–PL7 | P46: profile, Browse, Compare, Watchlist | No study in the approved direction | Front Office |
| V6 | Statistics | R06 ST1–ST7 | R06 §8 and §11: ranks, periods, benchmarks, participation states | One screen in the comparison | Front Office |
| V7 | Market | R07 MK1–MK7 | Four tabs (corrected); My Bids, War Room and Results not drawn; "lot" removed | One screen in the comparison | Front Office |
| V8 | Auctions (FAA, ERA) | R08 AU1–AU12 | Seven financial lines, live states, compliance groups, Prepare and Results tabs, ERA | One room screen in the comparison | Broadcast |
| V9 | Rookie Draft and Draft Night | R09 RD1–RD14 | Three experiences, board readability, Round 6 Order Reveal | RD3 broadcast study predates the direction | Broadcast |
| V10 | League (with UPS Center and history) | R10 LG1–LG11 | Reports Library, forecast, names by year, Championship and Hawktuah Bowl presentation | No study in the approved direction | Almanac for history |
| V11 | Utilities and commissioner | R11 UT1–UT11 | Eight-section commissioner map, Calendar, Notifications, Settings, Help | No studies | Front Office (contextual sidebar) |
| V12 | Franchise identity presentation | D4, D5, CR5 | Twelve identities in three themes; RD artwork pending | Fallback monograms only | — |

**Proposed order after HV1** (one decision at a time):
1. V3 Front Office;
2. V7 Market and V8 Auctions;
3. V4 Game Day;
4. V6 Statistics;
5. V5 Players;
6. V9 Rookie Draft;
7. V10 League;
8. V11 Utilities;
9. V1 shell consolidation;
10. V12 when Identity Studio delivers.

## Next
- **VD1–VD3 and VD3-F ruled 2026-12-18**; the visual direction group is closed (§A.5–§A.7).
- **HV1 ruled 2026-12-18**: Home approved with refinements (§A.8a).
- **FV1 partially approved 2026-12-18** (§A.10a). Front Office fully approved (§A.10c); the visual review is closed. V7 Market and V8 Auctions are next, reconciled against R07 and R08 first. Market and Auctions follow once Front Office is resolved.
- The remaining area inventory and proposed order are in §A.9.
- **After VD1–VD3:** the consolidated review environment (§A.3), then the Part B area approvals in the chosen direction. Home v4 predates the direction, so it will be redrawn for V2.

# R05 · Players: formal review package (**fully approved and CLOSED 2026-12-17**, §7–§15)

UPS Desktop 2.0 (#1739), Gate 1B formal review, 2026-12-17. **This package approves nothing.** Gate 1C, Gate 2, implementation, merging and deployment are not authorized, and PR #1754 stays unmerged.

**Settled baseline: not reopened here**
- [Area review 04](../area_reviews/04_players.md):
  - §7: Option A, so Players and Statistics stay separate destinations that share components; the opening tab depends on where the profile is opened.
  - §8: the visual direction is accepted with refinements, and one private watchlist with tags is approved.
- [Area review 05](../area_reviews/05_statistics.md):
  - §8.1: ranking is approved (competition ranks with T- for exact ties; Points rank and PPG rank; the PPG minimum is half the weeks).
  - §13.2: games played is ruled. For now games are MFL score weeks, labeled. The long-term standard is verified NFL participation, pending sources (#1757, PR #1755).
- R03 and R04 rulings: Front Office owns contract actions, and Game Day owns lineups.

**What this package decides**
- the boundaries between destinations;
- the shared profile;
- discovery;
- Compare;
- watchlist storage;
- historical data;
- Desktop and Mobile consistency;
- the Gate 1A capabilities still open for Players.

**Evidence**
- Code reading of `main` and of Mobile 2.0 6180ab9d.
- MFL exports for 2026, Weeks 1–14 (weekly scores, rosters and contracts of Dec 17, injuries, bye weeks).
- Five private frames, kept in `gate1b/formal_review/R05_players/`. They show:
  - Browse with the ruled ranks, computed over every player with an MFL score (251 WR, 158 RB and so on);
  - the profile;
  - Compare;
  - the watchlist;
  - the boundary map.

## 1. Capability reconciliation

| Gate 1A row | Capability | Today | Recommended disposition |
|---|---|---|---|
| B13, B41 | Player slide-over / player card (`player_profile_master.js`, `/api/player-bundle`) | Desktop in Front Office and the Rookie Draft; Mobile 2.0 card | **PL2:** one shared profile everywhere |
| X43 | Mobile 2.0 card: Contract, Performance, Career, Schedule, News; R33 schedule, injury detail, expected return, bio | Mobile 2.0 | **PL2 and PL7:** the same sections on desktop; Mobile keeps its card |
| X44 | Mobile 2.0 team-color hero | Mobile 2.0 only; **no home found** | **PL2:** profile header in the player's **NFL team** color, with the existing contrast function. Never a UPS franchise color |
| X3, X39 | Player news (Home panel, Mobile Market › Depth) | Both | **Deferred to #1356.** The profile's News section and a Players › News view appear only after the source decision. Injuries ship at launch as their own view |
| X22 | Rookie prospects | Rookie Draft | Same profile in its prospect view (approved in AR04 §7.1) |
| X31, X33 | Workbench Compare, drawer | Desktop Workbench | Statistics; **one Compare** shared with Players (PL4) |
| — | Shortlists (Doc1 §3.4, Doc2 §4) | Not built | **Renamed watchlist** (approved: one list with tags); PL5 |
| — | Trade-bait notes (`ups_trade_bait_notes`) | Server-side, shared by Mobile and Desktop | Stay a Market and Front Office feature; not merged into the watchlist |

**Spec drift to correct in the consistency pass (P5):**
- **Compare and eras:** Doc2 §4 says "same season and scoring era". AR04 §7.5 later allowed other seasons or eras with labels. AR04 is the later reviewed text.
- **List name:** Doc1 and Doc2 say "Shortlists"; the approved name is the watchlist.
- **Section name:** Mobile says "Career" and Desktop says "History". Use one name: **History**.

## 2. Recommendations

| # | Recommendation | Why |
|---|---|---|
| PL1 | **Destination boundaries** (frame 5). Each destination answers one question:<br>- **Players:** who he is, who owns him, can I get him;<br>- **Statistics:** how he measures against everyone;<br>- **Market:** how to acquire him;<br>- **Front Office:** what to do with my own contracts;<br>- **Game Day:** whether to start him;<br>- **Auctions and Rookie Draft:** whether he is in the event.<br>**Players never transacts.** Its actions open the owning destination with the player selected. There is one profile, one Compare and one player row component | It stops duplicate tools (a second Compare, a second profile in Market) and keeps each action under one set of rules |
| PL2 | **One shared profile** (frame 2): the slide-over, with a full page that is the same component.<br>- **Sections:** Overview, Performance, Game log, Contract, Schedule, History; News after #1356.<br>- The opening section varies by context, as already ruled. Everything else is identical.<br>- **Header:** the player's NFL team color, with the contrast function (X44).<br>- **Mobile 2.0 R33 facts carried to desktop:** schedule, injury detail, MFL's expected return, bio.<br>- **Actions:** Watch, Compare, Propose trade or Bid/Add (→ Market), contract action (→ Front Office, own players only), See in Statistics. When an action is unavailable, it is disabled with the reason given | The component already exists (`player_profile_master.js`). The hero is the one Mobile 2.0 feature with no home, and the NFL team color avoids confusion with franchise identity (#1761) |
| PL3 | **Discovery: Players › Browse** (frame 1). Applies the settled ranking and games rulings.<br>- **Population:** the complete population, paged; all nine positions are first-class.<br>- **Search and filters:** one search box (player, NFL team or UPS franchise); availability shown as "Not on a roster" (a fact; Market decides eligibility); status, contract and injury filters.<br>- **Columns:** a column set per position.<br>- **Ranks:** Points rank and PPG rank, with T- ties and the minimum stated.<br>- **Games:** "G = MFL score weeks" with the label.<br>- **Header line:** the period, and whether playoff weeks are included.<br>- **Read model:** the build time is shown, and it is never used for eligibility.<br>- **Tabs:** Browse, Watchlist, Compare, Injuries | Owners can see the whole league in the same frame of reference, with every ruled label |
| PL4 | **Compare: one tool, up to four players** (frame 3), opened from Players, Statistics, Market, the profile and Rookie Draft.<br>- **Rows:** production rows, plus optional position rows. Contract rows as recorded and labeled (salary, years left, type, TCV including played years, AAV token, recorded guarantee). Cost to release comes only from the drop preview.<br>- "Highest" is a fact; salary is never graded.<br>- **Other seasons and eras** carry the canon's era label and lose highlighting. Across positions, only points, PPG and contract rows show.<br>- The selection persists across the session | It keeps the approved single Compare, and the contract definitions follow canon §6.C1 |
| PL5 | **Watchlist storage: browser-local at launch, owner-private sync later** (frame 4).<br>- **At launch:** one list with tags, stored in this browser and private to the person using it, with Export and Import. Nothing is ever submitted from it. Events read their tag, and the status wording keeps "may reach the auction" apart from "in the auction pool".<br>- **Later:** syncing between desktop and phone, privately per owner, waits for owner-level identity (new tracker). A franchise-shared list is never substituted without labeling it as shared | The site identifies only the franchise, not the person (AR04 §8.6a). This matches the R03-6 browser-local plans and the privacy direction |
| PL6 | **Historical data: profile History section, plus Statistics for multi-season research.**<br>- **Shows:** UPS seasons (team, points, games, ranks, each with its scoring-era label from canon); the ownership and contract chain from recorded events; NFL career.<br>- **Coverage is stated.** Missing seasons show "not available", never 0.<br>- **#1307 must be fixed or disclosed before launch:** the bundle's season totals omit UPS playoff weeks.<br>- No invented history | History is a section, not a page. The only known data defect is disclosed rather than hidden |
| PL7 | **Desktop and Mobile consistency.**<br>- **Shared:** one facts layer (profile data, ranks, games, contract labels) and one action set.<br>- **Per device:** layout only.<br>- **Mobile 2.0** keeps its player card, search and filters unchanged. Desktop adopts the Mobile R33 facts. Mobile gains Compare and the watchlist only by a later Mobile ruling.<br>- **The four profile defects found in AR04 §8.2** are tracked as fixes to today's product, outside Desktop 2.0:<br>  1. Tkl is solo-only;<br>  2. punter net is always "—";<br>  3. the "UPS Season" tooltip;<br>  4. the bundle skips `_ext` and routes | No owner sees a player differently on two devices, and nothing on Mobile is removed |

## 3. Evidence

- **Ranks are computed over everyone with an MFL score** (Weeks 1–14):
  - 251 WR, 158 RB, 80 QB, 146 TE, 39 K, 36 P, 391 DL, 215 LB, 394 DB.
  - PPG rank and Points rank differ, for example:
    - Brock Purdy: Points rank 2, PPG rank 1 (QB, 12 score weeks);
    - Tee Higgins: Points rank 12, PPG rank 9 (11 weeks).
  - So both ranks carry information.
- **Contract labels as recorded:**
  - Jahmyr Gibbs: TCV $73K, AAV $31K, GTD $54.8K.
  - Christian McCaffrey's record carries no guarantee, so the frame shows "—". This is not an assumed value, and the drop preview is the only release cost shown.
- **Watchlist identity:** the worker resolves a franchise from MFL's `myleagues`, which carries no person (AR04 §8.6a). Mobile 2.0 has no watchlist (none in its source).

## 4. Alternatives

| Item | Alternative | Why not |
|---|---|---|
| PL1 | Merge Players into Statistics | Already ruled out (Option A) |
| PL2 | Franchise color in the profile header | Confuses whose player he is with the owner's identity; franchise identity work is separate (#1761) |
| PL2 | No hero; plain header | Drops the one Mobile 2.0 feature with no home, without a ruling |
| PL4 | Compare six players | Unreadable at 1024 px; four matches Doc1 and the study |
| PL5 | Franchise-shared list in D1 now | A different product: co-owners would share it (AR04 §8.6a) |
| PL5 | MFL native watch list | No tags or notes; an MFL write per change |
| PL6 | A separate History page | It duplicates Statistics' multi-season research |

## 5. Disagreements, constraints and dependencies

1. **Owner-level sync isn't possible yet.** Keith's working preference is a private owner list synced across devices. The site cannot identify the person today, so sync depends on new identity work that touches auth. That work needs its own review through TEST ENV and security. I recommend not delaying the launch watchlist for it.
2. **News stays deferred.** Doc1 lists a "News & Injuries" tab. I recommend shipping **Injuries** at launch, with News added only after #1356. A tab that is empty or unlicensed is worse than no tab.
3. **Trade-bait notes stay separate from the watchlist.** They are a franchise's public signal to others; the watchlist is private. Merging them would leak private intent.
4. **The history disclosure depends on #1307,** which covers playoff weeks in season totals.
5. **The long-term games standard depends on #1757 and PR #1755.**
6. **A data question carries forward (AR04 §8.4):** the Smith-Njigba `Vet-Ext2-FL` year shape must be checked against canon before the profile shows it.

## 6. Questions for Keith (answered 2026-12-17, §7)
1. **PL1:** Are these the destination boundaries, with Players never transacting?
2. **PL2:** One shared profile with these sections, the NFL team-color header (X44) and the Mobile R33 facts?
3. **PL3:** Browse as described, with Injuries at launch and News after #1356?
4. **PL4:** One Compare, up to four players, with recorded contract rows and era labels?
5. **PL5:** Watchlist stored in the browser at launch, with owner-private sync tracked behind identity work?
6. **PL6:** History as a profile section, with #1307 fixed or disclosed before launch?
7. **PL7:** One facts and action layer across devices, Mobile 2.0 unchanged, and the four profile defects tracked as fixes to today's product?

## 7. Ruling (Keith, 2026-12-17): all seven fully approved, with ChatGPT's refinements
**Product direction:** Players becomes the UPS **dynasty scouting headquarters**, not another statistics table. Settled decisions stay approved unless modified here.

| Group | Ruling (summary; Keith's full text governs) |
|---|---|
| PL1 Destinations | Approved, with **contextual actions**. Players may open shared transaction sheets without leaving scouting: the waiver bid sheet, the contract-action sheet (own players), the auction nomination interface, the trade builder with the player selected, and the Game Day lineup context.<br>- Simple single-player actions use shared sheets; complex ones open the owning destination.<br>- They reuse authoritative services, eligibility, pricing, authorization, confirmation and verification.<br>- Filters, sort, selection and scroll are preserved on return.<br>- Unavailable actions are explained.<br>- No one-click execution from tables; no per-destination profiles, Compare tools or watchlists; no bypassed safeguards |
| PL2 Profile | One profile across Desktop 2.0 and Mobile 2.0. `player_profile_master.js` is used where appropriate, **validated, not assumed correct**.<br>**Identity:** NFL team-colored header; headshots and NFL logos where rights permit; separate UPS franchise indicators; neutral for free agents; historical NFL team on historical records; initials or silhouette fallback. High Contrast overrides team colors.<br>**Sections:** Overview, Performance, Game Log, Contract, Schedule, History (holds Career Performance), and News after #1356. **No permanently disabled News tab.** Injuries are prominent on Overview.<br>**Opening tab:** contextual defaults (Auctions → Contract; Rookie Draft → Overview or prospect). Deep links and saved preferences win; Mobile's selected-tab persistence is kept.<br>**Display:** side panel and full page from one implementation, keeping player, tab and filters, and returning to the previous position.<br>**Performance:** all nine positions; shared definitions; xFP shows Actual PPG \| xFP PPG \| Over Expectations with the unavailable treatment until approved.<br>**Contract:** the Front Office model, with no new calculator. Exact schedule, AAV segments, TCV defined, remaining obligation, guarantees where established, release cost, extension eligibility and pricing, history kept separate.<br>**Injuries and availability:** Mobile's facts come to desktop. Designation, report, practice, expected return with uncertainty, roster status, lineup eligibility and transaction eligibility are kept distinct, with source and time. Injury never auto-excludes |
| PL3 Browse | Approved: a dense scouting workspace, not a second Workbench.<br>**Population:** complete, including players with no points; joined on stable IDs.<br>**Search:** names, NFL teams, franchises, aliases, punctuation- and spelling-tolerant, disambiguated, never silently substituted.<br>**Presets** (transparent and editable): All, Free Agents, Expiring, Young Talent (configurable age), Recent Performers (defined period), Injured, My Roster, Watchlist.<br>**Filters and columns:** the combined filter list; column sets Balanced, Production, Contract, Recent Form, Schedule, Custom, per position.<br>**Ranking:** settled methodology; **filters never re-rank**.<br>**Acquisition eligibility:** eight states from Market and Auctions services.<br>**Injuries:** launch independently of News; no competitive alerts |
| PL4 Compare | One tool for up to 4 players; balanced default with expandable sections: Production, Recent Form, Opportunity, Contract, Dynasty.<br>**Financial integrity:** the canonical parser and Front Office services; never salary × years, TCV ≠ remaining, salary ≠ AAV, no "cheaper is better", no points-per-dollar verdicts.<br>**Analysis:** evidence only; no valuation engine or grades.<br>**Scope:** cross-season, position and era comparisons are allowed, labeled, with sample sizes and suppressed highlights.<br>**Workflow:** one shared selection; remove, replace and reorder; a historical player-season; a focused two-player mode.<br>Named saved comparisons are assessed through saved views. **Fix the overlapping row labels** |
| PL5 Watchlist | One year-round list. Browser-local at launch with accurate disclosures; sync separately gated.<br>**Tags:** FA Auction, ERA, Rookie Draft, Trade Target, Waivers, Monitor, plus custom.<br>**Fields:** notes, manual priority and order, date added, last edited. Personal budgets are assessed; hypothetical only; staged if large.<br>**Integration:** used in Players, Statistics, Market, Rookie Draft, Auctions and Front Office. Records survive team, contract and season changes; never auto-removed.<br>**Updates:** status updates allowed; no automatic additions, drop alerts, recommendations, push or automatic bids.<br>**Privacy:** scoped to league and franchise; account-switch isolation; nothing sent to analytics, logs, Discord or servers; browser-profile and clearing warnings; export, import and delete. Never silently made franchise-shared.<br>**Export and import:** versioned JSON plus CSV; preview; ID matching; conflicts; merge; confirm before replace; invalid records flagged; plain-text notes; formula-injection protection; no tokens.<br>**Future sync:** 7 prerequisites; owner-key encryption is an investigation only.<br>**Public trade block:** stays separate |
| PL6 History | History is a profile section with Career Performance, UPS Ownership, Contract History and Transactions.<br>**Scoring:** historical rules only, never re-scored. Regular Season, UPS Playoffs and Full UPS Season are distinct. **A "Full UPS Season" must not omit playoff weeks:** it is marked incomplete if data is missing. Player points in playoff weeks ≠ points contributed to a franchise's playoff lineup.<br>**#1307 impact assessment:** trace each reader; don't assume; contract-pricing periods follow their rule.<br>**Ownership:** draft, auction (winning bid ≠ applied contract), waivers, trades linked whole, releases, tenure, historical franchise names, confirmed unrostered vs missing.<br>**Contracts:** reuse the existing reconstruction (#1355); no new engine.<br>**Data status:** provenance and verification are kept separate; missing ≠ $0 or "no transaction".<br>**Identity:** franchise continuity across names (#1761).<br>**Launch:** reliable history with stated coverage; no false completeness |
| PL7 Consistency | One set of facts and services. Devices agree on identity, scoring, ranks, contracts, obligations, eligibility, safeguards, injuries, history and definitions.<br>**Terminology:** Watchlist; History containing Career Performance; labeled cross-era comparison; the two ranks; participation wording; free agent ≠ eligible; injury ≠ roster status; salary ≠ AAV; TCV ≠ remaining. Mobile 2.0 is not reorganized just for this.<br>**Verification:** an explicit capability parity matrix (§11); shared reference fixtures checked against independent expected results.<br>**Defects:** the four AR04 defects are documented (§12) and not reproduced; financial and eligibility defects are fixed before dependents.<br>**Experience:** viewports and themes as in R03-7 V6, plus the Mobile layouts. No Mobile redesign |

**Visual direction:** the five studies are the working foundation, not final approval. Refinements go to P46. No new Players design cycle.

## 8. Response: constraints and disagreements (with evidence)
1. **Complete population costs reads.** Browse (Doc2 §4) is already marked "list reads are expensive (#1315)". With every player, including those with no points, it needs a **precomputed read model** carrying its build time, measured for `rows_read` before shipping (D1 rules). This sets how Browse is built, not what it does.
2. **Acquisition-eligibility states per row can't each be a live check.** Showing the eight PL3 states on every row of a 2,000-player list would mean a live Market or Auctions read per player.
   - **Recommendation:** rows show the state from a cached league window (labeled with its time).
   - The authoritative check runs when the sheet opens, and the sheet's answer wins.
   - This satisfies PL1, because the shared sheet re-validates.
3. **Headshots and NFL logos are not cleared.** Showing them by default needs a source and display rights (P43).
   - My standing constraint is not to distribute player imagery publicly.
   - At launch: initials or silhouette fallback, which the ruling already approves.
4. **Snap participation in Compare's Opportunity section** comes from nflverse snap counts compiled by Pro Football Reference. Their acceptability is open under #1757. It stays unavailable until then, consistent with PL4 "where validated".
5. **Exact salary schedules must not come from MFL's raw AAV token.** Live MFL AAV can be clobbered. Schedules come from the Front Office repaired contract model, which PL2 already requires.
6. **Browser-local scoping and the commissioner.** A commissioner session can act as another franchise (AR04 §8.6a). Local records are keyed by league and franchise, so notes written while acting as another franchise land under that franchise's key on the commissioner's own browser.
   - Account-switch isolation (P40 D2) must test this case.
   - The disclosure should say the list belongs to the browser and franchise context, not to a person.
7. **Auction winning bids in History depend on GAP-01** (the auction-bid backfill under #1386). Until it lands, older winning bids show as not available.
8. **No conflict with existing rulings was found.** PL2's opening tab for Auctions (Contract) matches AR04 §7.1's "Contract history + Overview" for the Free Agent Auction. PL5's ERA tag is new and compatible.

## 9. Reconciliation with the existing Players specification
- **Effect:** these rulings supersede the corresponding text in Doc1 §3.4 and Doc2 §4. The documents are edited in the consistency pass (P5); until then this section governs.

| Spec text | Approved requirement |
|---|---|
| Doc1/Doc2 "Shortlists" | **Watchlist** (PL5, PL7) |
| Doc2 Compare "same season and scoring era" | Cross-season, position and era comparisons allowed, labeled (PL4) |
| Doc1 tab "News & Injuries" | **Injuries** at launch; News only after #1356; no disabled tab (PL2, PL3) |
| Doc2 Player page tabs "Contract · Game log · Schedule · News · History · Compare" | Sections Overview, Performance, Game Log, Contract, Schedule, History (+News). Compare is a shared tool, not a profile tab (PL2, PL4) |
| Doc2 Actions "→ Market / → Front Office" | Contextual sheets for simple single-player actions; destinations for complex ones (PL1) |
| Doc2 Browse "this season's points" | Complete population, presets, column sets, two ranks, MFL score weeks (PL3) |
| Doc2 Shortlists "Local or synced storage is a decision" | Decided: browser-local at launch; sync gated (PL5) |
| Doc2 "Not shown: xFP values" | Unchanged: Actual PPG \| xFP PPG \| Over Expectations with the unavailable treatment (PL2) |

## 10. P40: consolidated Players acceptance checklist
Verified in implementation, never in static studies.
- **M** = mandatory (data integrity, privacy, authorization, transaction safeguards).
- **S** = may be staged or withheld.

**A. Architecture and shared services**

| # | Requirement | Type |
|---|---|---|
| A1 | One stable player identity (MFL ID, cross-walked to gsis by the reviewed map) | M |
| A2 | One profile, one Compare, one watchlist, one player row | M |
| A3 | Shared statistical definitions; shared contract and eligibility services | M |
| A4 | Contextual actions call the authoritative service and its safeguards; no one-click execution from tables | M |
| A5 | Filters, sort, selection and scroll survive opening a profile or a sheet and returning | M |

**B. Discovery and scouting**

| # | Requirement | Type |
|---|---|---|
| B1 | Complete population, including players with no points; a precomputed read model with its time, measured for D1 reads | M |
| B2 | Unified search with disambiguation; never substitutes a player | M |
| B3 | Transparent, editable presets; Young Talent age configurable | M |
| B4 | Combined filters, individually removable; column sets per position | M |
| B5 | Eight acquisition-eligibility states from Market and Auctions; per-row cached state, re-checked when the sheet opens | M |
| B6 | Injuries view (six scopes) with source and time; no alerts | M |

**C. Analytical and financial integrity**

| # | Requirement | Type |
|---|---|---|
| C1 | Full-population ranks; competition ties; PPG minimum; filters never re-rank | M |
| C2 | "MFL score weeks" wording; missing ≠ zero | M |
| C3 | Position statistics for all nine positions; recent periods defined (games vs weeks) | M |
| C4 | Historical scoring eras from the canon; cross-era and cross-position safeguards | M |
| C5 | Exact contract schedule, AAV segments, TCV defined, remaining obligation from the Front Office model | M |
| C6 | xFP unavailable treatment until approval | M |
| C7 | Opportunity metrics (snaps, shares) only when the source is approved (#1757) | S |

**D. Privacy and local storage**

| # | Requirement | Type |
|---|---|---|
| D1 | Keyed by league and franchise | M |
| D2 | Account-switch isolation, including a commissioner acting as another franchise (§8.6) | M |
| D3 | Accurate browser-local disclosure | M |
| D4 | No transmission to analytics, logs, Discord or the server (checked in network traces) | M |
| D5 | JSON and CSV export; import preview, matching, conflicts and merge; formula-injection protection; plain-text notes; delete | M |
| D6 | Separate from public trade-bait notes | M |
| D7 | No server storage or sync | M |

**E. Historical reporting**

| # | Requirement | Type |
|---|---|---|
| E1 | #1307 impact assessment by reader (§13) | M |
| E2 | Regular Season, UPS Playoffs and Full UPS Season; incomplete marked; partial seasons never complete | M |
| E3 | Season drill-down to the weekly game log | M |
| E4 | Ownership continuity; whole linked trades; historical franchise names | M |
| E5 | Contract history from the existing reconstruction (#1355); winning bid ≠ applied contract | M |
| E6 | Provenance and verification distinctions; missing ≠ $0 | M |

**F. Cross-device correctness**

| # | Requirement | Type |
|---|---|---|
| F1 | Parity matrix (§11) verified row by row | M |
| F2 | Reference fixtures (rookie, FL and BL extensions, restructure, tag, expiring, IR, taxi, unrostered, no points, historical, tied ranks, missing data) checked against independent expected results | M |
| F3 | Mobile functions preserved; selected-tab persistence | M |
| F4 | The four AR04 defects not reproduced (§12) | M |

**G. Experience and accessibility**

| # | Requirement | Type |
|---|---|---|
| G1 | Viewports 1024–2560; Mobile layouts; three themes; measured contrast | M |
| G2 | Keyboard, focus, accessible charts, sticky headers | M |
| G3 | Side panel ↔ full page from one implementation | M |
| G4 | Headshots and NFL logos only with rights (P43); fallbacks otherwise | S |
| G5 | NFL identity distinct from UPS franchise identity | M |
| G6 | Compare readable at 1024 px (row-label overlap fixed) | M |

## 11. Capability parity matrix (Mobile 2.0 6180ab9d, legacy desktop on `main`)
**Categories:** E = existing functionality kept · L = required launch improvement · G = separately gated dependency · X = later enhancement.

| Capability | Mobile 2.0 | Legacy desktop | Desktop 2.0 home | Shared source or service | Disposition | Acceptance |
|---|---|---|---|---|---|---|
| Player search | Search players (R8–R10) | Workbench, FO | Players › Browse search | One player index (stable IDs) | Improve (L) | B2 |
| Position filters | Position filters (R9, R10) | Workbench rail | Browse chips (9) | Shared filter component | Preserve (E) | B4 |
| Player card / profile | Card: Contract, Performance, Career, Schedule, News; R33 schedule, injury detail, expected return, bio | `player_profile_master.js` (Bio, Stats, Game Log, News) | Shared profile | `/api/player-bundle` + FO contract model | Consolidate (L) | A2, F1 |
| Team-color hero (X44) | Yes | — | Profile header, NFL color | Contrast function | Preserve (E) | G5 |
| Selected-tab persistence | Yes | — | Kept on Mobile; desktop deep links and preferences | — | Preserve (E) | F3 |
| Breakdown: season stats, game log, ranks | Breakdown tabs (R7–R9) | Workbench drawer | Profile Performance and Game Log | Shared definitions | Consolidate (L) | C3 |
| Contract tab | If cut now, details, labels (R8–R10) | FO workbench | Profile Contract | FO repaired model | Preserve (E) | C5 |
| Team › Performance (starter scoring) | Yes (12-09) | — | League › Franchises (R04 G5) | One report | Preserve (E) | R04 |
| Compare | Not in Mobile 2.0 | Workbench Compare | Players › Compare (one tool) | Shared Compare | Consolidate (L); Mobile by later ruling (X) | A2 |
| Watchlist | Not in Mobile 2.0 | — (Rookie queue is session-only) | Players › Watchlist | Browser-local store | New (L); sync (G, P41) | D1–D7 |
| Trade-bait notes | Yes (server) | Yes | Market / FO, separate | `ups_trade_bait_notes` | Preserve (E) | D6 |
| Injuries | Injury detail, sources one at a time (#1572) | Profile flags | Players › Injuries + profile | Injury feed (lapsed handling) | Improve (L) | B6 |
| News | Market › Depth / card News | Home panel, profile News | Profile News after #1356 | #1356 source | Defer (G) | — |
| Rookie prospects | — | Rookie Draft hub | Profile prospect view | Prospect data | Preserve (E) | A2 |
| Career / History | Career | Career summary (#1307 defect) | Profile History | Seasons + reconstruction (#1355) | Improve (L), with #1307 | E1–E6 |
| Headshots | `photo.js` | Profile | Profile header | Source with rights | Gated (G, P43) | G4 |
| xFP | Not shown | 2025 desktop (held) | Unavailable treatment | #1758 | Gated (G) | C6 |

**Mobile 2.0 parity:** no Mobile 2.0 function is removed by R05. Mobile keeps its card, search, filters, breakdowns, contract tab, Performance and selected-tab persistence. Compare and the watchlist come to Mobile only by a later Mobile ruling.

## 12. The four existing profile defects (AR04 §8.2)

| # | Defect | Issue | Surfaces | Root cause | Severity | Resolution | Desktop 2.0 dependency | Evidence required |
|---|---|---|---|---|---|---|---|---|
| 1 | "Tkl" is solo tackles only; MFL's TK is solo + assisted | #1756 item 1 | Desktop profile season and game log; worker season and weekly queries | `def_tackles_solo AS def_tackles_total` (worker ~14013, 14592, 15794, 15877); profile ~1202, 1713 | Medium (statistic mislabeled; no scoring or finance impact) | Label "Solo" or show MFL's TK definition | Profile Performance (C3) must use the correct definition | Before and after for one IDP |
| 2 | Punter "Net Avg" always blank; stored net omits touchback charge | #1756 item 2 | Desktop profile season Raw Stats | `punt_net_avg` not summed (~1157–1169); stored net ≠ official | Low | Official formula or hidden with one note | Profile P stats (C3) | One punter before and after |
| 3 | "UPS Season" tooltip claims it matches PFR totals, but the filter drops Week 18 (2021+) | #1756 item 3 | Desktop profile season chip | `isReg` keeps weeks 1–17 (~1155) | Low (wording) | Describe the weeks actually included | History periods (E2) | One 2021+ player |
| 4 | The bundle never reads `nfl_player_weekly_ext` or the routes table; QB hits are selected but never displayed | **No issue yet**; added to #1756 as item 4 (comment) | Desktop profile; `/api/player-bundle` | Query and render omissions | Low (missing metrics, not wrong ones) | Read `_ext` and routes when shown, or keep them "not available" | Performance coverage (C3, C7) | One QB, one WR |

- **Scope:** none is financial or eligibility-related, so none blocks a dependent transaction feature.
- **Correction timing:** #1–#3 are current-product fixes that should not wait for Desktop 2.0 (#1756 is open). The fix goes through TEST ENV and the existing maintenance workstream.

## 13. #1307 impact assessment (starting map; completion is P40 E1)
From #1307's own reader list (verified 2026-10-15), affected readers of `src_weekly` playoff weeks:
- `/api/advanced-stats-leaderboard` (MFL Pts, PPG);
- `/api/player-consistency` (Floor, Ceil, Boom%, Bust%, Trend);
- the player game log and career stats (profile History);
- the wire packs, bad beats and trade-outcome syncs.

`/api/player-starter-rates` reads regular-season weeks only, so it is unaffected.

**Still to trace** (not assumed affected):
- Compare;
- franchise performance reports (R04 G5 reads MFL weekly results, not `src_weekly`; to confirm);
- historical valuation models;
- xFP and Advanced Analytics inputs;
- contract pricing.

The #1307 backfill is a production D1 write held for Keith's go (option 1, batch 1A); it is not authorized here.

## 14. Gate 1A capabilities assigned to Players

| Row | Capability | Disposition |
|---|---|---|
| B13, B41 | Player slide-over / player card | **Approved:** shared profile (PL2) |
| X43 | Mobile card sections | **Approved:** profile sections; Mobile keeps its card (PL2, PL7) |
| X44 | Mobile team-color hero | **Approved:** NFL team-colored header (PL2) |
| X3, X39 | News | **Deferred:** #1356; no disabled tab (PL2) |
| X22 | Rookie prospects | **Approved:** profile prospect view (PL2) |
| X31 (Compare part) | Workbench Compare | **Approved:** one Compare (PL4); research table → R06 |
| — | Shortlists | **Approved:** Watchlist (PL5) |

Every Gate 1A capability assigned to Players has an approved home or an explicit disposition.

## 15. Closure (2026-12-17)
The Players design-requirements review is **closed**: PL1–PL7 are approved.
- **Acceptance:** P40.
- **Parking and dependencies:** P41–P46, plus the existing trackers named in the register.

Nothing is implemented, verified, previewed or released.

**R10 LG5 note (2026-12-18):** the UPS Ownership history also shows the owner at the time of each stint: verified, or labeled "ownership not verified". It's never inferred from the franchise ID. See [R10 §12](R10_league_package.md).

## 16. PV1 final visual rulings (Keith, 2026-12-18): acceptance additions
PV1 and PV1-Q1..Q5 are fully approved. Record: [P5 §A.14a](P5_consistency_review_package.md). These checks join P40. **Not authorized for implementation.**

| # | Check | Source |
|---|---|---|
| PA1 | Player profiles keep NFL team branding; headshots appear only from an approved image source, with an initials fallback | PV1 |
| PA2 | A bid or add control stays disabled until the live Market eligibility check answers for that team | PV1, PV1-Q1 |
| PA3 | A commissioner acting as another franchise never sees or changes that owner's Watchlist | PV1 |
| PA4 | Contract figures come from Front Office's authoritative calculations; anything unreconciled reads Not verified | PV1, PV1-Q2 |
| PA5 | Owner-facing screens carry no internal issue numbers, development terms or redundant explanations; provenance is plain source and date | PV1 |
| PA6 | Accessibility, responsive layouts and browser validation remain open requirements until verified | PV1 |
| PA7 | Acquisition states are exactly Bid, Add, Locked, Restricted, On a UPS roster, May enter auction, In auction pool, Not verified | PV1-Q1 |
| PA8 | Ownership ("On a UPS roster") is never presented as trade eligibility | PV1-Q1 |
| PA9 | Injury filters are exactly All players, UPS rostered, My roster, Free agents, Watchlist, Recently changed; one definition across Desktop and Mobile | PV1-Q1 |
| PA10 | Injury alerts alone never count toward Needs You | PV1-Q1 |
| PA11 | Recorded MFL contract data is preserved; an independently derived contract that disagrees is flagged, not silently corrected | PV1-Q2 |
| PA12 | The original contract structure and the remaining salary schedule are shown as separate facts | PV1-Q2 |
| PA13 | One authoritative contract record serves every destination | PV1-Q2 |
| PA14 | Expected-return dates are labeled confirmed, estimate, through season end (MFL estimate, original MFL date kept, end date from the season's calendar), unconfirmed MFL date or unavailable, with source and date. Injury, retirement, roster and lineup eligibility are separate statuses | PV1-Q3; follow-up 2026-12-19 |
| PA15 | A passed expected-return date never implies a healthy player | PV1-Q3 |
| PA16 | Injury designation, UPS roster status and lineup eligibility are separate fields | PV1-Q3 |
| PA17 | Practice participation (full, limited, did not practice, missing report) appears only from an authorized source, with source and date, and never implies availability (staged, P63) | PV1-Q4 |
| PA18 | Stat corrections use the one shared record, classified official scoring correction (independently confirmed), MFL score updated, MFL score added or UPS data correction; an observed MFL change is never assumed to be an official NFL correction; full audit fields kept; latest verified figures display normally; history is reachable from the Game Log and the reporting catalog | PV1-Q5, SV1-Q6; follow-up 2026-12-19 |

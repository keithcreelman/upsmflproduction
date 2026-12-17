# R05 · Players: formal review package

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

## 6. Questions for Keith (all together)
1. **PL1:** Are these the destination boundaries, with Players never transacting?
2. **PL2:** One shared profile with these sections, the NFL team-color header (X44) and the Mobile R33 facts?
3. **PL3:** Browse as described, with Injuries at launch and News after #1356?
4. **PL4:** One Compare, up to four players, with recorded contract rows and era labels?
5. **PL5:** Watchlist stored in the browser at launch, with owner-private sync tracked behind identity work?
6. **PL6:** History as a profile section, with #1307 fixed or disclosed before launch?
7. **PL7:** One facts and action layer across devices, Mobile 2.0 unchanged, and the four profile defects tracked as fixes to today's product?

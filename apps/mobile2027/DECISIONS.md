# UPS 2027 beta: current design decisions (read before changing a screen)

This is the working ledger of Keith's rulings for the 2027 mobile beta (`apps/mobile2027`). Each entry states the rule now in force and what it **supersedes**, so older wording, mockups or review notes are not reintroduced. The full message history is on issue #1493 and PR #1514. When a new ruling conflicts with an entry, add the new rule and move the old one under "Superseded". Never delete history.

Status words: **In force** (built or to be built as stated), **Proposed** (a number or threshold awaiting Keith's approval), **Not authorized** (do not build or release).

## Release boundaries (in force)
- Preview only: an isolated, recorded-data test preview on its own Cloudflare Pages alias. It makes no live data requests and has no fallback.
- One Known issues list.
- No merge, production deployment, Worker release, migration, data cleanup or xFP activation without Keith's explicit go for that action.
- xFP PPG and Over Expectations read **Not Available** on real-data previews until activation is approved.

## Navigation and shell
- **Compact scrolling header (R8, in force).** Navigation tabs stay accessible. The team heading and freshness line scroll away. The preview marker reads **Test · Recorded data** with Known issues reachable from it. Recording timestamps live in the preview information, not in the banner. *Supersedes:* the full-width "TEST BUILD · RECORDED DATA · recorded … · VIEW ONLY" banner (R7b).
- Position colors and OFX/SFX/DFX labels (in force, settled).

## Team › Roster
- **Byes (R8, in force).** The Byes section starts collapsed. A verified individual BYE row has no expandable game-detail panel. Use a concise "Week N lineup" heading where context is needed. *Supersedes:* the paragraph "Slots are today's lineup (Week 11). The lineup for a later week is not set, so these players may not fill the same slots then."
- **Bye coverage (R9, in force).**
  - Bye players are grouped by their own position, not their lineup or flex slot.
  - Each week shows whether the full legal starting lineup can be filled: an exact assignment, mandatory slots then OFX/SFX/DFX by eligibility, never one player in two slots. Slots come from roster.js SLOTS (canon §B4).
  - A shortage is shown only when no assignment fills every slot.
  - Questionable, Doubtful and Holdout never reduce coverage. Confirmed absences are listed apart as "Not counted".
  - *Supersedes:* the R8 bye groups labeled by today's slots ("RB2, TE1").
- **Confirmed absences in later weeks (R10, in force; Keith 2026-11-23: "Confirmed absences reduce future coverage. Questionable does not.").**
  - A bye removes a player in its week.
  - **Current week:** an MFL roster designation (IR, IR-R, PUP, NFI, SUSP, RET) or an Out game status removes the player (a confirmed absence).
  - **Later weeks (R10 correctness fix, Keith 2026-11-23):** a designation has no verified duration in the data (MFL's export carries no week or end date), so it is **not** carried forward as a confirmed absence. IR, IR-R, PUP, NFI and SUSP make the player's availability **not confirmed**: he is not counted as available and not listed as confirmed absent ("Not counted · availability not confirmed"). An MFL expected-return date is evidence of uncertainty, not clearance. Only RET (retired) is a confirmed absence in every later week.
  - Out is a game status for the current week only; it is never carried to a later week.
  - Questionable, Doubtful and Holdout never remove anyone. With the injury read expired or missing nobody is removed for injury and every week says "injuries not checked".
  - *Supersedes:* the R9 "this week only" scope, and the R10 first build that carried IR/PUP/NFI/SUSP into every later week as confirmed absences (contradicted decision 6).
- **Uncertain returns and the dependency note (R10, in force; Keith 2026-11-23: "Keep uncertain IR/PUP returns separate; when coverage depends on one, show a concise dependency note rather than declaring the lineup covered.").**
  - Candidates: an active player whose availability is not confirmed (a later-week designation), a player with a returnable designation (IR-R, PUP, NFI, or an expected-return date) in the current week, and a UPS IR player with a returnable designation (current week) or any designation but RET (later weeks). None is counted as available.
  - A short week that one such player would complete reads "Covered only if [Name] returns from IR" (or PUP / NFI / a suspension); several together, "Covered only if A and B return". The week stays short, and the summary says "depends on a return".
  - Current-week plain IR, SUSP and any RET: no note (confirmed absences).
  - The 2026-11-22 recording has one such week after the fix: The Long Haulers Week 13, "Covered only if Brian Burns returns from IR".
- **Taxi options and Possible IR returns (R9, in force).**
  - Both are kept separate from confirmed coverage and start collapsed.
  - Taxi: every position-eligible taxi player, whatever his points, with call-up eligibility from the Worker's taxi rule, call-ups left (or "Not recorded"), and his recent points (R10 below). Taxi players are never counted as coverage ("Not counted in coverage").
  - **Recent points (R10, in force; Keith 2026-11-23, decision 7).** The last three settled weeks through Performance's shared cutoff W\* (tabviews.seasonCutoff), each labeled: "W8 3.0 · W9 — · W10 −1.5". Zero and negative scores show as numbers; "—" means no MFL score entry that week; "Unreadable" an entry that is not a number; "Unavailable" a failed read. Reuses Performance's reads (matchup, calendar, schedule, playerScores); no new route. *Supersedes:* the R9 weeks from the Worker's lastCompleteWeek and the "Wk 8" labels.
  - Team-wide obstacles (e.g. a full active roster) sit above the list; player-specific obstacles sit beside the player.
  - An IR player is a "possible return" only with supporting evidence (this week's NFL report lists him as practicing and not Out); IR eligibility alone is not enough.
  - No activation, call-up or lineup controls. Cap room is not checked.
- **IR badge (R9, in force).** The same red badge with a small medical icon everywhere, keeping the "IR" text.

## Player card (R33, Keith 2026-12-02, in force)
- **Schedule tab** on every target (it replaces the Preview's empty placeholder): this week's opponent, kickoff in Eastern Time, and the opponent's MFL pass (QB, WR, TE) or run (RB) defense rank ("1st is the hardest by MFL’s ranking", the Market's wording); then his current NFL team's regular season week by week: final games with the result and score, a game in progress, upcoming kickoffs, MFL's bye week as "Bye", and "No game listed" for a listed week with no game for his team that is not his bye (never guessed as a bye). Source: MFL's NFL schedule and bye weeks; the defense rank from the worker's lineup matchups. The postseason is not listed. On the Test target News is a separate tab beside it. *(Superseded on #1572, 2026-12-02: the rank is now UPS points allowed per game, 1st allows the most; see "Rank labels" below.)*
- **Injury detail** at the top of More, and one line under his name when he has a current designation (it opens More): MFL roster designation, MFL game status with the body part and week, the official NFL report (status, injury, practice) when it is current, each with its source and update time. Shown only while the injury read is fresh (the roster chips' own limit); an old or failed read says it can't be checked.
- **MFL's expected return** (supersedes the display part of the 2026-11-20 ruling, which showed it as Unavailable): shown on the player card only, labeled **MFL's estimate**; a date already past says "This date has passed; MFL hasn't updated it"; no date says "No date given"; text that is not a date is shown as MFL wrote it. It is still kept OUT of every player row of the injury read (lib/data.js keeps it apart in `returns`), so the resolver, the coverage rules and the lineup checks never use it: an expected return is not a clearance (R10 ruling unchanged), and no roster row shows it.
- **Bio** at the end of More: age (from MFL's birthdate, in Eastern Time), height, weight, college, NFL draft (year, round, pick, team; the class only when MFL gives no round, never "undrafted"), jersey. One small read per player (MFL `TYPE=players&DETAILS=1&PLAYERS=<id>`), only when More is opened; the data guard allows exactly the two added names, DETAILS and PLAYERS. The Preview's recording has no details, so it shows no bio.
- **Beta scope (Keith 2026-12-02):** contract writes are OFF on the Beta (`contractWrites: false`): Extend and MYM chips stay view only and open the Contract tab, the Actions box says "Use Front Office for now", and lib/submit.js refuses a contract write before anything is sent. Group 2 (News, NFL box scores, scoring settings, future-week lineups and drops, three-team answers, extension prices, MYM, UPS sign-in) waits for the production worker after the security release, and follows that release's final permissions and submission behavior. xFP stays **Not Available** on the Beta, with Help saying it is still being checked against UPS scoring for this league, until a league-specific validation is signed off. Helmets: verified team art only (unchanged).
- **Build stamp:** About › Build reads "<target> <first 8 of the source commit>" on the Test and Beta builds (it read "preview0.2").
- **Injury sources count one at a time (#1572 Codex finding 1, 2026-12-02):** the official NFL report is used only when `report_feed.current` is true (a fresh read can still hold last week's rows); MFL's game status and MFL's designations only while their own feed hasn't failed; MFL's expected return only with the MFL source it came from. The headline under his name never comes from a noncurrent report.
- **Beta review copy (#1572 Codex finding 2, Keith 2026-12-02):** the phone preview of a Beta candidate is built with `build.mjs --beta --review`: the same build plus `writes: false` and the title "UPS 2.0 BETA · REVIEW COPY". The page never signs in (a stored sign-in is ignored), lib/submit.js refuses every non-GET at its one network line and in `post()`, the banner reads "Review copy · real league · view only", and every sign-in prompt and About › Account say view only. The live Beta build never carries `writes: false`.
- **Phone review changes (#1572, Keith 2026-12-02):**
  - **Season stats Rank column.** Traced: the production worker has no `/api/position-season-stats` (draft #1515, held by the worker hold); asked without `L` its fall-through answered 400 "Missing L param", which the app read as a failed request, so every stat rank was "—" with the reason only in a hover title or a closed Details. The pool read now sends `L` (live targets only; the recording keeps its address), so the missing route answers 404 and reads "not available". The pool's state is said once, in a visible line right above the table: not available, didn't load (Try again), other weeks than the table, or an unexpected answer. Per-stat reasons (incomplete pool, his missing games, the minimum to qualify) are listed under Rank details, open by default. No hover-only reason remains.
  - **Fantasy points and PPG** are the first rows of Season stats on the player card ("Fantasy · UPS scoring"): MFL's weekly scores over Weeks 1..W* (the same cutoff), PPG over his scored games, and the same league-wide position ranks as Team › Performance (tabviews.statFigures). They show even without game stats. A missing, failed or loading score makes both values Not available or Loading, never 0. A rank is shown only when Performance's figures for him equal these values. Team › Performance's own Breakdown leaves them out (R8: its card already shows them).
  - **Profile tabs:** Contract | Performance | Schedule | (News, where it exists) | More. The chosen tab is kept in the address (`#p=<id>&pt=<tab>`, replaced, not a new Back step), so Reload and a page reload reopen the same tab. A free agent still opens on Performance.
  - **Opponent rank (Schedule).** Traced: the rank came from MFL's ranks on this week's schedule rows, so a club on bye this week (NYJ in Week 13) had none for a later game. It now comes from the matchup read's league table for all 32 clubs: his position group's UPS points allowed per game, 1st = allows the most (the order Lineup uses, Keith 2026-10-13), over the weeks the read used. Every rank is labeled as today's, not a forecast for that week. A club or group missing from the table says "rank not available". This replaces MFL's pass/run rank on the This week block too, so the tab has one rank and one direction.
  - **Contract actions say three things separately:** why the action is open for him (the shared window rule, e.g. "Traded for: 4 weeks from the trade to extend", canon §C4), whether a price exists (no worker extension options: "No extension price for him yet, so it can't be sent from here"; never a made-up price), and what this copy can do (review copy: "This review copy can't send anything"; Beta owner: "Use Front Office for now"). Kirk Cousins on 2026-12-02 (read only): Vet-FAA, final year, traded to Real Deal Creel 2026-11-10, extension-eligible through 2026-12-08 by the Front Office mirror; no row for him in `site/trades/extension_previews_2026.json` (refreshed 2026-11-25), so no price.
  - **Extension workflow, prepared (Keith 2026-12-02: "complete and enable extensions in the live Beta"; activation waits on the security release's final permissions; still off: `contractWrites: false`).** Sign-in: the owner's own; ownership: only his own team's player; eligibility and window: the Front Office mirror and the shared window rule; prices: only the worker's options (`extension_previews`, canonical `priceExtension`; none made up; the missing rows are #1573/#1574); before/after review and one explicit button; the exact cutoff shown in Eastern Time for a window measured from a trade or pickup ("until Dec 8, 2026, 2:27 PM ET", the #1533 rule: MFL's timestamp + whole 24-hour days, which the worker also enforces); **one send per player** until MFL shows his contract changed (the worker has no idempotency for contract writes; a refusal doesn't hold, anything else does, kept for the browser tab's session); a status the worker marks as held for approval shows **Pending approval** and is never read back as done; confirmed only from MFL's own read-back, where the worker's -FL/-BL on a loaded Ext2 sent as plain Ext2 counts as the contract sent.
  - **Owner extension through the worker (#1577), Test target only (Proposed for the Beta; Not authorized there).** Where the build sets `ownerExtension: true` (only `build.mjs --test`), Extend first asks the worker (`/api/contracts/extension-options`). Only the worker's explicit `enabled: true` switches to its flow: the worker's terms only (no page pricing), the loaded split in whole $1K, a confirm screen with the exact contract (each year's salary, total value, guaranteed, years), one send (the button is off while sending), then Extended / Sent, not confirmed (Check status, a read; never a resend) / the worker's refusal / new terms after a price change. The worker owns idempotency on this path, so it has no page hold and no MFL import from the page. `enabled: false`, no route (404) or no answer keeps the Extend above exactly as it is. The Beta's config has no `ownerExtension`; turning it on there needs Keith's go, and the production worker answers `enabled: false` until its OWNER_EXTENSION_LEAGUES lists the league.
  - **Rank labels name their metric and direction (Keith 2026-12-02):** the player card's Schedule shows "Nth-most UPS points allowed per game to QBs (of 32)" / "NYJ now: Nth-most UPS pts allowed to QBs" (1st allows the most; today's rank, its weeks named). Market keeps MFL's own pass/run defense rank but labels it "(MFL D 3rd)": 1st is MFL's best defense, the hardest matchup; its Help says MFL doesn't publish the formula and that the card uses a different measure. "Toughest" no longer appears anywhere.
  - **Review follow-ups (#1572 independent review at 71648d03):** the Schedule tab asks for this week's matchup read itself (opened from Contracts, Trades or Home it hadn't been asked) and says loading or failed (Try again) apart from "not available"; a tab a card was opened on (News) is kept in the address too; an unknown trade or pickup time reads "the window can't be placed", never "4 weeks from the trade".

## Team › Contracts and player Contract tab
- **One primary amount: If cut now (R8, in force).** It is calculated under the applicable rule: guarantee-based charge, no-guarantee rule, or the $1K-drop rule. The rule comes from the existing Worker cut-charge answer, never a new formula. *Supersedes:* the separate Remaining guarantee column and paragraph, and the arithmetic shown under If cut now.
- **Contract start wording (Keith 2026-12-06, parity decision record, contracts item 3).** The player card's Earned to date says **Contract began Week W**, not "picked up Week W": a trade doesn't reset a contract's start. Where the record can't support that (not its first season, or restructured) it says "This season's weeks start at Week W". 1.0 already uses neutral wording.
- **If cut now sort and Total Contract Value (Keith 2026-12-06, parity decision record, contracts item 2).**
  - A fifth sort, **If cut now**, orders by the Worker's current cut penalty: lowest first (as 1.0's Drop Pen column starts), reversed by a second tap. A player with no figure is last both ways. Contract exp. stays the default. *Adjusts:* R9's four sorts. Under 360 px the control is two rows.
  - Details show **Total Contract Value** as MFL records it, including amounts already earned; the player card uses the same label (was "Total value"). The year-by-year salary table is backlog.
- **Weekly earnings and guarantee timing (Keith 2026-12-06, parity decision record, contracts item 1).** In Details and in the Contract tab's If cut now and Earned to date panels, not as list columns:
  - **Earns each week**, 1.0's "Per Wk" figure (this season's salary over the weeks the contract covers; "$1K a year" or "$nK a year" where 1.0 says so).
  - Under the guarantee rule, the amount earned and **left to earn**, and **Fully earned: Expected after Week N, YYYY** from the Worker's `full_earn`, with "No cut penalty once the guarantee is fully earned." (Keith 2026-12-09, replacing the generic "Other charges can still apply": an ordinary cut after that week adds no charge. The §D2a loaded-contract settlement belongs to a cap-free retirement or jail-bird exit, not to a cut.) No date is worked out in the app.
  - If cut now names the cap season the Worker charges, when it resolves one.
  - $0 is still said only when the cap calculation returns it.
  - *Adjusts R8:* what is left of the guarantee shows again inside Details (not as a column).
- **Rookie extension deadline (Keith 2026-12-06, parity decision record, contracts item 4).** The Thursday before Memorial Day is the last day to submit; it locks 12:00 a.m. ET Friday (2027: Thursday May 27, locked from Friday May 28). 2.0 reads `mayDeadline` in `site/shared/contract_windows.js`, the same rule the server enforces, and keeps no date math of its own.
- **Details (R8, in force).** Show the original guarantee and earned-through-week amount only where applicable. Contract dates and years remaining appear on one line. The full salary schedule and the extending-team attribution are kept.
- **Contract labels (R8, in force).**
  - **Contract Type:** Veteran / Rookie.
  - **Contract Source:** a readable acquisition source, e.g. Rookie Draft, FA Auction, Expired Rookie Auction, Waiver Wire (including FCFS).
  - Extensions and tags are identified separately; the original acquisition is preserved.
  - **Loading classification** (R10 label; R8/R9 "Salary structure"): Flat / Front-loaded / Back-loaded.
  - Missing metadata reads "Not recorded".
  - *Supersedes:* internal codes such as "Vet-FAA-FL", and any "Contract Loaded: Yes/No".
- **Extension schedule and attribution (R7, in force).** The schedule follows the current contract from the extension's first season. "Extended by [team] · [year]" comes from the contract's own Ext record, never the current owner. Nine contracts have no supported year: they show the team without a year, and the dates are backlogged on #1503.
- **Traded salary (R8, in force).** Each entry shows the verified opposing UPS team, the full trade date and the signed amount, linked from transaction evidence. Multi-team trades show only supported counterparties. An adjustment that can't be linked shows its amount with "Trade details not recorded", and is reported on #1503. In the 2026-11-22 recording all 17 are unlinked, because no trade transactions were recorded; the settlement text is not used.
- **Loading classification for a plain one-year extension (R10, Keith 2026-11-23, in force).** Every plain (unsuffixed) Ext1 reads "Loading classification: Flat (one-year extension)", per the §C2 ruling of 2026-09-29 (18 contracts in the recording, Rico Dowdle among them). Every other contract reads the classification alone. There is no note about unequal salaries. *Supersedes:* the R9 line "Rule classification; the yearly salaries differ." (option A) and options B/C.
- **Contracts sorting and layout (R9, in force).**
  - The sorts are Contract exp. | Salary | Position | Name, with Contract exp. as the default.
  - Position draws grouped sections in league order.
  - Name sorts by surname, then given name, using MFL's "Last, First" field; suffixes are ignored for ordering and multi-word surnames stay whole.
  - "If cut now" and the salary-year headings sit inside the list container, aligned with the amounts.
  - Expanded details get a light inset band, not a nested box.
  - A Loading filter (R10 label; R9 "Salary structure") with All / Flat / Front-loaded / Back-loaded is keyed on the league's rule classification, separate from Contract Type. A plain Ext1 is in Flat.
- **AAV (R9, in force; year support tightened in R10).** Recorded AAV is shown by year. AAV amounts roll forward (Keith 2026-07-22, canon §C4): the current year keeps the old AAV and the added years get the new one. AAV is never total value ÷ years. A mapping the rules don't settle reads "Recorded: … · years not mapped".
  - **R10 (Keith 2026-11-23): a year gets an AAV only when supported.** The first tier is this season's. A later year is shown only when the structure places it (no extension: the AAV is fixed at signing; an extension: the remaining years are its added years, or it was made this season with two tiers) **and** the recorded TCV agrees (AAV × CL; N × AAV; or Y1 + N × AAV). A restructured extension is placed by structure alone, because a restructure re-bases TCV and keeps the AAV verbatim (§C5.1). Without that support only this season shows, and the later years read "YYYY · not mapped".
  - Verified over all 486 recorded contracts: 0 changed from R9. 467 pass the TCV check and 19 restructured extensions are placed by structure; nothing is left current-year-only. Two value oddities are reported, not changed: Tee Higgins (AAV $47K against $24K/$24K) and Courtland Sutton (AAV $20K against $15K/$15K).
- **Contract source and history (R9, in force).**
  - An extension that begins the current contract reads "Contract source: Extension". The prior acquisition shows separately as "Acquired".
  - **Contract history** is collapsed and sits below the schedule and facts. It lists acquisition, the teams in the extension record, restructures and tags, by season only. Derived seasons say so, and incomplete history is marked once.
  - Trades and restructures never add an extending team. Extension eligibility is not shown (no shared eligibility logic in the app).
  - *Supersedes:* the R8 "Later changes: Extended 1 year" line.
- **Restructure-derived extension years (R9, in force as the fallback; for the 10 recorded contracts superseded by the R10 reviewed rows below).** For the 10 contracts whose extension year is worked out from restructured terms, the app shows "Extended · year · extending team not verified". It never asserts the last name in the extension record as the extender of the contract in force: original records show that name is wrong for London, Cook, Love and Hurts (#1503 D6). *Supersedes, for these 10:* the R7 "Extended by [last Ext team] · [year]".
  - **R10 reviewed attributions (Keith 2026-11-23, in force).** `lib/reviewed_extensions.js` is a frozen list of 10 rows, checked against original records (D1 extension, restructure and three-way-trade rows by id; MFL season exports). It applies only when the player id, contract type and full contract text exactly equal the current contract. The line then reads "Extended by <team> · <season>":
    - London: C-Town Chivalry · 2026 (pre-trade extension)
    - Cook: C-Town Chivalry · 2026
    - Love: CBP · 2026
    - Hurts: The Long Haulers · 2026
    - Darnold: Gride · 2026
    - Smith-Njigba: C-Town Chivalry · 2025
    - Higgins: C-Town Chivalry · 2025
    - Mason: The Long Haulers · 2025
    - Walker III: Real Deal Creel · 2026
    - Sutton: L.A. Looks · 2025
  - In the Contract history, the token's other names stay undated "(in the extension record)" events. A changed contract, or any restructure-derived contract without a row, still reads "extending team not verified". **This is display only: the contract data is unchanged.** The Ext: tokens that omit the 2026 extenders of London, Cook, Love and Hurts await Keith's decision on a correction. Adding or changing a row needs a new evidence check and Keith's go (test: `tests/mobile2027_reviewed_extensions.test.mjs` against `tests/fixtures/mobile2027/reviewed_extensions.json`).

- **Contract actions: chips (R17, Keith 2026-11-29, in force).** Asked "action chips on Team › Contracts (like today), or profile actions only?", Keith answered "Contracts - Chips and Actions Chips". Team › Contracts carries a row of action chips like the current phone app: MYAC, Extend, Restructure, MYM, Tag, Cap Adj, Ledger. Each action chip lists the viewer's eligible players with each player's deadline. Tapping one opens the player, where the action button sits. Eligibility comes from the current app's Front Office mirror (site/m/front_office_actions.js), taken byte for byte, never re-derived. Submitting follows the contract change gate (docs/CHANGE_PLAYBOOK.md §0): dry run, a before/after Keith approves, then a test-league write. *Supersedes:* the R9 line "Extension eligibility is not shown".

## Team › Roster › Lineup planner (R12, Keith 2026-11-23, P1; build on an isolated branch, not published)
- **What it is.** A local, unsaved what-if of the current week's lineup, labeled "Plan only · not submitted". Tap a slot badge (the badge is the control; the player's name still opens the profile) to see the slot's choices; pick one to apply it as a swap. A bench player swaps in (the occupant goes to the bench); two starters trade slots when each fits the other's slot (OFX, SFX and DFX included). Reset returns to the recorded lineup.
- **Rules reused, not reinvented.** Slot positions, who may start (not IR, taxi or bye), locks (canon §B4: once his game has started he can't be moved in or out), and the lineup checks mirror `site/m/front_office_lineup.js` and `site/shared/lineup_flex.js`; a parity test runs reviewed fixture copies of those files against the planner for every team in the recording. One player is never in two slots (a move is a swap). Locks come from the lineup week's game status in the matchups read; an unknown status counts as locked and says so.
- **Unavailable moves.** A player whose position the slot doesn't take is never offered. A bench player on a bye, or whose game has started, is listed as "Can't move here now" with the reason; injured reserve and taxi players are one short line. A locked occupant's slot opens with one sentence and no choices.
- **Where the plan lives.** Page memory only (`S.plans`, by team and week): it survives a team switch (the team sheet marks "Lineup plan · N changes · not submitted"), other tabs and views, past weeks and opening a profile; it is gone on reset, reload or close, and the banner says so. Byes and past weeks always use the recorded lineup. It is never stored, sent or submitted; there is no submit control, no sign-in and no new route.
- **Not in scope:** saving or submitting (BL-M16, blocked on BL-I20 to I27), bench advice or scoring (BL-M33), matchup coloring.

## Team › Performance and Breakdown
- **Starter scoring (Keith, 2026-12-09; design approved, view-only preview first; not released).** Team › Performance opens on one row per position (QB RB WR TE K P DL LB DB), in the league's lineup order, as on Roster (Keith 2026-12-09; was worst season rank first): season rank (Weeks 1 to W*), last-four-completed-weeks rank, and the gap to league average per start. Start counts are not on these rows; an opened position shows them for both windows, for the position and for each player. MFL records no lineup slot, so there is no by-slot view. A start counts at the player's own position, flex and superflex included; per team it is points / starts, and the league average is the mean of the teams. Ties share a rank; a position with no starts has none. A position opens in place on its players with four weekly results (started, Bye, 0.0, no score recorded and not on the roster are distinct); a tap opens the player card on Stats. A departed starter reads Traded or Cut only when MFL's transactions show that as the latest thing between the team and him, else No longer on roster. **Supersedes** here the inline Breakdown, search, position chips and sort, week projection (it stays on Roster), injury and Starting/Bench tags, the live chips and the roster-count line; the entries below about those on Team › Performance no longer describe this screen. The player card is unchanged.
- **Team history is not a global PPG-rank requirement (R11, Keith, revised closeout 2026-11-23, in force).**
  - **One cutoff:** every season figure and rank runs through the last all-final NFL week, whatever the team history covers. Missing or lagging history holds nothing back.
  - **Eligibility basis (half of team games, ties shared, zero and negative scores count):**
    - history through the cutoff: the club(s) the history shows, as before;
    - history behind (through T below the cutoff): a player the history shows with no club change uses his current club's schedule through the cutoff (provisional); a player with a known change, a missing or a conflicting record is unresolved on his own (his known clubs are never replaced by the current one);
    - no history: every player uses his current club's schedule (every week is a team game except his club's bye; provisional).
  - **Unresolved on his own (no PPG rank, reason in his Breakdown, points and PPG still shown):** a score in his current club's bye week, more scores than his club has played, no current club, no known bye, or a recorded club change that history does not cover. An unresolved player neither takes a place from anyone nor widens anyone else's rank.
  - **Disclosure:** said once in Help ("PPG rank without team history") and in the Known issues list; each Breakdown's rank details label the basis "Provisional". No history line in the header. Fallback eligibility is not presented as independently verified.
  - **Bounded:** no new historical roster table, migration, backend deployment or identity research.
  - *Supersedes:* R6/R7 "history behind: every figure waits at the history's week" and "no history: the PPG rank is — for everyone".
- **Wording and order (R11, in force).** The visible "Actual PPG" is "PPG" (calculation unchanged). Team tabs read Roster | Performance | Contracts | Cap & picks. Contracts filters: "Roster status" (All | Active | IR | Taxi) and "Salary structure" (All | Flat | Loaded; Loaded = supported Front-loaded plus Back-loaded). Player Details keep "Loading classification". *Supersedes:* "Show", "Loading", and the separate Front-loaded / Back-loaded filter choices.
- **Lineup projection (R11, in force).** Each active lineup row shows the selected week's "Proj. 19.7" from the existing projection read and its pregame validity rule; "Proj. —" when there is none, never a guess. No new provider or route (the lineup view now asks the same read Performance already used).
- **xFP PPG and Over Expectations (R31, #1283, Proposed; built on the Test target only, draft PR; activation awaits Keith's go).**
  - **Source:** the UPS Center's weekly files (`site/wire/data/xfp_<season>_wk<NN>.json`: nflverse ffopportunity, re-scored with UPS rules by the Stats Workbench's `score_offense`), taken by the build as ONE pinned derived copy (`shared/xfp_season.pure.js`). Only the Test page carries and loads it; the Preview and the Beta keep **Not Available** (Release boundaries above). No new route, no D1, no request.
  - **What Over Expectations compares (Keith 2026-12-01, option A, in force; Codex #1562 MAT-2/MAT-3, asked on #1503 comment 7295088005; Codex also recommended A).** The same scoring pieces on both sides: catches, yards, touchdowns, first downs, two-point plays and interceptions, re-scored with UPS rules and **no yardage bonus on either side**. Both sides come from one nflverse pull (`wire_xfp.py components`, fields `xfpBase` expected and `fpBase` actual). Sacks, fumbles, long-TD bonuses and anything else the model doesn't price count on neither side, so Over Expectations can differ from the card's PPG − xFP PPG; Help says so. The Wire's and Stats Workbench's own xFP (bonuses on expected yards) is unchanged.
  - **Figures:** only MFL scored games that also have an [expected, actual] pair count, on both sides (Codex #1562 MAT-1, fixed 2026-11-30: a missing pair is missing data, never a 0). xFP PPG = expected over those games ÷ their count; Over Expectations = (actual − expected) over the same games ÷ their count. X = W\*, or the copy's last week when it is behind, said once at the top ("xFP through Week 11."). "—" (never 0) with no scored game, no game with a pair, or a score that didn't load.
  - *Supersedes (2026-12-01):* Over Expectations = (full MFL points − xFP with yardage bonuses on expected yards) ÷ games (R31 first build, 2026-11-30), and the "awaiting Keith's ruling" marker.
  - **Positions:** QB, RB, WR and TE only. Kicker, punter and defender cards carry no xFP line; Help says so once ("QB, RB, WR and TE only"). Labels: "Expected points per game from his usage … It isn't a forecast."
  - **Refresh:** a new week reaches the app only by re-running the weekly fetch, re-pinning (`build.mjs --write-lock`) and rebuilding.
- **Shared settled-week cutoff W\*** applies to every season figure and rank (R7, in force; R11: always the last all-final week).
- **The scored-game PPG denominator** is the approved one (in force, settled).
- **Weekly Fantasy ranks** are exact only (R7, in force).
- **Search players (R8 + R9 + R10, in force).**
  - It filters the selected team by name and works with the position filters and sort.
  - When nothing on the team matches, a "Search other teams" action searches the other league teams' rostered players only, from the roster read already in memory: no free agents and no new read. Each result shows its UPS team.
  - R10 (Keith: "Cross-team search must allow all relevant positions"): the other-teams list has its own position chips, All plus every position among the matching players, not limited to the selected team's positions. It starts at the selected team's filter. If none of the matches has that position, every position is shown and one line says so, so the list is never silently empty.
  - Opening a result uses the existing player profile. Returning restores the team, query, position filter, other-teams position, sort and scroll offset.
  - *Supersedes (R10):* the selected team's position filter also narrowing the other-teams list (R9).
- **Position filters (R9 + R10, in force).**
  - R10 (Keith: "Show All plus positions represented on the selected team"): All plus only the positions on the selected team's roster (IR and Taxi included), in league order, with K and P labels. They work with search and sort. "By position" stays a sort.
  - Team switch: the filter stays if the new team has that position. Otherwise it resets to All and one line says so ("No K on …, so Position is back to All."); the next filter, sort or search action clears the line. Search, sort and other-teams state are kept.
  - In the recorded data every team has all nine positions, so the reset path is covered by unit tests, not by the recorded preview.
  - *Supersedes (R10):* all ten chips always (R9) and the open question on which chips to show.
- **Breakdown behavior (R9, in force).**
  - Opened content scrolls into view without hiding the player's card under the sticky tabs.
  - A game detail collapses when the log view changes.
  - Game details carry no duplicate fields (attempts appear only in completions/attempts), and sacks taken and sack yards lost are separate.
  - K and P are used in every badge, heading and rank.
- **Breakdown tabs (R8, in force).** **Season stats | Game log**, defaulting to Season stats; switching replaces the content. The Game log keeps Fantasy / Stats / Usage / Red zone and the position-specific alternatives. The Breakdown does not repeat the card's total points, total-points rank or projection, and drops instructional copy ("Tap a game for details", "Not recorded, never zero"). *Supersedes:* the stacked season-stats-plus-log expansion (R6/R7).
- **Season stat ranks (R7b final + R7c, in force).**
  - Exact, ties shared, or "—" when any incomplete figure could change the place. No range is displayed for any stat.
  - Rank details give the bounds and the cause: missing figure, partial figure, or unknown eligibility.
  - Kicking distance bands show made/attempted and rank on **attempts**.
  - WR/TE carries, yards and TD rank on totals. Their yards per carry shows but is not ranked (2026-12-07, below).
  - There is no minimum-qualifier count.
  - Metric-specific minimums only where justified. All are ruled (below).
  - *Supersedes:* "WR 1 of 240" wording; four-place range display for totals (R7b) and for rates (retired R7c); band accuracy ranks and their minimums; the five-qualifier rule.
- **Rate minimums (Keith 2026-12-07, in force; each question and ruling is on PR #1515).** "Team games" is the fewest games any NFL club has played through the week.
  | Stat | Minimum to be ranked |
  |---|---|
  | Completion %, yards per attempt, air yards per attempt | 15 pass attempts per team game |
  | Sacks taken, sack yards lost | 17 dropbacks (pass attempts + sacks) per team game |
  | Yards per carry | RB: 5 carries per team game. WR and TE: not ranked |
  | Catch rate, yards per target, air yards per target | Targets per team game: RB 1.5, WR 3, TE 2 |
  | Yards per reception | Receptions per team game: RB 1, WR 2, TE 1.5 |
  | Snap share, defensive snap share | Games in at least half the team games |
  | Tackles per defensive snap | 25 defensive snaps per team game |
  | Field goal rate, extra points | 1 attempt of that kind per team game |
  | Punting gross average, inside-20 rate | 2 punts per team game |
  - INT rate keeps 15 pass attempts per team game (R10, below).
  - A figure under its minimum still shows; only its rank is "—".
  - *Supersedes:* "all **Proposed**", and the WR/TE yards-per-carry minimums (8 and 5 carries).
- **QB stats (R8, in force).**
  - Completions and Attempts are separate rows with their own ranks.
  - Completion % is a rate with an attempt minimum.
  - INT shows the count only, with no rank.
  - **INT rate** = INT ÷ attempts × 100 is ranked, lower is better, with a pass-attempt minimum. Below the minimum the rate shows and the rank is "—". With 0 attempts the rate is "—".
  - R9 (in force): it shows two decimals; ranks use the unrounded rate, and identical rates share a rank.
  - R10 (Keith: "Retain the 15-attempts-per-team-game INT-rate minimum. Replace the league-minimum-games denominator with each player's supported historical NFL team games through the shared cutoff only after verification and an impact comparison. Below-minimum players retain their count and rate, without a rank."):
    - The 15-per-team-game minimum is retained.
    - The app uses each QB's own club games (15 × the games his NFL club(s) played through W\* while he was on them) only when the position answer carries a supported `team_games` for **every** QB in the pool. Otherwise every QB keeps the fewest-games bar (15 × 9 = 135 at Week 10). Rank details name the bar used.
    - Today the answer has no per-player club games: the recorded answer has none, and nothing in the app can derive them. **The fewest-games bar is what shows.**
    - Week 10 impact comparison on public nflverse data: the same 31 qualifiers and identical ranks under both bars. The QBs near the bar all play for 9-game clubs (S/r7notes/r10c.md).
    - The Worker field is a proposal on #1515's branch and is **not built**: `team_games`, from box-row clubs plus a club source for weeks without a row.
    - Below the minimum, the count and rate still show and the rank is "—" (tested under both bars).
  - *Supersedes (R10):* the open question on "per team game" meaning.
  - *Supersedes:* the combined Completions/attempts row and the ranked INT count.
- **Fumbles lost (R8, in force).** Not displayed in season stats or game displays. This is a display decision; official MFL points still include fumbles. *Supersedes:* the "excluding sack fumbles" rows and caveats.
- **Individual game (R8, in force).** The identity line is **Date · Matchup · Status**. A completed game omits kickoff time; an upcoming or live game keeps it. Season and week are not repeated where already visible.
- **Opponent matchup column (R8, in force).** In the Fantasy log, replaces the NFL result. It shows the opponent's UPS fantasy points allowed per game to this position, from completed games before the matchup only; rank 1 = fewest allowed; compact label "Opp vs QB: 24th". Points, sample size, cutoff and definition go in Details. IDP has its own validated definition (the opponent's offense allowing IDP production, not a defensive rank). The column appears only when a supported source is loaded. Until then the Fantasy log keeps its Result column and the dependency is reported on #1503: each scorer's game-day club per week, from the Worker's points-against engine. Never fabricated. Open for Keith: whether the opposite rank direction from Lineup's points-against rank (1 = most allowed) is acceptable, and whether to show the rank as context only, with no coloring.
- **Projection (R7 + R8, in force).** The card shows only "Week N Proj. X.X". Pre-kickoff validation, freeze at kickoff and timestamps are kept internally; the provider is in Help. *Supersedes:* the visible "captured before kickoff / frozen at kickoff" copy and the Breakdown's duplicate projection.
- **Recent/Earlier** stays out (R7, follow-up).

## Market and Players
- **Position chips wrap (D5, Keith 2026-11-30 "wrap", in force).** On Market › Find and the 🔍 Players screen, all ten position chips (All, QB, RB, WR, TE, K, P, DL, LB, DB) are always in view: they wrap to a second row on a phone instead of scrolling sideways. Measured on the test build: with the scroll, 4 chips were off screen at 375 px and 5 at 320 px (every defensive position); wrapping costs one row (50 px). *Supersedes:* the 11-18 Market find layout A detail "position chips that scroll sideways" (search first is unchanged).


## Trades
- **Accept asks first (design review D6, Keith 2026-11-30 "AGREE", in force).** On a two-team trade's Review, Accept opens a short confirmation ("Accept this trade? You get … You give …") with Accept and Back; Back returns to the same Review and sends nothing. This matches Decline, Cancel and the three-team answers, which already asked. *Supersedes:* Accept sending from the Review in one tap.

## Data defects (tracked on #1503, owner: Infrastructure session)
- Blank PFR box rows (D1): 812 rows across 2024–2026, plus 153 ext rows. Writer fix is draft #1518; cleanup is prepared, not requested.
- Red-zone load record (D2): verified for 2026 W1–10; the durable load record is a design on #1500.
- Snap identity gap for two DL (D3).
- The Worker interpretation is draft #1515. Re-recording only helps from corrected responses.

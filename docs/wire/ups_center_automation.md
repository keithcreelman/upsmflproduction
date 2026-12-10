# UPS Center: scheduled draft builder

**Status:** PROPOSAL (draft PR). The schedule is **not installed**. `scripts/install_ups_center_auto.sh` only prints the plist unless it's run with `--install`, after Keith approves.

## What Keith asked for (2026-10-08)

> "Build a scheduled process that, after a week finishes, gathers MFL results, the corrected D1 standings, player scoring, saved pre-kickoff projections, expected fantasy points, league chat, transactions and any Elias changes. It must create or update one reviewable draft PR and rendered preview for that week in the actual UPS Center format … Make the process idempotent … Validate every score, record, projection timestamp, quote link and derived claim against its source … it should never publish or post on its own."

## Proposed schedule

The schedule is a LaunchAgent on Keith's Mac, `com.upsmfl.ups-center-auto`, like the live sync. All times are local.

| When | Why |
|---|---|
| **Tue 10:00** | First draft. The week ended Monday night, and the 01:00 live sync has settled D1. This run freezes the projection evidence before Wednesday's projection ingest re-stamps the week (`mfl_projection_ingest_wednesday_overwrite`). |
| **Wed 10:00** | Retry or update. xFP and a late D1 settle often land by then. |
| **Thu 09:00** | Elias update, after the 08:00 live-sync refresh. Same PR, with the changed claims listed. |
| **Fri 09:00** | A second look for Elias. |
| **At login** | `RunAtLoad`: a Mac that was off or asleep through a slot catches up when it starts. |

**Catch-up.** Each run builds the latest finished week **and the two before it** (newest first). A week already live stops at the duplicate check, so this costs one lookup per week. The run also compares `last_run.json` with the slots above. Slots it slept through are reported in the run log, the notification ("caught up after a missed run") and the PR body ("Built late: ...").

**Why Keith's Mac, not GitHub Actions:**
- The job needs the Discord bot token in the Keychain (the Actions Discord token returns 401), wrangler's D1 access, and `gh` as Keith.
- The live sync already runs the same way, with the same PATH fix.
- **The independent backstop stays on GitHub:** `ups-center-due.yml` still fails at 12:30 PM ET Thursday and Friday when an issue is missing. So a powered-off Mac still produces an alert.

## One run (`pipelines/etl/wire/ups_center_auto.py run`)

1. **Duplicate check.** `ups_center_due.preflight_findings` covers the repo index, the Pages index and page, `ups_wire_threads`, and #league-announcements. If the issue is already live or announced, the run stops; it never builds a second issue.
2. **Evidence that would otherwise be lost:**
   - `projection_evidence_<s>_wkNN.json`;
   - `scores_published_<s>_wkNN.json`: the first numbers, so a later Elias change becomes a list of changed claims;
   - then `elias.py check`.
3. **D1 must equal MFL** for the week's scores and the standings (`ups_center_sources.d1_matches_mfl`). If not, the run is **BLOCKED** with the reasons. It never guesses.
3b. **The forecast** (Builder A, 2026-10-14). The job runs `season_sim.py --through-week N` and `week_preview.py --week N+1` itself.
   - Both read one cached input snapshot, so the Playoff Picture and the next-week scenarios are the same simulated seasons.
   - Both refuse to overwrite, so a rerun keeps the files it made.
   - A failure is recorded in the run's reasons and never stops the draft. The issue then shows a blocker box.
   - **Consistency** (merge gate, 2026-10-14). The odds print only if the forecast holds together:
     - every franchise appears once, and every value is a probability;
     - bye ≤ division ≤ playoffs, and title ≤ playoffs (byes go only to division winners, and every division winner is in the field);
     - the playoff odds total the six-team field, byes total two, titles total one, and each division's title odds total one;
     - the Week N+1 scenario cells sum to the forecast's playoff, division and bye counts for every team, since they are the same simulated seasons.
     - Otherwise an `odds:inconsistent` box replaces the table. Its text names the teams and has no numbers in it.
3c. **The season snapshot** (Builder B, 2026-10-14): `ups_center_sources.season_history`. It reads:
   - this season's weeks 1..N: scores, best possible lineups and results;
   - weeks 1..N of every season since 2017, nothing later;
   - each past playoff field from `/api/playoff-bracket?YEAR=`.

   `season IN (...)` keeps D1 on the primary key. Measured for Week 5: rows_read 60, 156, 558 and 790, for 60, 156, 540 and 780 rows returned.
4. **Inputs:** league chat (`ingest_discord_chat.py --incremental`, which only reads Discord), then xFP (`wire_xfp.py fetch`).
5. **Build and check:**
   - `wire.py build --pack`;
   - an **independent** sources snapshot (`ups_center_sources.gather`);
   - render (`ups_center_issue.py`);
   - validate (`ups_center_validate.py`).
6. **One draft PR** (`ups_center_pr.py`), decided from the open PRs that touch the article file:
   - **None:** create a draft PR from `wire/auto/<id>`.
   - **The automation's own PR, claims unchanged:** no-op.
   - **The automation's own PR, claims moved:** rebuild the branch from `origin/main`, force-push it, rewrite the PR body, and comment the **changed claims**.
   - **A PR an editor owns** (another branch, or an auto-branch commit without the `Ups-Center-Auto:` trailer): never overwritten. A comment re-checks it against current sources (changed claims, quote problems), once per distinct result.
   - **Two PRs for one issue:** stop and alert.
7. **Tell Keith:**
   - A macOS notification plus `~/Library/Caches/upsmfl-ups-center-auto/<id>.status.json`.
   - The full-issue preview PDF goes to `<id>.review.pdf`.
   - A BLOCKED or failed run within 24 hours of the deadline (8 hours before the next week's first kickoff) opens or updates **one GitHub issue for the week**, in plain words.

## Chat that may never be used

Keith 2026-10-08: the automated preview listed an excluded injury post among its editor candidates. Ruled-out chat is now filtered **before** anything is generated or committed (`pipelines/etl/wire/chat_exclusions.py`):

1. **`site/wire/data/chat_exclusions.json`:** message ids an editor has ruled out, with a category. It holds **ids only**; the text never enters the repo. If the file is missing or malformed, the run fails rather than allowing everything.
2. **A pattern net** for what the owner dossier calls never material (family, health, recovery) and for crude sexual or graphic-injury lines. Editor picks may clear an NFL-news false positive with `"clearedPattern": "<why>"`.
3. **Private names** (owners' family members) come from `chat_exclusion_terms.local.json`, which is gitignored and sits next to the owner dossier in the main checkout. They are never in the public module.

Applied in four places:
- **The sources snapshot:** withheld text is blanked at gather time; the post still counts.
- **Pack auto-picks:** `wire_data.week_quotes`.
- **Editor picks:** `weekly_recap`; a ruled-out pick fails the build.
- **The Coffee Shop candidates and the validator:** a forced ruled-out quote fails.

Ids and private names cannot be cleared.

## Sandbox demo

`ups_center_auto.py run --sandbox --week N` builds under a demo id at `site/wire/articles/_sandbox/` (`wire.py` never indexes, verifies or publishes a `_` folder). It opens a `[SANDBOX demo -- will be closed]` draft PR that commits only its own article and claims, and never opens a GitHub alert. This shows draft-PR creation and update on GitHub without a second copy of a live issue. Before a change merges, `--code-ref <branch>` (sandbox only) overlays that branch's pipeline code on the work tree, without staging it, so the demo runs the code under review.

## The story format is the default (Keith 2026-11-05)

> "this needs to be my new template." (Week 8 was hand-built as a story edition, merged in PR #1436; the generator now builds that shape.)

`ups_center_issue.render()` builds the **story format** unless `UPS_CENTER_FORMAT=legacy` is set (kill switch, no code change). If the story build raises or its markup is unbalanced, the same call builds the **legacy** template instead and records why (`formatFallback`, shown in the run's reasons), so a story-format bug can never cost the week's draft. Both formats go through the same validator and the same post-build check.

| # | Segment | Built from |
|---|---|---|
| 1 | **The Big Story** | The week's strongest data-backed story, chosen by the phase-aware picker below (every week; a fallback story when nothing fires) |
| 2 | **Division Week** | One chapter per division or crossover from the pack's pots (every score, margin and best-lineup loss; the division-title odds when the forecast is current), then a swept / split / shut-out table |
| 3 | **Elias** | News-style, only when Elias moved a score or an All-Play game: the changed starters, before and after scores, All-Play before and after, season records. Posted but nothing moved: no segment. Not posted yet: the `elias:not-posted` box (holds publication until Thursday/Friday re-check) |
| 4 | **Playoff Picture** | A story (division favorites, wild-card road, the bottom) over the unchanged odds table and its consistency gates |
| 5 | **The Plays That Made the Week** | Biggest bargains and busts by pregame-proven projection with each owner's week result, the play cards (a card without a verified link has no Watch button and no box), and the full ledger collapsed in `details.wire-more` |
| 6 | **The Season So Far** | The Dominant teams, the movers, where the All-Play and win-total histories disagree, the long shots, luck and bench, as one story; the standings, Heat Check and Survival Line tables collapsed |

**The Big Story picker** (`ups_center_story_triggers.py`; spec: the storyline catalog S1-S21, PR #1438). Story format runs **every week**; the season phase only changes which story leads. Each trigger is a registered function (`@trigger(id, kind, min_week, phases)`) that returns candidates with a **surprise score** `s = 1 - (1 - p)^12`, where `p` is the share of comparable past observations (league archive 2011-2025, this season left out) at least that extreme: lower is bigger. A trigger fires at `s <= 0.15`. Adding a storyline is one function plus a `story_<id>` builder in `StoryIssue`.

| Trigger | Kind | From | What it measures |
|---|---|---|---|
| `allplay_start` | rarity | Wk 4, not early | All-Play start through Week N vs every earlier team-season (top or bottom five); Week 8's Bear Dunn |
| `week_score` | rarity | any | the week's best score as a share of the league average vs all past team-weeks |
| `streak` | rarity | Wk 4, not early | consecutive weeks beating 9+ (or losing to 9+) of 11 teams vs all past streaks |
| `luck_gap` | rarity | Wk 6, not early | head-to-head wins vs what the weekly scores deserved, z >= 2.5 |
| `division_decider` | stakes | Wk 5, not early | top two in a division close in the forecast (uncalibrated: no archived odds) |
| `bubble` | stakes | Wk 9 | the 6th and 7th All-Play lines vs past season-weeks |
| `odds_swing` | stakes | any | playoff odds moved 25+ points since last week (20+ vs the preseason forecast in weeks 1-4) |
| `elias_flip` | single | any | an Elias correction flipped a result (or moved an All-Play game) |

Ranking: **early** weeks (1-4) let only single-week facts and odds-vs-preseason lead; from **Week 11** stakes triggers count double and rarity triggers 1.5 times worse; the **repeat ledger** multiplies `s` by 3 when the same team and trigger led last week (unless 30% better; last week's pick is read from `docs/wire/auto/<id>/bigstory.json`); triggers about one team **merge** into one story (lowest `s` heads it, the rest are evidence sentences; when `allplay_start` is in the group it supplies the body and the top-5 table). If nothing fires, a **phase fallback story** is built (early: the first look with explicit small-sample wording; middle and late: the All-Play race and the last playoff spot). The old opening desk is no longer a normal outcome. The legacy template remains only as the emergency path for a build exception or unbalanced markup, logged in the run's reasons.

**Probabilities (Keith 2026-10-27 and 2026-11-10; ported from #1410's `ups_center_prob.py`).** A probability prints as 100% only when the outcome is clinched and 0% only when eliminated, decided by the league's deterministic engine (`site/shared/standings_clinch.js`, run through node by `ups_center_prob.compute_clinch`; recorded in the draft's `run.json` as `clinch`), never by a simulation that rounds to 1.0 or 0.0. Otherwise: one decimal from 0.1% to 99.9%, two decimals near the ends, `99.99%` at the top and `<0.01%` at the bottom. If node, the schedule or the standings cannot be read there are no flags and nothing prints as certain (fail closed). It applies to every odds figure: prose, tables, the Survival Line, the Playoff Picture and the odds-swing base. The ledger keeps the exact percent (`raw`) beside the printed text; the validator re-derives each printed figure from the forecast and the recorded flags and fails the build on any `100.0%` / `0.0%`; check item 6 re-derives them from the committed files and fails on a certainty without a flag. (#1410's lineup-judging half is not ported.)

**Record language (`week_score` trigger).** The week's best score is ranked two ways over every regular-season team-week since the archive begins plus this season's weeks so far (playoff weeks and 2010 are excluded; the pool size is printed): its raw score (a league record) and its share of that week's league average (scoring has risen across the eras). Both are written, the previous record holder and the teams ahead on share are named, and the top five on each measure are tabled; every figure is a `trig:rec*` claim recomputed by the validator from the archive rows.

**Ranked statements, not "N of M" (Keith 2026-11-11).** A rarity is written as who is ahead and the pool it was counted in ("Only two regular-season team-weeks since 2011 have posted a bigger share: ...", "Only one regular-season team since 2011 has had a streak that long: ..."); playoff weeks are outside the pool and a bigger playoff share is mentioned separately. Every number of 1,000 or more prints with a thousands comma (years, ids and week numbers excepted); the validator and check item 6 fail an unformatted 4+ digit number.

**Big trade trigger (`big_trade`, stakes).** An executed trade (MFL's public transaction and roster exports; **facts only, the offer's comment is never read or quoted**) is scored on rarity (the share of the league's 1,036 trades since 2010 that moved this many assets) and on the odds it changed (the forecast rerun on post-trade rosters vs the forecast built before it, `forecastPre`); `s` is the smaller. It always appears: as the lead, as evidence, or as its own support story with the assets, the salary on each side, the years left and the odds it moved. Known limit: the job refuses to overwrite a week's forecast, so a trade executed after the build needs the forecast rerun before the next draft reflects it.

**Editor review.** The story text is written from the data, so it carries no box. The job never writes Kenny's jokes (owner dossier) and never puts unchosen chat in the public repo, so the **editor picks the lines by message id**: `site/wire/data/kenny_picks_<season>_wkNN.json`, `{"picks": [{"id": "<message id>", "frame": true, "note": "joke, no digits"}]}` (ids only, like `chat_exclusions.json`). The job weaves each pick into the chapter of the owner's division as an `lt kenny` block (day, time, owner, the verbatim linked quote, then a generated frame "X scored S this week and posted N times" if `frame` is set, then the note), re-verifies every quote, refuses an id that is excluded or not in the chat window (the build then falls back to legacy and says why) and omits the box. **Without a picks file there is one box**, `coffee:kenny`, whose local review copy lists the verbatim, linked candidates **with their ids, grouped by division**. Check item 7 still refuses publication while any box remains; the PR, the preview and Keith's merge stay the human gate. The old `stories:leads` box is gone.

**The hand edit as rules (Week 8 published article = the spec).** Each angle is a general rule on registered data:
- *Big Story*: the previous best start's full-season record and All-Play (archive standings), "the best full season in the archive" when it is, how it ended, "a great start is not a title"; the owner's own bad starts (at or below .300) with "knows both ends of this"; bye and title odds and the next-best title odds.
- *Worst start* (`worst_angle`): a team in the bottom ten of the archive through the previous week (tied for the Kth-worst since the first season), the improvement ("N earlier teams were at that mark or worse by now"), the same owner's best start, how it compares with that owner's worst archived start, and the chat lead. It is written in the team's division chapter.
- *Division Week*: the "sweep you know about" line for the Big Story team; division records (6-0, "everything won has been won somewhere else", "everyone is 3-3 against it, so the overall record decides"); a shared overall record with the division-title odds and the scoring-rank slide; a non-sweeper with a better title chance (5% or more); the lowest score of the week; a play-card player's points.
- *Elias*: what stat changed and whose half point, the tenths gap that swapped the All-Play game, season records before and after, the scoring-rank swap, "nobody's result flipped" and the neighbor that did not move.
- *Plays*: biggest and second-biggest bargain, the owner's week record, a box line turned into prose, and the combined miss per team ("projected points that never showed up", "points under projection").
- *Season So Far*: Dominant teams, the scoring-rank movers (three places or more), the Survival Line for the top four **teams whose playoff berth is still undecided** (the clinch engine's clinched and eliminated teams are left out; Keith 2026-12-10), the undecided team where the All-Play and win-total histories disagree, the bottom three undecided teams, luck and bench. With no undecided team the Survival Line sentences are omitted.

**Validation additions.** New claim kinds, each recomputed by separate code in `ups_center_validate.py`: `arch:*` (archive All-Play, ranks, finishes, full seasons, previous-week and at-or-below counts), `wkrec`, `wkrank`, `divrec`, `divweek`, `miss` (summed projection shortfall) and `quoteid` and real checks for `elias:*` (frozen published scores and the Elias report; before this they passed unchecked). Markup balance is an error in the validator and in check item 7 (Week 8's plays ledger had a stray `</div>` that closed the page wrapper and un-styled the last segment).

**Known limits.** The story prose is template-built, so it is plainer than a hand edit: the editor adds the angle the data cannot pick (Week 8's Josh Martel climb, full-season context such as 2018's 25-1) and the Kenny lines. The history triggers need the archive file on Keith's Mac; without it the other triggers (or a fallback story) lead, and the run's data note says so. Parity for Week 8 (generated vs published): see the PR; the published sentences that stay hand-only are listed there with the reason.

## Reporting standards (Keith 2026-12-10)

Keith's Week 13 review turned these into standing rules for every issue. Each correction and its evidence is logged with the week's editorial issue log (kept with the private build outputs, not in this repository).

1. **Each segment starts from what remains undecided this week**, then answers four questions: what changed, why it changed, what remains at stake, and why an owner should care. Once a team clinches or is eliminated, the question changes (see 5); obsolete qualification statistics are not repeated. The story leads; tables are evidence.
2. **Season, form and projection stay apart.**
   - Label season standings, recent form (name the window, such as "Weeks 11&ndash;13") and projections.
   - A mover line gives a cause, or says the evidence does not establish one.
   - Keep pregame information and hindsight apart. A starter announced inactive (official team inactive post, NFL report or injury report) before his own lock is pregame information: leaving him in is a lineup decision when a legal replacement was still unlocked. Which replacement scored most is hindsight; give the range across the legal replacements, not only the best one.
   - Legal replacement = on the bench, game not yet kicked off at the announcement, and the lineup still meets MFL's starter limits (9 offense: QB 1-2, RB 2-5, WR 2-5, TE 1-4; 7 IDP: DL 2-3, LB 2-3, DB 2-3).
   - State what the decision cost in points, head-to-head results and All-Play position, and how much of a decline it explains next to the production change. No speculation about motives.
   - Name the window and the denominator for every average: per NFL game played or per fantasy week (byes count as zero).
3. **Seeding:**
   - Ties go by All-Play percentage, then points for. Overall or head-to-head record is not the next step. This covers the No. 1 v No. 2 order and the Hawk Tuah Bowl seeding; wild cards then use head-to-head.
   - For every race, write the All-Play tie threshold and the outright threshold separately, and check which way the points-for lead runs.
   - A tied weekly score is half an All-Play win for each team.
4. **Picks:**
   - Verify who owns a pick from the completed trade chain, never from draft order.
   - Distinguish the team earning a slot from the owner making the pick.
   - Name the actual rooting interests, derived from the slot rules (canon §A1): on the Hawk Tuah side every win improves the pick; on the playoff side the Week 15 losers play for 1.07/1.08 (winner 1.07) and the semifinal losers for 1.09/1.10 (loser 1.09), so "the earlier the exit, the better" is not true game by game.
5. **History is used only for outcomes still undecided.** A comparison needs a comparable format and a stated sample. Choose the comparison by status:
   - clinched teams: seed, bye, opponent or path;
   - teams still competing: qualification leverage;
   - eliminated teams: the Hawk Tuah bracket and the picks.
6. **No internal language in reader copy:**
   - no H1&ndash;H6 (write "No. 1 seed", adding "in the Hawk Tuah bracket" when needed);
   - no franchise IDs, claim kinds or box names;
   - no notes to the writer.
7. **Recurring segments are re-justified each week.** A September question can be obsolete in December.
8. **Keep the show's rhythm.** Stuart, Rich and Boomer stay, without mechanical dialogue. Technical evidence stays out of the reader edition.
9. **Search before calling something unknown.** Before writing that timing or a fact is "unverified", search official team announcements, NFL reports and contemporaneous news. An incomplete search is a research gap to close, not evidence that the information did not exist.
10. **Forecast figures match the model that will publish them.** If an issue uses a locally corrected forecast while the repository model is unchanged, the review record says so, and the publish copy is compared against the reviewed copy before approval so it cannot revert to the old figures.

**Automated checks (in code today):**
- Standards 1 and 5: the Survival Line gate in `ups_center_story_issue.py` (clinched and eliminated teams are left out).
- Standard 6: the validator fails on an `H1`&ndash;`H6` label or a writer's note in visible text.
- Standards 2 and 9: the validator fails on reader text that says a player was not ruled out, or that injury or inactive timing is unverified or unknown. The generator never writes those claims; an editor who does must cite the announcement.
- All are tested as S18 in `test_ups_center_auto.py`.

**Editorial judgment (reviewed before publication, not automated):** the rest of standards 1&ndash;4 and 7&ndash;10 &mdash; choosing the undecided question for each segment, the lineup-decision reconstruction (announcement times, locks, legal replacements), rooting interests from the slot rules, and the publish-copy comparison.

**Waits on the seeding PR:** standard 3's code changes (simulator, Worker, issue generator, `SEEDING_RULE` and its Standings mirror). Until then the forecast still splits a seeds 1&ndash;2 tie evenly and orders the Hawk Tuah side by record.

## What the draft contains (legacy format)

The legacy template below is the real show markup (`.uc`), the same as Weeks 1–4 (kept as the fallback and kill-switch format):

| Segment | Built from | Marked for editor review when |
|---|---|---|
| Opening desk | MFL scores; the closest and biggest games; sweeps; the record book | n/a |
| Boomer's Rundown | top performers and box lines | n/a |
| Division desk | one game page per division or crossover, every result and margin | n/a |
| Plays of the Week | play cards; NFL.com link (page title checked) or NFL-channel YouTube (oEmbed) | no verified link |
| Above and below | bust/bargain lists, each row with its **projection capture time and kickoff** | no pregame evidence, or a row that cannot be matched to a pregame capture (postgame numbers are never used) |
| League landscape | standings in the **site's order** (§F.1); the prior-preview audit | the site's order differs from §F.1; no preview to grade; a head-to-head tiebreak needed |
| Playoff Picture | the job's `season_sim_<s>_live_wkNN.json`: playoffs, bye, division and title odds; division and title rounded to keep each group at 100.0% | **odds missing, stale or internally inconsistent** (not through this week, run before the week went final, or failing the consistency checks above): a blocker box replaces the table; next-week preview missing or stale: its own box |
| Heat Check | `ups_center_stories.heat`, using the Week 5 issue's definitions: all-play over the last three weeks and the season; scoring rank first window → last; the reading (Dominant/Sinking/Rising/Cooling/Holding); bench points; losses the best lineup would have won; wins vs expected | **always**: the story leads (`stories:leads`). Each lead is "Look at <team>: <row in the tables>". A lead has no numbers, no verdict and no host voice, so it is a pointer, not a finding. The box blocks publication until the editor removes it, and `verify` fails a live page that still has it. The snapshot is missing: a blocker. |
| Survival Line | `ups_center_stories.survival`: past teams with the same all-play pair (2017+) and the same win band (2021+, same number of decisions) who made the playoffs. Categories come from the Playoff Picture's odds when they are current. | the snapshot is missing: a blocker. No current odds: no categories, said in the caption. |
| Coffee Shop | post counts; the number of usable chat lines | **always**: Kenny's jokes are an editor's job (owner dossier). The verbatim, linked candidates appear only in the **local** review copy, because raw chat stays off the public repo. Family, health and similar lines are withheld from both. |
| Elias changes | MFL Official Statistics Changes vs the first numbers | Elias not posted yet |

The prose is plain templates, with no model call, so every sentence is reproducible. It is a draft for an editor to polish, not a finished voice.

## Validation

Every printed value is a **claim** with a source. A claim kind with no independent check is reported as a warning, not passed silently.

| Claim | Checked against |
|---|---|
| score, margin, week all-play | MFL `weeklyResults` |
| record, all-play, PF | MFL `leagueStandings` |
| projection | D1 `ups_player_projections`: the value, the capture time, and **capture before the player's own kickoff** (MFL `nflSchedule`) |
| quote | D1 `ups_discord_messages` by message ID, verbatim. The link must resolve to that message, and dossier-sensitive lines fail. |
| post counts | recounted |
| graded preview rows | the finals and "called it" result, against MFL |
| pack facts | equal to the pack |
| heat, hist | recomputed in the validator by separate code from the raw snapshot (D1 rows and bracket fields), not by `ups_center_stories` |
| rule | the fixed definitions printed in captions: the 28-of-33 and 5-of-33 readings, and the category cutoffs |
| odds | the job's forecast file. Playoffs and bye to one decimal; division and title under the same largest-remainder rounding (`season_sim.display_percentages`). A draft with **neither odds nor an odds blocker fails**, so the Playoff Picture cannot silently disappear. Printed odds are also re-checked for consistency by separate code that works in whole simulated seasons (`forecast_inconsistent`). |
| **every number on the page** | must be the printed form of a registered claim (a stray number fails), and **every claim must name its source** |

A draft with any error is **not** pushed. The run is BLOCKED and alerts. A draft with editor items is pushed but marked not publishable.

## Never publishes

- Every article is `status: draft`.
- `ups_center_pr` refuses `gh pr merge`, `ready` and `close`.
- The pipeline has no Discord write. Tests assert both.
- Publication and the announcement stay with Keith's review of the specific issue, through the existing `preflight --stage publish|announce` steps.
- `wire.py verify`, which CI runs on every Wire PR and on main, fails a `status: live` page that still has an EDITOR REVIEW box. A blocker box is therefore a hard stop, not only a warning.

## Post-build check (GitHub Actions, every draft)

Keith 2026-10-15: a production validation cannot depend on the Claude app or his Mac staying open. Every automated draft is therefore checked in GitHub Actions by `.github/workflows/ups-center-post-build-check.yml`, running `pipelines/etl/wire/ups_center_check.py`. The check is permanent and applies to every week.

- **When it runs:** whenever the job opens or updates a draft PR from `wire/auto/<season>-wkNN-ups-center` (draft PRs only, sandbox branches skipped). A small no-secrets `pull_request` workflow (`ups-center-post-build-trigger.yml`) signals it; the check itself runs as a `workflow_run` workflow from `main` with the secrets, and re-reads the PR from GitHub (open, draft, head unchanged) before checking. GitHub blocks `pull_request_target` in public repos (enforced 2026-12-02, issue #1726), which is why it is not used. It can also be run by hand: Actions → "UPS Center post-build check" → Run workflow with the season and week, or locally with `python3 pipelines/etl/wire/ups_center_check.py --season 2026 --week 6`.
- **What it reads:** the draft's committed files at the PR's head commit, read as data with `git show`; the branch is never checked out or run, and the workflow and checker come from `main`. These are the same recorded inputs the draft was built from:
  - the article, `claims.json`, `validation.json`;
  - `run.json`, the build's run record: when the week went final and the forecast it rendered from, with no chat;
  - the two forecast files and the branch's index.

  It also reads live publication state: main's index, the Pages index and page, `ups_wire_threads` (one SELECT through `wire_data.d1`, which refuses anything else) and #league-announcements (one Discord GET).
- **What it checks:**
  1. the draft was created (an open DRAFT PR into main, with its files, clean validation and a draft index entry);
  2. the forecast is fresh (through this week, run after the week went final, the next-week preview from the same seasons, and the committed files are the ones the draft recorded);
  3. six playoff teams in every simulated season, two byes, one champion, and bye ≤ division ≤ playoffs;
  4. every division totals 100%, in seasons and as printed;
  5. the scenario cells sum to each team's playoff, division and bye counts;
  6. every displayed number has a source, and every printed probability equals the committed forecast;
  7. every editor-review box is a registered editor item and blocks publication (not publishable, and `wire.py verify` refuses the page as live);
  8. the article is still a draft and no announcement exists.
- **Output:** one report comment on the draft PR, edited in place on later runs, and the same report kept as a workflow artifact (`report.md`, `report.json`). **Any mismatch fails the workflow.** A check it cannot complete, such as an unreadable D1 or Discord, fails. It is never assumed safe.
- **Never writes:** no publish, no announcement, no MFL, D1 or Discord write. The only writes are its own report and the PR comment.
- **Editor-owned drafts:** if the head commit has no `Ups-Center-Auto` trailer, the draft is checked the same way except the claim ledger (check 6 and the claim/box pairing in 7), which describes the automation's own render. The report says which checks it skipped.
- **The build itself** still runs on Keith's Mac (the LaunchAgent above), because it needs the Mac's local credentials and tools. Once it has pushed the draft, the Mac can sleep; the check runs in the cloud.

## Replay (no publish)

To re-run a finished week's build and check the job without touching anything:

    python3 pipelines/etl/wire/ups_center_auto.py replay --season 2026 --week 5 \
        --workdir <throwaway checkout of the code under test> --out <folder> [--inputs <recorded forecast inputs>]

- **What it runs:** the D1 == MFL check, the forecast (from scratch, into `--out`), the pack build, the sources snapshot, render and validate.
- **What it never does:** stop at the duplicate check, fetch or reset git, commit, push, open a PR or GitHub issue, notify, ingest chat, write the job's state folder, or write the site.
- **`--inputs`:** replays the forecast on recorded MFL responses with `season_sim --reuse-cache`, which refetches nothing however old the files are. Any input the recording lacked is fetched live and listed under `inputsFetchedLive` in `replay.json`.
- **Week 5, 2026-10-14:** replayed on the inputs the published forecast used. Every playoff, bye, division and title probability, and all 428 Week 6 scenario cells, came out identical to the published files. The only differences were the run timestamp and the order of one unprinted diagnostic list. The 112-check Week 5 verifier passes against the replayed files.

## Tests

`python3 pipelines/etl/wire/test_ups_center_auto.py` runs offline against Week 4 sources recorded 2026-10-08 (140 checks), with synthetic chat. The Builder A checks use a synthetic forecast relabelled from the real Week 5 files (odds and scenario cells). They include five kinds of inconsistent forecast, the replay's no-publish guarantees and the live-page rule in `verify`. The Builder B checks use recorded season snapshots (scores, results and franchise IDs only) and include a Week 5 regression that reproduces the published issue's Heat Check and Survival Line exactly. The post-build check's tests cover a clean draft passing all eight groups, 21 separate ways to fail (from no draft PR to an unreadable D1 or Discord), an editor-owned draft, the post-season, and static guards that the checker and its workflow have no write path and never run the draft branch. The checks include the chat exclusions, catch-up and sandbox. It also runs in `check-wire.yml`.

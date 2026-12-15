# UPS Center reporting standard

**This is the one authoritative standard for every weekly UPS Center issue.** It is linked from:
- the runbook (`docs/wire/ups_center_weekly_runbook.md`);
- the generation instructions (`docs/wire/ups_center_automation.md`);
- the review checklist (`docs/wire/ups_center_review_checklist.md`);
- the Wire README.

If another document disagrees with it, this one wins. Change it here first, in its own PR.

**Sources folded in:**
- Keith's reviews of the Week 13 issue (2026-12-10);
- Keith's 2026-10-27 rulings on probabilities and lineup calls (first drafted in PR #1410);
- the Boomer's Three-Minute Rundown brief (2026-09-29).

**Format reference:** the published Week 13 issue, `site/wire/articles/2026/2026-wk13-ups-center.html`, with one known exception. Its Boomer segment is about 140 words, against the 350–425 target in §2.3. Follow the reference's structure, not that length.

Each rule is tagged **[auto]** (code checks it; see §11) or **[editor]** (judgment or outside research, recorded in the review checklist). A passing test count does not prove every claim is true.

---

## 1. Every segment answers four questions [editor]

1. What changed?
2. Why did it change?
3. What remains at stake?
4. Why should an owner care?

**Start from what is still undecided this week.** The story leads and tables are evidence.
- Investigate causes; don't recite rankings, biggest movers or table rows.
- Attribute a cause only when the evidence supports it. Otherwise say the evidence does not establish one.

**Cut:**
- repeated dialogue;
- internal labels and notes to the writer [auto];
- technical narration (claim kinds, pipeline steps, data-source names) [auto, partly].

Supporting evidence goes in the reviewer packet, not the reader edition.

## 2. The show

### 2.1 Hosts
- Stuart and Rich host one coherent, story-driven show. Each host line moves the story forward; no mechanical back-and-forth.
- Host transitions name the next segment's actual subject.

### 2.2 Segment order
**Fixed:**
- **Boomer's Three-Minute Rundown appears in every issue.** This is a standing requirement, not a weekly decision [auto].
- The QB bet and the Hall of Shame stay toward the end, followed only by Elias [auto].

**Flexible:** the story order responds to what matters that week. Keep related stories together before moving to the playoff picture.

**Must match the edition:** the masthead, navigation, section numbers (1 to N, in order) and the meta week [auto].

### 2.3 Boomer's Three-Minute Rundown
- **Toss:** Stuart sets up the week in one line, and Stuart or Rich tosses to Boomer by name [auto].
- **Body:** Boomer hosts alone. Stuart and Rich do not interrupt.
  - He opens cold with the week's clearest, most surprising verified result: the owner and the decisive number, right away.
  - Then five to seven quick hits, one per line, each with one clear fact and one reaction or consequence, spread across owners and divisions.
  - At least four Boomer lines [auto].
- **Handback:** Boomer's last line sends it back to Stu and Rich, and a desk line follows [auto].
- **Length:** about 350–425 spoken words. The check warns outside 350–425 and fails outside 300–475 [auto].
- **Voice:**
  - His familiar calls used naturally: "Rumblin', bumblin', stumblin'!", "He could… go… all… the… way!", and "Whoop!" for a real upset. Usually two or three per rundown, never a checklist.
  - Good-natured name puns are welcome.
  - Boomer is an on-page UPS Center guest host. The article never implies an ESPN appearance or any involvement by Chris Berman.
- **Evidence:**
  - Every play, score and player line Boomer describes is grounded in verified evidence: box score, play-by-play or MFL [editor].
  - No invented plays, footage or sequences.
  - Roast a lineup *decision* only when §8.2 supports it.
- **Elias:** if Thursday's Elias check changes a fact Boomer uses, revise his line before publication.

## 3. Status decides the question [auto, partly]

Check each team's actual status (the clinch engine, `site/shared/standings_clinch.js`) before choosing the analysis:

| Status | Write about |
|---|---|
| Clinched | seeding, byes, opponents, championship path |
| Still competing | qualification scenarios and leverage |
| Eliminated | Hawk Tuah stakes, picks, remaining season stories |

**Rules:**
- Never repeat historical playoff-qualification rates for a team whose qualification is decided [auto]. The Survival Line covers undecided teams only (`ups_center_story_issue.py`).
- Recurring segments are re-justified every week: a September question can be obsolete in December [editor].
- **A historical comparison needs four things** [editor]:
  1. a relevant question;
  2. comparable rules and format;
  3. correct ownership for the seasons compared (franchise is not owner);
  4. an explicit window, not an arbitrary starting year.

## 4. Season, form, projection and production

Season totals, recent form (name the window, such as "Weeks 11–13"), projections and actual production are labeled and never blurred [editor].

- **PPG** uses verified NFL appearances, including zero-point appearances. Give the game count and keep the windows consistent, e.g. "34.5 a game in nine games through Week 10 (bye Week 6)".
- **Contribution per fantasy week** (byes and absences count as zero) is labeled separately from PPG [editor].
- **Projections:** compare actual points with the appropriate *pregame* projection, captured before that player's kickoff [editor; generator via `wire_data.pregame_projections`].
- **XFP (expected fantasy points):**
  - explain it in a few words when it is useful;
  - keep opportunity (XFP) apart from actual points;
  - omit a value you cannot support.
- **Don't rank trade importance by adding season points together** [editor].

### 4.1 Matchup previews (Keith 2026-12-15; the standard for every preview game) [editor]
Every game in a preview, in both brackets, gets the same depth. The reference is Keith's Week 15 Pure Greatness v Real Deal Creel matchup report.
- **Start from expected legal lineups,** built from one recorded projection snapshot and MFL's starter limits, and from verified NFL roles. Name the snapshot's time.
- **Likely is not confirmed.** Label which starters are confirmed and which are only expected. For each key questionable or doubtful starter, show what his absence changes in the expected score.
- **Where the game swings:** QB, the rest of the offense, or IDP and kickers. Say which side owns each edge, with numbers.
- **Each side's path to a win:** a realistic score to beat, and how that team's established starters get there. No waiver-wire spotlights or pickup advice.
- **The percentile test.** Using the same snapshot, show what the underdog needs against the favorite's low (10th percentile), typical (50th) and high (90th) score. Say whether the upset usually takes a big underdog week, a poor favorite week, or both.
  - Win odds, and claims about how often a path happens, come only from paired simulation results.
  - State the model, its calibration and its limits in the reviewer packet.
  - If the model can't support a claim, compare observed score ranges instead and say what has changed in the lineups.
- **Form across both brackets, bye teams included.** Name the window (e.g. Weeks 12–14), say what drove each change (QB, offense, IDP; the players), and whether it is likely to repeat.
  - Before the copy leans on hot or cold form, test it: how well does recent form predict next week compared with the season average and the projection? Report the result.
  - A historical hot/cold comparison keeps its sample size visible.
- **Earlier meetings** only when they explain something that matters this week. Everyone plays everyone several times.

## 5. Players, quotes and injuries

- **Franchise at the time.** Verify every named player's franchise at the relevant week, including transaction timing [auto for "Player for Owner" and "Owner's bench" phrasings; editor otherwise].
- **Quotes** need a verified speaker, their context, and a clear connection to the story. Drop orphaned quotes [auto for quote links; editor for relevance].
- **Search before calling anything unknown.** Before writing that injury timing is unknown, search:
  - official team inactive announcements;
  - NFL reports;
  - contemporaneous news.

  Record what was searched and found in the reviewer packet [editor]. Reader text that says a player was "not ruled out", or that timing is "unverified", fails unless an editor cites the announcement [auto].
- **Keep these distinctions:**
  - announced inactive before lineup lock (a player locks at his own kickoff);
  - injured during a game;
  - availability not established;
  - legal replacements still available. A legal replacement is on the bench, not yet locked, and keeps the lineup within MFL's starter limits: 9 offense (QB 1–2, RB 2–5, WR 2–5, TE 1–4) and 7 IDP (DL 2–3, LB 2–3, DB 2–3).
- **Decision quality is not hindsight.**
  - Leaving an announced inactive in is a lineup decision only if a legal replacement was still unlocked.
  - Which replacement scored most is hindsight, so give the range across the legal replacements.
  - State the cost in points, head-to-head results and All-Play position, and its share of any decline [editor].
- **Never infer an owner's motives.** A missing score is not proof of an injury or absence [editor].

### 5.1 Final Discord pass (Keith 2026-12-15) [editor]
Before the approval copy, read the latest league chatter once more.
- **Look for** actual trash talk, predictions, receipts (a past boast or prediction the results now prove or disprove) and pick-holder rooting interests.
- **Use them where they add something:** matchups, picks, Boomer, the trackers. If someone talked big, check the claim against the numbers and show what they would need to back it up.
- **Verify** the speaker (Discord account → owner, from the repo mapping), exact wording, UTC time, channel and reply context. Quote from the message itself, never retyped. Use short exact substrings.
- **Days and times in copy are Eastern.** Convert each message's UTC timestamp before writing "Monday night"; a late-evening ET message carries the next day's UTC date.
- **Use only** channels cleared for the Wire. No private messages, personal shots, orphaned quotes, or material excluded before. Keep the bite on football decisions and claims.
- **Reviewer packet:** for every quote used, and every strong candidate cut, list the message id, channel, speaker, time, reply context, and the reason it was kept or cut. Record the archive's freshness and how it was read.

## 6. Trades and picks

### 6.1 Trades [editor]
- Verify the players, prospects, picks and the direction of cap space.
- Cap space is not blind-bid money.
- Explain meaningful salary effects briefly; don't narrate every accounting entry.

### 6.2 Picks
- **Ownership** comes from the completed trade chain and MFL's `futureDraftPicks`, never from draft order or standings [auto for "X holds Y's first" phrasings].
- **Keep three things separate:**
  1. the originating franchise;
  2. the current holder;
  3. the result that decides the slot.
- **Rooting interests come from the slot rules** (canon `docs/league_context_v1.md` §A1; `season_sim.SLOT_BY_FINISH`):
  - On the Hawk Tuah side, every win improves the pick.
  - On the playoff side:
    - the two Week 15 losers play, and the **winner** gets 1.07;
    - the two semifinal losers play, and the **loser** gets 1.09;
    - the runner-up gets 1.11 and the champion 1.12.
  - So "every early exit helps" is false game by game [auto: the broad claim fails].
- **Historical picks:** trace them to their eventual selection when that is supported and relevant [editor].

### 6.3 Visuals [editor]
Keep them concise: headshots, PPG/game-count cards, pick journeys, outcome comparisons. No new oversized opening.

## 7. Rules and forecasts

### 7.1 Seeding
- **Ladder:** All-Play %, then total points for. This applies to the byes (including who gets the second bye), seeds 1–2, and the Hawk Tuah side (Keith 2026-12-10, DR-SEEDING-TIEBREAK-01). Wild cards then use head-to-head.
- **Thresholds:** for every race, write the All-Play tie threshold and the outright threshold separately, and check which way the points-for lead runs.
- **Tied weekly score:** half an All-Play win for each team, as in MFL's `all_play_pct`.
- **No fallback is invented** for a tie on both All-Play and points for. Report it as unresolved.
- **Code correction:** tracked in PR #1740 (simulator, Worker, issue generator, Standings). Until it merges, any issue whose forecast was re-run under the ruling says so in the reviewer packet.

### 7.2 Consistency [auto, partly]
- The model, scenario tables, Standings and article agree.
- The validator checks:
  - the forecast's consistency;
  - that scenario cells sum to the odds;
  - pending-tie claims against the forecast.

### 7.3 One forecast snapshot [auto for publication]
- An approved article is never regenerated silently against different inputs.
- Superseded figures are never restored during publication preparation.
- The publish copy must equal the reviewed copy apart from the publish edits (`ups_center_edition_check.py --reviewed`).

### 7.4 Probabilities (Keith 2026-10-27) [auto]
- **100% and 0% print only when clinched or eliminated,** as decided by the clinch engine through `ups_center_prob`, never by a simulation that rounds there.
- Everything else prints at its honest precision: 99.96%, <0.01%.
- If the clinch flags cannot be computed, nothing prints as certain (fail closed).

## 8. Lineup calls

### 8.1 Hindsight is a fact, not a decision [editor]
A bench player outscoring a starter is a fact. Any "would have won" is labeled "in hindsight". The automated refusal is part of PR #1410, which is not merged.

### 8.2 Judging a lineup call (Keith 2026-10-27) [editor]
- **Announced inactives:** §5.
- **Everything else** is judged by both players' pregame projections, each captured before that player's kickoff:
  - bench projected more than a point higher: a miss;
  - otherwise: scoring variance;
  - no pregame projection: no judgment.
- Automating this in the generator is PR #1410's `ups_center_lineup.py`, not merged. If #1410 merges, its separate standards document should be dropped in favor of this file.

## 9. Closing the week

- **Elias corrections** are carried through every affected result, analysis and tracker before publication [auto for Elias claims and scores; editor for prose].
- **The reviewer packet** records:
  - source cutoffs;
  - the forecast snapshot;
  - unresolved evidence;
  - searches made;
  - any locally corrected figures.
- **Phone layout:** checked at 320 and 375 px, with no sideways scrolling. Visuals must be useful [editor; screenshots in the packet].
- **Publication and announcement** are separate steps, each with Keith's explicit go:
  - announce only in #ups-wire, only via `pipelines/etl/wire/announce_weekly.py` (dry run first; the live link and duplicate protection are built in);
  - record each status separately.
- **Automation:** standards work never changes automation schedules and never enables automatic publication.

## 10. Language in reader copy [auto]

- No H1–H6: write "No. 1 seed in the Hawk Tuah bracket".
- No franchise IDs, claim kinds or box names.
- No notes to the writer ("we say so", TODO, TK, editor's note).
- No uncited injury-timing claims.

## 11. Enforcement map

| Standard | Enforced by | Test |
|---|---|---|
| §2.2 required segments, order, numbering, meta week | `ups_center_edition_check.py` tier A. CI (`check-wire.yml`) runs it on every added or changed UPS Center article; it fails a live copy published from 2026-12-11 on, and only warns for drafts and older issues | `test_ups_center_edition_check.py` |
| §2.3 Boomer toss, lines, handback, length | edition check tier A | same |
| §3 qualification history only for undecided teams | `ups_center_story_issue.py` Survival Line gate; edition check tier B (clinch flags) | `test_ups_center_auto.py` S18; edition test |
| §5 injury-timing language; §10 labels and writer notes | `ups_center_validate.py` (generated drafts); edition check tier A (any edition) | S18; edition test |
| §5 player–franchise attribution | edition check tier B (MFL weekly rosters) | edition test |
| §6.2 pick holders; broad rooting claims | edition check tier B (`futureDraftPicks`); tier A (claim wording) | edition test |
| §7.2 forecast / scenario reconciliation | `ups_center_validate.py`, `ups_center_check.py` (advisory group 9 on automated drafts) | existing UPS Center tests |
| §7.3 publish copy equals reviewed copy | edition check tier C (`--reviewed`) | edition test |
| §7.4 probabilities | `ups_center_prob.py`, validator `100.0%`/`0.0%` refusal | existing |
| §8.1 hindsight wording | editorial today; validator refusal in PR #1410 (not merged) | — |
| Everything else | **editorial**, recorded in the review checklist | — |

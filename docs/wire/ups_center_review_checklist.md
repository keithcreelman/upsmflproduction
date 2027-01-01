# UPS Center review checklist

Copy this into each week's reviewer packet and fill it in. Each item points to the **[reporting standard](ups_center_reporting_standard.md)**. The steps around it are in the **[weekly runbook](ups_center_weekly_runbook.md)**.

**What the tags mean:**
- **[auto]**: paste the checker's result.
- **[editor]**: record what was checked and the evidence.

A passing test count does not establish that every claim is true. The editorial items are where most of Keith's corrections came from.

## Automated results [auto]
- [ ] Edition check on the reader edition: ERRORs 0. Each WARN is fixed or explained. Paste the summary:
  - structure;
  - Boomer;
  - language;
  - attributions verified and skipped;
  - pick holders;
  - status-gated history.
- [ ] Generator validator and post-build check: pass (or the draft's boxes are listed).
- [ ] Edition check `--reviewed` on the publish copy: identical apart from the publish edits.
- [ ] CI on the publish PR, including the safe tests, with the result line.

## Story and format [editor]
- [ ] Every segment answers what changed, why, what is at stake, and why an owner should care. Each starts from what is undecided (§1).
- [ ] No segment just recites a table, a ranking or the biggest movers. Each cause is supported, or the copy says the evidence does not establish one.
- [ ] Hosts read as one show. Related stories stay together before the playoff picture. Transitions match the actual next segment (§2.1–2.2).
- [ ] Boomer:
  - every described play is verified (source per line);
  - his calls sound natural;
  - there is no implied ESPN or Chris Berman involvement (§2.3).
- [ ] Each team's analysis matches its status: clinched, competing or eliminated. Every historical comparison has a relevant question, comparable rules, correct ownership and an explicit window (§3).

## Facts [editor]
- [ ] Every named player is on the stated franchise at the relevant week, including transaction timing. List any the checker skipped and how they were checked (§5).
- [ ] Every quote has a verified speaker, its context, and a connection to the story. Orphaned quotes are dropped.
- [ ] Injuries:
  - announced-inactive timing is searched and cited (team post, NFL report, news), and the searches are listed;
  - each case is classified: announced inactive before lock, injured in game, availability not established;
  - legal replacements are listed;
  - pregame decision quality is kept apart from hindsight points, and no motives are inferred.
- [ ] Averages name their window and denominator: PPG with the game count (verified appearances, zeros included), and per fantasy week labeled separately. Projections are pregame (§4).
- [ ] Trades:
  - players, picks and the direction of cap space are verified;
  - no trade is ranked by summed season points;
  - salary effects are concise (§6.1).
- [ ] Picks:
  - the origin, holder and the deciding result are each stated;
  - rooting interests are derived from the slot rules (§6.2).

- [ ] Matchup previews (§4.1), for every game in both brackets:
  - expected legal lineups from one named snapshot, with likely and confirmed starters labeled;
  - the effect of each key absence;
  - where the game swings (QB, offense, IDP and kickers);
  - each side's realistic score to beat and its path to it, with no waiver-wire advice;
  - the 10th/50th/90th-percentile test from paired simulation results, with the model's limits in the packet;
  - form for every team, bye teams included, with its drivers and a check of whether recent form predicts anything;
  - earlier meetings only where they explain this week.
- [ ] Final Discord pass (§5.1):
  - quotes come from cleared channels, with the speaker, wording, time and reply context verified;
  - claims are checked against the numbers;
  - the packet lists the sources and every cut, with its reason.

## Rules and forecasts [editor + auto]
- [ ] Seeding language uses All-Play, then points for. Tie and outright thresholds are separate. There is no invented fallback (§7.1).
- [ ] One forecast snapshot, with its file named. If it differs from the repository model, say so (for example, a re-run under a ruling that is not yet in code; see #1740) (§7.3).
- [ ] Elias corrections are carried through results, analysis and trackers (§9).

## Packet contents
- [ ] Source cutoffs: MFL, D1, forecast, projections, Elias.
- [ ] Unresolved evidence, and searches made with what each found.
- [ ] Phone screenshots at 320 and 375 px, plus a private phone preview link. Note what is unverified (real Safari, signed-in MFL).
- [ ] Publication status and announcement status, recorded separately.

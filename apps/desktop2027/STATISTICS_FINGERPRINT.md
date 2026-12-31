# The statistics file and its fingerprint

The private site's football statistics are one saved file. The uploader holds the SHA-256 fingerprint of the approved copy and **stops the upload** if the file in a build is any different. The guard is `statisticsSha256` in `scripts/deploy_hosted_snapshot.mjs`. It stays.

A fingerprint is changed only after the reason is known, and with a test that proves what else did and didn't change.

| Date | Fingerprint of `js/data/statistics_book.js` | What changed |
|---|---|---|
| Before December 27, 2026 | `20f0264fff2a6895006c84eb914a2a1bfaace432bbdaaf7083b561b79c06fb6a` | The approved statistics: box scores, past seasons, records and average draft position. |
| December 27, 2026 | `d1df5d729be1a59d6625f1a51cb95f3337de57732ef582fe185d4a2d112068b8` | One section added, `efficiency`: weekly sums for the 2026 efficiency columns (dropbacks, throws, runs and targets, with their EPA). Nothing else. |
| December 30, 2026, morning | `483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e` | One section added, `red_zone`: quarterbacks' and running backs' rushes inside the 20, 10 and 5, red-zone rushing touchdowns, their team's rushes inside the 20 and their kneel-downs. This season by week, 2011 to 2025 by regular season. Nothing else. |
| December 30, 2026, evening | `7d723cfec0428f64c73c6c6a7fc355d3d3f11d60c987d2beb6187eb0b1c674a8` | One section added, `team_chances`: every NFL team's own targets, catches, air yards, rushes and rushes inside the 20 for each week of 2026; the team a player was on in a game he had no statistic in, where the records settle it; and season sums for earlier players whose games include one of those. Nothing else. |
| December 31, 2026 | `8cfe37aa23bee439167dd9af52a9175a72250d6c6f4ad4474c5e60c1b973ed1f` | The first weekly refresh (`scripts/refresh_statistics.py`): 2026 through Week 16, with the source's own corrections to Weeks 1 to 15, and the NFL team each player was on in a game with no statistic now from nflverse's weekly rosters, in every season. No finished season's score, box score, record or draft position changed. One section added, `availability`: the regular-season weeks each player was on an NFL roster and how he was listed. `efficiency` has the extra weekly counts the Performance table shows. Checked by running the refresh again from the same downloads: it gives this file with no difference. |
| December 31, 2026, afternoon | `5d5ebd104bf75f3cc91377c2d5b1adc6de165f2910651fd285253166ed5c4f3f` | One number added to each punter's line, `punt_net_yds`: his yards, less returns, less 20 for a touchback. 568 punters' lines; with that number taken out, 2011 to 2025 is the same to the character. In 2026, what three teams (LAR, MIN, TEN) allowed in Week 16 was also worked out again, because the file before this one had been made while three players' Week 16 scores were set to older values; it now matches the scores MFL gave. |
| December 31, 2026, after the recount | `5f9ab5055ea8064a53b32110a9ed382234fe8b8a482be57010a332f6c85b4d70` | An independent recount found 13 players of 2026 with UPS points and no box score, because no number map had them yet. Each was settled by his surname and an NFL box score in exactly the weeks MFL gave him points; none by name alone. 31 weekly lines added, none changed. The points allowed by eight teams moved, because one running back's points now count against the teams he faced. `availability` gained `clubs`: the NFL team each week for the 210 players more than one team listed. No finished season changed. |
| December 31, 2026, after the recheck | `efb5ece74f18d6feccc2f549144dce3fa377f71becaf08d88bcc802e9ce75ac7` | Two things the recheck of that recount found. Three teams' (LAR, MIN, TEN) Week 16 points allowed are added up from the league copy's scores again, the ones the players' own rows show, so one page never mixes a score MFL has since changed with the older one. And 12 players whose only change of NFL team came after the last finished week were added to `clubs`. No player's figure changed, and no finished season. |

## What a weekly refresh can and can't change

It can change the season being played, and the sums of a player's share of his team's chances (`team_chances`) where the team he was on is newly settled. It can't change a finished season's scores or box scores, the records, average draft position, or earlier seasons' red-zone rushes. `tests/statistics_fingerprint.check.mjs` holds the fingerprint of exactly that text, taken from the file approved on December 30, 2026, and the refresh itself refuses to save anything that would change it.

Until December 30 each change added one section and nothing else, and the test took each section out again to show the file before it, to the byte. A refresh changes the season itself, so that proof ended with it; it is in this file's history (commit `04b8d2517`).

Every part of the season ends at the same week: UPS points, box scores, plays, red-zone rushes and team totals. The refresh stops if they don't.

## The weekly refresh

1. After the week's last game, and once more after the stat corrections close on Thursday: `pin_snapshot.mjs <date> --exports <folder>` for the league's data, then `refresh_statistics.py` for the football statistics. Run it without `--write` first.
2. Exit 3 means a source isn't ready. Exit 1 means a check failed. Either way the last good copy stays, with its own date.
3. Rebuild `src/data/nfl_weeks_2026.js` with `build_nfl_weeks_2026.mjs`, and run the tests.
4. Add a line to the table.

## The next change

1. Let the uploader stop. Don't change its fingerprint first.
2. Find exactly what differs from the approved file, and why.
3. Add a line to the table and a proof to the test.
4. Then change the fingerprint, in a commit of its own.

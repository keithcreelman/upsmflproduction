# The statistics file and its fingerprint

The private site's football statistics are one saved file. The uploader holds the SHA-256 fingerprint of the approved copy and **stops the upload** if the file in a build is any different. The guard is `statisticsSha256` in `scripts/deploy_hosted_snapshot.mjs`. It stays.

A fingerprint is changed only after the reason is known, and with a test that proves what else did and didn't change.

| Date | Fingerprint of `js/data/statistics_book.js` | What changed |
|---|---|---|
| Before December 27, 2026 | `20f0264fff2a6895006c84eb914a2a1bfaace432bbdaaf7083b561b79c06fb6a` | The approved statistics: box scores, past seasons, records and average draft position. |
| December 27, 2026 | `d1df5d729be1a59d6625f1a51cb95f3337de57732ef582fe185d4a2d112068b8` | One section added, `efficiency`: weekly sums for the 2026 efficiency columns (dropbacks, throws, runs and targets, with their EPA). Nothing else. |
| December 30, 2026 | `483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e` | One section added, `red_zone`: quarterbacks' and running backs' rushes inside the 20, 10 and 5, red-zone rushing touchdowns, their team's rushes inside the 20 and their kneel-downs. This season by week, 2011 to 2025 by regular season. Nothing else. |

## No approved statistic changed

`tests/statistics_fingerprint.check.mjs` takes the `red_zone` section out of today's file and fingerprints what is left: it is the December 27 fingerprint exactly. Then it takes `efficiency` out too, and has the one approved before that, so every score, box score, past season, record and draft position is the same, to the byte. The same test changes one score to show that it would notice.

On December 27 the two builds were also compared directly, `t1c-8fded8d0-e35afa0a` against `t1c-4352c7a6-d704656d`, with the same answer.

`scripts/capture_red_zone.py` puts its section on the end of `captures/statistics.json` and never rewrites the text before it. Making the statistics or `efficiency` again leaves `red_zone` out or out of order, so it is always run last.

## The next change

1. Let the uploader stop. Don't change its fingerprint first.
2. Find exactly what differs from the approved file, and why.
3. Add a line to the table and a proof to the test.
4. Then change the fingerprint, in a commit of its own.

# The statistics file and its fingerprint

The private site's football statistics are one saved file. The uploader holds the SHA-256 fingerprint of the approved copy and **stops the upload** if the file in a build is any different. The guard is `statisticsSha256` in `scripts/deploy_hosted_snapshot.mjs`. It stays.

A fingerprint is changed only after the reason is known, and with a test that proves what else did and didn't change.

| Date | Fingerprint of `js/data/statistics_book.js` | What changed |
|---|---|---|
| Before December 27, 2026 | `20f0264fff2a6895006c84eb914a2a1bfaace432bbdaaf7083b561b79c06fb6a` | The approved statistics: box scores, past seasons, records and average draft position. |
| December 27, 2026 | `d1df5d729be1a59d6625f1a51cb95f3337de57732ef582fe185d4a2d112068b8` | One section added, `efficiency`: weekly sums for the 2026 efficiency columns (dropbacks, throws, runs and targets, with their EPA). Nothing else. |

## No approved statistic changed

`tests/statistics_fingerprint.check.mjs` takes the `efficiency` section out of today's file and fingerprints what is left. It is the earlier approved fingerprint exactly, so every score, box score, past season, record and draft position is the same, to the byte. The same test changes one score to show that it would notice.

The two builds were also compared directly, `t1c-8fded8d0-e35afa0a` against `t1c-4352c7a6-d704656d`, with the same answer.

## The next change

1. Let the uploader stop. Don't change its fingerprint first.
2. Find exactly what differs from the approved file, and why.
3. Add a line to the table and a proof to the test.
4. Then change the fingerprint, in a commit of its own.

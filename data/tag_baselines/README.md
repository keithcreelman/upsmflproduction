# Tag baselines (frozen)

`2026_week1_deadline.json` is the contract each player held at the 2026 Week 1 contract deadline
(2026-09-06 21:00 ET = 2026-09-07T01:00:00Z). Canon C8-A (`docs/league_context_v1.md`): a tag's 10% floor is computed
from this deadline record **and nothing else**. A player who is not in it has no baseline and the tier price governs.

It is a **reconstruction**, because no MFL export was taken at the deadline: the 09-06 daily snapshot was captured
12 h 11 min before it and the 09-07 snapshot 14 h after. The header of the file lists the recipe, every input's sha256,
the 4 players excluded (dropped before the deadline), the 3 recovered (dropped after it) and the 2 players known only from
transactions. Evidence and the full reasoning: issue #1711.

| Field | Meaning |
| --- | --- |
| `header.status` | `APPROVED` (Keith, 2026-12-09, #1711) |
| `header.flags` | the two `status_derived` rows (Zayne Anderson 15676, Corey Kiner 17274) with what was observed and what was derived |
| `rows[].flag` | `status_derived` (2 rows), `dual_aav` (11 rows: more than one AAV token; `aav` is the first) or empty |
| `rows[].position` | the MFL position (QB RB WR TE PK PN DE DT LB CB S). One taxi player (Sorsby, 17722) has MFL position `XX`; he is outside every tag group |
| `rows[].roster_status` | kept as captured. `TAXI_SQUAD` rows are in the record but are **excluded from the tier-price pool** at calculation time |
| `header.rows_sha256` | sha256 of the rows, canonical JSON (sorted keys, no spaces) |

## Files

- `inputs/` the small evidence files the build reads: `window_submissions_2026-09-06.json` (contract-log rows between the
  09-06 capture and the deadline), `anderson_kiner_evidence.json` (D1 add-event and drop-ledger rows, read-only),
  `player_names_2026.json` (name and MFL position only). The two daily snapshots it also reads are committed under `data/mfl-snapshots/`.
- `pipelines/etl/scripts/build_tag_baseline.py` the deterministic builder. No network, no D1, no clock.
- `tests/tag_baseline_hash.test.mjs` and `pipelines/etl/scripts/test_tag_baseline_rebuild.py` (both in the safe suite) fail
  when the file, the header hash or any input changes without the others.

## Rebuild and verify

```bash
python3 pipelines/etl/scripts/build_tag_baseline.py --out /tmp/rebuilt.json && cmp /tmp/rebuilt.json data/tag_baselines/2026_week1_deadline.json
node tests/tag_baseline_hash.test.mjs
```

## How a correction is made

**Only by a reviewed pull request.** Never edit the JSON by hand, never rewrite it from a pipeline or a workflow.

1. Open an issue that says what is wrong and attaches the evidence (source, timestamp, example).
2. Change the build script or an input file, rebuild, and bump `header.version` in the script.
3. Update `PINNED_ROWS_SHA256` in `tests/tag_baseline_hash.test.mjs`. The pinned line is deliberately a second, visible
   change a reviewer must approve.
4. State in the PR which rows changed and why; Keith approves it as a league-data change.

A new season gets a new file (`2027_week1_deadline.json`); finished seasons are never rewritten.

## What this file is not

It is not the offseason "no contract = $1,000 baseline" idea (discussion item only, not a rule, not in code), and it holds no
current salaries: a player's present contract never enters a tag price.

# PFR stub-row repair plan (PREPARED, NOT RUN)

Generated 2026-12-10 UTC by `pipelines/etl/scripts/plan_pfr_stub_repair.py` from the public nflverse files. Public statistics only.
Nothing here was applied; applying needs Keith's go, and the #1455 pause applies. See `docs/PFR_PRESSURE_COVERAGE_2026-12-09.md` sections 9 and 14.

This is the **blank-it** option: it sets nflverse's unsupported zeros to NULL (unavailable). It writes no value from any other source.

- `rows.csv`: the 20 defense player-games and the value of every field now.
- `dry_run.md`: before -> after for each row, then the uncharted rushing, receiving and passing values of 94 players.
- `backup.sql`: read-only SELECTs; run first and save the output as `backup.json`.
- `apply.sql`: 134 guarded single-row UPDATEs (current value -> NULL). Tested on a local copy of the week 12 rows: each hits one row, and
  the reverse returns both tables to their original contents.
- Reverse: `plan_pfr_stub_repair.py ... --reverse-from backup.json` writes `reverse.sql` (needs the exported originals).

**Apply only with the held-games list on `main`** (`pipelines/etl/config/pfr_held_games.txt`); otherwise the next load writes the zeros back.

# PFR stub-row repair plan (PREPARED, NOT RUN)

Generated 2026-12-09 11:00 UTC by `pipelines/etl/scripts/plan_pfr_stub_repair.py` from the public nflverse files. Public statistics only.
Nothing here was applied; applying needs Keith's go, and the #1455 pause applies. See `docs/PFR_PRESSURE_COVERAGE_2026-12-09.md` section 9.

- `rows.csv`: the 20 player-games and the value of every field now.
- `dry_run.md`: before -> after for each row.
- `backup.sql`: read-only SELECTs; run first and save the output as `backup.json`.
- `apply.sql`: 40 guarded single-row UPDATEs (stub value -> NULL).
- Reverse: `plan_pfr_stub_repair.py ... --reverse-from backup.json` writes `reverse.sql` (needs the exported originals).

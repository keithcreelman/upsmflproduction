# Correction: Josh Downs' 2025 contract row in MFL (2026-12-29)

**Status:** corrected and verified. The cause was not found.

## What was wrong
Player 16187, league 74598, season 2025. All four contract fields in MFL had been overwritten with test values.

| Field | Damaged | Restored |
|---|---|---|
| salary | `1` | `2000` |
| contractYear | `0` | `2` |
| contractStatus | `x` | `Veteran` |
| contractInfo | `probe` | `CL 2\| TCV 14K\| AAV 2K, 14K\| Y1-2 Y2-12\| Ext: GRide` |

The restored values are the ones saved from MFL on June 5, 2026. The database's own copy of April 21, 2026 has the same four.

## The correction
- Approved by the commissioner on December 29, 2026, for this one row only.
- One write, 17:08:47 UTC, through `/admin/import-salaries` (APPEND=1, every attribute). GitHub Actions run 52571272075, `scripts/one_off/downs_2025_contract_repair.py`. The route logged it in `salary_change_log`, as it does every import.
- The script refused to send unless the row held exactly the damaged values and the other 492 rows were exactly the reviewed copy.
- Checked again from a second computer: 493 rows before and after, his four fields match, the other 492 are identical. The 2025 rosters show only his row changed (489 players). His 2026 contract is untouched.
- The workflow lives on its own branch and is not merged. A second run finds nothing to do.

## The cause
Not found. What is known:
- It happened between June 5 and October 21, 2026. A copy saved October 21 already had the test values.
- `salary_change_log` has no other entry for his 2025 row. The routes that take contract values as typed (`/admin/import-salaries` and the commissioner contract update) both write to that log. So the write most likely went straight to MFL. That is an inference: other salary-writing routes do not use that log, and although they are meant to build values from auction, waiver, draft or trade records, they were not each ruled out.
- No code, workflow or commit contains it. No saved working session does either, but few sessions were kept for June, July and August 20 to 22.
- The October 7 contract-route check was a separate event. It used player 99999999 and season 2026, and nothing reached MFL.
- No other test values were found in MFL's salary tables for any season from 2011 to 2026 (checked December 29, 2026: the words "probe", "test", "dummy" or "placeholder", a status of "x", or a salary between $0 and $100). This would not catch a wrong value that looks real.

## Preventing it (proposed, not built)
1. **Watch finished seasons.** Compare each finished season's MFL salary table with a saved copy every day, read only, and flag any difference. This is the only step that also catches a write sent straight to MFL.
2. **Refuse finished seasons by default.** Every route that writes salaries would refuse a season that is over unless the commissioner names it and gives a reason, and would log the write. The owner extension route already accepts only the active season.
3. **Test only in the test league.** Never against league 74598, in any season.

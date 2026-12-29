# Finished-season safeguards

**Status: draft for the commissioner's review (December 29, 2026). Nothing here is live and nothing is scheduled.**

Why: on December 28, 2026 one player's 2025 contract record in MFL was found holding test values
(`salary 1, status "x", years 0, info "probe"`). It was restored with the commissioner's approval. How it got there was
never found, because MFL keeps no history and most salary-writing routes left no record. These changes make the next one
visible within a day, and close the ways this repository could cause it.

## What is here

| # | Safeguard | Where |
|---|---|---|
| 1 | Daily integrity check | `scripts/finished_season_audit.mjs`, `.github/workflows/finished-season-audit.yml` (manual only; schedule commented out) |
| 2 | Finished seasons are closed to writes | `worker/src/salary_write_guard.js`, enforced again in the worker's one `fetch` (`mfl_session_guard.js`) |
| 3 | Tests can't reach the real league | network block loaded by the tests themselves; test deployments refused |
| 4 | Every salary write is recorded | `salary_change_log`, before the send and after it (migration `0185`) |
| 5 | Approved corrections | `data/history/mfl_contract_baseline/corrections.jsonl` |

## 1. The check

It reads MFL's public contract table for every finished season (2010 on) and compares every field of every record with the
baseline. A changed value, a missing record and an unexpected one are each reported, however ordinary they look. A
difference is reported only when MFL shows it twice. A season that couldn't be read, or has no baseline, is reported as
**not checked**, never as a match. Results: exit 0 matches, 1 differs, 2 not fully checked. Anything but 0 fails the run, and GitHub
emails the repository owner when a scheduled run fails.

It can't write to MFL: it uses no key and makes one kind of request, a read. It never corrects anything.

It also checks the baseline itself. Each season file must equal the version first committed, and each earlier version of the
corrections list must be the start of today's. Rewriting a file together with its digest is therefore reported, even when it was
pushed straight to `main`. It compares what landed on `main`, so a pull request may still reword its own draft. Someone who can
replace the repository's history, or push a hand-made merge straight to `main`, could still defeat this.

**What the baseline is.** MFL's own tables as captured on December 29, 2026, after the restored record was verified. It is the
reference for *later* changes, not a ruling that every value is right. How far each season was corroborated, against an older
copy of MFL's tables read by June 5, 2026:

| Season | Same | Different | Not in that copy |
|---|---|---|---|
| 2025 | 477 | 14 | 2 |
| 2024 | 475 | 1 | 2 |
| 2023 | 481 | 2 | 3 |
| 2022 | 470 | 0 | 8 |
| 2021 | 501 | 1 | 4 |
| 2020 | 475 | 0 | 23 |
| 2019 | 457 | 2 | 21 |
| 2018 | 463 | 7 | 14 |
| 2017 | 400 | 4 | 197 |
| 2012 to 2016 | | | no older copy was found |
| 2011 | 248 | 11 | 208 |
| 2010 | 178 | 12 | 101 |

The older copy holds each player's last recorded week, not the table itself, so a late-season contract or a release shows as a
difference. The 14 in 2025 look like that: late extensions, multi-year contracts and blank rows after a release. They were not
each traced to a transaction. Damage that happened before December 29, 2026 to a record no older copy holds would be in the
baseline and would not be reported.

**A season that finishes.** 2026 counts as finished when the 2027 league is live and Week 17 is final (the worker's own season
rule). Until someone captures it, the check says "no baseline". Capture works once per season, and only from two agreeing reads:
`node scripts/finished_season_audit.mjs capture --season 2026`, then a pull request.

## 2. The block

A salary write to a finished season is refused (409) and nothing is sent. This covers every UPS league id, including the
separate ones used before 2017. MFL's answer decides whether last year's season is still open, which matters each January. From
July 1 last year's season is over by the calendar, whatever MFL or a leftover `YEAR` setting says. If the active season can't be
read before then, a write to last year is refused too.

**The exception** exists on one route, `POST /admin/import-salaries` with the commissioner key, and covers one exact change:

```json
{ "season": "2025", "reason": "what is being corrected and why",
  "rows": [ ... ],
  "finished_season_authorization": {
    "season": "2025",
    "approval_ref": "link to the issue or PR comment holding the approval",
    "expected_before": { "<player id>": { "salary": "", "contractStatus": "", "contractYear": "", "contractInfo": "" } },
    "approved_after":  { "<player id>": { "salary": "", "contractStatus": "", "contractYear": "", "contractInfo": "" } } } }
```

It holds only for exactly those players and exactly those new values, and only while MFL still shows exactly what was approved
for correction. Once the correction lands, it stops working. The code checks that `approval_ref` is a link to this repository's
issues or pull requests; it can't read the approval behind it. Only someone with the commissioner key can use this at all. The commissioner's ordinary override does not open a finished season.

### Every route that writes salaries

| Route | Season it writes | Before | Now |
|---|---|---|---|
| `/admin/import-salaries` | any named | logged after sending | refused when finished, unless authorized; reason required |
| `/commish-contract-update`, `/offer-mym`, `/offer-restructure` | any named | logged after sending | refused when finished |
| Rookie auction contracts (scheduled and `/admin/auction/finalize-era-contracts`) | any named | own table only | refused when finished; logged |
| Free agent auction contracts (scheduled and `/admin/auction/finalize-faa-contracts`) | any named | own table only | refused when finished; logged |
| Waiver and first-come contracts (`/admin/adds/stamp-ww-contracts`) | any named | own table only | refused when finished; logged |
| Contract text on new adds (`/admin/adds/annotate-contracts`) | any named | not logged | refused when finished; logged |
| Rookie draft contracts | draft's season | not logged | refused when finished; logged |
| Trade extensions, their retry, and the trade replay | trade's season | not logged | refused when finished; logged |
| Owner extension, owner multi-year contract | active only | own tables only | same, and logged |
| Test-league copy | any | refused league 74598 only | writes to the test league only |
| `scripts/ci_restore_salaries.py` (manual workflow) | 2026 | **straight to MFL, whole table, not logged** | through `/admin/import-salaries`, changed rows only |
| `pipelines/etl/extensions/ext_http.py` | any | straight to MFL (unused) | removed |

The list can't fall behind quietly: the worker's `fetch` refuses any salaries import whose exact contents weren't opened
through the guard, and any import it can't read. The one Python client that can import to MFL refuses contracts outright. A test
looks for other files that send one; it finds the usual spellings, not every possible one.

When the guard stops a write, nothing is marked as sent: an owner is told so and can try again, a new add waits for the next
run, and a rookie auction win is tried twice more, then needs the commissioner's finalize button.

**Not covered.** Cap adjustments (`salaryAdj`), rosters and other MFL writes keep today's behavior. MFL's own website and
anyone holding the commissioner's MFL sign-in can still change any season; only the daily check would show that.

## 3. Tests

Every Node test that loads or reads worker code now loads the network block itself, so `node tests/x.test.mjs` is as closed as the safe
runner; a test fails if a new one forgets. A worker deployed with `UPS_ENV=test` refuses every write to any MFL league but the
test league (25625), in any season. That depends on the deployment carrying the setting: neither configuration file in this
repository sets it. The Python code that writes to MFL refuses inside a test.

One thing this doesn't change: `worker/wrangler.preview.toml` points at the production database.

## 4. The record

One `salary_change_log` row per player, added **before** the send: source, reason, season, player, before, intended, who, and for a
finished season the approval link. Afterwards: what MFL shows, and whether it landed. If the row can't be written, nothing is
sent. A row still marked `sending` is a write that may have gone out and whose
outcome nobody recorded.

- This is a new way to fail: with the database down, salary writes stop instead of going out unrecorded.
- The contract pages have no reason box, so theirs says "no reason given" unless one was sent. `/admin/import-salaries` requires one.
- Test-league writes aren't logged.
- Cost: about two database writes and one index entry per contract changed. An import of several hundred contracts at once may meet
  Cloudflare's limit on statements per request; it would be refused before anything is sent. The restore script sends 100 at a time.

## 5. Approved corrections

What MFL should show is the original capture **plus** the approved corrections. The capture never changes. Each correction names
one player, the whole record before and after, the reason, the approval link and the date, and carries the digest of the one
before it. `node scripts/finished_season_audit.mjs approve correction.json` adds one only when "before" is what is on file and
"after" is what MFL shows. It accepts that player only: anything else that changed in the same season stays reported. A test
compares with `main` and fails if a capture or an earlier correction was edited or removed.

A correction made in MFL is therefore reported by the check until it is recorded here. That is intended.

## Turning it on (each needs the commissioner's go)

1. Apply `worker/migrations/0185_salary_change_log_reason.sql` to the production database. Until then the reason is kept in the notes. (The
   worker creates this table itself; on a new, empty database there is nothing for this migration to change, so skip it there.)
2. Merge. The worker deploys itself on merge, so merging starts the block and the logging.
3. Uncomment the two schedule lines in `.github/workflows/finished-season-audit.yml`.

To undo: revert the merge. The added columns are harmless and can stay.

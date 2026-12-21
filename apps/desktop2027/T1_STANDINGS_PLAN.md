# T1-01: League overall standings — preparation (2026-12-21)

Status: **A4-T1-01 inspection approved; offline source reconciliation completed 2026-12-21.** The deployed branded site stays T0. No worker request, MFL API call or D1 query has run, no real data is bundled, and no tier or deploy guard has changed.

## Recommended first A4 scope
- League > Standings > Overall only, current-season final/through-week results from an existing tracked snapshot. Identify the source revision, timestamp and field definitions first.
- Franchise ID, wins, losses, ties, points for and points against; retain explicit nulls. All twelve IDs must occur exactly once. No owner names, credentials, cap/contract figures, private watchlists or bids, historical identities, inferred seeds, rankings or playoffs.
- Compare each normalized field to an independent existing recorded view for the same season and through-week (60 checks). Record exact source digest and comparison evidence; do not claim parity where evidence is absent. Source availability and meaning of points against must be established; mismatch stays unresolved. No invented rank or tiebreaker.
- Before any T1 UI change: propose the precise source path/revision and evidence; review the tier boundary and static delivery allowlist. Render verified data separately from simulated navigation, alerts and transaction journeys, with source timestamp and unavailable states. Never promote an entire mixed screen to T1.
- Before private deployment: a separate build and deploy review, same-origin-only static artifact, access verification, explicit commissioner approval. No production worker/D1 read, MFL access, authentication, test transaction, Mobile change, merge or production deployment.

## Prepared
`scripts/lib/standings_candidate.mjs` validates a normalized in-memory fixture with a closed field set and compares candidate/reference rows by ID without coercion. `tests/standings_candidate.check.mjs` exercises four cases. This is not a source adapter or source verification: a well-shaped input can still be wrong.

## Approval and source reconciliation (2026-12-21)
Commissioner approved A4-T1-01 inspection/reconciliation only. Existing Git-tracked public-export snapshot, not a fresh production read:
- Commit `09eaf39d5220b7973b81faee8c07f7221401ab21`, commit time 2026-12-20T15:11:12Z; `data/mfl-snapshots/2026-12-20/`.
- `_snapshot_meta.json`: season 2026, snapshot UTC date 2026-12-20, ingest run 50642027431, ingest revision `853683ccd9927e6820d8c9304c7c6617841aa8e7`. Exact export capture time not present; commit time must be labeled as commit time, not capture time.
- Source content digests (SHA-256 of ASCII file contents returned by GitHub), with Git blob SHA for independent identification:

| File | SHA-256 | Git blob |
|---|---|---|
| leagueStandings.json | `8d792bfb7dfc8e2b926002c799fb2cf72563a044af53e8c1129ba90cee4c6a78` | `89f2ae659fe5cc05b8a9ac56a005bc7a4c9a6eb3` |
| schedule.json | `6629f402d55d12433aa6749ac8fb0df16e00ccd537cbc5c428d76633e1ce5b47` | `943ce1d7f497a0b37e6e5680f4deb615adc01a32` |
| weeklyResults.json | `be242e71f36a1640cb884b922db05ffe19657c421eb20a4afbd303ac8cee41b7` | `f127197758cbed17b57015b6d34d2023f3309558` |

### Observed reconciliation
- `weeklyResults.json` explicitly flags Weeks 1–14 regular season, Week 15 playoff; Weeks 16–17 have no completed matchups in these exports. Excluded the playoffs, including Week 15 placeholders.
- Independently aggregate matchup records from `schedule.json` and `weeklyResults.json`: exactly 222 matchups, all matchup keys (week, opposing IDs, result, score) identical. Twelve franchise IDs, all with 14 unique weekly scores and 37 matchup records. No duplicated-week score conflicts, malformed rows or mismatches.
- W/L/T and per-matchup PF/PA averages: 60/60 normalized fields match across the two exports. Separate `leagueStandings.json` check: 48/48 W/L/T and season PF totals match the weekly-results derivation (missing h2ht treated as zero here, corroborated by actual matchup results). No PA field in leagueStandings; PA is derived from matchup scores, not a direct MFL standings value. These are separately recorded exports from the same upstream MFL system, not independent upstream providers or proof of current deployed-worker parity.
- Display semantics: the draft Desktop table labels season PF as 'Points scored' (one score per week) and PA as 'Avg opponent / matchup'; preserve that asymmetry with explicit labels. The existing `/api/standings` implementation at the pinned source revision instead returns `pf_total` plus `pf`/`pa` averages of positive scores per played matchup; direct current app/worker response parity is not tested. Do not present averages as totals. The candidate's `pointsFor` is proposed to represent season total for this Desktop view; `pointsAgainst` is proposed to represent average opponent per matchup (rounded to two decimals, shown as explicitly labeled). No source-level nulls observed for these five fields; no invented rank, seeds or divisional classification.
- No raw source or derived real franchise row values committed; only provenance and aggregate comparison evidence. No live API or D1 calls made. The snapshot captures completed regular season, not today's live standings.

## Next decision: isolated T1 preview implementation
Approve source-specific offline adapter and narrowly labeled historical-as-of standings table in the Desktop draft, with dedicated tests, excluded fields and separate simulated content. Exact source capture time is unavailable; display snapshot date, and separately the commit time if needed. Keep verified data out of Git commits and deployment artifacts until an explicit private delivery review. Verify static manifest, source hashes, mixed-tier UI, and access before a separately confirmed private test deploy. No broader read authorization, live parity claim, auth, transaction, Mobile, merge or production change.

## Local preview implementation — authorized 2026-12-21
- Loopback-only `scripts/preview_standings.mjs` reads the frozen Git blobs, checks SHA-256, validates the regular-season cutoff, compares both matchup exports and the season summary, and serves only normalized rows in memory. No actual rows enter Git, dist, the deploy manifest, or release archives. Standard builds retain null local standings; the local server emits an intentionally non-deployable stamp and uses a separate port (8831), no-store and the existing CSP.
- League > Overall switches to a clearly labeled, source-dated verified table in local mode. Other screens/subviews remain simulated; no derived playoff order or rank. Report metadata remains the local build ID. No publication, live data connection, auth, writes or Mobile change.
- Run on the Mac: `git fetch origin main` if the pinned snapshot object is not present, then `node apps/desktop2027/scripts/preview_standings.mjs`. Visit `http://127.0.0.1:8831/#/league`. Set the existing identity ZIP environment variable to show the exact candidate logos if desired. Ctrl-C stops the server.
- Local evidence: source-minimized actual exports passed 60/60 and 48/48 checks; 31 targeted offline tests passed. Full repo tests require the full checkout; browser launch in the assistant environment is not available. Added a three-theme browser regression for the Mac run. Private hosted delivery remains separate.


## A4-T1-02: Scores & Schedule — local-only follow-on (2026-12-21)

- Scope: completed 2026 regular-season Week 1–14 results only; the same already-inspected pinned snapshot, not current MFL or D1. The commissioner asked to proceed after the 6521ba2d Mac run (364 passed, no failures or skips) and successful loopback snapshot check. This is the subsequent read-only local implementation, not hosted delivery.
- The previously compared schedule and weeklyResults matchup keys become immutable normalized rows containing only week, two franchise IDs, their scores and W/L/T outcomes. The 222 matchup comparison and the existing 60/60 and 48/48 standings checks must succeed before any row is served. Week 15 onward is excluded, no fabricated dates or home/away status. A/B order is by franchise ID.
- League > Scores & Schedule now displays a verified label, source date, week selector, viewing-franchise matchups and all completed matchup results for the selected week. No live scoring, playoff seeds, owner information or transactions. Other screens and League views remain simulated.
- Validated against the reduced actual tracked exports: 12 franchises, 222 matchups, 14 weekly groups; 32 targeted offline tests passed. Updated the Mac browser test to check both verified views, Week 14/1 switching, theme accessibility and isolation from other views; Mac run is outstanding. Actual data stays in memory and normal deploy artifacts remain unchanged.

## A4-T1-03: Franchise roster review (2026-12-21)

Commissioner requested the next local implementation after Scores & Schedule. No separate hosted delivery, live read, transaction or merge approval is inferred. Scores browser re-run had not been supplied at this point.

- Roster membership/status: pinned MFL roster blob in commit `09eaf39d5220b7973b81faee8c07f7221401ab21`, `data/mfl-snapshots/2026-12-20/rosters.json`, SHA-256 `c0db716b763b8f712b255096c9bce5b88bf13e7e84e72ef6fb0af7527396fd86`. Snapshot Week 15.
- Cross-check and directory: `site/rookies/franchise_assets_2026.json`, commit `6e565094c87ea6ea3e9265ceec4eea81fb48cf4a`, generated 2026-12-20T15:26:28.959982+00:00, SHA-256 `358d4e760ce666487758db0b728321b22aac67cc8b1f6aa20a9057aa0c8dc276`. Same date, approximately 15 minutes later. Both exports belong to the same underlying league; not independent upstream providers.
- Reconciled 482/482 IDs, franchise IDs and roster status fields across 12 teams with no extra/missing rows. Counts: ROSTER 356, IR 40, TAXI 86. Name, position and NFL team are directory fields from the second export only, not independently verified or live. One raw position XX is displayed as unknown/not verified and retained.
- Emit only franchise ID, player ID, player display name, recorded position, recorded NFL team, roster status. No contract, financial, pick, owner or transaction fields. Do not imply current injury status or lineup eligibility.
- Local League > Franchises > All franchises shows a 12-team selector, roster count cards, status filter and sortable player table. Other Franchise views remain sample. Both source digests must pass, along with the existing standings/matchup checks, before the loopback server starts. Real rows are in memory only; deployable source remains empty.
- Actual minimized source projections passed reconciliation; 35 targeted tests passed, including fail-closed mutations and the local module no-sensitive-fields check. Added browser navigation/status-filter regression in three themes; Mac run pending. Normal deploy artifacts and access/production remain untouched.

## A4-T1-04: recorded player statistics and research (2026-12-21)

- Commissioner asked to proceed to the next local implementation; this is a read-only source expansion, not a live data request, hosted deploy, auth, merge or write. Prior Scores/Rosters Mac browser results have not been supplied.
- Source: same pinned weeklyResults blob and SHA-256 identified above. Reconcile every regular-season matchup to the verified score/schedule rows, every starter sum to its reported team score, and deduplicate identical franchise-week player lists and player-week scores across repeated opponents. Fail on conflicting duplicates, missing rows or altered digest. Observed 222 matchups, 168 unique franchise-week lists, 5,010 distinct player-week records. Missing starter score contributes no reported points in the team sum but remains null at player level.
- Population: all 482 players rostered on the December 20 snapshot, not all NFL or free agents. Join on MFL player ID only. 385 have at least one recorded regular-season score; 97 do not. 3,590 scored player-weeks, 120 recorded zeros and 13 negative scores. Exclude playoff weeks and preserve absence as null. PPG = recorded points / scored weeks (not NFL games played); no full season NFL/UPS ranks or complete historical free-agent data claimed. Current team/status fields come from the already-reconciled roster, not historical ownership. xFP PPG and over expectations explicitly Not available pending separate validated source.
- Local Players > Browse and Statistics > Player stats show actual recorded points, scored weeks, Actual PPG, filters by franchise/position/coverage, and per-player game logs. Other views and all action journeys remain sample. No actual data written to Git/dist or publishable manifests. Source provenance and limitations visible.
- Actual minimized source reconstruction verified the counts and totals; 37 targeted offline tests passed. Added regression for both views, query filters, game log, xFP unavailable, and simulated-view separation. Full browser regression awaits the Mac environment.

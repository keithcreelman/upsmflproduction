# T1-01: League overall standings — preparation (2026-12-21)

Status: **offline candidate validation only; A4 approval pending**. The deployed branded site stays T0. No snapshot has been read, no worker request or D1 query has run, no real data is bundled, and no tier or deploy guard has changed.

## Recommended first A4 scope
- League > Standings > Overall only, current-season final/through-week results from an existing tracked snapshot. Identify the source revision, timestamp and field definitions first.
- Franchise ID, wins, losses, ties, points for and points against; retain explicit nulls. All twelve IDs must occur exactly once. No owner names, credentials, cap/contract figures, private watchlists or bids, historical identities, inferred seeds, rankings or playoffs.
- Compare each normalized field to an independent existing recorded view for the same season and through-week (60 checks). Record exact source digest and comparison evidence; do not claim parity where evidence is absent. Source availability and meaning of points against must be established; mismatch stays unresolved. No invented rank or tiebreaker.
- Before any T1 UI change: propose the precise source path/revision and evidence; review the tier boundary and static delivery allowlist. Render verified data separately from simulated navigation, alerts and transaction journeys, with source timestamp and unavailable states. Never promote an entire mixed screen to T1.
- Before private deployment: a separate build and deploy review, same-origin-only static artifact, access verification, explicit commissioner approval. No production worker/D1 read, MFL access, authentication, test transaction, Mobile change, merge or production deployment.

## Prepared
`scripts/lib/standings_candidate.mjs` validates a normalized in-memory fixture with a closed field set and compares candidate/reference rows by ID without coercion. `tests/standings_candidate.check.mjs` exercises four cases. This is not a source adapter or source verification: a well-shaped input can still be wrong.

## Decision requested
A4-T1-01: approve inspection and reconciliation of existing tracked league standings snapshots only, for the named current-season page. No other read route is included. Source-specific validation and private preview authorization follow separately.

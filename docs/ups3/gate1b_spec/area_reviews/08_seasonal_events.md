# Area review 08 · Seasonal events: Rookie Draft, Expired Rookie Auction, Free Agent Auction

- **Status:** opened 2026-12-16 (inventory and challenges). Visual studies follow, one event at a time.
- **Authority:** Gate 1B documentation only.
- **Canon:** `docs/league_context_v1.md` (line numbers as of 2026-12-16).

## 1. What exists today

| Event | Owner jobs and timeline (canon) | Desktop today | Phone today | Server |
|---|---|---|---|---|
| **Rookie Draft** | Memorial Day Sunday, 6 rounds × 12, live. Rounds 1–5 order from the prior bracket; slots only from MFL draft results. Round 6 is IDP-only, random order, can't be traded. Slot salaries and the Round 1 option are set by canon. The rookie extension and tag deadline (Thursday before, midnight ET) comes first | Rookie Draft Hub (7 tabs; commissioner-driven live mode; draft-day pick trades; data fixed to 2026) | Picks, by team, available; on-the-clock pick submit | `/api/pick` (Round 6 IDP block), draft state and status, Round 6 drawing routes. **Rookie contracts are not stamped automatically** (legacy action or commissioner reconcile) |
| **Expired Rookie Auction (ERA)** | Extend by the Thursday deadline, or the expiring rookie is auto-dropped into the ERA pool. One nomination per 12-hour window, 6 windows. $1K opening bid; 36-hour lock, reset by each new high bid. The win is a `Vet-ERA` 1-year contract, convertible by MYAC until the September deadline; winners are held until the FA Auction closes | Auction hub ERA tab (when enabled); nominating deep-links to MFL | ERA tab with in-app bid and nominate | Eligibility and nomination-status routes; commissioner auto-drop, snapshot and finalize; guarded finalizer |
| **Free Agent Auction (FAA)** | Cut deadline and roster lock 3 days before. Opens Saturday noon ET, 12 days. Exactly 2 nominations per ET day (fines for missed or extra). 24-hour lock, $1K increments. Roster up to 35 during the auction, 27 at close. Cap floor $260K at some point, ceiling $300K. Wins are 1-year `Vet-FAA`, convertible by MYAC | Auction hub (Summary, Players, Lots, History, Tracker); in-app bid; nominate deep-links to MFL | In-app bid and nominate | `/api/auction/*` (bid, nominate, lots, pool, schedule, compliance, cut-rebid blocks, value, reports); guarded FAA finalizer (flagged); 5-minute poll plus watchdog; 9 AM and 9 PM reports to Discord |

**Lessons already recorded:**
- A mid-auction salary import reset three contracts.
- A finalize sweep once flattened 18 MYAC conversions.
- An ERA sweep reverted conversions.
- An auto-drop re-fired and unloaded three players.
- The poll stalled.
- Crons sharing a tick ran out of CPU.

Each now has a guard, and the redesign must not route around those guards.

## 2. Challenges to the specification (Documents 1, 2 and 4)

1. **"ERA: no board exists" (Document 2) is wrong.** The desktop auction hub and the phone already have ERA tabs. The redesign reuses them.
2. **Desktop nomination goes to MFL's own page**, which bypasses the UPS checks: the 2-per-day limit, fines, eligibility and the cut-then-rebid block. Desktop 2.0 should nominate through the existing `/api/auction/nominate` route, as the phone already does. No new engine.
3. **Rookie Draft.**
   - Owners can't pick on desktop (only the phone can).
   - Rookie contracts are not stamped automatically.
   - There's no "my picks with slot salary" view.
   - The "Projected Slot" inferred from standings must go (slots only from MFL draft results).
4. **One countdown and calendar source.** Countdowns are built three times (hubs, phone, Beta calendar) and there are no 2027 dates yet (#1750). Desktop 2.0 reads the one calendar configuration.
5. **One cap and max-bid figure.** Desktop and phone compute the max bid separately and can differ by $1K (decision D6, open). The redesign shows the server's figure only (#250).
6. **After a win, show the next step.** Neither surface links a win to the MYAC conversion. Desktop 2.0 shows "Convert to multi-year by <deadline>" on the win, linking to Front Office.

## 3. Rule data discrepancies (recorded; Keith decides; not resolved here)

| Where | Conflict |
|---|---|
| ERA start | Canon says Saturday in two places (lines 191, 1349), but its window table starts Memorial Monday (line 197) |
| FAA length | "7-day minimum" (line 1416) vs the 12-day format (line 157) |
| FAA nominations | "per 24-hour window" (line 1418) vs per ET calendar day (lines 151–158) |
| FAA last day | The code waives the 2-per-day maximum on the last nomination day (`auction_windows.js`), which canon does not state |

## 4. Next

Visual studies, one event at a time:
1. Free Agent Auction: room, nomination, bid, results, win to MYAC.
2. Expired Rookie Auction (as a mode of the same room).
3. Rookie Draft: prep, room, results, contracts.

All on real 2026 history with no writes.

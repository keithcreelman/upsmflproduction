# Contract history: closing out a season

Once a year a finished season is reviewed into the contract history. Until that happens the site keeps working and says what is missing. Nothing here writes to
MFL, the database, or any balance or penalty. The history never feeds a salary, cap, penalty, trade or contract action (`tests/contract_history_apart.check.mjs`).

## What owners see before the review is done

| Moment | Player page | Rest of the site |
|---|---|---|
| Season being played | Today's contract from MFL, joined to its earlier years when they are the same contract | Unchanged |
| Season finished, not reviewed | That season reads "Not yet reviewed" and comes straight from MFL's record | Unchanged |
| Two or more seasons not reviewed | Each one reads "Not yet reviewed". If the records can't show whether today's contract is an earlier one carried on, the page says so and doesn't count another contract | Unchanged |

A build with an unreviewed season goes through and prints a note (`historyFit`). Only one thing is refused: a history that claims a season still being played.

## The steps

1. **After the final week, before any contract runs out in MFL.** Save read-only copies of that season's MFL rosters by week, contracts, transactions, auctions and draft results, the league's contract logs and forum posts. Record where each came from and its checksum.
2. **Rebuild from the saved copies.** Contract IDs come from the player, the minute the contract began and how it began. The same evidence gives the same ID, however often it is built.
3. **Check the joins.** Every contract still running in the last version is the same contract here, or has a recorded end. Every new ID has a recorded start: auction, bid, pickup, draft, claim or commissioner's load. Nobody has two contracts on one day.
4. **List what disagrees.** Submitted, agreed, administered and ruled terms stay apart. Each open question gets a permanent ID and one of: needs a decision, needs research, no record found, about money.
5. **Corrections go in the register**, with a permanent ID, the value before and after, the evidence, and Proposed until the commissioner approves. The approved version is never edited.
6. **The commissioner reviews and approves** the version by name. Until then it is labeled proposed wherever it is shown.
7. **Lock it and point the site at it.** Give the new version a new pin (`scripts/lib/contract_history_pin.mjs`). The last approved version stays, and going back is the old pin.
8. **Switch the season's contract log** to the new season (`src/data/contract_log_<season>.js`).

## When is it the same contract?

| What happened | Contract |
|---|---|
| Extension, at any time, across seasons too | Same |
| Restructure, Mid-Year Multi, years added before the season | Same |
| Trade, dispersal draft, a franchise's new name | Same |
| Cut, then restored as never cut | Same |
| Ran out, then won, bid on, picked up or drafted | New |
| Cut, then signed again, even by the same team for the same pay | New |
| Tag kept by his team | The same contract, one year longer. Ruled December 28, 2026: a tag continues the contract. A tag stored as a contract of its own is joined to the one before it, which keeps its ID, and the package lists every old ID with its new one |
| Tagged player won by another team | New. The first contract ends when another team wins him. Ruled December 28, 2026 |
| Extension and restructure asked for on one form or in one post | Same contract, one step with two schedules: what the extension alone paid, then the final terms. A salary the rules had to work out says Reconstructed |
| Claimed on waivers with its terms kept | New, and it names the one it continues |
| Today's record is longer, shorter or on another team, and no record says why | Can't tell. Not joined, not counted as another, and marked until it is reviewed |

The page decides with IDs, dates and recorded moves, never with a player's name (`sameContract` in `src/data/contract_history.js`; tests in `tests/contract_identity.check.mjs`).

## Known limits

- A move made after the history was last checked and before MFL opens the next season isn't in either list. Step 1 closes that gap, so the last check comes after the final week.
- If MFL still shows an "Ext" status on a contract that ran out, and no win is logged, the page can join it wrongly until the review. Step 3 catches it.

## What a timeline must say

Every contract's steps come from the package's `contract_step` table, already in contractual order. The page doesn't sort them again.

- **How he came, then what was agreed.** The price he was won for is one step. The agreement is the next one, with its structure, last season and yearly pay.
- **The full pay at every change:** agreement, extension, restructure, MYM, tag. A year with no record says "Not on record". Nothing is averaged or filled in.
- **Two steps on one day:** the old team's own change comes before the trade, the new team's after it. When the filing's clock says otherwise, the step says so.
- **A tag:** its price, the team, how it came out, the day he was back in the pool and who got him next, each only when it is on record. One that was asked for and never carried out is told as that.
- **A new team name** is said as a new name. **A season not yet reviewed** is labeled as that. Neither is listed where the records differ.

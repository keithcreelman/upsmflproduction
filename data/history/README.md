# Historical ownership: the rule

`franchise_ownership_register.json` is the one source for who owned which UPS franchise in each season. This is a permanent data governance requirement (Keith, 2026-12-24).

1. Credit the owner of that season. Never credit today's owner of the same franchise id with an earlier owner's title, playoff trip, win or award.
2. Keep franchise history and owner history apart. If a claim is about a person, look the owner up by season **and** franchise id.
3. Use the team name from that season.
4. If the register has no answer, stop. No default, no fallback, and no special case for a season in code or in a test.
5. A check must use evidence that does not come from the thing it checks.
6. Change a row only with a documented source and Keith's approval.
7. A season two people ran together belongs to the pair as its own owner (for example "AJ & Rico Balderelli", 0002 in 2018, Keith 2026-12-06, #1329). `joint_owners` names the two people. The season counts in neither person's own career.

Python: `pipelines/etl/lib/ownership.py`. JavaScript: read the JSON. Test: `node scripts/safe_tests/run.mjs --only franchise_ownership_register`.

Why it exists: franchise 0008 won the 2010 title as Tom Roussin's R-11. Keith Creelman has had 0008 only since 2011, so any lookup by today's owner credits the wrong person.

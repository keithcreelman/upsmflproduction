// Blind-bid queue ORDER: pure helpers for POST /api/waivers/bbid-plan (#1711). No fetch, no MFL, no D1.
//
// MFL keeps an owner's blind-bid groups as an ORDERED LIST and numbers them by position (observed on the real test league 25625, team 0003,
// 2026-12-09, records in PR #1712):
//   - REPLACE=1 with picks on ROUND n, when the queue holds n or more groups, replaces the group at position n;
//   - the same write for a round past the end is APPENDED at the next position, so a gap never survives (rounds 1 and 3 from an empty queue are held as 1 and 2);
//   - an empty PICKS (clear) on ROUND n removes position n and every later group moves down one number. A clear past the end does nothing.
// So the ORDER of a request's imports decides what it does. Clears sent in ascending order hit the wrong group: clearing 1, 2, 3 of three held groups
// removes group 1, then (the old group 3 now sitting at 2) removes that, and the clear of 3 finds nothing: one group survives.
//
//   bbidSendOrder(plan)  the order the route sends its imports: every group WRITE first, ascending (positions still match the app's numbers), then every
//                        CLEAR descending (a clear only moves the groups after it, and those are already done or already cleared).
//   bbidSimulate(held, plan)  what MFL will hold afterwards under the rules above, or { ok:false } when the held queue isn't a plain 1..n list.
//
// Neither function decides whether a request is allowed; they only say what it does, so the route can send it in the right order and judge MFL's read-back
// against what the request actually leads to rather than the app's pre-request numbering.

const _int = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : 0; };
const _picks = (rd) => (rd && Array.isArray(rd.picks) ? rd.picks : []);

// plan: [{ round, picks:[...] }]. Returns the same entries as { round, picks, kind: "write"|"clear" } in send order.
export function bbidSendOrder(plan) {
  const rows = (plan || []).map((rd) => ({ round: _int(rd && rd.round), picks: _picks(rd), kind: _picks(rd).length ? "write" : "clear" }));
  const writes = rows.filter((w) => w.kind === "write").sort((a, b) => a.round - b.round);
  const clears = rows.filter((w) => w.kind === "clear").sort((a, b) => b.round - a.round);
  return writes.concat(clears);
}

// held: MFL's groups as the pendingWaivers read gave them, [{ round, picks }] (any order). plan: as above (validated, no duplicate rounds).
// Returns { ok:true, rounds:[{ round, picks, from }], renumbered:[{ from, to }] }: the queue after the request, groups numbered by position. `from` is the
// number the group had BEFORE the request (null for a group the request wrote at a number the queue did not hold). `renumbered` lists groups that kept
// their content but changed number, i.e. the ones the request did not touch.
// A write past the end of the queue is NOT forgiven: it stays at the number the app asked for and the caller's read-back will not match it, because real
// MFL appends it instead. (That is the existing "gap" refusal in PR #1712's tests; this module does not change it.)
export function bbidSimulate(held, plan) {
  const slots = new Map();
  for (const rd of held || []) {
    const n = _int(rd && rd.round);
    if (n < 1 || slots.has(n)) return { ok: false, reason: "held_rounds_not_unique" };
    slots.set(n, { picks: _picks(rd), written: false });
  }
  const top = Math.max(0, ...slots.keys());
  for (let i = 1; i <= top; i += 1) if (!slots.has(i)) return { ok: false, reason: "held_rounds_not_contiguous" };

  const clears = new Set();
  for (const rd of plan || []) {
    const n = _int(rd && rd.round);
    if (_picks(rd).length) slots.set(n, { picks: _picks(rd), written: true });
    else clears.add(n);
  }
  const last = Math.max(0, ...slots.keys());
  const rounds = [], renumbered = [];
  let removed = 0;
  for (let i = 1; i <= last; i += 1) {
    const s = slots.get(i);
    if (clears.has(i) && s) { removed += 1; continue; }   // a clear of a number nothing holds does nothing
    if (!s) continue;                                       // a hole a request wrote past: stays a hole, so the read-back disagrees
    const to = i - removed;
    rounds.push({ round: to, picks: s.picks, from: s.written && i > top ? null : i });
    if (!s.written && to !== i) renumbered.push({ from: i, to });
  }
  return { ok: true, rounds, renumbered };
}

// Is it safe to send the SAME request again? Writes are (REPLACE of a position). A clear is not, unless the queue is now shorter than that number: a second
// "clear 2" removes whatever moved into position 2. `heldAfter` = groups MFL holds now ([{round}]) or null when unknown.
export function bbidRetrySafe(plan, heldAfter) {
  const clears = (plan || []).filter((rd) => !_picks(rd).length).map((rd) => _int(rd.round));
  if (!clears.length) return true;
  if (!Array.isArray(heldAfter)) return false;
  const held = new Set(heldAfter.map((rd) => _int(rd && rd.round)));
  return clears.every((n) => !held.has(n));
}

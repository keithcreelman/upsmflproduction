// Is the roster an add/drop would leave behind legal? (Roadmap item 3, Keith 2026-12-06: "At roster capacity, require an eligible drop when the
// rules require one. Validate the resulting roster on the server before sending to MFL.") Pure functions; the worker supplies MFL's own reads.
//
// Roster rule (canon league_context_v1.md §B1): the active roster is 30 at most after the September contract deadline; IR and taxi players don't
// hold an active spot, so dropping one opens none. First-come adds only exist from NFL Week 1, so 30 is the ceiling whenever this runs; MFL's own
// league setting is used if it is ever lower.
// Cap rule (§6.A1): $300K is a hard cap while waivers and first-come adds run.
//
// Only a move that MAKES the roster illegal, or makes it worse, is refused. A swap that leaves the count or the cap charge no higher goes to MFL.
// The 27-player minimum is deliberately not checked here (canon §B1: MFL enforces it; "do not build a floor guard").

export const ACTIVE_MAX_AFTER_DEADLINE = 30;

export function activeRosterMax(mflRosterSize) {
  const n = Number(mflRosterSize);
  return Number.isInteger(n) && n > 0 ? Math.min(n, ACTIVE_MAX_AFTER_DEADLINE) : ACTIVE_MAX_AFTER_DEADLINE;
}

const dollars = (n) => "$" + Math.round(n).toLocaleString("en-US");

// roster: _wvLoadFranchiseRoster's { slot_count, by_pid: Map(pid -> { salary, taxi, ir }) }
export function activeAfterAdd(roster, dropPids) {
  const frees = (dropPids || []).filter((d) => { const row = roster.by_pid.get(d); return row && !row.taxi && !row.ir; }).length;
  return roster.slot_count - frees + 1;
}

export function rosterRefusal({ roster, dropPids, max }) {
  const now = roster.slot_count;
  const after = activeAfterAdd(roster, dropPids);
  if (after <= max || after <= now) return null;
  const full = `Your active roster is full (${now} of ${max}).`;
  return {
    code: "ROSTER_FULL",
    message: (dropPids || []).length
      ? `${full} IR and taxi drops don't open a spot. Drop an active player.`
      : `${full} Pick an active player to drop with this add.`,
    active_now: now, active_after: after, roster_max: max,
  };
}

// What the drops take off this season's cap charge: an active player's salary, the league's share of an IR salary, nothing for taxi.
// null when the IR share is needed and MFL didn't report it.
export function capFreed(roster, dropPids, irPercent) {
  let freed = 0;
  for (const d of dropPids || []) {
    const row = roster.by_pid.get(d);
    if (!row || row.taxi) continue;
    if (!row.ir) { freed += Number(row.salary) || 0; continue; }
    if (irPercent == null || !Number.isFinite(Number(irPercent))) return null;
    freed += (Number(row.salary) || 0) * (Number(irPercent) / 100);
  }
  return Math.round(freed);
}

// capNow: { known, room, ir_percent }. addSalary: what the add puts on the cap.
export function capRefusal({ capNow, roster, dropPids, addSalary }) {
  if (!capNow || !capNow.known) return null;   // not known here → MFL applies its own hard cap, and no number is claimed
  const freed = capFreed(roster, dropPids, capNow.ir_percent);
  if (freed == null) return null;
  const added = addSalary - freed;
  if (added <= 0 || added <= capNow.room) return null;
  return {
    code: "OVER_CAP",
    message: `This add needs ${dollars(added)} of cap room and you have ${dollars(Math.max(0, capNow.room))}. The cap is a hard limit.`,
    cap_room: capNow.room, cap_needed: added,
  };
}

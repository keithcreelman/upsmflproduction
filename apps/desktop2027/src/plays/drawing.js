// Where a play started and finished, for the small field. Only facts the play data states: the line of scrimmage, the yards, the side of the field, and where a kick came down.
// Nothing here guesses a formation, a route, a player's position or a ball's flight. When a play can't be drawn, `why` says what is missing.
//   play: {kind, away, home, off, yl, dist, down, yards, air, side, gap, kick, ret, touchback, fair, made, how, blocked, td, lost, wiped}   yl: yards from the offense's spot to the goal it attacks
// Positions are yards from the away team's goal line, 0 to 100.
const LANE = { left: -1, middle: 0, right: 1 }, laneOf = (side) => (side in LANE ? LANE[side] : 0);
export function drawingOf(p) {
  if (p.wiped) return { why: 'A penalty wiped this play out, so there is nothing to draw.' };
  if (!p.kind || p.kind === 'other') return { why: 'This isn’t a play with a start and a finish on the field.' };
  if (p.kind === 'extra point' || p.kind === '2-point try') return { why: 'Tries after a touchdown aren’t drawn. The play data gives no path for them.' };
  if (p.yl == null || !p.off) return { why: 'The play data doesn’t say where this play started.' };
  const dir = p.off === p.away ? 1 : -1, los = dir > 0 ? 100 - p.yl : p.yl, goal = dir > 0 ? 100 : 0, on = (x) => x >= -10 && x <= 110, lane = laneOf(p.side) * dir * (p.kind === 'run' ? { end: 0.85, tackle: 0.5, guard: 0.25 }[p.gap] ?? 0.4 : 0.7);
  const out = { dir, los, first: p.down && p.dist ? los + dir * p.dist : null, lane, steps: [], side: p.side ?? null, note: null }, add = (step) => { out.steps.push(step); return step; };
  if (out.first !== null && (out.first >= 100 || out.first <= 0)) out.first = null;
  if (p.kind === 'punt' || p.kind === 'kickoff') {
    if (p.blocked) return { why: 'The punt was blocked, and the play data doesn’t say where the ball came down.' }; if (p.kick == null) return { why: 'The play data doesn’t give this kick’s distance.' };
    out.first = null; out.lane = 0; const land = los + dir * p.kick; if (!on(land)) return { why: 'The kick’s distance and its starting spot don’t agree.' }; add({ k: 'kick', a: los, b: land });
    if (p.kind === 'punt') { const to = Math.round((goal - land) * dir); out.zone = { goal, dir }; out.land = p.touchback || to <= 0 && !p.ret ? 'Touchback' : to < 0 ? 'End zone' : to === 0 ? 'Goal line' : `The ${to}`; out.within = p.touchback || to <= 0 ? null : to <= 5 ? 5 : to <= 10 ? 10 : to <= 20 ? 20 : null; }
    if (p.ret && !p.touchback) { const end = land - dir * p.ret; if (on(end)) add({ k: 'return', a: land, b: end }); } if (p.lost) out.lost = true; if (p.td) out.td = true; return out;
  }
  if (p.kind === 'field goal') { if (p.kick == null) return { why: 'The play data doesn’t give this kick’s distance.' }; out.first = null; out.lane = 0; const from = goal + dir * (10 - p.kick); add({ k: 'field goal', a: from, b: p.made ? goal + dir * 10 : p.blocked ? null : goal + dir * 10, made: p.made === true, how: p.how ?? null }); out.los = from; return out; }
  if (p.kind === 'sack') { if (p.yards == null) return { why: 'The play data doesn’t give the yards lost.' }; add({ k: 'sack', a: los, b: los + dir * p.yards }); out.lane = 0; }
  else if (p.kind === 'interception') { if (p.air == null) return { why: 'The play data doesn’t say where this pass was intercepted.' }; const at = los + dir * p.air; if (!on(at)) return { why: 'The spot of the interception doesn’t agree with where the play started.' }; add({ k: 'interception', a: los, b: at }); if (p.ret) { const end = at - dir * p.ret; if (on(end)) add({ k: 'return', a: at, b: end }); } }
  else if (p.kind === 'incomplete') { if (p.air == null || !p.side) return { why: 'The play data doesn’t say where this pass was thrown.' }; add({ k: 'incomplete', a: los, b: Math.max(-8, Math.min(108, los + dir * p.air)) }); }
  else {
    if (p.yards == null) return { why: 'The play data doesn’t give the yards for this play.' }; const end = los + dir * p.yards; if (!on(end)) return { why: 'The yards and the starting spot don’t agree.' };
    if (p.kind === 'pass') { const caught = p.air == null ? null : los + dir * p.air; add({ k: 'pass', a: los, b: caught ?? end, exact: caught !== null }); if (caught !== null && caught !== end) add({ k: 'run', a: caught, b: end }); if (!p.side) out.note = 'The play data doesn’t say which side it was thrown to.'; } else { add({ k: 'run', a: los, b: end }); if (!p.side) out.note = 'The play data doesn’t say which side he ran to.'; }
  }
  if (p.lost) out.lost = p.td ? 'returned' : true; else if (p.td) out.td = true; return out;
}
const spot = (x, p) => (x === 50 ? 'midfield' : x <= 0 ? `the ${p.away} goal line` : x >= 100 ? `the ${p.home} goal line` : x < 50 ? `the ${p.away} ${Math.round(x)}` : `the ${p.home} ${Math.round(100 - x)}`);
/** The drawing in a sentence, for its caption and for a screen reader. */
export function drawingWords(d, p) {
  if (d.why) return d.why; const s = d.steps[0], back = d.steps.find((x) => x.k === 'return'), side = d.side ? { left: 'to the left', right: 'to the right', middle: 'over the middle' }[d.side] : null, end = d.steps.at(-1), tail = (d.td ? ' Touchdown.' : '') + (d.lost === 'returned' ? ' The ball was lost there and returned for a touchdown. The play data doesn’t give the path of the return.' : d.lost ? ' The ball was lost there.' : '') + (d.note ? ' ' + d.note : '');
  if (s.k === 'field goal') return `Field goal from ${p.kick} yards: ${s.made ? 'good' : p.blocked ? 'blocked' : s.how ? `no good, ${s.how}` : 'no good'}.`;
  if (s.k === 'kick') return `${p.kind === 'punt' ? 'Punt' : 'Kickoff'} from ${spot(s.a, p)} to ${d.land === 'Touchback' || p.touchback ? 'the end zone, a touchback' : s.b < 0 || s.b > 100 ? `the ${s.b < 0 ? p.away : p.home} end zone` : spot(s.b, p)}${p.fair ? ', a fair catch' : ''}.${back ? ` Returned to ${spot(back.b, p)}.` : ''}${d.lost ? ` The ball was lost${back ? ' on the return' : ''}${d.td ? ', and the play ended in a touchdown' : ''}.` : d.td ? ' Touchdown.' : ''}`;
  if (s.k === 'sack') return `Sack: back from ${spot(s.a, p)} to ${spot(s.b, p)}.${tail}`; if (s.k === 'interception') return `Pass from ${spot(s.a, p)} intercepted at ${spot(s.b, p)}.${back ? ` Returned to ${spot(back.b, p)}.` : ''}${tail}`;
  if (s.k === 'incomplete') return `Incomplete ${side}, thrown to about ${spot(s.b, p)}.`; if (s.k === 'pass') return `Pass ${side ? side + ' ' : ''}from ${spot(s.a, p)}${s.exact ? `, caught at ${spot(s.b, p)}` : ''}${end !== s ? `, down at ${spot(end.b, p)}` : s.exact ? '' : ` to ${spot(s.b, p)}`}.${tail}`;
  if (s.a === s.b && !s.exact) return `Run ${side === 'over the middle' ? 'up the middle ' : side ? side + ' ' : ''}for no gain at ${spot(s.a, p)}.${tail}`;
  return `Run ${side === 'over the middle' ? 'up the middle ' : side ? side + ' ' : ''}from ${spot(s.a, p)} to ${spot(s.b, p)}.${tail}`;
}

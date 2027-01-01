// Lineup answers found by trying everything, for tests/lineup_rules.check.mjs. Nothing here uses the code being tested: the spots are typed from
// docs/league_context_v1.md B4, a lineup is legal when a search finds a spot for every starter, and the best one is found by trying every set.
export const B4 = [['QB'], ['RB'], ['RB'], ['WR'], ['WR'], ['TE'], ['RB', 'WR', 'TE'], ['RB', 'WR', 'TE'], ['QB', 'RB', 'WR', 'TE'], ['PK'], ['PN'], ['DL'], ['DL'], ['LB'], ['LB'], ['DB'], ['DB'], ['DL', 'LB', 'DB']];
export const SIDES = [['QB', 'RB', 'WR', 'TE'], ['PK'], ['PN'], ['DL', 'LB', 'DB']];
const memo = new Map();
/** Can every one of these positions have a spot of its own? Tried spot by spot. */
export function seatable(positions, spots = B4) {
  if (spots === B4 && positions.length > 3) return SIDES.every((side) => seatable(positions.filter((p) => side.includes(p)), B4.filter((s) => side.includes(s[0]))));   // no spot is shared between sides
  const key = `${spots === B4 ? '' : spots.join('/')}|${[...positions].sort().join()}`; if (memo.has(key)) return memo.get(key);
  const go = (i, used) => i === positions.length || spots.some((s, k) => !used.includes(k) && s.includes(positions[i]) && go(i + 1, [...used, k]));
  const ok = positions.length <= spots.length && go(0, []); memo.set(key, ok); return ok;
}
export const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const compare = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] - b[i]; return 0; };
/**
 * The best score any legal lineup can have, by trying every set on each side of the ball. rows: [{pos, must, may, risky, points}].
 * Score, most important first: starters, fewest risky, fewest without a projection, points.
 */
export function bruteBest(rows, spots = B4) {
  const total = [0, 0, 0, 0];
  for (const side of SIDES) {
    const mine = rows.filter((r) => side.includes(r.pos) && (r.must || r.may)), must = mine.filter((r) => r.must), may = mine.filter((r) => !r.must), here = spots.filter((s) => side.includes(s[0])); let best = null;
    for (let set = 0; set < 1 << may.length; set++) {
      const pick = [...must]; for (let i = 0; i < may.length; i++) if (set >> i & 1) pick.push(may[i]);
      if (pick.length > here.length) continue;
      const score = [pick.length, 0, 0, 0]; for (const r of pick) { if (r.risky) score[1]--; if (r.points === null) score[2]--; else score[3] += r.points; }
      if ((best === null || compare(score, best) > 0) && seatable(pick.map((r) => r.pos), here)) best = score;
    }
    if (best === null) return null; best.forEach((v, i) => { total[i] += v; });
  }
  return total;
}
const NOW = Date.UTC(2026, 11, 27, 18), HOUR = 3600, soon = NOW / 1000 + 3 * HOUR, past = NOW / 1000 - HOUR, WEEK = 16;
export const GAMES = { OPN: { status: 'scheduled', kickoff: soon }, LAT: { status: 'scheduled', kickoff: soon + 8 * HOUR }, STA: { status: 'in_progress', kickoff: past }, FIN: { status: 'final', kickoff: past - 90 * HOUR }, PAS: { status: 'scheduled', kickoff: past }, TBD: { status: 'scheduled', kickoff: 0 } };
export { NOW, WEEK };
export const SPOT = (i) => `s${i}`;
/** Fills spots at random with players who fit, so a lineup is legal but far from the best. */
export function randomLineup(players, r, { leave = 0.05 } = {}) {
  const used = new Set(), out = {}; const order = B4.map((_, i) => i).sort(() => r() - 0.5);
  for (const i of order) { const fits = players.filter((p) => !used.has(p.id) && B4[i].includes(p.pos)); const p = r() < leave ? null : fits[Math.floor(r() * fits.length)] ?? null; out[SPOT(i)] = p?.id ?? null; if (p) used.add(p.id); }
  return out;
}
/** A made-up team week: started and unknown games, byes, injuries, ties and missing projections, in a lineup MFL already has. */
export function madeUp(seed, { small = false } = {}) {
  const r = rng(seed), pick = (list) => list[Math.floor(r() * list.length)], count = (a, b) => a + Math.floor(r() * (b - a + 1)), n = small ? [[1, 2], [1, 3], [1, 3], [0, 2], [0, 1], [0, 1], [1, 3], [1, 3], [1, 2]] : [[1, 3], [2, 5], [2, 5], [1, 3], [1, 2], [1, 2], [2, 4], [2, 4], [2, 4]];
  const flat = r() < 0.3, players = ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'].flatMap((pos, i) => Array.from({ length: count(...n[i]) }, () => ({ pos })));
  const share = r() * 0.6;
  players.forEach((p, i) => { const bye = r() < 0.08; Object.assign(p, { id: String(100 + i), name: `Made ${100 + i}`, status: r() < 0.12 ? pick(['taxi', 'ir']) : 'active', nflTeam: bye ? 'BYE' : r() < share ? pick(['STA', 'FIN', 'PAS', 'STA', 'FIN', 'PAS', 'TBD', 'NOG', 'FA']) : pick(['OPN', 'LAT']), bye: bye ? WEEK : 7 }); });
  const points = new Map(players.map((p) => [p.id, r() < 0.12 ? null : flat ? count(5, 7) : Math.round(r() * 250 - 10) / 10])), hurt = new Map(players.map((p) => [p.id, r() < 0.15 ? pick(['Out', 'Doubtful', 'Questionable', 'IR']) : null]));
  const submitted = randomLineup(players.filter((p) => p.status === 'active'), r), free = (p) => p.bye === WEEK || ['OPN', 'LAT'].includes(p.nflTeam);
  // sometimes the owner has changes staged already: a few open spots given to other open players, or emptied
  const draft = { ...submitted }; if (r() < 0.5) for (const k of Object.keys(draft)) if (r() < 0.25) { const old = players.find((p) => p.id === draft[k]); if (old && !free(old)) continue; const used = Object.values(draft); const next = players.filter((p) => p.status === 'active' && p.bye !== WEEK && free(p) && !used.includes(p.id) && B4[Number(k.slice(1))].includes(p.pos)); draft[k] = pick([...next, { id: null }]).id; }
  // a player with no NFL team has no game to lock him: he can come out, though nobody can confirm he may go in
  const leaves = (p) => free(p) || p.nflTeam === 'FA';
  return { r, players, points, hurt, submitted, draft, free, leaves, ctx: { players, games: GAMES, week: WEEK, now: NOW, submitted: Object.values(submitted).filter(Boolean), projected: (id) => points.get(id) ?? null, injury: (id) => hurt.get(id) } };
}

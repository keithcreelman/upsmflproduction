// The league's lineup rules as arithmetic: which spots there are, who fits them, and the best legal set of starters. Pure: no page, no network.
//
// MFL records a list of starters, not slots, and a player locks at his own NFL kickoff (docs/league_context_v1.md, B4). So a lineup is legal or not by how
// many start at each position; the slot a starter is shown in is only for reading, and it may change for a player whose game has started.
//
// Every season's limits split into groups that don't touch each other (offense, defense, kicker, punter). In each, a position has a least and a most, and
// the group has a fixed number of spots. A set of starters can still be completed when, in every group, no position is over its most and
// the spots needed (each position's starters, or its least if that is more) fit the group. Sets like that form a matroid, so taking players best first,
// and skipping any who no longer fit, gives the best lineup there is, however many players are already locked in. tests/lineup_rules.check.mjs proves it
// against every possible lineup.

/** What MFL had set, by season: its position limits, how many start, and how many of them are defenders.
 *  Limits: the league settings saved for each season. Counts: the full lineups recorded each season, 2010 to 2025, and MFL's 2026 settings (18, 7 of them defenders).
 *  With these, the best lineup worked out here equals MFL's own best-lineup points in 98.9% of recorded team weeks, 2010 to 2026, and MFL is wrong in the rest (tests/hindsight_history.check.mjs). */
const ERAS = [
  { from: 2010, to: 2010, count: 9, idp: 0, limits: { QB: '1', RB: '2-3', WR: '2-3', TE: '1-2', PK: '1', DEF: '1' } },
  { from: 2011, to: 2014, count: 14, idp: 5, limits: { QB: '1', RB: '1-3', WR: '2-4', TE: '1-3', PK: '1', PN: '1', DL: '1-3', LB: '1-3', DB: '1-3' } },
  { from: 2015, to: 2017, count: 15, idp: 5, limits: { QB: '1', RB: '2-4', WR: '2-4', TE: '1-3', PK: '1', PN: '1', DL: '1-3', LB: '1-3', DB: '1-3' } },
  { from: 2018, to: 2021, count: 17, idp: 7, limits: { QB: '1', RB: '2-4', WR: '2-4', TE: '1-3', PK: '1', PN: '1', DL: '2-3', LB: '2-3', DB: '2-3' } },
  { from: 2022, to: 2026, count: 18, idp: 7, limits: { QB: '1-2', RB: '2-5', WR: '2-5', TE: '1-4', PK: '1', PN: '1', DL: '2-3', LB: '2-3', DB: '2-3' } },
];
const OFFENSE = ['QB', 'RB', 'WR', 'TE'], DEFENSE = ['DL', 'LB', 'DB'], ALONE = ['PK', 'PN', 'DEF'];
const GROUP_OF = { DE: 'DL', DT: 'DL', CB: 'DB', S: 'DB', TMDL: 'DEF', Def: 'DEF', K: 'PK', P: 'PN' };
/** A player's UPS position group from MFL's position. An unknown one stays as it is and fits nothing. */
export const groupOf = (pos) => GROUP_OF[pos] ?? pos ?? null;

function build({ count, idp, limits }, season) {
  const range = Object.fromEntries(Object.entries(limits).map(([p, r]) => { const [a, b] = r.split('-').map(Number); return [p, [a, b ?? a]]; }));
  const has = (list) => list.filter((p) => range[p]);
  const single = has(ALONE).reduce((n, p) => n + range[p][1], 0);
  const groups = [{ positions: has(OFFENSE), total: count - idp - single }, ...has(ALONE).map((p) => ({ positions: [p], total: range[p][1] })), ...(idp ? [{ positions: has(DEFENSE), total: idp }] : [])];
  const slots = [];
  const add = (slot, allowed, flex) => slots.push(Object.freeze({ key: `s${slots.length}`, slot, allowed: Object.freeze(allowed), flex }));
  for (const g of groups) {
    for (const p of g.positions) for (let i = 0; i < range[p][0]; i++) add(p, [p], false);
    const open = g.total - g.positions.reduce((n, p) => n + range[p][0], 0);
    const wide = g.positions.filter((p) => range[p][1] > range[p][0]); const extraQB = wide.includes('QB') ? 1 : 0;   // a second QB fits one spot only: Superflex
    for (let i = 0; i < open; i++) {
      if (g.positions.includes('DL')) add('Def flex', wide, true);
      else if (extraQB && i === open - 1) add('Superflex', wide, true);
      else add('Flex', wide.filter((p) => p !== 'QB'), true);
    }
  }
  return Object.freeze({ ok: true, season, count, ranges: Object.freeze(range), groups: Object.freeze(groups), slots: Object.freeze(slots) });
}
/** One season's lineup rules, or {ok: false, reason} for a season whose rules aren't recorded here. A new season is added once MFL's settings for it are read. */
export function rulesFor(season) {
  const era = ERAS.find((e) => season >= e.from && season <= e.to);
  return era ? build(era, season) : { ok: false, season, reason: `The lineup rules for ${season ?? 'that season'} aren’t recorded here.` };
}
/** The rules from MFL's own league settings (its `starters` entry), for a season not recorded above. {ok: false} when any of it can't be read. */
export function rulesFromSettings(starters, season = null) {
  const bad = { ok: false, season, reason: 'MFL’s lineup settings couldn’t be read.' }, NAMES = { 'DT+DE': 'DL', 'DE+DT': 'DL', 'CB+S': 'DB', 'S+CB': 'DB' };
  const rows = [starters?.position ?? []].flat(), count = Number(starters?.count), limits = {};
  for (const r of rows) { const p = NAMES[r?.name] ?? groupOf(r?.name); if (![...OFFENSE, ...DEFENSE, ...ALONE].includes(p) || limits[p] || !/^\d+(-\d+)?$/.test(r.limit ?? '')) return bad; limits[p] = r.limit; }
  const idp = DEFENSE.some((p) => limits[p]) ? Number(starters.idp_starters) : 0;
  if (!Number.isInteger(count) || !Number.isInteger(idp) || !OFFENSE.every((p) => limits[p]) || DEFENSE.some((p) => !limits[p]) !== (idp === 0)) return bad;
  const rules = build({ count, idp, limits }, season), low = (p) => rules.ranges[p][0], high = (p) => rules.ranges[p][1];
  // The slots built from the limits have to say exactly what the limits say, or this would show an owner a lineup MFL doesn't use.
  const sound = rules.slots.length === count && rules.ranges.QB[0] === 1 && high('QB') <= 2 && ALONE.every((p) => !limits[p] || low(p) === high(p))
    && rules.groups.every((g) => g.positions.every((p) => low(p) <= high(p) && high(p) === rules.slots.filter((s) => s.allowed.includes(p)).length));
  return sound ? rules : bad;
}
/** Today's 18 spots, in the order and with the keys the lineup pages use. */
export const CURRENT_RULES = rulesFor(ERAS.at(-1).to);

/** Counts of starters by position, with a test for "could this still become a complete legal lineup?". */
export function tally(rules) {
  const n = {}; const groupFor = {};
  for (const g of rules.groups) for (const p of g.positions) { groupFor[p] = g; n[p] = 0; }
  const needed = (g) => g.positions.reduce((s, p) => s + Math.max(n[p], rules.ranges[p][0]), 0);
  return {
    n, has: (pos) => Boolean(groupFor[pos]),
    fits(pos) { const g = groupFor[pos]; if (!g || n[pos] >= rules.ranges[pos][1]) return false; n[pos]++; const ok = needed(g) <= g.total; n[pos]--; return ok; },
    add(pos) { n[pos]++; }, remove(pos) { n[pos]--; },
    legal: () => rules.groups.every((g) => g.positions.every((p) => n[p] <= rules.ranges[p][1]) && needed(g) <= g.total),
    /** The spots still open: [{slot, allowed, spots}], a position's own spots first, then the flex spots left. */
    open() {
      return rules.groups.flatMap((g) => {
        const own = g.positions.map((p) => ({ slot: p, allowed: [p], spots: Math.max(0, rules.ranges[p][0] - n[p]) }));
        const left = g.total - g.positions.reduce((s, p) => s + n[p], 0) - own.reduce((s, r) => s + r.spots, 0);
        const flex = g.positions.filter((p) => rules.ranges[p][1] > Math.max(n[p], rules.ranges[p][0]));
        return [...own, { slot: g.positions.includes('DL') ? 'Def flex' : flex.includes('QB') ? 'Flex or Superflex' : 'Flex', allowed: flex, spots: left }].filter((r) => r.spots > 0);
      });
    },
  };
}
/** Sorts the most points first and a missing number after every known one. */
export const mostFirst = (a, b) => (a === null || b === null ? (a === null) - (b === null) : b - a);
/** Whether a list of positions could be (part of) a legal lineup. */
export function positionsFit(positions, rules = CURRENT_RULES) {
  const t = tally(rules); for (const p of positions) { if (!t.has(p)) return false; t.add(p); } return t.legal();
}
/**
 * The best legal set. players: [{id, pos, ...}] who may start. forced: those who must (they come first and are kept whenever the rules allow it).
 * better(a, b): sorts the best first. → the chosen players, or null when the forced ones alone break the rules.
 */
export function bestSet(players, better, { rules = CURRENT_RULES, forced = [] } = {}) {
  const t = tally(rules), chosen = [];
  for (const p of forced) { if (!t.fits(p.pos)) return null; t.add(p.pos); chosen.push(p); }
  const must = new Set(forced.map((p) => p.id));
  for (const p of players.filter((x) => !must.has(x.id)).sort(better)) if (t.fits(p.pos)) { t.add(p.pos); chosen.push(p); }
  return chosen;
}
/**
 * Shows a set of starters in slots, moving as few as possible. was: {slot key: id} now. pinned(id): move this one only when there is no other way.
 * → {slots, unplaced: [id]}. Nobody is ever left out quietly: whoever has no slot is in unplaced.
 */
export function placeInSlots(starters, was, { rules = CURRENT_RULES, pinned = () => false } = {}) {
  const byId = new Map(starters.map((p) => [p.id, p])), at = new Map(), out = {}, unplaced = [];
  for (const s of rules.slots) { const id = was?.[s.key] ?? null; out[s.key] = null; if (id !== null && byId.has(id) && !at.has(id) && s.allowed.includes(byId.get(id).pos)) { out[s.key] = id; at.set(id, s.key); } }
  // The cheapest way in for one more starter: a free spot he fits, or a chain of starters each moving to another spot they fit. Moving a pinned one costs most.
  const seat = (p) => {
    const cost = new Map(), from = new Map(), done = new Set(), reach = (who, price, via) => { for (const s of rules.slots) if (s.allowed.includes(who.pos) && !done.has(s.key) && price < (cost.get(s.key) ?? Infinity)) { cost.set(s.key, price); from.set(s.key, via); } };
    reach(p, 0, null);
    for (;;) {
      let key = null; for (const s of rules.slots) if (cost.has(s.key) && !done.has(s.key) && (key === null || cost.get(s.key) < cost.get(key))) key = s.key;
      if (key === null) return false;
      done.add(key); const id = out[key];
      if (id === null) { for (let k = key; k !== null; k = from.get(k)) { const via = from.get(k), who = via === null ? p.id : out[via]; out[k] = who; at.set(who, k); } return true; }
      reach(byId.get(id), cost.get(key) + (pinned(id) ? 100 : 1), key);
    }
  };
  for (const p of starters) if (!at.has(p.id) && !seat(p)) unplaced.push(p.id);
  return { slots: out, unplaced };
}
/** Starters in slots for reading: at each position the earliest kickoffs take its own spots, so the flex spots stay open for later games. at(id): kickoff, or null. */
export function arrangeByKickoff(starters, at, { rules = CURRENT_RULES } = {}) {
  const order = [...starters].sort((a, b) => (at(a.id) ?? Infinity) - (at(b.id) ?? Infinity) || String(a.id).localeCompare(String(b.id)));
  const out = Object.fromEntries(rules.slots.map((s) => [s.key, null])), left = [];
  for (const p of order) { const s = rules.slots.find((x) => !x.flex && out[x.key] === null && x.allowed.includes(p.pos)); if (s) out[s.key] = p.id; else left.push(p); }
  left.sort((a, b) => (b.pos === 'QB') - (a.pos === 'QB'));   // a second QB has one place to go
  const none = [];
  for (const p of left) { const fits = rules.slots.filter((x) => x.flex && out[x.key] === null && x.allowed.includes(p.pos)), s = p.pos === 'QB' ? fits.at(-1) : fits[0]; if (s) out[s.key] = p.id; else none.push(p.id); }
  return { slots: out, unplaced: none };
}

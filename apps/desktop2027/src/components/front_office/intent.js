// What the owner means to do with each player, read from the plan. It decides where a player is shown, never what they cost: every figure is data/planner.js.
//   now     a contract that is ending, and the only window to keep the player on it closes in days
//   open    a contract that is ending, and there is still time
//   keep    the plan keeps them, or changes a contract that goes on
//   go      the plan lets them go, cuts them or trades them away
//   gone    a contract that is ending with no way to keep the player today
//   signed  signed past this season, and nothing planned
import { moveKey } from '../../data/plans.js';
import { listFor } from './choices.js';
import { usd, lo, changeWords, windowsOf, at } from './desk.js';

export const STATES = Object.freeze([['now', 'Decide now'], ['open', 'Undecided'], ['keep', 'Keeping'], ['go', 'Letting go'], ['signed', 'Already signed']]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SHORT = { mym: (m) => `${m.years}-year deal`, ext: (m) => `Extend ${m.years} ${m.years === 1 ? 'year' : 'years'}`, tag: () => 'Tag', opt: () => 'Use the option', up: () => 'Move up', cut: (m) => (m.at === 'end' ? 'Cut after season' : 'Cut now'), rs: () => 'Restructure' };
// what a choice comes to on its own doesn't change with the rest of the plan, so it is worked out once for each planner
const priced = new WeakMap();
const alone = (d, m) => { let all = priced.get(d.E); if (!all) priced.set(d.E, all = new Map()); const key = moveKey(m); if (!all.has(key)) all.set(key, d.withMoves([m], { pk: {}, buys: [], cap: {} }).items[0]); return all.get(key); };
const paid = (d, m, r) => { const x = d.terms(m.id); return m.k === 'ext' ? `${usd(x[`e${m.years}`])}${m.years > 1 ? ' a year' : ''}` : m.k === 'mym' ? `${usd(x.y[0])} a year` : m.k === 'tag' ? (x.tg.p == null ? 'price not known' : `${x.tg.al ? 'at least' : 'about'} ${usd(x.tg.p)}`) : m.k === 'opt' ? usd(x.op) : m.k === 'up' ? 'salary counts' : m.k === 'cut' && x.y.length < 2 && !same(r.d[0], 0) ? `${changeWords(r.d[0])} now` : same(r.d[1], 0) ? `no change in ${d.next}` : `${changeWords(r.d[1])} in ${d.next}`; };
/** Every way to keep, change or end one contract: [{ label, note, move, r, on, ok, out, edit }]. One the rules don't allow today stays in the list with its reason. */
export const waysOf = (d, id) => { const held = d.movesOf(id); return listFor(d, id).map((o) => {
  if (o.edit === 'rs') return { label: SHORT.rs(), note: 'same total, moved between years', edit: 'rs', on: held.some((m) => m.k === 'rs'), ok: true, out: false };
  const r = alone(d, o.move), on = held.some((m) => moveKey(m) === moveKey(o.move)) || (o.edit === 'split' && held.some((m) => m.k === 'ext' && m.first != null));
  return { label: SHORT[o.move.k](o.move), note: r.ok ? paid(d, o.move, r) : 'not possible today', move: o.move, r, on, ok: r.ok, out: o.move.k === 'cut', split: o.edit === 'split' };
}); };
export const keeps = (ways) => ways.filter((w) => w.ok && w.move && !w.out);
/** The ways to keep a player, the one that takes least of next season's room first; the shorter when two cost the same. A price nobody knows goes last. */
const cost = (w) => { const v = lo(w.r.d[1]); return v == null ? -Infinity : v; };
export const cheapest = (ways) => keeps(ways).sort((a, b) => cost(b) - cost(a) || (a.move.years ?? 1) - (b.move.years ?? 1));
/** The last day any of these ways is still open, in milliseconds, or null when no day is known. */
export const lastDay = (ways) => { const l = keeps(ways).map((w) => w.r.by).filter((v) => typeof v === 'number'); return l.length ? Math.max(...l) : null; };
export const isDue = (d, id) => windowsOf(d, id).some((w) => !w[2]);
/** -> { state, ways, held, ends, to: the team they are traded to, dead: moves in the plan that don't count } */
export function intentOf(d, r) {
  const x = d.terms(r.id); if (!x) return { state: 'unread', ways: [], held: [], ends: false, to: null, dead: [] };
  const ends = x.y.length < 2, held = d.movesOf(r.id), trade = d.x.items.find((z) => z.m.k === 'trade' && z.m.out.includes(r.id) && z.ok), mine = d.x.items.filter((z) => z.m.k !== 'trade' && z.m.id === r.id), live = mine.filter((z) => z.ok), ways = waysOf(d, r.id);
  const state = trade || live.some((z) => z.m.k === 'cut') ? 'go' : live.length ? 'keep' : !ends ? 'signed' : d.book.plan.go.includes(r.id) ? 'go' : !keeps(ways).length ? 'gone' : isDue(d, r.id) ? 'now' : 'open';
  return { state, ways, held, ends, to: trade?.m.fid ?? null, dead: mine.filter((z) => !z.ok), live };
}
const best = (a, b) => (b.r.ppg ?? -1) - (a.r.ppg ?? -1);
/** Everyone on the roster, sorted into what the owner means to do: { now: [{ r, it }], open, keep, go, gone, signed, unread }. */
export function rosterByIntent(d) {
  const out = { now: [], open: [], keep: [], go: [], gone: [], signed: [], unread: [] };
  for (const r of d.team.rows) { const it = intentOf(d, r); out[it.state].push({ r, it }); }
  for (const k of ['now', 'open', 'keep', 'go', 'gone']) out[k].sort(best);
  const due = (z) => Math.min(...windowsOf(d, z.r.id).filter((w) => !w[2]).map((w) => w[1])); out.now.sort((a, b) => due(a) - due(b) || best(a, b));
  const start = d.none.state, pay = (z) => lo(start.get(z.r.id)?.y?.[1]) ?? -1; out.signed.sort((a, b) => pay(b) - pay(a)); return out;
}
/** Puts the cheapest way to keep a player that can stand with the rest of the plan in it. -> why not, when none can. */
export function keepOne(d, id, ways) {
  const list = cheapest(ways); let why = '';
  for (const w of list) { const { r } = d.place(w.move); if (r.ok) { d.toggle(w.move); return ''; } why ||= r.why; }
  return why || 'There is no way to keep this player in this plan.';
}
/** What one of a player's planned moves does, season by season. */
export const doesWords = (d, z) => d.Y.map((y, i) => (z.d[i] == null || same(z.d[i], 0) ? null : `${y} ${changeWords(z.d[i])}`)).filter(Boolean).join(' · ') || 'no change in room';
/** Until when a way is open, or when it opens. */
export const whenOf = (d, w) => (typeof w.r?.by === 'number' && w.r.by > d.now && w.move.k !== 'tag' ? `until ${at(w.r.by)}` : w.r?.later ?? '');

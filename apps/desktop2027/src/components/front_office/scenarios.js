// Saved scenarios: a plan as it was on the day it was saved, its prices, rules and results, never worked out again. "Check against today" says what has
// changed since and what the same moves come to now, beside the saved numbers. Neither ever changes the scenario.
import { h, $ } from '../../lib/dom.js';
import { MOST_SCENARIOS } from '../../data/plans.js';
import { missingParts } from '../../data/planner.js';
import { plural } from '../../format/index.js';
import { H, Tag, button, select, small, say, words, known, usd, at, table, moveWords, tradeWords, changeWords, signedWords, planHref } from './desk.js';
import { cell, seasonTable } from './plan_page.js';
import { Lost } from './plan_panel.js';

const dayOf = (ms) => at(ms).split(', ').slice(0, 2).join(', '), quoted = (n) => `“${n ?? 'Not named'}”`, savedOn = (s) => `${Number.isFinite(s.at) ? `Saved ${at(s.at)}` : 'The day it was saved wasn’t kept'}${s.from ? `, from ${quoted(s.from)}` : ''}`;
/** The one line that asks for a name, on My plan and on Saved scenarios. */
export function SaveAs(d) {
  if (!d.view.saving) return null;
  const input = h('input', { class: 'field', id: 'fo-scenario-name', maxlength: 48, value: `${d.book.plan.n}, ${dayOf(d.now)}`, on: { keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } } } }), close = () => { d.show({ saving: false }); $('[data-fk="fo-save-scenario"]')?.focus(); };
  const go = () => {
    if (d.book.saved.length >= MOST_SCENARIOS) return say(`${MOST_SCENARIOS} saved scenarios is the most. Delete one first.`);
    const plan = d.book.plan, snap = d.E.capture(plan, { now: d.now }), name = input.value.trim(); d.view.saving = false;
    // the words are kept too, so the scenario still reads right after a player leaves the league data
    const txt = snap.res.items.map((z) => (z.m.k === 'trade' ? [moveWords(d, z.m), tradeWords(d, z.m)] : [d.nameOf(z.m.id, z.m.n), moveWords(d, z.m)]));
    d.change(() => d.book.keep(name, { snap, txt, pk: snap.res.picks.map((p) => `Round ${p.r}: ${words(p.count)}`), at: d.now }), `Saved ${quoted(name || plan.n)}. It will never change. ${quoted(plan.n)} stays live.`);
  };
  return h('div', { class: 'fo-row fo-planbar' }, h('label', { class: 'fo-inline' }, 'Name this scenario ', input), button('Save it', go, { variant: 'pri' }), button('Cancel', close));
}
const cannot = (parts) => `It can’t be compared with today. Missing or damaged: ${parts.join('; ')}.`;
const check = (d, s) => { const found = d.E.recheck(s.snap, { now: d.now }), n = found.found.length; let id = null;
  if (!found.res) { open(d, s.id); return say(`${quoted(s.n)}: ${cannot(found.gaps)}`); }
  const part = found.gaps.length ? ` ${found.gaps.join(' ')}` : '';
  d.change(() => { id = d.book.check(s.id, found); }, (n ? `${plural(n, 'change')} found. The saved scenario is as it was.` : `Nothing ${part ? 'else ' : ''}has changed since it was saved.`) + part); d.show({ scenario: s.id, check: id }); $('.fo-checked')?.scrollIntoView({ block: 'start' }); };
const relive = (d, s) => { if (d.book.plans.length >= d.book.most) return say('Eight plans is the most. Delete one first.'); d.change(() => d.book.add({ moves: s.snap.moves.map(({ was, ...m }) => m), pk: s.snap.pk, buys: s.snap.buys, cap: s.snap.cap }, `${s.n}, updated`.slice(0, 40)), 'A live plan with the same moves, at today’s prices.'); location.hash = planHref('plan'); };
const open = (d, id) => { d.show({ scenario: id, check: null }); scrollTo({ top: 0 }); };

const Moves = (d, s) => (s.snap.res.items.length ? h('ol', { class: 'fo-mv is-plain' }, s.snap.res.items.map((z, i) => h('li', { class: z.ok ? null : 'is-off' }, h('div', null, h('b', null, s.txt?.[i]?.[0] ?? (z.m.k === 'trade' ? moveWords(d, z.m) : d.nameOf(z.m.id, z.m.n))), h(z.m.k === 'trade' ? 'small' : 'span', null, s.txt?.[i]?.[1] ?? (z.m.k === 'trade' ? tradeWords(d, z.m) : moveWords(d, z.m))), z.ok ? null : h('small', { class: 'fo-warn' }, `Not counted. ${z.why}`)),
  h('div', { class: 'fo-mv-a' }, z.ok ? [h('b', null, changeWords(z.d[1])), small(String(d.next))] : small('No effect'))))) : h('p', { class: 'muted' }, 'No moves.'));
const FOUND = { window: 'Deadlines', roster: 'Rosters and picks', price: 'Prices and charges', rule: 'Rules and limits' };
function Checked(d, s, c, all) {
  const r = s.snap.res, whole = !missingParts({ moves: s.snap.moves, res: c.res }, ['res']).length, line = (label, of) => { const a = of(r), b = of(c.res), same = JSON.stringify(a) === JSON.stringify(b); return [label, cell(a), cell(b), same ? small('Same') : known(a) && known(b) ? h('b', null, signedWords(b - a)) : small('Not exact')]; };
  return h('div', { class: 'fo-checked' }, H('Checked against today', Tag(at(c.at))), all.length > 1 ? select('fo-check', 'Earlier checks', all.map((k) => [k.id, at(k.at)]), c.id, (v) => d.show({ check: v }), { hidden: false }) : null,
    c.found.length ? Object.entries(FOUND).map(([t, label]) => { const list = c.found.filter((f) => f.t === t); return list.length ? [h('h4', null, label), h('ul', null, list.map((f) => h('li', null, f.x)))] : null; }) : h('p', null, `Nothing ${c.gaps?.length ? 'else ' : ''}it rests on has changed.`), c.gaps?.length ? [h('h4', null, 'Not compared'), h('ul', null, c.gaps.map((t) => h('li', null, t)))] : null,
    whole ? [H('Then and at the check'), table('Then and at the check', [['', 'l'], 'When saved', 'At the check', 'Difference'], [line(`${d.team.season} room`, (z) => z.room[0]), line(`${d.next} room before rookies`, (z) => z.room[1]), line(`${d.next} room after rookies`, (z) => z.after[1]), line(`${d.next + 1} room after rookies`, (z) => z.after[2]), line(`${d.next + 2} room after rookies`, (z) => z.after[3]), line(`New penalties in ${d.next}`, (z) => z.pen[1]),
      ['Moves that count', ...[r, c.res].map((z) => `${z.items.filter((m) => m.ok).length} of ${z.items.length}`), '']])] : h('p', { class: 'fo-warn' }, 'What it came to at this check wasn’t kept. Check it again to see today’s numbers.'),
    h('p', { class: 'fo-row' }, button('Start a live plan from it', () => relive(d, s)), small('The saved scenario stays as it is.')));
}
/** A scenario with a part missing: what is gone, what is left, and nothing worked out from a gap. */
function Damaged(d, s, gone) {
  const usable = ['moves', 'pk', 'buys', 'cap'].every((k) => !missingParts({ ...s.snap }, [k]).length), kept = Array.isArray(s.txt) ? s.txt.filter(Array.isArray) : [];
  return [h('div', { class: 'fo-row fo-planbar' }, button('All scenarios', () => open(d, null)), h('span', { class: 'fo-gap' }), usable ? button('Start a live plan from it', () => relive(d, s)) : null, Delete(d, s)),
    H(s.n ?? 'Not named', Tag('Part of it is missing', 'is-off')), h('p', null, `${savedOn(s)}.`),
    h('div', { class: 'fo-check is-bad' }, h('b', null, 'This scenario can’t be compared with today'), h('p', null, 'Part of what this browser kept is missing or damaged, so no numbers are shown for it:'), h('ul', null, gone.map((t) => h('li', null, t)))),
    kept.length ? [H('Moves it had'), h('ol', { class: 'fo-mv is-plain' }, kept.map((t) => h('li', null, h('div', null, h('b', null, String(t[0] ?? '')), h('span', null, String(t[1] ?? ''))))))] : null];
}
const Delete = (d, s) => button('Delete', () => { d.view.scenario = null; d.change(() => d.book.forget(s.id), `${quoted(s.n)} deleted. Undo brings it back.`); });
function One(d, s) {
  const gone = missingParts(s.snap); if (gone.length) return Damaged(d, s, gone);
  const r = s.snap.res, checks = d.book.checksOf(s.id), c = checks.find((k) => k.id === d.view.check) ?? checks[0], fact = (a, b) => h('tr', null, h('th', { scope: 'row', class: 'l' }, a), h('td', { class: 'l wrap' }, b));
  const problems = [...r.stop, ...r.warn], limits = d.Y.slice(1).map((y, i) => `${y}: ${usd(r.caps[i + 1])}${s.snap.cap[y] !== undefined ? ' (your guess)' : i ? ' (assumed)' : ''}`);
  return [h('div', { class: 'fo-row fo-planbar' }, button('All scenarios', () => open(d, null)), h('span', { class: 'fo-gap' }), button('Check against today', () => check(d, s), { variant: 'pri' }), button('Start a live plan from it', () => relive(d, s)), Delete(d, s)),
    H(s.n ?? 'Not named', Tag('Saved, never changes', 'is-kept')), h('p', null, `${savedOn(s)}.`),
    h('div', { class: 'fo-split' }, h('div', null, H('Moves, at the prices then'), Moves(d, s), problems.length ? h('div', { class: `fo-check${r.stop.length ? ' is-bad' : ''}` }, h('b', null, 'Problems then'), h('ul', null, problems.map((t) => h('li', null, t)))) : null),
      h('div', null, H('Results then'), seasonTable(d, 'What it came to when it was saved', [['Cap limit', r.caps], ['New penalties', [null, r.pen[1], null, null]], [h('b', null, 'Room before rookies'), r.room, 'fo-total'], ['Rookies', [null, r.rook, r.rook, r.rook]], ...(r.buy[1] ? [['Auction spending planned', [null, ...r.buy.slice(1).map((v) => v || null)]]] : []), [h('b', null, 'Room after all that'), [null, ...r.after.slice(1)], 'fo-total']], 'Season'),
        h('details', { class: 'fo-how', open: true }, h('summary', null, 'What it assumed'), h('table', { class: 'fo-t' }, h('caption', { class: 'sr-only' }, 'What it assumed'), h('tbody', null, fact('League records as of', Number.isFinite(s.snap.data) ? at(s.snap.data) : 'Not recorded'), fact('Rules', s.snap.rules ?? 'Not recorded'), fact('Cap limits', limits.map((t) => h('span', { class: 'gd-block' }, t))),
          fact(`Charged to ${d.next} already`, s.snap.booked == null ? 'Not known' : words(s.snap.booked)), fact('Roster', plural(Object.keys(s.snap.team).length, 'player')), fact('Draft picks', (Array.isArray(s.pk) ? s.pk : []).map((t) => h('span', { class: 'gd-block' }, t)))))))), c ? Checked(d, s, c, checks) : null];
}
export function Saved(d) {
  const s = d.book.saved.find((z) => z.id === d.view.scenario); if (s) return One(d, s);
  return [h('div', { class: 'fo-row fo-planbar' }, button(`Save ${quoted(d.book.plan.n)} as a scenario`, () => { d.show({ saving: true }); $('#fo-scenario-name')?.focus(); }, { variant: 'pri', disabled: d.view.saving, fk: 'fo-save-scenario' })), SaveAs(d), Lost(d), h('p', { class: 'muted' }, 'A scenario keeps its moves, prices, date and results exactly as they were. Checking it against today never changes it.'),
    d.book.saved.length ? h('ul', { class: 'fo-saved' }, d.book.saved.map((z) => { const c = d.book.checksOf(z.id)[0], hurt = missingParts(z.snap).length > 0; return h('li', null, h('div', null, h('button', { type: 'button', class: 'fo-nm', on: { click: () => open(d, z.id) } }, z.n ?? 'Not named'), small(savedOn(z))), hurt ? h('div', null, h('small', { class: 'fo-warn' }, 'Part of it is missing')) : h('div', null, h('b', null, words(z.snap.res.room[1])), small(`${d.next} room then`)),
      h('div', null, c ? [Tag(`Checked ${dayOf(c.at)}`), small(c.found.length ? `${plural(c.found.length, 'change')} found` : 'Nothing had changed')] : Tag(hurt ? 'Can’t be checked' : 'Not checked since')), hurt ? button('See what’s missing', () => open(d, z.id), { name: `See what’s missing: ${z.n ?? 'Not named'}` }) : button('Check against today', () => check(d, z), { name: `Check against today: ${z.n}` })); })) : h('p', null, 'No saved scenarios yet.')];
}

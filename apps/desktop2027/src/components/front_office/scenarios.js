// Saved versions: a scenario as it was on the day it was saved, its prices, rules and results, never worked out again. It is not a current plan, and says so.
// Opening one compares it with today. Only from that comparison can its moves go back into a plan, and one that can't be compared can't. "Check against
// today" keeps the comparison with its date. None of it ever changes the scenario.

import { h, $ } from '../../lib/dom.js';
import { MOST_SCENARIOS, moveKey, unusedName } from '../../data/plans.js';
import { missingParts, planStatus, seasonOf } from '../../data/planner.js';
import { officeTeam } from '../../data/cap_team.js';
import { plural } from '../../format/index.js';
import { H, Tag, button, select, small, say, words, known, usd, at, table, midway, moveWords, tradeWords, pickWords, changeWords, signedWords, planHref, goTo, openDesk, savedView, savedOn as savedAt } from './desk.js';
import { cell, seasonTable } from './plan_page.js';
import { planName } from './plan_panel.js';

const dayOf = (ms) => at(ms).split(', ').slice(0, 2).join(', '), quoted = (n) => `“${n ?? 'Not named'}”`, savedOn = (s) => `${savedAt(s)}${s.from ? `, from ${quoted(s.from)}` : ''}`;
/** The one line that asks for a name, on My plan and on Saved scenarios. */
export function SaveAs(d) {
  if (!d.view.saving) return null;
  const input = h('input', { class: 'field', id: 'fo-scenario-name', maxlength: 48, value: `${planName(d, d.book.plan)}, ${dayOf(d.now)}`, on: { keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } } } }), close = () => { d.show({ saving: false }); $('[data-fk="fo-save-scenario"]')?.focus(); };
  const go = () => {
    if (d.book.saved.length >= MOST_SCENARIOS) return say(`${MOST_SCENARIOS} saved versions is the most. Delete one first.`);
    const plan = d.book.plan, snap = d.E.capture(d.counted(plan), { now: d.now }), name = input.value.trim(); d.view.saving = false;
    // the words are kept too, so the scenario still reads right after a player leaves the league data
    const txt = snap.res.items.map((z) => (z.m.k === 'trade' ? [moveWords(d, z.m), tradeWords(d, z.m)] : [d.nameOf(z.m.id, z.m.n), moveWords(d, z.m)]));
    d.change(() => d.book.keep(name, { snap, txt, pk: snap.res.picks.map((p) => `Round ${p.r}: ${words(p.count)}`), at: d.now }), `Saved ${quoted(name || plan.n)}. It will never change. ${quoted(plan.n)} stays as it is, open to change.`);
  };
  return h('div', { class: 'fo-row fo-planbar' }, h('label', { class: 'fo-inline' }, 'Name this version ', input), button('Save it', go, { variant: 'pri' }), button('Cancel', close));
}
/** The scenario against the league as it stands at this moment, worked out again each time. res is null when it can't be compared. */
const today = (d, s) => { const now = openDesk(d.snapshot, officeTeam(d.snapshot, d.me)); return now.E.recheck(s.snap, { now: now.now }); };
const cannot = (c) => (c.past === undefined ? `It can’t be compared with today. Missing or damaged: ${c.gaps.join('; ')}.` : c.gaps.join(' '));
const check = (d, s) => { const found = today(d, s), n = found.found.length; let id = null;
  if (!found.res) { open(d, s.id); return say(`${quoted(s.n)}: ${cannot(found)}`); }
  const part = found.gaps.length ? ` ${found.gaps.join(' ')}` : '';
  d.change(() => { id = d.book.check(s.id, found); }, (n ? `${plural(n, 'change')} found. The saved version is as it was.` : `Nothing ${part ? 'else ' : ''}has changed since it was saved.`) + part); d.show({ scenario: s.id, check: id }); $('.fo-checked')?.scrollIntoView({ block: 'start' }); };
/** What the plan just started doesn't have that the scenario did, or has differently, in words. */
function leftOut(d, s) {
  const { plan } = d.book, snap = s.snap, left = plan.moves.map(moveKey), differ = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const moves = snap.moves.filter((m) => { const i = left.indexOf(moveKey(m)); if (i >= 0) left.splice(i, 1); return i < 0; });
  return [...moves.map((m) => (m.k === 'trade' ? midway(moveWords(d, m)) : `${d.nameOf(m.id, m.n)}, ${midway(moveWords(d, m))}`)), ...Object.keys(snap.cap).filter((y) => differ(snap.cap[y], plan.cap[y])).map((y) => `the ${y} cap limit you assumed`),
    ...Object.keys(snap.pk).filter((k) => differ(snap.pk[k], plan.pk[k])).map((k) => `the choice for the ${pickWords(d, k)} pick`), ...(snap.buys.length > plan.buys.length ? [plural(snap.buys.length - plan.buys.length, 'planned auction buy')] : [])];
}
/** Its moves in a new plan at today's prices. Compared once more first: shown is the comparison the owner is looking at, and nothing is copied on an older one. */
let starting = null;   // the scenario being started, until the page has moved on: a second press makes no second plan
const relive = (d, s, shown) => {
  if (starting === s.id) return;
  const c = today(d, s), facts = (k) => JSON.stringify([k.found, k.gaps, k.res]);
  if (!c.res) return say(`${quoted(s.n)} wasn’t copied. ${cannot(c)}`);
  if (facts(c) !== facts(shown)) { d.draw(); return say('Something changed just now, so nothing was copied. Look at what is different first.'); }
  if (d.book.plans.length >= d.book.most) return say('Eight scenarios is the most. Delete one first.');
  starting = s.id; addEventListener('hashchange', () => { starting = null; }, { once: true });
  d.change(() => d.book.add({ moves: s.snap.moves.map(({ was, ...m }) => m), pk: s.snap.pk, buys: s.snap.buys, cap: s.snap.cap }, unusedName(d.book.plans, `${s.n.slice(0, 31)}, updated`)), () => { const now = d.statusOf(d.book.plan), out = leftOut(d, s); return `${out.length ? `A new scenario at today’s prices, without everything that was saved. Left out: ${out.join('; ')}.` : 'A new scenario with the same moves, at today’s prices.'}${c.found.length ? ` ${plural(c.found.length, 'thing')} changed since it was saved.` : ''}${now ? ` Now: ${midway(now.text)}.` : ''}`; });
  goTo(planHref('plan'));
};
const open = (d, id) => { d.show({ scenario: id, check: null }); scrollTo({ top: 0 }); };

const Moves = (d, s) => (s.snap.res.items.length ? h('ol', { class: 'fo-mv is-plain' }, s.snap.res.items.map((z, i) => h('li', { class: z.ok ? null : 'is-off' }, h('div', null, h('b', null, s.txt?.[i]?.[0] ?? (z.m.k === 'trade' ? moveWords(d, z.m) : d.nameOf(z.m.id, z.m.n))), h(z.m.k === 'trade' ? 'small' : 'span', null, s.txt?.[i]?.[1] ?? (z.m.k === 'trade' ? tradeWords(d, z.m) : moveWords(d, z.m))), z.ok ? null : h('small', { class: 'fo-warn' }, `Not counted. ${z.why}`)),
  h('div', { class: 'fo-mv-a' }, z.ok ? [h('b', null, changeWords(z.d[1])), small(String(d.next))] : small('No effect'))))) : h('p', { class: 'muted' }, 'No moves.'));
const THEN = { stop: 'Broke a rule then', unknown: 'Part of it wasn’t known then', asks: 'A rule wasn’t settled then', check: 'Had something to check then' };
/** What was wrong or not known on the day it was saved, in a few words, or null. */
const thenWords = (r) => { const s = planStatus(r); return s && (THEN[s.key] ?? `${s.text} then`); };
const bullets = (l) => h('ul', null, l.map((t) => h('li', null, t)));
/** The scenario against today, and the only way back into a plan. listed: the same comparison is written out further down. */
function Today(d, s, listed) {
  const c = today(d, s), n = c.found.length, title = h('b', null, 'Against today');
  if (!c.res) return h('div', { class: 'fo-check is-bad' }, title, h('p', null, cannot(c)), h('p', null, 'So its moves can’t go into a scenario.'));
  const status = planStatus(c.res), out = c.res.items.filter((i) => !i.ok).map((i) => `${i.m.k === 'trade' ? moveWords(d, i.m) : `${d.nameOf(i.m.id, i.m.n)}, ${midway(moveWords(d, i.m))}`}: not counted. ${i.why}`), wrong = [...c.res.stop, ...out, ...(c.res.unknown ?? []), ...c.res.warn, ...c.res.asks];
  return h('div', { class: `fo-check${c.res.stop.length || out.length ? ' is-bad' : ''}` }, title,
    h('p', null, n ? `${plural(n, 'thing')} ${n === 1 ? 'has' : 'have'} changed since it was saved${listed ? ', listed below' : ''}.` : 'Nothing it rests on has changed since it was saved.', ` The same moves leave ${midway(words(c.res.room[1]))} room in ${d.next} today.`),
    n && !listed ? h('details', { open: n < 5 || null }, h('summary', null, 'What changed'), bullets(c.found.map((f) => f.x))) : null, c.gaps.length && !listed ? bullets(c.gaps) : null,
    status ? (wrong.length ? h('details', { open: wrong.length < 5 || null }, h('summary', null, `As a scenario today: ${midway(status.text)}`), bullets(wrong)) : h('p', null, `As a scenario today: ${midway(status.text)}.`)) : null, c.res.info?.length ? [h('p', null, 'For information, as a scenario today:'), bullets(c.res.info)] : null,
    h('p', { class: 'fo-row' }, button('Start a scenario from it', () => relive(d, s, c)), small('A new scenario at today’s prices. The saved version stays as it is.')));
}
const FOUND = { window: 'Deadlines', roster: 'Rosters and picks', price: 'Prices and charges', rule: 'Rules and limits' };
function Checked(d, s, c, all) {
  const r = s.snap.res, whole = !missingParts({ moves: s.snap.moves, res: c.res }, ['res']).length, line = (label, of) => { const a = of(r), b = of(c.res), same = JSON.stringify(a) === JSON.stringify(b); return [label, cell(a), cell(b), same ? small('Same') : known(a) && known(b) ? h('b', null, signedWords(b - a)) : small('Not exact')]; };
  return h('div', { class: 'fo-checked' }, H('Checked against today', Tag(at(c.at))), all.length > 1 ? select('fo-check', 'Earlier checks', all.map((k) => [k.id, at(k.at)]), c.id, (v) => d.show({ check: v }), { hidden: false }) : null,
    c.found.length ? Object.entries(FOUND).map(([t, label]) => { const list = c.found.filter((f) => f.t === t); return list.length ? [h('h4', null, label), h('ul', null, list.map((f) => h('li', null, f.x)))] : null; }) : h('p', null, `Nothing ${c.gaps?.length ? 'else ' : ''}it rests on has changed.`), c.gaps?.length ? [h('h4', null, 'Not compared'), h('ul', null, c.gaps.map((t) => h('li', null, t)))] : null,
    whole ? [H('Then and at the check'), table('Then and at the check', [['', 'l'], 'When saved', 'At the check', 'Difference'], [d.E.cur ? null : line(`${d.season} room`, (z) => z.room[0]), line(`${d.next} room before rookies`, (z) => z.room[1]), line(`${d.next} room after rookies`, (z) => z.after[1]), line(`${d.next + 1} room after rookies`, (z) => z.after[2]), line(`${d.next + 2} room after rookies`, (z) => z.after[3]), line(`New penalties in ${d.next}`, (z) => z.pen[1]),
      ['Moves that count', ...[r, c.res].map((z) => `${z.items.filter((m) => m.ok).length} of ${z.items.length}`), '']], { cls: 'fo-then' })] : h('p', { class: 'fo-warn' }, 'What it came to at this check wasn’t kept. Check it again to see today’s numbers.'),
    whole && (c.res.stop.length || c.res.warn.length) ? [h('h4', null, 'Problems at the check'), bullets([...c.res.stop, ...c.res.warn])] : null, whole && c.res.info?.length ? [h('h4', null, 'For information'), bullets(c.res.info)] : null, h('p', { class: 'muted' }, 'What it came to on the day of the check. The comparison with today is at the top.'));
}
/** A scenario with a part missing: what is gone, what is left, and nothing worked out from a gap. */
function Damaged(d, s, gone) {
  const kept = Array.isArray(s.txt) ? s.txt.filter(Array.isArray) : [];
  return [h('div', { class: 'fo-row fo-planbar' }, button('All saved versions', () => open(d, null)), h('span', { class: 'fo-gap' }), Delete(d, s)),
    H(s.n ?? 'Not named', Tag('Part of it is missing', 'is-off')), h('p', null, `${savedOn(s)}. Not a current scenario.`),
    h('div', { class: 'fo-check is-bad' }, h('b', null, 'This version can’t be compared with today'), h('p', null, 'Part of what this browser kept is missing or damaged, so no numbers are shown for it:'), h('ul', null, gone.map((t) => h('li', null, t))), h('p', null, 'So its moves can’t go into a scenario.')),
    kept.length ? [H('Moves it had'), h('ol', { class: 'fo-mv is-plain' }, kept.map((t) => h('li', null, h('div', null, h('b', null, String(t[0] ?? '')), h('span', null, String(t[1] ?? ''))))))] : null];
}
const Delete = (d, s) => button('Delete', () => { d.view.scenario = null; d.change(() => d.book.forget(s.id), `${quoted(s.n)} deleted. Undo brings it back.`); });
function One(desk, s) {
  const gone = missingParts(s.snap); if (gone.length) return Damaged(desk, s, gone);
  const d = savedView(desk, s), then = thenWords(s.snap.res);   // the saved numbers, in the season and at the prices they were saved with
  const r = s.snap.res, checks = d.book.checksOf(s.id), c = checks.find((k) => k.id === d.view.check) ?? checks[0], fact = (a, b) => h('tr', null, h('th', { scope: 'row', class: 'l' }, a), h('td', { class: 'l wrap' }, b));
  const problems = [...r.stop, ...r.warn], limits = d.Y.slice(1).map((y, i) => `${y}: ${usd(r.caps[i + 1])}${s.snap.cap[y] !== undefined ? ' (your guess)' : i ? ' (assumed)' : ''}`);
  return [h('div', { class: 'fo-row fo-planbar' }, button('All saved versions', () => open(d, null)), h('span', { class: 'fo-gap' }), d.season === d.E.base ? button('Check against today', () => check(desk, s), { variant: 'pri' }) : null, Delete(desk, s)),
    H(s.n ?? 'Not named', Tag('Saved, never changes', 'is-kept')), h('p', null, `${savedOn(s)}${d.season === d.E.base ? '' : `, for the ${d.next} season`}. Not a current scenario: every number below is from the day it was saved.${then ? ` ${then}.` : ''}`), Today(desk, s, c?.at === desk.now),
    h('div', { class: 'fo-split' }, h('div', null, H('Moves, at the prices then'), Moves(d, s), problems.length ? h('div', { class: `fo-check${r.stop.length ? ' is-bad' : ''}` }, h('b', null, 'Problems then'), h('ul', null, problems.map((t) => h('li', null, t)))) : null, r.asks?.length ? h('div', { class: 'fo-check is-ask' }, h('b', null, 'Rules not settled then'), bullets(r.asks)) : null, r.info?.length ? h('div', { class: 'fo-check is-info' }, h('b', null, 'For information then'), bullets(r.info)) : null),
      h('div', null, H('Results then'), s.snap.moves?.some((m) => m.k === 'tag') ? h('p', { class: 'muted fo-est' }, 'The tag price was an estimate that day, so these totals were too.') : null, seasonTable(d, 'What it came to when it was saved', [['Cap limit', r.caps], ['New penalties', [null, r.pen[1], null, null]], [h('b', null, 'Room before rookies'), r.room, 'fo-total'], ['Rookies', [null, r.rook, r.rook, r.rook]], ...(r.buy[1] ? [['Auction spending planned', [null, ...r.buy.slice(1).map((v) => v || null)]]] : []), [h('b', null, 'Room after all that'), [null, ...r.after.slice(1)], 'fo-total']], 'Season'),
        h('details', { class: 'fo-how', open: true }, h('summary', null, 'What it assumed'), h('table', { class: 'fo-t' }, h('caption', { class: 'sr-only' }, 'What it assumed'), h('tbody', null, fact('League records as of', Number.isFinite(s.snap.data) ? at(s.snap.data) : 'Not recorded'), fact('Rules', s.snap.rules ?? 'Not recorded'), fact('Cap limits', limits.map((t) => h('span', { class: 'gd-block' }, t))),
          fact(`Charged to ${d.next} already`, s.snap.booked == null ? 'Not known' : words(s.snap.booked)), fact('Roster', plural(Object.keys(s.snap.team).length, 'player')), fact('Draft picks', (Array.isArray(s.pk) ? s.pk : []).map((t) => h('span', { class: 'gd-block' }, t)))))))), c ? Checked(d, s, c, checks) : null];
}
export function Saved(d) {
  const s = d.book.saved.find((z) => z.id === d.view.scenario); if (s) return One(d, s);
  return [h('div', { class: 'fo-row fo-planbar' }, button(`Save a version of ${quoted(planName(d, d.book.plan))}`, () => { d.show({ saving: true }); $('#fo-scenario-name')?.focus(); }, { variant: 'pri', disabled: d.view.saving, fk: 'fo-save-scenario' })), d.view.managing ? null : SaveAs(d), h('p', { class: 'muted' }, 'A saved version keeps its moves, prices, date and results exactly as they were, so it isn’t a current scenario. Checking it against today never changes it.'),
    d.book.saved.length ? h('ul', { class: 'fo-saved' }, d.book.saved.map((z) => { const c = d.book.checksOf(z.id)[0], hurt = missingParts(z.snap).length > 0, past = !hurt && seasonOf(z.snap) !== d.E.base, then = hurt ? null : thenWords(z.snap.res); return h('li', null, h('div', null, h('button', { type: 'button', class: 'fo-nm', on: { click: () => open(d, z.id) } }, z.n ?? 'Not named'), small(`${savedOn(z)}. Not a current scenario.`)), hurt ? h('div', null, h('small', { class: 'fo-warn' }, 'Part of it is missing')) : h('div', null, h('b', null, words(z.snap.res.room[1])), small(`${savedView(d, z).next} room then`), then ? h('small', { class: 'fo-warn' }, then) : null),
      h('div', null, c ? [Tag(`Checked ${dayOf(c.at)}`), small(c.found.length ? `${plural(c.found.length, 'change')} found` : 'Nothing had changed')] : Tag(hurt || past ? 'Can’t be checked' : 'Not checked since')), past ? button('Open', () => open(d, z.id), { name: `Open: ${z.n ?? 'Not named'}` }) : hurt ? button('See what’s missing', () => open(d, z.id), { name: `See what’s missing: ${z.n ?? 'Not named'}` }) : button('Check against today', () => check(d, z), { name: `Check against today: ${z.n}` })); })) : h('p', null, 'No saved versions yet.')];
}

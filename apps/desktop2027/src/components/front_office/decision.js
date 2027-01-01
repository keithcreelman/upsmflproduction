// One player's contract choices, the same everywhere: on Decisions & Cap Plan, from a roster row and on the player's own page. Each choice can be put in a private plan or
// executed, and neither needs the other. The choices sit side by side with what each one does to the contract, the cap, the penalty and the limits.
// Every figure is data/planner.js and every rule about today is data/cap_team.js. Execute goes through startAction, which checks again and asks before anything is sent.
import { h } from '../../lib/dom.js';
import { LEAGUE } from '../../data/league_now.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { officeTeam, openingNote } from '../../data/cap_team.js';
import { firstLeast, day } from '../../data/planner.js';
import { kindOpen } from '../../data/cap_season.js';
import { tagHold } from '../../data/tag_holds.js';
import { priceReasons } from '../../data/tag_plan.js';
import { pending, onPending, waitWords } from '../../live/pending.js';
import { keepPlace } from '../../lib/keep_place.js';
import { canStart, startAction, actionNote, askLeague, liveRead, TagNote } from '../kit/act.js';
import { openDialog } from '../dialog/dialog.js';
import { whose } from '../../core/whose.js';
import { waysOf, whenOf } from './intent.js';
import { actionsOf, stageOf } from './action_states.js';
import { ActionTag, actionKey } from './action_tag.js';
import { EffectLines, EffectSeasons, effectOf } from './effect.js';
import { topTwelveWeeks, startableWeeks } from '../../data/starter_level.js';
import { openPlayerProfile } from '../player/profile.js';
import { starts, splitStart, restructureStart } from './starts.js';
import { notMine } from './plan_panel.js';
import { expiring } from '../../data/expiring.js';
import { LIVE_WORDS } from '../kit/kit.js';
import { cutStop } from '../../data/cut_window.js';
import { endingOf, openDesk, table, button, small, usd, known, at, leftWords, moveWords, changeWords, Tag, words, brief } from './desk.js';
import { halfUpText } from '../../data/half_up.js';
import { moveKey } from '../../data/plans.js';

const DOES = { mym: ['mym'], ext: ['extend', 'extendLater'], tag: ['tag'], rs: ['restructure'], opt: ['option'], cut: ['cut'], up: ['callup'] };
const SENDS = { mym: 'mym', ext: 'extension', tag: 'tag', rs: 'restructure', opt: 'rookie_option', cut: 'roster_move', up: 'roster_move' };
const NAMES = { mym: (m) => `MYM, ${m.years} years`, ext: (m) => `Extend ${m.years} ${m.years === 1 ? 'year' : 'years'}`, tag: () => 'Franchise tag', rs: () => 'Restructure', opt: () => 'Rookie option', up: () => 'Move up from taxi', cut: (m) => (m.at === 'end' ? 'Cut after the season' : 'Cut now') };
/** The address and the word a kind of choice is filtered by. */
export const KINDS = Object.freeze([['mym', 'MYM', ['mym']], ['extend', 'Extension', ['ext']], ['tags', 'Tag', ['tag']], ['restructure', 'Restructure', ['rs']], ['rookie-options', 'Rookie option', ['opt']], ['cut', 'Cut', ['cut']]]);
const later = (r, k) => r.actions.find((a) => DOES[k].includes(a.key));
const yearsNow = (d, id, before) => (before.length ? d.withMoves(before, { pk: {}, buys: [], cap: {} }).state.get(id)?.y : null) ?? d.terms(id).y;
/** A move of the plan that is on record already: his contract has it, so nothing waits for it. */
const finished = (d, m) => d.x.items.some((z) => z.done && moveKey(z.m) === moveKey(m));
/** Every choice for one contract: [{ key, k, kind, name, note, move, ok, why, on, cut, before, act, stage, when }]. One the rules don't allow today keeps its reason. */
export function optionsOf(d, r) {
  const acts = actionsOf(d, r);
  return waysOf(d, r.id).map((w) => {
    const k = w.move?.k ?? 'rs', before = k === 'rs' ? d.movesOf(r.id).filter((m) => ['ext', 'mym'].includes(m.k) && !finished(d, m)) : [], own = d.movesOf(r.id).find((m) => m.k === k), move = k === 'rs' ? own ?? { id: r.id, k: 'rs', to: yearsNow(d, r.id, before).slice(1) } : w.split && own?.first != null ? own : w.move;
    // money can only move when some year is above the $1,000 every year must keep
    const stuck = k !== 'rs' ? '' : move.to.length < 2 ? `It takes at least two years left in ${d.next}.` : move.to.every((v) => typeof v === 'number') && move.to.reduce((a, b) => a + b, 0) <= 1000 * move.to.length ? `Every year is already ${usd(1000)}, the least a year can be, so no money can move.` : '';
    const act = acts.find((a) => a.k === (k === 'ext' ? 'extend' : k) || (k === 'ext' && a.k === 'ext')) ?? null, rule = later(r, k);
    return { key: `${k}${w.move?.years ?? ''}${w.move?.at ?? ''}`, k, kind: actionKey(k), name: NAMES[k](move), note: w.edit === 'rs' ? '' : w.note, move, ok: w.ok && !stuck, why: stuck || (w.r?.why ?? ''), on: !!w.on, cut: !!w.out, split: !!w.split, before, act, rule, stage: act ? stageOf(act) ?? 'open' : rule?.state === 'later' || (k === 'rs' && kindOpen(d.team.off, 'restructure') !== true) ? 'can' : 'open', when: w.r ? whenOf(d, w) : '' };
  });
}
/** What isn't settled and holds back this move for this player: the same rule as the send itself (live/pending.js). */
export const pendingFor = (d, id, action, move = null) => pending.inTheWay(d.me, { action, move, touch: [id] });
/** What Execute would start for a choice as it stands: { id, args, estimate }, or { why } it can't be done today. */
export function executeOf(d, r, o, move = o.move) {
  const { team } = d, a = o.rule, wait = pendingFor(d, r.id, SENDS[o.k], o.k === 'cut' ? 'drop' : null);
  if (r.franchiseId !== d.me || notMine(d)) return { why: 'Only this team’s owner can do this.' };
  if (wait) return { why: `“${wait.title}” is pending. MFL has to show how it ended first.` };
  if (!o.ok) return { why: o.why };
  const over = d.team.rows.some((r) => r.seasonOver);
  if (o.k === 'cut' && move.at === 'end' && d.E.cur) return { why: cutStop(over) ?? 'Contracts have rolled over, so this needs a new choice. Take it out of the plan, or use Cut now.' };
  if (o.k === 'cut' && move.at === 'end') return { why: cutStop(over) ?? `This opens when contracts roll over to ${d.next}. To cut today, use Cut now.` };
  if (o.before.length) return { why: `The ${o.before.some((m) => m.k === 'mym') ? 'MYM' : 'extension'} in your plan has to be completed first.` };
  if (!a) return { why: 'This can’t be done today.' };
  if (a.state === 'closed') return { why: a.detail };
  if (a.state !== 'now') return { why: notYet(d, o, a) };
  if (o.k === 'rs') return restructureStart(r, team.off.season, move.to) ?? { why: 'Change a year first.' };
  if (move.first != null) return splitStart(r, a, team.season, move.first) ?? { why: 'These years aren’t allowed.' };
  const list = starts(r, a, team.season), one = list.find((s) => move.years === undefined || s.args.years === move.years);
  return one ?? { why: 'The price isn’t known, so this can’t be sent.' };
}
/** When a choice that isn't open can be done. */
function notYet(d, o, a) {
  const s = o.act; if (s?.st === 'soon') return `Opens ${at(s.from)}.`; if (s?.st === 'off' || (a.key === 'extendLater' && d.team.off.open)) return d.team.off.open ? openingNote(d.team.off) : openingNote(d.team.off).replace(/ Each kind.*$/, ''); if (o.k === 'opt') return `Not open yet. Decided ${a.when}.`;
  if (a.key === 'extendLater') return `Opens in ${d.next}, the last contract year.`; return `Not open yet${a.when ? `: ${a.when}` : ''}.`;
}
/** Until when it can be done, in one line. */
function closes(d, o) { const s = o.act; return s?.st === 'open' && s.to ? `Closes ${s.day ? day(s.day) : at(s.to)}, ${leftWords(s.to, d.now)}` : s?.st === 'soon' ? `Opens ${at(s.from)}, closes ${s.day ? day(s.day) : at(s.to)}` : s?.st === 'off' && s.day ? `By ${day(s.day)}` : o.when ? `${o.when[0].toUpperCase()}${o.when.slice(1)}` : null; }

// ---------- the choices in a row ----------
const SETS = { mym: 'MYM', ext: 'Extend', tag: 'Tag', rs: 'Restructure', opt: 'Rookie option', up: 'Move up' };
const short = (note) => note.replace(' a year', '').replace(/,000\b/g, 'K').replace(/^about /, 'est. ').replace('price not known', 'no price');
/** When this kind of choice can be done, in a word or two under its name. */
const setWhen = (d, o) => { const s = o.act; return o.stage === 'can' ? (o.k === 'opt' ? 'not yet' : 'offseason') : s?.st === 'next' ? `in ${d.next}` : s?.st === 'soon' ? `opens ${brief(s.from, d.now)}` : s?.st === 'open' && s.to ? `to ${brief(s.to, d.now)}` : 'open now'; };
/** One joined set for each kind of choice, solid while it is open and dashed until it opens. kinds: the planner's words for the kinds to show, or null for all.
 *  open(key, node): shows that choice. popup: it opens in a window of its own, so nothing on the page is marked as open. */
export function Chips(d, r, { options = optionsOf(d, r), kinds = null, sel = null, open, popup = false }) {
  const can = options.filter((o) => (o.ok || o.on) && (!kinds || kinds.includes(o.k))), cut = can.find((o) => o.cut && o.on) ?? can.find((o) => o.cut), sets = [...new Set(can.filter((o) => !o.cut).map((o) => o.k))].map((k) => can.filter((o) => o.k === k)), wait = pending.about(d.me, r.id);
  if (!can.length) return null;
  const press = (o, cls, inside) => h('button', { type: 'button', class: `${cls}${o.on ? ' is-on' : ''}`, ...(popup ? { 'aria-haspopup': 'dialog' } : { 'aria-expanded': String(sel === o.key || (o.cut && !!sel?.startsWith('cut'))), 'aria-controls': `dc-${r.id}` }), 'aria-label': `${o.name}, ${r.name}${o.note ? `, ${o.note}` : ''}${o.on ? ', in this plan' : ''}`, 'data-fk': `dc-${r.id}-${o.cut ? 'cut' : o.key}`, on: { click: (e) => open(sel === o.key ? null : o.key, e.currentTarget) } }, inside);
  return h('div', { class: 'dc-chips', role: 'group', 'aria-label': `Choices for ${r.name}` }, sets.map((list) => h('div', { class: `dc-set for-${list[0].kind ?? 'none'} at-${list[0].stage}` }, h('span', { class: 'dc-kind' }, h('b', null, SETS[list[0].k]), h('small', null, setWhen(d, list[0]))),
    list.map((o) => press(o, 'dc-chip', [h('b', null, o.move.years ? `${o.move.years} yr` : o.k === 'rs' ? 'Move money' : o.k === 'tag' || o.k === 'opt' ? '1 yr' : 'Now'), h('small', null, o.on ? 'planned' : o.note ? short(o.note) : o.k === 'rs' ? 'same total' : '')])))),
  h('span', { class: 'dc-end' }, wait ? Tag('Pending', 'is-off') : can.some((o) => o.on) ? Tag('Planned', 'is-plan') : null, cut ? press(cut, 'dc-cut', 'Cut') : null));
}

// ---------- the choices side by side ----------
const whole = (v) => { const n = Number(v); return v !== '' && Number.isInteger(n) && n >= 1000 && n % 1000 === 0 ? n : null; };
/** The boxes that move money between years. change(move | null, why) */
function Years(d, r, o, change, state) {
  const split = o.k === 'ext', x = d.terms(r.id), from = split ? [x.e2, x.e2] : yearsNow(d, r.id, o.before).slice(1); if (from.length < 2 || from.some((v) => typeof v !== 'number')) return null;
  const total = from.reduce((a, b) => a + b, 0), first = split ? d.Y[0] + x.y.length : d.next, v = split && o.move.first != null ? [o.move.first, total - o.move.first] : !split && o.move.to?.length === from.length ? o.move.to.slice() : from.slice(), key = `${r.id}-${o.key}`, was = state.typed?.[key], last = h('output', null, usd(v.at(-1)));
  if (was?.length === v.length - 1) v.splice(0, was.length, ...was);   // typed and not in the plan yet: still here after a refresh
  const typed = () => { const some = v.slice(0, -1), bad = some.includes(null); v[v.length - 1] = bad ? null : total - some.reduce((a, b) => a + b, 0); last.textContent = bad ? 'Not known' : usd(v.at(-1)); if (bad) return change(null, `Use whole thousands, ${usd(1000)} or more.`);
    const m = split ? { id: r.id, k: 'ext', years: 2, ...(v[0] === x.e2 ? {} : { first: v[0] }) } : { id: r.id, k: 'rs', to: v.slice() }; change(m, ''); };
  const node = h('div', { class: 'dc-years' }, small(`${usd(total)} in all. ${split ? 'Each year' : 'The first year'} is at least ${usd(firstLeast(total))}.`), h('div', { class: 'fo-row' }, v.map((n, i) => h('label', null, String(first + i), i < v.length - 1 ? h('input', { class: 'field', type: 'number', step: '1000', min: '1000', inputmode: 'numeric', 'data-fk': `dc-${r.id}-${o.key}-y${i}`, value: n ?? '', on: { input: (e) => { v[i] = whole(e.target.value); (state.typed ??= {})[key] = v.slice(0, -1); typed(); } } }) : last))));
  if (was) typed(); return node;
}
/** One choice with its two ways on. alone: the only one in its window, so its figures are by season and the title is the window's. */
function Card(d, r, o, { sel, split, onSplit, noteId, state, alone = false }) {
  const facts = h('div', { class: 'dc-does' }), foot = h('div', { class: 'dc-go' }), why = h('p', { class: 'dc-why', 'aria-live': 'polite' }), name = d.nameOf(r.id), now = o.k === 'rs' ? d.terms(r.id).y.slice(1) : null;
  const settled = () => { delete state.typed?.[`${r.id}-${o.key}`]; };
  const fill = (move, problem = '') => {
    const e = move ? effectOf(d, move, o.before) : null, held = move ? d.holds(move) : false, unchanged = o.k === 'rs' && move && !o.before.length && move.to.join() === now.join(), bad = problem || (e && !e.ok ? e.why : '') || (!e && !problem ? 'His contract isn’t known.' : ''), fits = move && !bad && !held ? d.place(move).r : null, run = bad ? { why: bad } : unchanged ? { why: 'Change a year first.' } : executeOf(d, r, o, move), start = canStart(d.me);
    facts.replaceChildren(...[bad ? null : alone ? EffectSeasons(d, move, o.before, { scenario: withRest(d, move, o) }) : EffectLines(d, move, o.before)].flat().filter(Boolean));
    const plan = held ? button('Remove from plan', () => { settled(); d.toggle(move); }, { pressed: true, fk: `dc-${r.id}-${o.key}-plan`, name: `Remove from “${d.book.plan.n}”: ${o.name}, ${name}` }) : button('Plan', () => { settled(); d.toggle(move); }, { disabled: !!bad || unchanged || (fits && !fits.ok), fk: `dc-${r.id}-${o.key}-plan`, name: `Plan in “${d.book.plan.n}”: ${o.name}, ${name}` });
    const go = button('Execute', (ev) => startAction({ id: run.id, args: run.args, estimate: run.estimate, opener: ev.currentTarget }), { variant: 'pri', disabled: !run.id || !start, fk: `dc-${r.id}-${o.key}-go`, name: `Execute: ${o.name}, ${name}` }); if (run.id && !start) go.setAttribute('aria-describedby', noteId);
    foot.replaceChildren(plan, go);
    why.textContent = [bad || (run.why ? `Execute: ${run.why}` : ''), !bad && fits && !fits.ok ? `Plan: ${fits.why}` : ''].filter(Boolean).join(' ');
    why.hidden = !why.textContent;
  };
  fill(o.move);
  const boxes = o.ok && (o.k === 'rs' || split) ? Years(d, r, o, fill, state) : null, ask = [...(effectOf(d, o.move, o.before)?.item.ask ?? []), o.k === 'tag' && tagHold(r) ? `Awaiting review: ${tagHold(r)}` : null].filter(Boolean), line = o.ok ? closes(d, o) : null;
  return h('article', { class: `dc-card${alone ? ' is-alone' : ''}${o.kind ? ` act-side for-${o.kind}` : ''}${sel ? ' is-sel' : ''}${o.ok ? '' : ' is-off'}`, 'aria-label': `${o.name}, ${name}` }, h('p', { class: 'dc-h' }, o.kind ? ActionTag(o.kind, o.stage, o.name) : h('b', null, o.name), o.on ? Tag('Planned', 'is-plan') : null, alone && line ? small(line) : null), !alone && line ? small(line) : null, boxes, facts,
    o.k === 'tag' && o.ok ? small(`One year. No extension after it, then the ${d.next + 1} auction.`) : null, o.k === 'tag' ? Why(d, r) : null, ask.length ? h('p', { class: 'dc-ask' }, ask.join(' ')) : null, o.split && o.ok ? button(split ? 'Use even years' : 'Split the years…', onSplit, { variant: 'sm', fk: `dc-${r.id}-split` }) : null, why, foot);
}
/** Next season's room once this stands with everything else in the plan, or null when nothing else is in it or it doesn't fit there. */
function withRest(d, move, o) {
  const rest = d.counted(d.book.plan).moves.filter((m) => m.id !== move.id); if (!rest.length) return null; const { next, r } = d.place(move); return r.ok ? { name: d.book.plan.n, room: d.withMoves(next).room[1] } : null;
}
/** How the tag price was reached. After contracts roll over, his row with a price is in last season's copy. */
function Why(d, r) { const words = priceReasons(r.tag ? r : endingOf(d).team.rows.find((x) => x.id === r.id) ?? r); return words ? h('details', { class: 'fo-how', 'data-more': `dc-why-${r.id}` }, h('summary', { 'data-fk': `dc-why-${r.id}` }, 'How this price is set'), h('p', null, words)) : null; }
const narrow = () => innerWidth < 700;
/** Every choice side by side, the pressed one first on a phone with the others folded under it. state: { split } kept by whoever draws this. */
export function Compare(d, r, { options = optionsOf(d, r), sel = null, state = {}, redraw, close = null, folded = narrow() }) {
  const list = [...options.filter((o) => !o.cut), ...options.filter((o) => o.cut)], can = list.filter((o) => o.ok || o.on), no = list.filter((o) => !o.ok && !o.on), on = can.find((o) => o.key === sel) ?? null, noteId = `dc-note-${r.id}`, note = actionNote(d.me);
  const card = (o) => Card(d, r, o, { sel: o === on, noteId, state, split: o.split && (state.split === r.id || o.move.first != null), onSplit: () => { const off = state.split === r.id || o.move.first != null; state.split = off ? null : r.id; if (off) delete state.typed?.[`${r.id}-${o.key}`]; if (off && o.move.first != null) d.toggle({ id: r.id, k: 'ext', years: 2 }); else redraw(); } });
  const rest = folded && on ? can.filter((o) => o !== on) : [], main = folded && on ? [on] : can;
  return h('div', { class: 'dc-all', id: `dc-${r.id}`, role: 'group', 'aria-label': `Compare choices for ${d.nameOf(r.id)}` }, h('div', { class: 'dc-cards' }, main.map(card)), rest.length ? h('details', { class: 'fo-how', 'data-more': `dc-rest-${r.id}` }, h('summary', { 'data-fk': `dc-${r.id}-rest` }, `Compare ${rest.length} other ${rest.length === 1 ? 'choice' : 'choices'}`), h('div', { class: 'dc-cards' }, rest.map(card))) : null,
    no.length ? h('details', { class: 'fo-how', 'data-more': `dc-no-${r.id}` }, h('summary', { 'data-fk': `dc-${r.id}-no` }, `Not possible today: ${no.length}`), h('dl', { class: 'dc-no' }, no.map((o) => [h('dt', null, o.name), h('dd', null, o.why)]))) : null, h('p', { class: 'muted cap dc-foot' }, h('span', { id: noteId }, note ?? ''), close ? button('Close', close, { variant: 'sm', fk: `dc-${r.id}-close`, name: `Close the choices for ${d.nameOf(r.id)}` }) : null));
}
/** Asks the league for its own prices and counts for one player, once he is looked at. */
export function askFor(d, r, then) {
  const has = (key) => r.actions.some((a) => a.key === key && a.state !== 'later');
  if (r.franchiseId !== d.me) return;
  if (r.taxi?.reason === 'team_that_week') liveRead('playerBox', { playerId: r.id }).then((x) => { if (x?.data) then(); });
  askLeague(d.me, 'cutPrices', {}, then); if (has('extend')) askLeague(d.me, 'extensionTerms', { playerId: r.id }, then); if (has('mym')) liveRead('midYear', {}).then(() => askLeague(d.me, 'midYear', { playerId: r.id }, then));
}
const MOVES = ['toir', 'activate', 'totaxi'];
/** Injured reserve and the taxi squad: moves that change no contract, so they are never part of a plan. */
export function RosterMoves(d, r, { only = MOVES } = {}) {
  const list = r.actions.filter((a) => only.includes(a.key)); if (!list.length) return null;
  return h('div', { class: 'dc-moves' }, list.map((a) => { const [s] = a.state === 'now' ? starts(r, a, d.team.season) : [], id = `dc-mv-${r.id}-${a.key}`; return h('div', null, h('b', null, a.label), h('small', { id }, a.detail), s ? button('Execute', (e) => startAction({ id: s.id, args: s.args, estimate: s.estimate, opener: e.currentTarget }), { disabled: !canStart(d.me) || notMine(d), fk: id, name: `Execute: ${a.label}, ${r.name}` }) : small(a.say ?? 'Not now')); }));
}
/** Why a contract has no way to be kept, when the rules give one. */
const stuck = (r) => r.actions.find((a) => ['auction', 'tagLimit'].includes(a.key)) ?? null;
/** What a choice does, in a line: when, the price, next season's room, and a cut's penalty. */
function wayLine(d, o, e) {
  const price = o.cut || !o.note || o.note === 'price not known' ? null : `${o.note[0].toUpperCase()}${o.note.slice(1)}`, penalty = e && o.cut ? (known(e.penalty) ? (e.penalty ? `${usd(e.penalty)} penalty` : 'No penalty') : `Penalty ${words(e.penalty).toLowerCase()}`) : null, same = e?.ok && JSON.stringify(e.does[1]) === '0';
  return [closes(d, o), price, o.k === 'rs' ? 'The same total, moved between years' : null, penalty, e?.ok && o.k !== 'rs' ? (same ? `No change in ${d.next} room` : `${d.next} room ${changeWords(e.does[1])}`) : null].filter(Boolean).map((t) => t.replace(/\.$/, '')).join('. ') + '.';
}
/** Every choice for one player, a line each, with its own Plan and, when it can be done today, Execute. Letting him go is a line of its own: a choice for planning that is never sent. */
function Options(d, r, { state, redraw }) {
  const options = optionsOf(d, r), can = options.filter((o) => o.ok || o.on), no = options.filter((o) => !o.ok && !o.on), start = canStart(d.me), noteId = `dc-note-${r.id}`, note = actionNote(d.me), e = expiring(r), wait = pending.about(d.me, r.id), name = d.nameOf(r.id), gone = d.book.plan.go.includes(r.id), held = d.movesOf(r.id);
  const show = (o) => { state.key = o.key; state.all = false; redraw(); };
  const row = (o) => {
    const move = d.movesOf(r.id).find((m) => moveKey(m) === moveKey(o.move)) ?? o.move, eff = effectOf(d, move, o.before), fits = o.on || !eff?.ok ? null : d.place(move).r, years = o.k === 'rs', run = executeOf(d, r, o, move), why = eff && !eff.ok ? eff.why : fits && !fits.ok ? fits.why : '';
    const plan = years && !o.on ? button('Set the years', () => show(o), { fk: `dc-${r.id}-${o.key}-years`, name: `Set the years: ${o.name}, ${name}` }) : button(o.on ? 'Remove from plan' : 'Plan', () => d.toggle(move), { pressed: o.on || undefined, disabled: !o.on && !!why, fk: `dc-${r.id}-${o.key}-plan`, name: `${o.on ? 'Remove from' : 'Plan in'} “${d.book.plan.n}”: ${o.name}, ${name}` });
    const go = run.id && !(years && !o.on) ? button('Execute', (ev) => startAction({ id: run.id, args: run.args, estimate: run.estimate, opener: ev.currentTarget }), { variant: 'pri', disabled: !start, fk: `dc-${r.id}-${o.key}-go`, name: `Execute: ${o.name}, ${name}` }) : null; if (go && !start) go.setAttribute('aria-describedby', noteId);
    return h('li', { class: `wy${o.kind ? ` for-${o.kind}` : ''}${o.on ? ' is-on' : ''}` }, h('div', null, h('p', { class: 'dc-h' }, h('b', null, o.name), o.on ? Tag('Planned', 'is-plan') : null), small(wayLine(d, o, eff)), why ? h('small', { class: 'fo-warn' }, why) : null, button('Season by season', () => show(o), { variant: 'fo-nm', fk: `dc-${r.id}-${o.key}-more`, name: `Season by season: ${o.name}, ${name}` })), h('div', { class: 'dc-go' }, plan, go));
  };
  const letGo = r.finalYear && ['open', 'check'].includes(e?.state) ? h('li', { class: `wy${gone ? ' is-on' : ''}` }, h('div', null, h('p', { class: 'dc-h' }, h('b', null, 'Let him go'), gone ? Tag('Planned', 'is-plan') : null), small('Planning only. Nothing is sent, and you can change it until his last option closes.'), !gone && held.length ? small(` It takes out ${held.map((m) => moveWords(d, m)).join(' and ')}.`) : null),
    h('div', { class: 'dc-go' }, button(gone ? 'Remove from plan' : 'Plan', () => d.change(() => d.book.letGo(r.id, !gone), gone ? `${name}: undecided again.` : `${name}: let go in “${d.book.plan.n}”. Nothing is sent.`), { pressed: gone || undefined, fk: `dc-${r.id}-letgo`, name: `${gone ? 'Remove from' : 'Plan in'} “${d.book.plan.n}”: let ${name} go` }))) : null;
  return h('div', { class: 'dc is-ways', id: `dc-${r.id}` }, wait ? h('p', { class: 'dc-wait' }, Tag('Pending', 'is-off'), ` ${wait.title}. Sent ${at(wait.at)}; MFL hasn’t confirmed it. ${waitWords(wait)}`) : null, ['required', 'none', 'check'].includes(e?.state) ? h('p', null, h('b', null, `${e.short}. `), e.why) : null,
    h('ul', { class: 'wy-list' }, can.filter((o) => !o.cut).map(row), letGo, can.filter((o) => o.cut).map(row)), no.length ? h('details', { class: 'fo-how', 'data-more': `dc-no-${r.id}` }, h('summary', { 'data-fk': `dc-${r.id}-no` }, `Not possible today: ${no.length}`), h('dl', { class: 'dc-no' }, no.map((o) => [h('dt', null, o.name), h('dd', null, o.why)]))) : null,
    RosterMoves(d, r), h('p', { class: 'muted cap' }, `Plan changes only your private plan. Execute opens a final review: “${LIVE_WORDS}”`), note ? h('p', { class: 'muted cap', id: noteId }, note) : null, options.some((o) => ['ext', 'mym', 'tag'].includes(o.k)) ? TagNote('p', 'muted cap') : null, can.length > 1 ? button('Compare them side by side', () => { state.side = true; redraw(); }, { variant: 'fo-nm', fk: `dc-${r.id}-side` }) : null);
}
/** The whole thing for one player, side by side, for a page about him or a window that asks for it. */
export function Decision(d, r, { state, redraw, folded = narrow() }) {
  const options = optionsOf(d, r), x = d.terms(r.id), can = options.filter((o) => o.ok || o.on), held = d.movesOf(r.id), wait = pending.about(d.me, r.id), no = stuck(r); if (!x) return h('p', { class: 'muted' }, 'His contract isn’t available, so nothing can be planned or sent.');
  state.sel = can.some((o) => o.key === state.sel) ? state.sel : (can.find((o) => o.on) ?? can.find((o) => o.stage === 'open' && !o.cut) ?? can.find((o) => !o.cut) ?? can[0])?.key ?? null;
  return h('div', { class: 'dc' }, Contract(d, r), wait ? h('p', { class: 'dc-wait' }, Tag('Pending', 'is-off'), ` ${wait.title}. Sent ${at(wait.at)}; MFL hasn’t confirmed it. ${waitWords(wait)}`) : null,
    held.length ? h('p', { class: 'dc-held' }, Tag('Planned', 'is-plan'), ` ${held.map((m) => moveWords(d, m)).join('; ')}`) : null, no ? h('p', null, h('b', null, `${no.label}. `), no.detail) : null,
    folded && can.length > 1 ? Chips(d, r, { options, sel: state.sel, open: (key) => { state.sel = key ?? state.sel; redraw(); } }) : null, Compare(d, r, { options, sel: state.sel, state, redraw, folded }), options.some((o) => ['ext', 'mym', 'tag'].includes(o.k)) ? TagNote('p', 'muted cap') : null, RosterMoves(d, r));
}
const TITLE = { mym: 'Mid-Year Multi (MYM)', ext: 'Extension', tag: 'Franchise tag', rs: 'Restructure', opt: 'Rookie option', cut: 'Cut', up: 'Move up from taxi' };
const VARIANT = { mym: (m) => `${m.years} years`, ext: (m) => `${m.years === 1 ? '1 more year' : '2 more years'}`, cut: (m) => (m.at === 'end' ? 'After the season' : 'Cut now') };
/** Who he is and how he has played, in one line: what an owner wants beside any contract decision, a cut most of all. */
function Context(d, r) {
  const p = r.player, t12 = p ? topTwelveWeeks(p, d.index) : null, st = p ? startableWeeks(p, d.index) : null, hurt = p?.injury?.status ?? null, bit = (label, v) => (v ? h('span', null, `${label} `, h('b', null, v)) : null);
  return h('p', { class: 'dc-ctx' }, h('b', null, [r.pos, p?.team].filter(Boolean).join(' · ')), r.ppg == null ? h('span', null, 'No games this season') : [bit('PPG', halfUpText(r.ppg)), p?.pointsRank ? bit('Points', `${r.pos}${p.pointsRank.rank}`) : null, p?.recentPPG == null ? null : bit('Last 4 weeks', halfUpText(p.recentPPG)), t12 ? bit('Top-12', `${Math.round(t12.share)}%, ${t12.top} of ${t12.games}`) : st ? bit('Startable', `${Math.round(st.share)}%, ${st.top} of ${st.games}`) : null],
    r.status === 'ir' ? Tag('Injured reserve', 'is-off') : r.status === 'taxi' ? Tag('Taxi squad', 'is-off') : null, hurt ? Tag(hurt, 'is-off') : null, p ? button('Full profile', (e) => openPlayerProfile(r.id, e.currentTarget, { tab: 'Contract' }), { variant: 'sm', fk: `dc-${r.id}-profile`, name: `Full profile: ${r.name}` }) : null);
}
const Contract = (d, r) => { const { y } = d.terms(r.id); return h('p', { class: 'dc-now' }, h('span', { class: 'muted' }, 'Contract now '), h('b', null, y.map((v, i) => (i < d.E.cur ? null : `${words(v)} in ${d.Y[i]}`)).filter(Boolean).join(', ')), small(` ends after ${d.Y[0] + y.length - 1}`)); };
/** One action and nothing else. A cut now and a cut after the season are two choices in one window, and only the first can ever be executed from it. */
function One(d, r, { options, state, redraw }) {
  const now = options.find((o) => o.key === state.key), group = options.filter((o) => o.k === now.k), can = group.filter((o) => o.ok || o.on), list = can.length ? can : [now], o = list.includes(now) ? now : list[0], wait = pending.about(d.me, r.id), noteId = `dc-note-${r.id}`, note = actionNote(d.me), other = d.movesOf(r.id).filter((m) => m.k !== o.k);
  const split = o.split && (state.split === r.id || o.move.first != null), onSplit = () => { state.split = split ? null : r.id; if (split) delete state.typed?.[`${r.id}-${o.key}`]; if (split && o.move.first != null) d.toggle({ id: r.id, k: 'ext', years: 2 }); else redraw(); };
  return h('div', { class: 'dc is-one', id: `dc-${r.id}` }, Context(d, r), Contract(d, r), wait ? h('p', { class: 'dc-wait' }, Tag('Pending', 'is-off'), ` ${wait.title}. Sent ${at(wait.at)}; MFL hasn’t confirmed it. ${waitWords(wait)}`) : null,
    other.length ? h('p', { class: 'dc-held' }, Tag('Planned', 'is-plan'), ` “${d.book.plan.n}” already has ${other.map((m) => moveWords(d, m)).join(' and ')} for this player.`) : null,
    list.length > 1 && VARIANT[o.k] ? h('div', { class: 'useg dc-which', role: 'group', 'aria-label': `Which ${TITLE[o.k]}` }, list.map((q) => h('button', { type: 'button', 'aria-pressed': String(q === o), 'data-fk': `dc-${r.id}-which-${q.key}`, on: { click: () => { state.key = q.key; redraw(); } } }, VARIANT[o.k](q.move), q.on ? h('span', { class: 'sr-only' }, ', planned') : null))) : null,
    Card(d, r, o, { sel: false, noteId, state, alone: true, split, onSplit }), note ? h('p', { class: 'muted cap', id: noteId }, note) : null, ['ext', 'mym', 'tag'].includes(o.k) ? TagNote('p', 'muted cap') : null, button(`All contract options for ${r.name}`, () => { state.all = true; redraw(); }, { variant: 'fo-nm', fk: `dc-${r.id}-all` }));
}
const begun = new Map();   // amounts typed and not used yet, for this visit: the window can be closed and opened again without losing them
/**
 * Opens one contract action over any page, or every option when nothing was chosen. sel: an option's key ('mym2', 'cut'), or the planner's word for its kind ('ext').
 * Closing it leaves the page as it was. The window is drawn again when the plans, the sends or the league's own prices change.
 */
export function openDecision(snapshot, franchiseId, playerId, opener, sel = null) {
  const whoseTyping = `${whose() ?? ''}|${franchiseId}|${playerId}`, started = begun.get(whoseTyping) ?? { typed: {}, split: null }; begun.set(whoseTyping, started);
  const state = { sel, key: sel === 'cut' ? null : sel, cut: sel === 'cut', all: !sel, typed: started.typed, get split() { return started.split; }, set split(v) { started.split = v; } }, body = h('div', { class: 'fo-real dc-window' });
  const get = () => { const s = LEAGUE?.contracts ? LEAGUE : snapshot; return openDesk(s, officeTeam(s, franchiseId), draw); };
  function fill(d, r) {
    const options = d.terms(playerId) ? optionsOf(d, r) : [];
    if (state.cut) { state.cut = false; state.key = options.find((o) => o.cut && o.on)?.key ?? 'cut'; }   // a cut already planned for after the season opens as that one, never as a cut now
    const one = state.all ? null : options.find((o) => o.key === state.key) ?? options.find((o) => o.k === state.key && (o.ok || o.on)) ?? options.find((o) => o.k === state.key || o.k === state.kind) ?? null; if (one) { state.key = one.key; state.kind = one.k; }
    const title = one ? `${TITLE[one.k]}: ${r.name}` : r.name, head = box?.dialog.querySelector('h2'); if (head) head.textContent = title; state.title = title;
    if (one) return One(d, r, { options, state, redraw: draw });
    return state.side && options.length ? [button('Back to the list', () => { state.side = false; draw(); }, { variant: 'sm', fk: `dc-${r.id}-back` }), Context(d, r), Decision(d, r, { state, redraw: draw })] : [Context(d, r), d.terms(playerId) ? Contract(d, r) : null, d.terms(playerId) ? Options(d, r, { state, redraw: draw }) : Decision(d, r, { state, redraw: draw })];
  }
  function draw() { if (box && !body.isConnected) return; box?.drawnAgain(); const d = get(), r = d.team.rows.find((q) => q.id === playerId); keepPlace(body, body, () => body.replaceChildren(...[r ? fill(d, r) : h('p', null, 'He isn’t on this roster any more.')].flat().filter(Boolean))); }
  let box = null; const first = get(), row = first.team.rows.find((q) => q.id === playerId); draw();
  const off = [first.book.watch(draw), onPending(draw)]; if (row) askFor(first, row, draw);
  box = openDialog({ title: state.title ?? `Contract options: ${first.nameOf(playerId)}`, size: 'large', returnFocus: opener, body: [body, h('p', { class: 'dc-said', hidden: true })], actions: [{ label: 'Close', reason: 'cancel' }], onClose: () => off.forEach((f) => f?.()) }); return box;
}
// Quick look and a page draw themselves from the same plans and the same sends, so a change made in either reaches both.
let shown = null; const watching = new WeakSet(); let sends = false;
function follow(book, node, redraw) {
  shown = { node, redraw }; const again = () => { if (shown?.node.isConnected) shown.redraw(); };
  if (!sends) { sends = true; onPending(again); } if (!watching.has(book)) { watching.add(book); book.watch(again); }
}
const looked = new Map();   // the choice open on each player's page, for this visit
/** On a player's own page. x: that page's context (components/player/sections.js). For another team's player, only what his contract would take from this team's room. */
export function ProfileDecision(x) {
  const { p, snapshot, me } = x; if (!snapshot.contracts || !franchiseById(me)) return null;
  const d = openDesk(snapshot, officeTeam(snapshot, me), x.redraw), r = d.team.rows.find((q) => q.id === p.id), section = (title, ...body) => h('section', { class: 'fo-choices' }, h('h3', null, title), ...body);
  if (!r) {
    const his = p.franchiseId && p.franchiseId !== me ? d.E.start(p.franchiseId).get(p.id) : null; if (!his) return null;
    return section('His contract against your room', table('What he would take from your room', [1, 2, 3].map((k) => String(d.Y[k])), [[1, 2, 3].map((k) => (his.y[k] == null ? '–' : `−${usd(his.y[k])}`))]));
  }
  const state = looked.get(p.id) ?? { sel: null, split: null }; looked.set(p.id, state);
  const node = section(notMine(d) ? 'Contract choices' : 'Your choices', Decision(d, r, { state, redraw: x.redraw, folded: !x.full || innerWidth < 1000 })); follow(d.book, node, x.redraw); return node;
}

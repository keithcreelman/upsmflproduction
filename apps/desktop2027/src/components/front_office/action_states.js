// Every contract action in one of five states, worked out from the clock: open, opens soon, closed in the last four weeks, off-season, next season.
// The state is always written; color only repeats it. Prices are the planner's. Planning one never sends it.
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { allTeams } from '../../data/cap_team.js';
import { day } from '../../data/planner.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { moneyCompact, plural } from '../../format/index.js';
import { openPlayerProfile } from '../player/profile.js';
import { kindOpen } from '../../data/cap_season.js';
import { openingNote } from '../../data/cap_team.js';
import { tagHold } from '../../data/tag_holds.js';
import { doesWords } from './intent.js';
import { tagStatus, reviewWords } from '../../data/tag_status.js';
import { sectionHref } from '../kit/kit.js';
import { moveKey } from '../../data/plans.js';
import { ActionTag, ActionKey } from './action_tag.js';
import { KIND, NameLink, H, Choice, Tag, button, select, small, table, usd, at, leftWords, opensAt, LIM, howMany } from './desk.js';

const STATES = { open: ['Open', 'Open now'], soon: ['Opens soon', 'Opening soon'], closed: ['Closed', 'Closed in the last four weeks'], off: ['Off-season', 'Off-season'], next: ['Next season', 'Next season'] };
const KINDS = [['', 'Every kind'], ['extend', 'Extensions'], ['mym', 'MYMs'], ['tag', 'Tags'], ['rs', 'Restructures'], ['opt', 'Rookie options']], FOUR_WEEKS = 28 * 864e5, SOME = 12, NO_DATE = 9e15;
const dayEnd = (d) => (d ? Date.parse(`${d}T23:59:59-04:00`) : null);   // these dates all fall in daylight time

/** The one allowance every tag choice below draws on: how many could use a tag, and how few there are. */
const TagLine = (d) => { const t = tagStatus(d.team); return t.total || t.review ? h('p', { class: 'fo-allow' }, h('b', null, `${t.season} tags: at most two. `), t.sides.filter((s) => s.can.length || s.review.length).map((s, i) => `${i ? ' ' : ''}One for ${s.key === 'offense' ? 'offense' : 'defense, a kicker or a punter'}: ${plural(s.can.length, 'player')} could use it${reviewWords(s.review.length)}.`), ' ', h('a', { class: 'ulink', href: `${sectionHref('front-office', 'Contract Actions')}/tags` }, 'Compare tags')) : null; };
/** How far along it is, for its label. Something that has closed isn't an action any more, so it has none. */
export const stageOf = (a) => (a.ask && a.st !== 'closed' ? 'ask' : { open: 'open', soon: 'soon', off: 'can', next: 'soon' }[a.st] ?? null);
/** What can be done with one contract: [{ r, k, what, st, from, to }]. */
export function actionsOf(d, r) {
  const x = d.terms(r.id), { now } = d, { cal, opens } = d.D, list = []; if (!x) return list;
  const begins = opens?.at ?? null, off = (kind) => begins !== null && (now < begins || kindOpen(d.team.off, kind) !== true);
  for (const w of d.E.players.get(r.id)?.win ?? []) list.push({ r, k: w[0], what: KIND[w[0]], st: now >= w[1] ? 'closed' : w[2] && now < opensAt(w) ? 'soon' : 'open', from: opensAt(w), to: w[1] });
  if (x.tg) { const to = dayEnd(cal.tagDeadline); list.push({ r, k: 'tag', ask: Boolean(tagHold(r)), what: x.tg.s === 'offense' ? 'Offense tag' : 'Defense tag', st: to && now >= to ? 'closed' : off('tag') ? 'off' : 'open', from: begins, to, day: cal.tagDeadline }); }
  const later = x.y.slice(1); if (later.length > 1 && !x.rk && later.reduce((a, b) => a + b, 0) > 1000 * later.length) { const to = dayEnd(cal.contractDeadline); list.push({ r, k: 'rs', what: 'Restructure', st: to && now >= to ? 'closed' : off('restructure') ? 'off' : 'open', from: begins, to, day: cal.contractDeadline }); }
  if (x.es === 'later' && x.y.length === 2 && !x.rk) list.push({ r, k: 'ext', what: 'Extension', st: 'next' }); if (x.op) list.push({ r, k: 'opt', what: 'Rookie option', st: 'next' });
  return list.filter((a) => a.st !== 'closed' || now - a.to < FOUR_WEEKS);
}
const When = (d, a) => { const say = a.day ? day(a.day) : a.to ? at(a.to) : null; return a.st === 'open' ? (a.to ? [`Closes ${say}`, small(leftWords(a.to, d.now))] : ['Closes at the contract deadline', small('date not set')]) : a.st === 'soon' ? [`Opens ${at(a.from)}`, small(`closes ${say}`)] : a.st === 'closed' ? `Closed ${say}`
  : a.st === 'off' ? ['When the commissioner turns it on', small(say ? `closes ${say}` : 'closes at the contract deadline, date not set'), a.ask ? h('span', { class: 'gd-block' }, small(`Awaiting review: ${tagHold(a.r)}`)) : null] : a.k === 'opt' ? `By the ${a.r.end} contract deadline` : [`By the ${d.next} contract deadline`, small(d.D.cal.contractDeadline ? day(d.D.cal.contractDeadline) : 'date not set')]; };
/** What one choice does to the cap room, season by season, from the planner: the same sum Cap Plan shows. null when it can't be counted with this plan. */
const effectOf = (d, m) => { const z = d.holds(m) ? d.x.items.find((i) => moveKey(i.m) === moveKey(m)) : d.place(m).r; return z?.ok ? doesWords(d, z) : null; };
const Price = (d, a) => { const x = d.terms(a.r.id), part = (v, t) => h('span', { class: 'gd-block' }, v == null ? 'Not known' : usd(v), ' ', small(t)); return a.k === 'mym' ? part(x.y[0], 'a year, two or three years') : a.k === 'extend' || a.k === 'ext' ? (x.e1 == null && x.e2 == null ? 'Not known' : [part(x.e1, 'one year'), part(x.e2, 'a year for two')])
  : a.k === 'tag' ? [x.tg.p == null ? 'Not known' : `Estimate ${x.tg.al ? 'at least ' : ''}${usd(x.tg.p)}`, small(x.tg.w)] : a.k === 'opt' ? part(x.op, `in ${a.r.end + 1}`) : [x.y.slice(1).map((v, i) => `${moneyCompact(v)} in ${d.next + i}`).join(', '), small(' now')]; };
function Plan(d, a, priced = false) {
  const { id } = a.r, x = d.terms(id), tagLeft = x.tg && (!d.D.cal.tagDeadline || d.now < dayEnd(d.D.cal.tagDeadline));
  if (a.st === 'closed') return a.k === 'mym' && tagLeft ? small('A tag is still possible.') : a.k === 'extend' && tagLeft ? small('A tag is the way left to keep the player.') : null;
  if (a.r.franchiseId !== d.me) return null;
  // with its price on it where the row is a decision to make; in a table the price has a column of its own
  const cost = (m) => (!priced ? '' : m.k === 'mym' ? `${usd(x.y[0])} a year` : m.k === 'ext' ? (x[`e${m.years}`] == null ? 'price not known' : `${usd(x[`e${m.years}`])}${m.years > 1 ? ' a year' : ''}`) : m.k === 'tag' ? (x.tg.p == null ? 'price not known' : `${x.tg.al ? 'at least' : 'about'} ${usd(x.tg.p)}`) : usd(x.op));
  const go = (label, move) => { const on = d.holds(move), pay = cost(move), full = `${label}${on ? ', in plan' : ''}${pay ? ` ${pay}` : ''}`; const does = priced ? effectOf(d, move) : null, doesText = does === null ? 'Doesn’t fit your plan' : does === 'no change in room' ? 'No change in cap room' : `Cap room ${does}`; return button(pay ? [h('span', { class: 'fo-offer' }, h('b', null, `${label}${on ? ', in plan' : ''} `), h('small', null, pay)), priced ? [' ', h('span', { class: 'fo-does' }, doesText)] : null] : full, () => d.toggle(move), { pressed: on, variant: 'sm', fk: `fo-act-${id}-${move.k}-${move.years ?? ''}`, name: `${on ? 'Take out of your plan' : 'Plan'}: ${full}${priced && pay ? ` ${doesText}` : ''}, ${a.what}, ${a.r.name}` }); };
  return a.k === 'mym' ? [go('2 years', { id, k: 'mym', years: 2 }), go('3 years', { id, k: 'mym', years: 3 })] : a.k === 'extend' || a.k === 'ext' ? [go('1 year', { id, k: 'ext', years: 1 }), go('2 years', { id, k: 'ext', years: 2 })] : a.k === 'tag' ? go('Tag', { id, k: 'tag' }) : a.k === 'opt' ? go('Option', { id, k: 'opt' })
    : button('Set years…', (e) => { d.view.edit = { id, kind: 'rs' }; openPlayerProfile(id, e.currentTarget, { tab: 'Contract' }); }, { variant: 'sm', name: `Set years… ${a.r.name}` });
}
const order = (st) => (a, b) => (st === 'closed' ? b.to - a.to : (a.k === 'tag') - (b.k === 'tag') || (a.k === 'rs') - (b.k === 'rs') || (st === 'soon' ? a.from - b.from : (a.to ?? NO_DATE) - (b.to ?? NO_DATE)) || (b.r.ppg ?? -1) - (a.r.ppg ?? -1));

/** What happens to the contract if its owner lets the day pass. */
function Nothing(d, a) {
  const { season } = d.team, x = d.terms(a.r.id), then = x.y.length > 1; if (a.k === 'rs') return 'Nothing changes. The years stay as they are.';
  if (a.k === 'opt') return `The contract ends after ${a.r.end}, and the option is gone.`; if (then) return `Nothing changes now. The contract runs through ${season + x.y.length - 1}.`;
  const after = a.k === 'mym' ? actionsOf(d, a.r).find((z) => z.k === 'extend' && z.st !== 'closed') : null; if (after) return `The contract still ends after ${season}. ${after.st === 'soon' ? `An extension opens ${at(after.from)}` : 'An extension is open'}${after.to ? ` and closes ${at(after.to)}` : ''}.`;
  const tag = a.k !== 'tag' && x.tg && (!d.D.cal.tagDeadline || d.now < dayEnd(d.D.cal.tagDeadline)); return `The contract ends after ${season}. ${tag ? 'A tag would be the only way left to keep the player.' : 'The player goes to auction.'}`;
}
/** Your own decisions, the nearest deadline first: who, what each choice costs, and what happens if you do nothing. */
function Decisions(d, list, st, open) {
  const days = new Map(); for (const a of list) { const key = (st === 'soon' ? a.from : a.to) ?? null; days.set(key, [...(days.get(key) ?? []), a]); }
  return [...days].map(([key, some]) => { const { season } = d.team, told = some.map((a) => Nothing(d, a)), same = told.every((t) => t === told[0]), idle = (t) => h('p', { class: 'fo-idle' }, h('b', null, ownOr(d.me, 'If you do nothing: ', 'If nothing is done: ')), t); const [when, hour] = !key ? ['the contract deadline', 'Date not set'] : some[0].day && st !== 'soon' ? [day(some[0].day), ''] : at(key).split(/, (?=\d+:)/);
    return h('div', { class: `fo-by${key && key - d.now < 3 * 864e5 ? ' is-close' : ''}` }, h('div', { class: 'fo-when' }, h('h4', null, h('span', { class: 'fo-by-w' }, st === 'soon' ? 'Opens ' : 'By '), h('b', null, when), hour ? h('span', { class: 'fo-by-t' }, key ? h('span', { class: 'sr-only' }, ', ') : ' ', hour) : null, ' ', key ? h('span', { class: 'fo-left' }, st === 'soon' ? `in ${leftWords(key, d.now).replace(/ left$/, '')}` : leftWords(key, d.now)) : null), same ? idle(told[0]) : null),
    h('ul', { class: 'fo-decs' }, some.map((a, i) => { const held = d.movesOf(a.r.id).some((m) => m.k === a.k || (a.k === 'extend' && m.k === 'ext')); return h('li', { class: 'fo-todo' },
      h('div', null, NameLink(d, a.r.id), ' ', small([a.r.pos, a.r.player?.team, a.r.ppg == null ? null : `${a.r.ppg.toFixed(1)} PPG`].filter(Boolean).join(' · ')), h('span', { class: 'gd-block' }, ActionTag(a.k, stageOf(a), a.what), held ? [' ', Tag('In your plan', 'is-plan')] : null, st === 'soon' && a.to ? small(` closes ${at(a.to)}`) : null)), h('div', { class: 'fo-pay' }, h('small', null, `${season} salary`), h('b', null, d.terms(a.r.id)?.y[0] == null ? 'Not known' : usd(d.terms(a.r.id).y[0])), h('small', null, a.r.end ? `ends after ${a.r.end}` : 'end not known')),
      h('div', { class: 'fo-opts', role: 'group', 'aria-label': `Choices for ${a.r.name}` }, Plan(d, a, true)), same ? null : idle(told[i]),
      h('div', { class: 'fo-row fo-todo-go' }, st === 'open' ? button('Review', () => open('player', a.r.id), { variant: 'sm', name: `Review: ${a.what}, ${a.r.name}` }) : null, h('button', { type: 'button', class: 'fo-nm', 'aria-label': `Contract history: ${a.r.name}`, on: { click: (e) => openPlayerProfile(a.r.id, e.currentTarget, { tab: 'History' }) } }, 'Contract history'))); }))); });
}
const ABOUT = { open: 'Each one is a choice, not a duty. When its day passes, the move is gone.', soon: 'Nothing to do yet. You can already put one in your plan.' };
const unfolded = new Set();   // the groups opened, for this visit
function Used(d) {
  const { season } = d.team, rows = SIM_FRANCHISES.map((f) => { const l = d.of(f.id).lim[0]; return { class: f.id === d.me ? 'is-mine' : null, cells: [f.name, howMany(d.D.used.mym?.[f.id] ?? null), [String(l.loaded), l.unknown ? small(` +${l.unknown} not known`) : null], String(l.three)] }; });
  return [table('Limits used by every team', [['Team', 'l'], `MYMs, of ${LIM.mym}`, `Loaded now, of ${LIM.loaded}`, `Three years left, of ${LIM.three}`], rows, { stack: true }), h('p', { class: 'muted' }, `A contract counts toward the ${LIM.three} only while it has three years left. Rookie contracts never count. Another team’s MYMs, and every team’s ${season} restructures, need a league record this page can’t read yet.`)];
}
/** open(view, id): opens one of the other views of this section for a player. */
export function AllActions(d, { open }) {
  const v = d.view, set = (more) => d.show(more), { league } = v, rows = league ? allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).flatMap((t) => t.rows.filter((r) => r.contract)) : d.team.rows;
  const all = rows.flatMap((r) => actionsOf(d, r)).filter((a) => !v.kind || a.k === v.kind || (v.kind === 'extend' && a.k === 'ext')), used = league && v.used;
  const jump = h('div', { class: 'fo-states', role: 'group', 'aria-label': 'Show by state' }, [['', 'All'], ...Object.entries(STATES).map(([k, t]) => [k, t[0]])].map(([k, t]) => button([h('b', null, String(k ? all.filter((a) => a.st === k).length : all.length)), ` ${t}`], () => set({ state: k }), { pressed: v.state === k, variant: `is-${k || 'all'}`, fk: `fo-state-${k}` })));
  const note = { closed: 'Nothing can be done with these now.', off: `${openingNote(d.team.off)} One offense tag, one defense tag and three restructures for ${d.next}.`, next: `Decided in ${d.next} or later.` };
  const group = ([st, [word, title]]) => {
    const list = all.filter((a) => a.st === st).sort(order(st)); if ((v.state && v.state !== st) || (!list.length && st !== 'open')) return null;
    const some = league && !v.state && list.length > SOME;
    // what is open or about to open is in view; the rest is a press away unless it was asked for
    const fold = !v.state && (list.length || st === 'open') && !['open', 'soon', ...(d.D.opens?.at != null && d.now >= d.D.opens.at ? ['off'] : [])].includes(st), mine = !league && !fold && (st === 'open' || st === 'soon'), head = mine ? h('div', { class: 'sx-h' }, h('h3', null, title), list.length ? h('span', { class: 'sx-count' }, String(list.length)) : null, small(ABOUT[st])) : H(title, small(String(list.length)));
    return h(fold ? 'details' : 'section', { class: `fo-state is-${st}${mine ? ` ${st === 'open' && list.length ? 'sx-do' : 'sx-main'}` : ''}`, ...(fold ? { open: unfolded.has(st) || null, on: { toggle: (e) => { unfolded[e.currentTarget.open ? 'add' : 'delete'](st); } } } : {}) }, fold ? h('summary', null, head) : head, note[st] && list.length ? h('p', { class: 'muted' }, note[st]) : null, list.length && !league && (st === 'open' || st === 'soon') ? Decisions(d, list, st, open) : list.length ? table(title, [['Player', 'l'], ['What', 'l'], ['When', 'l'], ['Price', 'l'], 'PPG', ['Plan', 'l']], (some ? list.slice(0, SOME) : list).map((a) => ({ class: league && a.r.franchiseId === d.me ? 'is-mine' : null, cells: [[NameLink(d, a.r.id), ' ', small([a.r.pos, a.r.player?.team, league ? d.teamOf(a.r.franchiseId) : null].filter(Boolean).join(' · '))], stageOf(a) ? [ActionTag(a.k, stageOf(a), a.what), ' ', small(word)] : [h('b', null, a.what), ' ', Tag(word, `is-${st}`)], When(d, a), Price(d, a), a.r.ppg == null ? '–' : [a.r.ppg.toFixed(1), h('span', { class: 'fo-unit' }, ' PPG')],
      h('div', { class: 'fo-row' }, Plan(d, a), st === 'open' && !league ? button('Review', () => open('player', a.r.id), { variant: 'sm', name: `Review: ${a.what}, ${a.r.name}` }) : null, h('button', { type: 'button', class: 'fo-nm', 'aria-label': `Contract history: ${a.r.name}`, on: { click: (e) => openPlayerProfile(a.r.id, e.currentTarget, { tab: 'History' }) } }, 'Contract history'))] })), { cls: 'fo-acts' }) : h('p', { class: 'muted' }, 'Nothing is open right now.'),
    some ? button(`See all ${list.length}`, () => set({ state: st })) : null);
  };
  return [h('div', { class: 'fo-row fo-planbar sx-tools' }, Choice('Whose contracts', [['me', ownOr(d.me, 'My team', 'This team')], ['league', 'Whole league']], league ? 'league' : 'me', (k) => set({ league: k === 'league' })), league ? Choice('What to show', [['win', 'Actions'], ['use', 'Limits used']], used ? 'use' : 'win', (k) => set({ used: k === 'use' })) : null, used ? null : select('fo-kind', 'Kind of action', KINDS, v.kind, (k) => set({ kind: k })), used ? null : jump), h('p', { class: 'fo-only' }, 'Planning only. A choice here goes in your plan. Send it from today’s Front Office.'), used ? null : ActionKey(), used || league ? null : TagLine(d),
    ...(used ? Used(d) : [league ? h('p', { class: 'muted' }, `Tag prices are estimates. Nobody has been tagged for ${d.next} yet.`) : null, all.length ? null : h('p', { class: 'muted' }, `${plural(0, 'action')} of this kind.`), Object.entries(STATES).map(group)])];
}

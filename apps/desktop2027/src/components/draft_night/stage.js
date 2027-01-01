// What is on the TV. Drawn at 1920 by 1080 and scaled to any screen; on a phone it becomes one column. Every franchise gets the same treatment, whoever is
// watching. Official results are marked Official; context and coverage are marked as such.
import { h, uid } from '../../lib/dom.js';
import { Identity } from '../identity/identity.js';
import { clockText } from '../../live_rooms/room_kit.js';
import { moneyExact, plural, timeLabel } from '../../format/index.js';
import { SLOTS } from './show_model.js';
import { counts, counted, withReview } from './feed.js';
import { RESEARCH, MINIMUM } from './research.js';

const POSITION = { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', DL: 'Defensive lineman', LB: 'Linebacker', DB: 'Defensive back', PK: 'Kicker', PN: 'Punter' };
const NA = 'Not available', clockAt = (ms) => timeLabel(ms).replace(/ ET$/, '');
const POS_CLASS = { QB: 'qb', RB: 'rb', WR: 'wr', TE: 'te' }, posClass = (p) => 'is-' + (POS_CLASS[p] ?? (p ? 'idp' : 'none'));
/** The approved letters for a franchise, whether or not its artwork is loaded. */
export const codeOf = (name) => Identity({ franchise: { id: null, name } }).textContent;
/** Artwork is picked by the page's theme; the show is always dark. */
function mark(id, name) {
  const root = document.documentElement, lend = !root.classList.contains('ups-theme-dark') && !root.classList.contains('ups-theme-hc');
  if (lend) root.classList.add('ups-theme-dark');
  try { const m = Identity({ franchise: { id, name }, slot: 'eventBroadcast' }), img = m.querySelector('img'); if (img) img.decoding = 'sync'; return m; } finally { if (lend) root.classList.remove('ups-theme-dark'); }
}
export const Mono = (id, name, cls = '') => h('div', { class: 'dn-mono ' + cls }, mark(id, name));
/** The franchise's own moment: its artwork as large as the screen allows, in the artwork's own colors, and its name. The same frame for all twelve. */
const Moment = (p) => h('section', { class: 'dn-fr', 'aria-label': 'The franchise' }, h('div', { class: 'dn-fr-band', 'aria-hidden': 'true' }), h('div', { class: 'dn-fr-art' }, Mono(p.team, p.name, 'is-fr')),
  h('div', { class: 'dn-fr-t' }, h('div', { class: 'dn-k' }, `With pick ${Number(p.label.slice(2))} in Round ${p.label[0]}`), h('div', { class: 'dn-h' }, p.name), h('div', { class: 'dn-fr-s' }, 'select')));
const Label = (text, grey) => h('span', { class: 'dn-lbl' + (grey ? ' is-grey' : '') }, text);
const Row = (a, b, c, small, right) => h('div', { class: 'dn-r' }, h('span', { class: 'dn-r-k' }, a), h('span', { class: 'dn-r-b' }, b, small ? h('small', null, small) : null), h('span', { class: 'dn-r-e' }, c, right ? h('small', null, right) : null));
const nfl = (p) => p.nflName ?? NA;
const drafted = (p, long) => (p.nflDraft ? (long ? 'Round ' : 'Rd ') + p.nflDraft.round + ', pick ' + p.nflDraft.pick : NA);
const size = (p, unit = '') => (p.height || p.weight ? [p.height, p.weight ? p.weight + (p.height ? unit : ' lb') : null].filter(Boolean).join(' · ') : NA);
const line = (...parts) => parts.filter(Boolean).join(' · ');
/** The place for a headshot. Until a source is approved it holds the player's initials in the position's color, and looks finished. With no name on record, the franchise's mark. */
const Headshot = (p, cls = '', team = null) => !p.name && team ? Mono(team.team, team.name, 'is-hs ' + cls) : h('div', { class: 'dn-hs ' + cls + ' ' + posClass(p.pos), role: 'img', 'aria-label': p.shown + (p.pos ? ', ' + p.pos : '') }, h('b', { 'aria-hidden': 'true' }, p.initials), p.pos ? h('span', { 'aria-hidden': 'true' }, p.pos) : null);

// ---------- draft context: the side panel ----------
const pastRow = (p, k) => Row(k ?? p.year, line(p.name ?? NA) + (p.pos ? ' ' + p.pos : ''), p.waiting ? null : p.total === null ? null : p.total.toFixed(1) + ' pts', p.team ?? 'Team not matched', p.waiting ? 'Seasons still in progress' : p.total === null ? NA : p.few ? 'Not enough history to rank' : line(p.rank, 'first 3 seasons'));
/** Goes with every figure that comes from a chosen rule rather than a record. least: the smallest sample it's shown for. */
const Research = (least) => h('p', { class: 'dn-res' }, h('b', null, RESEARCH.name), ' · ' + RESEARCH.status + '. ' + least);
const RANKED = `Rank: at least ${MINIMUM.rank} scoring weeks.`, ranks = (list) => (list.some((p) => p.rank || p.few) ? Research(RANKED) : null);
/** Picks a franchise still has, each with the franchise that first had it when that was another one. */
const toCome = (list, most) => some(list, most, (x) => x.label + (/^via /.test(x.came ?? '') ? ' ' + x.came : ''));
const word = (t) => h('small', null, t), some = (list, most, text) => list.slice(0, most).map(text).join(' · ') + (list.length > most ? ` and ${list.length - most} more` : '');
/** "1.04 · 2.09, both to Gride" when one franchise has them all, otherwise each with its own. */
const sentAway = (list) => { const to = [...new Set(list.map((x) => x.to))]; return to.length === 1 ? some(list, 5, (x) => x.label) + (list.length > 1 ? (list.length === 2 ? ', both to ' : ', all to ') : ' to ') + to[0] : some(list, 4, (x) => x.label + ' to ' + x.to); };
const PANELS = {
  history: (f, v, most) => { const c = v.current ?? v.next[0]; const list = f.slotHistory(c, most); return ['At pick ' + c.label + ' before', list.map((p) => pastRow(p)), 'UPS points in the first three seasons, from the league’s draft history. Team name of that year.', ranks(list)]; },
  trends: (f, v) => { const t = f.trends(v); return [v.year + ' so far', [...t.rows.slice(0, 7).map((r) => Row(r.pos, r.labels.slice(-6).join(' · '), r.n + ' of ' + t.total, r.labels.length > 6 ? 'latest six shown' : null)), Row('Entry', 'Entered by the commissioner', t.commissioner + ' of ' + t.total)], 'From MFL draft results.' + (t.unknown ? ' ' + plural(t.unknown, 'player') + ' with no position on record.' : '')]; },
  trades: (f, v, most) => { const t = f.trades(v, most + 1); return ['Picks that changed hands', t.rows.map((r) => Row(r.label, r.chain ? r.chain.join(' → ') : r.to + ', via ' + r.from, r.used ? 'used' : null)), t.total + ' of the ' + v.total + ' picks belong to a team other than the original one, from the league’s trade record.']; },
  tonight: (f, v) => { const t = f.tonight(v, v.current.holder), rest = t.left.filter((x) => !x.now);
    return [t.name + ' tonight', [...t.made.slice(-3).map((p) => Row(p.label, p.player.shown + (p.player.pos ? ' ' + p.player.pos : ''), moneyExact(p.contract.salary), line(p.came, clockAt(p.at)))), ...t.left.filter((x) => x.now).map((x) => Row(x.label, 'On the clock', null, x.came)),
      rest.length ? Row(word('Still to come'), toCome(rest, 4)) : null, t.away.length ? Row(word('Traded away'), sentAway(t.away)) : null], 'From MFL draft results. Rookie salary from the league’s schedule.']; },
  owner: (f, v) => { const c = v.current ?? v.next[0], o = f.ownerRecord(c.holder, c.round); return ['Owner’s record: ' + o.name, o.rows.slice(0, 5).map((r) => (r.few ? Row(null, r.what, RESEARCH.few, null, r.done ? plural(r.done, 'finished pick') : 'no finished picks') : Row(null, r.what, r.mine.started + ' of ' + r.mine.done + ' started', 'middle: ' + r.mine.middle + ' pts · league ' + r.league.middle, 'league ' + r.league.started + ' of ' + r.league.done))),
    'This owner’s own picks since ' + o.since + ' whose first three seasons are over. Started: at least one UPS start in them.', Research(`Needs at least ${MINIMUM.record} finished picks.`)]; },
  franchise: (f, v, most) => { const c = v.current ?? v.next[0]; const list = f.franchiseBefore(c.holder, c.round, most - 1); return ['The franchise in Round ' + c.round, list.map((p) => pastRow(p, h('span', null, p.year, h('small', null, p.label)))), 'Every owner of ' + f.teamName(c.holder) + ', under the team name of that year. Points: first three seasons.', ranks(list)]; },
  titles: (f, v) => { const c = v.current ?? v.next[0], t = f.titles(c.holder); return [plural(t.length, 'UPS title'), t.slice(0, 6).map((x) => Row(x.year, x.name, null, x.earlier ? 'won under an earlier owner' : null)), `Won by the franchise that is now ${f.teamName(c.holder)}, under the team name of that season.`]; },
  league: (f, v, most) => ['UPS champions', f.champs(most).map((x) => Row(x.year, x.name)), 'Under the team name of that season. UPS was founded in 2010.'],
  feature: (f, v, most, item) => [item.title, [h('p', { class: 'dn-feature' }, item.text)], 'UPS Center coverage. Not an official result.'],
};
function Side(player, state, most) {
  if (!state.slot || !player.facts.has(state.slot, player.view, player.feature)) return null;
  const [title, rows, note, research = null] = PANELS[state.slot](player.facts, player.view, most, player.feature), name = SLOTS.find(([id]) => id === state.slot)[1];
  const coverage = state.slot === 'feature';   // coverage never looks like a fact, and neither looks like an official pick
  return h('aside', { class: 'dn-side', 'aria-label': coverage ? 'Editorial coverage' : 'Draft context' }, h('div', { class: 'dn-ctx is-' + state.slot }, h('div', { class: 'dn-ctx-h' }, coverage ? h('b', { class: 'dn-ed-tag' }, 'Editorial') : Label('Draft context', true),
    state.slotCount > 1 ? h('span', { class: 'dn-dots', role: 'img', 'aria-label': `${name}, ${state.slotAt + 1} of ${state.slotCount}` }, Array.from({ length: state.slotCount }, (_, i) => h('i', { class: i === state.slotAt ? 'is-on' : null }))) : null),
  h('h2', null, title), rows, h('p', { class: 'dn-src' }, note), research));
}

// ---------- the main area ----------
const where = (f, v, s) => line('Round ' + s.round, 'Pick ' + s.pick, f.came(v, s));
function UpNext(f, v, list) { return h('div', { class: 'dn-next' }, h('div', { class: 'dn-cap' }, 'Up next'), h('ol', null, list.map((s) => h('li', null, h('span', null, s.label), f.teamName(s.holder))))); }
/** An earlier pick is still being checked, and the clock has gone on, as it has in MFL. */
function Checking(v, c) { const list = v.slots.filter((s) => s.index < c.index && s.playerId !== null && !counts(v, s)).map((s) => s.label); return list.length ? h('div', { class: 'dn-chk' }, `${list.length > 3 ? plural(list.length, 'earlier pick') : list.join(', ')} ${list.length === 1 ? 'is' : 'are'} still being checked.`) : null; }
function Board({ facts: f, view: v, pace, feed }, clock) {
  const hurried = feed.kind === 'replay' && pace !== 'real';
  const c = v.current, since = v.official.find((p) => p.at === v.clockFrom);
  return h('section', { class: 'dn-main', 'aria-label': 'On the clock' }, Label('On the clock'), h('div', { class: 'dn-fc' }, Mono(c.holder, f.teamName(c.holder)), h('div', null, h('div', { class: 'dn-fn' }, f.teamName(c.holder)), h('div', { class: 'dn-fs' }, where(f, v, c)), Checking(v, c))),
    h('div', { class: 'dn-el' }, h('div', null, h('div', { class: 'dn-cap' }, v.lost ? 'Elapsed when last checked' : 'Elapsed' + (hurried ? ' · replay sped up' : '')), clock, h('div', { class: 'dn-cs' }, since ? `since ${since.label} was confirmed at ${clockAt(since.at)}` : v.clockFrom === null ? 'The start time isn’t on record' : (v.clockFrom === v.opensAt ? 'since the draft opened at ' : 'since the last pick was entered at ') + clockAt(v.clockFrom))), v.next.length ? UpNext(f, v, v.next.slice(0, 3)) : null));
}
function Before({ facts: f, view: v }) {
  const c = v.next[0], rounds = new Set(v.slots.map((s) => s.round)).size;
  return h('section', { class: 'dn-main', 'aria-label': 'Before the draft' }, Label('Coming up'), h('div', { class: 'dn-fn is-first' }, `${v.year} Rookie Draft`), h('div', { class: 'dn-fs' }, line(plural(rounds, 'round'), plural(v.total, 'pick'), plural(new Set(v.slots.map((x) => x.holder)).size, 'franchise'))),
    h('div', { class: 'dn-el' }, h('div', { class: 'dn-first' }, h('div', { class: 'dn-cap' }, 'First on the clock'), h('div', { class: 'dn-fc' }, Mono(c.holder, f.teamName(c.holder), 'is-small'), h('div', null, h('div', { class: 'dn-h2' }, f.teamName(c.holder)), h('div', { class: 'dn-cs' }, where(f, v, c))))), UpNext(f, v, v.next.slice(1, 4))),
    h('p', { class: 'dn-cs' }, v.opensAt === null ? 'The start time isn’t on record.' : 'Starts at ' + timeLabel(v.opensAt) + '.'));
}
const Center = (...x) => h('section', { class: 'dn-cen' }, x);
/** A pick and its contract are two facts. Until MFL shows the contract, what's on screen is what the league's schedule says, and it says that. */
const contractOf = (c) => (c.state === 'failed' ? 'Not confirmed in MFL' : c.state === 'pending' ? 'Being checked in MFL' : `${moneyExact(c.salary)} a year, ${c.from}–${c.to}` + (c.state === 'scheduled' ? ' · scheduled' : ''));
const salaryOf = (year, n) => (n.sure ? '' : 'Scheduled ') + year + ' rookie salary';
const unsettled = (n) => [n.failed ? plural(n.failed, 'rookie contract') + ' not confirmed in MFL' : null, n.pending ? plural(n.pending, 'rookie contract') + ' being checked in MFL' : null, n.scheduled ? 'contracts not checked against MFL yet' : null].filter(Boolean).map((t) => ' · ' + t).join('');
function contractLine(c) { return c.state === 'failed' ? ['Not confirmed', 'The pick stands. MFL hasn’t shown its contract.'] : c.state === 'pending' ? ['Being checked', 'The pick stands. MFL hasn’t shown its contract yet.'] : [`${moneyExact(c.salary)} × ${plural(c.years, 'year')}`, line(`${c.from}–${c.to}`, c.option ? '4th-year option eligible' : 'no 4th-year option', c.state === 'applied' ? 'in MFL' : null)]; }
function Settle({ facts: f, view: v }, p, again, review) {
  const x = p.player, [c1, c2] = contractLine(p.contract);
  return [h('section', { class: 'dn-main', 'aria-label': 'The pick' }, review ? h('span', { class: 'dn-off is-review' }, 'Under review · the commissioner is checking this pick') : h('span', { class: 'dn-off' }, h('span', { 'aria-hidden': 'true' }, '✓ '), `${v.kind === 'rehearsal' ? 'Practice pick' : 'Official · confirmed by MFL'} · ${clockAt(p.at)}${again ? ' · shown again' : ''}`),
    h('div', { class: 'dn-pr' }, Headshot(x, '', p), h('div', null, h('div', { class: 'dn-fs' }, p.name + ' select'), h('div', { class: 'dn-pn' }, x.shown),
      h('dl', { class: 'dn-pf' }, (!x.name && !x.college && !x.nflDraft ? [['Pick', `${v.slots.find((s) => s.label === p.label).index + 1} of ${v.total}`], ['How it came', p.came ?? NA], ['Player details', NA]] : [['Position', x.pos ?? NA], ['NFL team', nfl(x)], ['NFL draft', drafted(x)], ['College', x.college ?? NA], ['Height · weight', size(x)], [x.bioAsOf ? 'Age (' + monthDay(x.bioAsOf) + ')' : 'Age', x.age ?? NA]]).map(([k, b]) => h('div', { class: b === NA ? 'is-na' : null }, h('dt', null, k), h('dd', null, b))))))),
  h('div', { class: 'dn-l3' }, h('div', { class: 'dn-l3-a' }, h('small', null, 'The pick'), h('b', null, p.label)), h('div', { class: 'dn-l3-b' }, h('b', null, x.shown), h('span', null, line(x.pos, x.college, p.name))), h('div', { class: 'dn-l3-c' + (p.contract.state === 'failed' ? ' is-bad' : '') }, h('small', null, p.contract.state === 'scheduled' ? 'Rookie contract · scheduled' : 'Rookie contract'), h('b', null, c1), h('span', null, c2)))];
}
const monthDay = (iso) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
// ---------- the middle of an announcement: short beats, one idea each. A cleared highlight would play here instead. ----------
const Beat = (name, left, ...right) => h('section', { class: 'dn-fcard is-beat', 'aria-label': name }, left, h('div', null, right));
const dayOf = (ms) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }).format(new Date(ms));
const BEATS = {
  facts: (player, p) => FactsCard(player, p),
  before: ({ facts: f }, p) => { const round = Number(p.label[0]), list = f.franchiseBefore(p.team, round); return Beat('The franchise in this round before', Mono(p.team, p.name, 'is-hs'), Label(`${p.name} · Round ${round} before`), h('div', { class: 'dn-vf is-rows' }, list.map((x) => pastRow(x, h('span', null, x.year, h('small', null, x.label))))), h('p', { class: 'dn-src' }, 'Every owner of the franchise, under the team name of that year. UPS points in the first three seasons.'), ranks(list)); },
  tonight: ({ facts: f, view: v }, p) => { const t = f.tonightAt(v, p.label), list = t.made.slice(-5), more = t.made.length - list.length; return Beat('The franchise tonight', Mono(p.team, p.name, 'is-hs'), Label(p.name + ' tonight'), h('div', { class: 'dn-h1' }, `${plural(t.made.length, 'pick')} · ${moneyExact(t.salary)} in rookie salary`),
    h('div', { class: 'dn-vf is-rows' }, list.map((x) => Row(x.label, x.player.shown + (x.player.pos ? ' ' + x.player.pos : ''), moneyExact(x.contract.salary), line(x.player.nflName, x.came))), t.left.length ? Row(word('Still to come'), toCome(t.left, 6)) : null), h('p', { class: 'dn-src' }, 'From MFL draft results. Rookie salary from the league’s schedule.' + (more > 0 ? ' Latest five shown.' : ''))); },
  journey: ({ facts: f, view: v }, p) => { const j = f.journey(v, p.label), night = v.official[0] ? dayOf(v.official[0].at) : null, last = j.steps.length - 1; return h('section', { class: 'dn-full is-way', 'aria-label': 'How the pick got here' }, Label(`How pick ${p.label} got here`), h('div', { class: 'dn-h1' }, `${plural(j.trades, 'trade')} brought it to ${p.name}`),
    h('ol', { class: 'dn-way' + (last > 4 ? ' is-long' : '') }, j.steps.map((s, i) => h('li', { class: i === last ? 'is-last' : null }, Mono(s.id, s.name, 'is-step'), h('strong', null, s.name), h('span', null, s.at === null ? 'Had it first' : dayOf(s.at) === night ? 'Draft night, ' + clockAt(s.at) : 'Traded ' + dayOf(s.at))))), h('p', { class: 'dn-src' }, `From the league’s trade record. Team names of the ${v.year} season.`)); },
  trend: ({ facts: f, view: v }, p) => { const t = f.positionTrend(v, p.label); return Beat('The position so far', Headshot(p.player), Label(t.group + ' so far'), h('div', { class: 'dn-h1' }, `${t.rows[0].count} of the first ${t.n} picks`),
    h('div', { class: 'dn-vf is-run' }, t.rows.map((r, i) => h('div', { class: i ? null : 'is-now' }, h('b', null, r.year), h('span', { class: 'dn-sq', role: 'img', 'aria-label': `${r.count} of ${t.n}` }, r.marks.map((m) => h('i', { class: m ? 'is-on' : m === null ? 'is-out' : null }))), h('b', null, r.count)))), h('p', { class: 'dn-src' }, `The first ${t.n} picks of each rookie draft, in order.` + (t.unknown ? ` ${plural(t.unknown, 'pick')} in ${v.year} ${t.held ? 'under review or ' : ''}with no position on record.` : ''))); },
};
function FactsCard({ facts: f }, p) {
  const x = p.player, c = p.contract, rows = [['NFL draft', x.nflDraft ? drafted(x, true) + ' · ' + nfl(x) : null], ['NFL team', x.nflDraft ? null : nfl(x)], ['College', x.college], ['Position', POSITION[x.pos] ?? x.pos], ['Height · weight', x.height || x.weight ? size(x, ' lb') : null], ['How the pick came', p.chain && p.chain.length > 2 && p.chain.length < 5 ? p.chain.join(' → ') : p.came], ['Rookie contract', contractOf(c)]];
  return h('section', { class: 'dn-fcard', 'aria-label': 'The facts' }, Headshot(x), h('div', null, Label(x.shown + ' · the facts'), h('dl', { class: 'dn-vf' }, rows.filter(([, b]) => b).map(([k, b]) => h('div', null, h('dt', null, k), h('dd', null, b))))));
}
const Tile = (p) => { if (p.review) p = { ...p, player: null, held: true }; return h('li', { class: p.player ? null : 'is-out' }, h('b', null, p.label), h('div', null, h('strong', null, p.player ? p.player.shown + (p.player.pos ? ' ' + p.player.pos : '') : p.held ? 'Under review' : 'No pick on record'), h('span', null, line(p.name, p.player ? (p.contract.state === 'failed' ? 'contract not confirmed' : moneyExact(p.contract.salary)) : null)))); };
const Grid = (list) => h('ol', { class: 'dn-grid' }, list.map(Tile));
/** The same count everywhere: picks used by a franchise other than the one "via" names. */
const Moved = (t) => [`${t.count} of ${t.of}`, 'Picks made by a team other than the original one'];
const Kpi = (rows) => h('dl', { class: 'dn-kpi' }, rows.map(([a, b]) => h('div', null, h('dd', null, a), h('dt', null, b))));
const byPosition = (t) => 'By position · ' + [...t.rows.map((r) => r.pos + ' ' + r.n), t.unknown ? 'not on record ' + t.unknown : null].filter(Boolean).join(' · ');
function Recap({ facts: f, view: v }, round) {
  const r = f.roundRecap(v, round);
  return h('section', { class: 'dn-full', 'aria-label': 'Round recap' }, Label('Round ' + round + ' is complete'), Kpi([[r.trends.total, v.kind === 'rehearsal' ? 'Practice picks' : 'Official picks'], r.traded === null ? null : Moved(r.traded), [r.trends.commissioner, 'Entered by the commissioner'], [moneyExact(r.salary), salaryOf(v.year, r.contracts)]].filter(Boolean)),
    h('p', { class: 'dn-cap' }, byPosition(r.trends) + (r.from ? ' · ' + clockAt(r.from) + ' to ' + clockAt(r.to) : '') + unsettled(r.contracts)), Grid(r.picks));
}
const Group = ({ facts: f, view: v }, labels) => h('section', { class: 'dn-full', 'aria-label': 'Picks just in' }, Label('Just in · ' + plural(labels.filter((l) => !v.review.has(l)).length, 'pick')), h('div', { class: 'dn-h1' }, 'The picks are in'), Grid(f.picksAt(v, labels)));
const Correction = ({ facts: f, view: v }, labels) => h('section', { class: 'dn-cen is-note' }, h('div', { class: 'dn-k' }, 'Correction'), h('div', { class: 'dn-h' }, labels.length === 1 ? 'Pick ' + labels[0] : plural(labels.length, 'pick')), h('div', { class: 'dn-sb' }, `MFL’s record changed. ${labels.length === 1 ? 'That pick isn’t' : 'Those picks aren’t'} official any more.` + (v.current ? ` ${f.teamName(v.current.holder)} on the clock at ${v.current.label}.` : '')));
const Paused = ({ facts: f, view: v }) => Center(h('div', { class: 'dn-k' }, 'The show is paused'), h('div', { class: 'dn-h' }, v.current ? f.teamName(v.current.holder) : v.done ? 'The draft is complete' : 'Rookie Draft'), h('div', { class: 'dn-sb' }, v.current ? `on the clock at ${v.current.label}. The draft goes on.` : 'Back soon.'));
/** The franchise's own night: the same page for all twelve. */
export function FranchiseRecap(f, v, id, { headingLevel = 'div' } = {}) {
  const t = f.tonight(v, id);
  return h('section', { class: 'dn-full', 'aria-label': t.name + ' recap' }, Label('Franchise recap'), h('div', { class: 'dn-fc' }, Mono(id, t.name, 'is-mid'), h('div', null, h(headingLevel, { class: 'dn-h1' }, t.name), h('div', { class: 'dn-fs' }, line(plural(t.made.length, 'pick'), moneyExact(t.salary) + ' in ' + (t.contracts.sure ? '' : 'scheduled ') + v.year + ' rookie salary', t.away.length ? plural(t.away.length, 'own pick') + ' traded away' : null)))),
    t.made.length ? h('ol', { class: 'dn-grid is-franchise' }, t.made.map((p) => h('li', null, h('b', null, p.label), h('div', null, h('strong', null, p.player.shown + (p.player.pos ? ' ' + p.player.pos : '')), h('span', null, line(p.player.nflName, p.player.college, p.came)), h('span', null, contractOf(p.contract)))))) : h('p', { class: 'dn-fs' }, 'No picks in this draft.'));
}
function End(player, ids, page) {
  const { facts: f, view: v } = player, i = page % (ids.length + 1);
  if (i) return FranchiseRecap(f, v, ids[i - 1]);
  const r = f.report(v, ids);
  return h('section', { class: 'dn-full is-report', 'aria-label': 'Draft report' }, h('span', { class: 'dn-off' }, h('span', { 'aria-hidden': 'true' }, '✓ '), v.kind === 'rehearsal' ? 'Practice results' : 'Official · MFL draft results'), h('div', { class: 'dn-h1' }, `${v.year} Rookie Draft`),
    Kpi([[r.made, 'Selections confirmed'], Moved(r.traded), [r.commissioner, 'Entered by the commissioner'], [moneyExact(r.salary), salaryOf(v.year, r.contracts) + ', all franchises']]), h('p', { class: 'dn-cap' }, byPosition(r.trends) + (r.held ? ' · ' + plural(r.held, 'pick') + ' under review' : '') + unsettled(r.contracts)),
    h('p', { class: 'dn-cap' }, 'Franchise recaps'), h('ul', { class: 'dn-rt' }, r.teams.map((t) => h('li', null, h('b', null, t.name), h('span', null, h('strong', null, plural(t.made.length, 'pick')), ' · ' + moneyExact(t.salary)), h('span', null, t.made[0] ? `First: ${t.made[0].label} ${t.made[0].player.shown}` : 'No picks')))),
    h('p', { class: 'dn-ed' }, h('b', null, 'Editorial'), 'Stories, surprises and comparisons are in UPS Wire and UPS Center, labeled as coverage. No grades.'));
}

// ---------- always there: who is up, the twelve franchises, the official picks ----------
function Strip({ facts: f, view: v }, state, ids) {
  return h('ul', { class: 'dn-strip', 'aria-label': 'All twelve franchises' }, ids.map((id) => {
    const now = v.current?.holder === id, made = counted(v).filter((p) => p.holder === id && !state.hidden.includes(p.label)).length, next = v.slots.find((s) => s.holder === id && s.playerId === null);
    return h('li', { class: now ? 'is-now' : null }, h('b', { 'aria-hidden': 'true' }, codeOf(f.teamName(id))), h('span', null, f.teamName(id)), h('em', { class: 'dn-strip-n' }, made + ' made'), h('em', null, now ? 'On the clock' : next ? 'Next ' + next.label : 'No picks left'));
  }));
}
function Ticker({ facts: f, view: v }, state) {
  const seen = counted(v).filter((p) => !state.hidden.includes(p.label)).slice(-5).reverse();
  return h('div', { class: 'dn-tick' }, h('b', null, v.kind === 'rehearsal' ? 'Practice picks' : 'Official picks'), h('ol', null, seen.length ? f.picksAt(v, seen.map((p) => p.label)).map((p) => h('li', null, h('i', null, p.label), `${p.name} · ${p.player.shown}${p.player.pos ? ' ' + p.player.pos : ''}`)) : h('li', null, 'No picks yet')));
}
function notices({ facts: f, view: v }, state) {
  const out = [];
  if (v.lost) out.push(['is-lost', `Connection to MFL lost. Last checked at ${clockAt(v.readAt)}. Picks made since then aren’t shown yet.`]);
  else if (v.checking) out.push(['is-lost', 'Checking with MFL. The board may change.']);
  for (const label of v.waiting) out.push(['is-wait', `A pick at ${label} is waiting for MFL to confirm it. It isn’t official yet.`]);
  for (const [label, why] of v.held) out.push(['is-wait', `Pick ${label} is under review and isn’t shown as official. ${why}`]);
  for (const label of state.review) if (!v.held.has(label)) out.push(['is-wait', `Pick ${label} is under review by the commissioner.`]);
  return out.slice(state.part === 'settle' ? -1 : -2);
}
const BUGS = { replay: 'Replay', rehearsal: 'Rehearsal', live: 'Live' };

/** monitor: a small copy inside the controls page. tools: what to put in the corner bar. ids: the twelve franchises in their order. */
export function createStage({ ids, monitor = false, tools = null } = {}) {
  const clock = h('div', { class: 'dn-clk', 'aria-hidden': 'true' }), track = h('div', { class: 'dn-trk' }), bug = h('span', { class: 'dn-bug' }), year = h('small'), note = h('div', { class: 'dn-notes', role: monitor ? null : 'status' }), body = h('div', { class: 'dn-body' }), foot = h('div', { class: 'dn-foot' });
  const title = h(monitor ? 'div' : 'h1', { class: 'dn-dn', id: monitor ? null : 'ups-h1', tabindex: monitor ? null : '-1' }, 'Draft Night', year), band = h('div', { class: 'dn-band', hidden: true }, h('b', null, 'Rehearsal'), 'Nothing here reaches MFL, Discord or the league');
  const stage = h('div', { class: 'dn-stage' }, band, h('header', { class: 'dn-top' }, h('span', { class: 'dn-ups', 'aria-hidden': 'true' }, 'UPS'), title, tools, track, bug), note, body, foot), node = h('div', { class: 'dn-show' + (monitor ? ' is-monitor' : ' is-tv'), id: monitor ? null : uid('dn') , inert: monitor }, stage);
  let was = '', wasPick = '', noted = '';
  const ready = new Map();   // artwork for whoever is up soon, loaded before it's needed
  function draw(from, state = from.show.state(from.now)) {
    const player = { facts: from.facts, feature: from.feature, feed: from.feed, pace: from.pace, view: withReview(from.view, state.review) }, { facts: f, view: v } = player, hc = document.documentElement.classList.contains('ups-theme-hc');
    for (const [c, on] of [['ups-theme-hc', hc], ['ups-theme-dark', !hc], ['is-rehearsal', v.kind === 'rehearsal']]) node.classList.toggle(c, on);
    band.hidden = v.kind !== 'rehearsal';
    if (v.clockFrom !== null && v.current) clock.textContent = clockText((v.lost ? v.readAt : v.at) - v.clockFrom); else clock.textContent = '–:––';
    const { seconds, waiting, behind, muted, ...rest } = state, key = JSON.stringify([rest, v.official.length, v.official.at(-1)?.playerId, v.current?.label, v.current?.holder, v.lost, v.checking, v.waiting, [...v.held], v.contracts, v.done, v.open, v.next[0]?.label]);
    if (key === was) return node;
    if (!monitor) for (const s of [v.current, ...v.next.slice(0, 3)]) if (s && !ready.has(s.holder)) ready.set(s.holder, mark(s.holder, f.teamName(s.holder)));
    const pickNow = state.phase + (state.label ?? '') + (state.part ?? '') + (state.round ?? ''), moved = pickNow !== wasPick; was = key; wasPick = pickNow;
    year.textContent = v.year + ' Rookie Draft'; bug.textContent = state.phase === 'end' && v.kind !== 'rehearsal' && !v.held.size && !v.review.size ? 'Final · ' + BUGS[v.kind].toLowerCase() : BUGS[v.kind]; bug.className = 'dn-bug is-' + v.kind;
    const shown = state.phase === 'pick' ? v.slots.find((s) => s.label === state.label) : v.current;
    track.replaceChildren(...(state.phase === 'end' ? [v.kind === 'rehearsal' ? 'Practice report' : 'Official report'] : shown ? ['Round ', h('b', null, shown.round), ' · Pick ', h('b', null, shown.pick), ' · ', h('b', null, shown.index + 1), ' of ' + v.total] : [v.total + ' picks']));
    if (v.current && (state.paused || state.phase !== 'board')) track.append(h('span', { class: 'dn-nowup' }, `On the clock: ${v.current.label} ${f.teamName(v.current.holder)}`));
    if (state.waiting) track.prepend(h('span', { class: 'dn-behind' }, plural(state.waiting, 'more pick') + ' in'));
    const lines = notices(player, state), said = JSON.stringify(lines);
    if (said !== noted) { noted = said; note.replaceChildren(...lines.map(([c, t]) => h('p', { class: c }, t))); }
    stage.dataset.phase = state.paused ? 'paused' : state.phase; stage.dataset.part = state.part ?? ''; stage.classList.toggle('has-notes', lines.length > 0);
    body.replaceChildren(...[draws(player, state)].flat(3).filter(Boolean)); body.classList.toggle('is-new', moved);
    foot.replaceChildren(Strip(player, state, ids), Ticker(player, state));
    return node;
  }
  function draws(player, state) {
    const { facts: f, view: v } = player;
    if (state.paused) return Paused(player);
    if (state.phase === 'pick') {
      const [p] = f.picksAt(v, [state.label]); if (!p) return v.current ? Board(player, clock) : null;
      const review = v.review.has(p.label);
      switch (review && state.part in BEATS ? 'settle' : state.part) {   // facts give way at once: while it's being checked, only the card with its badge says anything about it
        case 'sting': return h('section', { class: 'dn-sting' }, h('div', null, h('b', null, state.again ? 'The pick again' : 'The pick is in'), h('span', null, p.label + ' · ' + p.name)));
        case 'franchise': return Moment(p);
        case 'player': return h('section', { class: 'dn-cen is-player' }, Headshot(p.player, 'is-card', p), h('div', { class: 'dn-h' }, p.player.name ? p.player.shown : 'Selection confirmed'), h('div', { class: 'dn-sb' }, !p.player.name ? 'The player’s name isn’t on record' : line(p.player.pos ?? 'Position not on record', p.player.college, p.player.nflName)));
        case 'facts': case 'before': case 'tonight': case 'journey': case 'trend': return BEATS[state.part](player, p);
        default: { const slot = p.label, past = f.slotHistory({ round: Number(slot[0]), pick: Number(slot.slice(2)) }, notices(player, state).length ? 3 : 4); return [Settle(player, p, state.again, review), past.length ? h('aside', { class: 'dn-side', 'aria-label': 'Draft context' }, h('div', { class: 'dn-ctx' }, h('div', { class: 'dn-ctx-h' }, Label('Draft context', true)), h('h2', null, `At pick ${slot} before`), past.map((x) => pastRow(x)), h('p', { class: 'dn-src' }, 'UPS points in the first three seasons, from the league’s draft history. Team name of that year.'), ranks(past))) : null]; }
      }
    }
    if (state.phase === 'group') return Group(player, state.labels);
    if (state.phase === 'recap') return Recap(player, state.round);
    if (state.phase === 'correction') return Correction(player, state.labels);
    if (state.phase === 'end') return End(player, ids, state.page);
    return [state.phase === 'before' ? Before(player) : Board(player, clock), Side(player, state, 6)];
  }
  return { node, draw };
}

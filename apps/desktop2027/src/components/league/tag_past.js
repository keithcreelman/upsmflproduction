// League › History › Tags: every tag on record, season by season. What it cost, how it came out, and where he went next. A player's own page tells each contract by
// itself; what came after a tag is told only here. History only: nothing that works out today's tags or prices reads it (data/contract_history.js).
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { Identity } from '../identity/identity.js';
import { moneyExact, snapshotDateLabel } from '../../format/index.js';
import { franchiseById, SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { pastTeamName } from '../../data/past_team_names.js';
import { historyInfo, TAG_PRICES, tagHistory } from '../../data/contract_history.js';
import { openPlayerProfile } from '../player/profile.js';
import { fname } from './season_model.js';

const read = () => { try { return tagHistory(); } catch { return null; } };
/** false when this build has no history: the page then has no Tags view to offer. */
export const hasTagHistory = () => Boolean(read()?.length);

const TYPES = { franchise: 'Franchise', transition: 'Transition', offense: 'Offense', defense: 'Defense or kicker', none: 'Type not on record' };
/** Every way a tag can end, in the order they are counted: [key, name, what it means]. */
export const OUTCOMES = Object.freeze([
  ['expired', 'Kept, then ran out', 'His team kept him and the contract ended after the season.'], ['again', 'Kept, tagged again', 'His team kept him, and he was tagged again on the same contract the next season.'], ['extended', 'Kept, then extended', 'His team kept him and years were added.'],
  ['cut', 'Kept, cut after the auction', 'His team kept him through the auction and cut him later that season or summer.'], ['running', 'Kept, still under contract', 'He is on the tag now.'], ['lost', 'Won by another team', 'Another team won him in the tag auction. That is a new contract.'],
  ['dropped', 'Given up before the auction', 'His team tagged him, then let him go before the Free Agent Auction. He went back to the pool by choice, not because time ran out.'], ['withdrawn', 'Request taken back', 'Asked for, then taken back. He was never tagged.'], ['rejected', 'Request not valid', 'Asked for or shown, but never a valid tag.'], ['unknown', 'Not on record', 'How it came out isn’t on record.'],
]);
const SAID = Object.fromEntries(OUTCOMES.map(([key, name]) => [key, name])), PRICES = Object.fromEntries(TAG_PRICES.map(([key, from, to]) => [key, [from === null ? `Under ${moneyExact(to)}` : to === null ? `${moneyExact(from)} and up` : `${moneyExact(from)} to under ${moneyExact(to)}`, (v) => (from === null || v >= from) && (to === null || v < to)]]));
const NEXT = { auction: 'Won at auction', springAuction: 'Won in the spring auction', blindBid: 'Won on a blind bid', firstCome: 'Picked up as a free agent', claim: 'Claimed on waivers', commissioner: 'Placed on a roster', draft: 'Drafted' };
const paid = (t) => t.price ?? t.opening, small = (...text) => h('small', { class: 'muted hs-under' }, ...text), teamOf = (y, id, now) => (y >= now ? fname(id) : pastTeamName({ season: y, franchiseId: id, name: null }) ?? 'Team name not on record');
const EMPTY = Object.freeze({ season: 'all', team: 'all', type: 'all', outcome: 'all', price: 'all', who: '' });
/** The tags that fit every choice. team: the franchise that tagged him or, for a tag he was lost on, the one that won him. */
export const tagsFor = (tags, f) => { const who = f.who.trim().toLowerCase(); return tags.filter((t) => (f.season === 'all' || t.season === Number(f.season)) && (f.team === 'all' || t.franchiseId === f.team || t.wonBy === f.team) && (f.type === 'all' || (t.type ?? 'none') === f.type)
  && (f.outcome === 'all' || (f.outcome === 'kept' ? t.kept : f.outcome === 'row' ? t.inARow > 1 : t.result === f.outcome)) && (f.price === 'all' || (paid(t) !== null && PRICES[f.price][1](paid(t)))) && (!who || t.name.toLowerCase().includes(who))); };
/** Tags and players are counted apart: one player can be tagged more than once. */
export function tagCounts(tags) {
  const players = (list) => new Set(list.map((t) => t.playerId)).size, carried = tags.filter((t) => t.carried), top = [...carried].filter((t) => paid(t) !== null).sort((a, b) => paid(b) - paid(a))[0] ?? null;
  return { tags: carried.length, players: players(carried), asked: tags.filter((t) => ['withdrawn', 'rejected'].includes(t.result)).length, unknown: tags.filter((t) => t.result === 'unknown').length, kept: carried.filter((t) => t.kept).length, inARow: carried.filter((t) => t.inARow > 1).length, inARowPlayers: players(carried.filter((t) => t.inARow > 1)), top,
    by: OUTCOMES.map(([key, name, means]) => { const of = tags.filter((t) => t.result === key); return { key, name, means, tags: of.length, players: players(of) }; }).filter((r) => r.tags) };
}

export function TagsPast({ state, set, me, snapshot }) {
  const all = read(), now = snapshot?.season ?? 2026; if (!all?.length) return h('p', { class: 'muted' }, 'Tags from earlier seasons aren’t in this version of the site.');
  const f = state.tags ??= { ...EMPTY }, list = h('div', { class: 'tg-list' }), count = h('p', { role: 'status', class: 'muted cap' }), facts = h('div'), info = historyInfo();
  const pick = (id, label, key, options) => h('span', { class: 'hs-pick' }, h('label', { for: id, class: 'cap muted' }, label), h('select', { class: 'field', id, on: { change: (e) => { f[key] = e.target.value; draw(); } } }, options.map(([v, text]) => h('option', { value: v, selected: String(v) === f[key] }, text))));
  const has = (key) => new Set(all.map((t) => (key === 'type' ? t.type ?? 'none' : t[key]))), find = h('input', { type: 'search', class: 'field', id: 'tg-who', placeholder: 'Player', 'aria-label': 'Player', value: f.who, on: { input: (e) => { f.who = e.target.value; draw(); } } });
  const team = (y, id) => { const name = teamOf(y, id, now), same = name === fname(id); return h('span', { class: 'tg-team' }, Identity({ franchise: same ? franchiseById(id) : { id: null, name }, slot: 'tableCell' }), h('span', null, name)); };
  const chip = (text) => h('span', { class: 'tg-chip' }, text);
  /** How it came out, and where he went next: the one place that joins two contracts. */
  const outcome = (t) => [h('b', null, SAID[t.result]), t.inARow > 1 ? [' ', chip(t.sameContract ? `${t.inARow} seasons in a row` : `${t.inARow} seasons in a row, on a new contract`)] : null, t.proof ? [' ', chip({ requested: 'Requested', reconstructed: 'Reconstructed', disputed: 'Disputed', unknown: 'Unknown' }[t.proof])] : null,
    t.result === 'lost' ? small('By ', teamOf(t.season, t.wonBy, now), `, for ${moneyExact(t.price)}${t.decided ? `, ${snapshotDateLabel(t.decided)}` : ''}`) : t.next ? small(`${NEXT[t.next.how]} by `, teamOf(t.next.date.slice(0, 4) * 1, t.next.franchiseId, now), `${t.next.price ? ` for ${moneyExact(t.next.price)}` : ''}, ${snapshotDateLabel(t.next.date)}`) : null, t.note ? small(`${t.note.replace(/\.$/, '')}.`) : null];
  const cost = (t) => [paid(t) === null ? 'Not on record' : h('b', null, moneyExact(paid(t))), t.opening !== null && t.price !== null && t.opening !== t.price ? small(`Opened at ${moneyExact(t.opening)}`) : null];
  /** A phone keeps the choices and the totals folded, so the first tag is near the top. A wider page has room for both. */
  const phone = globalThis.innerWidth < 600, chosen = () => Object.keys(EMPTY).filter((k) => k !== 'who' && f[k] !== EMPTY[k]).length, more = h('summary', null, 'Filters');
  function draw() {
    const shown = tagsFor(all, f), placed = f.team === 'all' ? shown : shown.filter((t) => t.franchiseId === f.team), won = shown.length - placed.length, n = tagCounts(placed), narrowed = Object.keys(EMPTY).some((k) => f[k] !== EMPTY[k]);
    count.textContent = shown.length ? `${shown.length} of ${all.length} on record${narrowed ? ' fit these choices' : ''}.${won ? ` ${placed.length} tagged by this team, ${won} won from other teams. The totals count only its own.` : ''}` : 'Nothing on record fits these choices.'; clear.hidden = !narrowed; more.textContent = chosen() ? `Filters (${chosen()} chosen)` : 'Filters';
    const Fact = (v, label, more) => h('div', null, h('dt', null, label), h('dd', null, v, more ? h('small', null, more) : null));
    const totals = shown.length ? h('dl', { class: 'tg-facts' }, Fact(n.tags, 'Tags carried out', `${n.players} different ${n.players === 1 ? 'player' : 'players'}`), Fact(n.kept, 'Kept by their team', n.tags ? `${Math.round((n.kept / n.tags) * 100)}% of tags` : null), Fact(n.inARow, 'In back-to-back seasons', n.inARow ? `${n.inARowPlayers} different ${n.inARowPlayers === 1 ? 'player' : 'players'}` : null), Fact(n.asked, 'Asked for, not carried out', n.unknown ? `and ${n.unknown} not on record either way` : null), n.top ? Fact(moneyExact(paid(n.top)), 'Highest price', `${n.top.name}, ${n.top.season}`) : null) : null;
    const out = shown.length ? DataTable({ caption: 'How the tags came out', tableClass: 'dt-text hs-wide', rows: n.by, columns: [{ key: 'name', label: 'Outcome', id0: true, render: (r) => [r.name, small(r.means)] }, { key: 'tags', label: 'Tags', num: true, render: (r) => String(r.tags) }, { key: 'players', label: 'Players', num: true, render: (r) => String(r.players) }] }) : null, fold = (key, words, ...inside) => h('details', { class: 'tg-how', open: state[key] ? true : null, on: { toggle: (e) => { state[key] = e.currentTarget.open; } } }, h('summary', null, words), inside);
    facts.replaceChildren(...(!shown.length ? [] : phone ? [fold('tagsTotals', `Totals: ${n.tags} carried out, ${n.kept} kept`, about, totals, h('p', null, h('b', null, 'How they came out')), out)] : [totals, fold('tagsHow', 'How they came out', out)]));
    list.replaceChildren(...(shown.length ? [DataTable({ caption: 'Tags by season', tableClass: 'dt-text tg-table', mineKey: (t) => t.franchiseId === me, sort: { key: 'season', dir: 'desc' }, rows: shown, columns: [
      { key: 'season', label: 'Season', sortable: true, phone: 'lead', render: (t) => String(t.season) },
      { key: 'name', label: 'Player', id0: true, sortable: true, phone: 'name', sortValue: (t) => t.name.split(' ').slice(1).join(' '), render: (t) => [h('button', { type: 'button', class: 'fr-open fr-link', on: { click: (e) => openPlayerProfile(t.playerId, e.currentTarget) } }, t.name), t.pos ? ` ${t.pos}` : ''] },
      { key: 'price', label: 'Tag price', num: true, sortable: true, phone: 'figure', sortValue: paid, render: cost },
      { key: 'franchiseId', label: 'Tagged by', sortable: true, phone: 'under', sortValue: (t) => teamOf(t.season, t.franchiseId, now), render: (t) => [team(t.season, t.franchiseId), small(`${TYPES[t.type ?? 'none']}${t.type ? ' tag' : ''}`)] },
      { key: 'result', label: 'What happened', sortable: true, phone: 'under', sortValue: (t) => SAID[t.result], render: outcome }] })] : []));
  }
  const clear = h('button', { type: 'button', class: 'ubtn sm', on: { click: () => { state.tags = { ...EMPTY }; set({}, 'tg-who'); } } }, 'Clear choices'), seasons = [...has('season')].sort((a, b) => b - a), types = has('type'), results = has('result');
  const about = h('p', null, `Every tag on record, ${seasons.at(-1)} to ${seasons[0]}. A tag his own team kept carries on his contract; one another team won begins a new one.`);
  draw();
  return h('div', { class: 'tg' }, phone ? null : about,
    ((picks) => (phone ? h('div', { class: 'fo-controls tg-pick tg-one' }, find, h('details', { class: 'tg-more', open: chosen() ? true : null }, more, h('div', { class: 'tg-pick' }, picks)), clear) : h('div', { class: 'fo-controls tg-pick' }, find, picks, clear)))([pick('tg-season', 'Season', 'season', [['all', 'All seasons'], ...seasons.map((y) => [y, y])]), pick('tg-team', 'Team', 'team', [['all', 'All teams'], ...SIM_FRANCHISES.map((t) => [t.id, fname(t.id)])]), pick('tg-type', 'Type', 'type', [['all', 'All types'], ...Object.entries(TYPES).filter(([k]) => types.has(k))]),
      pick('tg-price', 'Price', 'price', [['all', 'Any price'], ...Object.entries(PRICES).map(([k, [name]]) => [k, name])]), pick('tg-out', 'Outcome', 'outcome', [['all', 'All outcomes'], ['kept', 'Kept by their team, all'], ['row', 'Back-to-back seasons'], ...OUTCOMES.filter(([k]) => results.has(k))])]),
    count, facts, list,
    h('details', { class: 'tg-how' }, h('summary', null, 'How tagging has worked'), h('ul', { class: 'pp-says' }, [['2011', 'The by-laws let a tagged player be tagged again and set no limit. No tag from that year is on record.'], ['2012 to 2019', 'One franchise tag and one transition tag a team. A player could be tagged again the next season. By 2019 the same team could tag him only once; when that limit began isn’t on record.'], ['2020', 'A player could be tagged twice at most, 10% more the first time and 20% more the second. Counting began that year. Voted in August 2019.'], ['2021 on', 'One offense tag and one defense or kicker tag a team. Once tagged, he can’t be tagged or extended again until he has gone through the Free Agent Auction. Voted in August 2020.']].map(([y, text]) => h('li', null, h('b', null, `${y}. `), text)))),
    info?.baseline && info.baseline !== info.version ? h('p', { class: 'muted cap' }, `From history version ${info.version}, proposed. The team is the one that tagged him, under its name that season.`) : null);
}

// Contract history on the player page. Today's contract first, then the earlier ones, newest first, each its own card: who had him, how it began, what it paid, how far
// it ran and how it ended. A card opens to its timeline and its salary for every season. What isn't confirmed says so beside that very figure, and what isn't on record
// is said to be missing, never guessed. History only: today's figures come from MFL, and no other part of the site reads this (data/contract_history.js).
import { h } from '../../lib/dom.js';
import { careerFrom, coverage, grouped, historyInfo, MOVES, seasonOf, tradesIn } from '../../data/contract_history.js';
import { changesThisSeason } from '../../data/contract_facts.js';
import { pastTeamName } from '../../data/past_team_names.js';
import { contractType, dateLabel, moneyExact, snapshotDateLabel } from '../../format/index.js';
import { KINDS } from '../../data/contract_log.js';
import { dataOf } from './facts.js';
import { ActionTag, actionKey } from '../front_office/action_tag.js';
import { Identity } from '../identity/identity.js';
import { thenPays } from '../../data/contract_text.js';

let newestFirst = true;   // the reader's choice, for as long as the page is open

const mu = (t) => h('span', { class: 'pp-mu' }, t), under = (t) => (t ? h('small', { class: 'pp-under' }, t) : null), list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
/** Today's contract type, in the site's own words. */
const typeNow = (status) => { const t = contractType(status); return t.recognized ? t.label : status || 'Contract'; };
const plural = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`, span = (a, b) => (a === b ? String(a) : `${a}–${String(b).slice(2)}`);
/** 2011, 2012, 2015 -> '2011–12, 2015' */
const runs = (years) => { const out = []; for (const y of years) { const last = out.at(-1); if (last?.[1] === y - 1) last[1] = y; else out.push([y, y]); } return out.map(([a, b]) => span(a, b)).join(', '); };
/** A moment this season, with its year like every other date here. */
const stamp = (at) => `${dateLabel(at * 1000).replace(/^\w+ /, '')}, ${new Date(at * 1000).getUTCFullYear()}`;
const inside = (t) => t.replace(/^Between/, 'between');
const day = (e) => (e.date ? snapshotDateLabel(e.date) : e.from ? `Between ${snapshotDateLabel(e.from)} and ${snapshotDateLabel(e.to)}` : String(e.season));

const BEGAN = {
  auction: ['Auction', 'Won in the Free Agent Auction'], blindBid: ['Blind bid', 'Won on a blind bid'], firstCome: ['Free agent', 'Picked up as a free agent'], draft: ['Rookie Draft', 'Drafted in the UPS Rookie Draft'], springAuction: ['Spring auction', 'Won in the spring auction'],
  claim: ['Waiver claim', 'Claimed on waivers'], commissioner: ['Added by the commissioner', 'Placed on the roster by the commissioner'],
};
const WORD = { reconstructed: 'Reconstructed', disputed: 'Disputed', unknown: 'Unknown' };
const PROOF = { requested: 'The request is on file. MFL’s record doesn’t show this step by itself.', disputed: 'The records disagree about this step.', reconstructed: 'Reconstructed. No single record states it.' };
const MEANING = [['Confirmed', 'MFL’s own record states it, and nothing on file disagrees.'], ['Reconstructed', 'No single record states it. It is worked out from forum posts, contract forms, the league’s logs and the seasons around it.'], ['Disputed', 'Two records disagree, and it isn’t settled which is right. Both are shown.'], ['Unknown', 'Nothing on record says. It is left out, never guessed.']];
const worst = (all) => ['unknown', 'disputed', 'reconstructed'].find((k) => all.includes(k)) ?? null, once = (all) => all.filter((v, i) => v !== null && v !== all[i - 1]);

/** The section. kit: the page's own Section, table and cells, so it looks like every other one. */
export function ContractHistory(x, { Section, table, cells, teamName, playerName, level, upsPick }) {
  const { p, index } = x, c = p.contract, season = index.season; let info = null; try { info = historyInfo(); } catch { /* careerFrom says so below */ }
  /** This season's changes, from the live log. An older year's entries aren't today's. */
  const changed = changesThisSeason(p.id).filter((r) => seasonOf(new Date(r.at * 1000).toISOString().slice(0, 10)) === season);
  const read = info && season - 1 > info.last ? x.facts.contracts() : null, career = careerFrom({ playerId: p.id, now: c, season, moves: p.moves, extended: changed.some((r) => r.kind === 'extension'), league: dataOf(read)?.seasons ?? null });
  const { contracts, later, ownLater } = career, teamThen = (y, id) => (!id ? 'Team not on record' : y >= season ? teamName(id) : pastTeamName({ season: y, franchiseId: id, name: null }) ?? 'Team name not on record');
  if (!c && !contracts.length && !later.length && career.state !== 'failed') return null;
  const title = 'Contract history', H = (t) => h(`h${level + 1}`, null, t);
  if (career.state === 'failed') return Section(title, null, h('p', { class: 'pp-p' }, 'Contracts from earlier seasons aren’t available right now.'));
  if (career.state === 'none') return Section(title, null, h('p', { class: 'pp-p' }, 'Contracts from earlier seasons aren’t in this version of the site.'));


  // ---------- one contract ----------
  const Fact = (label, ...body) => h('div', { class: 'pp-fact' }, h('div', { class: 'pp-mu' }, label), h('div', null, ...body)), by = (y, id) => (id ? ` by ${teamThen(y, id)}` : '');
  const money = (v) => (v === null ? 'Unknown' : moneyExact(v)), then = (all, say) => (all.length ? all.map(say).join(', then ') : 'Unknown');
  const isNow = (k) => career.current === k.id, final = (k) => [...k.events].reverse().find((e) => e.now && ['extension', 'mym', 'pickupMulti', 'tag', 'tagLost', 'paused'].includes(e.kind))?.now ?? k.seasons.at(-1)?.parts.at(-1).final ?? k.final;
  /** The season it ended in, when that season isn't reviewed yet and he was still on the team once it had begun. */
  const heldInto = (k) => (!k.unreviewed && k.end?.date && k.end.season > info.last && k.end.date >= `${k.end.season}-09-09` ? k.end.season : null);
  const years = (k) => { const s = k.seasons.map((r) => r.season), a = s[0] ?? k.first, b = heldInto(k) ?? s.at(-1) ?? k.first; return isNow(k) ? `${a} to now` : span(a, b); };
  /** Every team that held it, in order: who began it, who it moved to, and who has it now. */
  const heldBy = (k) => { const all = [[k.first, k.franchiseId], ...k.events.filter((e) => MOVES.has(e.kind)).map((e) => [e.season, e.franchiseId]), ...(k.events.some((e) => MOVES.has(e.kind)) ? [] : k.seasons.flatMap((s) => s.parts.map((q) => [s.season, q.franchiseId]))), isNow(k) ? [season, p.franchiseId] : null].filter((t) => t?.[1]); return all.filter(([, id], i) => id !== all[i - 1]?.[1]); };
  function teamsOf(k) {
    const held = heldBy(k), n = new Set(held.map(([, id]) => id)).size, name = ([y, id], i) => (isNow(k) && i === held.length - 1 ? teamName(id) : teamThen(y, id)); if (!held.length) return 'Team not on record';
    if (n === 1) { const then = teamThen(...held[0]), now = isNow(k) ? teamName(p.franchiseId) : then; return then === now ? then : `${then}, now ${now}`; }
    return held.length <= 3 && n === 2 ? held.map(name).join(', then ') : isNow(k) ? `${teamName(p.franchiseId)}, after ${n - 1} others` : `${name(held[0], 0)} and ${n - 1} more`;
  }
  /** A franchise that only changed its name while it had him didn't trade him, and the page says so. */
  const renamed = (k) => { const run = [...k.seasons.flatMap((s) => s.parts.map((q) => [s.season, q.franchiseId])), ...(isNow(k) ? [[season, p.franchiseId]] : [])].filter(([, id]) => id).map(([y, id]) => [id, teamThen(y, id)]); return [...new Set(run.map(([id, name], i) => (i && run[i - 1][0] === id && run[i - 1][1] !== name ? `${run[i - 1][1]} and ${name} are the same franchise under two names.` : null)).filter(Boolean))]; };
  function first(k) {
    const o = k.original; if (k.final === null || !o.length) return 'Its length and salary aren’t on record.'; const n = k.final - k.first + 1, over = `(${span(k.first, k.final)})`, pays = o.filter((v) => v !== null);
    const said = !pays.length ? `${plural(n, 'year')} ${over}${k.price === null ? '. The salary isn’t on record.' : `, won for ${money(k.price)}`}` : pays.length < o.length ? `${plural(n, 'year')} ${over}, starting at ${money(o[0])}. The later salaries first agreed aren’t in this history.` : new Set(o).size === 1 ? `${plural(n, 'year')} at ${money(o[0])}${n > 1 ? ' a year' : ''} ${over}` : `${plural(n, 'year')} ${over}: ${o.map((v, i) => `${money(v)} in ${k.first + i}`).join(', ')}`;
    return [said, k.assumed ? under('No length is on record. One year is what a contract gets by rule.') : null];
  }
  /** A team as it was that season: today's logo only while it still has that name, otherwise that season's initials. */
  const Logo = (y, id, slot = 'tableCell') => { const name = teamThen(y, id); return Identity({ franchise: { id: id && name === teamName(id) ? id : null, name }, slot }); };
  /** One thing that happened. act: a kind of contract action, which has its own color. */
  const step = (at, when, what, lines = [], more = {}) => ({ at, when, what, lines: lines.filter(Boolean), ...more });
  const liveSteps = (rows) => rows.map((r) => step(new Date(r.at * 1000).toISOString().slice(0, 10), stamp(r.at), r.kind === 'myac' ? `Signed through ${season + r.now.years.length - 1}` : KINDS[r.kind] ?? 'Changed', [r.kind === 'myac' ? 'Years added before the season.' : null, `${r.now.years.map((v, i) => `${moneyExact(v)} in ${season + i}`).join(', ')}.`], { act: actionKey(r.kind) }));
  function changes(k) {
    const raised = k.events.filter((e) => e.kind === 'salaryNow'), used = new Set(), extra = (e) => { const r = raised.find((q) => !used.has(q) && q.date === e.date && q.from === e.from); if (r) used.add(r); return r ? `His ${r.season} salary went from ${money(r.was)} to ${money(r.now)}.` : null; };
    const pay = (e) => (e.salaries.length ? `${e.salaries.map((s) => `${money(s.salary)} in ${s.season}`).join(', ')}.` : null), say = {
      extension: (e) => [`Extended through ${e.now}`, pay(e), extra(e)], restructure: (e) => ['Restructured', pay(e), extra(e)], mym: (e) => { const x = extra(e); return [`MYM through ${e.now}`, pay(e), x, pay(e) || x ? null : 'Years added during the season, at the same salary.']; }, pickupMulti: (e) => [`Signed through ${e.now}`, 'Years added before the season.', pay(e), extra(e)],
      tag: (e) => [`Tagged for ${e.now}${e.amount ? ` at ${money(e.amount)}` : ''}`], tagLost: (e) => [`Tagged${by(e.season, e.franchiseId)}, then won in the tag auction${by(e.season, e.fromId)}${e.amount ? ` for ${money(e.amount)}` : ''}`], paused: (e) => ['Season paused by a suspension', `He was paid half, and the contract moved back a year, through ${e.now}.`],
      restored: () => ['Cut, then restored'], salaryNow: (e) => [`Salary changed for ${e.season}`, `From ${money(e.was)} to ${money(e.now)}.`],
    }, order = [...k.events.filter((e) => !MOVES.has(e.kind) && e.kind !== 'salaryNow'), ...raised];
    const told = order.map((e) => (e.kind === 'salaryNow' && used.has(e) ? null : [e, say[e.kind](e)])).filter(Boolean).sort(([a], [b]) => (a.date ?? a.from ?? `${a.season}`).localeCompare(b.date ?? b.from ?? `${b.season}`));
    const past = told.map(([e, [what, ...more]]) => step(e.date ?? e.from ?? `${e.season}`, `${day(e)}${['tagLost', 'restored'].includes(e.kind) ? '' : by(e.season, e.franchiseId)}`, what, more, { act: e.kind === 'tagLost' ? 'tag' : actionKey(e.kind), proof: e.proof ?? null, team: e.franchiseId }));
    const live = isNow(k) ? liveSteps(changed) : [];
    return [...past, ...live];
  }
  const HANDED = { trade: 'Traded to', dispersal: 'Taken in the dispersal draft by', split: 'Moved in the 2019 ownership split to', unlogged: 'Moved, with no trade logged, to', commissionerMove: 'Moved by the commissioner to' };
  function trades(k) {
    const old = k.events.filter((e) => MOVES.has(e.kind)).map((e) => step(e.date ?? e.from ?? `${e.season}`, day(e), `${k.events.some((t) => t.kind === 'tagLost' && t.season === e.season && t.fromId === e.franchiseId && t.franchiseId === e.fromId) ? 'Went after the tag auction to' : HANDED[e.kind]} ${teamThen(e.season, e.franchiseId)}`, [], { logo: [e.season, e.franchiseId] }));
    const since = isNow(k) ? tradesIn(p.moves).filter(([at]) => new Date(at * 1000).toISOString().slice(0, 10) > info.asOf).map(([at, id]) => step(new Date(at * 1000).toISOString().slice(0, 10), stamp(at), `Traded to ${teamName(id)}`, [], { logo: [season, id] })) : [];
    return [...old, ...since];
  }
  function ended(k) {
    const e = k.end; if (!e) return isNow(k) ? null : `He was still under this contract on ${snapshotDateLabel(info.asOf)}, when this history was last checked. ${c ? 'How it ended isn’t in it yet' : 'MFL’s copy here doesn’t have him on a team'}`; const last = final(k), left = last !== null && last >= e.season, more = left && last > e.season ? `, with a contract through ${last}` : '';
    return { cut: `Cut${more}`, expired: `Contract ended after ${last ?? 'the'}${last ? '' : ' season'}`, unlogged: left && last > e.season ? `Off the roster${more}. How isn’t on record` : `Contract ended after ${last}`, commissioner: `Removed by the commissioner${more}`, freeUndated: 'Off the league’s rosters at no cost', expiredEarly: `Released as expired${more}`, newOwner: 'Cut at no cost by the team’s new owner', tagDropped: 'Dropped at no cost before the auction', replaced: 'Replaced by a new contract' }[e.kind];
  }
  /** The contract actions it went through, each in its own color, and how often. A trade has no color, so it is only counted. */
  const TOLD = [['extension', 'extend', 'Extended'], ['restructure', 'restructure', 'Restructured'], ['mym', 'mym', 'MYM'], ['tag', 'tag', 'Tagged'], ['tagLost', 'tag', 'Tagged and lost']];
  function Actions(k) {
    const count = (kind) => k.events.filter((e) => e.kind === kind).length + (isNow(k) ? changed.filter((r) => r.kind === kind).length : 0), went = trades(k), moved = went.length, verb = went.every((s) => s.what.startsWith('Traded')) ? 'Traded' : 'Moved';
    const tags = [...(k.tagged ? [ActionTag('tag', 'done', kept(k) ? 'Tagged' : 'Tag auction')] : []), ...TOLD.map(([kind, act, word]) => { const n = count(kind); return n ? ActionTag(act, 'done', n > 1 ? `${word} ${n} times` : word) : null; })].filter(Boolean), words = [count('pickupMulti') ? 'Years added' : null, count('paused') ? 'Season paused' : null, moved ? `${verb} ${moved === 1 ? 'once' : `${moved} times`}` : null, k.rulings.length ? 'Commissioner ruling' : null].filter(Boolean);
    return tags.length || words.length ? h('div', { class: 'pk-acts' }, tags, words.map((w) => h('span', { class: 'pk-word' }, w))) : null;
  }
  const OUT = { cut: 'Cut', expired: 'Expired', unlogged: 'Expired', commissioner: 'Removed', freeUndated: 'Released', expiredEarly: 'Released', newOwner: 'Cut', tagDropped: 'Dropped', replaced: 'Replaced' };
  const outcome = (k) => (isNow(k) ? 'Now' : !k.end ? 'Not known' : k.seasons.length || (k.unreviewed && k.end.date >= `${k.first}-09-09`) ? OUT[k.end.kind] : `${OUT[k.end.kind]}${(k.end.date ?? k.end.to ?? `${k.end.season}`) < `${k.first}-09-11` ? ' before Week 1' : ', no games'}`);
  /** The mark that sits beside one figure. Nothing when it is confirmed. */
  const Sure = (w, part = false) => (w ? h('span', { class: `pk-sure is-${w}` }, part ? `Partly ${w}` : WORD[w]) : null);
  /** How sure one of a season's figures is, and for a disputed one what the other record says, right under it. */
  function sureOf(s, f) {
    const all = s.parts.map((q) => q.sure[f]), w = worst(all), says = [...new Set([...(s.mfl?.[f] == null ? [] : [`MFL says ${f === 'salary' ? moneyExact(s.mfl[f]) : s.mfl[f]}`]), ...s.other.filter((o) => o.field === f).map((o) => `Another record says ${f === 'salary' ? moneyExact(o.value) : o.value}`)])];
    return [Sure(w, w === 'unknown' && all.some((v) => v !== 'unknown')), w === 'disputed' ? says.map((x) => h('small', { class: 'pk-other' }, x)) : null];
  }
  const line = (s) => { const get = (f) => then(once(s.parts.map((q) => q[f])), f === 'salary' ? money : String), held = once(s.parts.map((q) => q.franchiseId)); return h('tr', null, h('td', { class: 'l' }, String(s.season)), h('td', { class: 'l' }, h('div', { class: 'pk-held' }, (held.length ? held : [null]).map((id) => h('span', null, id ? Logo(s.season, id) : null, h('span', null, teamThen(s.season, id)))))), h('td', null, get('salary'), sureOf(s, 'salary')), h('td', null, get('final'), sureOf(s, 'final'))); };
  const fromMFL = (y, team, salary, through, what, id = null) => cells([[[String(y), under(what)]], [h('div', { class: 'pk-held' }, h('span', null, id ? Logo(y, id) : null, h('span', null, team)))], salary === null ? 'Not recorded' : moneyExact(salary), through === null ? 'Not recorded' : String(through)], { class: y === season ? 'is-me' : null });
  /** What the records say when they don't agree, and what a value could have been when its day isn't on record. */
  function notes(k) {
    const out = renamed(k), into = heldInto(k), where = (v, f) => (f === 'salary' ? moneyExact(v) : `through ${v}`);
    for (const s of k.seasons) {
      const last = s.parts.at(-1); for (const f of ['salary', 'final']) { const others = s.other.filter((o) => o.field === f).map((o) => o.value), mfl = s.mfl?.[f] ?? null, wrong = s.parts.some((q) => q.sure[f] === 'disputed'), what = f === 'salary' ? 'salary' : 'contract length';
        const said = [mfl === null ? null : `MFL’s record says ${where(mfl, f)}`, others.length ? `${mfl === null ? 'Another' : 'another'} record says ${list(others.map((v) => where(v, f)))}` : null].filter(Boolean).join(', and ');
        if (wrong) out.push(`${s.season} ${what}, disputed: ${where(last[f], f)} is used here. ${said ? `${said}.` : 'Another record disagrees.'}`); else if (mfl !== null) out.push(`${s.season} ${what}: ${where(last[f], f)} is used here. MFL’s season record says ${where(mfl, f)}.`); }
      for (const q of s.parts) if (q.either) { const wk = q.from === q.to ? `Week ${q.from}` : `Weeks ${q.from}–${q.to}`; out.push(`${s.season}, ${wk}: ${[q.either.salary && q.either.salary.map(moneyExact).join(' or '), q.either.final && `through ${q.either.final.join(' or ')}`].filter(Boolean).join(', ')}. The day it changed isn’t on record.`); }
    }
    if (into) out.push(`He was still with ${teamThen(...heldBy(k).at(-1).with(0, into))} in ${into}, until this contract ended. That season hasn’t been reviewed yet.`);
    return out;
  }
  /** How it began, in a word or two and in a sentence. A tagged player went to auction too: his team kept him, or another team won him. */
  const kept = (k) => k.tagged.franchiseId === k.franchiseId, short = (k) => (!k.tagged ? BEGAN[k.how][0] : kept(k) ? 'Tag' : 'Tag auction');
  const began = (k, price) => (!k.tagged ? `${k.how === 'commissioner' && k.franchiseId ? `Placed on ${teamThen(k.first, k.franchiseId)}’s roster by the commissioner` : `${BEGAN[k.how][1]}${price}${by(k.first, k.franchiseId)}`}` : kept(k) ? `Tagged${by(k.first, k.franchiseId)} and kept${price}` : `Tagged${by(k.first, k.tagged.franchiseId)}, then won in the tag auction${price}${by(k.first, k.franchiseId)}`);
  /** Every step in the order it happened: a dot in the action's color, or the logo of the team he went to. */
  const Timeline = (steps) => h('ol', { class: 'pk-line' }, steps.map((s) => h('li', { class: s.act ? `for-${s.act} is-act` : s.logo ? 'is-move' : null }, h('span', { class: 'pk-dot', 'aria-hidden': 'true' }, s.logo ? Logo(...s.logo) : null), h('div', null, h('b', null, s.what), h('small', null, s.when), s.lines.map((x) => h('small', null, x)), s.proof ? h('small', null, Sure(s.proof === 'requested' ? 'requested' : s.proof), ' ', PROOF[s.proof]) : null))));
  const Part = (name, ...body) => h('div', { class: 'pk-part' }, H(name), ...body);
  const Pair = (label, value, ...more) => h('div', null, h('dt', null, label), h('dd', null, value, more));
  /** What it paid, first to last, and the least sure of those salaries. */
  function paid(k) {
    const all = once([...k.seasons.flatMap((s) => s.parts.map((q) => q.salary)), ...(isNow(k) ? [c.currentSalary] : [])]), sum = k.seasons.flatMap((s) => s.parts.map((q) => q.sure.salary));
    const list = all.length ? all : k.original.length ? once(k.original) : k.price !== null ? [k.price] : [], a = list[0], b = list.at(-1);
    return [!list.length ? 'Unknown' : a === b ? moneyExact(a) : [moneyExact(a), h('span', { 'aria-hidden': 'true' }, ' → '), h('span', { class: 'sr-only' }, ' to '), moneyExact(b)], Sure(worst(sum), sum.some((v) => v !== worst(sum)))];
  }
  const Whose = (k) => { const held = heldBy(k), last = held.at(-1), n = new Set(held.map(([, id]) => id)).size; return [h('span', { class: 'pk-mark' }, last ? Logo(isNow(k) ? season : last[0], last[1], 'accountMark') : null), h('span', { class: 'pk-team' }, h('b', null, last ? teamThen(isNow(k) ? season : last[0], last[1]) : 'Team not on record'), n > 1 ? h('small', null, `After ${n - 1} other ${n === 2 ? 'team' : 'teams'}`) : null)]; };
  /** By day. On one day, a trade comes before what the team that got him did, and after what the team that sent him did. */
  const inOrder = (a, b) => a.at.localeCompare(b.at) || (a.logo && b.team === a.logo[1] ? -1 : b.logo && a.team === b.logo[1] ? 1 : 0);
  /** The inside of a card: what was first agreed, the timeline, the salaries, and what the records say when they differ. */
  function Inside(k) {
    const price = k.price !== null && k.how !== 'draft' ? ` for ${moneyExact(k.price)}` : '', end = ended(k), says = notes(k), agreed = k.unreviewed ? null : first(k);
    const steps = [step(k.start, snapshotDateLabel(k.start), began(k, price), [k.continues ? 'He kept the terms of his earlier contract.' : null], { act: k.tagged ? 'tag' : null, logo: k.franchiseId && !k.tagged ? [k.first, k.franchiseId] : null, proof: k.tagged?.proof ?? null }), ...[...changes(k), ...trades(k)].sort(inOrder),
      ...(end ? [step('9999', k.end ? (k.end.kind === 'freeUndated' ? 'The date isn’t on record' : k.end.kind === 'unlogged' ? (k.end.date ? `No removal is logged. The next record is ${day(k.end)}` : `No removal is logged. It was ${inside(day(k.end))}`) : day(k.end)) : 'Last known', end)] : [])];
    const mine = ownLater && (isNow(k) || career.contracts.find((q) => q.running) === k) ? [fromMFL(ownLater.season, ownLater.team ?? 'Team not on record', ownLater.salary, ownLater.through, 'From MFL, not yet reviewed')] : [], rows = [...k.seasons.map(line), ...mine, ...(isNow(k) ? [fromMFL(season, teamName(p.franchiseId), c.currentSalary, c.endSeason, 'From MFL, today', p.franchiseId)] : [])];
    return h('div', { class: 'pk-in' }, k.rulings.map((x) => h('p', { class: 'pp-ruling' }, h('b', null, 'Commissioner ruling. '), x)), agreed ? Part('First agreed', h('p', null, agreed)) : null,
      rows.length ? Part('Salary by season', table(`${playerName(p)}, the contract that began ${snapshotDateLabel(k.start)}, season by season`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], rows, 'is-career')) : null, Part('Timeline', Timeline(steps)), says.length ? Part('Where the records differ', h('ul', { class: 'pp-says' }, says.map((x) => h('li', null, x)))) : null,
      k.proposed ? h('p', { class: 'pp-mu' }, `${k.proposed === 1 ? 'One figure or step' : `${k.proposed} figures or steps`} here ${k.proposed === 1 ? 'is a proposed correction' : 'are proposed corrections'} the commissioner hasn’t approved yet.`) : null);
  }
  function Deal(k) {
    const ends = once(k.seasons.flatMap((s) => s.parts.map((q) => q.final))), sum = k.seasons.at(-1)?.parts.map((q) => q.sure.final) ?? [], last = final(k) ?? ends.at(-1) ?? null;
    return h('details', { class: 'pk-card', 'data-contract': k.id }, h('summary', null, h('span', { class: 'pk-top' }, Whose(k), h('span', { class: 'pk-years' }, h('b', null, years(k)), h('small', null, outcome(k)))),
      h('dl', { class: 'pk-facts' }, Pair('Acquired', short(k)), Pair('Salary', ...paid(k)), Pair('Through', last === null ? 'Unknown' : String(last), Sure(worst(sum)))), Actions(k)), Inside(k));
  }
  const Short = (ks) => h('details', { class: 'pk-card is-short' }, h('summary', null, h('span', { class: 'pk-top' }, h('span', { class: 'pk-team' }, h('b', null, `${ks.length} short stays`), h('small', null, 'Three game weeks or fewer each')), h('span', { class: 'pk-years' }, h('b', null, span(ks[0].first, ks.at(-1).first))))),
    h('div', { class: 'pk-in' }, h('ol', { class: 'pk-line' }, (newestFirst ? [...ks].reverse() : ks).map((k) => { const s = k.seasons[0]?.parts, sal = k.price ?? s?.at(-1).salary ?? k.original[0] ?? null, w = s && worst(s.flatMap((q) => [q.sure.salary, q.sure.final])); return h('li', { class: 'is-move' }, h('span', { class: 'pk-dot', 'aria-hidden': 'true' }, k.franchiseId ? Logo(k.first, k.franchiseId) : null), h('div', null, h('b', null, teamThen(k.first, k.franchiseId)), h('small', null, `${day({ date: k.start })}. ${BEGAN[k.how][1]}${sal === null ? '' : `, ${moneyExact(sal)}`}.`), h('small', null, `${ended(k)}, ${inside(day(k.end))}.${k.assumed ? ' One year by rule; no length is on record.' : ''}`), w ? h('small', null, Sure(w)) : null)); }))));

  // ---------- the contract he has now ----------
  const came = career.current === 'new' ? p.moves.find((m) => m.side === 'added' && ['freeAgentAuction', 'expiredRookieAuction', 'blindBid', 'freeAgent'].includes(m.kind)) : null, CAME = { freeAgentAuction: 'auction', expiredRookieAuction: 'springAuction', blindBid: 'blindBid', freeAgent: 'firstCome' };
  const pick = came || career.current !== 'new' ? null : [upsPick(x)].find((d) => d?.year === season) ?? null, fresh = career.current === 'new', joined = contracts.find(isNow) ?? null;
  const begunNow = Boolean(came || pick) || season === seasonOf(info.asOf), moved = fresh ? tradesIn(p.moves, came?.at) : [], tagged = came || pick || !fresh ? null : changed.find((r) => r.kind === 'tag') ?? null, since = fresh ? changed.filter((r) => (['mym', 'extension', 'restructure'].includes(r.kind) || (r.kind === 'myac' && ['blindBid', 'freeAgent'].includes(came?.kind))) && (!came || r.at > came.at)) : [];
  const iso = (at) => new Date(at * 1000).toISOString().slice(0, 10), isTag = /tag/i.test(c?.contractStatus ?? '');
  function Current() {
    const how = joined ? short(joined) : came ? BEGAN[CAME[came.kind]][0] : pick ? 'Rookie Draft' : tagged || isTag ? 'Tag' : typeNow(c.contractStatus), when = joined ? snapshotDateLabel(joined.start) : came ? stamp(came.at) : tagged ? stamp(tagged.at) : null;
    const steps = fresh ? [came ? step(iso(came.at), stamp(came.at), `${BEGAN[CAME[came.kind]][1]}${came.amount ? ` for ${moneyExact(came.amount)}` : ''} by ${teamName(came.franchiseId)}`, [], { logo: [season, came.franchiseId] }) : pick ? step(`${season}-05`, String(season), `Drafted ${pick.round}.${String(pick.slot).padStart(2, '0')} in the ${season} UPS Rookie Draft${pick.teamName ? ` by ${pick.teamName}` : ''}`) : tagged ? step(iso(tagged.at), stamp(tagged.at), `Tagged by ${teamName(tagged.team)} for ${moneyExact(tagged.now.years[0])}`, [], { act: 'tag' }) : null, ...liveSteps(since), ...moved.map(([at, id]) => step(iso(at), stamp(at), `Traded to ${teamName(id)}`, [], { logo: [season, id] }))].filter(Boolean).sort((a, b) => a.at.localeCompare(b.at)) : [];
    const ahead = (thenPays(c, season, String) ? c.salarySchedule.slice(1, c.remainingYears) : []).map((v, i) => [season + 1 + i, v]), left = c.endSeason === null || c.endSeason === undefined ? 'Not recorded' : String(c.endSeason), acts = joined ? Actions(joined) : (isTag || since.length || moved.length) ? h('div', { class: 'pk-acts' }, isTag ? ActionTag('tag', 'done') : null, since.filter((r) => actionKey(r.kind)).map((r) => ActionTag(r.kind, 'done', actionKey(r.kind) === 'mym' ? 'MYM' : null)), moved.length ? h('span', { class: 'pk-word' }, `Traded ${moved.length === 1 ? 'once' : `${moved.length} times`}`) : null) : null;
    return h('div', { class: 'pk-now' }, h('div', { class: 'pk-now-top' }, h('span', { class: 'pk-mark' }, Logo(season, p.franchiseId, 'accountMark')), h('span', { class: 'pk-team' }, h('small', null, 'Current contract'), h('b', null, teamName(p.franchiseId))), h('span', { class: 'pk-pay' }, h('b', null, c.currentSalary === null ? 'Not recorded' : moneyExact(c.currentSalary)), h('small', null, `${season} salary`))),
      h('dl', { class: 'pk-facts' }, Pair('Acquired', how, when ? under(when) : null), Pair('Runs through', left), ahead.length ? Pair('Still to come', ahead.map(([y, v]) => h('span', { class: 'pk-year' }, `${moneyExact(v)} in ${y}`))) : null), acts,
      joined || steps.length ? h('details', { class: 'pk-more' }, h('summary', null, 'How it got here'), joined ? Inside(joined) : h('div', { class: 'pk-in' }, Timeline(steps))) : null, h('p', { class: 'pp-mu' }, 'From MFL, today.'));
  }

  // ---------- the career ----------
  const { unsure } = career, n = contracts.length + (fresh && !unsure ? 1 : 0), first1 = contracts[0]?.first ?? season, by1 = new Map(), had = (y, id) => { if (!id || y > season) return; if (!by1.has(y)) by1.set(y, []); const all = by1.get(y); if (all.at(-1) !== id) all.push(id); };
  for (const k of contracts) { if (!k.seasons.length || k.seasons[0].season > k.first) had(k.first, k.franchiseId); for (const s of k.seasons) for (const q of s.parts) had(s.season, q.franchiseId); for (const e of k.events) if (MOVES.has(e.kind) && e.season > info.last) had(e.season, e.franchiseId); if (heldInto(k)) had(heldInto(k), heldBy(k).at(-1)?.[1]); }
  if (fresh) { had(season, came?.franchiseId ?? pick?.franchiseId ?? tagged?.team); for (const [, id] of moved) had(season, id); } if (c) had(season, p.franchiseId);
  const strip = [...by1].sort(([a], [b]) => a - b), teams = new Set([...strip.flatMap(([, ids]) => ids), ...contracts.flatMap((k) => heldBy(k).map(([, id]) => id))]).size, sure = coverage(contracts), past = contracts.filter((k) => !isNow(k)), blocks = grouped(past), old = contracts.some((k) => k.seasons.some((s) => s.season < 2013));
  /** One square a season, with the team that finished it. The words say every team, for anyone who can't see the marks. */
  const Career = () => h('div', { class: 'pk-career' }, h('p', null, h('b', null, plural(n, 'contract')), ` with ${plural(teams, 'UPS team')}, ${first1 === season ? `in ${season}` : `${first1} to ${strip.at(-1)?.[0] ?? season}`}.`),
    h('ol', { class: 'pk-strip', 'aria-label': 'His UPS team at the end of each season' }, strip.map(([y, ids]) => { const id = ids.at(-1), said = [...new Set(ids.map((v) => teamThen(y, v)))].join(', then '); return h('li', { title: said }, Logo(y, id), h('small', null, h('span', { class: 'sr-only' }, `${y}: ${said}`), h('span', { 'aria-hidden': 'true' }, `’${String(y).slice(2)}`)), ids.length > 1 ? h('small', { class: 'pk-plus', 'aria-hidden': 'true' }, `+${new Set(ids).size - 1 || 1}`) : null); })));
  const list1 = h('div', { class: 'pk-list' }), draw = () => list1.replaceChildren(...(newestFirst ? [...blocks].reverse() : blocks).map((g) => (g.short ? Short(g.short) : Deal(g.contract))));
  draw(); const order = blocks.length > 1 ? h('div', { class: 'useg', role: 'group', 'aria-label': 'Order' }, [[true, 'Newest first'], [false, 'Oldest first']].map(([v, word]) => h('button', { type: 'button', 'aria-pressed': String(newestFirst === v), 'data-fk': `pk-${v}`, on: { click: (e) => { newestFirst = v; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } } }, word))) : null;
  return Section(title, null, [
    contracts.length ? Career() : null, c ? Current() : h('p', { class: 'pk-none' }, 'He isn’t on a UPS team’s roster today.'),
    unsure ? h('p', { class: 'pp-says' }, 'The records here can’t show whether today’s contract is the earlier one carried on or a new one, so it is not counted as another contract. The next review settles it.') : null,
    blocks.length ? [h('div', { class: 'pk-head' }, H(c ? 'Earlier contracts' : 'His contracts'), order), list1] : c && !contracts.length ? h('p', { class: 'pp-mu' }, begunNow ? `This is his first UPS contract.` : 'Earlier contracts aren’t in this history.') : null,
    later.length ? h('div', { class: 'pp-later' }, H('Not yet reviewed'), h('p', { class: 'pp-mu' }, `This history is checked through ${info.last}. These seasons are MFL’s own record.`), table(`${playerName(p)}, seasons not yet reviewed`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], later.map((r) => fromMFL(r.season, r.team ?? 'Team not on record', r.salary, r.through)), 'is-career')) : null,
    read && read.state !== 'ready' && !dataOf(read) ? h('p', { class: 'pp-mu' }, read.state === 'loading' ? `Reading seasons after ${info.last}…` : `Seasons after ${info.last} couldn’t be read right now.`) : null,
    sure.seasons ? h('details', { class: 'pp-how pp-sure' }, h('summary', null, sure.confirmed === sure.seasons ? 'Every reviewed season is confirmed by MFL’s records' : `${sure.confirmed} of ${sure.seasons} seasons confirmed in full. What the marks mean`), old ? h('p', null, '2011 and 2012 are the thinnest: most 2012 salaries are worked out from other records.') : null, contracts.some((k) => k.unreviewed) ? h('p', null, `Contracts that began after ${info.last} haven’t been reviewed yet. Their teams, dates and prices are from the league’s log.`) : null, MEANING.map(([w, x]) => h('p', null, h('b', null, `${w}. `), x)), info.baseline && info.baseline !== info.version ? h('p', null, `This is history version ${info.version}, proposed. ${info.baseline} is the approved version.`) : null) : null]);
}

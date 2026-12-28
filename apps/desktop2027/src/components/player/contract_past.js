// Contract history on the player page. Today's contract first, then the earlier ones, newest first, each its own card: who had him, how it began, what it paid, how far
// it ran and how it ended. A card opens to its timeline and its salary for every season. What isn't confirmed says so beside that very figure, and what isn't on record
// is said to be missing, never guessed. History only: today's figures come from MFL, and no other part of the site reads this (data/contract_history.js).
import { h } from '../../lib/dom.js';
import { careerFrom, contractsOf, coverage, grouped, historyInfo, MOVES, seasonOf, tradesIn } from '../../data/contract_history.js';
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
const inside = (t) => t.replace(/^Between/, 'between').replace(/^(?=\d{4} tag)/, 'in the ');
/** The day another team won him belongs to his next contract, so the one that ended names only the auction (the commissioner, December 28, 2026). */
const day = (e) => (e.kind === 'wonAway' ? `${String(e.date ?? e.from ?? e.season).slice(0, 4)} tag auction` : e.date ? snapshotDateLabel(e.date) : e.from ? `Between ${snapshotDateLabel(e.from)} and ${snapshotDateLabel(e.to)}` : String(e.season));

const BEGAN = {
  auction: ['Auction', 'Won in the Free Agent Auction'], blindBid: ['Blind bid', 'Won on a blind bid'], firstCome: ['Free agent', 'Picked up as a free agent'], draft: ['Rookie Draft', 'Drafted in the UPS Rookie Draft'], springAuction: ['Spring auction', 'Won in the spring auction'],
  claim: ['Waiver claim', 'Claimed on waivers'], commissioner: ['Added by the commissioner', 'Placed on the roster by the commissioner'],
};
const WORD = { requested: 'Requested', ruled: 'Commissioner resolved', reconstructed: 'Reconstructed', disputed: 'Disputed', unknown: 'Unknown' };
const SHAPE = { flat: 'Flat', frontLoaded: 'Front-loaded', backLoaded: 'Back-loaded', uneven: 'Uneven' };
const PROOF = { requested: 'The request is on file. MFL’s record doesn’t show this step by itself.', disputed: 'The records disagree about this step.', reconstructed: 'No single record states it.', unknown: 'Nothing on record says how it came out.' };
/** What a season can rest on: [key, name, in the one-line count, what it means]. */
const MEANING = [['confirmed', 'Confirmed against MFL', 'confirmed against MFL', 'MFL’s own record for that season shows the same figures.'], ['ruled', 'Commissioner resolved', 'commissioner resolved', 'The records disagreed or were missing, and the commissioner settled what the contract paid or how long it ran. That doesn’t mean MFL charged it: where MFL recorded something else, that is shown beside it.'],
  ['reconstructed', 'Reconstructed', 'reconstructed', 'MFL’s record doesn’t settle it by itself. It is worked out from forum posts, contract forms, the league’s logs and the seasons around it.'], ['disputed', 'Disputed', 'disputed', 'Two records disagree, and it isn’t settled which is right. Both are shown.'], ['waiting', 'Not yet reviewed', 'not yet reviewed', 'The season isn’t checked yet. What is shown is MFL’s record as it stands.'], ['unknown', 'Unknown', 'unknown', 'Nothing on record says. It is left out, never guessed.']];
const worst = (all) => ['unknown', 'disputed', 'reconstructed', 'ruled'].find((k) => all.includes(k)) ?? null, once = (all) => all.filter((v, i) => v !== null && v !== all[i - 1]);

/** The team that drafted him, by its name that season. Where the draft's own record has none, the contract history does: his contract that began with that draft. null when neither does. */
export function draftedBy(pick, text, book) {
  if (pick.teamName) return pick.teamName; let deal = null; try { deal = contractsOf(pick.playerId, text).find((c) => c.how === 'draft' && c.first === pick.year); } catch { return null; }
  return deal?.franchiseId ? pastTeamName({ season: pick.year, franchiseId: deal.franchiseId, name: null }, book) : null;
}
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
  const isNow = (k) => career.current === k.id, final = (k) => [...k.events].reverse().find((e) => e.now && ['agreement', 'extension', 'restructure', 'loaded', 'mym', 'pickupMulti', 'tag', 'paused'].includes(e.kind) && e.tag?.is !== 'lost')?.now ?? k.seasons.at(-1)?.parts.at(-1).final ?? k.final;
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
  /** A franchise that only changed its name while it had him didn't trade him. That isn't a disagreement, so it has its own line. */
  const renamed = (k) => { const run = [...k.events.flatMap((e) => [[e.season, e.fromId], [e.season, e.franchiseId]]), ...k.seasons.flatMap((s) => s.parts.map((q) => [s.season, q.franchiseId])), ...(isNow(k) ? [[season, p.franchiseId]] : [])].filter(([, id]) => id).sort(([a], [b]) => a - b).map(([y, id]) => [id, teamThen(y, id), y]); return [...new Set(run.map(([id, name, y], i) => (i && run[i - 1][0] === id && run[i - 1][1] !== name ? `${run[i - 1][1]} became ${name} in ${y}. It is the same franchise, so that wasn’t a trade.` : null)).filter(Boolean))]; };
  /** A team as it was that season: today's logo only while it still has that name, otherwise that season's initials. */
  const Logo = (y, id, slot = 'tableCell') => { const name = teamThen(y, id); return Identity({ franchise: { id: id && name === teamName(id) ? id : null, name }, slot }); };
  /** One thing that happened. act: a kind of contract action, which has its own color. */
  const step = (at, when, what, lines = [], more = {}) => ({ at, when, what, lines: lines.filter(Boolean), ...more });
  const clock = (t) => { const [H1, M] = t.split(':').map(Number); return `${H1 % 12 || 12}:${String(M).padStart(2, '0')} ${H1 < 12 ? 'a.m.' : 'p.m.'} ET`; };
  /** The structure and how far it runs, the same words for every kind of change: 'Back-loaded, through 2028'. */
  const terms = (shape, through, n = null) => [n ? `${plural(n, 'year')}${shape ? `, ${SHAPE[shape].toLowerCase()}` : ''}` : shape ? SHAPE[shape] : null, through ? `through ${through}` : null].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()) || null;
  /** Yearly pay against the price he was won for. The price is only what he was won for: the agreement decides what each season pays. */
  const shapeOf = (pay, price) => (pay.length < 2 ? null : new Set(pay).size === 1 ? 'flat' : !price ? null : pay[0] > price ? 'frontLoaded' : pay[0] < price ? 'backLoaded' : 'uneven');
  /** This season's changes, from the live record. A tag the history already tells is told once. */
  const liveSteps = (rows, price = null) => rows.map((r) => { const pay = r.now.years, end = season + pay.length - 1, agreed = r.kind === 'myac'; return step(new Date(r.at * 1000).toISOString().slice(0, 10), `${stamp(r.at)}${by(season, r.team)}`, agreed ? 'Contract agreement' : r.kind === 'extension' ? `Extended through ${end}` : r.kind === 'mym' ? `Mid-Year Multi through ${end}` : r.kind === 'tag' ? `Tagged for ${season}` : KINDS[r.kind] ?? 'Changed',
    [agreed ? terms(shapeOf(pay, price), end, pay.length) : r.kind === 'restructure' ? terms(null, end) : null], { act: actionKey(r.kind), pay: pay.map((salary, i) => ({ season: season + i, salary })), team: r.team }); });
  /** What became of a tag while he was on this contract. Who got him after it belongs to his next contract, and to the league's list of tags. */
  function tagLines(e) {
    const t = e.tag, price = t.is === 'lost' ? null : e.amount ? `Tag price ${money(e.amount)}.` : 'The tag price isn’t on record.';
    return [e.opening ? `It opened at ${money(e.opening)}.` : null, price, { kept: 'His team kept him.', lost: null, dropped: 'Dropped before the auction.' }[t.is], t.asked ? null : 'No request by the team is on file.'];
  }
  /** A change made with a trade: when it was agreed is known only as the trade's own day. The paperwork's time is a time of its own, and never the change's. */
  const guessed = ({ withTrade: w }) => (w && w.why !== 'offer' ? 'The link to the trade is worked out, not stated.' : null);
  const at = (d, t) => `${snapshotDateLabel(d)}${t ? `, ${clock(t)}` : ''}`;
  function tradeWhy({ withTrade: w }) {
    if (!w) return []; if (w.why === 'before') return [`He was traded ${snapshotDateLabel(w.traded)}. The team that traded him filed this just before, so it was most likely part of the trade. No record states it.`];
    return [{ offer: 'The trade offer’s own message asks for it.', seller: 'No trade message states it. The team trading him away made it, so it was agreed by the trade.', buyer: 'No trade message states it. His new team made it, so it counts from the trade.' }[w.why], w.traded ? `He was traded ${snapshotDateLabel(w.traded)}.` : `The exact time it was agreed isn’t on record.${w.filed ? ` The league got the paperwork ${at(w.filed, w.filedAt)}.` : ''}`];
  }
  /** What is behind one step: the records, the paperwork's own time, what each season's pay rests on, and what MFL charged. */
  const RESTS = { mfl: 'MFL’s record', mflText: 'MFL’s contract text', filing: 'the filing', worked: 'worked out', draftSlot: 'his draft slot', rule: 'the league’s rule', ruling: 'the commissioner’s ruling' };
  function behind(e) {
    const f = e.behind, seasons = new Map(); for (const r of f?.rests ?? []) seasons.set(r.on, [...(seasons.get(r.on) ?? []), r.season]);
    return [f?.records.length ? `From ${list(f.records)}.${f.filed ? ` Filed ${at(f.filed, f.filedAt)}.` : ''}` : null, seasons.size > 1 || seasons.has('worked') ? `${[...seasons].map(([on, y]) => `${list(y.map(String))}: ${RESTS[on]}`).join('. ')}.` : null, f?.why ? (/[.!?]$/.test(f.why) ? f.why : `${f.why}.`) : null, f?.mfl.length ? `MFL charged ${list(f.mfl.map((m) => `${money(m.salary)} in ${m.season}`))}.` : f?.mflSame ? 'MFL’s own record shows the same for the seasons it has.' : null, ...tradeWhy(e)].filter(Boolean);
  }
  /** Every change and move after he came, in the contract's own order. */
  function story(k) {
    const raised = k.events.filter((e) => e.kind === 'salaryNow'), used = new Set(), extra = (e) => { const r = raised.find((q) => !used.has(q) && q.date === e.date && q.from === e.from); if (r) used.add(r); return r ? `${r.note}.` : null; };
    const TAG = { franchise: 'Franchise tag', transition: 'Transition tag', offense: 'Tagged', defense: 'Tagged' }, say = {
      agreement: (e) => ['Contract agreement', terms(e.shape, e.now, e.now && e.now - (e.salaries[0]?.season ?? k.first) + 1), extra(e)], extension: (e) => [`Extended through ${e.now}`, terms(e.shape), extra(e)], restructure: (e) => ['Restructured', terms(e.shape, e.now), extra(e)], mym: (e) => [`Mid-Year Multi through ${e.now}`, terms(e.shape), extra(e)], pickupMulti: (e) => [`Years added before the season, through ${e.now}`, terms(e.shape), extra(e)],
      tag: (e) => [`${e.tag.type ? TAG[e.tag.type] : 'Tagged'} for ${e.now ?? e.season}`, ...tagLines(e)], tagMatched: (e) => [`His team matched another team’s bid${e.amount ? `, ${money(e.amount)}` : ''}`],
      paused: () => ['Season paused by a suspension'], restored: () => ['Cut, then restored'], salaryNow: (e) => [`Salary changed for ${e.season}`],
    }, HANDED = { trade: 'Traded to', dispersal: 'Taken in the dispersal draft by', split: 'Moved in the 2019 ownership split to', unlogged: 'Moved, with no trade logged, to', commissionerMove: 'Moved by the commissioner to' };
    for (const e of k.events) if (!MOVES.has(e.kind) && e.kind !== 'salaryNow') extra(e); const merged = new Set(used); used.clear();
    const past = k.events.map((e, i) => {
      if (merged.has(e) || e.joined === 'final') return null; const at = e.date ?? e.from ?? `${e.season}`, time = `${e.time ? `, ${clock(e.time)}` : ''}${e.withTrade ? ', as part of the trade' : ''}`, on = e.date || e.from ? `${day(e)}${time}` : `${e.season}. The day isn’t on record`;
      if (MOVES.has(e.kind)) return step(at, on, `${HANDED[e.kind]} ${teamThen(e.season, e.franchiseId)}`, [e.fromId && e.fromId !== e.franchiseId ? `From ${teamThen(e.season, e.fromId)}.` : null], { logo: [e.season, e.franchiseId], proof: e.proof });
      const [what, ...more] = say[e.kind](e), who = !e.franchiseId || ['restored', 'paused'].includes(e.kind) ? '' : e.filed ? by(e.season, e.franchiseId) : `, while with ${teamThen(e.season, e.franchiseId)}`, note = e.note && !['salaryNow'].includes(e.kind) ? `${e.note}.` : e.kind === 'salaryNow' ? `${e.note}.` : null;
      const nobody = !e.franchiseId && !['restored', 'paused'].includes(e.kind) ? 'He changed teams in that time, so which team made the change isn’t on record.' : null;
      // an extension and the restructure or load asked for with it are one filing, so they are one step: what the extension paid, then what the contract ended up paying
      if (e.joined) { const z = k.events[i + 1], done = z.reshaped ?? 'restructured'; return step(at, `${on}${who}`, `Extended through ${e.now}, then ${done}`, [`Both were asked for together, ${e.onePost ? 'in one post' : 'on one form'}.`, ...more.filter((m) => m && m !== terms(e.shape)), note, z.note ? `${z.note}.` : null, guessed(e)], { act: 'extend', proof: z.proof ?? e.proof, team: e.franchiseId, pays: [['The extension', e.salaries], [`Final terms, ${done}`, z.salaries]], behind: [...behind(e), ...behind({ ...z, withTrade: null }).filter((x) => !behind(e).includes(x)).map((x) => `Final terms: ${x}`)] }); }
      return step(at, `${on}${who}`, what, [...more, note, nobody, guessed(e)], { act: e.kind === 'tagMatched' ? 'tag' : e.kind === 'agreement' ? actionKey('myac') : actionKey(e.kind), proof: e.proof, team: e.franchiseId, pay: e.salaries, behind: behind(e) });
    }).filter(Boolean);
    if (!isNow(k)) return past;
    const told = k.events.some((e) => e.kind === 'tag' && e.season === season), since = [...liveSteps(changed.filter((r) => !(told && r.kind === 'tag'))), ...tradesIn(p.moves).filter(([at]) => new Date(at * 1000).toISOString().slice(0, 10) > info.asOf).map(([at, id]) => step(new Date(at * 1000).toISOString().slice(0, 10), stamp(at), `Traded to ${teamName(id)}`, [], { logo: [season, id] }))];
    return since.length ? [...past, ...since].sort(inOrder) : past;
  }
  const trades = (k) => [...k.events.filter((e) => MOVES.has(e.kind)).map((e) => e.kind), ...(isNow(k) ? tradesIn(p.moves).filter(([at]) => new Date(at * 1000).toISOString().slice(0, 10) > info.asOf).map(() => 'trade') : [])];
  function ended(k) {
    const e = k.end; if (!e) return isNow(k) ? null : `He was still under this contract on ${snapshotDateLabel(info.asOf)}, when this history was last checked. ${c ? 'How it ended isn’t in it yet' : 'MFL’s copy here doesn’t have him on a team'}`; const last = final(k), left = last !== null && last >= e.season, more = left && last > e.season ? `, with a contract through ${last}` : '';
    return { cut: `Cut${more}`, expired: `Contract ended after ${last ?? 'the'}${last ? '' : ' season'}`, unlogged: left && last > e.season ? `Off the roster${more}. How isn’t on record` : `Contract ended after ${last}`, commissioner: `Removed by the commissioner${more}`, freeUndated: 'Off the league’s rosters at no cost', expiredEarly: `Released as expired${more}`, newOwner: 'Cut at no cost by the team’s new owner', tagDropped: 'Dropped at no cost before the auction', replaced: 'Replaced by a new contract', wonAway: 'Contract ended. Another team won him in the tag auction' }[e.kind];
  }
  /** The contract actions it went through, each in its own color, and how often. A trade has no color, so it is only counted. */
  const TOLD = [['extension', 'extend', 'Extended'], ['restructure', 'restructure', 'Restructured'], ['mym', 'mym', 'MYM'], ['tag', 'tag', 'Tagged']];
  function Actions(k) {
    const booked = k.events.some((e) => e.kind === 'tag' && e.season === season), count = (kind) => k.events.filter((e) => e.kind === kind).length + (isNow(k) ? changed.filter((r) => r.kind === kind && !(booked && kind === 'tag')).length : 0), went = trades(k), moved = went.length, verb = went.every((s) => s === 'trade') ? 'Traded' : 'Moved';
    const tags = [...(k.tagged ? [ActionTag('tag', 'done', 'Tag auction')] : []), ...TOLD.map(([kind, act, word]) => { const n = count(kind); return n > 0 ? ActionTag(act, 'done', n > 1 ? `${word} ${n} times` : word) : null; })].filter(Boolean), words = [count('pickupMulti') ? 'Years added' : null, count('paused') ? 'Season paused' : null, moved ? `${verb} ${moved === 1 ? 'once' : `${moved} times`}` : null, k.rulings.length ? 'Commissioner ruling' : null].filter(Boolean);
    return tags.length || words.length ? h('div', { class: 'pk-acts' }, tags, words.map((w) => h('span', { class: 'pk-word' }, w))) : null;
  }
  const OUT = { cut: 'Cut', expired: 'Expired', unlogged: 'Expired', commissioner: 'Removed', freeUndated: 'Released', expiredEarly: 'Released', newOwner: 'Cut', tagDropped: 'Dropped', replaced: 'Replaced', wonAway: 'Lost in tag auction' };
  const outcome = (k) => (isNow(k) ? 'Now' : !k.end ? 'Not known' : k.seasons.length || (k.unreviewed && k.end.date >= `${k.first}-09-09`) ? OUT[k.end.kind] : `${OUT[k.end.kind]}${(k.end.date ?? k.end.to ?? `${k.end.season}`) < `${k.first}-09-11` ? ' before Week 1' : ', no games'}`);
  /** The mark that sits beside one figure. Nothing when it is confirmed. */
  const Sure = (w, part = false) => (w ? h('span', { class: `pk-sure is-${w}` }, part && w !== 'ruled' ? `Partly ${w}` : WORD[w]) : null);
  /** How sure one of a season's figures is, and for a disputed one what the other record says, right under it. */
  function sureOf(s, f) {
    const all = s.parts.map((q) => q.sure[f]), w = worst(all), says = [...new Set([...(s.mfl?.[f] == null ? [] : [`MFL says ${f === 'salary' ? moneyExact(s.mfl[f]) : s.mfl[f]}`]), ...s.other.filter((o) => o.field === f).map((o) => `Another record says ${f === 'salary' ? moneyExact(o.value) : o.value}`)])];
    return [Sure(w, w === 'unknown' && all.some((v) => v !== 'unknown')), w === 'disputed' ? says.map((x) => h('small', { class: 'pk-other' }, x)) : s.mfl?.[f] == null || s.mfl[f] === s.parts.at(-1)[f] ? null : h('small', { class: 'pk-other' }, `MFL recorded ${f === 'salary' ? moneyExact(s.mfl[f]) : s.mfl[f]}`)];
  }
  const line = (s) => { const get = (f) => then(once(s.parts.map((q) => q[f])), f === 'salary' ? money : String), held = once(s.parts.map((q) => q.franchiseId)); return h('tr', null, h('td', { class: 'l' }, String(s.season)), h('td', { class: 'l' }, h('div', { class: 'pk-held' }, (held.length ? held : [null]).map((id) => h('span', null, id ? Logo(s.season, id) : null, h('span', null, teamThen(s.season, id)))))), h('td', null, get('salary'), sureOf(s, 'salary')), h('td', null, get('final'), sureOf(s, 'final'))); };
  const fromMFL = (y, team, salary, through, what, id = null) => cells([[[String(y), under(what)]], [h('div', { class: 'pk-held' }, h('span', null, id ? Logo(y, id) : null, h('span', null, team)))], salary === null ? 'Not recorded' : moneyExact(salary), through === null ? 'Not recorded' : String(through)], { class: y === season && what === 'From MFL, today' ? 'is-me' : null });
  /** What the records say when they don't agree and nobody has settled it, and what a value could have been when its day isn't on record. */
  function notes(k) {
    const out = [], where = (v, f) => (f === 'salary' ? moneyExact(v) : `through ${v}`);
    for (const s of k.seasons) {
      const last = s.parts.at(-1); for (const f of ['salary', 'final']) { const others = s.other.filter((o) => o.field === f).map((o) => o.value), mfl = s.mfl?.[f] ?? null, wrong = s.parts.some((q) => q.sure[f] === 'disputed'), what = f === 'salary' ? 'salary' : 'contract length';
        const said = [mfl === null ? null : `MFL’s record says ${where(mfl, f)}`, others.length ? `${mfl === null ? 'Another' : 'another'} record says ${list(others.map((v) => where(v, f)))}` : null].filter(Boolean).join(', and ');
        if (wrong) out.push(`${s.season} ${what}, disputed: ${where(last[f], f)} is used here. ${said ? `${said}.` : 'Another record disagrees.'}`); else if (mfl !== null && s.parts.some((q) => q.sure[f] !== 'confirmed')) out.push(`${s.season} ${what}: ${where(last[f], f)} was agreed. MFL recorded ${where(mfl, f)}.`); }
      for (const q of s.parts) if (q.either) { const wk = q.from === q.to ? `Week ${q.from}` : `Weeks ${q.from}–${q.to}`; out.push(`${s.season}, ${wk}: ${[q.either.salary && q.either.salary.map(moneyExact).join(' or '), q.either.final && `through ${q.either.final.join(' or ')}`].filter(Boolean).join(', ')}. The day it changed isn’t on record.`); }
    }
    return out;
  }
  /** How it began, in a word or two and in a sentence. A tag his own team kept isn't a beginning: it is a step on the contract he had. */
  const short = (k) => (k.tagged ? 'Tag auction' : BEGAN[k.how][0]);
  const began = (k, price) => (!k.tagged ? `${k.how === 'commissioner' && k.franchiseId ? `Placed on ${teamThen(k.first, k.franchiseId)}’s roster by the commissioner` : `${BEGAN[k.how][1]}${price}${by(k.first, k.franchiseId)}`}` : `Tagged${by(k.first, k.tagged.franchiseId)}, then won in the tag auction${price}${by(k.first, k.franchiseId)}`);
  /** What each season pays from this step on. The same small table for an agreement, an extension, a restructure, an MYM and a tag. */
  const Schedule = (pay) => (pay?.length ? h('dl', { class: 'pk-pay-by' }, pay.map((s) => h('div', null, h('dt', null, String(s.season)), h('dd', null, s.salary === null ? 'Not on record' : moneyExact(s.salary), s.worked ? h('small', null, Sure('reconstructed')) : null)))) : null);
  /** Every step in the order it happened: a dot in the action's color, or the logo of the team he went to. */
  const samePay = (a, b) => a?.length && a.length === b?.length && a.every((s, i) => s.season === b[i].season && s.salary === b[i].salary && s.salary !== null);
  const Timeline = (steps) => h('ol', { class: 'pk-line' }, steps.map((s, i) => h('li', { class: s.act ? `for-${s.act} is-act` : s.logo ? 'is-move' : null }, h('span', { class: 'pk-dot', 'aria-hidden': 'true' }, s.logo ? Logo(...s.logo) : null), h('div', null, h('b', null, s.what), h('small', null, s.when), s.lines.map((x) => h('small', null, x)), s.pays ? s.pays.map(([word, pay]) => h('div', { class: 'pk-terms' }, h('small', null, word), Schedule(pay))) : samePay(s.pay, shown(steps, i)) ? null : Schedule(s.pay), s.proof ? h('small', null, Sure(s.proof === 'requested' ? 'requested' : s.proof), ' ', PROOF[s.proof]) : null))));
  /** The salaries the step before last left on the page: the same ones aren't drawn twice in a row. */
  const shown = (steps, i) => { const last = steps.slice(0, i).reverse().find((s) => s.pays || s.pay?.length); return last?.pays?.at(-1)[1] ?? last?.pay ?? null; };
  /** The evidence, folded away: the page tells the story, and this says where each step comes from. */
  const Behind = (steps) => { const all = steps.filter((s) => s.behind?.length); return all.length ? h('details', { class: 'pk-more pk-behind' }, h('summary', null, 'Where each step comes from'), h('ul', null, all.map((s) => h('li', null, h('b', null, s.what), s.behind.map((x) => h('small', null, x)))))) : null; };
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
  /** The inside of a card: the salaries, the timeline and what the records say when they differ. */
  function Inside(k) {
    const price = k.price !== null && k.how !== 'draft' ? ` for ${moneyExact(k.price)}` : '', end = ended(k), says = notes(k), names = renamed(k), agreed = k.events.some((e) => e.kind === 'agreement' && (e.salaries[0]?.season ?? k.first) === k.first), n = k.final === null ? null : k.final - k.first + 1;
    // the terms he came with, when no later agreement states them: a rookie's, a claim's, and the one year a contract gets by rule
    const with_ = k.unreviewed || agreed ? [] : k.final === null || !k.original.length ? ['Its length and salary aren’t on record.'] : [terms(k.shape, k.final, n), k.assumed ? 'No length is on record. One year is what a contract gets by rule.' : null], pay = !with_.length || k.final === null ? [] : k.original.map((salary, i) => ({ season: k.first + i, salary }));
    const steps = [step(k.start, snapshotDateLabel(k.start), began(k, price), [k.continues ? 'He kept the terms of his earlier contract.' : null, ...with_], { act: k.tagged ? 'tag' : null, logo: k.franchiseId && !k.tagged ? [k.first, k.franchiseId] : null, proof: k.tagged?.proof ?? null, pay }), ...story(k),
      ...(end ? [step('9999', k.end ? (k.end.kind === 'freeUndated' ? 'The date isn’t on record' : k.end.kind === 'unlogged' ? (k.end.date ? 'No removal is logged, so the day isn’t on record' : `No removal is logged. It was ${inside(day(k.end))}`) : day(k.end)) : 'Last known', end)] : [])];
    const mine = ownLater && (isNow(k) || career.contracts.find((q) => q.running) === k) ? [fromMFL(ownLater.season, ownLater.team ?? 'Team not on record', ownLater.salary, ownLater.through, 'From MFL, not yet reviewed')] : [], ahead = !isNow(k) && k.beyond ? [fromMFL(k.beyond.season, teamThen(k.beyond.season, heldBy(k).at(-1)?.[1]), k.beyond.salary, k.beyond.final, 'Not yet reviewed', heldBy(k).at(-1)?.[1])] : [], rows = [...k.seasons.map(line), ...(mine.length ? mine : ahead), ...(isNow(k) ? [fromMFL(season, teamName(p.franchiseId), c.currentSalary, c.endSeason, 'From MFL, today', p.franchiseId)] : [])];
    return h('div', { class: 'pk-in' }, k.rulings.map((x) => h('p', { class: 'pp-ruling' }, h('b', null, 'Commissioner ruling. '), x)), names.map((x) => h('p', { class: 'pk-same' }, h('b', null, 'New name. '), x)),
      rows.length ? Part('Salary by season', table(`${playerName(p)}, the contract that began ${snapshotDateLabel(k.start)}, season by season`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], rows, 'is-career'), !mine.length && ahead.length ? h('p', { class: 'pp-mu pk-after' }, `${k.beyond.season} isn’t reviewed yet. This is what the contract called for${k.end ? `, until it ended ${inside(day(k.end))}` : ''}.`) : null) : null, Part('Timeline', Timeline(steps), Behind(steps)), says.length ? Part('Where the records differ', h('ul', { class: 'pp-says' }, says.map((x) => h('li', null, x)))) : null,
      k.proposed ? h('p', { class: 'pp-mu pk-after' }, `${k.proposed === 1 ? 'One figure or step' : `${k.proposed} figures or steps`} here ${k.proposed === 1 ? 'is a proposed correction' : 'are proposed corrections'} the commissioner hasn’t approved yet.`) : null);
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
  const begunNow = Boolean(came || pick) || season === seasonOf(info.asOf), moved = fresh ? tradesIn(p.moves, came?.at) : [], tagged = came || pick || !fresh ? null : changed.find((r) => r.kind === 'tag') ?? null, since = fresh ? changed.filter((r) => (['mym', 'extension', 'restructure'].includes(r.kind) || r.kind === 'myac') && (!came || r.at > came.at)) : [];
  const iso = (at) => new Date(at * 1000).toISOString().slice(0, 10), isTag = /tag/i.test(c?.contractStatus ?? '');
  function Current() {
    const how = joined ? short(joined) : came ? BEGAN[CAME[came.kind]][0] : pick ? 'Rookie Draft' : tagged || isTag ? 'Tag' : typeNow(c.contractStatus), when = joined ? snapshotDateLabel(joined.start) : came ? stamp(came.at) : tagged ? stamp(tagged.at) : null;
    const steps = fresh ? [came ? step(iso(came.at), stamp(came.at), `${BEGAN[CAME[came.kind]][1]}${came.amount ? ` for ${moneyExact(came.amount)}` : ''} by ${teamName(came.franchiseId)}`, [], { logo: [season, came.franchiseId] }) : pick ? step(`${season}-05`, String(season), `Drafted ${pick.round}.${String(pick.slot).padStart(2, '0')} in the ${season} UPS Rookie Draft${pick.teamName ? ` by ${pick.teamName}` : ''}`) : tagged ? step(iso(tagged.at), stamp(tagged.at), `Tagged by ${teamName(tagged.team)} for ${moneyExact(tagged.now.years[0])}`, [], { act: 'tag' }) : null, ...liveSteps(since, came?.amount ?? null), ...moved.map(([at, id]) => step(iso(at), stamp(at), `Traded to ${teamName(id)}`, [], { logo: [season, id] }))].filter(Boolean).sort(inOrder) : [];
    const ahead = (thenPays(c, season, String) ? c.salarySchedule.slice(1, c.remainingYears) : []).map((v, i) => [season + 1 + i, v]), left = c.endSeason === null || c.endSeason === undefined ? 'Not recorded' : String(c.endSeason), acts = joined ? Actions(joined) : (isTag || since.length || moved.length) ? h('div', { class: 'pk-acts' }, isTag ? ActionTag('tag', 'done') : null, since.filter((r) => actionKey(r.kind)).map((r) => ActionTag(r.kind, 'done', actionKey(r.kind) === 'mym' ? 'MYM' : null)), moved.length ? h('span', { class: 'pk-word' }, `Traded ${moved.length === 1 ? 'once' : `${moved.length} times`}`) : null) : null;
    return h('div', { class: 'pk-now' }, h('div', { class: 'pk-now-top' }, h('span', { class: 'pk-mark' }, Logo(season, p.franchiseId, 'accountMark')), h('span', { class: 'pk-team' }, h('small', null, 'Current contract'), h('b', null, teamName(p.franchiseId))), h('span', { class: 'pk-pay' }, h('b', null, c.currentSalary === null ? 'Not recorded' : moneyExact(c.currentSalary)), h('small', null, `${season} salary`))),
      h('dl', { class: 'pk-facts' }, Pair('Acquired', how, when ? under(when) : null), Pair('Runs through', left), ahead.length ? Pair('Still to come', ahead.map(([y, v]) => h('span', { class: 'pk-year' }, `${moneyExact(v)} in ${y}`))) : null), acts,
      joined || steps.length ? h('details', { class: 'pk-more' }, h('summary', null, 'How it got here'), joined ? Inside(joined) : h('div', { class: 'pk-in' }, Timeline(steps))) : null, h('p', { class: 'pp-mu' }, 'From MFL, today.'));
  }

  // ---------- the career ----------
  const { unsure } = career, n = contracts.length + (fresh && !unsure ? 1 : 0), first1 = contracts[0]?.first ?? season, by1 = new Map(), had = (y, id) => { if (!id || y > season) return; if (!by1.has(y)) by1.set(y, []); const all = by1.get(y); if (all.at(-1) !== id) all.push(id); };
  for (const k of contracts) { if (!k.seasons.length || k.seasons[0].season > k.first) had(k.first, k.franchiseId); for (const s of k.seasons) for (const q of s.parts) had(s.season, q.franchiseId); for (const e of k.events) if (MOVES.has(e.kind) && e.season > info.last) had(e.season, e.franchiseId); if (heldInto(k)) had(heldInto(k), heldBy(k).at(-1)?.[1]); }
  if (fresh) { had(season, came?.franchiseId ?? pick?.franchiseId ?? tagged?.team); for (const [, id] of moved) had(season, id); } if (c) had(season, p.franchiseId);
  const strip = [...by1].sort(([a], [b]) => a - b), teams = new Set([...strip.flatMap(([, ids]) => ids), ...contracts.flatMap((k) => heldBy(k).map(([, id]) => id))]).size, sure = { ...coverage(contracts), waiting: new Set([...later.map((r) => r.season), ...strip.map(([y]) => y)].filter((y) => y > (info?.last ?? season))).size }, past = contracts.filter((k) => !isNow(k)), blocks = grouped(past), old = contracts.some((k) => k.seasons.some((s) => s.season < 2013));
  /** One square a season, with the team that finished it. The words say every team, for anyone who can't see the marks. */
  const Career = () => h('div', { class: 'pk-career' }, h('p', null, h('b', null, plural(n, 'contract')), ` with ${plural(teams, 'UPS team')}, ${first1 === season ? `in ${season}` : `${first1} to ${strip.at(-1)?.[0] ?? season}`}.`),
    h('ol', { class: 'pk-strip', 'aria-label': 'His UPS team at the end of each season' }, strip.map(([y, ids]) => { const id = ids.at(-1), said = [...new Set(ids.map((v) => teamThen(y, v)))].join(', then '); return h('li', { title: said }, Logo(y, id), h('small', null, h('span', { class: 'sr-only' }, `${y}: ${said}`), h('span', { 'aria-hidden': 'true' }, `’${String(y).slice(2)}`, ids.length > 1 ? h('b', { class: 'pk-plus' }, ` +${new Set(ids).size - 1 || 1}`) : null))); })));
  const list1 = h('div', { class: 'pk-list' }), draw = () => list1.replaceChildren(...(newestFirst ? [...blocks].reverse() : blocks).map((g) => (g.short ? Short(g.short) : Deal(g.contract))));
  draw(); const order = blocks.length > 1 ? h('div', { class: 'useg', role: 'group', 'aria-label': 'Order' }, [[true, 'Newest first'], [false, 'Oldest first']].map(([v, word]) => h('button', { type: 'button', 'aria-pressed': String(newestFirst === v), 'data-fk': `pk-${v}`, on: { click: (e) => { newestFirst = v; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } } }, word))) : null;
  const waiting = info?.baseline && info.baseline !== info.version ? contracts.filter((k) => k.proposed > 0) : [];   // the approved history, with changes nobody has approved yet
  return Section(title, null, [
    waiting.length ? h('p', { class: 'pp-says pp-waiting' }, `Not approved yet: ${waiting.length === contracts.length && waiting.length === 1 ? 'this reviewed contract has' : `${waiting.length} of the ${contracts.length} reviewed contracts ${waiting.length === 1 ? 'has' : 'have'}`} a proposed correction (${waiting.map((k) => k.first).join(', ')}). This page shows history ${info.version}; the approved one is ${info.baseline}.`) : null,
    contracts.length ? Career() : null, c ? Current() : h('p', { class: 'pk-none' }, 'He isn’t on a UPS team’s roster today.'),
    unsure ? h('p', { class: 'pp-says' }, 'The records here can’t show whether today’s contract is the earlier one carried on or a new one, so it is not counted as another contract. The next review settles it.') : null,
    blocks.length ? [h('div', { class: 'pk-head' }, H(c ? 'Earlier contracts' : 'His contracts'), order), list1] : c && !contracts.length ? h('p', { class: 'pp-mu' }, begunNow ? `This is his first UPS contract.` : 'Earlier contracts aren’t in this history.') : null,
    later.length ? h('div', { class: 'pp-later' }, H('Not yet reviewed'), h('p', { class: 'pp-mu' }, `This history is checked through ${info.last}. These seasons are MFL’s own record.`), table(`${playerName(p)}, seasons not yet reviewed`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], later.map((r) => fromMFL(r.season, r.team ?? 'Team not on record', r.salary, r.through)), 'is-career')) : null,
    read && read.state !== 'ready' && !dataOf(read) ? h('p', { class: 'pp-mu' }, read.state === 'loading' ? `Reading seasons after ${info.last}…` : `Seasons after ${info.last} couldn’t be read right now.`) : null,
    sure.seasons || sure.waiting ? h('details', { class: 'pp-how pp-sure' }, h('summary', null, `What each season rests on: ${list(MEANING.filter(([key]) => sure[key]).map(([key, , said]) => `${sure[key]} ${said}`))}`), old ? h('p', null, '2011 and 2012 are the thinnest: most 2012 salaries are worked out from other records.') : null, contracts.some((k) => k.unreviewed) ? h('p', null, `Contracts that began after ${info.last} haven’t been reviewed yet. Their teams, dates and prices are from the league’s log.`) : null, MEANING.map(([key, name, , means]) => h('p', null, h('b', null, `${name}: ${plural(sure[key], 'season')}. `), means)), info.baseline && info.baseline !== info.version ? h('p', null, `This is history version ${info.version}, proposed. ${info.baseline} is the approved version.`) : null) : null]);
}

// Contract history on the player page: his UPS career, one contract at a time, oldest first. Each contract opens to how it began, what was first agreed, what
// changed it, who traded for him, each season's salary, and how it ended. What isn't confirmed says so beside the figure, and what isn't on record is said to be
// missing, never guessed. History only: today's figures come from MFL, and no other part of the site reads this (data/contract_history.js).
import { h } from '../../lib/dom.js';
import { careerFrom, coverage, grouped, historyInfo, MOVES, seasonOf, tradesIn } from '../../data/contract_history.js';
import { changesThisSeason } from '../../data/contract_facts.js';
import { pastTeamName } from '../../data/past_team_names.js';
import { contractType, dateLabel, moneyExact, snapshotDateLabel } from '../../format/index.js';
import { KINDS } from '../../data/contract_log.js';
import { dataOf } from './facts.js';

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
  const Step = (when, what, ...more) => h('div', { class: 'pp-change' }, h('b', null, what), h('small', null, when), more.filter(Boolean).map((t) => h('small', null, t)));
  const liveSteps = (rows) => rows.map((r) => Step(stamp(r.at), r.kind === 'myac' ? `Signed through ${season + r.now.years.length - 1}` : KINDS[r.kind] ?? 'Changed', r.kind === 'myac' ? 'Years added before the season.' : null, `${r.now.years.map((v, i) => `${moneyExact(v)} in ${season + i}`).join(', ')}.`)).reverse();
  function changes(k) {
    const raised = k.events.filter((e) => e.kind === 'salaryNow'), used = new Set(), extra = (e) => { const r = raised.find((q) => !used.has(q) && q.date === e.date && q.from === e.from); if (r) used.add(r); return r ? `His ${r.season} salary went from ${money(r.was)} to ${money(r.now)}.` : null; };
    const pay = (e) => (e.salaries.length ? `${e.salaries.map((s) => `${money(s.salary)} in ${s.season}`).join(', ')}.` : null), say = {
      extension: (e) => [`Extended through ${e.now}`, pay(e), extra(e)], restructure: (e) => ['Restructured', pay(e), extra(e)], mym: (e) => { const x = extra(e); return [`MYM through ${e.now}`, pay(e), x, pay(e) || x ? null : 'Years added during the season, at the same salary.']; }, pickupMulti: (e) => [`Signed through ${e.now}`, 'Years added before the season.', pay(e), extra(e)],
      tag: (e) => [`Tagged for ${e.now}${e.amount ? ` at ${money(e.amount)}` : ''}`], tagLost: (e) => [`Tagged${by(e.season, e.franchiseId)}, then won in the tag auction${by(e.season, e.fromId)}${e.amount ? ` for ${money(e.amount)}` : ''}`], paused: (e) => ['Season paused by a suspension', `He was paid half, and the contract moved back a year, through ${e.now}.`],
      restored: () => ['Cut, then restored'], salaryNow: (e) => [`Salary changed for ${e.season}`, `From ${money(e.was)} to ${money(e.now)}.`],
    }, order = [...k.events.filter((e) => !MOVES.has(e.kind) && e.kind !== 'salaryNow'), ...raised];
    const told = order.map((e) => (e.kind === 'salaryNow' && used.has(e) ? null : [e, say[e.kind](e)])).filter(Boolean).sort(([a], [b]) => (a.date ?? a.from ?? `${a.season}`).localeCompare(b.date ?? b.from ?? `${b.season}`));
    const past = told.map(([e, [what, ...more]]) => Step(`${day(e)}${['tagLost', 'restored'].includes(e.kind) ? '' : by(e.season, e.franchiseId)}`, what, ...more, e.proof ? PROOF[e.proof] : null));
    const live = isNow(k) ? liveSteps(changed) : [];
    return [...past, ...live];
  }
  const HANDED = { trade: 'Traded to', dispersal: 'Taken in the dispersal draft by', split: 'Moved in the 2019 ownership split to', unlogged: 'Moved, with no trade logged, to', commissionerMove: 'Moved by the commissioner to' };
  function trades(k) {
    const old = k.events.filter((e) => MOVES.has(e.kind)).map((e) => [`${k.events.some((t) => t.kind === 'tagLost' && t.season === e.season && t.fromId === e.franchiseId && t.franchiseId === e.fromId) ? 'Went after the tag auction to' : HANDED[e.kind]} ${teamThen(e.season, e.franchiseId)}`, inside(day(e))]);
    const since = isNow(k) ? tradesIn(p.moves).filter(([at]) => new Date(at * 1000).toISOString().slice(0, 10) > info.asOf).map(([at, id]) => [`Traded to ${teamName(id)}`, stamp(at)]) : [];
    return [...old, ...since].map(([what, when]) => h('li', null, what, ' ', mu(when)));
  }
  function ended(k) {
    const e = k.end; if (!e) return isNow(k) ? null : `He was still under this contract on ${snapshotDateLabel(info.asOf)}, when this history was last checked. ${c ? 'How it ended isn’t in it yet' : 'MFL’s copy here doesn’t have him on a team'}`; const last = final(k), left = last !== null && last >= e.season, more = left && last > e.season ? `, with a contract through ${last}` : '';
    return { cut: `Cut${more}`, expired: `Contract ended after ${last ?? 'the'}${last ? '' : ' season'}`, unlogged: left && last > e.season ? `Off the roster${more}. How isn’t on record` : `Contract ended after ${last}`, commissioner: `Removed by the commissioner${more}`, freeUndated: 'Off the league’s rosters at no cost', expiredEarly: `Released as expired${more}`, newOwner: 'Cut at no cost by the team’s new owner', tagDropped: 'Dropped at no cost before the auction', replaced: 'Replaced by a new contract' }[e.kind];
  }
  /** What happened to it in a few words, for the closed row. */
  const TOLD = [['extension', 'extended'], ['restructure', 'restructured'], ['mym', 'MYM'], ['pickupMulti', 'years added'], ['tag', 'tagged'], ['tagLost', 'tagged and lost'], ['paused', 'season paused']], TIMES = ['', '', ' twice', ' three times', ' four times', ' five times'];
  const inShort = (k) => TOLD.map(([kind, word]) => { const n = k.events.filter((e) => e.kind === kind).length + (isNow(k) ? changed.filter((r) => r.kind === kind).length : 0); return n ? `${word}${TIMES[n] ?? ` ${n} times`}` : null; }).filter(Boolean).join(', ');
  const OUT = { cut: 'Cut', expired: 'Expired', unlogged: 'Expired', commissioner: 'Removed', freeUndated: 'Released', expiredEarly: 'Released', newOwner: 'Cut', tagDropped: 'Dropped', replaced: 'Replaced' };
  const outcome = (k) => (isNow(k) ? 'Now' : !k.end ? 'Not known' : k.seasons.length || (k.unreviewed && k.end.date >= `${k.first}-09-09`) ? OUT[k.end.kind] : `${OUT[k.end.kind]}${(k.end.date ?? k.end.to ?? `${k.end.season}`) < `${k.first}-09-11` ? ' before Week 1' : ', no games'}`);
  /** How sure a season's two figures are, in one line under the team: 'Salary reconstructed', 'Salary and length disputed', 'Length partly unknown'. Nothing when both are confirmed. */
  function doubt(s) {
    const word = (f) => { const all = s.parts.map((q) => q.sure[f]), w = worst(all); return w === 'unknown' && all.some((v) => v !== 'unknown') ? 'partly unknown' : w; }, a = word('salary'), b = word('final'), w = worst(s.parts.flatMap((q) => [q.sure.salary, q.sure.final]));
    return w ? h('small', { class: `pp-under is-sure is-${w}` }, a && a === b ? `Salary and length ${a}` : [a && `Salary ${a}`, b && (a ? `length ${b}` : `Length ${b}`)].filter(Boolean).join(', ')) : null;
  }
  const line = (s) => { const get = (f) => then(once(s.parts.map((q) => q[f])), f === 'salary' ? money : String); return cells([[String(s.season)], [[once(s.parts.map((q) => teamThen(s.season, q.franchiseId))).join(', then '), doubt(s)]], get('salary'), get('final')]); };
  const fromMFL = (y, team, salary, through, what) => cells([[[String(y), under(what)]], [team], salary === null ? 'Not recorded' : moneyExact(salary), through === null ? 'Not recorded' : String(through)], { class: y === season ? 'is-me' : null });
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
  function Deal(k, isOpen) {
    const did = changes(k), moved = trades(k), end = ended(k), says = notes(k), split = k.seasons.some((s) => s.parts.some((q) => q.sure.salary === 'disputed' || q.sure.final === 'disputed')), price = k.price !== null && k.how !== 'draft' ? ` for ${moneyExact(k.price)}` : '';
    const rows = [...k.seasons.map(line), ...(isNow(k) ? [ownLater ? fromMFL(ownLater.season, ownLater.team ?? 'Team not on record', ownLater.salary, ownLater.through, 'From MFL, not yet reviewed') : null, fromMFL(season, teamName(p.franchiseId), c.currentSalary, c.endSeason, 'From MFL, today')] : ownLater && career.contracts.find((q) => q.running) === k ? [fromMFL(ownLater.season, ownLater.team ?? 'Team not on record', ownLater.salary, ownLater.through, 'From MFL, not yet reviewed')] : [])].filter(Boolean);
    return h('details', { class: 'pp-contract', open: isOpen || null }, h('summary', null, h('span', { class: 'pp-c-years' }, years(k)), h('span', { class: 'pp-c-who' }, h('b', null, teamsOf(k)), h('small', null, `${short(k)}${k.price !== null && k.how !== 'draft' ? `, ${moneyExact(k.price)}` : ''}${inShort(k) ? `, ${inShort(k)}` : ''}${split ? '. Disputed terms' : ''}${k.rulings.length ? '. Commissioner ruling' : ''}`)), h('span', { class: `pp-c-out${isNow(k) ? ' is-now' : ''}` }, outcome(k))),
      h('div', { class: 'pp-c-body' }, k.rulings.map((t) => h('p', { class: 'pp-ruling' }, h('b', null, 'Commissioner ruling. '), t)),
        Fact('Acquired', began(k, price), under(snapshotDateLabel(k.start)), k.tagged?.proof ? under(PROOF[k.tagged.proof]) : null, k.continues ? under('He kept the terms of his earlier contract.') : null), k.unreviewed ? null : Fact('First agreed', first(k)), did.length ? Fact('Changed', did) : null, moved.length ? Fact('Moved', h('ul', { class: 'pp-moved' }, moved)) : null,
        end ? Fact(k.end ? 'Ended' : 'Last known', `${end}.`, k.end && k.end.kind !== 'freeUndated' ? under(k.end.kind === 'unlogged' ? k.end.date ? `No removal is logged. The next record is ${day(k.end)}.` : `No removal is logged. It was ${inside(day(k.end))}.` : day(k.end)) : k.end ? under('The date isn’t on record.') : null) : null,
        rows.length ? table(`${playerName(p)}, the contract that began ${snapshotDateLabel(k.start)}, season by season`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], rows, 'is-career') : null, says.length ? h('ul', { class: 'pp-says' }, says.map((t) => h('li', null, t))) : null));
  }
  const Short = (ks) => h('details', { class: 'pp-contract is-short' }, h('summary', null, h('span', { class: 'pp-c-years' }, span(ks[0].first, ks.at(-1).first)), h('span', { class: 'pp-c-who' }, h('b', null, `${ks.length} short stays`), h('small', null, 'Three game weeks or fewer each')), h('span', { class: 'pp-c-out' })),
    h('div', { class: 'pp-c-body' }, ks.map((k) => { const s = k.seasons[0]?.parts, sal = k.price ?? s?.at(-1).salary ?? k.original[0] ?? null, unsure = s && worst(s.flatMap((q) => [q.sure.salary, q.sure.final])); return Fact(day({ date: k.start }), h('b', null, teamThen(k.first, k.franchiseId)), under(`${BEGAN[k.how][1]}${sal === null ? '' : `, ${moneyExact(sal)}`}. ${ended(k)}, ${inside(day(k.end))}.${k.assumed ? ' One year by rule; no length is on record.' : ''}${unsure ? ` ${WORD[unsure]}.` : ''}`)); })));

  // ---------- the contract he has now, when it began after the reviewed seasons ----------
  const came = career.current === 'new' ? p.moves.find((m) => m.side === 'added' && ['freeAgentAuction', 'expiredRookieAuction', 'blindBid', 'freeAgent'].includes(m.kind)) : null, CAME = { freeAgentAuction: 'auction', expiredRookieAuction: 'springAuction', blindBid: 'blindBid', freeAgent: 'firstCome' };
  const pick = came || career.current !== 'new' ? null : [upsPick(x)].find((d) => d?.year === season) ?? null;
  const begunNow = Boolean(came || pick) || season === seasonOf(info.asOf), moved = career.current === 'new' ? tradesIn(p.moves, came?.at) : [], tagged = came || pick || career.current !== 'new' ? null : changed.find((r) => r.kind === 'tag') ?? null, since = career.current === 'new' ? changed.filter((r) => (['mym', 'extension', 'restructure'].includes(r.kind) || (r.kind === 'myac' && ['blindBid', 'freeAgent'].includes(came?.kind))) && (!came || r.at > came.at)) : [];
  const Current = () => h('details', { class: 'pp-contract', open: true }, h('summary', null, h('span', { class: 'pp-c-years' }, begunNow ? `${season} to now` : 'Today'), h('span', { class: 'pp-c-who' }, h('b', null, teamName(p.franchiseId)), h('small', null, came ? `${BEGAN[CAME[came.kind]][0]}${came.amount ? `, ${moneyExact(came.amount)}` : ''}` : typeNow(c.contractStatus))), h('span', { class: 'pp-c-out is-now' }, 'Now')),
    h('div', { class: 'pp-c-body' }, came ? Fact('Acquired', `${BEGAN[CAME[came.kind]][1]}${came.amount ? ` for ${moneyExact(came.amount)}` : ''} by ${teamName(came.franchiseId)}`, under(stamp(came.at))) : pick ? Fact('Acquired', `Drafted ${pick.round}.${String(pick.slot).padStart(2, '0')} in the ${season} UPS Rookie Draft${pick.teamName ? ` by ${pick.teamName}` : ''}`) : tagged ? Fact('Acquired', `Tagged by ${teamName(tagged.team)} for ${moneyExact(tagged.now.years[0])}`, under(stamp(tagged.at))) : null, since.length ? Fact('Changed', liveSteps(since)) : null, moved.length ? Fact('Moved', h('ul', { class: 'pp-moved' }, moved.map(([at, id]) => h('li', null, `Traded to ${teamName(id)}`, ' ', mu(stamp(at)))))) : null, table(`${playerName(p)}, contract today`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], [fromMFL(season, teamName(p.franchiseId), c.currentSalary, c.endSeason, 'From MFL, today')], 'is-career')));

  // ---------- the career ----------
  const { unsure } = career, n = contracts.length + (career.current === 'new' && !unsure ? 1 : 0), named = new Map(); const had = (y, id) => { if (!id) return; const t = teamThen(y, id); if (!named.has(t)) named.set(t, new Set()); named.get(t).add(y); };
  for (const k of contracts) { had(k.first, k.franchiseId); for (const s of k.seasons) for (const q of s.parts) had(s.season, q.franchiseId); for (const e of k.events) if (e.kind !== 'salaryNow') had(e.season, e.franchiseId); if (heldInto(k)) had(heldInto(k), heldBy(k).at(-1)?.[1]); }
  if (career.current === 'new') { had(season, came?.franchiseId ?? pick?.franchiseId ?? tagged?.team); for (const [, id] of moved) had(season, id); }
  if (c) had(season, p.franchiseId);
  const waiting = info?.baseline && info.baseline !== info.version ? contracts.filter((k) => k.proposed > 0) : [];   // the approved history, with changes nobody has approved yet
  const sure = coverage(contracts), blocks = grouped(contracts), old = contracts.some((k) => k.seasons.some((s) => s.season < 2013)), lastId = contracts.at(-1)?.id;
  return Section(title, contracts.length ? `${plural(n, 'UPS contract')} since ${contracts[0].first}, oldest first.` : begunNow ? `His first UPS contract began in ${season}.` : 'His UPS contract today. Earlier ones aren’t in this history.', [
    waiting.length ? h('p', { class: 'pp-says pp-waiting' }, `Not approved yet: ${waiting.length === contracts.length && waiting.length === 1 ? 'this reviewed contract has' : `${waiting.length} of the ${contracts.length} reviewed contracts ${waiting.length === 1 ? 'has' : 'have'}`} a proposed correction (${waiting.map((k) => k.first).join(', ')}). This page shows history ${info.version}; the approved one is ${info.baseline}.`) : null,
    named.size ? h('div', { class: 'pp-teams' }, H('UPS teams'), h('ul', null, [...named].sort((a, b) => Math.min(...a[1]) - Math.min(...b[1])).map(([t, ys]) => h('li', null, t, ' ', mu(runs([...ys].sort((a, b) => a - b))))))) : null,
    h('div', { class: 'pp-contracts' }, blocks.map((g) => (g.short ? Short(g.short) : Deal(g.contract, isNow(g.contract) || (!c && g.contract.id === lastId)))), career.current === 'new' ? Current() : null),
    unsure ? h('p', { class: 'pp-says' }, 'The records here can’t show whether today’s contract is the earlier one carried on or a new one, so it is not counted as another contract. The next review settles it.') : null,
    later.length ? h('div', { class: 'pp-later' }, H('Not yet reviewed'), h('p', { class: 'pp-mu' }, `This history is checked through ${info.last}. These seasons are MFL’s own record.`), table(`${playerName(p)}, seasons not yet reviewed`, [['Season', 1], ['Team', 1], ['Salary'], ['Through']], later.map((r) => fromMFL(r.season, r.team ?? 'Team not on record', r.salary, r.through)), 'is-career')) : null,
    read && read.state !== 'ready' && !dataOf(read) ? h('p', { class: 'pp-mu' }, read.state === 'loading' ? `Reading seasons after ${info.last}…` : `Seasons after ${info.last} couldn’t be read right now.`) : null,
    contracts.some((k) => k.unreviewed) ? h('p', { class: 'pp-mu' }, `Contracts that began after ${info.last} haven’t been reviewed yet. Their teams, dates and prices are from the league’s log.`) : null,
    sure.seasons ? h('div', { class: 'pp-sure' }, h('p', { class: 'pp-mu' }, sure.confirmed === sure.seasons ? 'MFL’s own records confirm every reviewed season here.' : `MFL’s own records confirm ${sure.confirmed} of these ${sure.seasons} contract seasons in full. Anything else is marked.`, old ? ' 2011 and 2012 are the thinnest: most 2012 salaries are worked out from other records.' : null),
      h('details', { class: 'pp-how' }, h('summary', null, 'What the marks mean'), MEANING.map(([w, t]) => h('p', null, h('b', null, `${w}. `), t)))) : null]);
}

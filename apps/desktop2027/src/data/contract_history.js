// One player's UPS contracts, from the approved contract history (contract_history_book.js). HISTORY ONLY: nothing about today's cap, trades, penalties or
// contract actions may read this file (tests/contract_history_apart.check.mjs). The current contract always comes from MFL.
//
// Every value says what it rests on: confirmed (MFL's own record states it), ruled (the commissioner set it, whatever MFL shows), reconstructed (worked out from
// other records), disputed (two records disagree and it isn't settled) or unknown. Unknown is null, never zero. Players and contracts are matched by their permanent IDs, never by name. Pure.
import { CONTRACT_HISTORY_TEXT } from './contract_history_book.js';
import { etParts } from '../format/format.js';

export const HISTORY_VERSION = '3.4-rc8';
const HOW = { a: 'auction', b: 'blindBid', f: 'firstCome', d: 'draft', x: 'springAuction', w: 'claim', c: 'commissioner' };
const EVENT = { T: 'trade', D: 'dispersal', S: 'split', U: 'unlogged', M: 'commissionerMove', E: 'extension', R: 'restructure', Y: 'mym', P: 'pickupMulti', G: 'tag', V: 'tagMatched', A: 'agreement', C: 'salaryNow', X: 'paused', Z: 'restored', L: 'loaded' };
const END = { c: 'cut', e: 'expired', u: 'unlogged', m: 'commissioner', f: 'freeUndated', l: 'expiredEarly', n: 'newOwner', t: 'tagDropped', s: 'replaced', g: 'wonAway' };
const SURE = { C: 'confirmed', S: 'ruled', R: 'reconstructed', D: 'disputed', U: 'unknown' };
const PROOF = { s: 'requested', d: 'disputed', i: 'reconstructed', u: 'unknown' };
const SHAPE = { f: 'flat', h: 'frontLoaded', b: 'backLoaded', v: 'uneven' }, TAG_TYPE = { f: 'franchise', t: 'transition', o: 'offense', d: 'defense' }, WITH = { o: 'offer', f: 'seller', n: 'buyer', b: 'before' };
const RESHAPED = { f: 'flipped', e: 'spread evenly', h: 'front-loaded', b: 'back-loaded', r: 'restructured' }, RESTS = { m: 'mfl', g: 'mflOpen', b: 'bid', k: 'reply', l: 'log', n: 'thisSeason', p: 'due', x: 'mflText', f: 'filing', w: 'worked', d: 'draftSlot', r: 'rule', c: 'ruling' };
const OUTCOME = { k: 'kept', w: 'lost', d: 'dropped' };      // a tag that was asked for and never carried out isn't the owners' to see: a file that has one is refused
export const MOVES = new Set(['trade', 'dispersal', 'split', 'unlogged', 'commissionerMove']);

const team = (n) => (n == null ? null : String(n).padStart(4, '0')), usd = (k) => (k == null ? null : Math.round(k * 1000));
const refuse = (why) => { throw new Error(`contract history: ${why}`); }, known = (table, code) => (Object.hasOwn(table, code) ? table[code] : refuse(`a code it doesn't know, ${code}`));
/** 20190908 -> '2019-09-08'. 2016 alone is a season with no day. */
const iso = (n) => { const t = String(n); return t.length === 8 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : null; };
/** { date } a day, { from, to } somewhere between two days, or { season } alone. season: January and February finish the season before. */
export const seasonOf = (date) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 3 ? 1 : 0);
const when = (d) => { if (Array.isArray(d)) { const [from, to] = d.map(iso); return { date: null, from, to, season: seasonOf(from) }; } const date = iso(d); return { date, from: null, to: null, season: date ? seasonOf(date) : Number(d) }; };
const part = ([from, to, held, salary, final, sure, range]) => ({ from, to, franchiseId: team(held), salary: usd(salary), final: final ?? null, sure: { salary: known(SURE, sure[0]), final: known(SURE, sure[1]) },
  // the two values it was one of, while the day it changed isn't on record
  either: range ? { salary: range[0] == null ? null : [usd(range[0]), usd(range[1])], final: range[2] == null ? null : [range[2], range[3]] } : null });
const seasonRow = ([season, parts, mfl, other]) => ({ season, parts: parts.map(part), mfl: mfl ? { salary: usd(mfl[0]), final: mfl[1] ?? null } : null, other: (other ?? []).map(([f, v]) => (f === 's' ? { field: 'salary', value: usd(v) } : { field: 'final', value: v })) });
/**
 * One step, in the order the contract went through them (two on one day are in their contractual order, which the clock alone can't give). now: the last season after it.
 * withTrade: { why, filed, filedAt, traded } when the change was part of a trade. Its own time isn't on record; only the trade's and the paperwork's are. traded: the trade's day, when the change has a time of its own from before it.
 * joined: 'extension' for an extension asked for together with a restructure or a load, 'final' for the terms that followed. The two are one filing, always side by side. onePost: asked for in a post, not on a form. reshaped: what the second did to the salaries.
 * behind: what is behind the step, for the page's own fold: records, filed and filedAt, rests (where each season's pay comes from, and mflSame where MFL's record shows the same amount without being its source), why, mfl (what MFL charged where it was something else), mflSame.
 * tag.is: kept by his team, lost to another, or dropped before the auction. What came after the contract is never here: see tagHistory.
 * salaries: what each season paid from then on, null where it isn't on record, worked: true where it was worked out from other records. filed: false when franchiseId is the team that had him, because who sent it in isn't on record.
 */
const event = (e, said) => ({ kind: known(EVENT, e.e), ...when(e.d), time: e.h ?? null, franchiseId: team(e.t), fromId: team(e.u), filed: e.b !== 1, now: e.y ?? null, amount: usd(e.m), opening: usd(e.o), shape: e.l ? known(SHAPE, e.l) : null, salaries: (e.s ?? []).map(([season, v, worked]) => ({ season, salary: usd(v), ...(worked ? { worked: true } : null) })), proof: e.q ? known(PROOF, e.q) : null, note: e.i ?? null,
  withTrade: e.w ? { why: known(WITH, e.w[0]), filed: e.w[1] ? iso(e.w[1]) : null, filedAt: e.w[2] ?? null, traded: e.w[3] ? iso(e.w[3]) : null } : null, joined: e.j ? (e.j === 1 ? 'extension' : 'final') : null, onePost: e.jp === 1, reshaped: e.rs ? known(RESHAPED, e.rs) : null,
  behind: e.g ? { records: (e.g.r ?? []).map((n) => said[n] ?? refuse('a record with no name')), filed: e.g.f ? iso(e.g.f[0]) : null, filedAt: e.g.f?.[1] ?? null, rests: [...(e.g.h ?? '')].map((c, i) => ({ season: e.s?.[i]?.[0] ?? refuse('a pay with no season'), on: known(RESTS, c.toLowerCase()), ...(c !== c.toLowerCase() ? { mflSame: true } : null) })), why: e.g.y == null ? null : said[e.g.y] ?? refuse('a reason with no words'), mfl: (e.g.m ?? []).map(([season, v]) => ({ season, salary: usd(v) })), mflSame: e.g.k === 1 } : null, tag: e.z ? { is: known(OUTCOME, e.z), type: e.k ? known(TAG_TYPE, e.k) : null, asked: e.n !== 1 } : null });
/** The steps, and a refusal when the two halves of one filing aren't side by side. */
function eventsOf(all, said) { const out = all.map((e) => event(e, said)); out.forEach((e, i) => { if ((e.joined === 'extension' && out[i + 1]?.joined !== 'final') || (e.joined === 'final' && out[i - 1]?.joined !== 'extension')) refuse('half of a filing'); }); return out; }
function contract(playerId, c, { rulings, last, said = [] }) {
  const start = `${c.k.slice(0, 4)}-${c.k.slice(4, 6)}-${c.k.slice(6, 8)}`;
  return { id: `${playerId}-${c.k}`, how: known(HOW, c.h), start: c.z ? when(c.z).date : start, tagged: c.g ? { franchiseId: team(c.g[0]), proof: c.g[1] ? known(PROOF, c.g[1]) : null } : null, franchiseId: team(c.t), price: usd(c.p), first: c.y[0], final: c.y[1] ?? null, original: (c.o ?? []).map(usd), shape: c.a ? known(SHAPE, c.a) : null, beyond: c.l ? { season: last + 1, salary: usd(c.l[0]), final: c.l[1] ?? null } : null, assumed: c.b === 1, unreviewed: c.y[0] > last, proposed: c.v ?? null, continues: c.c ? `${playerId}-${c.c}` : null,
    seasons: c.s.map(seasonRow), events: eventsOf(c.e ?? [], said), end: c.x ? { kind: known(END, c.x[0]), ...when(c.x[1]) } : null, running: c.n ? { franchiseId: team(c.n[0]), final: c.n[1] ?? null } : null,
    rulings: (c.r ?? []).map((id) => (Object.hasOwn(rulings, id) ? rulings[id] : refuse('a ruling with no words'))) };
}

let read = { text: null, about: null, people: null, lines: null };
function open(text) {
  if (read.text === text) return read; const [head, ...lines] = text.split('\n'), about = JSON.parse(head);
  if (about.version !== HISTORY_VERSION) refuse('another version than this page was made for');
  // a line: ID|Last, First|position|his contracts
  const people = new Map(), held = new Map(); for (const l of lines) { const a = l.indexOf('|'), b = l.indexOf('|', a + 1), c = l.indexOf('|', b + 1), id = l.slice(0, a); if (a < 1 || b < 0 || c < 0 || held.has(id)) refuse('a line it can’t read'); held.set(id, l.slice(c + 1)); people.set(id, { id, name: l.slice(a + 1, b).replace(/^([^,]+), (.+)$/, '$2 $1'), pos: l.slice(b + 1, c) || null }); }
  return (read = { text, about, people, lines: held });
}
/** { version, baseline: the approved version it is built on, proposed: corrections in it that nobody has approved yet, first, last, asOf } or null when this build has no history. Throws when the file can't be trusted. */
export function historyInfo(text = CONTRACT_HISTORY_TEXT) { if (text === null) return null; const { version, baseline = null, proposed = null, first, last, asOf } = open(text).about; return { version, baseline, proposed, first, last, asOf }; }
/** Every contract of one player, oldest first; [] when he has none. One that began after the last reviewed season is `unreviewed`. beyond: what a contract that ended in the season being played called for then, not reviewed either. */
export function contractsOf(playerId, text = CONTRACT_HISTORY_TEXT) {
  if (text === null) return []; const { lines, about } = open(text), id = String(playerId).replace(/^0+/, ''), line = lines.get(id); return line ? JSON.parse(line).map((c) => contract(id, c, about)) : [];
}

/** Everyone the history covers: [{ id, name, pos }], in no order. For finding a player who isn't in MFL's current list; [] when this build has no history. */
export function everyoneInHistory(text = CONTRACT_HISTORY_TEXT) { if (text === null) return []; try { return [...open(text).people.values()]; } catch { return []; } }
export const inHistory = (playerId, text = CONTRACT_HISTORY_TEXT) => everyoneInHistory(text).find((p) => p.id === String(playerId).replace(/^0+/, '')) ?? null;

// ---------- the league's tags ----------
/** Tag prices, in bands to choose from: [key, from, up to but not including]. */
export const TAG_PRICES = Object.freeze([['low', null, 10000], ['mid', 10000, 30000], ['high', 30000, 50000], ['top', 50000, null]]);
/** How tagging has worked: [the seasons, what the rules were]. */
export const TAG_ERAS = Object.freeze([
  ['2012 to 2017', 'Franchise and transition tags. Other teams could bid, on the league’s forum. A franchise tag started at the average of the top five salaries at his position and a transition tag at the top ten, or $1,000 more than he made if that was higher. He could be tagged again the next season.'],
  ['2018 and 2019', 'The same two tags, with the bidding in MFL’s auction. The same team couldn’t tag him twice on one contract.'],
  ['2020', 'The same two tags, still with bidding. The first tag cost at least 10% more than his salary and the second at least 20% more. Two tags at most, never twice by the same team.'],
  ['2021 to 2024', 'Tiers by position took over: one offense tag and one defense or kicker tag a team. The tier set the opening bid and what a winning team paid in picks. Other teams could still bid. Once tagged, he couldn’t be tagged or extended until he had gone through the Free Agent Auction.'],
  ['2025 on', 'The same tiers and limits, with no bidding: the team that tags him keeps him at the tag price.'],
]);
const RESULT = { e: 'expired', s: 'running', a: 'again', c: 'cut', x: 'extended', w: 'lost', d: 'dropped' }, KEPT = new Set(['expired', 'running', 'again', 'cut', 'extended']);
/**
 * Every tag carried out, newest first. Each is its own event, also when he was tagged two seasons in a row. result: kept and then `expired`, `running`, tagged `again`, `cut` after the auction or
 * `extended`; `lost` to another team; or `dropped` before the auction. inARow: 2 when his season before was tagged too, and sameContract says
 * whether that was on this same contract. next: who got him after it, and for how much. null when this build has no history.
 */
export function tagHistory(text = CONTRACT_HISTORY_TEXT) {
  if (text === null) return null; const { about, people } = open(text);
  return (about.tags ?? []).map((t) => { const result = known(RESULT, t.r), who = people.get(t.p) ?? refuse('a tag on a player it doesn’t have'); return { season: t.y, playerId: t.p, name: who.name, pos: who.pos, franchiseId: team(t.t), type: t.k ? known(TAG_TYPE, t.k) : null, result, kept: KEPT.has(result),
    opening: usd(t.o), price: usd(t.m), asked: t.q ? iso(t.q) : null, decided: t.d ? iso(t.d) : null, wonBy: team(t.w), back: t.b ? iso(t.b) : null, next: t.x ? { date: iso(t.x[0]), how: known(HOW, t.x[1]), franchiseId: team(t.x[2]), price: usd(t.x[3]) } : null, inARow: t.a ?? 1, sameContract: t.c == null ? null : t.c === 1, note: t.i ?? null, proof: t.s ? known(PROOF, t.s) : null }; });
}

const WINS = new Set(['freeAgentAuction', 'expiredRookieAuction', 'blindBid', 'freeAgent']);
/** A move's day as the league counts days, Eastern, like the history's own: 'YYYY-MM-DD'. seconds: MFL's time. */
export const moveDay = (seconds) => { const { y, m, day } = etParts(seconds * 1000); return [y, m, day].map((n) => String(n).padStart(2, '0')).join('-'); };
/** This season's trades of one player, oldest first: [when, the team that got him]. The league keeps each trade once, told from either team's side. */
export const tradesIn = (moves, after = 0) => moves.filter((m) => m.kind === 'trade' && m.at > after).map((m) => [m.at, m.side === 'added' ? m.franchiseId : m.partnerId]).filter(([, id]) => id).sort(([a], [b]) => a - b);
/** A few weeks on one team, with nothing else to tell. A season that isn't reviewed has no weeks to count, so its days are. */
const days = (c) => (Date.parse(c.end.date) - Date.parse(c.start)) / 864e5;
const isShort = (c) => c.end && c.how !== 'draft' && !c.tagged && !c.events.length && !c.rulings.length && c.seasons.length < 2 && (!c.unreviewed || days(c) <= 21) && c.seasons.every((s) => !s.mfl && !s.other.length && s.parts.reduce((n, p) => n + (p.to - p.from + 1), 0) <= 3);
/**
 * Is the contract he has today the one the history left running? An extension, a restructure or a trade keeps a contract; a win at auction or on waivers starts one.
 * The build's own log can't know what was done after the build, so what MFL says today is weighed too: its status and its last year.
 * -> { is: 'same' | 'new' | 'unsure', why }. 'unsure' never joins two contracts and never says there are two: the page shows both records and says it can't tell.
 */
export function sameContract({ now, running, moves = [], season, info, through = running?.running.final ?? null, extended = false, between = [] }) {
  if (!now || !running) return { is: 'new', why: 'nothing was running' };
  const checked = seasonOf(info.asOf), since = moves.filter((m) => moveDay(m.at) > info.asOf), won = since.some((m) => m.side === 'added' && WINS.has(m.kind)); if (won) return { is: 'new', why: 'won since' };
  const ends = now.endSeason ?? null, grew = extended || /ext/i.test(now.contractStatus ?? ''), sure = (is, why) => (is === 'same' ? agrees(why) : { is, why });
  // the same contract has to be where the trades since then put it, and nobody may have let him go
  const agrees = (why) => { if (since.some((m) => m.side === 'removed' && m.kind !== 'trade' && (WINS.has(m.kind) || m.kind === 'commissioner'))) return { is: 'unsure', why: 'let go since, with no new signing on record' }; const team = tradesIn(since).at(-1)?.[1] ?? running.running.franchiseId; return now.franchiseId && team && now.franchiseId !== team ? { is: 'unsure', why: 'on another team, with no trade on record' } : { is: 'same', why }; };
  // a whole season nobody has reviewed lies between: this season's moves can't rule out that he was let go and signed again in it
  if (season > checked + 1 && !(between.length === season - checked - 1 && between.every((r) => r.through === through))) return through !== null && through < season && !grew ? { is: 'new', why: 'it had run out' } : { is: 'unsure', why: 'a season between hasn’t been reviewed' };
  if (running.first === season) return sure('same', 'begun this season');                      // years are added to a new contract until the season begins
  if (through === null) return season === checked ? sure('same', 'still running') : { is: grew ? 'unsure' : 'new', why: 'its last year isn’t on record' };
  if (ends === null) return season === checked || through >= season || grew ? sure('same', 'still running') : { is: 'new', why: 'it had run out' };
  if (ends === through) return sure('same', 'the same last year'); if (ends < through) return { is: 'unsure', why: 'MFL has it ending sooner' };
  return grew ? sure('same', 'extended') : through < season ? { is: 'new', why: 'it had run out' } : { is: 'unsure', why: 'longer, with no extension on record' };
}

/**
 * One player's career. now: his contract today from MFL, or null. season: the live season. moves: this season's moves. league: seasons from MFL's record, read
 * live, used only for finished seasons the book hasn't reviewed yet. extended: the live log has an extension for him this season, so a contract in its last year went on.
 *
 * No contract and no season can appear twice: the book ends at its last season, the league's rows start after it, and the live season is only ever MFL's.
 * The contract he has today is joined to its own history when the book says it was still running and nobody has won him since.
 * unsure: { id, why } when today's contract may be the one the history left running and nothing proves it either way.
 * -> { state: 'ready'|'none'|'failed', info, contracts, current: contract id | 'new' | null, unsure, later: [...], teams: [{franchiseId, seasons}] }
 */
export function careerFrom({ playerId, now = null, season, moves = [], league = null, extended = false }, text = CONTRACT_HISTORY_TEXT) {
  let info, contracts; try { info = historyInfo(text); contracts = contractsOf(playerId, text); } catch { return { state: 'failed', info: null, contracts: [], current: null, later: [], teams: [] }; }
  if (!info) return { state: 'none', info: null, contracts: [], current: now ? 'new' : null, later: [], teams: [] };
  const checked = seasonOf(info.asOf), running = contracts.find((c) => c.running) ?? null, later = (league ?? []).filter((r) => r.season > info.last && r.season < season).sort((a, b) => a.season - b.season);
  // the season the book was checked in was still being played: MFL's finished row for it belongs to the contract that was running then
  const own = running ? later.find((r) => r.season === checked && r.salary) ?? null : null, through = Math.max(...[running?.running.final, own?.through].filter(Boolean));
  const match = sameContract({ now, running, moves, season, info, through: Number.isFinite(through) ? through : null, extended, between: later.filter((r) => r !== own) }), joined = match.is === 'same';
  // begun this season: the live record tells it, so the book's copy steps aside until the season is over
  const fresh = joined && running.first === season; if (fresh) contracts = contracts.filter((c) => c !== running);
  // MFL's copy can be a day or two older than the history: when it still has him on the contract the history says has ended, that one contract is told once, as MFL's copy has it
  const won = now && !joined ? moves.filter((m) => m.side === 'added' && WINS.has(m.kind)).sort((x, y) => y.at - x.at)[0] : null, same = won ? contracts.at(-1) : null;
  if (same?.unreviewed && same.end && same.franchiseId === won.franchiseId && Math.abs(Date.parse(same.start) - Date.parse(moveDay(won.at))) <= 864e5) contracts = contracts.slice(0, -1);
  const teams = new Map(), held = (id, y) => { if (!id) return; if (!teams.has(id)) teams.set(id, new Set()); teams.get(id).add(y); };
  for (const c of contracts) for (const s of c.seasons) for (const p of s.parts) held(p.franchiseId, s.season);
  return { state: 'ready', info, contracts, current: joined && !fresh ? running.id : now ? 'new' : null, unsure: match.is === 'unsure' ? { id: running.id, why: match.why } : null, ownLater: own, later: later.filter((r) => r !== own), teams: [...teams].map(([franchiseId, seasons]) => ({ franchiseId, seasons: [...seasons].sort() })) };
}
/** The contracts in order, with two or more short stays in a row put together. */
export function grouped(contracts) {
  const out = []; for (const c of contracts) { const last = out.at(-1); if (isShort(c)) { if (last?.short) last.short.push(c); else out.push({ short: [c] }); } else out.push({ contract: c }); }
  return out.flatMap((g) => (g.short?.length === 1 ? [{ contract: g.short[0] }] : [g]));
}
/** What each reviewed season rests on, by its least sure figure. */
export function coverage(contracts) {
  const count = { seasons: 0, confirmed: 0, ruled: 0, reconstructed: 0, disputed: 0, unknown: 0 };
  for (const c of contracts) for (const s of c.seasons) { const all = s.parts.flatMap((p) => [p.sure.salary, p.sure.final]); count.seasons += 1; count[['unknown', 'disputed', 'reconstructed', 'ruled'].find((k) => all.includes(k)) ?? 'confirmed'] += 1; }
  return count;
}

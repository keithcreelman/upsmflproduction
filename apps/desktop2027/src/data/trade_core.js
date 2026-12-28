// A trade between two or three teams as data: who sends what to whom, what it does to every team, and which league rules it meets.
// Market and Front Office both ask this file, so a trade gets one answer. No page code; nothing here can send anything.
//
// The money is capRoom() and commitments() asked again about the rosters as they would be. An extension that goes with a player is the Front Office's own
// (cap_team.js: the same window, the same price), so one inside a trade can't be easier or cheaper than one made alone.
//
//   draft { teams: [me, partner(, third)], gives: { fid: { players: {id: to}, picks: {ref: to}, salary: {to: dollars} } }, ext: { playerId: 1 | 2 }, note, counterOf, left, who }
//   A draft is plain data, so it can be kept in this browser and read back.
import { noExtension } from './tag_limits.js';
import { capRoom, contractYears, nextRoomNote } from './cap_room.js';
import { commitments } from './cap_adjustments.js';
import { officeTeam, extensionPrice } from './cap_team.js';
import { loadedKind, LIMITS } from './restructure.js';
import { rosterLimit, AUCTION_LIMIT } from './roster_limit.js';
import { tradeWindow, capYear, capApplies, capNow } from './trade_season.js';
import { todayOr } from './today.js';
import { etDay } from '../live/when.js';
import { moneyExact } from '../format/index.js';

export { tradeWindow };   // when trades are open: trade_season.js, with the other dates
export const SALARY_STEP = 1000, THREE_YEAR_LIMIT = 6;
const plain = (o) => JSON.parse(JSON.stringify(o)), half = (n) => Math.floor(n / 2 / SALARY_STEP) * SALARY_STEP;
const sideOf = () => ({ players: {}, picks: {}, salary: {} });
export const newDraft = (teams, more = {}) => ({ teams: [...teams], gives: Object.fromEntries(teams.map((t) => [t, sideOf()])), ext: {}, note: '', counterOf: null, left: 0, who: null, ...more });
/** The same draft with other teams. What the teams that stay send each other is kept; the rest drops out. */
export function withTeams(draft, teams) {
  const next = newDraft(teams, { ...plain({ ...draft, gives: undefined }), teams: [...teams] });
  for (const from of teams) for (const kind of ['players', 'picks', 'salary']) for (const [what, to] of Object.entries(draft.gives[from]?.[kind] ?? {})) {
    if (kind === 'salary' ? teams.includes(what) : teams.includes(to)) next.gives[from][kind][what] = to;
    else if (kind !== 'salary' && teams.length === 2) next.gives[from][kind][what] = teams.find((t) => t !== from);
  }
  return tidy(next);
}
/** An extension belongs to a player in the trade. One whose player left goes with him. */
function tidy(draft) { for (const id of Object.keys(draft.ext)) if (!draft.teams.some((t) => id in draft.gives[t].players)) delete draft.ext[id]; return draft; }
export const giverOf = (draft, playerId) => draft.teams.find((t) => playerId in draft.gives[t].players) ?? null;
const change = (draft, fn) => { const next = plain(draft); fn(next); return tidy(next); };
export const put = (draft, from, kind, what, to) => change(draft, (d) => { d.gives[from][kind][what] = to; });
export const take = (draft, from, kind, what) => change(draft, (d) => { delete d.gives[from][kind][what]; });
export const putSalary = (draft, from, to, dollars) => change(draft, (d) => { if (dollars === 0) delete d.gives[from].salary[to]; else d.gives[from].salary[to] = dollars; });
export const putExtension = (draft, playerId, years) => change(draft, (d) => { if (years) d.ext[playerId] = years; else delete d.ext[playerId]; });
export const isEmpty = (draft) => draft.teams.every((t) => ['players', 'picks', 'salary'].every((k) => !Object.keys(draft.gives[t][k]).length));

/** Salary nobody put in the trade is a true $0. */
const sent = (side, to) => (Object.hasOwn(side.salary, to) ? side.salary[to] : 0);
/** Every hand-over from one team to another: [{ from, to, players, picks, salary }]. Only the ones with something in them. */
export function legs(draft) {
  return draft.teams.flatMap((from) => draft.teams.filter((to) => to !== from).map((to) => {
    const g = draft.gives[from], going = (kind) => Object.keys(g[kind]).filter((x) => g[kind][x] === to);
    return { from, to, players: going('players'), picks: going('picks'), salary: sent(g, to) };
  })).filter((l) => l.players.length || l.picks.length || l.salary !== 0);
}

// ---------- contracts ----------
const rowOf = (snapshot, id) => snapshot.contracts?.rows.find((r) => r.playerId === id) ?? null;
const rookie = (status) => /^Rookie/.test(status ?? '') && !/Ext/.test(status);
/**
 * The most traded salary that can go with these players to one team: half their salaries, taxi squad players not counted, whole thousands.
 * null when a salary isn't known. ahead: the season the money counts in (tradeWindow().money): 1 uses next season's salaries.
 */
export function salaryLimit(snapshot, players, ahead = 0) {
  const rows = players.map((id) => rowOf(snapshot, id)), pay = (r) => (ahead ? (r.remainingYears > ahead ? r.salarySchedule?.[ahead] : 0) : r.currentSalary);
  if (rows.some((r) => !r || !Number.isFinite(pay(r)))) return null;
  return half(rows.reduce((n, r) => n + (r.rosterStatus === 'TAXI_SQUAD' ? 0 : pay(r)), 0));
}
/** The pre-season contract choice comes first for a new auction win (league_context_v1.md §A3), so an extension can't be added to a trade yet. */
const newWin = (c) => c.term === 1 && /^Vet-(ERA|FAA)$/.test(c.contractStatus);
/**
 * Whether the team that has him could extend him right now, which is the only way an extension can go with a trade (§A6, §C4).
 * -> { ok, why, options: [{ years, next, total, guaranteed, raise, schedule, league }] }
 */
export function extensionOf(snapshot, franchiseId, playerId) {
  const no = (why) => ({ ok: false, why, options: [] }), row = officeTeam(snapshot, franchiseId).rows.find((r) => r.id === playerId), c = row?.contract;
  if (!c) return no('No contract is on file for this player.');
  if (row.tagLimit) return no(noExtension(row.tagLimit));
  if (c.remainingYears > 1) return no(`Only a player in the last contract year can be extended. This contract runs through ${row.end}.`);
  if (newWin(c)) return no('A new auction win gets its years at the contract deadline, not in a trade.');
  const window = row.actions.find((a) => a.key === 'extend');
  if (!window) return no('The extension window is closed.');
  if (window.state !== 'now') return no(window.state === 'later' ? `The extension window opens ${window.when}.` : window.detail ?? 'The league says this player can’t be extended.');
  const options = [1, 2].flatMap((years) => { const p = extensionPrice(row, years, snapshot.season); return p.ok && !p.full ? [{ years, next: p.next, raise: p.raise, total: p.tcv, guaranteed: p.guaranteed, average: p.average, schedule: [c.currentSalary, ...Array(years).fill(p.next)], league: p.league === true }] : []; });
  return options.length ? { ok: true, why: null, when: window.when, options } : no(extensionPrice(row, 1, snapshot.season).reason ?? 'The price of an extension isn’t known.');
}
/** His contract as it leaves: this season's salary doesn't change, the added years are level (§C4). */
function extended(c, p) {
  return { ...c, remainingYears: 1 + p.years, term: 1 + p.years, salarySchedule: p.schedule, tcv: p.schedule.reduce((a, b) => a + b, 0), aavSegments: [p.average, p.next], contractStatus: `${rookie(c.contractStatus) ? 'Rookie' : 'Vet'}-Ext${p.years}` };
}
/** Every contract as it would be after the trade. A player arrives on the active roster, even from a taxi squad (§A6). */
function rowsAfter(snapshot, draft) {
  const to = new Map(draft.teams.flatMap((t) => Object.entries(draft.gives[t].players)));
  return (snapshot.contracts?.rows ?? []).map((r) => {
    if (!to.has(r.playerId)) return r;
    const years = draft.ext[r.playerId], price = years ? extensionOf(snapshot, r.franchiseId, r.playerId).options.find((o) => o.years === years) : null;
    return { ...(price ? extended(r, price) : r), franchiseId: to.get(r.playerId), rosterStatus: 'ROSTER' };
  });
}
/**
 * What counts against the two contract limits.
 *   loaded  every loaded contract on the roster now, whatever its last season: the league counts them that way all year. Injured reserve and the taxi squad count.
 *   blanks  players whose contract isn't filled in, or can't be told: each one is counted as loaded, so loaded + blanks is the most it can be
 *   three   three-year contracts in the season `ahead` seasons on
 */
function limitsOf(rows, blanks, ahead) {
  const kinds = rows.map(loadedKind);
  return { loaded: kinds.filter(Boolean).length, blanks: [...rows.filter((r, i) => kinds[i] === null).map((r) => r.playerId), ...blanks], three: rows.filter((r) => r.remainingYears - ahead === 3 && !rookie(r.contractStatus)).length };
}
/** Everyone with no contract to read, by team: MFL's blank ones, and a player on a roster or in the trade with none at all. */
function blanksOf(snapshot, moving) {
  const has = new Set((snapshot.contracts?.rows ?? []).map((r) => r.playerId)), at = new Map();
  for (const r of [...(snapshot.rosters?.rows ?? []), ...(snapshot.contracts?.unread ?? [])]) if (!has.has(r.playerId)) at.set(r.playerId, r.franchiseId);
  for (const [id, from] of moving) if (!has.has(id)) at.set(id, from);
  return at;
}

// ---------- what it does ----------
/**
 * Every team before and after: { fid: { years, over, why, roster, limits } }.
 *   years  [{ year, sent, received, before, after, roomBefore, roomAfter, projected }]: counted salaries and cap room, this season and the next two
 *   cap    { year, room, applies }: the season the cap limit is measured in, the room after the trade, and whether the limit is on now (trade_season.js: 'may' while that isn't settled, null: can't be confirmed). Measured on this season, and on the next one from the day its auction opens
 *          or may have opened (§G4). That is where it is measured; whether the limit applies during that auction isn't settled
 *   over   { amount, applies } when that room would be below $0. applies: the same as in cap
 * Traded salary moves the room of one season (`money`), the one the trade is held to. Every player's salary is charged to its own contract season.
 *   limits { before: { loaded, blanks: [playerId], three }, after }: the two contract limits (limitsOf)
 * ahead and money: tradeWindow()'s own, so its answer can be handed over as it is.
 * An unknown part is null and `why` names it.
 */
export function effects(snapshot, draft, { ahead = 0, money = 0, now: at } = {}) {
  const today = at === undefined ? todayOr(snapshot.snapshotDate) : etDay(at), bind = capYear(snapshot, { money }, at) - snapshot.season;
  const { season } = snapshot, all = snapshot.contracts?.rows ?? [], rows = rowsAfter(snapshot, draft), list = legs(draft);
  const moving = draft.teams.flatMap((t) => Object.keys(draft.gives[t].players)), blank = moving.filter((id) => !all.some((r) => r.playerId === id));
  const goes = new Map(draft.teams.flatMap((t) => Object.entries(draft.gives[t].players))), blanks = blanksOf(snapshot, draft.teams.flatMap((t) => Object.keys(draft.gives[t].players).map((id) => [id, t]))), held = (t, then) => [...blanks].filter(([id, from]) => (then ? goes.get(id) ?? from : from) === t).map(([id]) => id);
  const later = { ...snapshot, adjustments: undefined, contracts: { ...snapshot.contracts, rows } };
  const count = (some, k) => { const y = commitments(contractYears(some), season, [], 3)[k]; return y.missing ? null : y.salary; };
  const one = (id) => {
    const out = list.filter((l) => l.from === id), back = list.filter((l) => l.to === id), sum = (some) => some.reduce((n, l) => n + l.salary, 0);
    const outIds = out.flatMap((l) => l.players), backIds = back.flatMap((l) => l.players), team = (some) => some.filter((r) => r.franchiseId === id), picked = (some, ids) => some.filter((r) => ids.includes(r.playerId));
    const now = capRoom({ snapshot, franchiseId: id, day: today }), limited = capApplies(snapshot, season + bind, at), parts = capRoom({ snapshot: later, franchiseId: id }), extra = sum(out) - sum(back), known = Number.isFinite(extra);
    // MFL's total for the team as it would be: the salaries after, plus the adjustments it has now and any salary traded for this season
    const cash = (k) => (k !== money ? 0 : known ? extra : null), total = blank.length || now.missing.length || [parts.active, parts.ir, now.adjustments, cash(0)].includes(null) ? null : parts.active + parts.ir + now.adjustments + cash(0);
    const then = { ...later, contracts: { ...later.contracts, summaries: later.contracts.summaries?.map((s) => (s.franchiseId === id ? { ...s, reportedSalary: total } : s)) } };
    const years = [0, 1, 2].map((k) => {
      const year = season + k, before = capRoom({ snapshot, franchiseId: id, season: year }), after = capRoom({ snapshot: then, franchiseId: id, season: year });
      const salary = (some, ids) => (ids.some((p) => blank.includes(p)) ? null : count(picked(some, ids), k));
      return { year, sent: salary(all, outIds), received: salary(rows, backIds), before: count(team(all), k), after: blank.length ? null : count(team(rows), k), roomBefore: before.room, roomAfter: blank.length || after.room === null || cash(k) === null ? null : k ? after.room - cash(k) : after.room, projected: k > 0 };
    });
    const after = years[bind].roomAfter, active = (snapshot.rosters?.rows ?? []).filter((r) => r.franchiseId === id && r.rosterStatus === 'ROSTER');
    return { years, extra: known ? extra : null, cap: { year: season + bind, room: after, applies: limited, ahead: bind ? capRoom({ snapshot: later, franchiseId: id, season: season + bind }) : null }, over: after !== null && after < 0 ? { amount: -after, applies: limited } : null,
      why: blank.length ? 'A player’s contract isn’t filled in on MFL, so the change can’t be worked out.' : now.missing.length ? `Cap room can’t be worked out, missing ${now.missing.join(' and ')}.` : !known ? 'Enter the traded salary to see the change.' : total === null ? 'Cap room after this trade can’t be worked out from what MFL has.' : null,
      roster: { before: active.length, after: active.filter((r) => !outIds.includes(r.playerId)).length + backIds.length },
      limits: { before: limitsOf(team(all), held(id, false), ahead), after: limitsOf(team(rows), held(id, true), ahead) } };
  };
  return Object.fromEntries(draft.teams.map((id) => [id, one(id)]));
}

// ---------- the rules ----------
/** Whether a team over the cap has to accept its amount before the trade can go through. Only a cap that is off for certain asks for nothing. */
export const mustAccept = (over) => !!over && over.applies !== false;
/** What being over the cap means. It never stops a trade: the team accepts its own exact amount, or the cap is off and the figure is only information. mine: spoken to as "you". */
export const overWords = (over, mine = false) => (!mustAccept(over) ? 'The cap doesn’t apply now, so this is information only.'
  : `${over.applies === null ? 'Whether the cap applies now can’t be confirmed, so it’s treated as on. ' : over.applies === 'may' ? 'The cap may apply during the Free Agent Auction. ' : ''}${mine ? 'You accept this exact amount before you send or accept it.' : 'That team accepts this exact amount for itself.'}`);
/** What an acceptance covers: these exact terms and this exact amount. Any change to either makes another key, so it is asked again. */
export const overKey = (draft, over) => JSON.stringify([over.amount, legs(draft).map((l) => [l.from, l.to, [...l.players].sort(), [...l.picks].sort(), l.salary]), Object.entries(draft.ext).sort(([a], [b]) => a.localeCompare(b))]);
/** A trade made after the deadline lands in the off-season, when there is no roster limit. From the first day of the next auction there may be one again (§G4); that isn't settled while the auction is on. */
export const noRosterLimit = (window, most) => window.state === 'closed' || most.applies === false;
/** The roster limit as a trade meets it: { most, off, may }. off: it lands when there is none. may: whether there is one isn't settled, the same as for the cap (trade_season.js). */
export function rosterRule(snapshot, window, now) { const most = rosterLimit(snapshot, now === undefined ? {} : { at: now }), cap = capNow(snapshot, now), off = noRosterLimit(window, most) || cap === false; return { most, off, may: !off && cap === 'may' }; }
const seconds = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
/**
 * Each league rule for this trade, in the order an owner would fix them: [{ id, state, text, by, side, field, to }].
 *   ok met · stop broken, it can't be sent · warn it can go through, with something to fix or accept · info a figure no rule uses now · unknown it can't be told here · wait right, but not yet
 *   by: who holds the rule. side, field and to say where on the page it is fixed.
 * name(fid) and player(id) give the words; me is the owner's team, spoken to as "you".
 */
export function checks(snapshot, draft, { me, name = (f) => f, player = (id) => id, pick = (ref) => ref, held = null, now, rules } = {}) {
  const window = tradeWindow(snapshot, now, rules), list = legs(draft), out = [], add = (id, state, text, by, more = {}) => out.push({ id, state, text, by, ...more });
  const League = 'League rule', App = 'Checked by the league', MFL = 'MFL', you = (f, a, b) => (f === me ? `You ${a}` : `${name(f)} ${b}`), next = snapshot.season + 1;
  const words = (day) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${day}T12:00:00Z`));
  const clock = window.time ? `, ${((h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} ET`)(...window.time.split(':').map(Number))}` : '';
  // everyone in it sends something and gets something, and salary alone is not a trade
  const empty = draft.teams.filter((t) => !list.some((l) => l.from === t && (l.players.length || l.picks.length)));
  const idle = draft.teams.length > 2 ? draft.teams.filter((t) => !empty.includes(t) && !list.some((l) => l.to === t && (l.players.length || l.picks.length))) : [];
  for (const t of empty) add('asset', 'stop', draft.teams.length === 2 && t !== me ? 'Add a player or a pick you get.' : t === me ? 'Add a player or a pick you send.' : `Add a player or a pick ${name(t)} sends.`, League, { side: t, field: 'player' });
  for (const t of idle) add('asset', 'stop', t === me ? 'Nothing comes to you yet. Send a player or a pick your way.' : `Nothing goes to ${name(t)} yet. Send a player or a pick there.`, League, { side: t, field: 'player' });
  if (!empty.length && !idle.length) add('asset', 'ok', 'Every team sends a player or a pick.', League);
  // salary that goes with players
  for (const l of list) {
    if (l.salary === 0) continue;
    const more = { side: l.from, field: 'salary', to: l.to }, they = l.from === me ? 'you' : draft.teams.length === 2 ? 'they' : name(l.from);
    if (!Number.isInteger(l.salary) || l.salary < 0 || l.salary % SALARY_STEP) { add('salary', 'stop', 'Traded salary must be in whole thousands.', App, more); continue; }
    const most = salaryLimit(snapshot, l.players, window.money);
    if (most === null) add('salary', 'stop', 'A salary isn’t filled in on MFL, so the most traded salary allowed isn’t known.', App, more);
    else if (l.salary > most) add('salary', 'stop', most ? `The most traded salary ${they} can send${draft.teams.length > 2 ? ` to ${l.to === me ? 'you' : name(l.to)}` : ''} is ${moneyExact(most)}, half the ${window.money ? `${next} ` : ''}salary of the players sent.` : 'Traded salary needs a player with a salary going the same way. Picks and taxi squad players don’t count.', App, more);
    else add('salary', 'ok', `Traded salary ${moneyExact(l.salary)} ≤ 50% of the salary sent. The most is ${moneyExact(most)}.`, App, more);
    if (window.money) add('salaryDate', 'wait', `Traded salary can’t move until the ${next} league year starts. That date isn’t set yet.`, League);
  }
  // who and what may be traded
  const cutoff = snapshot.calendar?.rows?.find((r) => r.season === next && r.key === 'tagDeadline' && r.start)?.start ?? null;
  for (const l of list) for (const id of l.players) {
    const c = rowOf(snapshot, id), who = player(id);
    if (!c) add('contract', 'unknown', `${who}’s contract isn’t filled in on MFL.`, MFL, { playerId: id });
    else if (c.franchiseId !== l.from) add('contract', 'stop', `${who} isn’t with ${name(l.from)} anymore.`, MFL, { side: l.from, field: 'player', playerId: id });
    else if (window.ahead && c.remainingYears <= 1 && !draft.ext[id]) {
      if (rookie(c.contractStatus)) add('contract', 'ok', `${who}’s rookie contract is up. The player can be traded ${cutoff ? `through ${words(cutoff)}` : 'until the rookie extension deadline'}.`, League);
      // §A6: "Other expired contracts cannot be traded." Whether one that ends this season counts as expired before contracts roll over isn't settled, and the league's server lets it through
      else add('contract', 'warn', `${who}’s contract ends this season. The league hasn’t confirmed whether the player can be traded after it.`, App, { side: l.from, field: 'player', playerId: id });
    }
  }
  const picks = list.flatMap((l) => l.picks.map((ref) => ({ ref, from: l.from })));
  for (const { ref, from } of picks) {
    const [year, round] = ref.slice(1).split('-').map(Number), side = { side: from, field: 'pick' };
    if (round === 6) add('pick', 'stop', 'Round 6 picks can’t be traded.', League, side);
    else if (ref[0] === 'f' && year > next) add('pick', window.ahead ? 'wait' : 'stop', window.ahead ? `${year} picks can’t be traded until contracts roll over to ${next}.` : `Picks can be traded one season ahead. ${year} is too far out.`, League, side);
    else if (held && !(held(from) ?? [ref]).includes(ref)) add('pick', 'stop', `${name(from)} doesn’t hold ${pick(ref)} anymore.`, MFL, side);
  }
  if (picks.length && !out.some((c) => c.id === 'pick')) add('pick', 'ok', 'These picks can be traded.', League);
  // an extension goes through the same window and price as one made alone
  for (const [id, years] of Object.entries(draft.ext)) {
    const from = giverOf(draft, id), e = extensionOf(snapshot, from, id), p = e.options.find((o) => o.years === years);
    if (!p) add('extension', 'stop', `${player(id)} can’t be extended${e.ok ? ` by ${years} years` : ''}. ${e.why ?? ''}`.trim(), App, { side: from, field: 'extension', playerId: id });
    else add('extension', p.league ? 'ok' : 'unknown', `${player(id)}: ${years === 1 ? 'one more year' : 'two more years'} at ${moneyExact(p.next)}. ${p.league ? 'The league confirmed the price and the window.' : from === me ? 'The league checks the price when you review.' : `The league checks it with ${name(from)}’s own contract when they answer.`}`, App, { side: from, field: 'extension', playerId: id });
  }
  // every team's cap, contracts and roster. A trade that has to wait for the off-season lands when there is no roster limit (league_context_v1.md §G4)
  const { most, off, may } = rosterRule(snapshot, window, now);
  if (!isEmpty(draft)) for (const [t, e] of Object.entries(effects(snapshot, draft, { ...window, now }))) {
    const { room, year, applies } = e.cap, who = t === me ? 'You' : name(t), be = t === me ? 'are' : 'is', limit = (n, most, what) => `${who} would have ${n} ${what}. The most allowed is ${most}.`;
    if (room === null) add('cap', 'unknown', `${who === 'You' ? 'Your' : `${who}’s`} cap room after this ${applies === false ? 'couldn’t be read. The cap doesn’t apply now, so the league’s own answer decides.' : 'isn’t known, and the trade can’t go through until it is.'} ${e.why ?? ''}`.trim(), App, { team: t, unread: applies !== false });
    else if (e.over) add('cap', mustAccept(e.over) ? 'warn' : 'info', `${who} ${be} over the ${year} cap by ${moneyExact(e.over.amount)}. ${overWords(e.over, t === me)}`, App, { team: t, limit: 'cap' });
    // signed contracts are only part of the coming season, so room there is never the whole answer
    else if (year > snapshot.season) add('cap', 'unknown', `${who} ${t === me ? 'have' : 'has'} ${e.cap.ahead.atMost ? 'at most ' : ''}${moneyExact(room)} of effective ${year} cap room left. ${nextRoomNote(e.cap.ahead)}`, App, { team: t });
    else add('cap', 'ok', `${who} ${t === me ? 'have' : 'has'} ${moneyExact(room)} of cap room left.`, App, { team: t });
    {
      const { before, after } = e.limits, { blanks } = after, worst = after.loaded + blanks.length, holds = `${who} would have ${blanks.length ? 'at most ' : ''}${worst} loaded contract${worst === 1 ? '' : 's'}. The most allowed is ${LIMITS.loaded}.`;
      // a contract nobody can read counts as loaded. Past the limit only because of those: that can't be confirmed, and unknown never reads as allowed
      if (after.loaded > LIMITS.loaded) add('loaded', 'stop', `${limit(after.loaded, LIMITS.loaded, 'loaded contracts')} The league turns down an offer that goes past it.`, App, { team: t });
      else if (worst > LIMITS.loaded) add('loaded', 'unknown', `${holds} That can’t be confirmed: ${seconds(blanks.map(player))} ${blanks.length === 1 ? 'has a contract' : 'have contracts'} nobody can read here. The trade can’t go through until MFL has ${blanks.length === 1 ? 'it' : 'them'}.`, App, { team: t, unread: true });
      else add('loaded', 'ok', holds, App, { team: t });
      if (after.three > THREE_YEAR_LIMIT && after.three > before.three) add('three', 'warn', `${limit(after.three, THREE_YEAR_LIMIT, 'three-year contracts')} There would be 24 hours to fix it.`, League, { team: t });
    }
    const { after: size, before: had } = e.roster, would = `${who} would have ${size} active players`, unsure = most.limit === null && size <= AUCTION_LIMIT;
    if (size > most.hold && size > had) add('roster', unsure && !off ? 'unknown' : 'warn', off ? `${would}, more than the limit of ${most.hold}. That limit doesn’t apply in the off-season.` : may ? `${would}, more than the limit of ${most.hold}. That limit may apply during the Free Agent Auction.` : unsure ? `${would}. ${most.why}` : `${would}, ${size - (most.limit ?? AUCTION_LIMIT)} too many. The trade can still go through; someone has to go after it.`, MFL, { team: t });
    else if (e.roster.after < 27 && e.roster.after < e.roster.before) add('roster', 'warn', `${who} would have ${e.roster.after} active players. The least allowed is 27${off ? ', but not in the off-season' : may ? ', which may apply during the Free Agent Auction' : ''}.`, MFL, { team: t });
  }
  // when
  if (window.state === 'open') add('window', 'ok', window.time ? `Trades are open through ${words(window.deadline)}${clock}.` : `Trades are open. They close ${words(window.deadline)}. The kickoff time isn’t known here, so plan on the day before.`, MFL);
  else if (window.state === 'unknown') add('window', 'unknown', 'The trade deadline isn’t on the calendar. The league checks it when you review.', MFL);
  else if (window.unsure) add('window', 'wait', 'Trades close at a kickoff today. Its time isn’t known here, so they are treated as closed.', MFL);
  else if (window.state === 'closed') add('window', 'wait', `Trades closed ${words(window.deadline)}${clock}. ${window.reopens ? `They open again when championship week ends, after the last game on ${words(window.reopens)}.` : 'They open again when championship week ends.'}`, MFL);
  else add('window', 'ok', 'Trades are open for the off-season.', League);
  return out;
}
/** The first thing that keeps this trade from being reviewed: a rule it breaks that waiting won't fix, or, while the cap applies, a team's cap room
 *  nobody can work out, or loaded contracts that could be past the limit (said first: it names the players). */
export const firstProblem = (list) => list.find((c) => c.state === 'stop') ?? list.find((c) => c.id === 'loaded' && c.unread) ?? list.find((c) => c.state === 'unknown' && c.unread) ?? null;
export { seconds as listed };

// ---------- between the pages ----------
/** One side of a two-team trade in the older shape: { players, picks, salary }. */
export const sideFrom = (draft, from) => { const to = draft.teams.find((t) => t !== from), g = draft.gives[from]; return { players: Object.keys(g.players), picks: Object.keys(g.picks), salary: sent(g, to) }; };
export function fromSides(me, partner, { mine, theirs, ...more }) {
  const d = newDraft([me, partner], more), fill = (from, to, s) => { for (const p of s.players) d.gives[from].players[p] = to; for (const p of s.picks) d.gives[from].picks[p] = to; if (s.salary) d.gives[from].salary[to] = s.salary; };
  fill(me, partner, mine); fill(partner, me, theirs); return d;
}
const planKey = (ref) => ref.slice(1), marketRef = (key) => `f${key}`;
/** A two-team trade as a Front Office plan move, and back. A plan has no place for a third team or for an extension that goes with a player. */
export function toPlan(draft) {
  if (draft.teams.length !== 2 || Object.keys(draft.ext).length) return null;
  const [me, fid] = draft.teams, a = sideFrom(draft, me), b = sideFrom(draft, fid);
  return { k: 'trade', fid, out: a.players, in: b.players, po: a.picks.map(planKey), pi: b.picks.map(planKey), cs: a.salary, cg: b.salary };
}
export const fromPlan = (me, m) => fromSides(me, m.fid, { mine: { players: m.out, picks: (m.po ?? []).map(marketRef), salary: m.cs }, theirs: { players: m.in, picks: (m.pi ?? []).map(marketRef), salary: m.cg } });

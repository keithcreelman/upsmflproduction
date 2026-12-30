// The league's own answers about the signed-in owner's team: cut prices, extension and mid-year terms, restructures used, what can be bid on or added,
// trade offers, next season's charges and the contract deadlines; and the season's contract moves, three-team trades, lineup rulings, taxi call-ups and a player's
// earlier contracts. Asked only when a page needs one, and only with a sign-in.
//
//   await answers.ask('cutPrices')  →  { state: 'ok', data, at }      checked, and reduced to what this site uses
//                                      { state: 'absent' }            this league server doesn't have it yet; remembered, so pages don't keep asking
//                                      { state: 'error', error }      asked, and no usable answer
//
// An answer is used only when all of it reads as it should. A part the league couldn't work out is null here: never 0, never an empty list, never "open".
import { logRows } from '../data/contract_log.js';
import { threeFrom } from './market_reads.js';
const AGAIN_MS = 10 * 60 * 1000;
export const ANSWERS = Object.freeze({ cutPrices: '/api/read/cut-prices', extension: '/api/read/extension', midYear: '/api/read/mid-year', restructures: '/api/read/restructures',
  waivers: '/api/read/waivers', tradeOffers: '/api/read/trade-offers', nextSeason: '/api/read/next-season-adjustments', deadlines: '/api/read/windows',
  contractLog: '/api/read/contract-log', threeTeam: '/api/read/three-team', lineupRulings: '/api/read/lineup-rulings', taxiCallups: '/api/read/taxi-callups', pastContracts: '/api/read/past-contracts' });

const text = (x) => (x == null ? '' : String(x).trim());
const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const whole = (x) => Number.isInteger(x) && x >= 0;
const dollars = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const team = (x) => (/^\d{4}$/.test(text(x)) ? text(x) : null);
const must = (ok) => { if (!ok) throw new Error('Unexpected answer'); };
/** The league's sentence without its rule numbers. */
const sentence = (x) => text(x).replace(/\s*\(§[^)]*\)/g, '').replace(/'/g, '’');
/** What was written with an offer. The league's own bookkeeping tag is not part of it. */
const written = (x) => text(x).replace(/\s*\[UPS_TWB_META:[^\]]*\]?\s*/g, ' ').trim();
/** How many are used: { used, max, left }, or null when the league couldn't count them. */
const limitOf = (l) => { must(object(l)); if (l.status !== 'ok') return null; must(whole(l.used) && whole(l.max) && whole(l.left)); return { used: l.used, max: l.max, left: l.left }; };
/** The request on record, in the words the phone's own rules read. unread: nobody can say whether there is one. */
const runOf = (r) => { must(object(r)); return { run: text(r.state) ? { status: text(r.state) } : null, unread: r.status === 'unavailable' }; };
function termsOf(o) {
  const t = o.terms; must(object(t) && text(t.contract_info) && object(t.salary_by_year) && dollars(t.tcv) && dollars(t.gtd));
  const years = Object.keys(t.salary_by_year).sort((a, b) => a - b).map((k) => t.salary_by_year[k]); must(years.length > 1 && years.every(dollars));
  return { years, total: t.tcv, guaranteed: t.gtd, average: dollars(t.aav_current) ? t.aav_current : null };
}
/** Options as sent (the phone's rules work on them), and the same terms as plain numbers for the pages. */
function optionsOf(b, keys) {
  must(typeof b.eligible === 'boolean' && Array.isArray(b.options)); const terms = {};
  for (const o of b.options) if (keys.includes(o?.key)) terms[o.key] = termsOf(o);
  must(!b.eligible || Object.keys(terms).length);
  // what he could have asked for, but his team has no spot for now: the length and the league's reason
  must(b.not_available === undefined || Array.isArray(b.not_available));
  const full = Object.fromEntries((b.not_available ?? []).map((o) => { must(object(o) && text(o.key)); return [o.key, sentence(o.detail) || 'The league says no.']; }));
  return { eligible: b.eligible, full, inApp: b.in_app_requests === true, options: b.options, terms, why: b.eligible ? '' : sentence(b.detail) || 'The league says no.', ...runOf(b.record) };
}
const HELD = ['reserved', 'obligation', 'needs_selection', 'traded_away', 'secured', 'released'];
/** Call-ups by finished season, for taxi_rule.js: { season: { playerId: [weeks] | null } }. A season is in it only once the league says its count is final, and a
 *  player whose weeks the league couldn't place is null: how many he has used isn't known. */
export function readCallups(b) {
  must(Array.isArray(b.seasons) && b.seasons.length && object(b.players) && Object.keys(b.players).length); const history = {};
  for (const s of b.seasons) {
    must(object(s) && Number.isInteger(s.season) && whole(s.through_week) && typeof s.final === 'boolean'); if (!s.final) continue; const list = history[s.season] = {};
    for (const [id, by] of Object.entries(b.players)) {
      must(/^\d{1,7}$/.test(id) && object(by)); const weeks = by[s.season]; if (weeks === undefined) { must(Object.keys(by).length && Object.keys(by).every((y) => Number(y) > s.season)); continue; }   // drafted later
      must(weeks === null || (Array.isArray(weeks) && weeks.every((w) => whole(w) && w >= 1 && w <= s.through_week))); list[id] = weeks;
    }
  }
  return { history };
}
const MODES = ['fcfs', 'bbid', 'blackout', 'closed'];
const READ = {
  cutPrices(b) {
    must(object(b.players) && object(b.charged_to)); const ids = Object.keys(b.players); must(ids.length && ids.every((id) => object(b.players[id])));
    // not worked out yet is not free
    return { chargedTo: b.charged_to.status === 'ok' && Number.isInteger(b.charged_to.season) ? b.charged_to.season : null,
      players: Object.fromEntries(ids.map((id) => { const p = b.players[id], ok = p.status === 'ok'; must(ok ? dollars(p.cut_price) : p.status === 'needs_review'); return [id, { price: ok ? p.cut_price : null, exempt: ok && p.exempt === true }]; })) };
  },
  extension(b, { player_id: id }) { must(text(b.player_id) === id); return { playerId: id, ...optionsOf(b, ['ext1', 'ext2']) }; },
  midYear(b, { player_id: id }) {
    const limit = limitOf(b.season_limit); if (!id) return { limit, player: null };
    const p = b.player; must(object(p) && text(p.player_id) === id);
    if (p.status === 'unavailable') return { limit, player: null };
    must(p.status === 'ok'); return { limit, player: { playerId: id, ...optionsOf(p, ['mym2', 'mym3']), closes: whole(p.window_closes_unix) ? p.window_closes_unix : null } };
  },
  restructures(b) {
    must(object(b.window) && typeof b.window.open === 'boolean' && object(b.season_limit));
    return { open: b.window.open, closes: whole(b.window.closes_unix) ? b.window.closes_unix : null, limit: limitOf(b.season_limit) };
  },
  waivers(b) {
    const w = b.window, l = b.bid_limits, s = b.states; must(object(w) && MODES.includes(w.mode) && object(l) && object(b.first_come_now) && object(s) && object(s.by_team) && object(s.players));
    const limits = l.status === 'ok' && [l.minimum, l.increment, l.max_rounds].every((n) => whole(n) && n > 0) ? { least: l.minimum, step: l.increment, groups: l.max_rounds } : null;
    return { mode: w.mode, closes: whole(w.first_come_closes_unix) ? w.first_come_closes_unix : null, nextRun: sentence(w.next_run_label), nextRunAt: whole(w.next_run_unix) ? w.next_run_unix : null, limits,
      sure: b.first_come_now.complete === true, states: s };
  },
  tradeOffers(b, fields, fid) {
    must(Array.isArray(b.sent) && Array.isArray(b.received));
    // in the shape the phone's trade rules take
    const row = (o) => {
      must(object(o) && object(o.from) && object(o.to) && Array.isArray(o.from_gives) && Array.isArray(o.to_gives)); const from = team(o.from.franchise_id), to = team(o.to.franchise_id); must(from && to);
      return { trade_id: text(o.trade_id), from_franchise_id: from, to_franchise_id: to, will_give_up: o.from_gives.join(','), will_receive: o.to_gives.join(','),
        created_at: whole(o.created_unix) && o.created_unix ? new Date(o.created_unix * 1000).toISOString() : '', message: written(o.comment), listed: o.in_mfl === true && !!text(o.trade_id) };
    };
    const outgoing = b.sent.map(row), incoming = b.received.map(row); must(outgoing.every((o) => o.from_franchise_id === fid) && incoming.every((o) => o.to_franchise_id === fid));
    return { incoming, outgoing };
  },
  nextSeason(b) {
    must(Number.isInteger(b.next_season) && Array.isArray(b.rows) && Array.isArray(b.waiting) && typeof b.complete === 'boolean' && typeof b.total === 'number');
    const line = (r) => { must(object(r)); return { playerId: text(r.player_id) || null, label: text(r.label), date: text(r.date) || null }; };
    const rows = b.rows.map((r) => { must(typeof r.amount === 'number' && Number.isFinite(r.amount) && r.applies_to_season === b.next_season); return { ...line(r), kind: text(r.kind), amount: r.amount, open: r.decision_pending === true ? 'Waiting for a decision' : r.switched_off === true ? 'Fines are switched off' : '' }; });
    must(rows.reduce((n, r) => n + r.amount, 0) === b.total);
    return { next: b.next_season, rows, total: b.total, complete: b.complete && !b.waiting.length,
      waiting: b.waiting.map((r) => { must(r?.amount == null || (typeof r.amount === 'number' && Number.isFinite(r.amount))); return { ...line(r), amount: r.amount ?? null, why: sentence(r.why) }; }) };
  },
  deadlines(b) {
    must(object(b.windows)); const w = b.windows;
    const one = (x) => { if (x == null) return null; must(object(x) && /^\d{4}-\d\d-\d\d$/.test(x.closes_on) && whole(x.closes_unix) && typeof x.deadline_passed === 'boolean'); return { day: x.closes_on, at: x.closes_unix, passed: x.deadline_passed, timed: x.exact_time === undefined || x.exact_time === 'ok' }; };
    return { tag: one(w.tag), restructure: one(w.restructure), rookieExtension: one(w.extension_expired_rookie), extension: one(w.extension_final_year), rookieLastYear: one(w.extension_final_year_rookie ?? null), option: one(w.rookie_option), optionNote: sentence(b.notes?.rookie_option),
      // why a date isn't given, when the league says why
      notes: { tag: sentence(b.notes?.tag), rookieExtension: sentence(b.notes?.extension_expired_rookie), rookieLastYear: sentence(b.notes?.extension_final_year_rookie) } };
  },
  contractLog(b) { return { rows: logRows({ season: b.season, submissions: b.submissions }) }; },
  threeTeam(b, fields, fid) { const d = threeFrom({ ok: true, trades: b.trades }, fid, Number(b.season)); must(d); return d; },
  lineupRulings(b) {
    must(b.shows === 'posted_only' && Array.isArray(b.rulings) && Array.isArray(b.held_picks)); const maybe = (n) => n == null || whole(n);
    return { rulings: b.rulings.map((r) => { must(object(r) && whole(r.week) && ['confirmed', 'excused'].includes(r.ruling) && maybe(r.offense_no) && text(r.notice_posted_at_utc)); return { week: r.week, upheld: r.ruling === 'confirmed', offense: r.offense_no ?? null, applied: r.sanction_status === 'applied', day: text(r.notice_posted_at_utc) }; }),
      picks: b.held_picks.map((p) => { must(object(p) && whole(p.week) && maybe(p.pick_year) && maybe(p.pick_round) && HELD.includes(p.state)); return { week: p.week, year: p.pick_year ?? null, round: p.pick_round ?? null, from: team(p.original_owner), state: p.state }; }) };
  },
  taxiCallups: readCallups,
  pastContracts(b, { player_id: id }) { must(text(b.player_id) === id && Array.isArray(b.contract_history)); return { player_id: id, contract_history: b.contract_history }; },
};

/** gate: the one way out (phone.js). token: the sign-in, read at the moment of asking. */
export function createAnswers({ gate, cfg, token, notOffered, now = Date.now }) {
  const missing = new Map();   // path → when this league server last said it doesn't have it
  const failed = (error) => ({ state: 'error', error });
  // season: another one than the site's own, for the contract record once the league year has turned
  async function ask(name, { playerId, season = null } = {}, { force = false } = {}) {
    const path = ANSWERS[name]; const signIn = cfg ? token() : '';
    if (!signIn) return failed('signed out');
    if (!force && missing.has(path) && now() - missing.get(path) < AGAIN_MS) return { state: 'absent' };
    const year = season == null ? cfg.season : String(season), fields = playerId == null ? {} : { player_id: String(playerId) }; const u = new URL(path, cfg.workerBase);
    for (const [k, v] of Object.entries({ L: cfg.leagueId, YEAR: year, ...fields, MFL_USER_ID: signIn })) u.searchParams.set(k, v);
    let r, said; try { r = await gate(u.href); said = await r.text(); } catch { return failed('No answer'); }
    try {
      if (r.status === 404 || notOffered(path)) { missing.set(path, now()); return { state: 'absent' }; }
      missing.delete(path);
      if (!r.ok) return failed(`HTTP ${r.status}`);
      const b = JSON.parse(said); const fid = team(b?.franchise_id);
      must(b.ok === true && b.status === 'ok' && text(b.season) === year && text(b.league_id) === cfg.leagueId && fid);
      return { state: 'ok', at: now(), data: { franchiseId: fid, season: Number(year), ...READ[name](b, fields, fid) } };
    } catch { return failed('Unexpected answer'); }
  }
  return Object.freeze({ ask });
}

// ---- the same answers, in the shapes the phone's own rules take ----
/** Cut prices for the phone's drop check. */
export const penaltyFrom = (d) => ({ state: 'ok', meta: { charge: d.chargedTo ? { ok: true, season: d.chargedTo } : { ok: false } },
  data: Object.fromEntries(Object.entries(d.players).map(([id, p]) => [id, { penalty: p.price, needs_review: p.price === null, exempt: p.exempt }])) });
/** Terms for the phone's extension and mid-year rules. */
export const optionsFrom = (d) => ({ enabled: true, ok: true, eligible: d.eligible, options: d.options, detail: d.why, ...(d.run ? { run: d.run } : {}) });
/** The waiver window and each free agent's standing. bidsOn: whether the league is taking bids, which this answer doesn't say. */
export const waiversFrom = (d, bidsOn) => ({
  st: { state: 'ok', data: { ok: true, write_enabled: bidsOn, window: { mode: d.mode }, limits: d.limits ? { known: true, max_rounds: d.limits.groups, bbid_minimum: d.limits.least, bbid_increment: d.limits.step } : { known: false } } },
  av: { state: 'ok', data: { ok: true, next_run_unix: d.nextRunAt, ...d.states } } });

// What the league server's eight owner answers look like (worker/src/desktop_reads.js). desktop_answers.json holds answers that module really gave to its own
// made-up test league (long lists shortened), so a page is never tried against a shape written from memory. deskFrom() gives the same shapes for another
// made-up league, from what that league already says on its older addresses.
import fs from 'node:fs';
export const ANSWERED = JSON.parse(fs.readFileSync(new URL('./desktop_answers.json', import.meta.url), 'utf8'));
export const body = (name, change = {}) => ({ ...structuredClone(ANSWERED[name].body), ...change });
export const DESK = Object.freeze(['/api/read/cut-prices', '/api/read/extension', '/api/read/mid-year', '/api/read/restructures', '/api/read/waivers', '/api/read/trade-offers', '/api/read/next-season-adjustments', '/api/read/windows']);
/** The older addresses the site's own door refuses. */
export const OLDER = Object.freeze(['/api/cap-penalty/preview', '/api/waivers/state', '/api/waivers/availability', '/api/trades/proposals', '/api/cap-adjustments/next-season', '/api/contracts/extension-options', '/api/contracts/mym-options', '/api/contracts/extension-status', '/api/contracts/mym-status']);
export const NOT_THERE = Object.freeze([404, { ok: false, error: 'not_found' }]);

/** ask(path, q): the league's older answer. mine(): this owner's player ids. used: { mym, restructure }. */
export function deskFrom({ fid, ask, mine, offers, used = {} }) {
  const own = { franchise_id: fid }, Q = (o = {}) => new URLSearchParams(o), list = (x) => String(x || '').split(',').filter(Boolean);
  const terms = (t, like) => { const years = Object.values(t.salary_by_year ?? { 1: t.tcv / 2, 2: t.tcv / 2 }); return { ...like, ...t, salary_year1: years[0], salary_by_year: Object.fromEntries(years.map((v, i) => [i + 1, v])), ...('aav_current' in like ? { aav_current: t.aav_current ?? years[0], aav_future: t.aav_future ?? years[1] } : {}) }; };
  const options = (o, like) => o.options.map((x) => (x.terms ? { ...like.options[0], key: x.key, terms: terms(x.terms, like.options[0].terms) } : { ...x, label: 'Loaded' }));
  const limit = (n, max, more = {}) => ({ status: 'ok', used: n, max, left: max - n, ...more });
  return {
    '/api/read/cut-prices': () => { const p = ask('/api/cap-penalty/preview', Q()), like = body('cut_prices').players, on = mine(); return body('cut_prices', { ...own, charged_to: { status: 'ok', season: p.charge.applies_to_season }, players: Object.fromEntries(Object.entries(p.players).filter(([id]) => on.includes(id)).map(([id, x]) => [id, x.needs_review ? like[16650] : { ...like[15000], cut_price: x.penalty }])) }); },
    '/api/read/extension': (q) => { const o = ask('/api/contracts/extension-options', q); return body(o.eligible ? 'extension' : 'extension_no', { ...own, player_id: q.get('player_id'), eligible: o.eligible, options: options(o, body('extension')), ...(o.detail ? { detail: o.detail } : {}) }); },
    '/api/read/mid-year': (q) => { const id = q.get('player_id'), season_limit = limit(used.mym ?? 1, 4); if (!id) return body('mid_year', { ...own, season_limit }); const o = ask('/api/contracts/mym-options', q), like = body('mid_year_player').player; return body('mid_year_player', { ...own, season_limit, player: { ...like, player_id: id, options: options(o, like), window_closes_unix: used.closes ?? like.window_closes_unix } }); },
    '/api/read/restructures': () => body('restructures_open', { ...own, season_limit: limit(used.restructure ?? 1, 3, { through: '2026-12-30' }) }),
    '/api/read/waivers': () => { const st = ask('/api/waivers/state', Q()), av = ask('/api/waivers/availability', Q()), first = st.window.mode === 'fcfs', like = body(first ? 'waivers' : 'waivers_bidding'); return { ...like, ...own, window: { ...like.window, next_run_unix: av.next_run_unix }, states: { by_team: {}, no_game: like.states.no_game, players: av.players } }; },
    '/api/read/trade-offers': () => { const o = offers(), like = body('trade_offers').sent[0], row = (x) => ({ ...like, trade_id: x.trade_id ?? null, in_mfl: !!x.trade_id, from: { franchise_id: x.from_franchise_id, name: null }, to: { franchise_id: x.to_franchise_id, name: null }, from_gives: list(x.will_give_up), to_gives: list(x.will_receive), created_unix: x.created_at ? Date.parse(x.created_at) / 1000 : like.created_unix, comment: x.comment ?? x.message ?? '' });
      return body('trade_offers', { ...own, sent: o.outgoing.map(row), received: o.incoming.map(row), counts: { sent: o.outgoing.length, received: o.incoming.length } }); },
    '/api/read/next-season-adjustments': () => body(used.charges ?? 'next_season', own), '/api/read/windows': () => body('windows', own),
  };
}

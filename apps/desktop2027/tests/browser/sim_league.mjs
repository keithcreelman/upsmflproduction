// A made-up league that answers and CHANGES like the real one, so every action can be tried to the end. It runs inside the test only: no request leaves
// this computer, nothing here is shipped, and the build that owners see keeps sending off. The page it serves has two files changed in memory:
// the one send switch is on, and the connection talks to this league instead of the site's read-only door.
import http from 'node:http';
import { season } from './sample_league.mjs';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { HOSTED_HEADERS } from '../../scripts/lib/dist_config.mjs';
import { buildCanonical3Way } from '../../../../worker/src/trade_3way_model.js';
import { deskFrom, DESK, OLDER, NOT_THERE } from '../lib/desktop_answers.mjs';

export const SIGN_IN = 'made+up/value==', ME = '0008', OTHER = '0002', NOW = Date.parse('2026-12-23T15:00:00Z');
const STAMP = "window.__UPS_BUILD__=Object.freeze({buildId:'t1c-sim',tier:'hosted-snapshot-candidate',network:'read-only',artwork:'none',builtDate:'2026-12-23'});";
const CONNECT = `const real=window.fetch.bind(window);export const VIEWER_HEADER='X-UPS-Viewer';export const relayAddress=()=>null;export const SAVED_READ='/api/read/saved',SAVED_WRITES=['/api/saved/save','/api/saved/remove'],createSavedDoor=()=>null;
export const createConnect=({server})=>server?(address,o={})=>{const u=new URL(address);return real('/sim'+u.pathname+u.search,{method:o.method||'GET',headers:o.headers,body:o.body,cache:'no-store'}).then((r)=>{if(r.status===599)throw new TypeError('Failed to fetch');return r;});}:null;
const said=(path,method)=>real('/live'+path,{method,cache:'no-store'}).then((r)=>r.json()).catch(()=>({state:'unknown'}));
export const createSignInDoor=({server})=>server?{who:()=>said('/session','GET'),signIn:async()=>({state:'wrong'}),signOut:async()=>(await said('/session/end','POST')).state==='out'}:null;`;
/**
 * The person at this browser signs in, changes, or ('') signs out, as another tab of it would: the site's cookie changes and the open page is told.
 * Here the cookie holds the made-up name itself; the real one, and the real form, are tried in connected.check.mjs and sign_in.check.mjs.
 */
export async function signInAs(page, base, value) {
  if (value) await page.context().addCookies([{ name: 'sim_who', value: encodeURIComponent(value), url: base }]); else await page.context().clearCookies({ name: 'sim_who' });
  if (!page.url().startsWith(base)) return page.goto(base + '/');
  await page.evaluate(() => { new BroadcastChannel('ups-sign-in').postMessage('changed'); });
}
const at = (days) => Math.floor(NOW / 1000 - days * 86400), K = (n) => `${n / 1000}K`;
const EXTRA = [['500', 'RB', 'Rookie-Draft', 'INJURED_RESERVE'], ['501', 'WR', 'Rookie-Draft', 'ROSTER'], ['502', 'LB', 'Vet-FAA', 'ROSTER'], ['503', 'WR', 'Vet-FAA', 'ROSTER'],
  ...['QB', 'RB', 'TE', 'DE', 'S', 'WR', 'CB', 'LB'].map((p, i) => [String(504 + i), p, 'Vet-FAA', 'ROSTER'])];

export function simLeague() {
  const { s } = season(), deal = s.contracts.rows.find((c) => c.franchiseId === ME), who = s.rosters.rows.find((p) => p.franchiseId === ME);
  for (const [playerId, position, contractStatus, rosterStatus] of EXTRA) {
    s.rosters.rows.push({ ...who, playerId, position, rosterStatus, name: `Sample Extra ${playerId}` });
    s.contracts.rows.push({ ...deal, playerId, rosterStatus, contractStatus });
  }
  s.market = { ...s.market, identified: 3, rows: ['9001', '9002', '9003'].map((playerId, i) => ({ playerId, name: `Sample Free Agent ${i + 1}`, position: 'TE', nameSource: 'MFL rosters', locked: false, scoredWeeks: 3, ppg: 5, recentWeeks: 2, recentPPG: 6 })) };
  for (const [i, line] of s.playerScores.lineups.filter((l) => l.week === 13).slice(0, 2).entries()) line.players.push({ playerId: `900${i + 1}`, points: 6, status: 'nonstarter' });
  s.calendar.rows.push({ season: 2026, key: 'freeAgentAuction', basis: 'recorded', start: '2026-07-25', end: '2026-08-02', time: null });
  s.calendar.rows.push(...[['contractDeadline', '2026-09-06'], ['mymDeadline', '2026-09-24'], ['extensionDeadline', '2026-10-08']].map(([key, start]) => ({ season: 2026, key, basis: 'set', start, end: null, time: null })));
  s.calendar.rows = s.calendar.rows.map((r) => (r.key === 'tradeDeadline' ? { ...r, start: '2026-12-30' } : r));   // open, so trades can be tried
  s.transactions.players.push({ playerId: '502', name: 'Sample Extra 502', position: 'LB' });
  s.transactions.rows = [{ at: at(2), kind: 'freeAgent', franchiseId: ME, partnerId: null, added: ['p502'], removed: [], amount: null, byCommissioner: false }, ...s.transactions.rows.map((r) => ({ ...r, at: at(9) }))];

  const kickoff = Math.floor(NOW / 1000) + 3 * 86400, posts = [], mode = {}, gone = new Set();
  const L = { people: {}, snapshot: s, posts, mode, now: NOW, patch: {}, bids: [], offers: { incoming: [], outgoing: [] }, window: 'bbid', nextId: 7, locks: {}, down: gone, used: { closes: at(-12) }, released: true,
    // the trade block and three-team trades. market: false is the site as it is today: its door doesn't pass these two reads.
    market: false, block: [], blockNotes: [], three: [],
    teams: Object.fromEntries(s.rows.map((r) => [r.franchiseId, s.rosters.rows.filter((p) => p.franchiseId === r.franchiseId).map((p) => {
      const c = s.contracts.rows.find((x) => x.playerId === p.playerId);
      return { id: p.playerId, status: p.rosterStatus, salary: '5000', contractYear: '1', contractStatus: c.contractStatus, contractInfo: 'CL 1| TCV 5K| AAV 5K' };
    })])),
    log: s.transactions.rows.map((r) => ({ type: 'FREE_AGENT', timestamp: String(r.at), franchise: r.franchiseId, transaction: `${r.added.map((x) => `${x.slice(1)},`).join('')}|` })) };
  L.starters = s.rosters.rows.filter((p) => p.franchiseId === ME && Number(p.playerId) < 500 && p.rosterStatus === 'ROSTER').map((p) => p.playerId);
  const people = [...s.rosters.rows, ...s.market.rows], mine = (id) => L.teams[ME].find((p) => p.id === String(id));
  const note = (row) => L.log.unshift({ timestamp: String(Math.floor(NOW / 1000) + posts.length), franchise: ME, ...row });
  const mfl = {
    league: () => ({ league: { salaryCapAmount: '300000', rosterSize: '30', injuredReserve: '6', taxiSquad: '10', lastRegularSeasonWeek: '14', starters: { count: '18' }, divisions: { division: [{ id: '00', name: 'A' }] }, franchises: { franchise: s.rows.map((r) => ({ id: r.franchiseId, name: `Team ${r.franchiseId}`, abbrev: `T${r.franchiseId}`, division: '00' })) } } }),
    rosters: (q) => ({ rosters: { franchise: Object.entries(L.teams).filter(([id]) => !q.get('FRANCHISE') || q.get('FRANCHISE') === id).map(([id, player]) => ({ id, player })) } }),
    players: () => ({ players: { player: people.map((p) => ({ id: p.playerId, name: p.name.replace(/^(\S+) (.+)$/, '$2, $1'), position: p.position, team: 'NEP' })) } }),
    salaryAdjustments: () => ({ salaryAdjustments: { salaryAdjustment: [] } }), nflByeWeeks: () => ({ nflByeWeeks: { team: [{ id: 'NEP', bye_week: '14' }] } }),
    liveScoring: (q) => ({ liveScoring: { week: q.get('W'), matchup: s.postseason.upcoming.map((g) => ({ franchise: [g.franchiseA, g.franchiseB].map((id) => ({ id, score: '0', gameSecondsRemaining: '64800' })) })) } }),
    weeklyResults: (q) => ({ weeklyResults: { week: q.get('W'), matchup: s.postseason.upcoming.map((g) => ({ franchise: [g.franchiseA, g.franchiseB].map((id) => ({ id, score: '0', starters: id === ME ? L.starters.join(',') : '', player: [] })) })) } }),
    freeAgents: () => ({ freeAgents: { leagueUnit: { player: s.market.rows.filter((p) => !Object.values(L.teams).flat().some((x) => x.id === p.playerId)).map((p) => ({ id: p.playerId })) } } }),
    transactions: () => ({ transactions: { transaction: L.log } }),
  };
  const terms = (kind, id) => { const p = mine(id), one = Number(p.salary), next = kind === 'mym' ? one : one + 10000 + (L.dearer ?? 0); return { contract_info: `CL 2| TCV ${K(one + next)}| AAV ${K(next)}| Y1-${K(one)}, Y2-${K(next)}`, status: kind === 'mym' ? 'Vet-MYM' : 'Vet-Ext1', contract_length: 2, tcv: one + next, gtd: Math.round((one + next) * 0.75), salary_by_year: { 2026: one, 2027: next } }; };
  // two more years: the same terms the league works out, level or with the money moved between the two
  const two = (id) => { const now = Number(mine(id).salary), next = now + 20000, tcv = now + next * 2, gtd = Math.round(tcv * 0.75);
    return { contract_info: `CL 3|TCV ${K(tcv)}|AAV ${K(now)}, ${K(next)}|Y1-${K(now)}, Y2-${K(next)}, Y3-${K(next)}|GTD: ${Math.round(gtd / 100) / 10}K`, status: 'Vet-Ext2', contract_length: 3, tcv, gtd, aav_current: now, aav_future: next, salary_year1: now, salary_by_year: { 2026: now, 2027: next, 2028: next } }; };
  const options = (kind, key) => (q) => { const id = q.get('player_id'), more = kind === 'extension' && L.twoYears ? [{ key: 'ext2', terms: two(id) }, { key: 'ext2-loaded', available: true, constraints: { current_salary: two(id).salary_year1, extension_total: two(id).aav_future * 2, future_aav: two(id).aav_future, min_year: two(id).aav_future * 2 / 5, max_year: two(id).aav_future * 8 / 5 }, loaded_count: 0, loaded_cap: 5 }] : [];
    return { enabled: true, ok: true, eligible: true, options: [{ key, terms: terms(kind, id) }, ...more] }; };
  const get = {
    // L.people: more made-up sign-ins, each with the league's own answer about it
    '/api/me': (q) => L.people[q.get('MFL_USER_ID')] ?? (q.get('MFL_USER_ID') === SIGN_IN ? { ok: true, configured: true, franchise_id: ME, franchise_name: 'Mine' } : { ok: true, configured: false }),
    '/api/current-lineup-week': () => ({ ok: true, week: 16, source: 'live_scoring', now_unix: Math.floor(L.now / 1000) }),
    '/api/player-status': () => ({ ok: true, season: 2026, players: Object.fromEntries(people.map((p) => [p.playerId, p.playerId === '503' ? { mfl: { status: 'IR', details: 'Made-up knee' }, roster: { chip: 'IR', label: 'Injured reserve' } } : { roster: { status: '' } }])), mapped_mfl_ids: [], report_feed: {}, roster_feed: { ok: true }, mfl_feed: {} }),
    '/api/cut-window': () => ({ ok: true, state: 'open', reason: 'open', season: 2026, title: 'Cuts are open', message: '' }),
    '/api/tag-locks': () => ({ ok: true, season: 2026, players: L.locks, tags_not_recorded: [] }),   // who is under a tag's limits; L.down.add('/api/tag-locks') is a league that can't say
    '/api/lineup-matchups': (q) => ({ ok: true, week: Number(q.get('W')), season: { latestFinalWeek: 15, lastCompleteWeek: 15 }, matchups: { NEP: { opp: 'SEA', isHome: true, kickoff, status: 'scheduled' } } }),
    '/api/league-events': (q) => ({ ok: true, events: [], trade_lock: { state: 'none' }, ...L.dates?.[q.get('season')] }),   // L.dates: { season: { season, events } }
    '/api/franchise-assets': (q) => ({ players: L.teams[q.get('fid')].map((p) => ({ player_id: p.id, display: people.find((x) => x.playerId === p.id).name, position: 'WR', salary: p.salary, taxi: p.status === 'TAXI_SQUAD' })), future_picks: s.draft.inventory.filter((p) => p.holderFranchiseId === q.get('fid')).map((p) => ({ original_fid: p.originalFranchiseId, year: p.year, round: p.round, display: `${p.year} Round ${p.round}` })) }),
    '/api/cap-penalty/preview': () => ({ ok: true, season: '2026', charge: { ok: true, applies_to_season: 2027 }, players: Object.fromEntries(people.map((p) => [p.playerId, { penalty: 1500 }])) }),
    '/api/waivers/state': () => ({ ok: true, write_enabled: true, window: { mode: L.window }, limits: { known: true, roster_size: 30, max_rounds: 8, bbid_minimum: 1000, bbid_increment: 1000 } }),
    '/api/waivers/availability': () => ({ ok: true, next_run_unix: kickoff, players: Object.fromEntries(s.market.rows.map((p) => [p.playerId, L.held?.[p.playerId] ?? (L.window === 'fcfs' ? { code: 'available_now', badge: 'Available now', headline: 'Available now' } : { code: 'waivers', badge: 'Waivers', headline: 'On waivers' })])) }),
    '/api/waivers/pending': () => ({ ok: true, known: true, rounds: L.bids }), '/api/trades/proposals': () => ({ ok: true, ...L.offers }),
    '/api/contracts/extension-options': options('extension', 'ext1'), '/api/contracts/mym-options': options('mym', 'mym2'),
    '/api/contracts/extension-status': () => ({ ok: true, status: 'unconfirmed' }), '/api/contracts/mym-status': () => ({ ok: true, status: 'unconfirmed' }),
  };
  /** The league server's own function makes the answer, so the page is never tried against a shape written from memory. */
  const threeView = (row) => buildCanonical3Way(row, { names: Object.fromEntries(s.rows.map((r) => [r.franchiseId, `Team ${r.franchiseId}`])), viewer: { fid: ME, isCommish: false, sessionFid: ME } });
  mfl.tradeBait = () => ({ tradeBaits: L.block.length ? { tradeBait: L.block.length === 1 ? L.block[0] : L.block } : {} });
  Object.assign(get, { '/api/trade-bait-notes': () => ({ ok: true, league_id: '74598', season: 2026, franchise_id: null, count: L.blockNotes.length, notes: L.blockNotes }),
    // a player's contract in earlier seasons and the depth chart of the NFL team, in the league server's shapes
    '/api/player-bundle': (q) => ({ player_id: q.get('pid'), contract_history: L.pastContracts ?? [] }), '/api/nfl-depth': (q) => ({ ok: true, source: 'espn', fetched_at: new Date(NOW).toISOString(), team: q.get('team'), groups: L.depth ?? [] }) });
  const signed = (kind) => (b) => { const p = mine(b.player_id);
    if (b.option === 'ext2-loaded') { const t = two(b.player_id), last = t.aav_future * 2 - b.y2; Object.assign(p, { contractYear: '3', contractStatus: `Vet-Ext2-${b.y2 > last ? 'FL' : 'BL'}`, contractInfo: t.contract_info.replace(/Y2-.*?\|/, `Y2-${K(b.y2)}, Y3-${K(last)}|`) }); return { ok: true, status: 'applied' }; }
    const t = terms(kind, b.player_id); Object.assign(p, { contractYear: '2', contractStatus: t.status, contractInfo: t.contract_info }); return { ok: true, status: 'applied' }; };
  // L.over: how far each team ends up over the cap, { fid: dollars }, by the league's own check. It asks for an acceptance the way the league server does: a 409 with its amount and a signature.
  const rowsOver = () => Object.entries(L.over ?? {}).map(([franchise_id, amount_over]) => ({ franchise_id, amount_over, projected_used: 300000 + amount_over })), check = () => ({ cap: rowsOver().length ? { status: 'blocked', cap_dollars: 300000, violations: rowsOver() } : { status: 'ok' }, loaded_contracts: { status: 'ok', executable: true } });
  const saidYes = {}, acks = () => (rowsOver().length ? { satisfied: rowsOver().every((v) => saidYes[v.franchise_id] === v.amount_over), per_franchise: rowsOver().map((v) => ({ ...v, status: saidYes[v.franchise_id] === v.amount_over ? 'acknowledged' : 'missing' })) } : null);
  const swap = (o) => { const move = (toks, from, to) => String(toks).split(',').filter((x) => /^\d+$/.test(x)).forEach((id) => { const i = L.teams[from].findIndex((p) => p.id === id); L.teams[to].push(...L.teams[from].splice(i, 1)); });
    move(o.will_give_up, o.from_franchise_id, o.to_franchise_id); move(o.will_receive, o.to_franchise_id, o.from_franchise_id); note({ type: 'TRADE', franchise: o.from_franchise_id, franchise2: o.to_franchise_id, franchise1_gave_up: `${o.will_give_up},`, franchise2_gave_up: `${o.will_receive},` }); };
  const tokens = (assets) => (assets || []).map((a) => (a.type === 'PLAYER' ? String(a.player_id) : a.token || a.mfl_token || a.pick_key || '')).filter(Boolean).join(',');
  const post = {
    '/api/submit-lineup': (b) => { L.starters = b.starters.map(String); return { ok: true, week_used: b.week }; },
    '/roster-workbench/action': (b) => { const p = mine(b.player_id), list = L.teams[ME];
      if (b.action === 'drop_player') { list.splice(list.indexOf(p), 1); note({ type: 'FREE_AGENT', transaction: `|${p.id},` }); }
      else { p.status = { deactivate_ir: 'INJURED_RESERVE', demote_taxi: 'TAXI_SQUAD' }[b.action] || 'ROSTER'; const ir = /_ir$/.test(b.action), on = /^de/.test(b.action); note(ir ? { type: 'IR', deactivated: on ? `${p.id},` : '', activated: on ? '' : `${p.id},` } : { type: 'TAXI', demoted: on ? `${p.id},` : '', promoted: on ? '' : `${p.id},` }); }
      return { ok: true, verification: { ok: true } }; },
    '/api/waivers/bbid-plan': (b) => { for (const r of b.rounds) { L.bids = L.bids.filter((x) => x.round !== r.round); if (r.picks.length) L.bids.push(r); } return { ok: true }; },
    '/api/waivers/fcfs': (b) => { L.teams[ME].push({ id: b.add_pid, status: 'ROSTER', salary: '1000', contractYear: '1', contractStatus: 'Vet-WW', contractInfo: 'CL 1| TCV 1K| AAV 1K' }); for (const d of b.drop_pids || []) L.teams[ME].splice(L.teams[ME].findIndex((p) => p.id === d), 1);
      note({ type: 'FREE_AGENT', transaction: `${b.add_pid},|${(b.drop_pids || []).map((x) => `${x},`).join('')}` }); return { ok: true, verified: true }; },
    '/api/contracts/extension': signed('extension'), '/api/contracts/mym': signed('mym'),
    '/commish-contract-update': (b) => { Object.assign(mine(b.player_id), { salary: String(b.salary), contractYear: String(b.contract_year), contractStatus: b.contract_status, contractInfo: b.contract_info }); return { ok: true, status: 'import_ok' }; },
    '/api/trades/3way': (b) => { const id = `three-${L.nextId++}`, when = new Date(NOW).toISOString(), row = { id, league_id: '74598', season: '2026', initiator_fid: b.initiator.fid, initiator_name: b.initiator.name, team_b_fid: b.team_b.fid, team_b_name: b.team_b.name, team_b_state: 'pending', team_c_fid: b.team_c.fid, team_c_name: b.team_c.name, team_c_state: 'pending',
      legs_json: JSON.stringify(b.movements), extension_requests_json: JSON.stringify(b.extension_requests), notes: b.notes, status: 'collecting', created_at_utc: when, updated_at_utc: when }; L.three.push(row); return { ok: true, trade: threeView(row) }; },
    '/api/trades/3way/cancel': (b) => { const row = L.three.find((x) => x.id === b.id); if (!row) return { ok: false, error: 'Not found.' }; Object.assign(row, { status: 'cancelled', failure_reason: 'cancelled_by_initiator' }); return { ok: true, trade: threeView(row) }; },
    '/api/trades/compliance-preview': () => ({ ok: true, compliance: check() }),
    '/api/trades/proposals': (b) => { const mineOver = L.over?.[ME]; if (mineOver && b.cap_ack?.signature !== `sig-${mineOver}`) return [409, { ok: false, code: 'cap_overage_ack_required', error: 'Accept it first.', cap_ack_needed: { franchise_id: ME, amount_over: mineOver, signature: `sig-${mineOver}` } }]; L.lastOffer = b; const side = (id) => (b.payload?.teams || []).find((t) => String(t.franchise_id).padStart(4, '0') === id), give = side(ME), take = side(b.to_franchise_id);
      L.offers.outgoing.push({ trade_id: String(L.nextId++), from_franchise_id: ME, to_franchise_id: b.to_franchise_id, will_give_up: b.will_give_up ?? tokens(give?.selected_assets), will_receive: b.will_receive ?? tokens(take?.selected_assets) }); return { ok: true }; },
    '/api/trades/proposals/action': (b) => { const verb = String(b.action).toLowerCase(), all = [...L.offers.incoming, ...L.offers.outgoing], o = all.find((x) => x.trade_id === String(b.trade_id));
      if (verb === 'preview') return { ok: true, compliance: check(), cap_ack: acks(), can_accept: true }; if (verb === 'ack_cap') { saidYes[ME] = L.over?.[ME]; return L.over?.[ME] ? { ok: true, code: 'acknowledged', cap_ack: { franchise_id: ME, amount_over: L.over[ME] } } : { ok: true, code: 'nothing_to_acknowledge' }; } if (!o) return { ok: false, error: 'That offer is gone.' };
      for (const k of ['incoming', 'outgoing']) L.offers[k] = L.offers[k].filter((x) => x !== o); if (verb === 'accept') swap(o); if (verb === 'counter') post['/api/trades/proposals']({ ...b.counter_offer }); return { ok: true }; },
  };
  // The owner answers come from this league's own books, in the shapes the league server really sends. The addresses the site's door refuses are refused here
  // too, except the one that says whether bids are on, which only a copy that can send ever asks. released: false is the league server before it has them.
  const desk = deskFrom({ fid: ME, ask: (p, q) => get[p](q), mine: () => L.teams[ME].map((p) => p.id), offers: () => L.offers, used: L.used, three: () => L.three.map(threeView), past: () => L.pastContracts ?? [] }), DOOR = OLDER.filter((p) => !/-status$|waivers\/state$/.test(p));
  L.asked = [];
  /** mode[path]: 'refuse' says no and changes nothing · 'lost' never answers and changes nothing · 'silent' changes it but never answers · 'terms' refuses because the price just rose · 'wrong' says yes but changes nothing */
  L.answer = async (method, u, body) => {
    if (method === 'GET') {
      L.asked.push(u.pathname + u.search);
      if (u.pathname === '/api/trades/3way') return [403, { ok: false }, { 'x-relay-refused': 'not_offered' }];   // the door never passes this one
      if (DOOR.includes(u.pathname) || (!L.released && OLDER.includes(u.pathname))) return [403, { ok: false }, { 'x-relay-refused': 'not_offered' }];
      if (!L.market && (u.searchParams.get('TYPE') === 'tradeBait' || ['/api/trade-bait-notes', '/api/nfl-depth'].includes(u.pathname))) return [403, { ok: false }, { 'x-relay-refused': 'not_offered' }];
      if (DESK.includes(u.pathname)) { if (!L.released || (!L.market && u.pathname === '/api/read/three-team')) return NOT_THERE; if (gone.has(u.pathname)) return [503, { ok: false, status: 'unavailable', reason: 'x', message: 'x' }]; if (u.searchParams.get('MFL_USER_ID') !== SIGN_IN) return [401, { ok: false, status: 'refused', reason: 'signed_out', message: 'Sign in.' }]; return [200, desk[u.pathname](u.searchParams)]; }
    }
    const type = u.searchParams.get('TYPE'), what = type || u.pathname;
    if (method === 'GET') { if (gone.has(what)) return null; const make = type ? mfl[type] : get[u.pathname]; return make ? [200, make(u.searchParams)] : [404, { ok: false }]; }
    posts.push({ path: u.pathname, body }); const how = mode[u.pathname], run = post[u.pathname];
    if (!run) return [404, { ok: false }]; if (how === 'terms') { L.dearer = 5000; return [409, { ok: false, status: 'refused', reason: 'terms_changed', message: 'His terms changed.' }]; } if (how === 'refuse') return [200, { ok: false, status: 'refused', error: 'Made-up league says no.', message: 'Made-up league says no.' }];
    if (how === 'lost') return null; if (how === 'wrong') return [200, { ok: true, status: 'applied', week_used: body.week, verification: { ok: true } }];
    const said = run(body); await new Promise((r) => setTimeout(r, 60)); return how === 'silent' ? null : Array.isArray(said) ? said : [200, said];
  };
  /** MFL's own contract for one of my players, before the page opens. */
  L.sign = (id, terms) => { Object.assign(mine(id), terms); };
  L.asKicker = (id) => { people.find((p) => p.playerId === id).position = 'PK'; };
  /** The league data's contract deadline for 2026, so contract moves for MFL's own season can be tried now. */
  L.deadline = (day) => { s.calendar.rows = [...s.calendar.rows.filter((r) => !(r.season === 2026 && r.key === 'contractDeadline')), { season: 2026, key: 'contractDeadline', basis: 'recorded', start: day, end: null, time: null }]; };
  /** One more player of mine on MFL's side before the page opens; a free agent, so every page can name him. */
  L.addMine = (status) => { L.teams[ME].push({ id: '9002', status, salary: '1000', contractYear: '1', contractStatus: 'Vet-WW', contractInfo: 'CL 1| TCV 1K| AAV 1K' }); L.log.unshift({ type: 'FREE_AGENT', timestamp: String(at(1)), franchise: ME, transaction: '9002,|' }); };
  L.count = (path) => posts.filter((p) => p.path === path).length;
  return L;
}

export function simSite(L) {
  const pages = createLocalPreview(L.snapshot, { reviewZip: null });
  return http.createServer(async (req, res) => {
    const path = req.url.split('?')[0], js = (text) => { res.writeHead(200, { ...HOSTED_HEADERS, 'content-type': 'text/javascript' }); res.end(text); };
    if (path.startsWith('/sim/')) {
      const parts = []; for await (const c of req) parts.push(c); const text = Buffer.concat(parts).toString();
      const out = await L.answer(req.method, new URL('http://sim' + req.url.slice(4)), text ? JSON.parse(text) : null);
      if (!out) { res.writeHead(599); return res.end(); }   // the page's connection turns this into "no answer"
      res.writeHead(out[0], { 'content-type': 'application/json', ...out[2] }); return res.end(JSON.stringify(out[1]));
    }
    if (path === '/build-info.js') return js(STAMP);
    if (path === '/js/data/welcome.js' && !L.welcome) return js('export const WELCOME_ON = false;');   // every test signs in for the first time; only one is about the welcome
    if (path === '/js/live/connect.js' && !L.live) return js(CONNECT);   // L.live: the shipped connection, and /live/ answered by the test (saved_items.check.mjs)
    if (path === '/live/session' || path === '/live/session/end') {   // who this browser's cookie is, in the site's own words
      if (path === '/live/session/end') { res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': 'sim_who=; Path=/; Max-Age=0' }); return res.end('{"ok":true,"state":"out"}'); }
      const who = decodeURIComponent(/(?:^|; )sim_who=([^;]*)/.exec(req.headers.cookie ?? '')?.[1] ?? ''), me = who ? await L.answer('GET', new URL('http://sim/api/me?MFL_USER_ID=' + encodeURIComponent(who)), null) : null;
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(!who ? { ok: true, state: 'out', ended: false } : !me ? { ok: false, state: 'mfl_down' } : me[1].configured ? { ok: true, state: 'in', fid: me[1].franchise_id, who } : { ok: true, state: 'out', ended: true }));
    }
    if (path.startsWith('/live/') && L.live) return L.live(req, res);
    // changed in memory, in this copy only: the one switch is on (L.off leaves it as shipped), and what a test names in L.patch: { '/js/…': [[from, to]] }
    const change = path === '/js/live/actions.js' && !L.off ? [['export const SENDS_ENABLED = false;', 'export const SENDS_ENABLED = true;']] : L.patch[path];
    if (change) {
      const kept = []; const catcher = Object.create(res, { writeHead: { value: () => catcher }, end: { value: (b) => { kept.push(b); js(change.reduce((s, [from, to]) => { if (!s.includes(from)) throw Error('not found: ' + from); return s.replace(from, to); }, kept.join(''))); } } });
      return pages.emit('request', req, catcher);
    }
    const head = res.writeHead.bind(res); res.writeHead = (status, headers) => head(status, { ...headers, ...HOSTED_HEADERS });
    return pages.emit('request', req, res);
  });
}

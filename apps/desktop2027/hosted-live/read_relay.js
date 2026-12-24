// The private site's own door to the league server. READ ONLY. The page may connect to its own address and nowhere else, so this file, not the page,
// decides what can be asked. Nothing here can send: any method but GET is refused, and every route is on the list below or it is refused.
//
//   page  ->  <site>/live/<league server path>?<exact fields>   ->   the one league server   ->   JSON back, never stored
//
// It never logs, never stores and never repeats a sign-in. Every refusal is a fixed word, so nothing a caller sent comes back in an answer.
// It runs behind the site's own access check and does not replace it. No imports, no settings: what is written here is all it can do.

const LEAGUE_SERVER = 'https://upsmflproduction.keith-creelman.workers.dev';
const LEAGUE_ID = '74598';
const LEAGUE_SEASON = '2026';
const PREFIX = '/live';
const SIGN_IN_HEADER = 'x-ups-sign-in';        // the sign-in travels here, never in the address
const REFUSED_HEADER = 'x-relay-refused';      // marks this relay's own refusal, so the page can tell it from a league answer
const TIMEOUT_MS = 25000;
const MAX_BYTES = 8 * 1024 * 1024;

const is = (re) => (v) => re.test(v);
const LEAGUE = (v) => v === LEAGUE_ID;
const SEASON = (v) => v === LEAGUE_SEASON;
const SEASON_OR_NEXT = (v) => v === LEAGUE_SEASON || v === String(Number(LEAGUE_SEASON) + 1);
const WEEK = is(/^(?:[1-9]|1[0-8])$/);
const TEAM = is(/^00(?:0[1-9]|1[0-2])$/);
const PLAYER = is(/^\d{1,7}$/);
const PLAYERS = is(/^\d{1,7}(?:,\d{1,7}){0,79}$/);
const ONE = is(/^1$/);
const FRESH = is(/^\d{13}$/);        // the page's own "don't give me a stored copy" stamp

// League exports. Each type names the only fields it may carry, on top of TYPE, L, YEAR, JSON.
const EXPORTS = {
  league: {}, rosters: { FRANCHISE: TEAM, _: FRESH }, salaryAdjustments: {}, players: { DETAILS: ONE, PLAYERS }, weeklyResults: { W: WEEK, _: FRESH }, playerScores: { W: WEEK },
  projectedScores: { W: WEEK }, liveScoring: { W: WEEK, DETAILS: ONE }, schedule: {}, nflSchedule: { W: (v) => v === 'ALL' || WEEK(v) }, nflByeWeeks: {}, leagueStandings: {},
  playoffBrackets: {}, playoffBracket: { BRACKET_ID: is(/^\d{1,3}$/) }, transactions: {}, futureDraftPicks: {}, freeAgents: {},
};

// Each route was read in the league server's code (worker/src/index.js on this branch) and follows no path to a table write, a league write or a post.
// personal: the answer belongs to the signed-in owner. The sign-in is required there and refused everywhere else.
const ROUTES = {
  '/api/me': { fields: { L: LEAGUE }, personal: true },
  '/api/waivers/pending': { fields: { L: LEAGUE, YEAR: SEASON, _: FRESH }, need: ['YEAR'], personal: true },
  '/api/current-lineup-week': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'] },
  '/api/mfl-export': { fields: { L: LEAGUE, YEAR: SEASON, JSON: ONE }, need: ['TYPE', 'YEAR'], exports: true },
  '/api/lineup-matchups': { fields: { L: LEAGUE, YEAR: SEASON, W: WEEK }, need: ['YEAR', 'W'] },
  '/api/player-status': { fields: { L: LEAGUE, season: SEASON }, need: ['season'] },
  '/api/league-events': { fields: { L: LEAGUE, season: SEASON_OR_NEXT, from: is(/^(?:all|today)$/), limit: is(/^(?:[1-9]|[1-4]\d|50)$/), kickoffs: is(/^\d{1,2}(?:,\d{1,2}){0,5}$/) }, need: ['season'] },
  '/api/standings': { fields: { L: LEAGUE, year: SEASON }, need: ['year'] },
  '/api/franchise-assets': { fields: { L: LEAGUE, YEAR: SEASON, fid: TEAM }, need: ['YEAR', 'fid'] },
  '/api/player-weekly-box': { fields: { L: LEAGUE, season: SEASON, mfl_id: PLAYER }, need: ['season', 'mfl_id'] },
  // One player's finished seasons, and every player's season sums at one position (worker/src/player_seasons.js, position_season_stats.js on main). Both only select.
  '/api/player-seasons': { fields: { L: LEAGUE, mfl_id: PLAYER }, need: ['mfl_id'] },
  '/api/position-season-stats': { fields: { L: LEAGUE, season: SEASON, through: WEEK, group: is(/^(?:QB|RB|WR|TE|PK|PN|DL|LB|DB)$/) }, need: ['season', 'through', 'group'] },
  '/api/hot-cold': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'] },
  // The owner's own answers (worker/src/desktop_reads.js). The league server takes the team from the sign-in, so no team can be named here.
  // Until that server has them it says 404, which is passed on as it is.
  '/api/read/cut-prices': { fields: { L: LEAGUE, YEAR: SEASON, player_id: PLAYER }, need: ['YEAR'], personal: true },
  '/api/read/extension': { fields: { L: LEAGUE, YEAR: SEASON, player_id: PLAYER }, need: ['YEAR', 'player_id'], personal: true },
  '/api/read/mid-year': { fields: { L: LEAGUE, YEAR: SEASON, player_id: PLAYER }, need: ['YEAR'], personal: true },
  '/api/read/restructures': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
  '/api/read/waivers': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
  '/api/read/trade-offers': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true, notes: true },   // notes: what was written with an offer made by or to this owner
  '/api/read/next-season-adjustments': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
  '/api/read/windows': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
};
// Left out on purpose: every route where asking is not purely reading, and every /admin route. Each is refused like any other unlisted path.
// The reasons, route by route, are in the project's private notes.

const PEOPLE = /^(?:owner_?name|user_?name|real_?name|e_?mail|email_?address|(?:cell|home|work)?_?phone\w*|cell|address|city|zip|comments?|password|cookie|api_?key|mfl_user_id|discord\w*)$/i;
// "state" is part of an owner's postal address in the league export only; elsewhere it says how something stands (an open or closed trade deadline)
// an offer's own note is under "comment", and only that one name is kept, on that one route
const withoutPeople = (postal, notes) => (key, value) => ((PEOPLE.test(key) && !(notes && key === 'comment')) || (postal && /^state$/i.test(key)) ? undefined : value);

function answer(status, body, refused) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
  if (refused) headers[REFUSED_HEADER] = refused;
  if (status === 405) headers.allow = 'GET';
  return new Response(body, { status, headers });
}
const refuse = (status, why) => answer(status, JSON.stringify({ ok: false, relay: why }), why);

/** What may be asked, or why not. Pure: no request is made here. */
function decide(request) {
  if (request.method !== 'GET') return { status: 405, why: 'read_only' };
  let url; try { url = new URL(request.url); } catch { return { status: 403, why: 'address' }; }
  if (url.username || url.password) return { status: 403, why: 'address' };
  // only this site's own page: a browser says where a request came from
  const from = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  if ((from !== null && from !== 'same-origin') || (origin !== null && origin !== url.origin)) return { status: 403, why: 'other_site' };
  if (!url.pathname.startsWith(`${PREFIX}/`)) return { status: 403, why: 'not_offered' };
  const path = url.pathname.slice(PREFIX.length);
  const route = Object.hasOwn(ROUTES, path) ? ROUTES[path] : null;
  if (!route) return { status: 403, why: 'not_offered' };

  const given = [...url.searchParams]; const names = given.map(([k]) => k);
  if (names.some((k) => k.trim().toUpperCase() === 'MFL_USER_ID')) return { status: 400, why: 'sign_in_in_address' };
  if (new Set(names).size !== names.length) return { status: 403, why: 'field_repeated' };
  let fields = route.fields;
  if (route.exports) {
    const type = url.searchParams.get('TYPE');
    if (type === null || !Object.hasOwn(EXPORTS, type)) return { status: 403, why: 'not_offered' };
    fields = { ...route.fields, TYPE: (v) => v === type, ...EXPORTS[type] };
  }
  for (const [k, v] of given) if (!Object.hasOwn(fields, k) || !fields[k](v)) return { status: 403, why: 'field_not_allowed' };
  if ((route.need || []).some((k) => !names.includes(k))) return { status: 403, why: 'field_missing' };

  const held = request.headers.get(SIGN_IN_HEADER);
  if (!route.personal) return held === null ? { path, given } : { status: 403, why: 'sign_in_not_wanted' };
  if (held === null || held === '') return { status: 401, why: 'signed_out' };
  let signIn = ''; try { signIn = decodeURIComponent(held); } catch { signIn = ''; }
  if (!/^[\x21-\x7e]{1,512}$/.test(signIn)) return { status: 403, why: 'sign_in_unreadable' };
  return { path, given, signIn, notes: route.notes === true };
}

async function readLimited(res) {
  const declared = Number(res.headers.get('content-length'));
  if (declared > MAX_BYTES) return null;
  if (!res.body) return '';
  const reader = res.body.getReader(); const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

const PASSED = new Set([200, 400, 401, 403, 404, 409, 429, 503]);

async function relay(request) {
  try {
    const d = decide(request);
    if (d.status) return refuse(d.status, d.why);
    const to = new URL(d.path, LEAGUE_SERVER);
    for (const [k, v] of d.given) to.searchParams.set(k, v);
    to.searchParams.set('L', LEAGUE_ID);
    if (d.signIn) to.searchParams.set('MFL_USER_ID', d.signIn);   // where the league server takes it from the phone app
    let res; let text;
    try {
      // a new request with only this header: nothing the browser sent (cookies, access tokens, addresses) goes along
      res = await fetch(to.href, { method: 'GET', headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) return refuse(502, 'redirected');
      if (!PASSED.has(res.status)) return refuse(502, 'league_error');
      text = await readLimited(res);
    } catch { return refuse(504, 'no_answer'); }
    if (text === null) return refuse(502, 'too_large');
    let body; try { body = JSON.stringify(JSON.parse(text, withoutPeople(new URLSearchParams(d.given).get('TYPE') === 'league', d.notes))); } catch { return refuse(502, 'unreadable'); }
    if (body === undefined) return refuse(502, 'unreadable');
    if (d.signIn && [d.signIn, encodeURIComponent(d.signIn)].some((v) => text.includes(v) || body.includes(JSON.stringify(v).slice(1, -1)))) return refuse(502, 'withheld');
    return answer(res.status, body);
  } catch { return refuse(500, 'failed'); }
}

export default { fetch: relay };

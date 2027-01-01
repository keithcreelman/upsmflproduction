// The private site's own door to the league server. READ ONLY. The page may connect to its own address and nowhere else, so this file, not the page,
// decides what can be asked. Nothing here can send: any method but GET is refused, and every route is on the list below or it is refused.
// The one exception is not league business: signing in and out (sign_in_server.js), at two addresses that take a POST from this site's own page.
// SAVED_ITEMS_ENABLED, off, would add an owner's own saved plans and nothing else: one read, and two addresses that take a small body. No league
// business goes through those two, and turning on the page's own switches does not turn this one on.
//
//   page  ->  <site>/live/<league server path>?<exact fields>   ->   the one league server   ->   JSON back, never stored
//
// It never logs and never repeats a sign-in. The page doesn't have one to give: it holds a cookie its own code can't read, and this server looks up whose it is.
// Every refusal is a fixed word, so nothing a caller sent comes back in an answer.
// It runs behind the site's own access check and does not replace it. The two files are joined into one for the host (scripts/lib/hosted_snapshot.mjs).
import { createSignIn } from './sign_in_server.js';

const LEAGUE_SERVER = 'https://upsmflproduction.keith-creelman.workers.dev';
const LEAGUE_ID = '74598';
const LEAGUE_SEASON = '2026';
const PREFIX = '/live';
const VIEWER_HEADER = 'x-ups-viewer';          // which sign-in the page believes it is showing: not a credential, and never enough by itself
const REFUSED_HEADER = 'x-relay-refused';      // marks this relay's own refusal, so the page can tell it from a league answer
const TIMEOUT_MS = 25000;
const MAX_BYTES = 8 * 1024 * 1024;
const SAVED_ITEMS_ENABLED = false;
const SIGN_IN = createSignIn({ league: LEAGUE_ID, season: LEAGUE_SEASON });
const SIGN_IN_AT = { '/live/session': { GET: 'who', POST: 'begin' }, '/live/session/end': { POST: 'finish' } };
// The commissioner's contract review: open questions, evidence and rulings. It is in this server file and in no file the page can load. null here and in every
// public copy; the private build puts the reviewed text in its place. It leaves only by the way `review` below goes, after the league says who is asking.
const CONTRACT_REVIEW = null;
const REVIEW_AT = '/commissioner/contract-history';
// Owners' names, past and present, for League history: empty in every public copy, filled in by the private build. They leave only for a signed-in league
// member, never for someone who merely got past the site's own access check, and they are in no file a page can load.
const OWNER_NAMES = null;
const NAMES_AT = '/league/owner-names';
const COMMISSIONER_TEAM = '0008';
// UPS Center, from the same public pages the phone app reads. Never the page's choice of address: the list, one published issue by its ID, and the front page picture.
// The league's list also names drafts. Only an issue the list marks live leaves here, and an issue is looked up in that list first. No sign-in is ever sent there.
const CENTER = 'https://keithcreelman.github.io/upsmflproduction/wire/';
const CENTER_AT = { '/center/issues': 'issues', '/center/issue': 'issue', '/center/picture': 'picture' };   // the last two name owners, so they need a sign-in
const PICTURE_MOST = 1024 * 1024;
const SAVED_MOST = 260000;                     // bytes: the largest item an owner can save, with room to spare

const is = (re) => (v) => re.test(v);
const ISSUE = is(/^[a-z0-9][a-z0-9-]{2,60}$/);
const LEAGUE = (v) => v === LEAGUE_ID;
const SEASON = (v) => v === LEAGUE_SEASON;
const SEASON_OR_NEXT = (v) => v === LEAGUE_SEASON || v === String(Number(LEAGUE_SEASON) + 1);
const WEEK = is(/^(?:[1-9]|1[0-8])$/);
const TEAM = is(/^00(?:0[1-9]|1[0-2])$/);
const PLAYER = is(/^\d{1,7}$/);
const PLAYERS = is(/^\d{1,7}(?:,\d{1,7}){0,79}$/);
const NFL = is(/^[A-Z]{2,3}$/);                // an NFL team's code, or ALL
const GROUPS = is(/^(?:QB|RB|WR|TE|PK|PN|DL|LB|DB)$/);
const ONE = is(/^1$/);
const FRESH = is(/^\d{13}$/);        // the page's own "don't give me a stored copy" stamp

// League exports. Each type names the only fields it may carry, on top of TYPE, L, YEAR, JSON.
const EXPORTS = {
  league: {}, rosters: { FRANCHISE: TEAM, _: FRESH }, salaryAdjustments: {}, players: { DETAILS: ONE, PLAYERS }, weeklyResults: { W: WEEK, _: FRESH }, playerScores: { W: WEEK },
  projectedScores: { W: WEEK }, liveScoring: { W: WEEK, DETAILS: ONE }, schedule: {}, nflSchedule: { W: (v) => v === 'ALL' || WEEK(v) }, nflByeWeeks: {}, leagueStandings: {},
  playoffBrackets: {}, playoffBracket: { BRACKET_ID: is(/^\d{1,3}$/) }, transactions: {}, futureDraftPicks: {}, freeAgents: {}, tradeBait: { INCLUDE_DRAFT_PICKS: ONE },
};

// Once MFL opens the next season its contracts have to be checked against this one's before any page moves on (src/data/league_season.js). Only these lists, with no
// other field, and only while the league server itself says that season is open: the page can name the year, but it can't make it so.
const NEXT_SEASON = String(Number(LEAGUE_SEASON) + 1);
const NEXT_EXPORTS = new Set(['league', 'rosters', 'players', 'salaryAdjustments', 'transactions', 'draftResults']);
const OPEN_KEPT_MS = 10 * 60 * 1000, CLOSED_KEPT_MS = 60 * 1000;

// Contracts from earlier seasons, one row a season. The league server's answer about a player holds far more than the page needs, and names people, so only
// these fields leave. null, a refusal, when the server couldn't finish it or it is about someone else: an empty list means none on record, nothing less.
const PAST_CONTRACT = ['season', 'franchise_id', 'salary', 'contract_year', 'contract_length', 'contract_status'];
const plainOnly = (row, names) => Object.fromEntries(names.filter((k) => Object.hasOwn(row, k) && (row[k] === null || ['string', 'number'].includes(typeof row[k]))).map((k) => [k, row[k]]));
function pastContracts(body, asked) {
  const rows = body?.contract_history, id = asked.get('pid');
  if (!Array.isArray(rows) || String(body.player_id) !== id || Object.hasOwn(body, 'd1_error') || rows.some((r) => !r || typeof r !== 'object')) return null;
  return { player_id: id, contract_history: rows.map((r) => plainOnly(r, PAST_CONTRACT)) };
}

// Whether cuts are open. The state and the words an owner is shown; when and who stay behind. null, a refusal, when it can't be read.
const cutWindow = (body) => (body?.ok === true && ['open', 'closed', 'unknown'].includes(body.state) ? { ok: true, ...plainOnly(body, ['state', 'season', 'title', 'message']) } : null);

// Who is under a tag's limits. Only that leaves: which tags the league never recorded, and why it is unsure of a player, are the commissioner's to see, so they stay behind. null, a refusal, when it can't be read.
function tagLocks(body, asked) {
  const all = body?.players;
  if (body?.ok !== true || String(body.season) !== asked.get('YEAR') || !all || typeof all !== 'object' || Array.isArray(all) || Object.entries(all).some(([id, p]) => !PLAYER(id) || !p || typeof p !== 'object')) return null;
  return { ok: true, season: body.season, players: Object.fromEntries(Object.entries(all).map(([id, p]) => [id, plainOnly(p, ['state', 'season', 'franchise_id', ...(p.state === 'locked' ? ['reason'] : [])])])) };
}

// Which season is open, and nothing else about how the server knows.
const activeSeason = (body) => (body?.ok === true && /^20\d\d$/.test(String(body.season)) ? { ok: true, season: Number(body.season) } : null);

// Each route was read in the league server's code (worker/src/index.js on this branch) and follows no path to a table write, a league write or a post.
// personal: the answer belongs to the signed-in owner. The sign-in is required there and refused everywhere else.
// keep: makes the answer that may leave, by name. Without it everything passes but what withoutPeople takes out.
const ROUTES = {
  '/api/me': { fields: { L: LEAGUE }, personal: true },
  '/api/waivers/pending': { fields: { L: LEAGUE, YEAR: SEASON, _: FRESH }, need: ['YEAR'], personal: true },
  // The season MFL has open (worker/src/league_year.js), the same answer the phone app goes by. Only reads.
  '/api/active-season': { fields: { L: LEAGUE }, keep: activeSeason },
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
  '/api/position-season-stats': { fields: { L: LEAGUE, season: SEASON, through: WEEK, group: GROUPS }, need: ['season', 'through', 'group'] },
  // Contracts from earlier seasons (index.js on main, only selects): league-wide, by player. See PAST_CONTRACT for what leaves.
  '/api/player-bundle': { fields: { L: LEAGUE, pid: PLAYER }, need: ['pid'], keep: pastContracts },
  // Whether cuts are open (worker/src/cut_window.js). Public, and only its state and wording leave here.
  '/api/cut-window': { fields: { L: LEAGUE }, need: [], keep: cutWindow },
  // A tagged player's limits (worker/src/tag_lock.js). It waits for a league server release; until then the answer is 404 and the page says so.
  '/api/tag-locks': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], keep: tagLocks },
  '/api/hot-cold': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'] },
  // NFL scores, one game, depth charts and news (worker/src/nfl_scoreboard.js, nfl_research.js, nfl_reported.js): public pages, read and passed on. No table is touched.
  '/api/nfl-scoreboard': { fields: { season: SEASON, week: WEEK, type: is(/^[23]$/) }, need: ['season', 'week'] },
  '/api/nfl-game': { fields: { season: SEASON, event: is(/^\d{6,12}$/) }, need: ['event'] },
  '/api/nfl-depth': { fields: { season: SEASON, team: NFL }, need: ['season', 'team'] },
  '/api/nfl-news': { fields: { season: SEASON, team: NFL }, need: ['season'] },
  '/api/nfl-reported': { fields: { season: SEASON, part: is(/^(?:social|teams)$/) }, need: ['season', 'part'] },
  // MFL's scoring rules, and MFL's own list of how one player scored in one week (scoring_rules.js; the detailed report, read and passed on).
  '/api/scoring-rules': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'] },
  '/api/mfl-detailed': { fields: { L: LEAGUE, YEAR: SEASON, P: PLAYER, W: WEEK }, need: ['YEAR', 'P', 'W'] },
  // Points allowed by position, one team's detail, and the schedule ahead (fpa_engine.js; only selects).
  '/api/fantasy-points-against': { fields: { L: LEAGUE, YEAR: SEASON, pos: GROUPS, week_min: WEEK, week_max: WEEK }, need: ['YEAR'] },
  '/api/fpa-detail': { fields: { L: LEAGUE, YEAR: SEASON, team: NFL, pos: GROUPS, week_min: WEEK, week_max: WEEK }, need: ['YEAR', 'team', 'pos'] },
  '/api/fantasy-sos': { fields: { L: LEAGUE, season: SEASON, v: is(/^2$/) }, need: ['season', 'v'] },
  // What each team wrote beside a player on its trade block: league-wide, as today's Trade War Room shows it. Only selects.
  '/api/trade-bait-notes': { fields: { L: LEAGUE, year: SEASON, franchiseId: TEAM }, need: ['year'] },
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
  // The next five (worker/src/desktop_reads_more.js) wait for a league server release; until then it answers 404 and the page says so.
  '/api/read/contract-log': { fields: { L: LEAGUE, YEAR: SEASON_OR_NEXT }, need: ['YEAR'], personal: true, turns: true },   // turns: the next season's too, only once the league server says it is open
  '/api/read/three-team': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },   // "notes": what the three teams wrote to each other
  '/api/read/lineup-rulings': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
  '/api/read/taxi-callups': { fields: { L: LEAGUE, YEAR: SEASON }, need: ['YEAR'], personal: true },
  '/api/read/past-contracts': { fields: { L: LEAGUE, YEAR: SEASON, player_id: PLAYER }, need: ['YEAR', 'player_id'], personal: true },
};
// The owner's own saved items (worker/src/owner_store.js). Not offered at all while the switch above is off.
const ITEM = is(/^[A-Za-z0-9_-]{1,40}$/), KIND = is(/^(?:plan|scenario|check|watchlist|columns|settings)$/), PLAN_SEASON = is(/^20\d\d$/);
const SAVED = {
  '/api/read/saved': { fields: { L: LEAGUE, YEAR: SEASON, kind: KIND, for_season: PLAN_SEASON, id: ITEM, of: ITEM, data: ONE }, need: ['YEAR'], personal: true },
  '/api/saved/save': { fields: { L: LEAGUE }, need: ['L'], personal: true, takes: ['kind', 'for_season', 'id', 'of', 'name', 'base_version', 'data'] },
  '/api/saved/remove': { fields: { L: LEAGUE }, need: ['L'], personal: true, takes: ['kind', 'for_season', 'id', 'of', 'base_version', 'everything', 'confirm'] },
};
const routeFor = (path) => (Object.hasOwn(ROUTES, path) ? ROUTES[path] : SAVED_ITEMS_ENABLED === true && Object.hasOwn(SAVED, path) ? SAVED[path] : null);
// Left out on purpose: every route where asking is not purely reading, and every /admin route. Each is refused like any other unlisted path.
// The reasons, route by route, are in the project's private notes.

const PEOPLE = /^(?:owner_?name|user_?name|real_?name|e_?mail|email_?address|(?:cell|home|work)?_?phone\w*|cell|address|city|zip|comments?|password|cookie|api_?key|mfl_user_id|discord\w*)$/i;
// "state" is part of an owner's postal address in the league export only; elsewhere it says how something stands (an open or closed trade deadline)
// an offer's own note is under "comment", and only that one name is kept, on that one route
const withoutPeople = (postal, notes) => (key, value) => ((PEOPLE.test(key) && !(notes && key === 'comment')) || (postal && /^state$/i.test(key)) ? undefined : value);

function answer(status, body, refused, more) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
  if (refused) headers[REFUSED_HEADER] = refused;
  if (more) Object.assign(headers, more);
  if (status === 405) headers.allow = 'GET';
  return new Response(body, { status, headers });
}
const refuse = (status, why) => answer(status, JSON.stringify({ ok: false, relay: why }), why);

/** What may be asked, or why not. Pure: no request is made here. */
function decide(request) {
  let url; try { url = new URL(request.url); } catch { return { status: 403, why: 'address' }; }
  const signing = Object.hasOwn(SIGN_IN_AT, url.pathname) ? SIGN_IN_AT[url.pathname] : null;
  const saving = !signing && request.method === 'POST' && SAVED_ITEMS_ENABLED === true;
  if (signing ? !Object.hasOwn(signing, request.method) : request.method !== 'GET' && !saving) return { status: 405, why: 'read_only' };
  if (url.username || url.password) return { status: 403, why: 'address' };
  // only this site's own page: a browser says where a request came from
  const from = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  if ((from !== null && from !== 'same-origin') || (origin !== null && origin !== url.origin)) return { status: 403, why: 'other_site' };
  if ((saving || request.method === 'POST') && origin === null) return { status: 403, why: 'other_site' };   // a browser always names the page's site when it sends a body
  if (signing) return url.search ? { status: 403, why: 'field_not_allowed' } : { signing: signing[request.method] };
  if (!url.pathname.startsWith(`${PREFIX}/`)) return { status: 403, why: 'not_offered' };
  const path = url.pathname.slice(PREFIX.length);
  if (path === REVIEW_AT || path === NAMES_AT) {
    if (request.method !== 'GET') return { status: 405, why: 'read_only' };
    if (url.search) return { status: 403, why: 'field_not_allowed' };
    const asking = request.headers.get(VIEWER_HEADER); return asking ? { [path === NAMES_AT ? 'names' : 'review']: true, viewer: asking } : { status: 401, why: 'signed_out' };
  }
  if (Object.hasOwn(CENTER_AT, path)) {
    if (request.method !== 'GET') return { status: 405, why: 'read_only' };
    const center = CENTER_AT[path], given = [...url.searchParams], asking = request.headers.get(VIEWER_HEADER);
    if (center === 'issue' ? given.length !== 1 || given[0][0] !== 'id' || !ISSUE(given[0][1]) : given.length) return { status: 403, why: 'field_not_allowed' };
    if (center === 'issues') return asking === null ? { center } : { status: 403, why: 'sign_in_not_wanted' };
    return asking ? { center, id: given[0]?.[1], viewer: asking } : { status: 401, why: 'signed_out' };
  }
  const route = routeFor(path);
  if (saving && !route?.takes) return { status: 405, why: 'read_only' };
  if (!route || (route.takes && !saving)) return { status: 403, why: 'not_offered' };

  const given = [...url.searchParams]; const names = given.map(([k]) => k);
  if (names.some((k) => k.trim().toUpperCase() === 'MFL_USER_ID')) return { status: 400, why: 'sign_in_in_address' };
  if (new Set(names).size !== names.length) return { status: 403, why: 'field_repeated' };
  let fields = route.fields, nextSeason = route.turns === true && url.searchParams.get('YEAR') === NEXT_SEASON;
  if (route.exports) {
    const type = url.searchParams.get('TYPE');
    const later = url.searchParams.get('YEAR') === NEXT_SEASON && NEXT_EXPORTS.has(type);
    if (type === null || (!later && !Object.hasOwn(EXPORTS, type))) return { status: 403, why: 'not_offered' };
    fields = later ? { ...route.fields, YEAR: (v) => v === NEXT_SEASON, TYPE: (v) => v === type } : { ...route.fields, TYPE: (v) => v === type, ...EXPORTS[type] };
    nextSeason = later;
  }
  for (const [k, v] of given) if (!Object.hasOwn(fields, k) || !fields[k](v)) return { status: 403, why: 'field_not_allowed' };
  if ((route.need || []).some((k) => !names.includes(k))) return { status: 403, why: 'field_missing' };

  const viewer = request.headers.get(VIEWER_HEADER);
  if (!route.personal) return viewer === null ? { path, given, keep: route.keep, ...(nextSeason ? { nextSeason } : {}) } : { status: 403, why: 'sign_in_not_wanted' };
  if (!viewer) return { status: 401, why: 'signed_out' };
  return { path, given, viewer, notes: route.notes === true, takes: route.takes, ...(nextSeason ? { nextSeason } : {}) };
}

async function readLimited(res, most = MAX_BYTES) {
  const declared = Number(res.headers.get('content-length'));
  if (declared > most) return null;
  if (!res.body) return '';
  const reader = res.body.getReader(); const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > most) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

/** What an owner saves, read and written out again: a plain JSON object with only the fields that address takes. -> { text } or why not. */
async function savedBody(request, takes) {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') ?? '')) return { status: 415, why: 'not_json' };
  const text = await readLimited(request, SAVED_MOST).catch(() => '');
  if (text === null) return { status: 413, why: 'too_large' };
  let body; try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { status: 400, why: 'unreadable' };
  if (Object.entries(body).some(([k, v]) => !takes.includes(k) || (v !== null && typeof v === 'object'))) return { status: 403, why: 'field_not_allowed' };
  return { text: JSON.stringify(body) };
}

const PASSED = new Set([200, 400, 401, 403, 404, 409, 429, 503]);

const teamIn = (body) => { const v = body && typeof body === 'object' ? body.franchise_id : null; return v === null || v === undefined || v === '' ? '' : String(v).padStart(4, '0'); };

/**
 * The commissioner's review, for the commissioner alone. The sign-in this server holds has to be for the commissioner's team, and the league server has to say,
 * now, that this sign-in is the commissioner. Anything less than a clear yes is no, and a no says nothing about what is here.
 */
async function review(owner) {
  if (owner.fid !== COMMISSIONER_TEAM) return refuse(403, 'not_commissioner');
  const to = new URL('/api/me', LEAGUE_SERVER); to.searchParams.set('L', LEAGUE_ID); to.searchParams.set('MFL_USER_ID', owner.mflId);
  let status; let said;
  try {
    const res = await fetch(to.href, { method: 'GET', headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status; said = JSON.parse(await readLimited(res));
  } catch { return refuse(503, 'commissioner_unknown'); }
  if (status === 401) await SIGN_IN.doubt(owner);
  if (status !== 200 && status !== 401 && status !== 403) return refuse(503, 'commissioner_unknown');
  if (status !== 200 || said?.configured !== true || said.is_commish !== true || said.franchise_id !== COMMISSIONER_TEAM) return refuse(403, 'not_commissioner');
  return CONTRACT_REVIEW === null ? refuse(404, 'not_in_this_build') : answer(200, CONTRACT_REVIEW);
}

/** One public file of UPS Center: its answer, or null. */
async function fromCenter(name, accept) {
  const res = await fetch(CENTER + name, { method: 'GET', headers: { accept }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  return res.status === 200 ? res : null;
}
/** The published issues in the league's list, and nothing about any other. null when the list can't be trusted to say which those are. */
function publishedIn(list) {
  if (list?.schema !== 1 || !Array.isArray(list.articles) || list.articles.some((a) => !a || typeof a.status !== 'string')) return null;
  const rows = list.articles.filter((a) => a.status === 'live' && ISSUE(String(a.id)) && new RegExp(`^articles/20\\d\\d/${a.id}\\.html$`).test(a.path));
  return rows.length ? rows : null;
}
async function center({ center: what, id }) {
  let list; let rows;
  try {
    const res = await fromCenter('index.json', 'application/json'); if (!res) return refuse(502, 'center_error');
    list = JSON.parse(await readLimited(res)); rows = publishedIn(list);
  } catch { return refuse(504, 'no_answer'); }
  if (!rows) return refuse(502, 'incomplete');
  // the list on its own carries no title and no words, because those name owners
  if (what === 'issues') return answer(200, JSON.stringify({ ok: true, issues: rows.map((a) => ({ ...plainOnly(a, ['id', 'season', 'week', 'publishedAt', 'updatedAt', 'readMinutes', 'contentHash']), sections: Array.isArray(a.sections) ? a.sections.length : 0 })) }));
  try {
    if (what === 'picture') {
      const name = String(list.heroImage ?? ''), kind = /^images\/[a-z0-9_]{1,60}\.(jpg|png|webp)$/.exec(name)?.[1]; if (!kind) return refuse(404, 'no_picture');
      const res = await fromCenter(name, 'image/*'), bytes = res && Number(res.headers.get('content-length') ?? 0) <= PICTURE_MOST ? new Uint8Array(await res.arrayBuffer()) : null; if (!bytes?.length || bytes.length > PICTURE_MOST) return refuse(502, 'center_error');
      let raw = ''; for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return answer(200, JSON.stringify({ ok: true, picture: `data:image/${kind === 'jpg' ? 'jpeg' : kind};base64,${btoa(raw)}` }));
    }
    const row = rows.find((a) => a.id === id); if (!row) return refuse(404, 'not_published');
    const res = await fromCenter(row.path, 'text/html'), html = res && await readLimited(res); if (!html) return refuse(502, 'center_error');
    return answer(200, JSON.stringify({ ok: true, entry: plainOnly(row, ['id', 'title', 'kicker', 'dek', 'publishedAt', 'updatedAt', 'contentHash']), html: html.replace(/"data:[^"]*"/g, '"data:"') }));   // pictures packed into the page stay behind
  } catch { return refuse(504, 'no_answer'); }
}

let opened = { at: 0, yes: false };
/** Does the league server say, now, that the next season is open? Anything but a clear yes is no. */
async function nextIsOpen() {
  if (opened.at && Date.now() - opened.at < (opened.yes ? OPEN_KEPT_MS : CLOSED_KEPT_MS)) return opened.yes;
  let yes = false;
  try {
    const to = new URL('/api/active-season', LEAGUE_SERVER); to.searchParams.set('L', LEAGUE_ID);
    const res = await fetch(to.href, { method: 'GET', headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    yes = res.status === 200 && activeSeason(JSON.parse(await readLimited(res)))?.season === Number(NEXT_SEASON);
  } catch { yes = false; }
  opened = { at: Date.now(), yes }; return yes;
}

async function relay(request, env) {
  try {
    const d = decide(request);
    if (d.status) return refuse(d.status, d.why);
    if (d.signing) { const r = await SIGN_IN[d.signing](request, env); return answer(r.status, JSON.stringify(r.body), null, r.set ? { 'set-cookie': r.set } : null); }
    const owner = d.viewer ? await SIGN_IN.owner(request, env, d.viewer) : null;
    if (owner?.unknown) return refuse(503, 'sign_in_unknown');
    if (owner?.out) return refuse(401, 'signed_out');
    if (d.names) return owner?.mflId && TEAM(owner.fid) ? (OWNER_NAMES === null ? refuse(404, 'not_in_this_build') : answer(200, OWNER_NAMES)) : refuse(401, 'signed_out');
    if (d.center) return d.center === 'issues' || (owner?.fid && owner.mflId) ? await center(d) : refuse(401, 'signed_out');
    if (d.review) return owner?.fid && owner.mflId ? await review(owner) : refuse(401, 'signed_out');
    if (d.nextSeason && !(await nextIsOpen())) return refuse(403, 'season_not_open');
    if (owner) d.signIn = owner.mflId;
    const saved = d.takes ? await savedBody(request, d.takes) : null;
    if (saved?.status) return refuse(saved.status, saved.why);
    const to = new URL(d.path, LEAGUE_SERVER);
    for (const [k, v] of d.given) to.searchParams.set(k, v);
    to.searchParams.set('L', LEAGUE_ID);
    if (d.signIn) to.searchParams.set('MFL_USER_ID', d.signIn);   // where the league server takes it from the phone app
    let res; let text;
    try {
      // a new request with only this header: nothing the browser sent (cookies, access tokens, addresses) goes along
      const asked = saved ? { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: saved.text } : { method: 'GET', headers: { accept: 'application/json' } };
      res = await fetch(to.href, { ...asked, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) return refuse(502, 'redirected');
      if (!PASSED.has(res.status) && !(saved && res.status === 413)) return refuse(502, 'league_error');
      text = await readLimited(res);
    } catch { return refuse(504, 'no_answer'); }
    if (text === null) return refuse(502, 'too_large');
    if (owner && res.status === 401) await SIGN_IN.doubt(owner);
    if (d.keep) {
      let kept; try { kept = res.status === 200 ? d.keep(JSON.parse(text), new URLSearchParams(d.given)) : { ok: false }; } catch { return refuse(502, 'unreadable'); }
      return kept ? answer(res.status, JSON.stringify(kept)) : refuse(502, 'incomplete');
    }
    let body; let team;
    try { const read = JSON.parse(text, withoutPeople(new URLSearchParams(d.given).get('TYPE') === 'league', d.notes)); team = teamIn(read); body = JSON.stringify(read); } catch { return refuse(502, 'unreadable'); }
    if (body === undefined) return refuse(502, 'unreadable');
    if (owner && team && team !== owner.fid) return refuse(502, 'other_team');   // an answer about somebody else's team never reaches this owner's page
    if (d.signIn && [d.signIn, encodeURIComponent(d.signIn)].some((v) => text.includes(v) || body.includes(JSON.stringify(v).slice(1, -1)))) return refuse(502, 'withheld');
    return answer(res.status, body);
  } catch { return refuse(500, 'failed'); }
}

export default { fetch: relay };

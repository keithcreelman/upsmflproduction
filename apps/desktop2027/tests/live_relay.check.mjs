// The private site's read-only relay, against made-up league answers. Every upstream request goes to a stand-in in this file; none leaves it.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './lib/files.mjs';
import relayModule, * as everything from '../hosted-live/read_relay.js';
import { LIVE_CONFIG } from '../src/live/config.js';
import { createConnect } from '../src/live/connect.js';
import { createPhone } from '../src/live/phone.js';
import { signedIn, OWNER, SECOND } from './lib/sign_in_world.mjs';
import { ANSWERED, DESK, ONE_PLAYER } from './lib/desktop_answers.mjs';

const SERVER = /^const LEAGUE_SERVER = '([^']+)';$/m.exec(fs.readFileSync(path.join(APP, 'hosted-live/read_relay.js'), 'utf8'))[1]; const SITE = 'https://private.example'; const SECRET = 'made+up/value==';
const { env: ENV, held: [HELD, THEIRS] } = await signedIn(relayModule, [{ ...OWNER, fid: '0001' }, SECOND], SITE);   // one owner, signed in once with a made-up MFL; its ID there is SECRET
const real = { ask: globalThis.fetch, log: {} }; let asked = []; let next; const spoken = [];
const json = (body, init = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
beforeEach(() => {
  asked = []; next = () => json({ ok: true }); spoken.length = 0;
  globalThis.fetch = async (url, init) => { asked.push({ url: new URL(url), init }); return next(url, init); };
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) { real.log[k] = console[k]; console[k] = (...a) => spoken.push(a.join(' ')); }
});
afterEach(() => { globalThis.fetch = real.ask; Object.assign(console, real.log); });
const call = (at, init = {}) => relayModule.fetch(new Request(`${SITE}${at}`, init), ENV);
const refused = async (at, init, status, why) => { const n = asked.length; const r = await call(at, init); assert.equal(r.status, status, `${init?.method || 'GET'} ${at}: ${r.status}`); if (why) assert.equal(r.headers.get('x-relay-refused'), why, at); assert.equal(asked.length, n, `${at} reached the league server`); return r; };

const READS = ['/api/current-lineup-week?YEAR=2026', '/api/lineup-matchups?YEAR=2026&W=15', '/api/player-status?season=2026&L=74598', '/api/league-events?season=2026&from=all', '/api/standings?year=2026', '/api/franchise-assets?L=74598&YEAR=2026&fid=0001', '/api/player-weekly-box?season=2026&mfl_id=12345&L=74598', '/api/hot-cold?YEAR=2026', '/api/player-seasons?mfl_id=12345&L=74598', '/api/position-season-stats?season=2026&through=14&group=WR',
  '/api/nfl-scoreboard?season=2026&week=15&type=2', '/api/nfl-game?season=2026&event=401873124', '/api/nfl-depth?season=2026&team=ALL', '/api/nfl-news?season=2026', '/api/nfl-news?season=2026&team=DEN', '/api/nfl-reported?season=2026&part=teams', '/api/scoring-rules?L=74598&YEAR=2026', '/api/mfl-detailed?L=74598&YEAR=2026&P=13130&W=14', '/api/fantasy-points-against?L=74598&YEAR=2026&week_min=1&week_max=15', '/api/fpa-detail?L=74598&YEAR=2026&team=DEN&pos=WR', '/api/fantasy-sos?L=74598&season=2026&v=2', '/api/trade-bait-notes?L=74598&year=2026&franchiseId=0001'];
const TYPES = ['league', 'rosters', 'salaryAdjustments', 'players', 'weeklyResults', 'playerScores', 'projectedScores', 'liveScoring', 'schedule', 'nflSchedule', 'nflByeWeeks', 'leagueStandings', 'playoffBrackets', 'playoffBracket', 'transactions', 'futureDraftPicks', 'freeAgents', 'tradeBait'];
const OWN = DESK.map((p) => `${p}?L=74598&YEAR=2026${ONE_PLAYER.includes(p) ? '&player_id=15000' : ''}`);   // the owner's own answers
const WRITES = ['/api/submit-lineup', '/roster-workbench/action', '/api/trades/proposals', '/api/trades/proposals/action', '/api/trades/compliance-preview', '/api/trades/3way', '/api/trades/3way/cancel', '/api/trades/3way/recheck', '/api/trades/3way/respond', '/api/waivers/bbid-plan', '/api/waivers/fcfs', '/commish-contract-update', '/offer-mym', '/api/contracts/extension', '/api/contracts/mym', '/api/saved/save', '/api/saved/remove'];
const LEFT_OUT = ['/api/read/saved', '/roster-workbench', '/api/cap-penalty/preview', '/api/waivers/availability', '/api/waivers/state', '/api/cap-adjustments/next-season', '/api/contracts/extension-options', '/api/contracts/extension-status', '/api/contracts/mym-options', '/api/contracts/mym-status', '/api/contracts/usage', '/admin/contract-submissions', '/admin/import-rosters', '/', '/api', '/api/mfl-import', '/api/trade-bait', '/api/player-news', '/api/report'];

test('the relay offers one thing, a request handler, and names two places it can reach', () => {
  assert.deepEqual(Object.keys(everything), ['default']); assert.deepEqual(Object.keys(relayModule), ['fetch']);
  const text = fs.readFileSync(path.join(APP, 'hosted-live/read_relay.js'), 'utf8');
  assert.doesNotMatch(text, /console\.|caches|PUT|DELETE|PATCH|localStorage/); assert.deepEqual(text.match(/^\s*import\b.*$/gm), ["import { createSignIn } from './sign_in_server.js';"]);
  // the one POST to the league server in this file waits behind a switch that is written off, and nothing else in the file can set it (tests/saved_door.check.mjs turns it on in a copy)
  assert.equal(text.match(/SAVED_ITEMS_ENABLED = /g).length, 1); assert.match(text, /^const SAVED_ITEMS_ENABLED = false;$/m); assert.equal(text.match(/'POST'/g).length, 3); assert.match(text, /request\.method === 'POST' && SAVED_ITEMS_ENABLED === true;/);
  assert.equal(new URL(SERVER).origin, SERVER); assert.ok(!('workerBase' in LIVE_CONFIG), 'the page never learns the league server’s address'); assert.deepEqual([...new Set(text.match(/https?:\/\/[^'"`\s]+/g))], [SERVER, 'https://keithcreelman.github.io/upsmflproduction/wire/'], 'the league server, and UPS Center’s public pages (tests/center_live.check.mjs)');
});
test('every listed read goes to the one league server, league and season, as a plain GET', async () => {
  for (const at of [...READS, ...TYPES.map((t) => `/api/mfl-export?TYPE=${t}&L=74598&YEAR=2026&JSON=1`)]) {
    asked = []; const r = await call(`/live${at}`); assert.equal(r.status, 200, at); assert.equal(asked.length, 1); const { url, init } = asked[0];
    assert.equal(url.origin, SERVER); assert.equal(url.pathname, at.split('?')[0]); assert.equal(url.searchParams.get('L'), '74598'); assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.body, undefined); assert.deepEqual(Object.keys(init.headers), ['accept']);
    assert.match(r.headers.get('cache-control'), /no-store/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.match(r.headers.get('content-type'), /application\/json/);
  }
});
test('the season the league has open: only its number comes back, and an answer that can’t be trusted is no answer', async () => {
  next = () => json({ ok: true, season: '2027', source: 'x', checked: ['y'] }); assert.deepEqual(await (await call('/live/api/active-season?L=74598')).json(), { ok: true, season: 2027 }); assert.equal(asked[0].url.search, '?L=74598');
  for (const bad of [{ ok: false, season: '2027' }, { ok: true }, { ok: true, season: 'next' }]) { next = () => json(bad); const r = await call('/live/api/active-season'); assert.ok(r.status !== 200 || (await r.json())?.season === undefined, JSON.stringify(bad)); }
  for (const at of ['/live/api/active-season?L=25625', '/live/api/active-season?YEAR=2027', '/live/api/active-season?force=1']) await refused(at, {}, 403, 'field_not_allowed');
});
test('next season’s lists: five of them, with no other field, and only while the league server says that season is open', async () => {
  let made = 0; const LISTS = ['league', 'rosters', 'players', 'salaryAdjustments', 'transactions'], at = (type, more = '') => `/live/api/mfl-export?TYPE=${type}&L=74598&YEAR=2027&JSON=1${more}`;
  const relay = async (answer) => { const { default: own } = await import(`../hosted-live/read_relay.js?turn=${++made}`); next = (url) => (new URL(url).pathname === '/api/active-season' ? answer() : json({ ok: true })); return (path) => own.fetch(new Request(`${SITE}${path}`), ENV); };
  const open = await relay(() => json({ ok: true, season: '2027' })); asked = [];
  for (const type of LISTS) assert.equal((await open(at(type))).status, 200, type);
  assert.equal(asked.filter((a) => a.url.pathname === '/api/active-season').length, 1, 'asked once, then remembered'); const lists = asked.filter((a) => a.url.pathname === '/api/mfl-export');
  assert.deepEqual(lists.map((a) => [a.url.searchParams.get('TYPE'), a.url.searchParams.get('YEAR'), a.init.method]), LISTS.map((t) => [t, '2027', 'GET'])); for (const a of asked) assert.deepEqual(Object.keys(a.init.headers), ['accept']);
  // open or not: no other list, season or field
  for (const type of TYPES.filter((t) => !LISTS.includes(t))) await refused(at(type), {}, 403, 'field_not_allowed'); for (const more of ['&W=1', '&FRANCHISE=0001', '&P=100']) await refused(at('rosters', more), {}, 403, 'field_not_allowed');
  for (const year of ['2028', '2025', '2027 ', '']) await refused(`/live/api/mfl-export?TYPE=rosters&YEAR=${encodeURIComponent(year)}`, {}, 403, 'field_not_allowed');
  // not open, not proven, or the server can't be reached: refused, and MFL's lists are never asked for
  for (const answer of [() => json({ ok: true, season: '2026' }), () => json({ ok: false, error: 'season_unresolved' }, { status: 503 }), () => json({ ok: true, season: '2028' }), () => new Response('<html>'), () => { throw new Error('down'); }]) {
    const shut = await relay(answer); asked = []; for (const type of LISTS) { const r = await shut(at(type)); assert.equal(r.status, 403); assert.equal(r.headers.get('x-relay-refused'), 'season_not_open'); }
    assert.ok(asked.every((a) => a.url.pathname === '/api/active-season'));
  }
});
test('every send the phone app has is refused, however it is asked, before the league server hears of it', async () => {
  const source = fs.readFileSync(path.join(APP, 'src/live/phone/submit.js'), 'utf8'); const posts = [...source.matchAll(/\bpost\(cfg, "([^"]+)"/g)].map((m) => m[1]); assert.equal(posts.length, 11); for (const p of posts) assert.ok(WRITES.includes(p), `${p} isn’t in this test's list`);
  for (const at of WRITES) for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']) for (const headers of [{}, HELD]) {
    const body = ['GET', 'HEAD'].includes(method) ? undefined : '{"L":"74598"}';
    await refused(`/live${at}?L=74598&YEAR=2026`, { method, headers, body }, method === 'GET' ? 403 : 405, method === 'GET' ? 'not_offered' : 'read_only');
  }
  for (const at of [...READS, ...OWN]) for (const method of ['POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS']) await refused(`/live${at}`, { method, body: method === 'HEAD' || method === 'OPTIONS' ? undefined : '{}' }, 405, 'read_only');
  // a header asking for another method changes nothing: the league server still gets a plain GET without it
  await call(`/live${READS[0]}`, { headers: { 'x-http-method-override': 'POST' } }); assert.equal(asked.length, 1); assert.equal(asked[0].init.method, 'GET'); assert.deepEqual(Object.keys(asked[0].init.headers), ['accept']);
});
test('reads left out for a side effect, and look-alike addresses, are refused', async () => {
  for (const at of LEFT_OUT) await refused(`/live${at}?L=74598`, {}, 403, 'not_offered');
  for (const at of ['/api/me', '/livex/api/me', '/live//api/standings?year=2026', '/live/api/standings/?year=2026', '/live/API/standings?year=2026', '/live/api%2Fstandings?year=2026', '/live/api/standings/../submit-lineup', '/live/https://other.example/', '/live/__proto__', '/live/constructor']) await refused(at, {}, 403, 'not_offered');
});
test('another league, season, type, field or a doubled field is refused', async () => {
  const x = '/live/api/mfl-export?YEAR=2026&JSON=1';
  for (const at of [`${x}&TYPE=league&L=25625`, '/live/api/mfl-export?TYPE=league&YEAR=2025', `${x}&TYPE=league&W=1`, `${x}&TYPE=weeklyResults&W=99`, `${x}&TYPE=rosters&FRANCHISE=0013`, `${x}&TYPE=league&APIKEY=x`, `${x}&TYPE=league&HOST=other.example`, `${x}&TYPE=rosters&TYPE=rosters`, `${x}&TYPE=league&L=74598&L=1`, '/live/api/franchise-assets?YEAR=2026', '/live/api/standings?year=2026&F=0001',
    '/live/api/nfl-scoreboard?season=2025&week=1', '/live/api/nfl-game?event=https://other.example', '/live/api/nfl-depth?season=2026', '/live/api/nfl-news?season=2026&team=..', '/live/api/nfl-reported?season=2026&part=all', '/live/api/mfl-detailed?YEAR=2026&P=13130', '/live/api/mfl-detailed?YEAR=2026&P=13130&W=14&L=25625', '/live/api/fantasy-points-against?YEAR=2026&NO_CACHE=1', '/live/api/fantasy-sos?season=2026', '/live/api/trade-bait-notes?year=2026&franchiseId=0013']) await refused(at, {}, 403);
  for (const type of ['import', 'salaries', 'myfranchise', 'pendingWaivers', 'messageBoard', 'LEAGUE', 'constructor', '__proto__', '']) await refused(`${x}&TYPE=${type}`, {}, 403, 'not_offered');
  await refused('/live/api/me?franchise_id=0001', { headers: HELD }, 403, 'field_not_allowed');
});
test('the sign-in: header only, own reads only, never in an answer, a log or anywhere it wasn’t wanted', async () => {
  const held = HELD;
  for (const at of ['/live/api/me?L=74598', '/live/api/waivers/pending?L=74598&YEAR=2026', ...OWN.map((x) => `/live${x}`)]) {
    asked = []; const r = await call(at, { headers: { ...held, cookie: `CF_Authorization=door; ${HELD.cookie}; other=1`, authorization: 'Bearer x', 'cf-access-jwt-assertion': 'door' } }); assert.equal(r.status, 200);
    assert.equal(asked[0].url.searchParams.get('MFL_USER_ID'), SECRET); assert.deepEqual(Object.keys(asked[0].init.headers), ['accept']); assert.match(r.headers.get('cache-control'), /private, no-store/);
    await refused(at, {}, 401, 'signed_out'); await refused(at, { headers: { cookie: HELD.cookie } }, 401, 'signed_out'); for (const viewer of [THEIRS['x-ups-viewer'], '%0d%0aX', 'a'.repeat(513), encodeURIComponent(SECRET)]) for (const cookie of [HELD.cookie, '']) await refused(at, { headers: { cookie, 'x-ups-viewer': viewer } }, 401, 'signed_out');
    for (const name of ['MFL_USER_ID', 'mfl_user_id']) { const said = await refused(`${at}&${name}=${encodeURIComponent(SECRET)}`, {}, 400, 'sign_in_in_address'); assert.doesNotMatch(await said.text(), /made/); }
  }
  for (const at of READS) await refused(`/live${at}`, { headers: held }, 403, 'sign_in_not_wanted');
  for (const echo of [{ you: SECRET }, { you: `x${encodeURIComponent(SECRET)}y` }]) { next = () => json(echo); const r = await call('/live/api/me?L=74598', { headers: held }); assert.equal(r.status, 502); assert.doesNotMatch(await r.text(), /made/); }
  next = () => { throw new Error(`failed at ${SECRET}`); }; const r = await call('/live/api/me?L=74598', { headers: held }); assert.equal(r.status, 504); assert.doesNotMatch(await r.text(), /made|failed at/); assert.deepEqual(spoken, []);
});
test('the owner answers: exactly thirteen addresses, and only the fields each one takes', async () => {
  const held = { headers: HELD }; assert.equal(new Set(DESK).size, 13);
  const listed = [...fs.readFileSync(path.join(APP, 'hosted-live/read_relay.js'), 'utf8').matchAll(/'(\/api\/read\/[^']+)'/g)].map((m) => m[1]); assert.deepEqual(listed.sort(), [...DESK, '/api/read/saved'].sort()); await refused('/live/api/read/saved?L=74598&YEAR=2026', held, 403, 'not_offered');   // written down, but not offered while its switch is off
  for (const at of OWN) {
    const has = /cut-prices|extension|mid-year|past-contracts/.test(at), bare = at.replace('&player_id=15000', ''); asked = [];
    if (has) { assert.equal((await call(`/live${bare}&player_id=15000`, held)).status, 200); assert.equal(asked[0].url.searchParams.get('player_id'), '15000'); for (const bad of ['x', '1,2', '12345678', '']) await refused(`/live${bare}&player_id=${bad}`, held, 403); } else await refused(`/live${bare}&player_id=15000`, held, 403, 'field_not_allowed');
    for (const extra of ['franchise_id=0001', 'fid=0001', 'F=0001', '_=1790000000000', 'W=3', 'JSON=1', 'comment=1']) await refused(`/live${at}&${extra}`, held, 403, 'field_not_allowed');
    for (const other of [at.replace('2026', '2025'), ...(/contract-log/.test(at) ? [] : [at.replace('2026', '2027')]), at.replace('74598', '25625'), at.replace('&YEAR=2026', ''), at.replace('?', '/?'), at.replace('?', '/x?'), at.replace('/api/read/', '/api/Read/')]) await refused(`/live${other}`, held, 403);
  }
  for (const p of ONE_PLAYER) await refused(`/live${p}?L=74598&YEAR=2026`, held, 403, 'field_missing'); for (const at of ['/api/read', '/api/read/', '/api/read/other', '/api/read/usage']) await refused(`/live${at}?L=74598&YEAR=2026`, held, 403, 'not_offered');
  next = () => json({ ok: false, error: 'not_found' }, { status: 404 }); const gone = await call(`/live${OWN[0]}`, held); assert.equal(gone.status, 404); assert.equal(gone.headers.get('x-relay-refused'), null, 'the league server’s own "not here" is not the relay’s refusal');
});
test('the contract record of the next season leaves only while the league server says that season is open', async () => {
  const at = '/live/api/read/contract-log?L=74598&YEAR=2027', held = { headers: HELD }; for (const other of ['2028', '2025']) await refused(at.replace('2027', other), held, 403, 'field_not_allowed'); assert.equal((await call(at)).status, 401);
  const relay = async (open) => { const { default: own } = await import(`../hosted-live/read_relay.js?log=${open}`); next = (url) => (new URL(url).pathname === '/api/active-season' ? json({ ok: true, season: open }) : json({ ok: true, season: '2027' })); asked = []; return own.fetch(new Request(`${SITE}${at}`, held), ENV); };
  const shut = await relay('2026'); assert.equal(shut.status, 403); assert.equal(shut.headers.get('x-relay-refused'), 'season_not_open'); assert.ok(asked.every((a) => a.url.pathname === '/api/active-season'));
  const open = await relay('2027'); assert.equal(open.status, 200); const last = asked.at(-1).url; assert.equal(last.pathname, '/api/read/contract-log'); assert.equal(last.searchParams.get('YEAR'), '2027'); assert.equal(last.searchParams.get('MFL_USER_ID'), SECRET);
});
test('a note written with a trade offer gets through on that one address, and nothing else about a person does', async () => {
  const held = { headers: HELD }, one = { trade_id: '1', comment: 'Deal?', comments: 'x', email: 'p@example.com', owner_name: 'Private Person', phone: '555' };
  for (const at of OWN) { next = () => json({ received: [one] }); assert.deepEqual(await (await call(`/live${at}`, held)).json(), { received: [/trade-offers/.test(at) ? { trade_id: '1', comment: 'Deal?' } : { trade_id: '1' }] }, at); }
  // what the three owners wrote on their own three-team trade is part of that answer; which part of an answer couldn't be read comes through too
  next = () => json({ trades: [{ id: 'a', notes: 'words', discord_ids: '1' }] }); assert.deepEqual(await (await call(`/live${OWN.find((x) => /three-team/.test(x))}`, held)).json(), { trades: [{ id: 'a', notes: 'words' }] });
  next = () => json(ANSWERED.contract_log_down.body, { status: 503 }); const down = await call(`/live${OWN.find((x) => /contract-log/.test(x))}`, held); assert.equal(down.status, 503); assert.deepEqual((await down.json()).unread, ['tags']);
  next = () => json({ comment: 'x', ok: true }); assert.deepEqual(await (await call(`/live${READS[4]}`)).json(), { ok: true });
});
// Who is under a tag's limits: public, and only that. The commissioner's own list and why the league is unsure stay behind; an answer that isn't whole is refused.
test('tag limits: only each player’s state leaves, with the reason when he is held, and anything else is refused, never read as no limits', async () => {
  const at = '/live/api/tag-locks?L=74598&YEAR=2026', ask = async (body, init) => { next = () => json(body, init); return call(at); };
  const whole = { ok: true, season: 2026, players: { 531: { state: 'locked', season: '2026', franchise_id: '0001', reason: 'He was tagged.', owner_name: 'Private Person' }, 7: { state: 'unclear', season: '2026', franchise_id: '0002', reason: 'The records for 2026 are missing one.' } }, tags_not_recorded: [{ player_id: '7' }] };
  const r = await ask(whole); assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, season: 2026, players: { 531: { state: 'locked', season: '2026', franchise_id: '0001', reason: 'He was tagged.' }, 7: { state: 'unclear', season: '2026', franchise_id: '0002' } } });
  assert.equal(asked.at(-1).url.pathname + asked.at(-1).url.search, '/api/tag-locks?L=74598&YEAR=2026');
  for (const bad of [{ ...whole, ok: false }, { ...whole, season: 2025 }, { ...whole, players: null }, { ...whole, players: [] }, { ...whole, players: { x: {} } }, { ...whole, players: { 7: null } }]) { const no = await ask(bad); assert.ok(no.status >= 400, JSON.stringify(bad)); assert.doesNotMatch(await no.text(), /players|Private/); }
  assert.equal((await ask({ ok: false }, { status: 503 })).status, 503); assert.equal((await ask({ ok: false }, { status: 404 })).status, 404, 'the league server doesn’t have it yet');
  await refused('/live/api/tag-locks?L=74598', {}, 403, 'field_missing'); await refused(at, { headers: HELD }, 403, 'sign_in_not_wanted');
});
// Contracts from earlier seasons: the league server's answer about one player is large and names people, so this door says what may leave it, not what may not.
const PAST = '/live/api/player-bundle?L=74598&pid=13130';
const bundle = (more = {}) => ({ player_id: '13130', enrichment_source: 'd1', contract_history: [{ season: 2024, franchise_id: '0002', team_name: 'A Team Name', salary: 7000, contract_year: 2, contract_length: 3, contract_status: 'Vet-Ext1', contract_info: 'CL 3| Ext: A Person', tcv: 1, aav: 2, extension_flag: 1 }],
  contracts: [{ owner: 'Private Person' }], contract_stints: [{ owner_nickname: 'Private Person' }], trade_history: [{ note: 'private words' }], profile: { x: 1 }, current_roster: { contract_info: 'Ext: A Person' }, live_roster_error: 'stack at line 9', ...more });
test('contracts from earlier seasons: one player, public, and only the named parts of the answer', async () => {
  next = () => json(bundle()); const r = await call(PAST); assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { player_id: '13130', contract_history: [{ season: 2024, franchise_id: '0002', salary: 7000, contract_year: 2, contract_length: 3, contract_status: 'Vet-Ext1' }] });
  assert.equal(asked.length, 1); assert.equal(asked[0].init.method, 'GET'); assert.deepEqual([...asked[0].url.searchParams].sort(), [['L', '74598'], ['pid', '13130']]); assert.deepEqual(Object.keys(asked[0].init.headers), ['accept']);
  next = () => json(bundle({ contract_history: [] })); assert.deepEqual(await (await call(PAST)).json(), { player_id: '13130', contract_history: [] }, 'none on record');
  // a value that isn't a plain word or number is left out, never passed inside a named field
  next = () => json(bundle({ contract_history: [{ season: 2023, salary: { owner: 'Private Person' }, contract_status: ['Private Person'], franchise_id: null }] })); assert.deepEqual((await (await call(PAST)).json()).contract_history, [{ season: 2023, franchise_id: null }]);
});
test('contracts from earlier seasons: any other question is refused', async () => {
  for (const extra of ['season=2025', 'YEAR=2026', 'YEAR=2025', 'franchise_id=0001', 'fid=0001', '_=1790000000000', 'NO_CACHE=1', 'pid=13131']) await refused(`${PAST}&${extra}`, {}, 403);
  for (const pid of ['', 'x', '1,2', '12345678', '13130%20', '../1']) await refused(`/live/api/player-bundle?L=74598&pid=${pid}`, {}, 403, 'field_not_allowed');
  await refused('/live/api/player-bundle?L=74598', {}, 403, 'field_missing'); await refused('/live/api/player-bundle?L=25625&pid=13130', {}, 403, 'field_not_allowed');
  await refused(PAST, { headers: HELD }, 403, 'sign_in_not_wanted');
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) await refused(PAST, { method, body: ['HEAD', 'OPTIONS'].includes(method) ? undefined : '{}' }, 405, 'read_only');
});
test('contracts from earlier seasons: an answer the league server couldn’t finish, about someone else, or too large is never "none"', async () => {
  for (const [body, why] of [[bundle({ contract_history: [], d1_error: 'no such column at line 9' }), 'incomplete'], [bundle({ d1_error: 'x' }), 'incomplete'], [bundle({ player_id: '999' }), 'incomplete'], [bundle({ contract_history: undefined }), 'incomplete'], [bundle({ contract_history: [null] }), 'incomplete'], [[], 'incomplete'], [null, 'incomplete']]) {
    next = () => json(body); const r = await call(PAST); assert.equal(r.status, 502); assert.equal(r.headers.get('x-relay-refused'), why); assert.deepEqual(await r.json(), { ok: false, relay: why });
  }
  next = () => json(bundle({ pad: 'x'.repeat(9 * 1024 * 1024) })); assert.equal((await call(PAST)).headers.get('x-relay-refused'), 'too_large');
  // its own errors come through as a status and nothing else
  next = () => json({ error: 'stack at line 9' }, { status: 404 }); const gone = await call(PAST); assert.equal(gone.status, 404); assert.deepEqual(await gone.json(), { ok: false }); assert.deepEqual(spoken, []);
});
test('another site’s page cannot use it', async () => {
  for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'none' }, { origin: 'https://other.example' }, { origin: 'null' }]) await refused(`/live${READS[4]}`, { headers }, 403, 'other_site');
  assert.equal((await call(`/live${READS[4]}`, { headers: { 'sec-fetch-site': 'same-origin' } })).status, 200); assert.equal((await call(`/live${READS[4]}`)).headers.get('access-control-allow-origin'), null);
});
test('a redirect, a fault, a page of HTML, too much, or no answer never passes for data', async () => {
  const at = `/live${READS[4]}`;
  for (const [answer, status] of [[() => new Response(null, { status: 302, headers: { location: 'https://other.example/' } }), 502], [() => json({ error: 'stack' }, { status: 500 }), 502], [() => new Response('<html>sign in</html>'), 502], [() => new Response('x', { headers: { 'content-length': '99999999' } }), 502], [() => new Response(new Uint8Array(9 * 1024 * 1024)), 502], [() => { throw new Error('down'); }, 504]]) {
    asked = []; next = answer; const r = await call(at); assert.equal(r.status, status); assert.equal(asked.length, 1); assert.deepEqual(Object.keys(await r.json()).sort(), ['ok', 'relay']);
  }
});
test('cookies and people’s details are taken out of an answer; league data is left as it was', async () => {
  next = () => json({ league: { name: 'UPS', franchise: [{ id: '0001', name: 'Alpha', owner_name: 'Private Person', email: 'p@example.com', cell: '555', address: '1 Road', city: 'Town', state: 'ZZ', zip: '1', comments: 'hi' }], blank: null, zero: 0 } }, { headers: { 'set-cookie': 'a=b', 'content-type': 'application/json' } });
  const r = await call('/live/api/mfl-export?TYPE=league&YEAR=2026'); assert.equal(r.headers.get('set-cookie'), null); assert.deepEqual(await r.json(), { league: { name: 'UPS', franchise: [{ id: '0001', name: 'Alpha' }], blank: null, zero: 0 } });
  next = () => json({ trade_lock: { state: 'closed' } }); assert.deepEqual(await (await call('/live/api/league-events?season=2026')).json(), { trade_lock: { state: 'closed' } });   // not an address
});
test('page to relay, end to end: a read arrives, and the phone’s own sends reach nothing', async () => {
  const connect = createConnect({ server: SITE, ask: (at, init) => call(at, { method: init.method, headers: { ...init.headers, cookie: HELD.cookie } }) });
  const kept = new Map(); const env = { location: { href: `${SITE}/` }, history: { replaceState() {} }, crypto: globalThis.crypto, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem() {}, removeItem() {} } };
  const phone = createPhone({ env, config: { ...LIVE_CONFIG, workerBase: SITE }, connect, who: () => HELD['x-ups-viewer'] }); next = (u) => json(new URL(u).pathname === '/api/me' ? { configured: true, franchise_id: '0001' } : { ok: true });
  const me = await phone.U.submit.whoami(phone.cfg); assert.equal(asked.length, 1); assert.ok(JSON.stringify(me).includes('0001'));
  asked = []; assert.equal((await phone.U.submit.lineup(phone.cfg, '0001', 15, ['1'])).state, 'refused'); await assert.rejects(connect(`${SITE}/api/submit-lineup`, { method: 'POST', body: '{}' })); assert.equal(asked.length, 0);
});

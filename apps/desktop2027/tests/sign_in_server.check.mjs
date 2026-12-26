// Signing in, at the site's own server: the real relay and the real sign-in code, joined as the host gets them, with a made-up MFL, database and league server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { APP } from './lib/files.mjs';
import { relayFile } from '../scripts/lib/hosted_snapshot.mjs';
import { createSignIn } from '../hosted-live/sign_in_server.js';
import { database, fakeMfl, isMfl, jar, OWNER, SECOND, STRANGER, KEY, SITE } from './lib/sign_in_world.mjs';

const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8'), joined = relayFile(read('hosted-live/read_relay.js'), read('hosted-live/sign_in_server.js'));
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ups-sign-in-')), 'worker.mjs'); fs.writeFileSync(file, joined);
const relay = (await import(pathToFileURL(file))).default;
const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, clock = Date.now, ME = '/live/api/me?L=74598', BIDS = '/live/api/waivers/pending?L=74598&YEAR=2026';

/** One made-up world. go(jar, method, path, body, headers) is one request from this site's own page in that browser. */
async function world(run) {
  const D = database(), M = fakeMfl(), W = { D, M, league: [], spoken: [], said: [], t: 0, answer: null, env: { SIGN_IN_DB: D.d1, UPS_SESSION_KEY: KEY } }, real = globalThis.fetch, log = {};
  globalThis.fetch = async (address, init) => {
    if (isMfl(address)) return M.answer(address, init);
    const u = new URL(address), id = u.searchParams.get('MFL_USER_ID'), who = [OWNER, SECOND].find((p) => p.id === id && !M.revoked.has(id)); W.league.push({ path: u.pathname, id, headers: Object.keys(init.headers) });
    if (W.answer) return W.answer(u);
    if (u.pathname === '/api/me') return Response.json(who ? { configured: true, franchise_id: who.fid, is_commish: who.fid === '0008' } : { configured: false });
    return who ? Response.json({ ok: true, franchise_id: who.fid, rounds: [who.fid] }) : new Response('{"ok":false}', { status: 401 });
  };
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) { log[k] = console[k]; console[k] = (...a) => W.spoken.push(a.join(' ')); }
  Date.now = () => clock() + W.t;
  W.raw = async (method, at, { body, headers = {} } = {}) => { const r = await relay.fetch(new Request(SITE + at, { method, headers, body }), W.env); W.said.push(await r.clone().text(), JSON.stringify([...r.headers].filter(([k]) => k !== 'set-cookie'))); return r; };
  W.go = async (J, method, at, body, headers = {}) => J.take(await W.raw(method, at, { body: body === undefined ? undefined : JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '203.0.113.5', ...(J.cookie ? { cookie: `CF_Authorization=door; ${J.cookie}` } : {}), ...(method === 'POST' ? { origin: SITE, 'content-type': 'application/json' } : {}), ...headers } }));
  W.signIn = async (J, p, headers) => { const r = await W.go(J, 'POST', '/live/session', { username: p.username, password: p.password }, headers), b = await r.json(); if (b.who) J.who = b.who; return { status: r.status, ...b }; };
  W.who = async (J) => (await W.go(J, 'GET', '/live/session')).json();
  W.mine = (J, at = BIDS, who = J.who) => W.go(J, 'GET', at, undefined, { 'x-ups-viewer': who });
  W.rows = () => { try { return D.all('SELECT * FROM ups_sign_ins'); } catch { return []; } };
  try { await run(W); } finally { globalThis.fetch = real; Object.assign(console, log); Date.now = clock; }
  // whatever happened: nothing was logged, and no answer, address or stored row held a password, an MFL ID or the cookie
  assert.deepEqual(W.spoken.filter((x) => !x.includes('SQLite is an experimental')), []); const everything = [...W.said, ...M.asked.map((a) => a.url), JSON.stringify(W.rows())].join('\n');
  for (const p of [OWNER, SECOND, STRANGER]) for (const v of [p.password, p.id]) for (const form of [v, encodeURIComponent(v), JSON.stringify(v).slice(1, -1), Buffer.from(v).toString('base64')]) if (form.length > 3) assert.ok(!everything.includes(form), 'a secret got out: ' + v.slice(0, 7));
}

test('the joined server file is the two reviewed files and nothing else, and a changed one is refused', () => {
  assert.doesNotMatch(joined, /^\s*import\b/m); assert.equal(joined.match(/^export\b/gm).length, 1); assert.doesNotMatch(joined, /console\.|localStorage|caches\b/);
  assert.equal(joined.length, read('hosted-live/read_relay.js').length + read('hosted-live/sign_in_server.js').length - "import { createSignIn } from './sign_in_server.js';\n".length - 'export '.length);
  assert.throws(() => relayFile(read('hosted-live/read_relay.js') + "\nimport x from 'y';", read('hosted-live/sign_in_server.js')), /joined/); assert.throws(() => relayFile('', read('hosted-live/sign_in_server.js')), /joined/);
});
test('the right password: signed in as their own team, and the browser holds only a cookie its page can’t read', () => world(async (W) => {
  const J = jar(), r = await W.signIn(J, OWNER); assert.deepEqual(Object.keys(r).sort(), ['fid', 'ok', 'state', 'status', 'who']); assert.equal(r.status, 200); assert.equal(r.fid, '0008');
  assert.match(J.set, /^__Host-ups_session=[\w-]{16}\.[\w-]{43}; Path=\/; Max-Age=15552000; HttpOnly; Secure; SameSite=Strict$/, '180 days, and no domain');
  const [login, leagues] = W.M.asked; assert.equal(W.M.asked.length, 2); assert.equal(login.method, 'POST'); assert.equal(login.url, 'https://api.myfantasyleague.com/2026/login'); assert.equal(login.redirect, 'manual'); assert.equal(new URLSearchParams(login.body).get('PASSWORD'), OWNER.password); assert.equal(leagues.headers.cookie, 'MFL_USER_ID=' + encodeURIComponent(OWNER.id));
  const [row] = W.rows(); assert.match(row.sealed, /^v1\./); assert.ok(!JSON.stringify(row).includes(J.cookie.split('.')[1])); assert.equal(W.rows().length, 1);
  assert.deepEqual(await W.who(J), { ok: true, state: 'in', fid: '0008', who: r.who }); assert.equal(W.M.asked.length, 2, 'a visit soon after doesn’t ask MFL again');
  const bids = await W.mine(J); assert.deepEqual(await bids.json(), { ok: true, franchise_id: '0008', rounds: ['0008'] }); assert.equal(W.league.at(-1).id, OWNER.id); assert.deepEqual(W.league.at(-1).headers, ['accept'], 'no cookie goes on to the league server');
  // a name typed with a phone's spaces; and an email address as the name
  assert.equal((await W.signIn(jar(), { ...OWNER, username: ` ${OWNER.username} ` })).state, 'in'); assert.equal((await W.signIn(jar(), SECOND)).fid, '0002');
}));
test('a wrong password, a wrong name and an account with no team here: one plain answer each, and nothing is kept', () => world(async (W) => {
  const J = jar(); for (const p of [{ ...OWNER, password: 'nope' }, { ...OWNER, username: 'nobody' }]) assert.deepEqual(await W.signIn(J, p), { status: 401, ok: false, state: 'wrong' });
  assert.deepEqual(await W.signIn(J, STRANGER), { status: 403, ok: false, state: 'no_team' }); assert.equal(J.set, null); assert.equal(W.rows().length, 0); assert.deepEqual(await W.who(J), { ok: true, state: 'out', ended: false });
  W.M.league = '25625'; assert.equal((await W.signIn(J, OWNER)).state, 'no_team', 'a team in another league is no team here');
}));
test('MFL down or odd is "couldn’t check": never signed in, never signed out, and never the owner’s mistake', () => world(async (W) => {
  const J = jar(), odd = [() => new Response('busy', { status: 429 }), () => new Response('x', { status: 500 }), () => new Response('x', { status: 503 })];
  for (const answer of odd) { W.M.odd = answer; assert.deepEqual(await W.signIn(J, OWNER), { status: 503, ok: false, state: 'mfl_down' }); }
  W.M.odd = null; W.M.down = true; for (let i = 0; i < 12; i++) assert.equal((await W.signIn(J, OWNER)).state, 'mfl_down', 'these don’t count as wrong tries'); assert.equal(W.rows().length, 0);
  W.M.down = false; W.M.odd = (u) => (u.hostname === 'api.myfantasyleague.com' ? new Response(null, { status: 302, headers: { location: 'https://www48.myfantasyleague.com' + u.pathname + u.search } }) : null); assert.equal((await W.signIn(J, OWNER)).state, 'in', 'MFL may send it to another of its own servers');
  W.M.odd = null; W.M.down = true; W.t = 13 * HOUR; assert.deepEqual(await W.who(J), { ok: false, state: 'mfl_down' }); assert.ok(J.cookie); assert.equal(W.rows().length, 1);
  W.M.down = false; W.M.odd = () => new Response('{"error":{"$t":"Server too busy"}}'); assert.equal((await W.who(J)).state, 'mfl_down'); W.M.odd = null; assert.equal((await W.who(J)).state, 'in');
}));
test('however MFL says no, a password that didn’t get in is a try: eight for a name, then MFL isn’t asked', () => world(async (W) => {
  const to = (location) => () => new Response(null, { status: 302, headers: { location } }), other = 'https://www48.myfantasyleague.com/2026/home/74598';
  const shapes = { 401: () => new Response('no', { status: 401 }), 403: () => new Response('no', { status: 403 }), page: () => new Response('<html>Sign in</html>'), json: () => Response.json({ error: 'Invalid Password' }), 'another MFL page': to(other), 'an empty sign-in': () => new Response('<status MFL_USER_ID="">OK</status>'), 'too long': () => new Response('x'.repeat(600000)),
    'off MFL': to('https://other.example/2026/login'), 'no lock': to('http://www48.myfantasyleague.com/2026/login'), lookalike: to('https://myfantasyleague.com.other.example/2026/login') };
  for (const [name, answer] of Object.entries(shapes)) {
    W.M.odd = answer; W.M.asked.length = 0; const J = jar(), said = []; for (let i = 0; i < 20; i++) said.push((await W.signIn(J, { username: 'shape ' + name, password: 'x' + i })).state);
    assert.deepEqual([said.filter((x) => x === 'unclear').length, said.filter((x) => x === 'too_many').length, W.M.asked.length], [8, 12, 8], name); assert.equal(J.set, null);
    assert.ok(W.M.asked.every((a) => new URL(a.url).hostname === 'api.myfantasyleague.com'), 'a password never follows a redirect off MFL'); W.t += 16 * MINUTE;
  }
  assert.equal(W.rows().length, 0);
}));
test('MFL’s own trouble never ends a good sign-in, and is never said to be the owner’s', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); const only = (answer) => (u) => (/export/.test(u.pathname) ? answer() : null), error = (t) => only(() => Response.json({ error: { $t: t } }));
  for (const t of ['An internal error occurred and has been logged', 'Design maintenance in progress', 'Unable to assign a server', 'Server too busy']) { W.M.odd = error(t); for (let i = 0; i < 4; i++) { W.t += 13 * HOUR; assert.equal((await W.who(J)).state, 'mfl_down', t); } assert.equal((await W.signIn(jar(), SECOND)).state, 'mfl_down', t); W.M.odd = null; assert.equal((await W.who(J)).state, 'in', t); assert.equal((await W.mine(J)).status, 200); }
  for (const say of [error('API requires logged in user'), error('You must be logged in to see this'), error('Invalid cookie'), only(() => new Response('no', { status: 403 })), only(() => Response.json({ leagues: {} }))]) {
    W.t += 13 * HOUR; W.M.odd = say; assert.equal((await W.who(J)).state, 'mfl_down'); W.M.odd = null; assert.equal((await W.who(J)).state, 'in', 'one such answer, then MFL is well again'); assert.equal((await W.mine(J)).status, 200);
    W.t += 13 * HOUR; W.M.odd = say; await W.who(J); W.t += 5 * MINUTE; assert.equal((await W.who(J)).state, 'out', 'twice, minutes apart'); W.M.odd = null; await W.signIn(J, OWNER);
  }
}));
test('a slow answer about an old sign-in never touches the cookie of a newer one', () => world(async (W) => {
  for (const say of [null, () => Response.json({ leagues: { league: { league_id: '74598', franchise_id: '0005' } } })]) {
    const J = jar(); await W.signIn(J, OWNER); W.t += 13 * HOUR + (say ? 0 : DAY); let go; const wait = new Promise((r) => { go = r; }), ask = W.M.answer; let first = true;
    W.M.answer = async (u, init) => { if (first && /export/.test(u)) { first = false; await wait; if (say) return say(); } return ask(u, init); };
    const slow = W.go({ cookie: J.cookie, take: (r) => r }, 'GET', '/live/session'); await new Promise((r) => setTimeout(r, 20)); assert.equal((await W.signIn(J, SECOND)).fid, '0002'); go(); const late = J.take(await slow); W.M.answer = ask;
    assert.equal(late.headers.get('set-cookie'), null); assert.equal((await late.json()).state, 'out'); assert.equal((await W.who(J)).fid, '0002');
  }
  // the same when only the daily renewal is due, and the sign-in is ended elsewhere while it is on its way
  const K = jar(); await W.signIn(K, OWNER); W.t += 13 * HOUR; await W.who(K); W.t += 11.5 * HOUR; const prepare = W.D.d1.prepare, n = W.M.asked.length; W.D.d1.prepare = (sql) => { if (/SET used_at = \? WHERE/.test(sql)) prepare('DELETE FROM ups_sign_ins').run(); return prepare(sql); };
  const r = await W.go({ cookie: K.cookie, take: (x) => x }, 'GET', '/live/session'); W.D.d1.prepare = prepare; assert.equal(W.M.asked.length, n); assert.equal(W.rows().length, 0); assert.equal(r.headers.get('set-cookie'), null);
}));
test('no fixed limit: a visit now and then keeps it for years; 180 days without one ends it', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); const first = J.cookie;
  for (let d = 0; d < 1100; d += 100) { W.t = d * DAY; assert.equal((await W.who(J)).state, 'in', 'day ' + d); assert.equal((await W.mine(J)).status, 200); } assert.notEqual(J.cookie, first); assert.equal(W.rows().length, 1);
  W.t += 181 * DAY; assert.equal((await W.mine(J)).status, 401); assert.deepEqual(await W.who(J), { ok: true, state: 'out', ended: true }); assert.equal(J.cookie, ''); assert.equal(W.rows().length, 0, 'the encrypted ID is gone too');
  const K = jar(); await W.signIn(K, OWNER); W.t += 181 * DAY; await W.signIn(jar(), SECOND); assert.deepEqual(W.rows().map((r) => r.franchise_id), ['0002'], 'one nobody came back to is cleared by the next sign-in');
}));
test('the cookie is replaced weekly; tabs open at once keep working; an old copy used later ends the sign-in', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); const old = { ...J }; W.t = 8 * DAY;
  const tabs = [{ ...old }, { ...old }, { ...old }].map((t) => Object.assign(jar(), { cookie: t.cookie, who: t.who })), got = await Promise.all(tabs.map((t) => W.who(t))); assert.ok(got.every((g) => g.state === 'in')); const fresh = tabs.filter((t) => t.set && t.cookie !== old.cookie); assert.equal(fresh.length, 1, 'one new cookie, whoever asked first');
  const before = Object.assign(jar(), { cookie: old.cookie, who: old.who }); assert.equal((await W.mine(before)).status, 200, 'the old one works until the new one has arrived');
  W.t += 5 * MINUTE; assert.equal((await W.who(before)).state, 'in'); assert.notEqual(before.cookie, old.cookie, 'the new one never arrived, so another is given');
  const J2 = before; assert.equal((await W.mine(J2)).status, 200); const copy = Object.assign(jar(), { cookie: old.cookie, who: old.who }); assert.equal((await W.mine(copy)).status, 200, 'within the minute'); W.t += 2 * MINUTE;
  assert.equal((await W.mine(copy)).status, 401); assert.equal((await W.who(J2)).state, 'out', 'somebody held a copy, so everyone signs in again'); assert.equal(W.rows().length, 0);
}));
test('signed out here: the record is gone, a kept copy of the cookie is worthless, and other devices stay', () => world(async (W) => {
  const J = jar(), phone = jar(); await W.signIn(J, OWNER); await W.signIn(phone, OWNER); const copy = Object.assign(jar(), { cookie: J.cookie, who: J.who });
  const r = await W.go(J, 'POST', '/live/session/end', {}); assert.deepEqual(await r.json(), { ok: true, state: 'out', ended: false }); assert.match(J.set, /Max-Age=0; HttpOnly/); assert.equal((await W.mine(copy)).status, 401); assert.equal((await W.who(copy)).state, 'out'); assert.equal((await W.who(phone)).state, 'in');
  W.D.down = true; const no = await W.go(phone, 'POST', '/live/session/end', {}); assert.equal(no.status, 503); assert.ok(phone.cookie, 'not confirmed, so not said'); W.D.down = false; assert.equal((await W.who(phone)).state, 'in');
}));
test('MFL stops accepting the ID, or gives the team to somebody else: signed out at the next check, not sooner and not never', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); W.M.revoked.add(OWNER.id); W.t = 6 * MINUTE; assert.equal((await W.mine(J)).status, 401, 'the league server refuses'); assert.deepEqual(await W.who(J), { ok: false, state: 'mfl_down' }, 'so MFL is asked at once, and once isn’t enough');
  const before = W.league.length, held = await W.mine(J); assert.equal(held.status, 503); assert.equal(held.headers.get('x-relay-refused'), 'sign_in_unknown'); assert.equal(W.league.length, before, 'meanwhile the ID isn’t used'); W.t += 4 * MINUTE; assert.equal((await W.who(J)).state, 'mfl_down'); assert.equal(W.rows().length, 1);
  W.t += MINUTE; assert.deepEqual(await W.who(J), { ok: true, state: 'out', ended: true }, 'refused again five minutes on: over'); assert.equal(W.rows().length, 0);
  const K = jar(); await W.signIn(K, SECOND); W.t += 13 * HOUR; W.M.odd = (u) => (/export/.test(u.pathname) ? Response.json({ leagues: { league: { league_id: '74598', franchise_id: '0005' } } }) : null); assert.equal((await W.who(K)).state, 'out'); assert.equal(W.rows().length, 0);
  // a league server that keeps refusing doesn't make this site ask MFL over and over
  W.M.odd = null; const L = jar(); await W.signIn(L, SECOND); W.answer = () => new Response('{"ok":false}', { status: 401 }); W.t += 6 * MINUTE; const n = W.M.asked.length; for (let i = 0; i < 5; i++) { await W.mine(L); await W.who(L); } assert.equal(W.M.asked.length, n + 1);
}));
test('a forged, changed, doubled or borrowed cookie is nobody', () => world(async (W) => {
  const J = jar(), K = jar(); await W.signIn(J, OWNER); await W.signIn(K, SECOND); const [name, value] = J.cookie.split('='), [id, secret] = value.split('.'), theirs = K.cookie.split('=')[1].split('.');
  for (const bad of ['', 'x', `${id}.`, `${id}.${'A'.repeat(43)}`, `${'A'.repeat(16)}.${secret}`, `${id}.${theirs[1]}`, `${theirs[0]}.${secret}`, `${value}x`, `${id}.${secret}' OR 1=1`, encodeURIComponent(OWNER.id)]) { const F = Object.assign(jar(), { cookie: `${name}=${bad}`, who: J.who }); assert.equal((await W.mine(F)).status, 401, bad); assert.equal((await W.who(Object.assign(jar(), { cookie: `${name}=${bad}` }))).state, 'out'); }
  assert.equal((await W.mine(Object.assign(jar(), { cookie: `${J.cookie}; ${K.cookie}`, who: J.who }))).status, 401, 'two at once');
  assert.equal((await W.raw('GET', ME, { headers: { 'x-ups-viewer': J.who } })).status, 401, 'the page’s name for a sign-in is no sign-in'); assert.equal((await W.raw('GET', ME, { headers: { 'x-ups-viewer': J.who, 'x-ups-sign-in': encodeURIComponent(OWNER.id), cookie: `MFL_USER_ID=${encodeURIComponent(OWNER.id)}` } })).status, 401, 'nor is MFL’s own ID any more');
  assert.equal((await W.who(J)).state, 'in'); assert.equal((await W.who(K)).fid, '0002');
}));
test('one owner never gets another’s: not from a page left open, a moved record, or an answer about the wrong team', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); const left = J.who; await W.signIn(J, SECOND); assert.equal(W.rows().length, 1, 'this browser’s first sign-in is replaced, not left behind');
  W.league.length = 0; assert.equal((await W.mine(J, BIDS, left)).status, 401); assert.equal((await W.go(J, 'GET', BIDS)).status, 401, 'a page that doesn’t say whose data it wants'); assert.equal(W.league.length, 0, 'and the league server is not asked'); assert.deepEqual((await (await W.mine(J)).json()).rounds, ['0002']);
  for (const extra of ['&franchise_id=0008', '&fid=0008', '&F=0008', '&MFL_USER_ID=x']) assert.ok([400, 403].includes((await W.mine(J, BIDS + extra)).status)); assert.equal((await W.mine(J, '/live/api/waivers/pending?L=25625&YEAR=2026')).status, 403, 'another league');
  W.answer = () => Response.json({ ok: true, franchise_id: '0008', rounds: ['private'] }); const wrong = await W.mine(J); assert.equal(wrong.status, 502); assert.equal(wrong.headers.get('x-relay-refused'), 'other_team'); assert.doesNotMatch(await wrong.text(), /private/); W.answer = null;
  // a record's encrypted ID opens only in its own place: moved to another record, or the record given another team, it opens for nobody
  const K = jar(); await W.signIn(K, OWNER); const mine = W.rows().find((r) => r.franchise_id === '0008'), theirs = W.rows().find((r) => r.franchise_id === '0002'); W.D.all('UPDATE ups_sign_ins SET sealed = ? WHERE id = ?', mine.sealed, theirs.id); assert.equal((await W.mine(J)).status, 401); W.D.all('UPDATE ups_sign_ins SET franchise_id = ? WHERE id = ?', '0002', mine.id); assert.equal((await W.mine(K)).status, 401);
  const N = jar(); await W.signIn(N, OWNER); W.D.all("UPDATE ups_sign_ins SET league_id = '25625'"); assert.equal((await W.mine(N)).status, 401);
}));
test('commissioner powers are never opened by signing in: every send, admin and unlisted address is refused as before', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); W.league.length = 0;
  for (const at of ['/live/admin/import-rosters?L=74598', '/live/admin/contract-submissions?L=74598', '/live/commish-contract-update?L=74598', '/live/roster-workbench/action?L=74598', '/live/api/submit-lineup?L=74598', '/live/api/trades/proposals?L=74598&YEAR=2026', '/live/api/saved/save?L=74598']) {
    assert.equal((await W.mine(J, at)).status, 403, at); assert.equal((await W.go(J, 'POST', at, { L: '74598' }, { 'x-ups-viewer': J.who })).status, 405, at);
  }
  assert.equal(W.league.length, 0);
}));
test('signing in and out only from this site’s own page, only by POST, only in the body', () => world(async (W) => {
  const J = jar(), body = JSON.stringify({ username: OWNER.username, password: OWNER.password }), good = { origin: SITE, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  for (const at of ['/live/session', '/live/session/end']) {
    for (const headers of [{ ...good, origin: 'https://other.example' }, { ...good, origin: 'null' }, { ...good, 'sec-fetch-site': 'cross-site' }, { ...good, 'sec-fetch-site': 'same-site' }, { 'content-type': 'application/json' }]) assert.equal((await W.raw('POST', at, { headers, body })).status, 403, JSON.stringify(headers));
    for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD']) assert.equal((await W.raw(method, at, { headers: good })).status, 405); assert.equal((await W.raw('POST', at + '?x=1', { headers: good, body })).status, 403);
  }
  assert.equal((await W.raw('GET', '/live/session/end', {})).status, 405); assert.equal((await W.raw('GET', '/live/session?username=a&password=b', {})).status, 403); assert.equal((await W.raw('GET', '/live/session', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  for (const [sent, type] of [[body, 'application/x-www-form-urlencoded'], [body, 'text/plain'], ['username=a&password=b', 'application/json'], ['[]', 'application/json'], ['{"username":"a"}', 'application/json'], ['{"username":"a","password":"b","L":"1"}', 'application/json'], ['{"username":"a","password":{"b":1}}', 'application/json'], ['{"username":" ","password":"b"}', 'application/json'], ['{"username":"a\\r\\nX","password":"b"}', 'application/json'], [JSON.stringify({ username: 'a', password: 'b'.repeat(5000) }), 'application/json']]) assert.equal((await W.raw('POST', '/live/session', { headers: { ...good, 'content-type': type }, body: sent })).status, 400, sent.slice(0, 40));
  assert.equal(W.M.asked.length, 0, 'MFL heard of none of it'); assert.equal(W.D.ran.length, 0); await W.signIn(J, OWNER); assert.equal((await W.raw('POST', '/live/session/end', { headers: { ...good, origin: 'https://other.example', cookie: J.cookie }, body: '{}' })).status, 403); assert.equal((await W.who(J)).state, 'in', 'another site can’t sign an owner out');
}));
test('too many tries: stopped by name from anywhere and by place for any name, before MFL is asked, and let go after a quarter of an hour', () => world(async (W) => {
  const at = (ip) => ({ 'cf-connecting-ip': ip }), wrong = { ...OWNER, password: 'nope' };
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => W.signIn(jar(), { ...wrong, username: i % 2 ? OWNER.username : OWNER.username.toUpperCase() }, at('198.51.100.' + i)))); assert.equal(all.filter((r) => r.state === 'wrong').length, 8, 'sent together, still counted'); assert.equal(all.filter((r) => r.state === 'too_many').length, 4);
  const n = W.M.asked.length, locked = await W.signIn(jar(), OWNER, at('192.0.2.1')); assert.equal(locked.status, 429); assert.equal(locked.minutes, 15); assert.equal(W.M.asked.length, n, 'even the right password waits, unasked'); assert.equal((await W.signIn(jar(), SECOND, at('192.0.2.2'))).state, 'in', 'another owner doesn’t');
  const tries = []; for (let i = 0; i < 22; i++) tries.push((await W.signIn(jar(), { username: 'guess' + i, password: 'x' }, at(`2001:db8:1:2:${i}::9`))).state); assert.equal(tries.indexOf('too_many'), 20, 'one IPv6 home is one place'); assert.equal((await W.signIn(jar(), { username: 'guess', password: 'x' }, at('2001:db8:1:3::9'))).state, 'wrong');
  W.t = 15 * MINUTE + 1; assert.equal((await W.signIn(jar(), OWNER, at('192.0.2.1'))).state, 'in'); for (let i = 0; i < 7; i++) await W.signIn(jar(), wrong); assert.equal((await W.signIn(jar(), OWNER)).state, 'in'); for (let i = 0; i < 7; i++) assert.equal((await W.signIn(jar(), wrong)).state, 'wrong', 'a good sign-in starts the count again');
  assert.doesNotMatch(JSON.stringify(W.D.all('SELECT * FROM ups_sign_in_tries')), /made-up|guess|192\.|2001:/, 'no name or address is kept');
}));
test('not set up, or the database not answering: nobody is signed in, nobody is signed out, and no password leaves', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); const n = W.M.asked.length;
  for (const env of [undefined, {}, { SIGN_IN_DB: W.D.d1 }, { UPS_SESSION_KEY: KEY }, { SIGN_IN_DB: W.D.d1, UPS_SESSION_KEY: 'short' }, { SIGN_IN_DB: W.D.d1, UPS_SESSION_KEY: '***' }]) { const kept = W.env; W.env = env; assert.equal((await W.signIn(jar(), OWNER)).state, 'not_ready'); assert.equal((await W.who(J)).state, 'unknown'); assert.equal((await W.mine(J)).status, 503); W.env = kept; }
  W.D.down = true; assert.equal((await W.signIn(jar(), OWNER)).state, 'unknown'); assert.equal((await W.who(J)).state, 'unknown'); const r = await W.mine(J); assert.equal(r.status, 503); assert.equal(r.headers.get('x-relay-refused'), 'sign_in_unknown'); W.D.down = false; assert.equal(W.M.asked.length, n); assert.equal((await W.who(J)).state, 'in');
  assert.equal((await W.go(jar(), 'GET', '/live/api/standings?L=74598&year=2026')).status, 401, 'public pages never touch the sign-in');   // (the made-up league's own answer)
  W.env = { ...W.env, UPS_SESSION_KEY: Buffer.alloc(32, 9).toString('base64') }; assert.deepEqual(await W.who(J), { ok: true, state: 'out', ended: true }, 'a new key ends every sign-in');
}));
test('what it costs the database: one row read by its key for each of the owner’s reads, and nothing written', () => world(async (W) => {
  const J = jar(); await W.signIn(J, OWNER); W.D.ran.length = 0; await W.mine(J); await W.mine(J); await W.who(J); assert.deepEqual(W.D.ran, Array(3).fill('SELECT * FROM ups_sign_ins WHERE id = ?')); W.D.ran.length = 0; await W.who(jar()); await W.go(jar(), 'GET', '/live/api/standings?L=74598&year=2026'); assert.equal(W.D.ran.length, 0, 'nobody signed in costs nothing');
  for (const sql of ['SELECT * FROM ups_sign_ins WHERE id = ?', 'DELETE FROM ups_sign_ins WHERE used_at < ?', 'DELETE FROM ups_sign_in_tries WHERE since <= ?']) assert.match(JSON.stringify(W.D.all('EXPLAIN QUERY PLAN ' + sql, 1)), /SEARCH/, sql);
}));
test('separate apps, each with its own copy: one sign-in on a shared domain works in all of them, and another league’s never does', () => world(async (W) => {
  const app = (more) => createSignIn({ league: '74598', season: '2026', cookieDomain: 'ups.example', ...more }), [desktop, mobile, other] = [app(), app(), app({ league: '25625' })];
  const req = (cookie, body) => new Request('https://desktop.ups.example/live/session', { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), pair = (r) => r.set.split(';')[0];
  const a = await desktop.begin(req('', { username: OWNER.username, password: OWNER.password }), W.env); assert.match(a.set, /^__Secure-ups_session=.*; HttpOnly; Secure; SameSite=Strict; Domain=ups\.example$/);
  assert.equal((await mobile.who(req(pair(a)), W.env)).body.fid, '0008'); assert.equal((await mobile.owner(req(pair(a)), W.env, a.body.who)).fid, '0008');
  assert.equal((await other.who(req(pair(a)), W.env)).body.state, 'out'); assert.deepEqual(await other.owner(req(pair(a)), W.env, a.body.who), { out: true }); assert.equal((await desktop.who(req(pair(a)), W.env)).body.state, 'in', 'and it is left alone there');
  await mobile.finish(req(pair(a)), W.env); assert.equal((await desktop.who(req(pair(a)), W.env)).body.state, 'out', 'signed out of one is signed out of all');
}));

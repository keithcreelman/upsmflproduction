// The owner's own saved items, at the two doors they pass: this page's connection (src/live/connect.js) and the site's relay (hosted-live/read_relay.js).
// Each has its own switch, shipped off. Off must refuse on its own, whatever the other says. On must allow one read and two small saves, and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './lib/files.mjs';
import { relayFile } from '../scripts/lib/hosted_snapshot.mjs';
import { signedIn, OWNER } from './lib/sign_in_world.mjs';
import shipped from '../hosted-live/read_relay.js';
import { createSavedDoor, createConnect, VIEWER_HEADER, SAVED_WRITES, MOST_SAVED } from '../src/live/connect.js';
import { SAVED_ITEMS_ENABLED } from '../src/live/saved_switch.js';
import { SENDS_ENABLED } from '../src/live/actions.js';

const SITE = 'https://private.example', SECRET = 'made+up/value==', text = fs.readFileSync(path.join(APP, 'hosted-live/read_relay.js'), 'utf8'), on = text.replace('const SAVED_ITEMS_ENABLED = false;', 'const SAVED_ITEMS_ENABLED = true;');
const turnedOn = (await import('data:text/javascript;base64,' + Buffer.from(relayFile(on, fs.readFileSync(path.join(APP, 'hosted-live/sign_in_server.js'), 'utf8'))).toString('base64'))).default;
const IN = await signedIn(turnedOn, [OWNER], SITE), VIEWER = IN.who[0];   // SECRET is this owner's made-up ID at MFL
const item = { kind: 'plan', for_season: '2027', id: 'abc', name: 'Spring', base_version: 0, data: '{"moves":[]}' }, GOOD = { 'content-type': 'application/json', origin: SITE, 'sec-fetch-site': 'same-origin', ...IN.held[0] };
/** Runs fn with a stand-in league server. -> what it was asked. */
async function league(fn, reply = () => new Response('{"ok":true}', { status: 200 })) { const real = globalThis.fetch, asked = []; globalThis.fetch = async (url, init) => { asked.push({ url: new URL(url), init }); return reply(); }; try { await fn(asked); } finally { globalThis.fetch = real; } return asked; }
const call = (relay, at, init = {}) => relay.fetch(new Request(SITE + at, init), IN.env), post = (relay, at = '/live/api/saved/save?L=74598', body = item, headers = GOOD) => call(relay, at, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const page = (o = {}) => { const seen = []; return { seen, door: createSavedDoor({ server: SITE, leagueId: '74598', season: '2026', ask: async (u, init) => { seen.push([u, init]); return new Response('{"ok":true}'); }, ...o }) }; };

test('both switches are shipped off, and are not the send switch', () => { assert.equal(SAVED_ITEMS_ENABLED, false); assert.equal(SENDS_ENABLED, false); assert.notEqual(on, text); assert.match(text, /^const SAVED_ITEMS_ENABLED = false;$/m); });
test('page off: it refuses by itself, before anything is asked, with a relay that would allow it', async () => {
  const { door, seen } = page(); for (const go of [() => door.read({}, SECRET), () => door.write('/api/saved/save', item, SECRET), () => door.write('/api/saved/remove', item, SECRET)]) await assert.rejects(go(), { code: 'saves_off', local: true }); assert.equal(seen.length, 0);
  assert.equal(createSavedDoor({ server: '', leagueId: '74598', season: '2026', ask: async () => {}, on: true }), null, 'a copy that isn’t connected has no door at all');
});
test('relay off: it refuses by itself, with a page that is on', async () => {
  const asked = await league(async () => {
    const door = createSavedDoor({ server: SITE, leagueId: '74598', season: '2026', on: true, ask: (u, init) => call(shipped, u, { method: init.method, body: init.body, headers: { ...init.headers, origin: SITE } }) });
    const read = await door.read({}, SECRET); assert.deepEqual([read.status, read.headers.get('x-relay-refused')], [403, 'not_offered']);
    for (const p of SAVED_WRITES) { const r = await door.write(p, item, SECRET); assert.deepEqual([r.status, r.headers.get('x-relay-refused')], [405, 'read_only']); }
  }); assert.equal(asked.length, 0);
});
test('turning saving on doesn’t open sending: the ordinary connection still refuses every body, and the relay every other address', async () => {
  const connect = createConnect({ server: SITE, ask: async () => assert.fail('asked') }); for (const p of [...SAVED_WRITES, '/api/submit-lineup']) await assert.rejects(connect(SITE + p, { method: 'POST', body: '{}' }), { code: 'sends_off' });
  const { door, seen } = page({ on: true }); for (const p of ['/api/submit-lineup', '/api/saved/save/', '/api/saved', '/api/saved/save?x=1', '/admin/import-rosters']) await assert.rejects(door.write(p, {}, SECRET), { code: 'address' }); assert.equal(seen.length, 0);
  const asked = await league(async () => {
    for (const p of ['/api/submit-lineup', '/api/waivers/fcfs', '/api/trades/proposals', '/api/contracts/extension', '/roster-workbench/action', '/api/me', '/api/read/saved', '/api/saved', '/api/saved/save/', '/api/saved/other', '/__proto__']) { const r = await post(turnedOn, `/live${p}?L=74598`); assert.deepEqual([r.status, r.headers.get('x-relay-refused')], [405, 'read_only'], p); }
    for (const method of ['PUT', 'PATCH', 'DELETE']) assert.equal((await call(turnedOn, '/live/api/saved/save?L=74598', { method, headers: GOOD, body: '{}' })).status, 405, method);
    for (const p of SAVED_WRITES) assert.equal((await call(turnedOn, `/live${p}?L=74598`, { headers: GOOD })).status, 403, 'a save can’t be asked for as a read');
  }); assert.equal(asked.length, 0);
});
test('relay on: a save and a removal go to the one league server with the sign-in where it takes it, and nothing else the browser sent', async () => {
  for (const [p, body] of [['/api/saved/save', item], ['/api/saved/remove', { kind: 'plan', for_season: '2027', id: 'abc', base_version: 5 }], ['/api/saved/remove', { everything: true, confirm: 'delete everything I saved' }]]) {
    const asked = await league(async () => { const r = await post(turnedOn, `/live${p}?L=74598`, body, { ...GOOD, cookie: `door=1; ${GOOD.cookie}`, authorization: 'Bearer x' }); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /no-store/); });
    assert.equal(asked.length, 1); const { url, init } = asked[0]; assert.equal(url.pathname, p); assert.deepEqual([...url.searchParams].sort(), [['L', '74598'], ['MFL_USER_ID', SECRET]]); assert.equal(init.method, 'POST'); assert.equal(init.redirect, 'manual'); assert.deepEqual(Object.keys(init.headers).sort(), ['accept', 'content-type']); assert.deepEqual(JSON.parse(init.body), body);
  }
});
test('relay on: another site, no sign-in, a wrong kind of body, a field that isn’t taken, and too much are each refused before the league hears of it', async () => {
  const without = (k) => Object.fromEntries(Object.entries(GOOD).filter(([n]) => n !== k)), big = { ...item, data: 'x'.repeat(MOST_SAVED) };
  const cases = [[item, { ...GOOD, origin: 'https://other.example' }, 403, 'other_site'], [item, without('origin'), 403, 'other_site'], [item, { ...GOOD, 'sec-fetch-site': 'cross-site' }, 403, 'other_site'], [item, without('x-ups-viewer'), 401, 'signed_out'],
    [item, { ...GOOD, 'content-type': 'text/plain' }, 415, 'not_json'], [item, { ...GOOD, 'content-type': 'application/x-www-form-urlencoded' }, 415, 'not_json'], ['[]', GOOD, 400, 'unreadable'], ['nope', GOOD, 400, 'unreadable'], ['', GOOD, 400, 'unreadable'], [big, GOOD, 413, 'too_large'],
    [{ ...item, franchise_id: '0001' }, GOOD, 403, 'field_not_allowed'], [{ ...item, MFL_USER_ID: 'x' }, GOOD, 403, 'field_not_allowed'], [{ ...item, everything: true }, GOOD, 403, 'field_not_allowed'], [{ ...item, name: { a: 1 } }, GOOD, 403, 'field_not_allowed']];
  const asked = await league(async () => {
    for (const [body, headers, status, why] of cases) { const r = await post(turnedOn, undefined, body, headers), said = await r.text(); assert.deepEqual([r.status, r.headers.get('x-relay-refused')], [status, why]); assert.doesNotMatch(said, /made|Spring|0001/); }
    for (const at of ['/live/api/saved/save', '/live/api/saved/save?L=1', '/live/api/saved/save?L=74598&F=0001']) assert.equal((await post(turnedOn, at)).status, 403, at); assert.equal((await post(turnedOn, `/live/api/saved/save?L=74598&MFL_USER_ID=${SECRET}`)).status, 400);
  }); assert.equal(asked.length, 0);
});
test('relay on: the read takes only its own fields, and what an owner wrote comes back as it was', async () => {
  const kept = JSON.stringify({ snap: { comment: 'my own words', state: 'x', email: 'kept as text' } }), body = JSON.stringify({ ok: true, items: [{ kind: 'plan', name: 'Spring', data: kept }] });
  const asked = await league(async () => {
    for (const q of ['', '&data=1', '&kind=plan&for_season=2027', '&kind=check&for_season=2027&id=a_b-1&of=abc']) { const r = await call(turnedOn, `/live/api/read/saved?L=74598&YEAR=2026${q}`, { headers: GOOD }); assert.equal(r.status, 200, q); assert.equal((await r.json()).items[0].data, kept); }
    for (const q of ['&kind=alerts', '&kind=x', '&for_season=99', '&id=a.b', '&data=2', '&franchise_id=0001', '&F=0001']) assert.equal((await call(turnedOn, `/live/api/read/saved?L=74598&YEAR=2026${q}`, { headers: GOOD })).status, 403, q); assert.equal((await call(turnedOn, '/live/api/read/saved?L=74598&YEAR=2026')).status, 401);
  }, () => new Response(body)); assert.equal(asked.length, 4); assert.ok(asked.every((a) => a.init.method === 'GET' && a.init.body === undefined));
});
test('relay on: the server’s “too large” and “changed” answers are passed on; a fault or no answer is never passed for one', async () => {
  for (const [status, out] of [[409, 409], [413, 413], [429, 429], [503, 503], [500, 502], [302, 502]]) await league(async () => { assert.equal((await post(turnedOn)).status, out); }, () => new Response(status === 302 ? null : '{"ok":false}', { status, headers: status === 302 ? { location: 'https://other.example' } : {} }));
  await league(async () => { const r = await post(turnedOn); assert.equal(r.status, 504); assert.doesNotMatch(await r.text(), /made/); }, () => { throw new Error(SECRET); });
});
test('page on: which sign-in it is for is in the header only, the size is held here too, and a failure repeats nothing', async () => {
  const { door, seen } = page({ on: true }); await door.read({ data: '1' }, VIEWER); await door.write('/api/saved/save', item, VIEWER);
  assert.deepEqual(seen.map(([u, o]) => [u, o.method]), [['/live/api/read/saved?L=74598&YEAR=2026&data=1', 'GET'], ['/live/api/saved/save?L=74598', 'POST']]);
  for (const [u, o] of seen) { assert.equal(o.headers[VIEWER_HEADER], VIEWER); assert.ok(!u.includes('made') && !String(o.body).includes('made')); assert.equal(o.redirect, 'error'); assert.equal(o.credentials, 'same-origin'); }
  await assert.rejects(door.write('/api/saved/save', { ...item, data: '“'.repeat(MOST_SAVED / 2) }, SECRET), { code: 'too_large' }); await assert.rejects(door.read({}, ''), { code: 'signed_out' }); assert.equal(seen.length, 2);
  const bad = createSavedDoor({ server: SITE, leagueId: '74598', season: '2026', on: true, ask: async (u, o) => { throw new Error(u + o.headers[VIEWER_HEADER]); } }); await assert.rejects(bad.read({}, SECRET), (e) => !e.local && !/made|saved/.test(e.message + e.stack.split('\n')[0]));
});

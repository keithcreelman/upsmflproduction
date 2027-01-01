// The commissioner's review is protected at the server: the text is in the server file and no other, and it leaves only for a sign-in the league itself says is
// the commissioner's, at that moment. Everyone else gets a refusal that says nothing about it. Made-up people, league and review.
import { test as plain } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { APP } from './lib/files.mjs';
import { relayFile, RELAY_SOURCE, SIGN_IN_SOURCE } from '../scripts/lib/hosted_snapshot.mjs';
import { contractHistoryModule, readContractHistory, reviewMarks, withReview } from '../scripts/lib/contract_history_snapshot.mjs';
import { HISTORY_VERSION } from '../src/data/contract_history.js';
import { createConnect, relayAddress } from '../src/live/connect.js';
import { signedIn, OWNER, SECOND } from './lib/sign_in_world.mjs';
import { SOURCED, MADE_UP_REVIEW, madeUpHistory } from './fixtures/contract_history_made_up.mjs';

const SITE = 'https://private.example', AT = '/live/commissioner/contract-history', review = JSON.stringify(MADE_UP_REVIEW), source = relayFile(...[RELAY_SOURCE, SIGN_IN_SOURCE].map((p) => fs.readFileSync(path.join(APP, p), 'utf8')));
let server, bare, env, BOSS, OTHER;   // OWNER's team is 0008 and SECOND's is 0002
/** Made inside the first test, not while the file loads: signing in replaces fetch for a moment, and other files' tests may already be running. */
async function ready() {
  if (server) return; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-review-')), load = async (name, text) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return (await import(pathToFileURL(f).href)).default; };
  try { bare = await load('without.mjs', source); server = await load('with.mjs', withReview(source, { review })); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  ({ env, held: [BOSS, OTHER] } = await signedIn(server, [OWNER, SECOND], SITE));
}
let asked, next; const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }), YES = { ok: true, configured: true, franchise_id: '0008', is_commish: true };
/** Each test puts the stand-in league in place itself and takes it away again: other files' tests run in the same process. */
const test = (name, f) => plain(name, async () => { await ready(); const real = globalThis.fetch; asked = []; next = () => json(YES); globalThis.fetch = async (u, init) => { asked.push({ url: new URL(u), init }); return next(new URL(u)); }; try { await f(); } finally { globalThis.fetch = real; } });
const call = (init = {}, at = AT, on = server) => on.fetch(new Request(SITE + at, init), env);
const no = async (r, status, why) => { const text = await r.text(); assert.equal(r.status, status, why); assert.equal(r.headers.get('x-relay-refused'), why); assert.deepEqual(JSON.parse(text), { ok: false, relay: why }); assert.doesNotMatch(text, /OI-|CRR-|DR-|Sample/); assert.match(r.headers.get('cache-control'), /no-store/); };

test('the commissioner gets it whole, after the league is asked about this very sign-in, and it is never stored', async () => {
  const r = await call({ headers: BOSS }); assert.equal(r.status, 200); assert.equal(await r.text(), review); assert.equal(r.headers.get('cache-control'), 'private, no-store'); assert.match(r.headers.get('x-robots-tag'), /noindex/);
  assert.equal(asked.length, 1); const { url, init } = asked[0]; assert.equal(url.pathname, '/api/me'); assert.equal(url.searchParams.get('MFL_USER_ID'), OWNER.id); assert.equal(init.method, 'GET'); assert.deepEqual(Object.keys(init.headers), ['accept']);
  await call({ headers: BOSS }); assert.equal(asked.length, 2, 'asked again every time: an earlier yes is never kept');
});
test('nobody signed in, half a sign-in, or somebody else’s name on a cookie: refused before the league is asked', async () => {
  await no(await call(), 401, 'signed_out'); await no(await call({ headers: { cookie: BOSS.cookie } }), 401, 'signed_out'); await no(await call({ headers: { 'x-ups-viewer': BOSS['x-ups-viewer'] } }), 401, 'signed_out');
  await no(await call({ headers: { cookie: OTHER.cookie, 'x-ups-viewer': BOSS['x-ups-viewer'] } }), 401, 'signed_out'); await no(await call({ headers: { cookie: BOSS.cookie, 'x-ups-viewer': 'made-up' } }), 401, 'signed_out'); assert.equal(asked.length, 0);
});
test('another owner is refused, even when an answer calls that owner the commissioner', async () => {
  await no(await call({ headers: OTHER }), 403, 'not_commissioner'); next = () => json({ ...YES, franchise_id: '0002' }); await no(await call({ headers: OTHER }), 403, 'not_commissioner'); next = () => json(YES); await no(await call({ headers: OTHER }), 403, 'not_commissioner'); assert.equal(asked.length, 0, 'the team decides before anyone is asked');
});
test('the commissioner’s team without a clear yes from the league is a no', async () => {
  for (const b of [{ ...YES, is_commish: false }, { ...YES, is_commish: 'true' }, { ...YES, is_commish: 1 }, { ...YES, configured: false }, { ...YES, franchise_id: '0002' }, { ...YES, franchise_id: 8 }, {}, null, [], 'yes']) { next = () => json(b); await no(await call({ headers: BOSS }), 403, 'not_commissioner'); }
  next = () => json(YES, 403); await no(await call({ headers: BOSS }), 403, 'not_commissioner');
  for (const f of [() => json(YES, 500), () => json(YES, 429), () => new Response('<html>', { status: 200 }), () => { throw Error('down'); }, () => new Response(null, { status: 302, headers: { location: 'https://x.example' } })]) { next = f; await no(await call({ headers: BOSS }), 503, 'commissioner_unknown'); }
});
test('only a plain read of the one address, from this site’s own page', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']) assert.equal((await call({ method, headers: BOSS })).status, 405, method);
  await no(await call({ headers: BOSS }, `${AT}?team=0008`), 403, 'field_not_allowed'); await no(await call({ headers: BOSS }, `${AT}?MFL_USER_ID=x`), 403, 'field_not_allowed');
  for (const at of [`${AT}/`, `${AT}.json`, '/live/commissioner', '/live/Commissioner/contract-history', '/live/api/commissioner/contract-history']) await no(await call({ headers: BOSS }, at), 403, 'not_offered');
  await no(await call({ headers: { ...BOSS, 'sec-fetch-site': 'cross-site' } }), 403, 'other_site'); await no(await call({ headers: { ...BOSS, origin: 'https://x.example' } }), 403, 'other_site'); assert.equal(asked.length, 0);
});
test('a copy without the review says so to the commissioner, and to nobody else', async () => {
  await no(await call({ headers: BOSS }, AT, bare), 404, 'not_in_this_build'); await no(await call({ headers: OTHER }, AT, bare), 403, 'not_commissioner'); await no(await call({}, AT, bare), 401, 'signed_out');
});
test('a sign-in that ran out, was signed out, is refused by the league, or can’t be looked up: no review, and the league isn’t asked when there is nobody to ask about', async () => {
  const DAY = 864e5, clock = Date.now, stand = globalThis.fetch, fresh = async () => { const s = await signedIn(server, [OWNER], SITE); globalThis.fetch = stand; return s; }, get = (s, headers = s.held[0]) => server.fetch(new Request(SITE + AT, { headers }), s.env);
  try {
    let s = await fresh(); assert.equal((await get(s)).status, 200); asked = []; Date.now = () => clock() + 181 * DAY; await no(await get(s), 401, 'signed_out'); assert.equal(asked.length, 0, 'ran out'); Date.now = clock;
    s = await fresh(); const copy = { ...s.held[0] }; const end = await server.fetch(new Request(`${SITE}/live/session/end`, { method: 'POST', headers: { ...copy, origin: SITE, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, body: '{}' }), s.env); assert.equal(end.status, 200); asked = []; await no(await get(s, copy), 401, 'signed_out'); assert.equal(asked.length, 0, 'a kept copy of the cookie');
    s = await fresh(); Date.now = () => clock() + 6 * 60000; next = () => json({ ok: false }, 401); await no(await get(s), 403, 'not_commissioner'); next = () => json({ leagues: {} }); await server.fetch(new Request(`${SITE}/live/session`, { headers: { ...s.held[0], 'sec-fetch-site': 'same-origin' } }), s.env); next = () => json(YES); assert.equal((await get(s)).status, 503, 'MFL no longer knows this sign-in, so it isn’t used, whatever the league server says'); Date.now = clock;
    s = await fresh(); s.env.SIGN_IN_DB = { prepare() { throw Error('down'); } }; asked = []; const r = await get(s); assert.equal(r.status, 503); assert.doesNotMatch(await r.text(), /OI-|CRR-|UC-|DR-/); assert.equal(asked.length, 0, 'can’t be looked up is not a yes');
  } finally { Date.now = clock; globalThis.fetch = stand; }
});
test('no stored copy can stand in for the answer: never kept, nothing to compare it with, and the next person is asked about afresh', async () => {
  const first = await call({ headers: BOSS }); assert.equal(first.headers.get('cache-control'), 'private, no-store'); for (const h of ['etag', 'last-modified', 'expires', 'age']) assert.equal(first.headers.get(h), null, h);
  for (const extra of [{ 'if-none-match': '*' }, { 'if-modified-since': new Date().toUTCString() }, { range: 'bytes=0-20' }]) { const r = await call({ headers: { ...BOSS, ...extra } }); assert.equal(r.status, 200); assert.equal(await r.text(), review); await no(await call({ headers: { ...OTHER, ...extra } }), 403, 'not_commissioner'); await no(await call({ headers: extra }), 401, 'signed_out'); }
  const text = fs.readFileSync(path.join(APP, RELAY_SOURCE), 'utf8') + fs.readFileSync(path.join(APP, SIGN_IN_SOURCE), 'utf8'); assert.doesNotMatch(text, /\bcaches\b|cacheEverything|cacheTtl/);
});
test('the files themselves, asked for by name, give nothing: this server has no way to hand one out', async () => {
  for (const at of ['/_worker.js', '/live/_worker.js', '/live/../_worker.js', '/live/%2e%2e/_worker.js', '/live/commissioner_review.json', '/live/js/data/contract_history_book.js', '/live/commissioner/', '/live//commissioner/contract-history']) { asked = []; const r = await call({ headers: BOSS }, at); assert.ok([403, 404].includes(r.status), `${at} ${r.status}`); assert.doesNotMatch(await r.text(), /OI-|CRR-|UC-|DR-|Sample/, at); assert.equal(asked.length, 0, at); }
});
test('the page asks with the sign-in named in a header and nothing in the address', async () => {
  assert.deepEqual(relayAddress(`${SITE}/commissioner/contract-history?L=74598&MFL_USER_ID=abc`, SITE), { path: AT, viewer: 'abc' });
  let seen; const connect = createConnect({ server: SITE, ask: async (at, init) => { seen = [at, init]; return json({}); } }); await connect(`${SITE}/commissioner/contract-history?MFL_USER_ID=abc`); assert.equal(seen[0], AT); assert.equal(seen[1].method, 'GET'); assert.equal(seen[1].headers['X-UPS-Viewer'], 'abc'); assert.equal(seen[1].cache, 'no-store');
});
test('the build takes only the approved files, puts any text in safely, and knows the review when it sees it', async () => {
  assert.throws(() => withReview('no place for it', { review }), /no place/); assert.throws(() => readContractHistory(null), /private folder/); assert.throws(() => readContractHistory(path.join(os.tmpdir(), 'not-there')), /isn’t there/);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-history-')), put = (name, t) => { fs.writeFileSync(path.join(d, name), t); return createHash('sha256').update(t).digest('hex'); };
  try { const pin = { version: HISTORY_VERSION, book: put('owner_book.txt', SOURCED.book), review: put('commissioner_review.json', review), evidence: put('salary_evidence.json', JSON.stringify(SOURCED.evidence)) }, got = readContractHistory(d, pin); assert.equal(got.review, review); assert.deepEqual(Object.keys(got), ['book', 'review'], 'the evidence never reaches the build'); assert.throws(() => readContractHistory(d, { ...pin, evidence: undefined }), /isn’t the approved one/); const bent = put('owner_book.txt', SOURCED.book.replace('"h":"Ff"', '"h":"Fw"')); assert.throws(() => readContractHistory(d, { ...pin, book: bent }), /credit the wrong record/); put('owner_book.txt', SOURCED.book); put('commissioner_review.json', review + ' '); assert.throws(() => readContractHistory(d, pin), /isn’t the approved one/); } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const odd = 'a\'b\\c\n1|"x"\r\u2028\u2029${y}`</script>', back = (await import('data:text/javascript,' + encodeURIComponent(contractHistoryModule({ book: odd })))).CONTRACT_HISTORY_TEXT; assert.equal(back, odd); assert.equal(contractHistoryModule({ book: odd }).split('\n').length, 2);
  const marks = reviewMarks({ review }); assert.ok(marks.includes('"OI-901"') && marks.includes('"EE-901"') && marks.includes('"TN-901"'), 'a tag that wasn’t carried out is looked for in every page file too'); assert.ok(!marks.some((m) => madeUpHistory().includes(m)), 'the owners’ history holds none of it');
});

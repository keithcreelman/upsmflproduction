import test from 'node:test';
import assert from 'node:assert/strict';
import { createConnect, createSignInDoor, relayAddress, VIEWER_HEADER } from '../src/live/connect.js';
import { isConnectedBuild } from '../src/live/config.js';
const S = 'https://league.example';
test('a league read becomes this site’s own address, with the page’s name for the sign-in only in the header', async () => {
  const seen = []; const connect = createConnect({ server: S, ask: async (u, o) => { seen.push([u, o]); return { ok: true }; } });
  await connect(`${S}/api/me?L=1&MFL_USER_ID=secret%2Bvalue%3D`);
  const [u, o] = seen[0];
  assert.equal(u, '/live/api/me?L=1'); assert.equal(o.headers[VIEWER_HEADER], encodeURIComponent('secret+value=')); assert.doesNotMatch(u, /secret|MFL_USER_ID/);
  await connect(`${S}/api/standings?L=1&MFL_USER_ID=secret`);
  assert.equal(seen[1][0], '/live/api/standings?L=1'); assert.equal(VIEWER_HEADER in seen[1][1].headers, false);
  assert.equal(o.method, 'GET'); assert.equal(o.redirect, 'error'); assert.equal(o.credentials, 'same-origin');
});
test('a send, a body, another server and an odd address are refused before anything is asked', async () => {
  let asked = 0; const connect = createConnect({ server: S, ask: async () => { asked++; } });
  for (const o of [{ method: 'POST' }, { method: 'delete' }, { method: 'PUT' }, { body: 'x' }]) await assert.rejects(connect(`${S}/api/me`, o), { code: 'sends_off', local: true });
  for (const a of ['https://other.example/api/me', 'http://league.example/api/me', 'https://u:p@league.example/', `${S}/a#x`, 'nope', '']) await assert.rejects(connect(a), { code: 'address' });
  assert.equal(asked, 0); assert.equal(relayAddress('//league.example/x', S), null);
});
test('a failed request never repeats the address or whose it was', async () => {
  const connect = createConnect({ server: S, ask: async (u, o) => { throw new Error(`${u} ${o.headers[VIEWER_HEADER]}`); } });
  await assert.rejects(connect(`${S}/api/me?MFL_USER_ID=secret`), (e) => { assert.doesNotMatch(String(e.message) + e.stack, /secret|api\/me/); return true; });
});
test('told "not signed in" about an owner’s own read, the page hears of it; about a public one, it doesn’t', async () => {
  let told = 0; const connect = createConnect({ server: S, ask: async () => ({ ok: false, status: 401 }), onSignedOut: () => { told++; } });
  await connect(`${S}/api/standings?L=1&MFL_USER_ID=x`); await connect(`${S}/api/me?L=1`); assert.equal(told, 0); await connect(`${S}/api/me?L=1&MFL_USER_ID=x`); assert.equal(told, 1);
});
test('signing in: the password is in the body of one POST to this site and nowhere else, and only a clear answer counts', async () => {
  const seen = []; let next = () => new Response('{"ok":true,"state":"in","fid":"0001","who":"x"}'); const door = createSignInDoor({ server: S, ask: async (u, o) => { seen.push([u, o]); return next(); } });
  assert.deepEqual(await door.signIn('me', 'pass+w=rd'), { ok: true, state: 'in', fid: '0001', who: 'x' }); await door.who(); next = () => new Response('{"ok":true,"state":"out","ended":false}'); assert.equal(await door.signOut(), true);
  assert.deepEqual(seen.map(([u, o]) => [o.method, u, o.body]), [['POST', '/live/session', '{"username":"me","password":"pass+w=rd"}'], ['GET', '/live/session', undefined], ['POST', '/live/session/end', '{}']]);
  for (const [, o] of seen) { assert.equal(o.redirect, 'error'); assert.equal(o.credentials, 'same-origin'); assert.equal(o.cache, 'no-store'); assert.doesNotMatch(JSON.stringify(o.headers), /pass/); }
  for (const odd of [() => new Response('<html>'), () => new Response('null'), () => new Response('{}'), () => new Response('{"state":5}'), () => { throw new Error('pass+w=rd'); }]) { next = odd; assert.deepEqual(await door.signIn('me', 'x'), { state: 'unknown' }); assert.deepEqual(await door.who(), { state: 'unknown' }); assert.equal(await door.signOut(), false); }
  assert.equal(createSignInDoor({ server: '', ask: async () => {} }), null);
});
test('only the private build stamped read-only is connected', () => {
  assert.equal(createConnect({ server: '', ask: async () => {} }), null);
  for (const s of [undefined, {}, { network: 'none', tier: 'hosted-snapshot-candidate' }, { network: 'read-only', tier: 'simulated' }, { network: 'read-only' }]) assert.equal(isConnectedBuild(s), false);
  assert.equal(isConnectedBuild({ network: 'read-only', tier: 'hosted-snapshot-candidate' }), true);
});

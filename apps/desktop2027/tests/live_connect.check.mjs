import test from 'node:test';
import assert from 'node:assert/strict';
import { createConnect, relayAddress, SIGN_IN_HEADER } from '../src/live/connect.js';
import { isConnectedBuild } from '../src/live/config.js';
const S = 'https://league.example';
test('a league read becomes this site’s own address, with the sign-in only in the header', async () => {
  const seen = []; const connect = createConnect({ server: S, ask: async (u, o) => { seen.push([u, o]); return { ok: true }; } });
  await connect(`${S}/api/me?L=1&MFL_USER_ID=secret%2Bvalue%3D`);
  const [u, o] = seen[0];
  assert.equal(u, '/live/api/me?L=1'); assert.equal(o.headers[SIGN_IN_HEADER], encodeURIComponent('secret+value=')); assert.doesNotMatch(u, /secret|MFL_USER_ID/);
  await connect(`${S}/api/standings?L=1&MFL_USER_ID=secret`);
  assert.equal(seen[1][0], '/live/api/standings?L=1'); assert.equal(SIGN_IN_HEADER in seen[1][1].headers, false);
  assert.equal(o.method, 'GET'); assert.equal(o.redirect, 'error'); assert.equal(o.credentials, 'same-origin');
});
test('a send, a body, another server and an odd address are refused before anything is asked', async () => {
  let asked = 0; const connect = createConnect({ server: S, ask: async () => { asked++; } });
  for (const o of [{ method: 'POST' }, { method: 'delete' }, { method: 'PUT' }, { body: 'x' }]) await assert.rejects(connect(`${S}/api/me`, o), { code: 'sends_off', local: true });
  for (const a of ['https://other.example/api/me', 'http://league.example/api/me', 'https://u:p@league.example/', `${S}/a#x`, 'nope', '']) await assert.rejects(connect(a), { code: 'address' });
  assert.equal(asked, 0); assert.equal(relayAddress('//league.example/x', S), null);
});
test('a failed request never repeats the address or the sign-in', async () => {
  const connect = createConnect({ server: S, ask: async (u, o) => { throw new Error(`${u} ${o.headers[SIGN_IN_HEADER]}`); } });
  await assert.rejects(connect(`${S}/api/me?MFL_USER_ID=secret`), (e) => { assert.doesNotMatch(String(e.message) + e.stack, /secret|api\/me/); return true; });
});
test('only the private build stamped read-only is connected', () => {
  assert.equal(createConnect({ server: '', ask: async () => {} }), null);
  for (const s of [undefined, {}, { network: 'none', tier: 'hosted-snapshot-candidate' }, { network: 'read-only', tier: 'simulated' }, { network: 'read-only' }]) assert.equal(isConnectedBuild(s), false);
  assert.equal(isConnectedBuild({ network: 'read-only', tier: 'hosted-snapshot-candidate' }), true);
});

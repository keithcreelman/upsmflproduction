// Player details asked for in groups: each group keeps its own answer. The reads layer is used directly, with a made-up league; no page is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSession } from '../src/live/session.js';
import { createReads } from '../src/live/reads.js';

function world() {
  const asked = [], kept = new Map(), env = { location: new URL('https://site.example/'), history: { replaceState() {} }, addEventListener() {}, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) } };
  const connect = async (address) => {
    const q = new URL(address).searchParams, ids = q.get('PLAYERS') ?? q.get('P'), of = (id) => ({ id, name: `Player ${id}`, birthdate: String(Number(id) * 1000) });
    asked.push(ids); return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ players: { player: String(ids).split(',').map(of) } }) };
  };
  const now = () => 1e12, session = openSession({ env, config: { workerBase: 'https://league.example', leagueId: '74598', season: '2026' }, connect, now });
  return { asked, reads: createReads({ phone: session.phone, now }) };
}
const who = (r) => Object.keys(r.data.players);

test('two groups of players each get their own details, asked for together or one after the other', async () => {
  const { reads, asked } = world(), first = await reads.load('playerBios', { ids: '11,12' }), second = await reads.load('playerBios', { ids: '13,14' });
  assert.deepEqual([first.state, second.state], ['ready', 'ready']); assert.deepEqual(who(first), ['11', '12']); assert.deepEqual(who(second), ['13', '14']); assert.equal(second.data.players['13'].birthdate, '13000');
  const [a, b] = await Promise.all([reads.load('playerBios', { ids: '21' }), reads.load('playerBios', { ids: '22' })]); assert.deepEqual([who(a), who(b)], [['21'], ['22']]);
  assert.deepEqual(asked, ['11,12', '13,14', '21', '22']);
});
test('a group asked for again comes from what was kept, not from another group', async () => {
  const { reads, asked } = world(); await reads.load('playerBios', { ids: '11,12' }); await reads.load('playerBios', { ids: '13,14' });
  assert.deepEqual(who(await reads.load('playerBios', { ids: '11,12' })), ['11', '12']); assert.equal(asked.length, 2, 'nothing was read twice');
  assert.deepEqual(who(reads.snapshot('playerBios', { ids: '13,14' })), ['13', '14']);
});

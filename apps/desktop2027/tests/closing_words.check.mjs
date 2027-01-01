// "Days left" on contract deadlines counts calendar days in Eastern time, like the league calendar beside it on Home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { leftWords } from '../src/components/front_office/desk.js';
import { ownOr, your } from '../src/components/kit/own.js';
import { setLive } from '../src/components/kit/act.js';
const at = (s) => Date.parse(s);
test('days left are calendar days in Eastern time, then hours', () => {
  const closes = at('2026-12-31T09:00:00-05:00');
  assert.equal(leftWords(closes, at('2026-12-27T08:00:00-05:00')), '4 days left'); assert.equal(leftWords(closes, at('2026-12-27T23:30:00-05:00')), '4 days left', 'the same day, later on');
  assert.equal(leftWords(closes, at('2026-12-29T08:59:00-05:00')), '2 days left'); assert.equal(leftWords(closes, at('2026-12-30T09:00:00-05:00')), '24 h 0 min left'); assert.equal(leftWords(closes, closes), 'closed');
});
test('only the signed-in owner of a team reads "your"', () => {
  const as = (session, fn) => { setLive(session && { connected: true, session: { current: () => session, subscribe() {} } }); try { return fn(); } finally { setLive(null); } }, words = () => [ownOr('0008', 'You', 'This team'), your('0008', 'Your 2027 picks')];
  assert.deepEqual(as({ state: 'in', signedIn: true, fid: '0008' }, words), ['You', 'Your 2027 picks']);
  for (const other of [null, { state: 'signed_out', signedIn: false, fid: '' }, { state: 'in', signedIn: true, fid: '0001' }]) assert.deepEqual(as(other, words), ['This team', 'This team’s 2027 picks']);
});

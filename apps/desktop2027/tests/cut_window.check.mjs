// The cut window as the server gives it (released January 1, 2027): the app shows the server's own words, never offers a cut it says is closed, and says
// nothing of its own when there is no answer and the copy is connected.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCutWindow, cutStop, OLD_COPY } from '../src/data/cut_window.js';
import { setLeagueAnswers, leagueWide } from '../src/data/league_answers.js';

const said = (state, title, message) => ({ ok: true, state, title, message });
test('open, closed and unknown are read, with the server’s words unchanged', () => {
  assert.equal(readCutWindow(said('open', 'Cuts are open', '')).state, 'open');
  assert.equal(readCutWindow(said('closed', 'Cuts are closed for the 2026 season', 'They reopen after rollover.')).sentence, 'Cuts are closed for the 2026 season. They reopen after rollover.');
  assert.equal(readCutWindow(said('unknown', 'Cuts are on hold', 'MFL could not be read.')).state, 'unknown');
  for (const bad of [null, {}, { ok: false, state: 'open' }, said('maybe', 'x', 'y')]) assert.throws(() => readCutWindow(bad));
});
test('a copy that is not connected says closed once the season is over, and nothing before', () => {
  assert.equal(leagueWide('cutWindow'), null);
  assert.equal(cutStop(false), null);
  assert.equal(cutStop(true), OLD_COPY);
});
test('a connected copy says exactly what the league says, and nothing of its own without an answer', () => {
  let answer = null;
  setLeagueAnswers((name) => (name === 'cutWindow' ? answer : null));
  try {
    assert.equal(cutStop(true), null);
    answer = readCutWindow(said('closed', 'Closed', 'Reopens later.')); assert.equal(cutStop(false), 'Closed. Reopens later.');
    answer = readCutWindow(said('open', 'Open', '')); assert.equal(cutStop(true), null);
  } finally { setLeagueAnswers(null); }
});

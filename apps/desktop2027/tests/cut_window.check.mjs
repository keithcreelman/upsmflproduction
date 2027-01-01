// The cut window as the server gives it (released January 1, 2027): the app shows the server's own words, never offers a cut it says is closed, and a connected
// page with no answer puts cuts on hold and says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCutWindow, cutStop, setCutReading, OLD_COPY, CHECKING, NO_ANSWER } from '../src/data/cut_window.js';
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
test('a connected copy says what the league says, and puts cuts on hold while it has no answer', () => {
  let answer = null, read = null;
  setLeagueAnswers((name) => (name === 'cutWindow' ? answer : null)); setCutReading(() => read);
  try {
    assert.equal(cutStop(false), CHECKING);                                             // not asked yet
    read = { state: 'loading' }; assert.equal(cutStop(false), CHECKING);
    for (const state of ['failed', 'unavailable']) { read = { state, failed: true }; assert.equal(cutStop(false), NO_ANSWER); }   // a failed read, and a server without the route
    answer = readCutWindow(said('open', 'Open', '')); read = { state: 'ready' }; assert.equal(cutStop(true), null);
    read = { state: 'stale' }; assert.equal(cutStop(false), null);                      // only old: it is asked again, and stands meanwhile
    read = { state: 'stale', failed: true }; assert.equal(cutStop(false), NO_ANSWER);   // an "open" that couldn't be checked again is no answer
    answer = readCutWindow(said('closed', 'Closed', 'Reopens later.')); assert.equal(cutStop(false), 'Closed. Reopens later.');   // a "closed" stays, failed or not
    for (const words of [CHECKING, NO_ANSWER]) assert.match(words, /^Cuts are on hold/);
  } finally { setLeagueAnswers(null); setCutReading(null); }
});

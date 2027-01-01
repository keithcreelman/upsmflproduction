// Back brings a page back as it was left (core/view_state.js): choices kept by step of the browser's history, for one person, for this visit only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { APP, srcFiles, read, rel } from './lib/files.mjs';
import { enterStep, followState, forgetSteps, viewState } from '../src/core/view_state.js';
import { setWhose, whoseChanged } from '../src/core/whose.js';

const START = { list: 'recent', query: '', shown: 50, sort: { key: 'ppg', dir: 'desc' } };
test('a step comes back as it was left, and the same page opened again starts fresh', () => {
  forgetSteps(); assert.equal(enterStep('a'), false);
  const first = viewState('market', START); assert.deepEqual([first.now, first.back], [START, false]);
  first.put({ list: 'next', shown: 100, sort: { key: 'name', dir: 'asc' } });
  assert.equal(viewState('market', START).now.list, 'next', 'drawn again with new data: nothing moves');
  enterStep('b'); assert.deepEqual(viewState('market', START).now, START, 'opened by a link');
  assert.equal(enterStep('a'), true); const again = viewState('market', START); assert.equal(again.back, true);
  assert.deepEqual(again.now, { list: 'next', query: '', shown: 100, sort: { key: 'name', dir: 'asc' } });
});
test('a page can’t change what another step keeps, and a late one writes to its own', () => {
  forgetSteps(); enterStep('a'); const a = viewState('x', START), sort = { key: 'age', dir: 'asc' }; a.put({ sort }); sort.key = 'changed'; assert.equal(viewState('x', START).now.sort.key, 'age', 'a copy is kept');
  enterStep('b'); a.put({ query: 'late' }); assert.equal(viewState('x', START).now.query, ''); enterStep('a'); assert.equal(viewState('x', START).now.query, 'late');
});
test('only what the view said it keeps is kept', () => {
  forgetSteps(); enterStep('a'); viewState('x', START).put({ query: 'a', bid: 5000, notes: 'mine' }); assert.deepEqual(Object.keys(viewState('x', START).now), Object.keys(START));
  viewState('y', { f: null }).put({ f: () => 1 }); assert.equal(viewState('y', { f: null }).now.f, null, 'what can’t be copied is left out');
});
test('choices a file keeps for the visit go back to how they were at that step', () => {
  forgetSteps(); const view = { pos: 'WR', sort: { key: 'up' } }, byTeam = new Map(); followState('t:view', view); followState('t:map', byTeam);
  enterStep('a'); view.pos = 'QB'; view.sort.key = 'age'; view.extra = 1; byTeam.set('0001', { tag: 'all' });
  enterStep('b'); assert.equal(view.pos, 'QB', 'going forward changes nothing'); view.pos = 'TE'; view.sort = { key: 'name' }; byTeam.set('0001', { tag: 'one' }); byTeam.set('0002', {});
  enterStep('a'); assert.deepEqual(view, { pos: 'QB', sort: { key: 'age' }, extra: 1 }); assert.deepEqual([...byTeam], [['0001', { tag: 'all' }]]);
  enterStep('b'); assert.equal(view.pos, 'TE', 'and Forward again');
});
test('one person’s choices are gone at sign-out and never shown to the next', () => {
  let who = ''; setWhose(() => who); try {
    forgetSteps(); const view = { pos: 'all' }; followState('t:whose', view); enterStep('a'); viewState('x', START).put({ query: 'before' });
    who = '0001'; whoseChanged(); assert.equal(viewState('x', START).now.query, 'before', 'the same person, now signed in');
    const mine = viewState('x', START); mine.put({ query: 'mine' }); view.pos = 'QB'; enterStep('b'); view.pos = 'TE';
    who = '0002'; whoseChanged(); assert.equal(view.pos, 'all'); mine.put({ query: 'too late' });
    assert.equal(enterStep('a'), false); assert.deepEqual([viewState('x', START).now.query, view.pos], ['', 'all']);
    viewState('x', START).put({ query: 'second' }); who = ''; whoseChanged(); assert.equal(enterStep('a'), false); assert.equal(viewState('x', START).now.query, '');
  } finally { setWhose(null); forgetSteps(); }
});
test('the oldest steps go first, and coming back to one keeps it', () => {
  forgetSteps(); enterStep('keep'); for (let i = 0; i < 40; i += 1) enterStep(`x${i}`); assert.equal(enterStep('keep'), true); for (let i = 40; i < 90; i += 1) enterStep(`x${i}`);
  assert.equal(enterStep('keep'), true); assert.equal(enterStep('x1'), false);
});
test('it is held in memory only, and nothing somebody sends or types in a window takes part', () => {
  const text = read(join(APP, 'src/core/view_state.js')); assert.doesNotMatch(text, /localStorage|sessionStorage|createStore|fetch\(/);
  const uses = srcFiles('.js').filter((f) => rel(f) !== 'src/core/view_state.js' && /\b(?:viewState|followState)\(/.test(read(f))).map(rel);
  assert.ok(uses.length > 25, 'the shared memory is used across the site');
  const SENDS = /bid_page|bid_drafts|bids\.js|trade_(?:builder|offers|drafts|sample)|trades\.js|front_office|commissioner|dialog|votes|settings|live\/|account/;
  assert.deepEqual(uses.filter((f) => SENDS.test(f)), []);
});

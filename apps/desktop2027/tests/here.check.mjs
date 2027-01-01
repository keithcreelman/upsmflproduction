// What a window is opened for, compared before anything is checked or sent (src/core/here.js). Any difference, or no note at all, means no.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP } from './lib/files.mjs';
import { arrived, dataMark, hereNow, movedOn, notHere } from '../src/core/here.js';
import { setFranchise, state } from '../src/core/app_state.js';
import { setWhose } from '../src/core/whose.js';

test('nothing changed: a move may go on; another page, visit, person, team or no note at all: it may not', () => {
  const at = (hash) => { globalThis.location = { hash }; }, was = state.franchiseId; let who = '0008';
  try {
    at('#/player/1'); setWhose(() => who); const from = hereNow(); assert.equal(movedOn(from), null); assert.equal(notHere(from), null);
    at('#/home'); assert.equal(movedOn(from), 'page'); assert.match(notHere(from), /You left the page/); at('#/player/1'); assert.equal(notHere(from), null, 'the page hasn’t opened again yet');
    who = '0001'; assert.equal(movedOn(from), 'person'); who = ''; assert.equal(movedOn(from), 'person'); who = '0008';
    setFranchise(was === '0002' ? '0003' : '0002'); assert.equal(movedOn(from), 'team'); state.franchiseId = was; assert.equal(movedOn(from), null);
    arrived(); assert.equal(movedOn(from), 'page', 'the same address, opened again');
    for (const none of [null, undefined, '', 0, true]) assert.match(notHere(none), /You left the page/);
    assert.match(notHere({}), /You left/); assert.match(notHere({ ...hereNow(), data: 'another copy' }), /rosters or contracts were updated/);
  } finally { delete globalThis.location; setWhose(null); state.franchiseId = was; }
});
test('the data a move rests on: rosters, contracts, the season and the week count; live scores and read times don’t', () => {
  const league = { season: 2026, rosters: { week: 17, rows: [{ playerId: '1', franchiseId: '0001', rosterStatus: 'ROSTER' }] }, contracts: { season: 2026, rows: [{ playerId: '1', currentSalary: 5 }], summaries: [] }, live: { teams: 1 }, liveWeek: { week: 17 } }, mark = dataMark(league);
  assert.equal(dataMark({ ...league, live: { teams: 2 }, liveWeek: null }), mark); assert.equal(dataMark(null), '');
  for (const other of [{ season: 2027 }, { rosters: { ...league.rosters, week: 18 } }, { rosters: { ...league.rosters, rows: [] } }, { contracts: { ...league.contracts, rows: [{ playerId: '1', currentSalary: 6 }] } }, { contracts: { ...league.contracts, season: 2027 } }]) assert.notEqual(dataMark({ ...league, ...other }), mark);
});
test('there is one place that opens a window and one that sends, and both ask', () => {
  const walk = (dir) => fs.readdirSync(`${APP}/${dir}`, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.js') ? [`${dir}/${e.name}`] : [])), read = (f) => fs.readFileSync(`${APP}/${f}`, 'utf8'), files = walk('src');
  assert.deepEqual(files.filter((f) => /udlg-layer'? *\}|class: *'udlg/.test(read(f))), ['src/components/dialog/dialog.js'], 'no page makes a window of its own');
  assert.deepEqual(files.filter((f) => /actions\.send\(|actions\.prepare\(/.test(read(f).replace(/^\s*(\/\/|\*).*$/gm, ''))), ['src/components/kit/act.js'], 'and none sends by itself');
  assert.match(read('src/components/kit/act.js'), /live\.actions\.send\(plan, why\)/);
});

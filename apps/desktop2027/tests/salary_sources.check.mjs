// Where each past salary comes from, for good: a credit needs its record, and a record that states a salary has to get the credit. See scripts/lib/salary_sources.mjs.
// Made-up steps prove the rules on any computer. The real history runs where the private folder is, and every build runs it again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkSalarySources, proveSalarySources, says, wrongCredit, wrongMark } from '../scripts/lib/salary_sources.mjs';
import { CONTRACT_HISTORY_PIN } from '../scripts/lib/contract_history_pin.mjs';

// One two-year deal: $12K then $22K. He was won for $17K. Each test adds the records it needs.
const step = (more = {}) => ({ kind: 'Contract agreement', pay: { 2012: 12, 2013: 22 }, first: 2012, own: [], due: {}, bid: 17, mfl: {}, now: {}, agreed: {}, text: [], from: { 2012: 'worked out', 2013: 'worked out' }, ...more });
const post = (words, more) => ({ ref: 't1 post 1', at: '2012-08-03', words, ...more }), right = (on, e, season = 2013, same = false, later = []) => assert.equal(wrongCredit(on, same, e, season, later), null), wrong = (on, e, say, season = 2013, same = false, later = []) => assert.match(wrongCredit(on, same, e, season, later) ?? 'nothing wrong', say);

test('a number in a filing is pay only when it is written as pay', () => {
  for (const [words, amount] of [['12k then 22k', 22], ['3 x 1', 1], ['$1 X 3', 1], ['(8,8,8)', 8], ['loaded..17,12,4..', 17], ['$22,000', 22], ['27.5', 27.5], ['25k 15k', 15]]) assert.ok(says(words, amount), `${words}: ${amount}`);
  for (const [words, amount] of [['3 years', 3], ['1yr extension', 1], ['2 yrs backloaded', 2], ['for 2013', 13], ['1st year', 1], ['117k', 17], ['8.5 towards my cap', 8], ['8.5 towards my cap', 5], ['', 1]]) assert.ok(!says(words, amount), `${words}: ${amount}`);
});
test('the team’s own filing gets the credit whenever it states the salary, whatever MFL shows', () => {
  const said = step({ own: [post('this year @ 12, next year @ 22')], mfl: { 2012: 12, 2013: 22 }, text: [12, 22], from: { 2012: 'record', 2013: 'record' } });
  right('filing', said, 2013, true); for (const on of ['mflOpen', 'mfl', 'mflText', 'worked', 'rule', 'bid', 'due', 'ruling', 'reply']) wrong(on, said, /the team’s filing states it/);
  right('filing', step({ own: [{ ref: 'form', at: '', amounts: { 2012: 12, 2013: 22 } }] })); wrong('filing', step({ own: [post('2 years, back loaded')] }), /no such record states it/); wrong('filing', step(), /no such record states it/);
});
test('a filing read by eye counts for the seasons it was read to state, and a coincidence has to be written down', () => {
  const read = step({ own: [post('12 now. The rest is up to you, not 22', { by: 'team', read: { 2012: 12 } })] }); right('filing', read, 2012); right('worked', read, 2013);
  const chance = [post('22 is my favorite number')]; wrong('worked', step({ own: chance }), /the team’s filing states it/); right('worked', step({ own: chance, not_said: 'A favorite number.' }));
});
test('the commissioner’s reply, a ruling and a calculation are three different things', () => {
  const reply = step({ own: [post('2 years, back loaded'), post('(12, 22)', { by: 'reply', read: { 2012: 12, 2013: 22 } })] }), ruled = step({ agreed: { 2013: [22, 'Ruling', 'a ruling'] } });
  right('reply', reply); for (const on of ['ruling', 'filing', 'worked']) wrong(on, reply, /the commissioner’s reply states it/); right('ruling', ruled); wrong('worked', ruled, /a ruling states it/); wrong('ruling', step(), /no such record/); wrong('reply', step(), /no such record/);
  wrong('ruling', step({ agreed: { 2013: [22, 'Declared', 'a log'] } }), /no such record/); wrong('ruling', step({ agreed: { 2013: [20, 'Ruling', 'a ruling'] } }), /no such record/);
  right('worked', step()); right('rule', step({ from: { 2013: 'rule' } })); wrong('rule', step(), /no such record/);
});
test('what he was already due is credited to the step that set it, and his winning bid to the first season it paid', () => {
  const due = step({ kind: 'Extension', due: { 2012: 12 } }); right('due', due, 2012); wrong('worked', due, /already due states it/, 2012); wrong('due', due, /no such record/, 2013);
  const flat = step({ pay: { 2012: 17, 2013: 17 } }); right('bid', flat, 2012); wrong('worked', flat, /his winning bid states it/, 2012); right('worked', flat, 2013); wrong('bid', flat, /no such record/, 2013); right('bid', { ...flat, mfl: { 2013: 17 } }, 2013, true);
});
test('what the commissioner’s log worked out from a filing is the log’s, never the team’s, and MFL’s record comes after it', () => {
  const log = step({ own: [{ ref: 'form', at: '', amounts: {} }], sheet: [{ ref: 'log', at: '', amounts: { 2012: 12, 2013: 22 } }], mfl: { 2013: 22 }, from: { 2012: 'filed', 2013: 'record' } });
  right('log', log, 2013, true); right('log', log, 2012); wrong('filing', log, /no such record states it.*the commissioner’s log states it/, 2013, true); for (const on of ['mflOpen', 'worked']) wrong(on, log, /the commissioner’s log states it/, 2012); wrong('log', step(), /no such record/);
  right('filing', { ...log, own: [{ ref: 'form', at: '', amounts: { 2013: 22 } }] }, 2013, true); right('due', { ...log, due: { 2012: 12 } }, 2012);      // the row's own number, or the step before, still comes first
});
test('worked out is the last word: not when MFL shows it, and not when the rule pays every year of a Mid-Year Multi the same', () => {
  wrong('worked', step({ mfl: { 2013: 22 } }), /no such record/, 2013, true); const mym = step({ kind: 'Mid-Year Multi', pay: { 2012: 1, 2013: 1, 2014: 1 }, from: { 2012: 'record', 2013: 'worked out', 2014: 'rule' } }); right('rule', mym, 2013); wrong('worked', mym, /no such record/, 2013);
});
test('a tag shows no credit, and its reconstructed mark is still checked: never on a price a post or the winning bid gives', () => {
  const tag = (more) => step({ kind: 'Tag', pay: { 2012: 2 }, bid: 1, from: { 2012: 'record' }, ...more });
  for (const known of [{ agreed: { 2012: [2, 'Executed', 'reply'] } }, { from: { 2012: 'filed' } }, { mfl: { 2012: 2 } }, { now: { 2012: 2 } }]) { assert.equal(wrongMark(false, tag(known), 2012), null); assert.match(wrongMark(true, tag(known), 2012), /a record states it/); }
  assert.equal(wrongMark(true, tag(), 2012), null); assert.match(wrongMark(false, tag(), 2012), /not marked reconstructed/);
});
test('MFL gets the credit only when nothing else states it, and is said to agree only when it does', () => {
  const only = step({ mfl: { 2013: 22 }, from: { 2013: 'record' } }); right('mfl', only); wrong('mfl', { ...only, filing: true }, /as if no filing were on hand/); wrong('worked', only, /no such record/, 2013, true); wrong('mflOpen', only, /no such record/); right('mflOpen', { ...only, own: [post('2 years, back loaded')] }); wrong('mfl', step(), /no such record/); wrong('mflText', step(), /no such record/); right('mflText', step({ text: [22] }));
  const both = step({ own: [post('12, 22')], mfl: { 2013: 22 } }); wrong('filing', both, /doesn’t say so/); wrong('filing', step({ own: [post('12, 22')] }), /and it doesn’t/, 2013, true); wrong('mfl', only, /agrees with itself/, 2013, true);
  right('filing', both, 2013, false, [30, 22]); right('filing', both, 2013, true, [30]);      // a later change came back to the amount, so MFL's season row may be the later one
  wrong('something new', step(), /doesn’t know/);
});

const dir = process.env.UPS_CONTRACT_HISTORY;
if (dir) test('the real history: every salary credits the record that states it, and moving any credit that has an owner is caught', () => {
  const book = fs.readFileSync(path.join(dir, 'owner_book.txt'), 'utf8'), evidence = JSON.parse(fs.readFileSync(path.join(dir, 'salary_evidence.json'), 'utf8')), { checked, marks, wrong: found } = checkSalarySources(book, evidence);
  assert.deepEqual(found, []); assert.equal(checked, 4723); assert.ok(marks >= 120, String(marks)); assert.equal(proveSalarySources(dir, book, CONTRACT_HISTORY_PIN.evidence), checked);
  // every credit in turn given to a record that isn't its own: a filing to MFL's record, a bid to a calculation, a ruling to a filing, and so on
  const moved = { f: 'g', F: 'g', k: 'c', K: 'C', c: 'f', C: 'F', p: 'w', P: 'W', l: 'f', L: 'F', b: 'f', B: 'F', d: 'f', D: 'F' }; let steps = 0;
  const bent = book.replace(/("g":\{[^{}]*?"h":")([a-zA-Z]+)"/g, (all, before, h) => { const out = [...h].map((c) => moved[c] ?? c).join(''); if (out !== h) steps++; return `${before}${out}"`; }), after = checkSalarySources(bent, evidence), owned = [...book.matchAll(/"g":\{[^{}]*?"h":"([a-zA-Z]+)"/g)].flatMap((m) => [...m[1]]).filter((c) => moved[c]).length;
  assert.ok(steps > 1000, String(steps)); assert.ok(after.wrong.filter((w) => !/marked reconstructed/.test(w)).length >= owned, `${after.wrong.length} of ${owned}`);
  assert.throws(() => proveSalarySources(dir, bent, CONTRACT_HISTORY_PIN.evidence), /credit the wrong record/); assert.throws(() => proveSalarySources(dir, book, 'f'.repeat(64)), /isn’t the approved one/);
});
test('the build can’t skip it: the evidence is pinned, a folder without it is refused, and none of it is in this repository', () => {
  assert.match(CONTRACT_HISTORY_PIN.evidence, /^[0-9a-f]{64}$/); assert.throws(() => proveSalarySources('/nowhere', '', CONTRACT_HISTORY_PIN.evidence), /isn’t there/);
  assert.match(fs.readFileSync(new URL('../scripts/lib/contract_history_snapshot.mjs', import.meta.url), 'utf8'), /\n proveSalarySources\(dir,book,pin\.evidence\);/); assert.deepEqual(checkSalarySources('{}\n', {}).wrong, ['no salary in this history credits a record']);
});

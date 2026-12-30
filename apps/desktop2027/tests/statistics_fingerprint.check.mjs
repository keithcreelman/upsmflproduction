// Every change to the statistics file's fingerprint, proven rather than said: take out what the change added and the file must have the approved fingerprint it had before, byte for byte.
// The history is written up in STATISTICS_FINGERPRINT.md. A new fingerprint needs a new line here, with a proof of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { APP } from './lib/files.mjs';
import { readStatistics, statisticsModule } from '../scripts/lib/statistics_snapshot.mjs';

const print = (book) => createHash('sha256').update(statisticsModule(book)).digest('hex');
const APPROVED = '20f0264fff2a6895006c84eb914a2a1bfaace432bbdaaf7083b561b79c06fb6a', WITH_EFFICIENCY = 'd1df5d729be1a59d6625f1a51cb95f3337de57732ef582fe185d4a2d112068b8',
  NOW = '483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e';

test('December 27, 2026: efficiency was added, and every statistic approved before it is unchanged', () => {
  const { red_zone, ...then } = readStatistics(APP), { efficiency, ...before } = then; assert.equal(efficiency.season, 2026);
  assert.equal(print(before), APPROVED, 'without the added section it is the file approved before'); assert.equal(print(then), WITH_EFFICIENCY);
  const changed = structuredClone(before); changed.seasons[2025].players[0][3][0] = 99.9; assert.notEqual(print(changed), APPROVED, 'one score changed would show');
});
test('December 30, 2026: red-zone rushing was added, and the file without it is the one approved on December 27', () => {
  const now = readStatistics(APP), { red_zone, ...before } = now; assert.equal(red_zone.season, 2026); assert.deepEqual(red_zone.fields, ['in20', 'in10', 'in5', 'td', 'team20', 'kneels']);
  assert.equal(print(before), WITH_EFFICIENCY, 'without the added section it is the file approved before'); assert.equal(print(now), NOW);
  const changed = structuredClone(before); changed.efficiency.players[0][1][0][1] += 1; assert.notEqual(print(changed), WITH_EFFICIENCY, 'one play changed would show');
  // the saved file itself, not only what is made from it: the section is the last thing in it, and the text before it is untouched
  const text = readFileSync(new URL('../captures/statistics.json', import.meta.url), 'utf8'), at = text.indexOf(',"red_zone":'); assert.equal(createHash('sha256').update(text.slice(0, at) + '}\n').digest('hex'), 'cea4d957fcb8be4746bbffe7c664b8e3a2a74c149f5337546f61eeb99d18198a');
});
test('the uploader still refuses any other statistics file', () => {
  const uploader = readFileSync(new URL('../scripts/deploy_hosted_snapshot.mjs', import.meta.url), 'utf8');
  assert.match(uploader, new RegExp(`statisticsSha256:'${NOW}'`)); assert.match(uploader, /sha256\(read\(STATISTICS_PATH\)\)!==pin\.statisticsSha256[\s\S]{0,200}refuse\('statistics differ from the approved ones/);
});

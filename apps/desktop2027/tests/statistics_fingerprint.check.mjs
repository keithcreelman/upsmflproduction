// Every change to the statistics file's fingerprint, proven rather than said: take out what the change added and the file must have the approved fingerprint it had before, byte for byte.
// The history is written up in STATISTICS_FINGERPRINT.md. A new fingerprint needs a new line here, with a proof of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { APP } from './lib/files.mjs';
import { readStatistics, statisticsModule } from '../scripts/lib/statistics_snapshot.mjs';

const print = (book) => createHash('sha256').update(statisticsModule(book)).digest('hex');
const APPROVED = '20f0264fff2a6895006c84eb914a2a1bfaace432bbdaaf7083b561b79c06fb6a', NOW = 'd1df5d729be1a59d6625f1a51cb95f3337de57732ef582fe185d4a2d112068b8';

test('December 27, 2026: efficiency was added, and every statistic approved before it is unchanged', () => {
  const now = readStatistics(APP), { efficiency, ...before } = now; assert.equal(efficiency.season, 2026);
  assert.equal(print(before), APPROVED, 'without the added section it is the file approved before'); assert.equal(print(now), NOW);
  const changed = structuredClone(before); changed.seasons[2025].players[0][3][0] = 99.9; assert.notEqual(print(changed), APPROVED, 'one score changed would show');
});
test('the uploader still refuses any other statistics file', () => {
  const uploader = readFileSync(new URL('../scripts/deploy_hosted_snapshot.mjs', import.meta.url), 'utf8');
  assert.match(uploader, new RegExp(`statisticsSha256:'${NOW}'`)); assert.match(uploader, /sha256\(read\(STATISTICS_PATH\)\)!==pin\.statisticsSha256[\s\S]{0,200}refuse\('statistics differ from the approved ones/);
});

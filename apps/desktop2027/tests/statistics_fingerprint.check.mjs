// The statistics file changes every week, and only in the season being played. This proves which part can move and which can't: every finished season, record and draft position is the
// approved one, character for character. The history is written up in STATISTICS_FINGERPRINT.md, with the proofs for each section when it was added.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { APP } from './lib/files.mjs';
import { readStatistics, statisticsModule } from '../scripts/lib/statistics_snapshot.mjs';

const print = (text) => createHash('sha256').update(text).digest('hex'), file = JSON.parse(readFileSync(new URL('../captures/statistics.json', import.meta.url), 'utf8')), NOW = file.season;
/** What no weekly refresh may touch: 2011 to last season, the records, draft positions, and earlier seasons' red-zone rushes. The same text was taken from the file approved on December 30, 2026. */
const finished = (b) => JSON.stringify([b.schema, b.first, b.groups, b.fields, Object.entries(b.seasons).filter(([y]) => Number(y) !== NOW), b.records, b.adp, b.red_zone.past]);
const FINISHED = '65f01ab3ed0445fada1697851503919004933fb615e0a11ffc5746ebc05cd4bf';
/** The same text before December 31, 2026, when each punter's season gained his net yards (last in his line). Taken out again, it is the text approved on December 30, to the character. */
const BEFORE_NET = 'c7e7ec91cd8d28d2cf692fd461c2b4fcdb6eaadf020c97741c8b741aae768a18', withoutNet = (b) => { const c = structuredClone(b), pn = c.groups.indexOf('PN'); c.fields.PN.pop(); for (const s of Object.values(c.seasons)) for (const r of s.players) if (r[1] === pn && Array.isArray(r[4])) { r[4].length = 7; while (r[4].length > 1 && r[4].at(-1) === 0) r[4].pop(); } return c; };   // zeros at the end of a line aren't kept

test('every finished season, record and draft position is the approved one, to the character', () => {
  assert.equal(print(finished(file)), FINISHED); assert.equal(NOW, 2026, 'a new season needs a new approved text here');
  const changed = structuredClone(file); changed.seasons[2025].players[0][3][0] = 99.9; assert.notEqual(print(finished(changed)), FINISHED, 'one score changed would show');
  const zone = structuredClone(file); zone.red_zone.past[2025][0][1] += 1; assert.notEqual(print(finished(zone)), FINISHED, 'and one rush');
});
test('net punting was added and nothing else: without it, every finished season is the text approved on December 30', () => { assert.equal(file.fields.PN.at(-1), 'punt_net_yds'); assert.equal(print(finished(withoutNet(file))), BEFORE_NET); });
test('every part of this season ends at the same week', () => {
  const to = file.seasons[NOW].through; assert.deepEqual([file.efficiency.through, file.red_zone.through, file.team_chances.through], [to, to, to]);
  const league = JSON.parse(readFileSync(new URL('../captures/player_exports.json', import.meta.url), 'utf8')), last = Math.max(...Object.values(league.scores).map((w) => Math.max(...(Array.isArray(w) ? w.map((x, i) => (Array.isArray(x) ? x[0] : x === null ? 0 : i + 1)) : Object.keys(w).map(Number)))));
  assert.equal(last, to, 'UPS points and NFL statistics cover the same weeks');
});
test('the write-up names the file as it is, and the uploader refuses any other', () => {
  const now = print(statisticsModule(readStatistics(APP))); assert.ok(readFileSync(new URL('../STATISTICS_FINGERPRINT.md', import.meta.url), 'utf8').includes('`' + now + '`'), `STATISTICS_FINGERPRINT.md doesn't have ${now}`);
  const uploader = readFileSync(new URL('../scripts/deploy_hosted_snapshot.mjs', import.meta.url), 'utf8'); assert.match(uploader, /sha256\(read\(STATISTICS_PATH\)\)!==pin\.statisticsSha256[\s\S]{0,200}refuse\('statistics differ from the approved ones/);
});

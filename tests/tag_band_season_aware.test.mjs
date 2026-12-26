// RB Tier 2 is ranks 5-12 for the 2027 tagging cycle (Keith 2026-12-09). The 2026 cycle was priced 5-8 / 9-31 and stays as played.
//   node tests/tag_band_season_aware.test.mjs
// Runs the REAL Front Office and Roster Workbench functions (extracted from the shipped files, not copied).
import assert from 'assert';
import vm from 'vm';
import { extractFunction, extractConstObject } from './fixtures/extract_js.mjs';

const FO = 'site/rosters/v2/front_office.js';
const RW = 'site/rosters/roster_workbench.js';
let failures = 0;
const check = (name, fn) => { try { fn(); console.log('  ok   ' + name); } catch (e) { failures++; console.log('  FAIL ' + name + '\n         ' + e.message); } };

const prelude = `
  function safeInt(v, d) { var n = Math.floor(Number(v)); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function safeStr(v) { return v == null ? '' : String(v); }
`;
function foContext(season) {
  const code = prelude + `var SEASON = ${JSON.stringify(String(season))};` +
    extractConstObject(FO, 'TAG_ELIGIBILITY_BANDS_2026') + extractConstObject(FO, 'TAG_ELIGIBILITY_BANDS') +
    extractFunction(FO, 'tagEligibilityBandsFor') + extractFunction(FO, 'tierForPointsRank') +
    extractConstObject(FO, 'TAG_PROJECTED_RANGE_OVERRIDES') + extractFunction(FO, 'projectedTierRange') +
    '({ tierForPointsRank, tagEligibilityBandsFor, projectedTierRange, TAG_ELIGIBILITY_BANDS, TAG_ELIGIBILITY_BANDS_2026 })';
  return vm.runInNewContext(code);
}
const JSON_RB = { tiers: [
  { tier: 1, label: 'Avg Top 1-4 RB AAV', rank_min: 1, rank_max: 4, base_bid: 52000 },
  { tier: 2, label: 'Avg Top 5-8 RB AAV', rank_min: 5, rank_max: 8, base_bid: 32000 },
  { tier: 3, label: 'Avg Top 9-31 RB AAV', rank_min: 9, rank_max: 31, base_bid: 17000 } ] };

console.log('Front Office: tier by points rank, season-keyed');
{
  // SEASON 2026 -> the next cycle (2027) is what an owner is looking at
  const fo = foContext(2026);
  const tierOf = (rank, cycle) => { const t = fo.tierForPointsRank('RB', JSON_RB, rank, cycle); return t && t.tier; };
  for (const [rank, tier] of [[1, 1], [4, 1], [5, 2], [8, 2], [9, 2], [12, 2], [13, 3], [31, 3]]) {
    check(`2027 cycle: RB rank ${rank} -> T${tier}`, () => assert.strictEqual(tierOf(rank, 2027), tier));
  }
  for (const [rank, tier] of [[4, 1], [5, 2], [8, 2], [9, 3], [10, 3], [12, 3], [13, 3]]) {
    check(`2026 cycle as played: RB rank ${rank} -> T${tier}`, () => assert.strictEqual(tierOf(rank, 2026), tier));
  }
  check('default cycle (no year) is the cycle after SEASON = 2027: rank 10 -> T2', () => assert.strictEqual(tierOf(10, undefined), 2));
  check('2026 table is never edited: RB is 1-4 / 5-8 / 9+', () => assert.deepStrictEqual(JSON.parse(JSON.stringify(fo.TAG_ELIGIBILITY_BANDS_2026.RB)), [[1, 4], [5, 8], [9, 0]]));
  check('2027 table: RB is 1-4 / 5-12 / 13+', () => assert.deepStrictEqual(JSON.parse(JSON.stringify(fo.TAG_ELIGIBILITY_BANDS.RB)), [[1, 4], [5, 12], [13, 0]]));
  check('other positions identical in both tables', () => {
    for (const k of Object.keys(fo.TAG_ELIGIBILITY_BANDS)) if (k !== 'RB') assert.deepStrictEqual(JSON.parse(JSON.stringify(fo.TAG_ELIGIBILITY_BANDS[k])), JSON.parse(JSON.stringify(fo.TAG_ELIGIBILITY_BANDS_2026[k])), k);
  });
  check('projection pricing range: RB T2 5-12, T3 13-31, label 5-12; other positions keep the JSON range', () => {
    const t2 = fo.projectedTierRange('RB', JSON_RB.tiers[1]);
    assert.deepStrictEqual([t2.lo, t2.hi, t2.label], [5, 12, 'Avg Top 5-12 RB AAV']);
    const t3 = fo.projectedTierRange('RB', JSON_RB.tiers[2]);
    assert.deepStrictEqual([t3.lo, t3.hi], [13, 31]);
    const wr = fo.projectedTierRange('WR', { tier: 2, label: 'Avg Top 7-14 WR AAV', rank_min: 7, rank_max: 14 });
    assert.deepStrictEqual([wr.lo, wr.hi, wr.label], [7, 14, 'Avg Top 7-14 WR AAV']);
  });
  const fo2025 = foContext(2025);   // a 2026 projection must not be re-banded
  check('a projection for the 2026 cycle (SEASON 2025) keeps the JSON 5-8 / 9-31', () => {
    const t2 = fo2025.projectedTierRange('RB', JSON_RB.tiers[1]);
    assert.deepStrictEqual([t2.lo, t2.hi], [5, 8]);
  });
}

console.log('Roster Workbench: projection band, season-keyed');
{
  const code = prelude + extractConstObject(RW, 'TAG_PROJECTED_RANGE_OVERRIDES') + extractFunction(RW, 'projectedTierRange') + '({ projectedTierRange })';
  const rw = vm.runInNewContext(code);
  check('target 2027: RB T2 5-12, T3 13-31', () => {
    const a = rw.projectedTierRange('RB', JSON_RB.tiers[1], 2027), b = rw.projectedTierRange('RB', JSON_RB.tiers[2], 2027);
    assert.deepStrictEqual([a.lo, a.hi, a.label, b.lo, b.hi], [5, 12, 'Avg Top 5-12 RB AAV', 13, 31]);
  });
  check('target 2026: JSON ranges untouched (5-8 / 9-31)', () => {
    const a = rw.projectedTierRange('RB', JSON_RB.tiers[1], 2026), b = rw.projectedTierRange('RB', JSON_RB.tiers[2], 2026);
    assert.deepStrictEqual([a.lo, a.hi, b.lo, b.hi], [5, 8, 9, 31]);
  });
  check('other positions untouched for 2027', () => {
    const a = rw.projectedTierRange('QB', { tier: 2, label: 'Avg Top 6-15 QB AAV', rank_min: 6, rank_max: 15 }, 2027);
    assert.deepStrictEqual([a.lo, a.hi], [6, 15]);
  });
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1); }
console.log('\nall passed');

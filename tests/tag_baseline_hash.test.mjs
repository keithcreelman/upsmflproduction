// The frozen 2026 Week 1 tag baseline must not change except through a reviewed change.
//   node tests/tag_baseline_hash.test.mjs
//
// data/tag_baselines/2026_week1_deadline.json is the contract each player held at the Week 1 contract
// deadline (canon C8-A). Three locks, so an edit cannot slip through unnoticed:
//   1. the header's rows_sha256 must equal the hash of the rows actually in the file;
//   2. the hash is ALSO pinned in this test, so changing the rows AND the header still fails here until
//      this line is edited too -- a second, visible line in the diff a reviewer must approve;
//   3. every input file named in the header must still hash to the recorded value, so the evidence the
//      record was built from cannot change under it either.
// Offline: reads repo files only.
import fs from 'fs';
import crypto from 'crypto';
import assert from 'assert';

const FILE = 'data/tag_baselines/2026_week1_deadline.json';
// Pinned on purpose. Update ONLY in a reviewed PR that rebuilds the file (data/tag_baselines/README.md).
const PINNED_ROWS_SHA256 = '09a57b79bcb156de1c942c021adccbd8c3279132eea0171e56edb3b4ec346d4f';

let failures = 0;
const check = (name, fn) => {
  try { fn(); console.log('  ok   ' + name); }
  catch (e) { failures++; console.log('  FAIL ' + name + '\n         ' + e.message); }
};

// sorted keys, no spaces: the same text Python's json.dumps(sort_keys=True, separators=(',', ':'), ensure_ascii=False) writes
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const { header, rows } = doc;
const actual = sha(Buffer.from(canonical(rows), 'utf8'));

console.log('rows hash');
check('header.rows_sha256 equals the hash of the rows in the file', () => assert.strictEqual(header.rows_sha256, actual));
check('the hash pinned in this test equals the hash of the rows (edit both only in a reviewed PR)', () => assert.strictEqual(actual, PINNED_ROWS_SHA256));

console.log('inputs');
for (const [rel, want] of Object.entries(header.input_sha256)) {
  check('input unchanged: ' + rel, () => assert.strictEqual(sha(fs.readFileSync(rel)), want));
}

console.log('header and rows agree');
check('status is APPROVED, season 2026, deadline 2026-09-07T01:00:00Z', () => {
  assert.strictEqual(header.status, 'APPROVED');
  assert.strictEqual(header.season, 2026);
  assert.strictEqual(header.deadline_utc, '2026-09-07T01:00:00Z');
});
check('480 rows, one per player id', () => {
  assert.strictEqual(rows.length, 480);
  assert.strictEqual(new Set(rows.map((r) => r.player_id)).size, 480);
  assert.strictEqual(header.checks.rows, 480);
});
check('header class counts match the rows', () => {
  const by = {};
  for (const r of rows) by[r.class] = (by[r.class] || 0) + 1;
  assert.deepStrictEqual(by, { rookie: 197, vet: 276, tag: 7 });
  assert.deepStrictEqual(header.checks.by_class, { rookie: 197, vet: 276, tag: 7, unknown: 0 });
});
check('every row has a positive integer AAV and a known class', () => {
  for (const r of rows) {
    assert.ok(Number.isInteger(r.aav) && r.aav > 0, r.player_id + ' aav');
    assert.ok(['rookie', 'vet', 'tag'].includes(r.class), r.player_id + ' class');
  }
});
check('rows are sorted by player id', () => {
  const ids = rows.map((r) => r.player_id);
  assert.deepStrictEqual(ids, [...ids].sort());
});

console.log('both derived-status flags travel with the record');
for (const [pid, name] of [['15676', 'Anderson, Zayne'], ['17274', 'Kiner, Corey']]) {
  check(name + ' is flagged status_derived with evidence in the header', () => {
    const row = rows.find((r) => r.player_id === pid);
    assert.ok(row, 'row present');
    assert.strictEqual(row.flag, 'status_derived');
    assert.strictEqual(row.contract_status, 'Vet-WW');
    assert.strictEqual(row.salary, 1000);
    assert.strictEqual(row.contract_year, 1);
    assert.strictEqual(row.aav, 1000);
    const f = header.flags[pid];
    assert.ok(f && f.flag === 'status_derived' && f.observed && f.derived && f.not_available);
  });
}
check('Harrison Jr. (a later $9,000 pickup) keeps his deadline baseline', () => {
  const r = rows.find((x) => /Harrison/.test(x.player_name) && x.aav === 14000);
  assert.ok(r, 'a Harrison row with a $14,000 deadline AAV');
});

console.log(failures ? '\n' + failures + ' FAILED' : '\nall passed');
process.exit(failures ? 1 : 0);

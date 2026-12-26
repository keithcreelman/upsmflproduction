// Past contracts: the kept book reads whole, what kind of contract it was stays apart from how its money was spread, a season's contract is under the team
// that held it, and what the records don't show stays missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CONTRACT_HISTORY as BOOK } from '../src/data/contract_history_book.js';
import { keptHistory, historyRows, spokenType, TYPES } from '../src/data/contract_history.js';
import { contractType, contractLabel } from '../src/format/format.js';

const ids = BOOK.text.split('\n').map((l) => l.slice(0, l.indexOf('|'))), season = (id, y) => keptHistory(id).seasons.find((s) => s.season === y), deal = (id, y) => keptHistory(id).deals.find((d) => d.from <= y && d.to >= y && d.began?.season === y || d.from === y);

test('the book: every line reads, the text is the one that was checked, and it holds numbers and codes only, never a name', () => {
  assert.equal(createHash('sha256').update(BOOK.text).digest('hex'), BOOK.sha256); assert.ok(ids.length > 1400); assert.equal(new Set(ids).size, ids.length); assert.ok(!/[A-Za-z]{4,}/.test(BOOK.text));
  const types = new Set([...Object.values(TYPES)]), counts = { seasons: 0, unknown: 0 };
  for (const id of ids) {
    const { seasons, deals } = keptHistory(id); assert.equal(new Set(seasons.map((s) => s.season)).size, seasons.length, id);
    for (const s of seasons) { assert.ok(s.season >= BOOK.first && s.season <= BOOK.last, id); if (s.mode === 'none') continue; counts.seasons += 1; assert.ok(types.has(s.type)); assert.ok([null, 'Front-loaded', 'Back-loaded'].includes(s.load)); if (s.type === null) counts.unknown += 1;
      if (s.mode === 'released') assert.deepEqual([s.salary, s.through, s.load], [null, null, null], `${id}: a placeholder is never shown as his salary`); else assert.ok(s.salary > 0 && s.through >= s.season && s.through <= s.season + 2, `${id} ${s.season}`); }
    for (const d of deals) { assert.ok(d.from <= d.to, id); for (const c of d.changes) assert.ok(c.date === null || !d.began?.date || c.date >= d.began.date, `${id}: a change comes after the contract began`); if (d.began?.kind === 'tag') assert.ok(!d.changes.length && d.from === d.to, `${id}: a tag is one year and can't be changed`); }
  }
  assert.ok(counts.unknown / counts.seasons < 0.03, JSON.stringify(counts));
});
test('the rulings on record: Burrow was extended in 2023 and tagged in 2025; Stafford, Watson, Murray and Herbert as settled', () => {
  assert.deepEqual([2022, 2023, 2024, 2025].map((y) => { const s = season('14777', y); return [s.type, s.load, s.salary]; }), [['Rookie', null, 5000], ['Extension', 'Back-loaded', 15000], ['Extension', 'Back-loaded', 35000], ['Tag', null, 46000]]);
  const [tag, first] = keptHistory('14777').deals; assert.deepEqual([tag.began.kind, tag.began.season, tag.changes.length], ['tag', 2025, 0]); assert.deepEqual([first.began.kind, first.changes.map((c) => [c.kind, c.season, c.years, c.basis])], ['draft', [['extension', 2023, 2, 'r']]]);
  const s = keptHistory('9431').deals.find((d) => d.to === 2024).changes.filter((c) => c.season === 2022); assert.deepEqual(s.map((c) => [c.kind, c.restructured, c.date, c.years, c.salaries]), [['extension', true, '2022-04-10', 2, [23000, 22000, 22000]], ['restructure', false, '2022-08-20', null, [14000, 26000, 27000]]]);
  for (const [id, y] of [['13113', 2023], ['14056', 2023], ['14779', 2023]]) assert.equal(season(id, y).type, 'Extension', id);
});
test('one season, one team, one contract: the last contract is never put beside the Week 1 team, and a released player has no invented salary', () => {
  const s = season('12476', 2022); assert.deepEqual([s.mode, s.franchiseId, s.salary, s.type], ['joined', '0005', 18000, 'WW']); assert.deepEqual(keptHistory('12476').deals.map((d) => [d.began.kind, d.began.franchiseId, d.began.amount, d.released]), [['waiver', '0005', 18000, null], ['auction', '0009', 1000, '2022-10-13']]);
  const r = season('12616', 2022); assert.deepEqual([r.mode, r.franchiseId, r.salary, r.released, r.type], ['released', '0001', null, '2022-12-01', 'Auction']); assert.equal(deal('12616', 2022).began.amount, 6000);
});
test('each season’s type follows from its own contract’s events', () => {
  const START = { auction: 'Auction', expiredRookie: 'Auction', springAuction: 'Auction', springBids: 'Auction', waiver: 'WW', draft: 'Rookie', tag: 'Tag' }, off = []; let ok = 0;
  for (const id of ids) { const { seasons, deals } = keptHistory(id); for (const s of seasons) { const on = deals.filter((d) => d.from <= s.season && d.to >= s.season), d = s.mode === 'joined' ? on[0] : on.at(-1); if (s.mode === 'none' || !s.type || !d?.began) continue;
    const done = d.changes.filter((c) => c.basis !== 'u' && c.season <= s.season).map((c) => c.kind), t = done.includes('extension') ? 'Extension' : done.includes('mym') ? 'MYM' : START[d.began.kind]; if (t === s.type) ok += 1; else off.push(`${id} ${s.season} ${s.type} ${t}`); } }
  assert.ok(ok > 3900, String(ok)); assert.deepEqual(off, ['11516 2019 WW MYM', '13193 2019 WW MYM'], 'two December 2019 mid-year deals: MFL’s 2019 record was made before they were entered');
});
test('every recorded salary schedule agrees with what MFL charged, or the request is told as a request only', () => {
  const off = []; let ok = 0;
  for (const id of ids) { const k = keptHistory(id), by = new Map(k.seasons.map((s) => [s.season, s]));
    for (const d of k.deals) d.changes.forEach((c, i) => { if (c.basis !== 'u') c.salaries.forEach((v, j) => { const y = c.season + j, s = by.get(y); if (y > d.to || !s?.salary || d.changes.slice(i + 1).some((n) => n.basis !== 'u' && n.kind !== 'length' && n.season <= y)) return; if (s.salary === v) ok += 1; else off.push(`${id} ${y}`); }); }); }
  assert.ok(ok > 200, String(ok)); assert.deepEqual(off, ['11672 2020'], 'MFL charged $9,000 in 2020 where its own note and the request say $7,000: still open');
  const asked = ids.flatMap((id) => keptHistory(id).deals.flatMap((d) => d.changes.filter((c) => c.basis === 'u').map((c) => `${id} ${c.kind} ${c.date}`))); assert.equal(asked.length, 10); assert.ok(asked.includes('13319 restructure 2020-10-20'));
  assert.deepEqual(['10700', '13610', '13635'].map((id) => keptHistory(id).deals.flatMap((d) => d.changes).filter((c) => c.basis === 'm').map((c) => [c.kind, c.season, c.salaries])), [[['restructure', 2023, [13000, 51000]]], [['restructure', 2023, [48000, 48000]]], [['restructure', 2023, [61000, 40000]]]]);
});
test('what isn’t on record stays missing', () => { for (const [id, y] of [['9966', 2018], ['11890', 2018], ['9988', 2017]]) assert.equal(season(id, y).type, null, id); assert.equal(keptHistory('1'), null); });
test('the rows: the league’s record wins when it has changed, seasons on no team are one line, and a player the book doesn’t have is shown as recorded', () => {
  const book = { text: '7|20k02r-f5.3,21c02a211101,22n,23n,24k03eBl15.2|2020d20060102;2121a210801024!211101;2424?/e24000000f-' }, live = (season, salary, through, status, team = 'Team') => ({ season, salary, through, status, team });
  const same = historyRows('7', [live(2024, 15000, 2025, 'BL'), live(2023, 0, null, null, null), live(2022, 0, null, null, null), live(2021, 1000, 2021, 'WW'), live(2020, 5000, 2022, 'Rookie'), live(2011, 3000, 2011, 'Extension Available')], book);
  assert.deepEqual(same.rows.map((r) => [r.season, r.first ?? null, r.mode, r.type ?? null]), [[2024, null, 'kept', 'Extension'], [2023, 2022, 'none', null], [2021, null, 'released', 'Auction'], [2020, null, 'kept', 'Rookie'], [2011, null, 'league', null]]); assert.equal(same.deals[0].began, null); assert.deepEqual([same.rows[4].salary, same.rows[4].through], [3000, null], 'MFL’s 2011 record reads a year low');
  const changed = historyRows('7', [live(2024, 16000, 2025, 'BL')], book).rows[0]; assert.deepEqual([changed.mode, changed.changed, changed.type, changed.load, changed.salary], ['league', true, null, 'Back-loaded', 16000]);
  assert.deepEqual(historyRows('8', [live(2024, 0, null, null, null)], book).rows, []); assert.deepEqual(historyRows('8', null, book).rows, []);
  assert.throws(() => keptHistory('9', { text: '9|24z|' }), /contract history/);
});
test('how the money is spread is never the type, and an NFL rookie on an auction, waiver or mid-year contract isn’t on a Rookie contract', () => {
  for (const s of ['FL', 'BL', 'FL GF', 'Veteran', 'STANDARD', 'RESTRUCTURED', 'Extension Available']) assert.equal(spokenType(s).type, null, s); assert.deepEqual(['FL', 'BL'].map((s) => spokenType(s).load), ['Front-loaded', 'Back-loaded']); assert.equal(spokenType('Veteran GF').word, 'Veteran');
  assert.deepEqual(['Rookie', 'Rookie GF', 'Rookie-Draft', 'Rookie-FAA', 'Rookie-ERA', 'Rookie-WW', 'Rookie-MYM', 'Rookie-Ext2-BL'].map(contractLabel), ['Rookie', 'Rookie', 'Rookie', 'Auction', 'Auction', 'WW', 'MYM', 'Extension · Back-loaded · 2 years added']); assert.equal(contractType('Extension Available').recognized, false);
});

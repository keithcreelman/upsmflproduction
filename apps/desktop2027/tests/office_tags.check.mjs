// Tags: the private choice, the league tracker and the tag record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { createStore } from '../src/core/store.js';
import { setWhose, keysHere } from '../src/core/whose.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { allTeams, officeTeam } from '../src/data/cap_team.js';
import { tagChoices } from '../src/data/tag_choice.js';
import { tagsOf, tagsOfPlayer, TAG_SEASONS } from '../src/data/tag_history.js';
import { trackerRows, trackerList } from '../src/data/tag_tracker.js';
import { HELD_TEAM } from '../src/data/past_team_names.js';
import { CONTRACT_HISTORY } from './fixtures/contract_history_interim_book.js';
import { keptHistory } from './fixtures/contract_history_interim.js';
import { CONTRACT_LOG } from '../src/data/contract_log_2026.js';
import { unpackRow } from '../src/data/contract_log.js';
const APP = fileURLToPath(new URL('../', import.meta.url)), snapshot = readPinnedProjection(APP), ids = SIM_FRANCHISES.map((f) => f.id), rows = trackerRows(allTeams(snapshot, ids)), WANT = { team: '', position: '', side: '', state: '', least: null, most: null, sort: 'price' }, nameOf = (id) => id;
const memory = () => { const m = new Map(); return createStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }); };

test('a choice is one for each side, replaced by the next, kept for the person who made it, and dropped out loud when the player can’t be tagged', () => {
  const store = memory(), mine = officeTeam(snapshot, '0008').rows.filter((r) => r.actions.some((a) => a.key === 'tag')), [a, b] = mine.filter((r) => r.tag.side === 'offense' && r.tag.ok), c = mine.find((r) => r.tag.side === 'defense' && r.tag.ok);
  try {
    setWhose(() => '0008'); const mineKept = tagChoices(store, '0008', 2027, () => 5);
    assert.equal(mineKept.choose('offense', a.id), null); assert.equal(mineKept.choose('offense', b.id), a.id, 'the first one is replaced and named'); mineKept.choose('defense', c.id); assert.deepEqual(Object.keys(mineKept.get()), ['offense', 'defense']);
    assert.deepEqual(Object.values(tagChoices(store, '0008', 2027).settle(mine).chosen).map((r) => r.id), [b.id, c.id], 'still there next time');
    setWhose(() => '0002'); assert.deepEqual(tagChoices(store, '0008', 2027).get(), {}, 'another owner looking at this team'); assert.ok(!keysHere(store).some((k) => /tags-/.test(k)), 'nor in their list of kept things');
    setWhose(() => ''); assert.deepEqual(tagChoices(store, '0008', 2027).get(), {}); tagChoices(store, '0008', 2027).choose('offense', a.id);
    setWhose(() => '0008'); assert.equal(tagChoices(store, '0008', 2027).get().offense.id, b.id, 'what was tried signed out changed nothing');
    const gone = tagChoices(store, '0008', 2027).settle(mine.filter((r) => r.id !== b.id)); assert.deepEqual([gone.dropped, Object.keys(gone.chosen)], [[b.id], ['defense']]); assert.deepEqual(Object.keys(tagChoices(store, '0008', 2027).get()), ['defense']);
    assert.equal(mineKept.choose('kicker', a.id), null, 'no third side'); assert.deepEqual(Object.keys(mineKept.get()), ['defense']);
  } finally { setWhose(null); }
});

test('the tracker lists every contract that ends, taxi left out, and never a choice', () => {
  const all = allTeams(snapshot, ids).flatMap((t) => t.rows).filter((r) => r.contract?.remainingYears === 1 && r.status !== 'taxi'); assert.equal(rows.length, all.length); assert.ok(rows.length > 100);
  for (const r of rows) {
    if (r.price !== null) { assert.equal(r.change, r.price - r.salary); assert.ok(['yes', 'review'].includes(r.state)); assert.ok(r.price >= 1000 && r.price % 1000 === 0); }
    if (r.row.kind === 'Tag') assert.match(`${r.state} ${r.why}`, /^no Tagged in 2026/); if (!['yes', 'review'].includes(r.state)) assert.equal(r.price, null, 'no price where nobody knows he can be tagged'); assert.ok(r.why);
  }
  assert.deepEqual(rows.filter((r) => r.state === 'review').map((r) => r.row.id).sort(), ['12626', '14832', '14836', '15708', '15757', '16184', '16188'], 'the seven the commissioner still has to settle: another team made his last extension');
  const rookies = rows.filter((r) => /^Rookie/.test(r.row.contract.contractStatus)); assert.ok(rookies.length > 20); assert.ok(rookies.every((r) => r.state === 'yes' && r.price === null && /can be tagged, but an extension is almost always the better option/.test(r.why)), 'ruled December 9, 2026: a rookie can be tagged, and no price is estimated');
  for (const f of ['src/data/tag_tracker.js', 'src/components/front_office/tag_tracker_view.js']) assert.doesNotMatch(readFileSync(APP + f, 'utf8'), /tag_choice|tagChoices/, f);
});

test('filters and order: each narrows, and what nobody knows goes last', () => {
  assert.ok(trackerList(rows, { ...WANT, team: '0008' }, nameOf).every((r) => r.franchiseId === '0008')); assert.ok(trackerList(rows, { ...WANT, position: 'QB' }, nameOf).every((r) => r.row.pos === 'QB')); assert.ok(trackerList(rows, { ...WANT, side: 'defense', state: 'yes' }, nameOf).every((r) => r.side === 'defense' && r.state === 'yes'));
  const some = trackerList(rows, { ...WANT, least: 10000, most: 29999 }, nameOf); assert.ok(some.length && some.every((r) => r.salary >= 10000 && r.salary < 30000)); assert.equal(trackerList(rows, WANT, nameOf).length, rows.length);
  const prices = trackerList(rows, WANT, nameOf).map((r) => r.price), known = prices.filter((p) => p !== null); assert.deepEqual(prices.slice(0, known.length), [...known].sort((a, b) => b - a)); assert.ok(prices.slice(known.length).every((p) => p === null));
});

test('the tag record: 2026 is the contract log’s, earlier seasons are the league’s own file plus the tags it missed, and they are the same tags the player pages show', () => {
  const log = CONTRACT_LOG.rows.map(unpackRow).filter((r) => r.kind === 'tag' && !r.void).map((r) => `${r.team} ${r.player} ${r.now.years[0]}`).sort(); assert.deepEqual(tagsOf(2026).rows.map((r) => `${r.franchiseId} ${r.playerId} ${r.salary}`).sort(), log);
  const file = JSON.parse(readFileSync(new URL('../../../site/ccc/tag_submissions.json', import.meta.url))).rows, was = [...new Set(file.map((r) => `${r.season} ${r.franchise_id} ${r.player_id} ${r.tag_salary}`))].sort();
  const shown = TAG_SEASONS.filter((y) => y < 2026).flatMap((y) => tagsOf(y)?.rows ?? []), key = (r) => `${r.season} ${r.franchiseId} ${r.playerId} ${r.salary}`;
  assert.deepEqual(was.filter((k) => !shown.some((r) => key(r) === k)), [], 'every row of the league’s file is still here'); assert.deepEqual([2019, 2020].map((y) => tagsOf(y).rows.length), [7, 6]);
  // the tags on the player pages and on this page are the same ones, with the same salary
  const inBook = CONTRACT_HISTORY.text.split('\n').flatMap((l) => { const id = l.slice(0, l.indexOf('|')), k = keptHistory(id); return k.seasons.filter((x) => x.type === 'Tag').map((x) => `${x.season} ${id} ${x.salary ?? k.deals.find((d) => d.from === x.season && d.began?.kind === 'tag').began.amount}`); }).sort();
  assert.deepEqual(shown.map((r) => `${r.season} ${r.playerId} ${r.salary}`).sort(), inBook);
  for (const y of TAG_SEASONS) { const seen = new Set(); for (const r of tagsOf(y)?.rows ?? []) { const k = `${r.franchiseId} ${r.playerId}`; assert.ok(!seen.has(k), k); seen.add(k); } } assert.deepEqual(tagsOfPlayer('13404').map((t) => t.season).sort(), [2020, 2021, 2023]); assert.ok(HELD_TEAM);
});

// ---- the decision guide ----
const { decisionGuide, GUIDE_STATES } = await import('../src/data/decision_guide.js');
const on = (day, change = () => {}) => { const s = structuredClone(snapshot); s.snapshotDate = day; s.sourceCommitUtc = `${day}T17:00:00Z`; if (s.live) delete s.live; change(s); return s; }, guide = (s, chosen) => decisionGuide(s, officeTeam(s, '0008'), chosen), stateOf = (rows) => Object.fromEntries(rows.map((r) => [r.key, r.state]));
test('the decision guide: in date order, each with its state and what it waits for, and an unset date blocks its row', () => {
  const now = guide(on('2026-12-24')), dated = now.filter((r) => r.day).map((r) => r.day); assert.deepEqual(dated, [...dated].sort()); assert.deepEqual(stateOf(now), { opens: 'next', rollForward: 'auto', tag: 'next', rookieExtension: 'next', rookieDraft: 'next', expiredRookieAuction: 'auto', cutDeadline: 'next', freeAgentAuction: 'auto', contractDeadline: 'next' });
  for (const r of now) assert.ok(GUIDE_STATES[r.state] && r.title && r.detail, r.key); const tag = now.find((r) => r.key === 'tag'); assert.deepEqual([tag.waits, tag.note], ['The commissioner turning on tags', 'MFL shows it after it opens its 2027 season.']); assert.doesNotMatch(JSON.stringify(now), /can be recorded|can’t record/); assert.match(now[0].detail, /^Each kind of move opens when the commissioner turns it on\.$/); assert.match(now.find((r) => r.key === 'expiredRookieAuction').waits, /deadline/);
  assert.equal(stateOf(guide(on('2027-01-10'))).opens, 'done'); const june = stateOf(guide(on('2027-06-10'))); assert.deepEqual([june.tag, june.rookieExtension, june.expiredRookieAuction, june.cutDeadline], ['passed', 'passed', 'done', 'next'], 'a choice nobody had to make has passed; it isn’t overdue');
  const blank = guide(on('2027-01-10', (s) => { s.calendar.rows = s.calendar.rows.filter((r) => !(r.season === 2027 && ['tagDeadline', 'contractDeadline'].includes(r.key))); })), of = (k) => blank.find((r) => r.key === k); assert.deepEqual([of('tag').state, of('tag').day, of('tag').days, of('contractDeadline').state], ['blocked', null, null, 'blocked']);
  const mine = officeTeam(snapshot, '0008').rows.find((r) => r.name === 'CeeDee Lamb'); assert.match(guide(on('2026-12-24'), { offense: mine }).find((r) => r.key === 'tag').title, /Offense: CeeDee Lamb chosen, not locked\. Defense and kickers: none chosen/);
});

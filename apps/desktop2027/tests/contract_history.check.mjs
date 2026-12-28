// One player's UPS career: what the history says is read exactly, how sure each value is stays with it, what isn't on record stays missing, and no contract or
// season can appear twice when the history meets MFL's current record, this season or after a rollover. Every deal here is made up.
import { draftedBy } from '../src/components/player/contract_past.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readContractHistory } from '../scripts/lib/contract_history_snapshot.mjs';
import { CONTRACT_HISTORY_TEXT } from '../src/data/contract_history_book.js';
import { careerFrom, contractsOf, coverage, everyoneInHistory, grouped, historyInfo, HISTORY_VERSION, inHistory, seasonOf, tagHistory, tradesIn } from '../src/data/contract_history.js';
import { CONTRACT_HISTORY_PIN } from '../scripts/lib/contract_history_pin.mjs';
import { madeUpHistory } from './fixtures/contract_history_made_up.mjs';
const TEXT = madeUpHistory(), of = (id) => contractsOf(id, TEXT), at = (day) => Date.parse(`${day}T12:00:00Z`) / 1000, now = { currentSalary: 5000 };
const career = (more, text = TEXT) => careerFrom({ playerId: '501', now, season: 2026, ...more }, text);

test('the page and the pin name the same version: a new history is changed in both or in neither', () => assert.equal(CONTRACT_HISTORY_PIN.version, HISTORY_VERSION));
test('no history is in the public copy, and that reads as none, not as an empty career', () => {
  assert.equal(CONTRACT_HISTORY_TEXT, null); assert.equal(historyInfo(), null); assert.deepEqual(contractsOf('501'), []); assert.equal(careerFrom({ playerId: '501', now, season: 2026 }).state, 'none');
});
test('a contract: its permanent ID, how it began, what was first agreed, every change in order, and how it ended', () => {
  const [a, claim] = of('501'); assert.equal(a.id, '501-201906021900-DRF'); assert.deepEqual([a.how, a.start, a.franchiseId, a.first, a.final, a.original], ['draft', '2019-06-02', '0002', 2019, 2021, [5000, 5000, 5000]]);
  assert.deepEqual(a.events.map((e) => [e.kind, e.date, e.season, e.now, e.proof]), [['trade', '2020-11-10', 2020, null, null], ['extension', null, 2020, 2022, 'reconstructed'], ['restructure', '2021-08-01', 2021, null, 'requested']]); assert.deepEqual([a.shape, a.events[1].filed, a.events[2].filed, a.events[1].salaries.map((x) => x.salary)], ['flat', false, true, [5000, null, 12000]], 'who filed it is said only when it is on record');
  const agreed = of('501')[4].events[0]; assert.deepEqual([agreed.kind, agreed.shape, agreed.now, agreed.salaries.map((x) => x.salary), of('501')[4].price], ['agreement', 'frontLoaded', 2026, [15000, 5000], 10000], 'the price he was won for and what was agreed are separate'); assert.deepEqual(agreed.salaries.map((x) => x.worked ?? false), [false, true], 'a season worked out from other records says so');
  assert.deepEqual([a.events[1].from, a.events[1].to], ['2020-11-10', '2020-11-20']); assert.deepEqual(a.events[2].salaries, [{ season: 2021, salary: 8000 }, { season: 2022, salary: 12000 }]);
  assert.deepEqual([a.end.kind, a.end.date, a.end.season], ['cut', '2023-03-01', 2023]); assert.deepEqual(a.rulings, ['The commissioner let this contract stand as filed.']); assert.equal(claim.continues, a.id); assert.equal(of('0501').length, 5); assert.deepEqual(of('9'), []);
});
test('how sure each value is stays with it, beside what the other record says', () => {
  const s = of('501')[0].seasons; assert.deepEqual(s[1].parts.map((p) => [p.franchiseId, p.final, p.sure.final]), [['0002', 2021, 'confirmed'], ['0003', 2022, 'reconstructed']]);
  assert.equal(s[2].parts[0].sure.salary, 'disputed'); assert.deepEqual(s[2].mfl, { salary: 10000, final: 2023 }); assert.deepEqual(s[3].other, [{ field: 'final', value: 2022 }]);
  assert.deepEqual(coverage(of('501')), { seasons: 8, confirmed: 5, ruled: 0, reconstructed: 1, disputed: 2, unknown: 0 });
});
test('what isn’t on record is null, never zero, and a value that was one of two says both', () => {
  const [load, won] = of('502'); assert.deepEqual([load.final, load.price, load.original, load.seasons[0].parts[0].salary, load.seasons[0].parts[0].final, load.seasons[0].parts[0].sure], [null, null, [], null, null, { salary: 'unknown', final: 'unknown' }]);
  assert.deepEqual(won.seasons[0].parts[0].either, { salary: [2000, 9000], final: null }); assert.equal(won.seasons[0].parts[0].salary, null); assert.equal(won.assumed, true);
});
test('a file that can’t be trusted is refused whole: another version, an unknown code, a ruling with no words', () => {
  for (const bad of [TEXT.replace(HISTORY_VERSION, '3.3'), TEXT.replace('"h":"d"', '"h":"z"'), TEXT.replace('"CC"', '"CQ"'), TEXT.replace('"r":["n1"]', '"r":["n9"]')]) { const r = career({}, bad); assert.deepEqual([r.state, r.contracts.length, r.current], ['failed', 0, null]); }
});
test('this season: his contract today joins its own history once, and MFL’s rows for finished seasons add nothing the history has', () => {
  const league = [{ season: 2026, salary: 5000, through: 2027 }, { season: 2025, salary: 99000, through: 2025 }, { season: 2019, salary: 1 }], r = career({ league });
  assert.equal(r.current, '501-202507251200-AUC'); assert.deepEqual(r.later, []); assert.equal(r.contracts.length, 5); assert.equal(new Set(r.contracts.map((c) => c.id)).size, 5);
  assert.equal(career({ now: null }).current, null, 'on no team now'); assert.equal(careerFrom({ playerId: '503', now, season: 2026 }, TEXT).current, 'new', 'an old contract that ended is never today’s');
  assert.equal(careerFrom({ playerId: '77', now, season: 2026 }, TEXT).current, 'new');
});
test('won again after the history was checked: today’s is a new contract. A trade, taxi or injured reserve move isn’t', () => {
  const move = (kind, day, side = 'added') => ({ kind, side, at: at(day), franchiseId: '0004' }); assert.equal(career({ moves: [move('blindBid', '2026-12-30')] }).current, 'new'); assert.equal(career({ moves: [move('freeAgentAuction', '2027-07-25')], season: 2027 }).current, 'new');
  for (const m of [move('trade', '2026-12-30'), move('taxi', '2026-12-30'), move('ir', '2026-12-30'), move('blindBid', '2026-09-30')]) assert.equal(career({ moves: [m] }).current, '501-202507251200-AUC', m.kind);
  const gone = career({ moves: [move('blindBid', '2026-12-30', 'removed')] }); assert.deepEqual([gone.current, gone.unsure?.id], ['new', '501-202507251200-AUC'], 'let go since, and MFL still has him: it says it can’t tell');
});
test('after the rollover to 2027, with the same history: 2026 comes from MFL’s record, once, on the contract it belongs to', () => {
  const row = { season: 2026, salary: 5000, through: 2027, team: 'x' }, r = career({ season: 2027, league: [{ season: 2027, salary: 20000 }, row, { season: 2025, salary: 15000 }] }); assert.deepEqual([r.current, r.ownLater, r.later], ['501-202507251200-AUC', row, []]);
  // his contract ran out after 2027, and MFL has him on another in 2028: the old one isn't stretched to cover it
  const l = career({ season: 2028, league: [{ season: 2027, salary: 20000, through: 2027 }, row] }); assert.equal(l.current, 'new'); assert.deepEqual(l.later.map((x) => x.season), [2027]); assert.equal(l.ownLater, row);
  // someone whose first contract began in 2026: his 2026 is listed as not yet reviewed
  const n = careerFrom({ playerId: '77', now, season: 2027, league: [{ season: 2026, salary: 1000, through: 2027 }] }, TEXT); assert.deepEqual([n.current, n.ownLater, n.later.length, n.contracts.length], ['new', null, 1, 0]);
});
test('a later history that covers 2026 replaces MFL’s row for it: the season is never there twice', () => {
  const next = TEXT.replace('"last":2025,"asOf":"2026-12-26"', '"last":2026,"asOf":"2027-02-10"').replace('[[2025,[[1,17,2,15,2026,"CC"]]]]', '[[2025,[[1,17,2,15,2026,"CC"]]],[2026,[[1,17,2,5,2027,"CC"]]]]');
  const r = career({ season: 2027, league: [{ season: 2026, salary: 5000, through: 2027 }] }, next); assert.deepEqual([r.current, r.ownLater, r.later], ['501-202507251200-AUC', null, []]); assert.deepEqual(r.contracts.at(-1).seasons.map((s) => s.season), [2025, 2026]);
});
test('a spring auction says who had tagged him and how that is known, and a draft pick keeps the day he was drafted', () => {
  const [kept, lost, pick, brief] = contractsOf('504', TEXT); assert.deepEqual([kept.tagged, lost.tagged, pick.tagged], [null, { franchiseId: '0001', proof: null }, null], 'a tag his own team kept is a step on the contract he had, not a beginning');
  const [tag] = kept.events; assert.equal(kept.events.length, 1); assert.deepEqual([tag.kind, tag.now, tag.opening, tag.amount, tag.tag], ['tag', 2021, 38000, 41000, { is: 'kept', type: 'transition', asked: true }]); assert.equal(lost.franchiseId, '0008');
  assert.equal(pick.start, '2023-06-28'); assert.deepEqual(pick.original, [2000, null, null]); assert.deepEqual([brief.seasons, brief.end.date], [[], '2024-12-20']);
});
test('a tag another team won ends the contract, and the next one begins with it: neither tells the other’s story', () => {
  const [old, next] = of('503'); assert.deepEqual([old.end.kind, old.end.date, next.tagged, next.start, next.franchiseId, next.price], ['wonAway', '2013-06-10', { franchiseId: '0001', proof: null }, '2013-06-10', '0007', 40000]); const [tag] = old.events; assert.deepEqual([old.events.length, tag.tag, tag.opening, tag.amount], [1, { is: 'lost', type: null, asked: true }, 35000, null], 'who won him, and for how much, is the next contract’s');
});
test('years added with a trade: the trade’s time, the paperwork’s time, and no time claimed for the change itself', () => {
  const [ext, trade] = of('503')[1].events; assert.deepEqual([ext.kind, ext.date, ext.time, ext.withTrade], ['extension', '2013-06-20', null, { why: 'offer', filed: '2013-06-20', filedAt: '19:12', traded: null }]); assert.deepEqual([trade.kind, trade.time, trade.withTrade], ['trade', '08:06', null]);
});
test('an extension and the restructure filed with it: two terms, one filing, and what each season’s pay rests on', () => {
  const [, ext, end] = of('501')[4].events; assert.deepEqual([ext.joined, end.joined, end.reshaped, ext.now, end.now], ['extension', 'final', 'flipped', 2027, 2027]);
  assert.deepEqual([ext, end].map((e) => e.salaries.map((x) => [x.salary, x.worked ?? false])), [[[15000, false], [5000, false], [20000, true]], [[15000, false], [20000, false], [5000, false]]], 'only the figure nobody wrote down is marked as worked out');
  assert.deepEqual(ext.behind, { records: ['the league’s contract forms'], filed: '2025-09-01', filedAt: '22:52', rests: [{ season: 2025, on: 'mfl' }, { season: 2026, on: 'mfl' }, { season: 2027, on: 'worked' }], why: 'The final terms add up to $25,000, and a restructure keeps the total: $5,000 + $20,000 = $25,000', mfl: [], mflSame: false }); assert.deepEqual(end.behind.mfl, [{ season: 2025, salary: 16000 }], 'what MFL charged stays beside it');
  for (const half of ['"j":1,', '"j":2,']) assert.throws(() => contractsOf('501', TEXT.replace(half, '')), /half of a filing/); assert.throws(() => contractsOf('501', TEXT.replace('"rs":"f"', '"rs":"q"')), /a code it doesn't know/); assert.throws(() => contractsOf('501', TEXT.replace('"y":2}', '"y":9}')), /no words/);
});
test('a ruling sets the contract’s figure and isn’t MFL’s record: it is counted apart, with MFL’s own beside it', () => {
  const k = of('503')[1], s = k.seasons[1]; assert.deepEqual([s.parts[0].salary, s.parts[0].sure.salary, s.mfl.salary], [60000, 'ruled', 45000]); assert.deepEqual(coverage([k]), { seasons: 2, confirmed: 1, ruled: 1, reconstructed: 0, disputed: 0, unknown: 0 });
});
test('the league’s tags: each its own event, kept apart by how it came out, with where he went next told only here', () => {
  const t = tagHistory(TEXT); assert.deepEqual(t.map((x) => [x.season, x.playerId, x.result, x.kept]), [[2021, '504', 'expired', true], [2020, '504', 'again', true], [2013, '503', 'lost', false], [2012, '502', 'dropped', false]]);
  assert.deepEqual([t[0].inARow, t[0].sameContract, t[0].next, t[1].inARow], [2, true, { date: '2022-05-01', how: 'springAuction', franchiseId: '0008', price: 61000 }, 1]); assert.deepEqual([t[2].wonBy, t[2].price, t[2].next], ['0007', 40000, null]); assert.equal(tagHistory(), null, 'the public copy has none');
  for (const code of ['zz', 'q', 'j', 'u']) assert.throws(() => tagHistory(TEXT.replace('"r":"w"', `"r":"${code}"`)), 'a tag that was never carried out isn’t the owners’ to see: the file is refused'); assert.throws(() => contractsOf('504', TEXT.replace('"e":"G"', '"e":"Q"').replace('"e":"G"', '"e":"Q"'))); assert.throws(() => tagHistory(TEXT.replace('"p":"503"', '"p":"999"')));
});
test('everyone it covers can be found, by the permanent ID, with the name the way it is said', () => {
  assert.deepEqual(everyoneInHistory(TEXT), [501, 502, 503, 504, 505, 506].map((id) => ({ id: String(id), name: `${id} Sample`, pos: 'RB' }))); assert.deepEqual(inHistory('0502', TEXT), { id: '502', name: '502 Sample', pos: 'RB' }); assert.equal(inHistory('9', TEXT), null); assert.deepEqual([everyoneInHistory(), inHistory('501')], [[], null]);
  assert.deepEqual(everyoneInHistory(TEXT.replace(HISTORY_VERSION, '3.3')), [], 'a file that can’t be trusted names nobody'); assert.equal(career({}, TEXT + '\n501|Again, He|RB|[]').state, 'failed'); assert.equal(career({}, TEXT + '\n7|[]').state, 'failed');
});
test('short stays in a row are put together; anything with a story of its own isn’t', () => {
  assert.deepEqual(grouped(of('501')).map((g) => (g.short ? g.short.length : g.contract.start)), ['2019-06-02', '2023-09-20', 2, '2025-07-25']); assert.equal(grouped(of('503')).length, 2);
});
test('the season being played: what began and ended in it is there without terms, and the contract he has now is told by the live record alone', () => {
  const r = careerFrom({ playerId: '505', now, season: 2026 }, TEXT); assert.deepEqual([r.current, r.contracts.map((c) => c.start)], ['new', ['2024-07-15', '2026-10-15', '2026-11-26']]);
  const [, late] = r.contracts; assert.deepEqual([late.unreviewed, late.final, late.original, late.seasons, late.price, late.end.date], [true, null, [], [], 27000, '2026-11-25']); assert.equal(r.contracts[0].unreviewed, false); assert.deepEqual([r.contracts[0].beyond, late.beyond, late.events.map((e) => e.time)], [{ season: 2026, salary: 6000, final: 2026 }, { season: 2026, salary: 27000, final: 2027 }, ['09:10', '18:05']], 'this season’s terms are kept apart from the reviewed ones');
  assert.deepEqual(grouped(r.contracts).map((g) => Boolean(g.short)), [false, false, false], 'one short stay alone is told in full');
  assert.equal(careerFrom({ playerId: '505', now: null, season: 2026 }, TEXT).contracts.length, 4, 'cut since: the last one is still told'); const won = { kind: 'blindBid', side: 'added', at: at('2026-12-30'), franchiseId: '0004' }, w = careerFrom({ playerId: '505', now, season: 2026, moves: [won] }, TEXT); assert.deepEqual([w.current, w.contracts.length], ['new', 4]);
});
test('a copy of MFL’s record older than the history still has him on a contract that has ended since: told once', () => {
  const cut = TEXT.replace('"n":[3,2028]', '"x":["c",20261225,2]'), won = { kind: 'blindBid', side: 'added', at: at('2026-12-04'), franchiseId: '0003' }, r = careerFrom({ playerId: '505', now, season: 2026, moves: [won] }, cut); assert.deepEqual([r.current, r.contracts.length], ['new', 3]);
  assert.equal(careerFrom({ playerId: '505', now: null, season: 2026, moves: [won] }, cut).contracts.length, 4, 'on no team now: it is told as ended'); assert.equal(careerFrom({ playerId: '505', now, season: 2026, moves: [{ ...won, at: at('2026-12-28') }, won] }, cut).contracts.length, 4, 'won again since: both are told');
});
test('after the rollover, a contract that began in 2026 goes on as itself, and one in its last year goes on only when it was extended', () => {
  const row = { season: 2026, salary: 3000, through: 2028 }, r = careerFrom({ playerId: '505', now, season: 2027, league: [row] }, TEXT); assert.deepEqual([r.current, r.contracts.length, r.ownLater, r.later], ['505-202612040900-BID', 4, row, []]);
  const last = { season: 2026, salary: 9000, through: 2026 }, at27 = (extended) => careerFrom({ playerId: '506', now, season: 2027, league: [last], extended }, TEXT); assert.deepEqual([at27(true).current, at27(true).later, at27(true).ownLater], ['506-202308011200-AUC', [], last]); assert.deepEqual([at27(false).current, at27(false).later], ['new', []]);
});
test('a trade is found whichever team’s side the league told it from', () => {
  const t = (day, side, franchiseId, partnerId, kind = 'trade') => ({ at: at(day), kind, side, franchiseId, partnerId }), moves = [t('2026-11-20', 'removed', '0002', '0009'), t('2026-10-01', 'added', '0002', '0001'), t('2026-08-01', 'added', '0001', null, 'freeAgentAuction'), t('2026-07-01', 'removed', '0004', '0005')];
  assert.deepEqual(tradesIn(moves, at('2026-08-01')).map(([, id]) => id), ['0002', '0009']); assert.equal(tradesIn(moves).length, 3); assert.deepEqual(tradesIn([]), []);
});
test('January and February finish the season before', () => { assert.deepEqual(['2026-12-26', '2027-02-10', '2027-03-01'].map(seasonOf), [2026, 2026, 2027]); });
// The private file itself, on a computer that has it. A message here names a contract ID, never a person.
if (process.env.UPS_CONTRACT_HISTORY) test('the real history, every player: each contract once, no week in two contracts, unknown never zero, and no terms from the season being played', () => {
  const { book } = readContractHistory(process.env.UPS_CONTRACT_HISTORY), ids = new Set(), info = historyInfo(book); assert.deepEqual([info.first, info.last, info.version], [2011, 2025, HISTORY_VERSION]); let players = 0, seasons = 0, nobody = 0, worked = 0, pairs = 0, told = 0;
  for (const line of book.split('\n').slice(1)) {
    const id = line.slice(0, line.indexOf('|')), all = contractsOf(id, book), weeks = new Map(); players++; assert.ok(all.length, id); assert.ok(all.filter((c) => c.running).length <= 1, id); assert.deepEqual(all.map((c) => c.start), all.map((c) => c.start).sort(), `${id} in order`);
    for (const c of all) {
      assert.ok(!ids.has(c.id), c.id); ids.add(c.id); assert.ok(Boolean(c.end) !== Boolean(c.running), `${c.id} ended or is running`); assert.equal(new Set(c.seasons.map((s) => s.season)).size, c.seasons.length, c.id); assert.notEqual(c.price, 0, c.id); if (c.unreviewed) assert.deepEqual([c.first, c.final, c.original, c.seasons, c.assumed], [2026, null, [], [], false], c.id); assert.ok(!c.original.includes(0), c.id);
      for (const s of c.seasons) { seasons++; assert.ok(s.season >= 2011 && s.season <= 2025, c.id); for (const p of s.parts) {
        assert.match(p.franchiseId, /^00(0[1-9]|1[0-2])$/, c.id); assert.notEqual(p.salary, 0, c.id); if (p.sure.salary === 'unknown') assert.equal(p.salary, null, c.id); else assert.ok(p.salary > 0, `${c.id} ${s.season}`); if (p.sure.final === 'unknown') assert.equal(p.final, null, c.id); else assert.ok(p.final >= s.season, `${c.id} ${s.season}`);
        for (let w = p.from; w <= p.to; w++) { const at = `${s.season}.${w}`; assert.ok(!weeks.has(at), `${c.id} and ${weeks.get(at)} both have ${at}`); weeks.set(at, c.id); } } }
    }
    for (const c of all) { const i = all.indexOf(c); if (c.end?.kind === 'wonAway') { const n = all[i + 1]; assert.deepEqual([n?.tagged?.franchiseId, n?.start], [c.events.findLast((e) => e.kind === 'tag').franchiseId, c.end.date], `${c.id}: lost on a tag, and the next contract begins that day`); } for (const e of c.events) { assert.ok(!('next' in (e.tag ?? {})), c.id); if (e.withTrade) { const own = e.withTrade.traded; assert.equal(e.time !== null && !own, false, `${c.id}: a change made with a trade has no time of its own, unless it was on record before the trade`); const i = c.events.indexOf(e), j = c.events.findLastIndex((t) => t.kind === 'trade' && t.date === (own ?? e.date)); assert.ok(j >= 0, `${c.id}: its trade is there`); if (e.withTrade.why !== 'buyer') assert.ok(i < j, `${c.id}: the outgoing team’s change comes before the trade`); } } }
    for (const c of all) for (const e of c.events) { assert.ok(!e.salaries.some((x) => x.salary === 0), c.id); if (['agreement', 'extension', 'restructure', 'mym', 'pickupMulti'].includes(e.kind)) assert.ok(e.salaries.length && e.now, `${c.id}: ${e.kind} says how far and what each season pays`); if (!e.franchiseId && !['restored', 'paused'].includes(e.kind)) { nobody++; assert.ok(!e.date && e.from && c.events.some((t) => ['trade', 'dispersal', 'split', 'moved'].includes(t.kind) || t.fromId), `${c.id}: only an undated ${e.kind}, with a change of teams, can leave out whose it was`); } if (e.kind === 'tag') assert.ok(e.tag?.is && e.franchiseId, `${c.id}: how the tag came out`); if (e.tag?.is === 'lost') assert.deepEqual([e.amount, e.note], [null, null], `${c.id}: the winner’s price belongs to the next contract`); }
    for (const c of all) for (const e of c.events) { if (e.joined === 'extension') pairs++; if (e.behind) told++; for (const x of e.salaries) if (x.worked) { worked++; assert.ok(x.salary > 0, `${c.id}: a worked-out season has a figure`); } }
    for (const c of all) if (c.tagged) assert.notEqual(c.tagged.franchiseId, c.franchiseId, `${c.id}: a tag his own team kept is never a contract of its own`);
    for (const c of all) if (c.continues) assert.ok(ids.has(c.continues), `${c.id} continues one that isn’t here`);
  }
  assert.deepEqual([players, ids.size, seasons, nobody, worked, pairs, told], [2900, 10969, 11653, 5, 424, 82, 2123]);
  const tags = tagHistory(book), done = tags, n = (r) => tags.filter((t) => t.result === r).length; assert.deepEqual([tags.length, new Set(tags.map((t) => t.playerId)).size], [132, 107]);
  assert.deepEqual(['expired', 'running', 'again', 'cut', 'extended', 'lost', 'dropped'].map(n), [65, 5, 9, 21, 4, 13, 15]); assert.equal(done.filter((t) => t.inARow > 1).length, 12); assert.ok(tags.every((t) => t.inARow <= 2)); assert.ok(!done.some((t) => t.season > 2021 && t.inARow > 1), 'none in back-to-back seasons after 2021');
});
test('How he got here: a pick whose own record has no team takes the team his contract history begins with, and never a guess', () => {
  const pick = contractsOf('504', TEXT).find((c) => c.how === 'draft'), book = { teams: { [pick.first]: { [pick.franchiseId]: ['Team Then'] } } }, d = { year: pick.first, playerId: '504', teamName: null };
  assert.equal(draftedBy(d, TEXT, book), 'Team Then'); assert.equal(draftedBy({ ...d, teamName: 'On the draft sheet' }, TEXT, book), 'On the draft sheet'); assert.equal(draftedBy({ ...d, year: pick.first - 1 }, TEXT, book), null, 'another season’s contract says nothing about this pick');
  assert.equal(draftedBy({ ...d, playerId: '999' }, TEXT, book), null); assert.equal(draftedBy(d, null, book), null, 'no history in this build'); assert.equal(draftedBy(d, TEXT, { teams: {} }), null, 'no name on record for that season');
});

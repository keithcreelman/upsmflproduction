// One contract keeps one permanent ID through extensions, restructures, trades, refreshes and new builds, and two contracts are never made one. The history was
// built on some day; MFL's record is read later. Each case below is a history, then what MFL says after it. Every player and deal here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { careerFrom, HISTORY_VERSION, moveDay, sameContract } from '../src/data/contract_history.js';

const at = (day) => Date.parse(`${day}T12:00:00Z`) / 1000, ID = '900-202408031200-AUC';
const book = (contracts, { last = 2025, asOf = '2026-12-26' } = {}) => [JSON.stringify({ version: HISTORY_VERSION, first: 2011, last, asOf, rulings: {} }), `900|Player, Made Up|WR|${JSON.stringify(contracts)}`].join('\n');
/** Won in August 2024 for three years. to: the last year the history has for it. held: the team that has it. */
const deal = ({ to = 2026, held = 3, more = {}, seasons = [2024, 2025] } = {}) => ({ k: '202408031200-AUC', h: 'a', t: 3, y: [2024, 2026], p: 10, o: [10, 10, 10], s: seasons.map((y) => [y, [[1, 17, held, 10, to, 'CC']]]), n: [held, to], ...more });
const mfl = (endSeason, contractStatus = 'Vet', franchiseId = '0003') => ({ currentSalary: 10000, endSeason, contractStatus, franchiseId });
const move = (kind, day, { side = 'added', franchiseId = '0003', partnerId = null } = {}) => ({ kind, side, at: at(day), franchiseId, partnerId });
const row = (season, through) => ({ season, salary: 10000, through, team: 'x' });
const see = (text, more) => careerFrom({ playerId: '900', season: 2026, ...more }, text);
/** The page shows this many contracts: the history's own, and one more only when today's isn't one of them. */
const shown = (r) => r.contracts.length + (r.current === 'new' && !r.unsure ? 1 : 0), one = (r, why) => { assert.deepEqual([r.current, r.unsure, shown(r)], [ID, null, 1], why); };

test('an extension finished after the build is the same contract, though the build’s own log never saw it', () => {
  one(see(book([deal()]), { now: mfl(2027, 'EXT1') }), 'in the season the history was built in'); one(see(book([deal()]), { now: mfl(2028, 'EXT2-BL') }), 'a loaded one'); one(see(book([deal()]), { now: mfl(2028, 'Vet-Ext2') }));
});
test('an extension across a season boundary: signed in one league year, first paid in the next', () => {
  one(see(book([deal()]), { season: 2027, now: mfl(2028, 'EXT2'), league: [row(2026, 2026)] }), 'MFL’s 2026 row still has the old last year'); one(see(book([deal()]), { season: 2027, now: mfl(2028, 'EXT2'), league: [row(2026, 2028)] }), 'or the new one');
  one(see(book([deal()]), { season: 2027, now: mfl(2027, 'EXT1'), league: null }), 'and when MFL’s finished seasons can’t be read');
});
test('an early extension, before the season starts, then a rollover', () => {
  const early = book([deal({ to: 2026 })], { asOf: '2026-03-20' }); one(see(early, { now: mfl(2028, 'EXT2') })); one(see(early, { season: 2027, now: mfl(2028, 'EXT2'), league: [row(2026, 2028)] }));
});
test('a restructure moves money, not the last year: the same contract, with one or without the other', () => {
  one(see(book([deal()]), { now: { ...mfl(2026, 'FL'), currentSalary: 14000 } })); one(see(book([deal({ to: 2027 })]), { season: 2027, now: { ...mfl(2027, 'Vet-BL'), currentSalary: 6000 }, league: [row(2026, 2027)] }));
});
test('a trade changes the team, not the contract. A team change nobody logged isn’t taken for one', () => {
  const trade = move('trade', '2026-12-29', { franchiseId: '0007', partnerId: '0003' }); one(see(book([deal()]), { now: mfl(2026, 'Vet', '0007'), moves: [trade] })); one(see(book([deal()]), { now: mfl(2027, 'EXT1', '0007'), moves: [trade] }), 'traded, then extended by his new team');
  const r = see(book([deal()]), { now: mfl(2026, 'Vet', '0007') }); assert.deepEqual([r.current, r.unsure.id, shown(r)], ['new', ID, 1]); assert.match(r.unsure.why, /no trade on record/);
});
test('a tag comes after a contract has run out: a new contract, whoever wins him', () => {
  const ran = { season: 2027, league: [row(2026, 2026)] }; for (const [team, moves] of [['0003', [move('expiredRookieAuction', '2027-05-10')]], ['0008', [move('expiredRookieAuction', '2027-05-10', { franchiseId: '0008' })]], ['0003', []]]) { const r = see(book([deal()]), { ...ran, now: mfl(2027, 'Tag', team), moves }); assert.deepEqual([r.current, r.unsure, shown(r)], ['new', null, 2], `${team}, ${moves.length} moves`); }
});
test('a contract that has run out stays itself while MFL still lists it, and is never stretched to cover the next one', () => {
  one(see(book([deal()]), { season: 2027, now: mfl(2026), league: [row(2026, 2026)] }), 'still on the roster in the spring, with no years left'); const r = see(book([deal()]), { season: 2027, now: mfl(2029, 'Vet'), league: [row(2026, 2026)], moves: [move('freeAgentAuction', '2027-07-25')] }); assert.deepEqual([r.current, r.unsure, shown(r)], ['new', null, 2]);
});
test('cut, then signed again: two contracts, even on the same team, for the same years and the same money', () => {
  for (const kind of ['blindBid', 'freeAgent', 'freeAgentAuction', 'expiredRookieAuction']) { const r = see(book([deal()]), { now: mfl(2026), moves: [move(kind, '2026-12-30'), move('freeAgent', '2026-12-28', { side: 'removed' })] }); assert.deepEqual([r.current, r.unsure, shown(r)], ['new', null, 2], kind); }
  const ended = deal({ more: { x: ['c', 20261225, 0] } }); delete ended.n; const r = see(book([ended]), { now: mfl(2027, 'EXT1') }); assert.deepEqual([r.current, shown(r)], ['new', 2], 'an extension never brings back a contract the history has ended');
});
test('cut, signed again and extended: the new one was extended, not the old one', () => {
  const r = see(book([deal()]), { season: 2027, now: mfl(2028, 'EXT1'), league: [row(2026, 2026)], moves: [move('freeAgentAuction', '2027-07-25')], extended: true }); assert.deepEqual([r.current, r.unsure, shown(r)], ['new', null, 2]);
});
test('when nothing proves it either way the page says so, and never counts two', () => {
  for (const [more, why] of [[{ now: mfl(2028, 'Vet') }, /longer, with no extension/], [{ now: mfl(2025) }, /ending sooner/], [{ now: mfl(2026), moves: [move('freeAgent', '2026-12-28', { side: 'removed' })] }, /let go since/]]) { const r = see(book([deal()]), more); assert.deepEqual([r.current, r.unsure.id, shown(r)], ['new', ID, 1]); assert.match(r.unsure.why, why); }
});
test('two rollovers with no review between them: joined only when MFL’s own row for the season between carries it across', () => {
  const long = book([deal({ to: 2028 })]), now = mfl(2028); one(see(long, { season: 2028, now, league: [row(2026, 2028), row(2027, 2028)] })); const r = see(long, { season: 2028, now, league: [row(2026, 2028)] }); assert.deepEqual([r.unsure?.id, shown(r)], [ID, 1]);
});
test('refresh after refresh and build after build: one contract, one ID, no season twice', () => {
  const live = { now: mfl(2028, 'EXT2') }, first = book([deal()]), extended = [{ e: 'E', d: 20270105, y: 2028, t: 3 }];
  // the same page read three times, then the next two builds: one that has the extension, one that also has the finished season
  const steps = [see(first, live), see(first, live), see(first, { ...live, extended: true }), see(book([deal({ to: 2028, more: { e: extended } })], { asOf: '2027-01-20' }), live), see(book([deal({ to: 2028, more: { e: extended }, seasons: [2024, 2025, 2026] })], { last: 2026, asOf: '2027-02-20' }), { ...live, season: 2027, league: [row(2026, 2028)] }), see(book([deal({ to: 2028, more: { e: extended }, seasons: [2024, 2025, 2026] })], { last: 2026, asOf: '2027-08-20' }), { ...live, season: 2027, league: [row(2026, 2028)] })];
  for (const [i, r] of steps.entries()) { one(r, `step ${i + 1}`); const seasons = [...r.contracts[0].seasons.map((s) => s.season), ...(r.ownLater ? [r.ownLater.season] : []), ...r.later.map((x) => x.season)]; assert.equal(new Set(seasons).size, seasons.length, `step ${i + 1}: a season twice`); }
});
test('a contract begun this season keeps growing until its years are set, and isn’t doubled by the history’s own copy', () => {
  const begun = { k: '202608031200-AUC', h: 'a', t: 3, y: [2026], p: 10, s: [], n: [3, 2026] }, r = see(book([begun], { asOf: '2026-08-10' }), { now: mfl(2028, 'BL'), moves: [move('freeAgentAuction', '2026-08-03')] }); assert.deepEqual([r.current, r.unsure, r.contracts.length, shown(r)], ['new', null, 0, 1]);
});
test('the two inputs that decide it are never guessed: no record today means no answer', () => { assert.equal(sameContract({ now: null, running: null, season: 2026, info: { asOf: '2026-12-26' } }).is, 'new'); const r = see(book([deal()]), { now: null }); assert.deepEqual([r.current, r.unsure, shown(r)], [null, null, 1]); });
test('a move’s day and year are the league’s, Eastern, all year: an evening move isn’t the next day’s, and New Year’s Eve isn’t next year',async()=>{
 const {readFileSync}=await import('node:fs'),at=iso=>Date.parse(iso)/1000,running={first:2025,running:{franchiseId:'0004',final:2027}},info={asOf:'2026-12-26'};
 assert.deepEqual(['2026-08-31T04:23:58Z','2026-12-27T04:59:00Z','2027-01-01T03:30:00Z','2026-03-08T06:59:00Z','2026-11-01T05:30:00Z'].map(x=>moveDay(Date.parse(x)/1000)),['2026-08-31','2026-12-26','2026-12-31','2026-03-08','2026-11-01']);
 const won=x=>sameContract({now:{endSeason:2027,franchiseId:'0004'},running,season:2026,info,moves:[{kind:'freeAgent',side:'added',at:at(x),franchiseId:'0004'}]}).why;
 assert.notEqual(won('2026-12-27T02:00:00Z'),'won since','9 PM Eastern on the day the history was read');assert.equal(won('2026-12-27T14:00:00Z'),'won since');
 for(const f of ['components/player/contract_past.js','data/contract_history.js'])assert.doesNotMatch(readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),/\* 1000\)\.(?:toISOString|getUTC)/,f);
});

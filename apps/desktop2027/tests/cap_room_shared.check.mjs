// Next season's cap room is worked out once. For all twelve teams, every page's figure is capRoom()'s own, and penalties the league has on record are taken off exactly once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { capRoom, nextRoomNote, nextRoomText } from '../src/data/cap_room.js';
import { setLeagueAnswers, chargesFor } from '../src/data/league_answers.js';
import { officeTeam } from '../src/data/cap_team.js';
import { evaluatePlan } from '../src/data/plan.js';
import { tradeLedger } from '../src/data/trade_ledger.js';
import { newDraft, effects } from '../src/data/trade_core.js';
import { plannerInputs } from '../src/data/planner_inputs.js';
import { make, hi } from '../src/data/planner.js';
import { teamStanding } from '../src/components/auction/auction_model.js';
import { standingRows } from '../src/components/auction/auction_research.js';

const APP = fileURLToPath(new URL('..', import.meta.url)), snapshot = readPinnedProjection(APP), season = snapshot.season, next = season + 1;
const TEAMS = [...new Set(snapshot.contracts.rows.map((r) => r.franchiseId))].sort();
/** The league's answer about one owner's own team, as reads.js shapes it. */
const answer = (id, total, o = {}) => ({ franchiseId: id, season: next, teams: [{ id, total, complete: true, waiting: false, unpriced: [], held: [], rows: [], ...o }] });
const told = (a) => setLeagueAnswers((name) => (name === 'nextSeason' ? a : null));
test.afterEach(() => setLeagueAnswers(null));

/** What each page shows for next season, by the function that page uses. */
function everywhere(id) {
  const team = officeTeam(snapshot, id), other = TEAMS.find((t) => t !== id), draft = newDraft([id, other]), D = plannerInputs(snapshot, { franchiseId: id, now: Math.round(team.asOf * 1000) });
  const ledger = tradeLedger(snapshot, draft, { ahead: 1, money: 0 })[id].seasons[1];
  return { frontOffice: team.plan[1].room, planStart: evaluatePlan(team, [], { charges: chargesFor(id, next) }).years.find((y) => y.year === next)?.roomBefore ?? evaluatePlan(team, [], { charges: chargesFor(id, next) }).start,
    trade: effects(snapshot, draft, { ahead: 1, money: 0 })[id].years[1].roomBefore, ledger: ledger.lines.find((l) => l.key === 'roomBefore').amount, auctions: teamStanding(snapshot, id).next.room, capPlan: hi(make(D).evaluate({ moves: [] }, { f: id }).room[1]), sum: ledger };
}
const cases = (id) => [['nothing known here', null], ['a settled charge', answer(id, 10316)], ['charges, with one not priced yet', answer(id, 7000, { complete: false, unpriced: ['a player'] })], ['a credit', answer(id, -4000)], ['none so far', answer(id, 0)]];

test('all twelve teams: every page gives capRoom’s next-season room, and a known penalty comes off once', () => {
  assert.equal(TEAMS.length, 12);
  for (const id of TEAMS) {
    told(null); const clean = capRoom({ snapshot, franchiseId: id, season: next }); assert.deepEqual(clean.missing, []); assert.equal(clean.penalties, null); assert.equal(clean.atMost, true); assert.equal(clean.room, clean.beforePenalties); assert.equal(clean.beforePenalties, clean.limit - clean.active - clean.ir);
    for (const [what, a] of cases(id)) {
      told(a); const cap = capRoom({ snapshot, franchiseId: id, season: next }), known = a?.teams[0].total ?? null, said = id + ': ' + what;
      assert.equal(cap.beforePenalties, clean.beforePenalties, said); assert.equal(cap.penalties, known, said); assert.equal(cap.room, cap.beforePenalties - (known ?? 0), said); assert.equal(cap.atMost, !(a && a.teams[0].complete), said);
      const { sum, ...pages } = everywhere(id); for (const [page, room] of Object.entries(pages)) assert.equal(room, cap.room, said + ' on ' + page);
      const parts = sum.lines.slice(0, sum.lines.findIndex((l) => l.key === 'roomBefore')).filter((l) => !l.out); assert.equal(parts.reduce((n, l) => n + l.amount, 0), cap.room, said + ': the column adds up');
    }
  }
});
test('one owner’s penalties never reach another team’s figure, another season, or this season', () => {
  const [mine, ...others] = TEAMS, before = new Map(TEAMS.map((id) => [id, capRoom({ snapshot, franchiseId: id }).room])); told(answer(mine, 10000));
  for (const id of others) { const cap = capRoom({ snapshot, franchiseId: id, season: next }); assert.equal(cap.penalties, null); assert.equal(cap.atMost, true); }
  for (const id of TEAMS) assert.equal(capRoom({ snapshot, franchiseId: id }).room, before.get(id), 'this season is MFL’s own number');
  told({ ...answer(mine, 10000), season: next + 1 }); assert.equal(capRoom({ snapshot, franchiseId: mine, season: next }).penalties, null, 'charged to another season');
  told(answer(mine, 10000)); const rows = standingRows(snapshot); for (const r of rows) assert.equal(r.room, capRoom({ snapshot, franchiseId: r.franchiseId, season: next }).beforePenalties, 'twelve teams side by side are all before penalties');
});
test('the words say what the figure holds', () => {
  const id = TEAMS[7], at = (a) => { told(a); const cap = capRoom({ snapshot, franchiseId: id, season: next }); return [nextRoomText(cap), nextRoomNote(cap)]; };
  assert.match(at(null).join(' | '), /^at most \$[\d,]+ \| 2027 penalties aren’t known here, so this is the most it can be\. Rookies and new contracts aren’t included\.$/);
  assert.match(at(answer(id, 10316)).join(' | '), /^\$[\d,]+ \| After \$10,316 in known 2027 penalties\. Rookies/); assert.match(at(answer(id, 7000, { complete: false })).join(' | '), /^at most .*After \$7,000 .*Some penalties aren’t priced yet/);
  assert.match(at(answer(id, -4000))[1], /^Includes \$4,000 in known 2027 credits/); assert.match(at(answer(id, 0))[1], /^No 2027 penalties so far/); assert.match(at(answer(id, 500000))[0], /^\$[\d,]+ over$/); assert.match(at(answer(id, 500000, { complete: false }))[0], /^at least \$[\d,]+ over$/);
});
test('no page works next season’s room out for itself', () => {
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.js') ? [join(dir, f.name)] : []));
  const own = files(join(APP, 'src')).filter((f) => !/\/(live|live_rooms)\//.test(f)).filter((f) => /capSetting\s*-/.test(readFileSync(f, 'utf8'))); assert.deepEqual(own, []);
});

// Independent lineup cases, from docs/league_context_v1.md §B4: 18 starters, who may fill each spot, and "once his game begins he cannot be substituted in or
// out". Unsaved drafts are carried across kickoffs and into later weeks, and every verdict is checked by a second method that shares no code with the site.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/live/lineup_rules.js';
import { dice } from './lib/planner_world.mjs';

// ---------- the second method: counts by position, written from the table in §B4 ----------
const NEED = { QB: 1, RB: 2, WR: 2, TE: 1, PK: 1, PN: 1, DL: 2, LB: 2, DB: 2 }, SKILL = ['RB', 'WR', 'TE'], IDP = ['DL', 'LB', 'DB'];
/** Can these positions stand in the 18 spots, some left empty? Spots: the table's own, 2 Flex (RB, WR, TE), 1 SuperFlex (those and QB), 1 defensive flex. */
function fits(list) {
  const over = {}; for (const p of list) over[p] = (over[p] ?? 0) + 1; for (const p of Object.keys(over)) { if (!(p in NEED)) return false; over[p] = Math.max(0, over[p] - NEED[p]); }
  const skill = SKILL.reduce((n, p) => n + (over[p] ?? 0), 0), qb = over.QB ?? 0, idp = IDP.reduce((n, p) => n + (over[p] ?? 0), 0);
  return !over.PK && !over.PN && idp <= 1 && qb <= 1 && skill + qb <= 3;
}
/** Would MFL take this lineup at this moment, by the rules? players: [{id, pos, status, kick, bye}]; kick: his game's start, in ms. */
function allowed(starters, submitted, players, now, played = true) {
  const by = new Map(players.map((p) => [p.id, p])), begun = (id) => played && !by.get(id).bye && by.get(id).kick <= now;
  return new Set(starters).size === starters.length && starters.every((id) => by.get(id)?.status === 'active' && !by.get(id).bye) && fits(starters.map((id) => by.get(id).pos))
    && players.filter((p) => p.status === 'active' && begun(p.id)).every((p) => starters.includes(p.id) === submitted.includes(p.id));
}

const WEEK = 16, HOUR = 3600e3, START = Date.parse('2026-12-24T12:00:00-05:00'), TEAMS = ['THU', 'SAT', 'EAR', 'LAT', 'SNF', 'MNF'], KICK = Object.fromEntries(TEAMS.map((t, i) => [t, START + [8, 56, 73, 76, 80, 104][i] * HOUR]));
const games = () => Object.fromEntries(TEAMS.map((t) => [t, { opp: 'XXX', isHome: true, kickoff: KICK[t] / 1000, status: 'scheduled' }]));
const SHAPE = ['QB', 'QB', 'QB', 'RB', 'RB', 'RB', 'RB', 'RB', 'WR', 'WR', 'WR', 'WR', 'WR', 'TE', 'TE', 'PK', 'PK', 'PN', 'DL', 'DL', 'DL', 'LB', 'LB', 'LB', 'DB', 'DB', 'DB', 'DB'];
const squad = (d, byes = true) => SHAPE.map((pos, i) => { const nflTeam = d.pick(TEAMS), bye = byes && d.chance(0.06); return { id: String(500 + i), name: 'Made ' + i, pos, status: 'active', nflTeam: bye ? 'OFF' : nflTeam, bye: bye ? WEEK : 7, off: bye, kick: bye ? Infinity : KICK[nflTeam], pts: d.int(0, 250) / 10 }; });
const ours = (p) => p.map(({ off, kick, pts, ...x }) => x), mine = (p) => p.map((x) => ({ ...x, bye: x.off }));
/** A lineup that is legal before anything starts, picked at random. */
function anyLineup(d, people) { const out = []; for (const p of d.shuffle(people.filter((x) => !x.off))) if (fits([...out, p].map((x) => x.pos))) out.push(p); return out.map((p) => p.id); }
const seat = (ids, people) => { const slots = Object.fromEntries(L.CURRENT_RULES.slots.map((s) => [s.key, null])), left = [...ids].map((id) => people.find((p) => p.id === id)); for (const s of [...L.CURRENT_RULES.slots].sort((a, b) => a.allowed.length - b.allowed.length)) { const i = left.findIndex((p) => s.allowed.includes(p.pos)); if (i >= 0) slots[s.key] = left.splice(i, 1)[0].id; } assert.equal(left.length, 0, 'the site’s spots hold every lineup the rules allow'); return slots; };
const on = (slots) => Object.values(slots).filter(Boolean);
const context = (people, submitted, now, more = {}) => ({ players: ours(people), games: games(), week: WEEK, currentWeek: WEEK, now, submitted, projected: (id) => people.find((p) => p.id === id)?.pts ?? null, injury: () => null, injuriesKnown: true, ...more });

test('Drafts across kickoffs: 600 unsaved lineups, looked at after each game starts, are sendable exactly when the rules allow it', () => {
  let blocked = 0, fine = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const d = dice(seed), people = squad(d), submitted = anyLineup(d, people), wanted = anyLineup(d, people); if (submitted.slice().sort().join() === wanted.slice().sort().join()) continue;
    const draft = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: seat(submitted, people) }), seat(wanted, people), 'x');
    for (const now of [START, ...Object.values(KICK).flatMap((k) => [k - 1000, k, k + HOUR])]) {
      const c = context(people, submitted, now), may = allowed(wanted, submitted, mine(people), now), said = L.readyToSend(draft, c, { rosterReadAt: now, gamesReadAt: now }), news = L.revalidate(draft, c);
      assert.equal(said.result, may ? 'pass' : 'fail', `seed ${seed} at ${new Date(now).toISOString()} ${JSON.stringify(said.reasons)}`);
      assert.equal(news.state === 'attention', !may, `seed ${seed}`); assert.deepEqual(on(news.draft.slots).sort(), wanted.slice().sort(), 'the draft itself is never changed');
      if (!may) { blocked++; assert.ok(said.reasons.every((r) => r.text)); } else fine++;
    }
  }
  assert.ok(blocked > 2000 && fine > 600, `${blocked} ${fine}`);
});
test('Optimal with a draft open across a kickoff: always sendable, never worse than any of 300 random lineups the rules allow', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const d = dice(9000 + seed), people = squad(d), submitted = anyLineup(d, people), wanted = anyLineup(d, people), now = d.pick(Object.values(KICK)) + 1000, best = L.optimalLineup(seat(wanted, people), context(people, submitted, now));
    assert.ok(best, 'seed ' + seed); assert.ok(allowed(best.starters, submitted, mine(people), now), 'seed ' + seed);
    const sum = (ids) => ids.reduce((n, id) => n + Math.round(people.find((p) => p.id === id).pts * 10), 0);
    for (let i = 0; i < 300; i++) { const other = []; for (const p of [...people.filter((x) => submitted.includes(x.id) && x.kick <= now), ...d.shuffle(people.filter((x) => !x.off && x.kick > now))]) if (fits([...other, p].map((x) => x.pos))) other.push(p); const ids = other.map((p) => p.id); if (ids.length < best.starters.length) continue; assert.ok(allowed(ids, submitted, mine(people), now)); assert.ok(ids.length === best.starters.length && sum(ids) <= sum(best.starters), 'seed ' + seed); }
  }
});
test('A draft for a later week: free to change until that week comes, then the same kickoff rule applies to it', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const d = dice(20000 + seed), people = squad(d, false), wanted = anyLineup(d, people), slots = L.CURRENT_RULES.slots.reduce((o, s) => ({ ...o, [s.key]: null }), {});
    const draft = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots }), seat(wanted, people), 'x'), early = context(people, [], START, { currentWeek: WEEK - 1, games: null });
    assert.equal(L.readyToSend(draft, early, { rosterReadAt: START }).result, 'pass', 'nothing has started in a week that hasn’t come');
    for (const now of [KICK.THU - 1000, KICK.THU, KICK.EAR]) { const may = allowed(wanted, [], mine(people), now); assert.equal(L.readyToSend(draft, context(people, [], now), { rosterReadAt: now, gamesReadAt: now }).result, may ? 'pass' : 'fail', `seed ${seed}`); }
  }
});
test('Drafts for two weeks and two teams never touch each other, and one can’t be sent as another week', () => {
  const d = dice(5), people = squad(d, false), a = anyLineup(d, people), b = anyLineup(d, people), store = L.createDrafts(), start = (franchiseId, week) => L.startDraft({ franchiseId, week, slots: seat(a, people) });
  store.set(L.stage(start('0001', 16), seat(b, people), 'x')); store.set(L.stage(start('0001', 17), seat(b, people), 'y')); assert.equal(store.get('0002', 16), null);
  store.set(L.undo(store.get('0001', 17))); assert.equal(L.countChanges(store.get('0001', 17)), 0); assert.ok(L.countChanges(store.get('0001', 16)) > 0); store.drop('0001', 16); assert.equal(store.get('0001', 16), null); assert.ok(store.get('0001', 17));
  const wrong = L.readyToSend(L.stage(start('0001', 17), seat(b, people), 'z'), context(people, a, START), { rosterReadAt: START, gamesReadAt: START }); assert.equal(wrong.result, 'fail'); assert.ok(wrong.reasons.some((r) => r.code === 'wrong_week'));
});
test('A roster that changed under a draft: a player traded, cut, put on injured reserve or sent to the taxi squad blocks it by name', () => {
  const d = dice(77), people = squad(d, false), a = anyLineup(d, people), draft = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: seat(a.slice(1), people) }), seat(a, people), 'x'), id = a[0];
  for (const change of [null, 'ir', 'taxi']) { const now = people.flatMap((p) => (p.id !== id ? [p] : change ? [{ ...p, status: change }] : [])), said = L.readyToSend(draft, context(now, a.slice(1), START), { rosterReadAt: START, gamesReadAt: START }); assert.equal(said.result, 'fail', String(change)); assert.ok(said.reasons.some((r) => r.playerId === id)); }
});
test('Kickoff moved or unknown: a draft that could be sent is not passed on a guess', () => {
  const d = dice(78), people = squad(d, false), a = anyLineup(d, people), draft = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: seat(a.slice(1), people) }), seat(a, people), 'x'), now = START, team = people.find((p) => p.id === a[0]).nflTeam;
  const ask = (g, at = now) => L.readyToSend(draft, context(people, a.slice(1), now, { games: g }), { rosterReadAt: now, gamesReadAt: at }).result;
  assert.equal(ask(games()), 'pass'); assert.equal(ask({ ...games(), [team]: { ...games()[team], kickoff: now / 1000 - 60 } }), 'fail', 'his game was moved up and has started');
  assert.equal(ask({ ...games(), [team]: { ...games()[team], kickoff: null } }), 'unconfirmed'); assert.equal(ask(null), 'unconfirmed'); assert.equal(ask(games(), now - 3 * 60e3), 'unconfirmed', 'kickoffs read three minutes ago');
});

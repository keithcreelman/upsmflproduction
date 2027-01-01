// The rule: "Incorrect device clocks can't influence eligibility." A lock, a kickoff or a deadline goes by the league server's time, whatever this computer says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createClock, syncLeagueClock, clearLeagueClock, leagueNow, lockTime, onLeagueClock } from '../src/live/league_clock.js';
import { playerLock, benchable, movable } from '../src/live/lineup_check.js';
import { nowOr, todayOr } from '../src/data/today.js';

const KICK = 1798161300, H = 3600;   // Thu Dec 24, 2026, 8:15 PM ET
const p = { id: '1', nflTeam: 'PHI', bye: 10 }, games = { PHI: { opp: 'HOU', isHome: true, kickoff: KICK, status: 'scheduled' } };
const lockAt = (now) => playerLock(p, { games, week: 16, currentWeek: 16, ...(now === undefined ? {} : { now }) });
const onSite = (f) => { const was = globalThis.__UPS_BUILD__; globalThis.__UPS_BUILD__ = { network: 'read-only' }; try { f(); } finally { globalThis.__UPS_BUILD__ = was; clearLeagueClock(); } };
/** Runs f with this computer's clock off by some hours. */
const wrongBy = (hours, f) => { const real = Date.now; Date.now = () => real() + hours * H * 1000; try { f(); } finally { Date.now = real; } };

test('the clock counts on from the server’s time, and neither a clock set back nor a sleeping computer gives time back', () => {
  let wall = 5e12, timer = 100; const c = createClock({ wall: () => wall, timer: () => timer });
  assert.equal(c.now(), null); for (const bad of [undefined, null, 0, '', 'soon', NaN, 12345, 9e12]) assert.equal(c.sync(bad), false); assert.equal(c.now(), null);
  assert.equal(c.sync(KICK - 60), true); assert.equal(c.now(), (KICK - 60) * 1000);
  wall += 30000; timer += 30000; assert.equal(c.now(), (KICK - 30) * 1000);
  wall -= 7200000; assert.equal(c.now(), (KICK - 30) * 1000, 'set back two hours: no time is given back');
  wall += 7200000 + 60000; assert.equal(c.now(), (KICK + 30) * 1000, 'the timer slept for a minute, the clock didn’t');
});
for (const off of [-30, -3, 0, 3, 30]) test(`a computer ${off} hours off: a player locks at his kickoff and not before`, () => onSite(() => wrongBy(off, () => {
  syncLeagueClock(KICK - 5 * 60); assert.equal(lockAt().state, 'open'); assert.ok(movable(lockAt()));
  syncLeagueClock(KICK + 1); assert.equal(lockAt().state, 'locked'); assert.ok(!benchable(lockAt()));
})));
test('on the connected site, with no time from the server, nobody is called open or started', () => onSite(() => {
  assert.equal(lockTime(), null); const l = lockAt(); assert.deepEqual([l.state, l.code], ['unknown', 'time_unknown']); assert.ok(!movable(l)); assert.ok(!benchable(l));
  assert.equal(playerLock(p, { games: { PHI: { ...games.PHI, status: 'final' } }, week: 16, currentWeek: 16 }).state, 'locked', 'a finished game needs no clock');
  assert.equal(playerLock(p, { games, week: 17, currentWeek: 16 }).state, 'open', 'a later week needs no clock');
}));
test('windows and dates go by the server’s time too, never earlier than the data', () => onSite(() => wrongBy(-400, () => {
  syncLeagueClock(KICK); const now = leagueNow(); assert.ok(Math.abs(now - KICK * 1000) < 2000);
  assert.ok(Math.abs(nowOr(0) - KICK * 1000) < 2000); assert.equal(todayOr('2026-12-01'), '2026-12-24'); assert.equal(todayOr('2026-12-25'), '2026-12-25');
})));
test('when something was read is said on the league’s clock, so a wrong computer clock can’t make old data look new or new data look old', () => onSite(() => {
  const before = Date.now(); assert.equal(onLeagueClock(before), before, 'nothing changes until the server’s time is known');
  wrongBy(6, () => { syncLeagueClock(KICK); const readHere = Date.now() - 40000; assert.ok(Math.abs(onLeagueClock(readHere) - (KICK * 1000 - 40000)) < 2000); assert.equal(onLeagueClock(null), null); });
}));
test('no lineup, window or playoff rule reads this computer’s clock by itself', () => {
  const root = new URL('../src/', import.meta.url), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(new URL(e.name + '/', d)) : [new URL(e.name, d)]));
  const files = [...walk(new URL('components/game_day/', root)), ...walk(new URL('components/front_office/', root)), ...['data/today.js', 'data/alerts_league.js', 'live/lineup_check.js', 'live/lineup_draft.js', 'live/lineup_weeks.js', 'live/lineup_changes.js', 'live/refresh.js', 'live/overlay.js'].map((f) => new URL(f, root))].filter((f) => f.pathname.endsWith('.js'));
  assert.ok(files.length > 40); for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\bDate\.now\b|new Date\(\)/, f.pathname.split('/src/')[1]);
});

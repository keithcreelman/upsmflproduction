// The notice deadline (league rules, G3): 24 hours before his own game, and never later than Saturday 8 PM ET for a game on Sunday or after.
// Expected times are written out by hand from the rule, then compared with the league server's own detection over a whole season of kickoffs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { noticeDeadline, noticeOf, listingRule } from '../src/live/lineup_notice.js';
import { etHour } from '../src/live/when.js';
import { noticeMarkUnix } from '../../../worker/src/lineup_compliance.js';
const at = (s) => Date.parse(s), iso = (ms) => (ms === null ? null : new Date(ms).toISOString()), H = 3600e3;

test('the deadline, by the rule', () => {
  const is = (kickoff, deadline, why) => assert.equal(iso(noticeDeadline(at(kickoff))), iso(at(deadline)), why);
  is('2026-12-24T20:15:00-05:00', '2026-12-23T20:15:00-05:00', 'Thursday: 24 hours, no cap');
  is('2026-12-25T13:00:00-05:00', '2026-12-24T13:00:00-05:00', 'Christmas, a Friday: 24 hours, no cap');
  is('2026-12-26T16:30:00-05:00', '2026-12-25T16:30:00-05:00', 'Saturday: 24 hours, no cap');
  is('2026-12-27T13:00:00-05:00', '2026-12-26T13:00:00-05:00', 'Sunday 1 PM: 24 hours comes before the cap');
  is('2026-12-27T20:20:00-05:00', '2026-12-26T20:00:00-05:00', 'Sunday night: capped');
  is('2026-12-28T20:15:00-05:00', '2026-12-26T20:00:00-05:00', 'Monday night: capped');
  is('2026-12-29T19:00:00-05:00', '2026-12-26T20:00:00-05:00', 'moved to Tuesday: capped');
  is('2026-09-09T20:20:00-04:00', '2026-09-08T20:20:00-04:00', 'the Wednesday opener');
  is('2026-11-02T20:15:00-05:00', '2026-10-31T20:00:00-04:00', 'the clocks change between the two');
  for (const none of [null, undefined, 0, NaN]) assert.equal(noticeDeadline(none), null, 'an unknown kickoff has no deadline');
});
test('the same deadline as the league server’s own check, every hour from 9 AM to 11 PM ET of a season', () => {
  let n = 0; for (let ms = at('2026-09-09T12:15:00-04:00'); ms < at('2027-01-12T00:00:00-05:00'); ms += H) if (etHour(ms) >= 9 && etHour(ms) < 23 && ++n) assert.equal(noticeDeadline(ms) / 1000, noticeMarkUnix(ms / 1000), iso(ms)); assert.ok(n > 1700);
});
test('what is said: a violation up to the deadline, "it depends" after it or when the kickoff or the time isn’t known', () => {
  const kick = at('2026-12-28T20:15:00-05:00'), cap = at('2026-12-26T20:00:00-05:00'), games = { DAL: { kickoff: kick / 1000, status: 'scheduled' }, TBD: { kickoff: 0, status: 'scheduled' } };
  const says = (status, over, nflTeam = 'DAL') => listingRule(status, noticeOf({ nflTeam }, { games, now: cap - H, ...over }));
  for (const status of ['Out', 'IR', 'IR-R']) { assert.equal(says(status), ' Starting him is a lineup violation.'); assert.equal(says(status, { now: cap }), ' Starting him is a lineup violation.', 'listed at the deadline itself'); }
  assert.equal(says('Out', { now: cap + 1 }), ' It’s a lineup violation if he was listed out or doubtful by Sat 8:00 PM ET; later news isn’t.');
  assert.equal(says('IR-R', { now: cap + H }), ' It’s a lineup violation if he was on injured reserve, out or doubtful by Sat 8:00 PM ET; later news isn’t.');
  assert.equal(says('Doubtful'), ' If he doesn’t play, it’s a lineup violation.'); assert.equal(says('Doubtful', { now: cap + H }), ' If he doesn’t play, it’s a lineup violation if he was listed out or doubtful by Sat 8:00 PM ET; later news isn’t.');
  // a list read before the deadline proves he was listed in time, however late it is now
  assert.equal(says('Out', { now: cap + H, injuriesAt: cap - H }), ' Starting him is a lineup violation.'); assert.match(says('Out', { now: cap + H, injuriesAt: cap + 1 }), /^ It’s a lineup violation if/);
  for (const over of [[{}, 'TBD'], [{}, 'NOG'], [{}, null], [{ games: null }], [{ now: null, injuriesAt: cap - H }]]) { const t = says('Out', ...over); assert.match(t, /^ It’s a lineup violation if he was listed out or doubtful by /); assert.doesNotMatch(t, /Starting him is/); }
  assert.equal(says('Out', {}, 'TBD'), ' It’s a lineup violation if he was listed out or doubtful by his notice deadline; later news isn’t. His kickoff isn’t known.');
  for (const status of ['Questionable', 'Holdout', 'Suspended', '', null]) assert.equal(says(status), '');
});

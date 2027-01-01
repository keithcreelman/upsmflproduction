// The notice deadline (league rules, G3): 24 hours before his own game, and never later than Saturday 8 PM ET for a game on Sunday or after.
// Expected times are written out by hand from the rule, then compared with the league server's own detection, as it is on the main branch, over a whole season of kickoffs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { noticeDeadline, noticeOf, listingRule } from '../src/live/lineup_notice.js';
import { etHour } from '../src/live/when.js';
import { listingOf } from '../src/live/listing.js';
import { unlikelyToPlay, listedOut, listingText, outViolation, weekCoverage, laterListing } from '../src/live/lineup_rules.js';
import { finishOf } from '../src/live/live_points.js';
import { overlay } from '../src/live/overlay.js';
import { playerIndex } from '../src/data/player_index.js';
import { gameDayWeek } from './browser/game_day_week.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const MAIN = '14c93043f', RULES = `${MAIN}:worker/src/lineup_compliance.js`;   // the main branch's own copy, not the older one this branch may hold
const theirs = await import('data:text/javascript;base64,' + Buffer.from(execFileSync('git', ['show', RULES], { cwd: fileURLToPath(new URL('..', import.meta.url)) })).toString('base64'));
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
// Known difference: for an 11 PM ET or later kickoff on the two clock-change Sundays the server's saturdayCapUnix gives the wrong day and Desktop is right. No NFL game starts then.
test(`the same deadline as the league server’s own check on main at ${MAIN}, every hour from 9 AM to 11 PM ET of a season`, () => {
  let n = 0; for (let ms = at('2026-09-09T12:15:00-04:00'); ms < at('2027-01-12T00:00:00-05:00'); ms += H) if (etHour(ms) >= 9 && etHour(ms) < 23 && ++n) assert.equal(noticeDeadline(ms) / 1000, theirs.noticeMarkUnix(ms / 1000), iso(ms)); assert.ok(n > 1700);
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
test(`the same verdict as main at ${MAIN} before kickoff: listed by the deadline is a violation, later news isn’t`, () => {
  for (const kickoff of ['2026-12-24T20:15:00-05:00', '2026-12-27T13:00:00-05:00', '2026-12-28T20:15:00-05:00'].map(at)) for (const status of ['Out', 'IR', 'IR-R', 'Injured Reserve', 'Doubtful', 'Questionable', 'Holdout']) for (const late of [false, true]) {
    const mark = noticeDeadline(kickoff), seen = mark + (late ? H : -H), now = mark + 2 * H, unix = (ms) => ms / 1000, history = [{ status: 'Questionable', first_seen_unix: unix(mark - 40 * H), last_seen_unix: unix(seen - 60e3) }, { status, first_seen_unix: unix(seen), last_seen_unix: unix(now) }];
    const verdict = theirs.evaluateStarter({ id: '1', name: 'Made' }, { kickoffUnix: unix(kickoff), history, observedFromUnix: unix(mark - 48 * H), nowUnix: unix(now) }).verdict;
    // Desktop is told when the list that has him was read
    const notice = noticeOf({ nflTeam: 'DAL' }, { games: { DAL: { kickoff: unix(kickoff) } }, now, injuriesAt: seen }), sure = notice.inTime && listingRule(status, notice) !== '';
    assert.equal(sure, verdict === 'violation', [iso(kickoff), status, late, verdict].join());
  }
});

const SPELLED = { Out: ['Out', 'OUT', ' Out', 'out ', 'O.U.T.'], IR: ['IR', 'ir', ' IR ', 'Injured Reserve', 'INJURED_RESERVE', 'injured-reserve'], 'IR-R': ['IR-R', 'IR R', 'ir_r', 'Injured Reserve - R'], 'IR-PUP': ['IR-PUP', 'IR PUP'], 'IR-NFI': ['IR-NFI', 'ir/nfi'], Doubtful: ['Doubtful', ' DOUBTFUL'], Questionable: ['Questionable', 'QUESTIONABLE '], Suspended: ['Suspended', ' SUSPENDED'], Holdout: ['Holdout', 'HOLDOUT', ' Hold Out', 'hold-out'], RETIRED: ['RETIRED', ' Retired'], 'COVID-19': ['COVID-19', ' COVID-19 '] };
test(`a status is read the same however MFL spells it, and as main at ${MAIN} reads it; HOLDOUT is never Out`, () => {
  for (const [word, list] of Object.entries(SPELLED)) for (const raw of list) {
    assert.equal(listingOf(raw), word, raw); assert.equal(listingOf(listingOf(raw)), word);
    assert.equal(outViolation(raw), ['OUT', 'IR'].includes(theirs.normalizeInjuryStatus(raw)), raw); assert.equal(outViolation(raw), /^(Out|IR)/.test(word), raw);
    // every rule that reads a listing gives the same answer for every spelling
    const all = (x) => [unlikelyToPlay(x), listedOut(x), listingText(x), laterListing(x), listingRule(x, { deadline: null, inTime: true }), finishOf({ points: null, secondsLeft: 3600, state: 'notStarted', projected: 10, injury: x }), ...[16, 17].map((week) => { const r = weekCoverage({ players: [{ id: '1', pos: 'QB', status: 'active', nflTeam: 'DAL', bye: 7 }], week, currentWeek: 16, injury: () => x }); return [r.absent, r.uncertain]; })];
    assert.deepEqual(all(raw), all(word), raw);
  }
  for (const none of [null, undefined, '', '  ']) assert.equal(listingOf(none), null); assert.equal(listingOf(' Probable '), 'Probable', 'a word not known here is kept as MFL wrote it');
});
test('the league’s answer and a saved list both reach the pages as one spelling', () => {
  const w = gameDayWeek({ stage: 'before' }), [a, b, c] = w.starters, raw = { [a.id]: ' Out', [b.id]: 'INJURED_RESERVE', [c.id]: 'HOLD OUT' }, players = Object.fromEntries([...Array.from({ length: 120 }, (_, i) => [`x${i}`, {}]), ...Object.entries(raw).map(([id, status]) => [id, { mfl: { status } }])]);
  const live = overlay(w.s, { injuries: { state: 'ready', data: { players }, readAt: w.now } }), saved = { ...w.s, injuries: { ...w.s.injuries, rows: Object.entries(raw).map(([playerId, status]) => ({ playerId, status, detail: null, expectedReturn: null })) } };
  for (const s of [live, saved]) assert.deepEqual([a, b, c].map((p) => playerIndex(s).byId.get(p.id).injury.status), ['Out', 'IR', 'Holdout']);
});

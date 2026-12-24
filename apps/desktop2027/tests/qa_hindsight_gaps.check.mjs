// Independent check of the best lineups of finished weeks: the 43 team weeks that couldn't be compared before, the nine turned away, and whether MFL
// really does go by the wrong NFL team. The data for the 43 was read again from MFL's public weekly results on December 24, 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hindsight } from '../src/live/lineup_rules.js';
import { teamWeeks, bestByMix, legal, mflWay, group } from './lib/hindsight_history.mjs';

const NEW = teamWeeks(readFileSync(new URL('./fixtures/qa_hindsight_gaps.txt', import.meta.url), 'utf8')), OLD = teamWeeks(), key = (d) => `${d.season} ${d.week} ${d.team}`, BY = new Map(OLD.map((d) => [key(d), d]));
const run = (d) => hindsight({ season: d.season, week: d.week, final: true, source: 'weekly_results', roster: d.players.map(({ id, pos, bye, points, starter }) => ({ id, pos, bye, points, starter })), mflBest: d.mfl }), sum = (list) => list.reduce((n, p) => n + Math.round((p.points ?? 0) * 10), 0) / 10;
const couldPlay = (d) => d.players.filter((p) => !(p.points === null && p.bye === d.week));

test('all 96 team weeks of 2010 Weeks 1 to 6 and 2012 Weeks 13 and 14 are whole, legal and the same as MFL', () => {
  assert.equal(NEW.length, 96); assert.equal(new Set(NEW.map(key)).size, 96);
  for (const d of NEW) { const r = run(d), on = d.players.filter((p) => p.starter); assert.ok(legal(d.season, on.map((p) => p.pos)), key(d)); assert.ok(Math.abs(sum(on) - d.total) < 0.15, `${key(d)} ${sum(on)} ${d.total}`); assert.equal(r.ok, true, key(d)); assert.equal(r.agrees, true, key(d)); assert.equal(r.best.total, bestByMix(d.season, couldPlay(d)).total, key(d)); }
  // 23 of them were turned away because two weeks were mixed in the saved copy, 20 weren't in it at all, and four are teams with no game in Week 14
  const turned = NEW.filter((d) => BY.has(key(d)) && !run(BY.get(key(d))).ok), missing = NEW.filter((d) => !BY.has(key(d))); assert.equal(turned.length, 23); assert.equal(missing.length, 24);
});
const NINE = ['2011 5 0006', '2011 11 0007', '2018 6 0011', '2018 7 0005', '2018 15 0011', '2019 8 0011', '2019 15 0011', '2020 5 0011', '2026 14 0011'], SHORT = { '2011 5 0006': [206.5, 214.2, 13], '2026 14 0011': [220.7, 231.5, 17] };
test('the nine turned away: seven come to MFL’s points, and in two MFL fills a spot nobody on the roster can fill', () => {
  for (const k of NINE) {
    const d = BY.get(k), best = bestByMix(d.season, couldPlay(d)); assert.equal(legal(d.season, d.players.filter((p) => p.starter).map((p) => p.pos)), false, 'what was started breaks the limits');
    if (!SHORT[k]) { assert.equal(best.total, d.mfl, k); continue; }
    assert.deepEqual([best.total, d.mfl, best.filled], SHORT[k], k); assert.equal(mflWay(d.season, d.week, d.players), d.mfl, `${k}: MFL’s own way gives its number`);
  }
});
test('the nine are answered, with the recorded lineup named as one the rules don’t allow', { todo: 'defect H1: all nine say only that the record doesn’t match, though the best lineup doesn’t depend on what was started' }, () => {
  for (const k of NINE) { const d = BY.get(k), r = run(d); assert.equal(r.best?.total, bestByMix(d.season, couldPlay(d)).total, k); }
});
// 2010 to 2025 only: a finished season has one listed team. The 2026 byes in the file are from October, before players moved, so they aren’t what MFL lists now.
test('MFL goes by the team a player is listed with, not the one he played for: of the players who scored while that team was off, it never picks one', () => {
  const mixed = new Set(NEW.filter((d) => d.season === 2010).map(key)), weeks = [...OLD.filter((d) => d.season < 2026 && !mixed.has(key(d))), ...NEW]; let scored = 0, picked = 0, wanted = 0;
  for (const d of weeks) for (const p of d.players) if (p.points !== null && p.bye === d.week) { scored++; if (p.mflPick) picked++; if (run(d).ok && run(d).best.starters.includes(p.id)) wanted++; }
  assert.equal(picked, 0); assert.ok(scored >= 40, String(scored)); assert.ok(wanted >= 25, String(wanted));
  console.log(`# scored while the listed team was off: ${scored}; MFL picked ${picked}; best lineups that need one: ${wanted}`);
});
test('nobody MFL shows on a bye without a score is ever in its best lineup, and no kicker, punter or defense is ever doubled in ours', () => {
  for (const d of [...OLD, ...NEW]) { const r = run(d); if (!r.ok) continue; const on = r.best.starters.map((id) => d.players.find((p) => p.id === id)); for (const g of ['PK', 'PN', 'DEF']) assert.ok(on.filter((p) => group(p.pos) === g).length <= 1); assert.ok(on.every((p) => !(p.points === null && p.bye === d.week))); }
});

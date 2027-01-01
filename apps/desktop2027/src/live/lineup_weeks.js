// Weeks that aren't this one: whether a roster can fill a later week's lineup, and the best lineup a team could have played in a finished week. Pure.
import { CURRENT_RULES, rulesFor, groupOf, tally, bestSet, placeInSlots, mostFirst } from './lineup_core.js';
import { listingOf } from './listing.js';

// ---------- later weeks ----------
/** MFL's roster designations (injured reserve and the like). The list gives no end date, so in a later week they mean "not known", never "out" (November 23 rules). */
const DESIGNATED = /^(ir\b|pup|nfi|suspended|susp\b|covid)/i, MAY_RETURN = /^(ir-(r|pup|nfi)\b|pup|nfi)/i, RETIRED = /^ret/i, OUT = /^out/i;
/** What an injury listing still says about a later week: retired, injured reserve and the like. Out, doubtful and questionable are about this week only, so they are null. */
export const laterListing = (status) => { const s = listingOf(status); return s && (DESIGNATED.test(s) || RETIRED.test(s)) ? s : null; };
/**
 * One player in one week. yes: counts. no: can't play whatever happens. maybe: depends on something, named in code.
 * Out and a designation are facts about the current week only. Questionable, doubtful and holdout never remove anyone.
 */
function standing(p, { week, currentWeek, listed }) {
  if (p.bye != null && p.bye === week) return ['no', 'bye'];
  if (listed && RETIRED.test(listed)) return ['no', 'retired'];
  if (!['active', 'taxi', 'ir'].includes(p.status)) return ['maybe', 'status_unknown'];
  if (p.nflTeam === 'FA') return ['maybe', 'no_nfl_team'];
  if (p.bye == null) return ['maybe', 'bye_unknown'];
  const now = currentWeek != null && week === currentWeek;
  if (listed && now && OUT.test(listed)) return ['no', 'out'];
  if (listed && DESIGNATED.test(listed)) return now && !MAY_RETURN.test(listed) ? ['no', 'designated'] : ['maybe', 'injury'];
  if (p.status === 'taxi') return ['maybe', 'promotion'];
  if (p.status === 'ir') return ['maybe', 'ir_return'];
  return ['yes', null];
}
const spotText = (r) => `${r.spots} ${r.slot} ${r.spots === 1 ? 'spot' : 'spots'}${r.allowed.length > 1 ? ` (${r.allowed.join(', ')})` : ''}`;
/**
 * Can this roster fill the whole lineup that week? All spots are looked at together: a player counts once, wherever he helps most.
 * covered: yes, with active players nothing is in doubt about. uncertain: only if someone returns, is promoted, or an unknown turns out well.
 * short: no. Even with every return and every promotion a spot stays empty.
 * players: [{id, pos, status, nflTeam, bye}], taxi and injured reserve included. injury(id): MFL's listing. activeLimit: to say when a move needs an open roster spot first.
 */
export function weekCoverage({ players, week, currentWeek = null, rules = CURRENT_RULES, injury = () => null, injuriesKnown = true, activeLimit = null }) {
  const list = players.map((p) => ({ ...p, pos: groupOf(p.pos ?? p.position) })).filter((p) => Object.hasOwn(rules.ranges, p.pos ?? '')), odd = players.filter((p) => !Object.hasOwn(rules.ranges, groupOf(p.pos ?? p.position) ?? ''));
  const all = list.map((p) => { const [can, code] = standing(p, { week, currentWeek, listed: listingOf(injury(p.id)) }); return { ...p, can, code }; });
  const pick = (test) => all.filter(test), size = (set) => bestSet(set, () => 0, { rules }).length, yes = pick((p) => p.can === 'yes'), maybe = pick((p) => p.can === 'maybe');
  const count = (set) => { const t = tally(rules); for (const p of bestSet(set, () => 0, { rules })) t.add(p.pos); return t; };
  const sure = size(yes), most = size([...yes, ...maybe]), full = rules.count, group = (p) => rules.groups.findIndex((g) => g.positions.includes(p.pos));
  const helps = (p) => size([...yes, p]) > sure, open = (t) => t.open().map((r) => ({ ...r, text: spotText(r) }));
  // An active player whose position can't be read might fill something, so nothing is called short for certain beside him.
  const doubt = odd.some((p) => p.status === 'active');
  const state = sure === full ? (injuriesKnown ? 'covered' : 'uncertain') : most === full || doubt ? 'uncertain' : 'short';
  const useful = sure === full ? [] : maybe.filter(helps), active = players.filter((p) => p.status === 'active').length;
  return {
    week, state, fillable: sure, most, of: full, short: open(count(yes)), certainlyShort: most === full || doubt ? [] : open(count([...yes, ...maybe])),
    uncertain: [...useful.filter((p) => p.status !== 'taxi').map((p) => ({ playerId: p.id, code: p.code })), ...(sure === full ? [] : odd.filter((p) => p.status === 'active').map((p) => ({ playerId: p.id, code: 'position_unknown' })))],
    options: useful.filter((p) => ['taxi', 'ir'].includes(p.status)).map((p) => ({ playerId: p.id, move: p.status === 'taxi' ? 'promote' : 'activate', code: p.code, solves: size([...yes, p]) === full })).sort((a, b) => b.solves - a.solves),
    needsRosterSpot: activeLimit === null ? null : active >= activeLimit, injuriesKnown,
    byes: pick((p) => p.code === 'bye' && p.status === 'active').map((p) => p.id), absent: pick((p) => p.can === 'no' && p.code !== 'bye' && p.status === 'active').map((p) => ({ playerId: p.id, code: p.code })),
    groups: rules.groups.map((g, i) => ({ positions: g.positions, spots: g.total, filled: size(yes.filter((p) => group(p) === i)) })),
  };
}
/** Every week from one to another, both included. */
export const weeksAhead = ({ fromWeek, toWeek, ...rest }) => Array.from({ length: Math.max(0, toWeek - fromWeek + 1) }, (_, i) => weekCoverage({ ...rest, week: fromWeek + i }));

// ---------- finished weeks ----------
// MFL's weekly results list a team's starters and bench as they were that week, and nobody on the taxi squad or injured reserve. Checked against MFL's weekly rosters:
// every row of 2018 to 2025, and 2026 Weeks 1 to 12 against the rosters saved those days. For 2010 to 2017 there is no such roster to check against, but MFL's
// own best lineups, which can only use players who could start, come to the same points as the best of that list.
const TOO_MANY = 35;   // no active roster has ever been allowed more
const NOTHING = 0;     // what a starter without a score adds to MFL's team score
const no = (code, reason, more = {}) => ({ ok: false, code, reason, ...more });
const sum = (rows) => rows.filter((p) => p.points !== null).reduce((n, p) => n + Math.round(p.points * 10), 0) / 10;   // MFL's team score is made the same way: a starter without a score adds nothing
/**
 * The best legal lineup a team could have played in a finished week, from the roster it had that week and that season's rules.
 * roster: that week's recorded list [{id, pos, points, starter, status}]. status is where he was THAT week: 'active', 'taxi' or 'ir'. Leave it out only when
 * the list is MFL's weekly results (source 'weekly_results'), which hold active players only. pos is his position that season.
 * bye: the week his NFL team was off, null when that isn't known. Leave points null when he has no score, never 0: a player with a score had a game, whatever team he is
 * listed with now (MFL lists the team he ended up with, and gets its own best lineup wrong that way). Without a score he is out if his team was off, because MFL doesn't take
 * a player on a bye. Otherwise he was free to start and adds nothing, which still beats a player who scored below zero.
 * hadGame: true or false when it is settled whether his NFL team played that week, null when it can't be. When it is given it decides, and bye is not looked at.
 * unsure: the players without a score whose place in the best lineup can't be settled because of that, on a bye_unknown answer and on one whose points are the same either way.
 * recordedTotal: the team's score. mflBest: MFL's own best-lineup points for that week when they were saved; agrees says whether they match.
 * Never pass today's roster. Anything missing gives {ok: false, code, reason}; nothing is filled in.
 */
export function hindsight({ season, week, final, roster, source = null, recordedTotal = null, mflBest = null }) {
  if (final !== true) return no('not_final', `Week ${week} isn’t final.`);
  const rules = rulesFor(season); if (!rules.ok) return no('no_rules', rules.reason);
  if (!Array.isArray(roster) || !roster.length) return no('no_roster', `This team’s roster for Week ${week} of ${season} isn’t recorded here.`);
  const rows = roster.map((p) => ({ ...p, pos: groupOf(p.pos ?? p.position), points: typeof p.points === 'number' && Number.isFinite(p.points) ? p.points : null }));
  if (new Set(rows.map((p) => p.id)).size !== rows.length) return no('record_mismatch', 'A player is recorded twice that week.');
  const placed = rows.every((p) => ['active', 'taxi', 'ir'].includes(p.status)), listed = source === 'weekly_results' && rows.every((p) => p.status == null);
  if (!placed && !listed) return no('status_unknown', `Who was active, on the taxi squad or on injured reserve in Week ${week} of ${season} isn’t recorded here.`);
  const active = rows.filter((p) => listed || p.status === 'active'), started = rows.filter((p) => p.starter);
  if (listed && active.length > TOO_MANY) return no('status_unknown', 'That week’s list has more players than an active roster holds, so it includes some who couldn’t start.');
  if (!active.some((p) => !p.starter)) return no('no_roster', `Only the starters are recorded for Week ${week} of ${season}, not the bench.`);
  if (active.some((p) => !Object.hasOwn(rules.ranges, p.pos ?? ''))) return no('position_unknown', 'A player’s position that week isn’t known.');
  if (!active.some((p) => p.points !== null)) return no('no_scores', `Player scores for Week ${week} of ${season} aren’t recorded here.`);
  // The recorded lineup has to fit that season's spots and add up to the recorded score. When it doesn't, the record is wrong for that week, and so would the answer be. actual.allowed: whether it kept to the position limits.
  const t = tally(rules); for (const p of started) t.add(p.pos);
  const allowed = t.legal();   // more starters than spots is two weeks mixed together. The right number in positions the limits don't allow is only a lineup MFL shouldn't have taken
  if (!started.length || started.some((p) => !active.includes(p)) || (!allowed && started.length > rules.slots.length)) return no('record_mismatch', 'The recorded lineup doesn’t match that season’s rules, so a best lineup can’t be worked out.');
  const actual = sum(started); if (recordedTotal !== null && Math.abs(actual - recordedTotal) > 1e-9) return no('record_mismatch', 'The recorded scores don’t add up to the team’s score.');
  const off = (p) => p.points === null && (p.hadGame === undefined ? p.bye === week : p.hadGame === false), unsure = (p) => p.points === null && (p.hadGame === undefined ? p.bye == null : p.hadGame === null);
  const pick = (list) => bestSet(list, (a, b) => mostFirst(a.points ?? NOTHING, b.points ?? NOTHING) || ((a.points === null) - (b.points === null)) || (Boolean(b.starter) - Boolean(a.starter)) || String(a.id).localeCompare(String(b.id)), { rules });
  const best = pick(active.filter((p) => !off(p) && !unsure(p)));
  const most = active.some(unsure) ? pick(active.filter((p) => !off(p))) : best, open = most.filter(unsure).map((p) => p.id);
  if (sum(most) !== sum(best)) return no('bye_unknown', 'The best lineup depends on a player without a score, and whether his team had a game isn’t known.', { unsure: open });
  const played = new Set(started.map((p) => p.id)), chosen = new Set(best.map((p) => p.id)), total = sum(best);
  return { ok: true, season, week, rules, best: { slots: placeInSlots(best, {}, { rules }).slots, starters: [...chosen], total }, actual: { starters: [...played], total: actual, allowed }, left: !allowed && actual > total ? null : Math.round((total - actual) * 10) / 10,
    agrees: mflBest === null ? null : Math.abs(total - mflBest) < 0.05, start: [...chosen].filter((id) => !played.has(id)), sit: [...played].filter((id) => !chosen.has(id)), withoutScore: active.filter((p) => p.points === null).map((p) => p.id), onBye: active.filter(off).map((p) => p.id), unsure: open, empty: rules.count - best.length };
}

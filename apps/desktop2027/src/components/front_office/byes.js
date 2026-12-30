// Byes across the roster, week by week, and the spots that can't be filled. The answer about a lineup is Weeks Ahead's (live/lineup_weeks.js): nothing here works one out.
import { h } from '../../lib/dom.js';
import { weeksAhead, CURRENT_RULES } from '../game_day/rules.js';
import { coverText } from '../game_day/weeks_ahead.js';
import { SEASON_LIMIT } from '../../data/roster_limit.js';
import { currentWeek, lastWeek } from '../league/season_model.js';
import { sectionHref } from '../kit/kit.js';
import { H, Go, NameLink, table, small } from './desk.js';

const SPOT = { ir: 'IR', taxi: 'taxi' };
/** -> {now, last, weeks: [{week, out: [row], cover or null}], unknown: [row]}. cover is null for a week that has started or is over: today's roster says nothing about it. */
export function byeWeeks(d) {
  const { team, snapshot, index } = d, now = Number.isInteger(snapshot.rosters?.week) ? snapshot.rosters.week : currentWeek(snapshot), last = lastWeek(snapshot);
  const rows = team.rows.filter((r) => r.player), players = rows.map((r) => ({ id: r.id, pos: r.pos, status: r.status, nflTeam: r.player.noTeam ? 'FA' : r.player.team, bye: r.player.bye }));
  const ahead = new Map((now < last ? weeksAhead({ players, fromWeek: now + 1, toWeek: last, currentWeek: now, injury: (id) => index.byId.get(id)?.injury?.status ?? null, injuriesKnown: Boolean(snapshot.injuries?.rows), activeLimit: SEASON_LIMIT, rules: CURRENT_RULES }) : []).map((w) => [w.week, w]));
  const byes = [...new Set(rows.map((r) => r.player.bye).filter((b) => Number.isInteger(b)))], list = [...new Set([...byes, ...ahead.keys()])].sort((a, b) => a - b);
  return { now, last, weeks: list.map((week) => ({ week, out: rows.filter((r) => r.player.bye === week), cover: ahead.get(week) ?? null })), unknown: rows.filter((r) => r.player.bye == null && !r.player.noTeam) };
}
export function Byes(d) {
  const { season } = d.index, { now, last, weeks, unknown } = byeWeeks(d), left = weeks.filter((w) => w.cover), gone = weeks.filter((w) => !w.cover), any = left.some((w) => w.out.length);
  const names = (list) => (list.length ? list.map((r, i) => [i ? ', ' : '', NameLink(d, r.id), ' ', small([r.pos, SPOT[r.status]].filter(Boolean).join(', '))]) : small('Nobody'));
  const spots = ({ cover: c }) => [h('b', { class: c.state === 'short' ? 'gd-short' : null }, coverText(c)), c.state === 'covered' ? null : h('small', { class: 'gd-block' }, c.state === 'short' ? 'Can’t be filled with the players you have.' : c.short.length ? `Depends on a return or a call-up: ${c.short.map((s) => s.text).join(', ')}.` : 'Something about this week isn’t known.')];
  const show = (caption, list, more) => table(caption, [['Week', 'l'], ['On a bye', 'l wrap'], ...(more ? [['Full lineup', 'l wrap']] : [])], list.map((w) => [`Week ${w.week}`, names(w.out), ...(more ? [spots(w)] : [])]), { stack: true });
  if (!left.length && !unknown.length && gone.length) return h('details', { class: 'fo-how', id: 'fo-byes' }, h('summary', null, `Byes in ${season}`), show('Byes already played', gone, false));
  return h('section', { class: 'fo-block', id: 'fo-byes', 'aria-label': 'Byes' }, H('Byes', small(`${season}, by week`)),
    left.length ? [any ? null : h('p', null, `Nobody on this roster has a bye after Week ${now}.`), show('Byes in the weeks to come', left, true), h('p', { class: 'muted' }, 'From today’s roster. Questionable and doubtful players count as able to play.')] : h('p', null, now >= last ? 'No weeks are left this season.' : 'No byes are on record for your players.'),
    gone.length ? h('details', null, h('summary', null, `Byes up to Week ${now}`), show('Byes already played', gone, false)) : null,
    unknown.length ? h('p', { class: 'muted' }, `Bye not known: ${unknown.map((r) => r.name).join(', ')}.`) : null,
    h('p', null, Go('Weeks Ahead in Game Day', sectionHref('game-day', 'My Matchups'), 'fo-nm fo-alone')));
}

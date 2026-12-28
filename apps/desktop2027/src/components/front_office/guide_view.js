// Cap Plan, Dates: the off-season decision guide. Every date in order with its state, what is decided, what it waits for and how long is left; beside it,
// where the team stands for next season. Facts only: it never says which player to keep, tag or cut.
import { h } from '../../lib/dom.js';
import { dayLabel, RULES } from '../../data/cap_team.js';
import { decisionGuide, GUIDE_STATES, BASIS_WORDS } from '../../data/decision_guide.js';
import { tagChoices } from '../../data/tag_choice.js';
import { nextRoomNote } from '../../data/cap_room.js';
import { rosterLimit, ofLimit } from '../../data/roster_limit.js';
import { atMost, plural } from '../../format/index.js';
import { store } from '../../core/store.js';
import { sectionHref } from '../kit/kit.js';
import { ownOr } from '../kit/own.js';
import { money, block, facts } from './parts.js';
import { ChargesAhead, Deadlines } from './league_facts.js';
import { limitsToday } from './cap_head.js';
import { notMine, planName } from './plan_panel.js';
import { H, Tag, Go, table, small, planHref } from './desk.js';

const TONE = { done: 'is-open', next: 'is-soon', auto: 'is-closed', blocked: 'is-off', late: 'is-off', passed: null }, actions = sectionHref('front-office', 'Contract Actions');
const GO = { tags: ['Tags', `${actions}/tags`], extend: ['Extend', `${actions}/extend`], draft: ['Rookie Draft', '#/rookie-draft'], roster: ['Roster & Contracts', sectionHref('front-office', 'Roster & Contracts')], auction: ['Auctions', '#/auctions'], actions: ['Contract Actions', actions] };
/** 20:00 -> 8:00 PM ET. */
const clock = (t) => { const [hh, mm] = t.split(':').map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'} ET`; };
const left = (r) => (r.days === null ? [h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'Not known')] : r.days === 0 ? 'Today' : r.days > 0 ? `in ${plural(r.days, 'day')}` : `${plural(-r.days, 'day')} ago`);
export function Guide(d) {
  const { team, snapshot } = d, next = team.off.season, y = team.plan[team.off.ahead], ending = team.rows.filter((r) => r.finalYear).length, active = ofLimit(team.counts.active, rosterLimit(snapshot));
  const taggable = team.rows.filter((r) => r.actions.some((a) => a.key === 'tag')), chosen = notMine(d) ? {} : tagChoices(store, d.me, team.season + 1).settle(taggable, team.rows.filter((r) => r.tagLimit?.state === 'check')).chosen;
  const rows = decisionGuide(snapshot, team, chosen);
  const over = limitsToday(d).filter((l) => l[2] === 'bad'), late = rows.filter((r) => r.state === 'late');
  const needed = [...over.map((l) => `${l[0]}: ${l[3] || l[1]}`), ...late.map((r) => r.title)], { lineup } = d.none, plans = d.book.plans;
  return [h('div', { class: 'fo-split fo-guide' }, h('div', null, H(ownOr(d.me, `Your ${next} offseason, in date order`, `The ${next} offseason, in date order`)),
    table(`Decisions for the ${next} offseason`, [['State', 'l'], ['When', 'l'], ['Decision', 'l wrap'], ['Time left', 'l'], [h('span', { class: 'sr-only' }, 'Go to'), 'l']], rows.map((r) => [Tag(GUIDE_STATES[r.state], TONE[r.state]),
      [r.day ? h('span', { class: 'gd-block' }, `${dayLabel(r.day)}${r.time ? `, ${clock(r.time)}` : ''}`) : h('span', { class: 'gd-block muted' }, 'Date not set'), Tag(BASIS_WORDS[r.basis] ?? BASIS_WORDS.unset)],
      [h('strong', null, r.title), h('small', { class: 'gd-block' }, r.detail), r.waits ? h('small', { class: 'gd-block' }, `Waits for: ${r.waits}`) : null, r.note ? h('small', { class: 'gd-block' }, r.note) : null], left(r), r.go ? Go(GO[r.go][0], GO[r.go][1]) : null]), { stack: true, cls: 'fo-top' }),
    h('p', { class: 'muted' }, 'Automatic is something the league does; it needs nothing from you. Blocked means its date isn’t set. Overdue means something required wasn’t done. An official date is on the league calendar; a calculated one comes from the league’s date rules and never opens anything by itself.')),
  h('div', null, H(ownOr(d.me, `Where you stand for ${next}`, `Where this team stands for ${next}`)), facts([[`${next} salaries`, money(y.salary), `${plural(y.players, 'player')} on the cap, ${team.rows.filter((r) => r.status === 'taxi' && r.years.length > 1).length} on taxi`], ['Effective cap room', y.room === null ? money(null) : y.room < 0 || !y.atMost ? money(y.room) : atMost(y.room), y.room !== null && y.room < 0 ? 'Over. You have until the auction to get under.' : nextRoomNote(y)],
    [`Ending with ${team.season}`, plural(ending, 'contract')], ['Loaded contracts', `${team.loaded.count} of ${team.loaded.limit}`, team.loaded.unknown ? `${team.loaded.unknown} more can’t be told.` : `Counting contracts that run into ${next}.`], ['Active roster', active, `The minimum is ${RULES.rosterMin}.`], ['Cap floor', money(RULES.floor), 'Reach it during the auction or by the contract deadline.'],
    ['Required now', needed.length ? needed.join(' ') : 'Nothing', needed.length ? null : 'Tags, extensions, restructures and options are all optional.'], ['Your plans', plans.length === 1 ? planName(d, plans[0]) : plural(plans.length, 'plan'), [d.book.kept ? 'Kept in this browser. ' : 'Not kept after this visit. ', Go('Compare', planHref('compare'))]],
    ['Starting spots', `${lineup.filled} of 18`, [`Filled by players signed for ${next}. `, Go(`Roster for ${next}`, planHref('plan'))]]]))), ChargesAhead(team), Deadlines(team)];
}

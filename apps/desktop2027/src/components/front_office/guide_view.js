// League › Calendar, My Calendar: this owner's offseason in date order. Every date with its state, what is decided, what it waits for and how long is left, and the
// league's own contract deadlines. It was a tab of the Cap Plan; the choices themselves are made there. Facts only: it never says which player to keep, tag or cut.
import { h } from '../../lib/dom.js';
import { dayLabel, officeTeam } from '../../data/cap_team.js';
import { decisionGuide, GUIDE_STATES, BASIS_WORDS } from '../../data/decision_guide.js';
import { plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { ownOr } from '../kit/own.js';
import { Deadlines } from './league_facts.js';
import { limitsToday } from './cap_head.js';
import { notMine } from './plan_panel.js';
import { H, Tag, Go, table, openDesk } from './desk.js';

const TONE = { done: 'is-open', next: 'is-soon', auto: 'is-closed', blocked: 'is-off', late: 'is-off', passed: null }, actions = sectionHref('front-office', 'Decisions & Cap Plan');
const GO = { tags: ['Tags', `${actions}/tags`], extend: ['Extend', `${actions}/extend`], draft: ['Rookie Draft', '#/rookie-draft'], roster: ['Roster', sectionHref('front-office', 'Roster')], auction: ['Auctions', '#/auctions'], actions: ['Decisions', actions] };
/** 20:00 -> 8:00 PM ET. */
const clock = (t) => { const [hh, mm] = t.split(':').map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'} ET`; };
const left = (r) => (r.days === null ? [h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'Not known')] : r.days === 0 ? 'Today' : r.days > 0 ? `in ${plural(r.days, 'day')}` : `${plural(-r.days, 'day')} ago`);
/** For the team being viewed, or null when its contracts aren't here. */
export function OffseasonDates(snapshot, me) {
  const found = snapshot.contracts && snapshot.rosters ? officeTeam(snapshot, me) : null; if (!found?.rows?.length) return null;
  const d = openDesk(snapshot, found), { team } = d, next = team.off.season;
  const chosen = notMine(d) ? {} : Object.fromEntries(d.book.plan.moves.filter((m) => m.k === 'tag').map((m) => team.rows.find((r) => r.id === m.id)).filter((r) => r?.tag?.side).map((r) => [r.tag.side, r]));
  const rows = decisionGuide(snapshot, team, chosen), over = limitsToday(d).filter((l) => l[2] === 'bad'), late = rows.filter((r) => r.state === 'late'), needed = [...over.map((l) => `${l[0]}: ${l[3] || l[1]}`), ...late.map((r) => r.title)];
  return h('section', { class: 'fo-real cal-off', 'aria-label': `The ${next} offseason, in date order` }, H(ownOr(d.me, `Your ${next} offseason, in date order`, `The ${next} offseason, in date order`), Go('Decisions & Cap Plan', actions)),
    h('p', null, h('b', null, 'Required now: '), needed.length ? needed.join(' ') : 'nothing. Tags, extensions, restructures and options are all optional.'),
    table(`Decisions for the ${next} offseason`, [['State', 'l'], ['When', 'l'], ['Decision', 'l wrap'], ['Time left', 'l'], [h('span', { class: 'sr-only' }, 'Go to'), 'l']], rows.map((r) => [Tag(GUIDE_STATES[r.state], TONE[r.state]),
      [r.day ? h('span', { class: 'gd-block' }, `${dayLabel(r.day)}${r.time ? `, ${clock(r.time)}` : ''}`) : h('span', { class: 'gd-block muted' }, 'Date not set'), Tag(BASIS_WORDS[r.basis] ?? BASIS_WORDS.unset)],
      [h('strong', null, r.title), h('small', { class: 'gd-block' }, r.detail), r.waits ? h('small', { class: 'gd-block' }, `Waits for: ${r.waits}`) : null, r.note ? h('small', { class: 'gd-block' }, r.note) : null], left(r), r.go ? Go(GO[r.go][0], GO[r.go][1]) : null]), { stack: true, cls: 'fo-top' }),
    h('p', { class: 'muted' }, 'Automatic is something the league does; it needs nothing from you. Blocked means its date isn’t set. Overdue means something required wasn’t done. An official date is on the league calendar; a calculated one comes from the league’s date rules and never opens anything by itself.'), Deadlines(team));
}

// The contract decisions that close next, for the owner's own Home and the panel under the header. The dates and the players are Decisions & Cap Plan's own (desk.js
// closingNext); nothing is worked out here. A decision is a choice, so it is never counted with what a team has to do and never shares its red box.
import { h } from '../../lib/dom.js';
import { icon } from '../icons.js';
import { officeTeam } from '../../data/cap_team.js';
import { openDesk, closingNext, NameLink, at, leftWords } from '../front_office/desk.js';
import { sectionHref } from '../kit/kit.js';
import { plural } from '../../format/index.js';
import { tagStatus } from '../../data/tag_status.js';
import { whenLabel } from '../standings/calendar_verified.js';
import { ActionTag, ACTIONS, actionKey } from '../front_office/action_tag.js';

function soonest(snapshot, id) {
  const team = snapshot.rosters ? officeTeam(snapshot, id) : null; if (!team?.rows?.length) return null;
  const d = openDesk(snapshot, team), next = closingNext(d); if (!next.length) return null;
  const all = next.reduce((n, g) => n + g.ids.length, 0); return { d, first: next[0], all, more: all - next[0].ids.length };
}
const names = (d, g) => g.ids.map((x, i) => [i ? ', ' : '', NameLink(d, x)]);
const decisions = (n) => plural(n, 'decision'), page = () => sectionHref('front-office', 'Decisions & Cap Plan');
/** Before the season's own windows open again, the choice that closes first is tags: how many the team may use, who can be tagged and until when. null before the offseason opens. */
function TagsOnHome(snapshot, id) {
  const team = snapshot.rosters && snapshot.contracts ? officeTeam(snapshot, id) : null; if (!team?.rows?.length || !team.off.ahead || !team.off.open) return null;
  const tags = tagStatus(team), due = snapshot.calendar?.rows?.find((r) => r.season === team.off.season && r.key === 'tagDeadline' && r.start >= team.today); if (!due || !tags.total) return null;
  return h('section', { class: 'hgroup is-choices h-closing', 'aria-labelledby': 'home-choices-h' }, h('div', { class: 'hgroup-h' }, h('h3', { id: 'home-choices-h' }, 'Contract decisions'), h('span', { class: 'muted cap' }, 'Optional')),
    h('div', { class: 'hgroup-b' }, h('p', null, ActionTag('tag'), ' ', h('b', null, `${plural(tags.total, 'player')} can be tagged`)), h('p', { class: 'muted cap' }, `Two at most: 1 offense and 1 defense, K or P · closes ${whenLabel(due)}`)),
    h('div', { class: 'hgroup-a' }, h('a', { class: 'ulink', href: `${page()}/tags` }, 'Tags ', icon('arrow-right'))));
}
/** On Home: how many are open, the ones that close first by name, and the way to all of them. null when none is open. */
export function ClosingOnHome(snapshot, id) {
  const c = soonest(snapshot, id); if (!c) return TagsOnHome(snapshot, id); const { d, first, all, more } = c;
  return h('section', { class: 'hgroup is-choices h-closing', 'aria-labelledby': 'home-choices-h' }, h('div', { class: 'hgroup-h' }, h('h3', { id: 'home-choices-h' }, 'Contract decisions'), h('span', { class: 'muted cap' }, `Optional · ${all} open`)),
    h('div', { class: 'hgroup-b' }, h('p', null, ActionTag(first.kind), ' ', h('b', null, names(d, first))), h('p', { class: 'muted cap' }, `Closes ${at(first.closes)} · `, h('b', { class: 'h-left' }, leftWords(first.closes, d.now)), more ? ` · ${more} more later` : null)),
    h('div', { class: 'hgroup-a' }, h('a', { class: 'ulink', href: page() }, 'Decisions & Cap Plan ', icon('arrow-right'))));
}
/** The same facts as rows of the panel. */
export function ClosingInPanel(snapshot, id) {
  const c = soonest(snapshot, id); if (!c) return []; const { d, first, all, more } = c;
  return [h('div', { class: 'upn-g upn-dv' }, h('h3', { class: 'upn-t' }, 'Contract decisions'), h('span', null, '· not counted · optional')),
    h('div', { class: 'upn-it' }, h('div', null, h('b', null, ACTIONS[actionKey(first.kind)][0], ': ', first.ids.map((x) => d.nameOf(x)).join(', ')), h('small', null, `Closes ${at(first.closes)}${more ? ` · ${decisions(all)} open in all` : ''}`)),
      h('div', { class: 'acts' }, h('a', { class: 'ulink', href: page() }, 'Review ', icon('arrow-right'))))];
}

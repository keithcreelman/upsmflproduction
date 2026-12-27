// The contract decisions that close next, on the owner's own Home. The dates and the players are Contract Actions' own (desk.js closingNext); nothing is
// worked out here. A decision is a choice, so it is never counted with what a team has to do.
import { h } from '../../lib/dom.js';
import { officeTeam } from '../../data/cap_team.js';
import { openDesk, closingNext, KIND, NameLink, at, leftWords } from '../front_office/desk.js';
import { sectionHref } from '../kit/kit.js';

const SHOWN = 2;
export function ClosingOnHome(snapshot, id) {
  const team = snapshot.rosters ? officeTeam(snapshot, id) : null; if (!team?.rows?.length) return null;
  const d = openDesk(snapshot, team), next = closingNext(d); if (!next.length) return null;
  const more = next.slice(SHOWN).reduce((n, g) => n + g.ids.length, 0);
  return h('div', { class: 'halerts h-closing' }, h('h3', { class: 'hlabel' }, 'Contract decisions closing soon ', h('small', null, 'optional')),
    next.slice(0, SHOWN).map((g) => h('div', { class: 'hupdate' }, h('div', null, h('div', { class: 'hupdate-h' }, h('span', { class: 'htag' }, KIND[g.kind]), h('b', null, g.ids.map((x, i) => [i ? ', ' : '', NameLink(d, x)]))), h('p', { class: 'muted cap' }, `Closes ${at(g.closes)}`)),
      h('div', { class: 'hupdate-a' }, h('b', { class: 'h-left' }, leftWords(g.closes, d.now))))),
    h('p', null, h('a', { class: 'ulink', href: sectionHref('front-office', 'Contract Actions') }, more ? `Contract Actions, with ${more} more` : 'Contract Actions')));
}

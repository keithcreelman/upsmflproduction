// The short name of a contract action, the same on every page, with its color and how far along it is. Both are always written as well: the color repeats the
// kind, and the outline repeats the stage. Only something that has really happened is filled in, so a player who can be tagged never looks tagged.
import { h } from '../../lib/dom.js';
import { ANY_HELD } from '../../data/tag_holds.js';

export const ACTIONS = Object.freeze({
  mym: ['MYM', 'Mid-Year Multi: keeps a player on a one-year contract for two or three years at the same salary', 'MYM made'], extend: ['Extension', 'Adds one or two years to a contract in its last year', 'Extended'],
  tag: ['Franchise tag', 'Keeps a player for one more year at the tag price', 'Tagged'], restructure: ['Restructure', 'Moves the same money between the years left on a contract', 'Restructured'], option: ['Rookie option', 'Adds a year to a first-round rookie contract', 'Option used'],
});
/** How far along an action is, in the order it happens. [name, what it means] */
export const STAGES = Object.freeze({
  open: ['Open now', 'It can be done today. The last day is beside it.'],
  can: ['Eligible', 'The player qualifies, but it can’t be done yet. Nothing has happened.'],
  ask: ['Awaiting review', 'The commissioner still has to settle whether the league’s rule allows it for this player. He isn’t counted as eligible, and nothing has happened.'],
  soon: ['Opens later', 'It opens on a later day or in a later season. Nothing can be done until then.'],
  sent: ['Sent, not confirmed', 'It was sent from here, and MFL hasn’t confirmed it.'],
  done: ['Completed', 'It is on the league’s record.'],
});
// The planner, the list of moves and the league's own record each shorten the names their own way.
const SAME = { ext: 'extend', extension: 'extend', extendLater: 'extend', rs: 'restructure', opt: 'option' };
/** The key of ACTIONS for any page's word for it, or null for something that isn't one of the five. */
export const actionKey = (kind) => (Object.hasOwn(ACTIONS, kind) ? kind : SAME[kind] ?? null);
/** The short name in running text: 'MYM' stays in capitals, the others don't. */
export const actionInText = (kind) => (kind === 'mym' ? 'MYM' : ACTIONS[kind][0].toLowerCase());
/** The bare word, with what MYM stands for behind it. */
export const ActionWord = (kind) => (kind === 'mym' ? h('abbr', { title: ACTIONS.mym[1] }, 'MYM') : ACTIONS[kind][0]);
/** One action as a label. stage: a key of STAGES. A completed one says so in its own words ("Tagged"); label replaces the word where the page has a closer one. */
export function ActionTag(kind, stage = 'open', label = null) {
  const key = actionKey(kind), [, about, past] = ACTIONS[key], done = stage === 'done';
  return h('span', { class: `act-tag for-${key} at-${stage}`, title: `${about}. ${STAGES[stage][0]}.` }, done ? h('span', { class: 'act-mark', 'aria-hidden': 'true' }, '✓') : null, label ?? (done ? past : ActionWord(key)));
}
/** The class for a square of the action's color before words that already name it. Nothing for a cut or a trade, which have no color. */
export const actionMark = (kind) => { const key = actionKey(kind); return key ? { class: `act-mk for-${key}` } : null; };
/** What the colors and the outlines mean, for a page that shows several. */
export const ActionKey = () => h('details', { class: 'fo-how act-key', 'data-more': 'act-key' }, h('summary', { 'data-fk': 'act-key' }, 'What the colors and outlines mean'), h('div', { class: 'act-key-b' },
  h('div', null, h('b', null, 'The color is the kind of action'), h('p', { class: 'act-row' }, Object.keys(ACTIONS).map((k) => ActionTag(k, 'open')))),
  h('div', null, h('b', null, 'The outline is how far along it is'), h('dl', null, Object.entries(STAGES).filter(([k]) => k !== 'ask' || ANY_HELD).map(([k, [name, means]]) => [h('dt', null, ActionTag('extend', k, name)), h('dd', null, means)]))),
  h('p', { class: 'muted' }, 'Red is only for a broken rule or an error. “In your plan” is a note to yourself: nothing has been sent.')));

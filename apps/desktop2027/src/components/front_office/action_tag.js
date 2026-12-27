// The short name of a contract action, the same on every page, with what it stands for. The word always carries the meaning; a color may be added to it here, once.
import { h } from '../../lib/dom.js';

export const ACTIONS = Object.freeze({
  mym: ['MYM', 'Mid-Year Multi: keeps a player on a one-year contract for two or three years at the same salary'], extend: ['Extension', 'Adds one or two years to a contract in its last year'],
  tag: ['Franchise tag', 'Keeps a player for one more year at the tag price'], restructure: ['Restructure', 'Moves the same money between the years left on a contract'], option: ['Rookie option', 'Adds a year to a first-round rookie contract'],
});
/** The short name in running text: 'MYM' stays in capitals, the others don't. */
export const actionInText = (kind) => (kind === 'mym' ? 'MYM' : ACTIONS[kind][0].toLowerCase());
/** The bare word, with what MYM stands for behind it. */
export const ActionWord = (kind) => (kind === 'mym' ? h('abbr', { title: ACTIONS.mym[1] }, 'MYM') : ACTIONS[kind][0]);
/** kind: a key of ACTIONS. The words behind the short name are read out as well as shown when it is pointed at. */
export const ActionTag = (kind) => h('span', { class: `htag act-tag is-${kind}`, title: ACTIONS[kind][1] }, kind === 'mym' ? h('abbr', { title: ACTIONS.mym[1] }, 'MYM') : ACTIONS[kind][0]);

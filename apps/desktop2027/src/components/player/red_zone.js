// The red-zone rushing of a quarterback or a running back on his page: the counts with their place at the position, his part of the team's chances, and the kneel-downs that are in
// his official carries and in nothing else here. A figure nobody has for him says so. It is never a zero.
import { h } from '../../lib/dom.js';
import { Meter } from '../../lib/svg.js';
import { RED_ZONE_NOTE, redZoneSums, zoneTo } from '../../data/red_zone.js';
import { NO_SHARE, SHARE_NOTE, TEAM_LEAST } from '../../data/shares.js';
import { ZONE } from '../../data/football_stats.js';
import { place } from '../../data/player_stats.js';

const ROWS = [['in20', ZONE.rz20[0]], ['in10', ZONE.rz10[0]], ['in5', ZONE.rz5[0]], ['td', ZONE.rztd[0]]];
/** What the older list of close-range figures calls the same four. A block with figures takes their place, so no count is on the page twice. */
export const COVERED = Object.freeze(['Red-zone carries', 'Carries inside the 10', 'Carries inside the 5', 'Red-zone rushing TD']);
export const hasRedZone = (pos) => pos === 'QB' || pos === 'RB';
/** "63 of 72 team chances, 88%", from his chances and his team's (shares.js). Under the least it is the two counts and no percent; with no chance at all it says that. null: not known. */
export const shareText = (c) => (!c ? `not on record. ${NO_SHARE}` : !c.team ? 'his team had no rush inside the 20 in his games' : c.share === null ? `${c.his} of ${c.team}` : `${c.his} of ${c.team} team chances, ${Math.round(c.share)}%`);
/** "Official rush attempts 88, 10 of them kneel-downs". */
export const officialText = (attempts, kneels) => `Official rush attempts ${attempts.toLocaleString('en-US')}, ${kneels ? `${kneels} of them ${kneels === 1 ? 'a kneel-down' : 'kneel-downs'}` : 'no kneel-downs'}`;
/** { node, known }: the block, and whether it covers the very weeks asked for, so that it can take the place of the older list. Its own weeks are always named. book, season, from, to: which weeks. attempts: his carries in the box score for the same weeks, or null. posOf(id): who he is compared with. ordinal(n): "3rd". partOf(to): his part of his team's chances through that week. */
export function RedZone({ book, season, from, to, id, pos, attempts, posOf, ordinal, heading, partOf = () => null }) {
  const last = zoneTo(book, season, to), partly = last !== null && last < to, all = last === null || last < from ? null : redZoneSums(book, season, from, last), z = all?.get(id) ?? null, weeks = from === last ? `Week ${last}` : `Weeks ${from}–${last}`;
  const title = h(`h${heading}`, null, 'Red-zone rushing', z ? h('span', { class: 'pp-mu' }, ` ${season}, ${weeks}`) : null);
  if (!z) return { known: false, node: h('div', { class: 'pp-zone' }, title, h('p', { class: 'pp-mu' }, 'Not on record')) };
  const group = [...all].filter(([who]) => posOf(who) === pos).map(([, r]) => r);
  return { known: !partly, node: h('div', { class: 'pp-zone' }, title, ROWS.map(([k, label]) => { const at = z[k] ? place(z[k], group.map((r) => r[k])) : null; return h('div', { class: 'pp-stat' }, h('span', null, label), h('b', null, String(z[k])), at?.above == null ? h('span') : Meter(at.above), h('span', { class: 'pp-rk' }, at ? `${ordinal(at.rank)} of ${at.of}` : '')); }),
    h('p', { class: 'pp-p' }, `Team share: ${shareText(partOf(last)?.rush_in20 ?? null)}`), partly ? h('p', { class: 'pp-mu' }, `The league’s play-by-play here stops at Week ${last}. His other statistics run through Week ${to}.`) : typeof attempts === 'number' ? h('p', { class: 'pp-mu' }, officialText(attempts, z.kneels)) : null,
    h('details', { class: 'pp-how' }, h('summary', null, 'What counts'), h('p', null, RED_ZONE_NOTE), h('p', null, `Team share is his part of the rushes his team started inside the 20. ${SHARE_NOTE} Under ${TEAM_LEAST} it has no percent, because a few plays would decide it. The closer counts have none: a team gets too few of those.`))) };
}

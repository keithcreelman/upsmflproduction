// The small pieces of the approved Market design that every Market view uses: chips, notices, the two-column facts list, and the quiet "How this works".
import { h } from '../../lib/dom.js';
import { playerName, NO_POSITION } from '../../data/player_index.js';
import { Face, InjuryCode, tablePhotos } from '../player/portrait.js';
import { moneyExact, moneyCompact, isAmount, dateLabel, timeLabel, snapshotDateLabel, easternTimeLabel } from '../../format/index.js';

/** Evidence, what a rule says, and where something stands. Words always; the border is the second cue. */
const CHIPS = Object.freeze({ actual: 'Actual', calculated: 'Calculated', sample: 'Sample', provisional: 'Provisional', unverified: 'Not verified', restriction: 'Restriction', warning: 'Warning', info: 'Information', passes: 'Passes' });
export const Chip = (kind, text = CHIPS[kind]) => h('span', { class: `ulab mk-${kind}` }, text);
/** A state in a row of states: on is the one that is true now. */
export const Step = (text, on = false, tone = 'on') => h('span', { class: `ulab mk-step${on ? ` mk-${tone}` : ''}`, 'aria-current': on ? 'true' : null }, text);
/** A status in a key or a receipt. tone: ok, warn, bad, info or quiet. The words carry it; the color is the second cue. */
export const Status = (text, tone = 'quiet') => h('span', { class: `ulab mk-step mk-key is-${tone}` }, text);
export const Notice = (tone, ...rest) => h('div', { class: `mk-nt is-${tone}` }, ...rest);
/** rows: [term, facts][] */
export const Facts = (rows, more = '') => h('dl', { class: `mk-kv${more}` }, rows.filter(Boolean).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
export const Dim = (...text) => h('small', { class: 'mk-dim' }, ...text);
export const Help = (lines, label = 'How this works') => h('details', { class: 'mk-help' }, h('summary', null, h('span', { class: 'mk-q', 'aria-hidden': 'true' }, '?'), label), h('ul', { class: 'kit-lines' }, lines.filter(Boolean).map((t) => h('li', null, t))));
export const Head = (text, side = null, id = null) => h('h3', { class: 'mk-h', id, tabindex: id ? '-1' : null }, text, side ? [' ', h('span', { class: 'mk-h-m' }, side)] : null);
/** $19K when nothing is lost by saying it short, $15,500 when it would be. */
export const usd = (v) => (!isAmount(v) ? 'not known' : Math.abs(v) >= 1000 && v % 1000 === 0 ? moneyCompact(v) : moneyExact(v));
/** Cap room in words: an amount over the cap is said, never shown as a minus sign alone. */
/** Room when part of what counts isn't known: the most it can be, so a shortfall is at least that much. */
export const roomMost = (v, atMost) => (!atMost || !isAmount(v) ? roomText(v) : v < 0 ? h('span', { class: 'mk-bad' }, `over by at least ${moneyExact(-v)}`) : h('span', { class: 'num' }, `at most ${usd(v)}`));
export const roomText = (v) => (!isAmount(v) ? h('span', { class: 'muted' }, 'not known') : v < 0 ? h('span', { class: 'mk-bad' }, `over by ${moneyExact(-v)}`) : h('span', { class: 'num' }, usd(v)));
export const clockOf = (day, time) => `${snapshotDateLabel(day)}${time ? `, ${easternTimeLabel(time)}` : ''}`;
export const when = (ms) => `${dateLabel(ms)}, ${timeLabel(ms)}`;
/** A last name, for the narrow columns where the full name is already on the page. */
export const lastName = (name) => { const parts = String(name).trim().split(/\s+/); while (parts.length > 2 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(parts.at(-1))) parts.pop(); return parts.length > 1 ? parts.slice(1).join(' ') : parts[0]; };
/** A player in a row, as approved: the name opens the profile, then the short injury code, then position and team. */
export const Who = (p, open, pos = true) => h('span', { class: 'player-name mk-name' }, tablePhotos.on ? Face(p) : null, h('button', { type: 'button', class: 'ubtn fo-player', 'data-player': p.id, on: { click: (e) => open(p, e.currentTarget) } }, playerName(p)), InjuryCode(p), h('span', { class: 'player-sub' }, [pos ? p.pos ?? NO_POSITION : null, p.team ?? (p.noTeam ? 'No NFL team' : null)].filter(Boolean).join(' · ')));
/** A menu that reads as the approved "+ Player" link: the first choice is its label, and picking one adds it. */
export function AddMenu({ id, label, name, options, onPick, disabled = false, value = '' }) {
  return h('select', { class: 'mk-add', id, disabled, 'aria-label': name, on: { change: (e) => onPick(e.target.value) } }, h('option', { value: '', selected: value === '' }, label), options);
}
export const AddLine = (...parts) => h('div', { class: 'mk-addl' }, parts.flat().filter(Boolean).map((p, i) => [i ? h('span', { class: 'muted', 'aria-hidden': 'true' }, ' · ') : null, p]));
/** On a phone a wide table becomes one column: the first `lead` cells, then every other cell under its own label, so nothing hides off to the side. */
export const Stack = (heading, columns, lead = 1) => (globalThis.innerWidth >= 600 ? columns : [{ key: 'stack', label: heading, render: (r) => [h('div', { class: 'mk-stack-lead' }, columns.slice(0, lead).map((c) => h('div', null, c.render(r)))),
  h('dl', { class: 'mk-kv' }, columns.slice(lead).map((c) => h('div', null, h('dt', null, c.label), h('dd', null, c.render(r)))))] }]);

// UPS player identity: one component, seven sizes. Every screen that shows a player's face, name and team calls this; none draws its own header.
//   hero   the full page's Overview     panel  Quick look       bar   the slim row that stays while scrolling
//   card   Compare                      tile   Game Day, Market, Home   row   tables   face   the round photo by itself
// Photo order is Mobile 2.0's: ESPN's studio headshot, then MFL's small photo, then his number or initials. The number is on screen until a photo has
// loaded, so a missing photo never leaves a hole. Team colors come from tokens/player-tokens.json through data-nfl. Change the look here and nowhere else.
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { personal } from '../../core/whose.js';
import { playerName } from '../../data/player_index.js';
import { espnPhoto, mflPhoto, teamLogo } from '../../data/league_links.js';

const LONG = { IR: 'Injured reserve', RETIRED: 'Retired' }, CODE = { RETIRED: 'Ret', Questionable: 'Q', Doubtful: 'D', Out: 'O', Suspended: 'S' };
const outForNow = (status) => /^(IR|Out|Suspend|PUP|Doubt)/i.test(status);
const known = new Map();   // picture address -> true loaded, false failed. Kept for the visit, so a redraw never flashes or asks again.

/** Pictures come from ESPN and MFL. Only the signed-in private build may load them; every other copy shows the number instead. */
export const picturesOn = () => window.__UPS_BUILD__?.tier === 'hosted-snapshot-candidate';
const own = personal(store);
/** One setting for every table's small photos. Off until the owner turns it on. */
export const tablePhotos = { get on() { return own.get('player.tablePhotos', false) === true; }, set on(v) { own.set('player.tablePhotos', v === true); } };


/** An image that walks its addresses until one loads. done(address) is told which one, or null when none did. */
function picture(addresses, attrs, done) {
  const list = addresses.filter((a) => a && known.get(a) !== false); if (!picturesOn() || !list.length) { done?.(null); return null; }
  const img = h('img', { ...attrs, referrerpolicy: 'no-referrer', decoding: 'async', class: `${attrs.class ?? ''}${known.get(list[0]) === true ? '' : ' is-waiting'}`.trim() || null }); let i = 0;
  img.addEventListener('load', () => { known.set(list[i], true); img.classList.remove('is-waiting'); done?.(list[i]); });
  img.addEventListener('error', () => { known.set(list[i], false); if (++i < list.length) img.src = list[i]; else { img.remove(); done?.(null); } });
  if (known.get(list[0])) done?.(list[0]);
  img.src = list[0]; return img;
}
const initials = (p) => (playerName(p).match(/\b[\p{L}]/gu) ?? ['–']).slice(0, 2).join('').toUpperCase();
const mark = (p, bio, quiet) => h('span', { class: 'pp-num', 'aria-hidden': quiet ? 'true' : null }, bio?.number ?? initials(p));

/** The big photo. bio: bioOf() or null while it isn't here. */
export function Shot(p, bio) {
  const number = mark(p, bio, true), box = h('span', { class: 'pp-shot' }, number);
  const img = picture([espnPhoto(bio?.espnId), mflPhoto(p.id)], { alt: playerName(p) }, (from) => { box.classList.toggle('is-small', from === mflPhoto(p.id)); number.hidden = from !== null; });
  if (img) box.append(img); return box;
}
/** The round photo: ESPN's cutout on his NFL team's color once his details are here. In a table it is MFL's small one, which needs no other read. */
export function Face(p, bio = null) {
  const number = mark(p, bio, true), box = h('span', { class: 'pp-face', 'data-nfl': p.team ?? '', 'aria-hidden': 'true' }, number);
  const img = picture(bio?.espnId ? [espnPhoto(bio.espnId), mflPhoto(p.id)] : [mflPhoto(p.id)], { alt: '', loading: 'lazy' }, (from) => { number.hidden = from !== null; });
  if (img) box.append(img); return box;
}
const Logo = (p) => picture([teamLogo(p.team)], { class: 'pp-logo', alt: '' });
/** An NFL team's logo by itself, or nothing in a copy that loads no pictures. */
export const NflLogo = (team) => picture([teamLogo(team)], { class: 'pp-logo', alt: '' });
const Watermark = (p) => picture([teamLogo(p.team)], { class: 'pp-mark', alt: '' });

/** MFL's listing in words. Nothing is shown for a player who isn't listed: that is not proof he is healthy. */
export const InjuryWords = (p) => (p.injury ? h('span', { class: `pp-inj${outForNow(p.injury.status) ? ' is-out' : ''}` }, (LONG[p.injury.status] ?? p.injury.status) + (p.injury.detail && p.injury.status !== 'Suspended' ? ` · ${p.injury.detail}` : '')) : null);
export const InjuryCode = (p) => (p.injury ? h('span', { class: `pp-code${outForNow(p.injury.status) ? ' is-out' : ''}`, title: [p.injury.status, p.injury.detail].filter(Boolean).join(', ') }, h('span', { 'aria-hidden': 'true' }, CODE[p.injury.status] ?? p.injury.status), h('span', { class: 'sr-only' }, ` ${LONG[p.injury.status] ?? p.injury.status}`)) : null);
const noTeam = (p) => (p.noTeam ? 'No NFL team' : 'NFL team not listed');
export const idLine = (p, bio) => [p.pos ?? 'Position not listed', p.team ?? noTeam(p), p.team && bio?.number ? `#${bio.number}` : null, p.bye ? `bye Week ${p.bye}` : null].filter(Boolean).join(' · ');

export const Hero = (p, bio, { back, about, own, stats, id }) => h('header', { class: 'pp-id pp-hero', 'data-nfl': p.team ?? '' }, Watermark(p), h('div', { class: 'pp-in' }, Shot(p, bio),
  h('div', { class: 'pp-t' }, back, h('h1', { class: 'pp-nm', id, tabindex: '-1' }, playerName(p)), h('div', { class: 'pp-ln' }, Logo(p), h('span', null, idLine(p, bio)), InjuryWords(p)), about ? h('div', { class: 'pp-soft' }, about) : null, h('div', null, own)), h('div', { class: 'pp-r' }, stats)));
export const Panel = (p, bio, { own, id }) => h('header', { class: 'pp-id', 'data-nfl': p.team ?? '' }, Watermark(p), h('div', { class: 'pp-in' }, Shot(p, bio),
  h('div', { class: 'pp-t' }, h('h2', { class: 'pp-nm', id, tabindex: '-1' }, playerName(p)), h('div', { class: 'pp-ln' }, Logo(p), idLine(p, bio)), p.injury ? h('div', null, InjuryWords(p)) : null, h('div', { class: 'pp-soft' }, own))));
export const Card = (p, bio, { onOpen, under, end }) => h('div', { class: 'pp-card', 'data-nfl': p.team ?? '' }, Watermark(p), Shot(p, bio),
  h('div', { class: 'pp-t' }, h('button', { type: 'button', class: 'pp-nm', 'data-player': p.id, on: { click: (e) => onOpen(p, e.currentTarget) } }, playerName(p)), h('span', null, [p.pos, p.team].filter(Boolean).join(' · '), ' ', InjuryCode(p)), under), end);
export const Tile = (p, bio, { onOpen, under, end }) => h('div', { class: 'pp-tile', 'data-nfl': p.team ?? '' }, Watermark(p), Shot(p, bio),
  h('div', { class: 'pp-t' }, h('button', { type: 'button', class: 'pp-nm', 'data-player': p.id, on: { click: (e) => onOpen(p, e.currentTarget) } }, playerName(p)), h('span', null, [p.pos ?? 'No position', p.team ?? 'no NFL team'].join(' · '), ' ', InjuryCode(p)), under ? h('span', { class: 'pp-soft' }, under) : null), end ? h('div', { class: 'pp-r' }, end) : null);

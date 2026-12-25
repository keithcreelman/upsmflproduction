// The Round 6 Order Reveal, as a practice: twelve equal tiles, opened from 6.12 to 6.01. The real order is drawn once by the league's server and recorded there;
// this version has no such draw, so it only ever shows a pretend one, and says Sample the whole time. Nothing is saved, sent or published.
import { h } from '../../lib/dom.js';
import { announce } from '../../core/announcer.js';
import { drawSix } from '../draft/mock_model.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { Mono, codeOf } from './stage.js';
import { IDS, YEAR } from './night.js';

export const OPEN_MS = 3000, HOLD_MS = 2000, WARM_MS = 4000;
const label = (i) => '6.' + String(12 - i).padStart(2, '0');   // the i-th tile opened

/** order: the twelve franchises, 6.01 first. Time only passes in step(), and a tile never opens early. */
export function createReveal(order) {
  if (new Set(order).size !== 12 || order.length !== 12) throw new Error('Order reveal: needs each of the twelve franchises once');
  let clock = 0, playing = true;
  const each = OPEN_MS + HOLD_MS;
  const api = {
    step(ms) { if (playing) clock += ms; return api.state(); },
    play(on) { playing = on; }, get playing() { return playing; },
    /** Opens the tile that is next, or being revealed. */
    next() { const n = api.state().open; clock = Math.max(clock, WARM_MS + Math.min(n, 11) * each + OPEN_MS); return api.state(); },
    state() {
      const at = clock - WARM_MS, open = at < 0 ? 0 : Math.min(12, Math.floor(at / each) + (at % each >= OPEN_MS ? 1 : 0)), now = at >= 0 && open < 12 && at % each < OPEN_MS ? open : null;
      const tiles = order.map((_, i) => ({ label: label(i), id: i < open ? order[11 - i] : null, now: i === now }));
      return { open, now: now === null ? null : label(now), tiles, left: IDS.filter((id) => !tiles.some((t) => t.id === id)), done: open === 12 };
    },
  };
  return api;
}

/** whileOn(node, fn): runs fn while the screen is up. leave: where Leave goes. */
export function OrderReveal({ whileOn, leave, seed = Date.now() }) {
  let show = createReveal(drawSix(IDS, seed)), was = '', said = 0;
  const name = (id) => franchiseById(id)?.name ?? 'Unknown franchise';
  const track = h('div', { class: 'dn-trk' }), tiles = h('ol', { class: 'dn-or' }), left = h('div', { class: 'dn-or-left' });
  const tool = (text, fn, key) => h('button', { type: 'button', class: 'dn-tool', 'data-fk': 'dn-or:' + key, on: { click: fn } }, text), play = tool('Pause', () => { show.play(!show.playing); draw(); }, 'play');
  const tools = h('div', { class: 'dn-tools', role: 'group', 'aria-label': 'This practice' }, play, tool('Reveal the next one', () => { show.next(); draw(); }, 'next'), tool('Start again', () => { show = createReveal(drawSix(IDS, (seed += 1))); was = ''; said = 0; draw(); }, 'again'), h('a', { class: 'dn-tool', href: leave, 'data-fk': 'dn-or:leave' }, 'Leave'));
  const node = h('div', { class: 'dn-show is-tv is-reveal ups-theme-dark' }, h('div', { class: 'dn-stage' },
    h('header', { class: 'dn-top' }, h('span', { class: 'dn-ups', 'aria-hidden': 'true' }, 'UPS'), h('h1', { class: 'dn-dn', id: 'ups-h1', tabindex: '-1' }, 'Round 6 Order Reveal', h('small', null, String(YEAR + 1))), tools, track, h('span', { class: 'dn-bug' }, 'Sample')),
    h('section', { class: 'dn-or-body', 'aria-label': 'The Round 6 order' }, h('span', { class: 'dn-lbl' }, 'Round 6 order · Revealed from 6.12 to 6.01'), tiles,
      h('p', null, 'On the night: drawn once by the server with equal chances · recorded · published right after the reveal · never rerun'), h('p', null, 'Round 6 takes defensive players, kickers and punters. Round 6 picks can’t be traded.'), left),
    h('div', { class: 'dn-tick' }, h('b', null, 'Sample'), h('span', { class: 'dn-or-say' }, `A pretend draw for practice. It isn’t the ${YEAR + 1} order, and nothing is saved or published.`))));
  function draw() {
    const s = show.state(), hc = document.documentElement.classList.contains('ups-theme-hc'); node.classList.toggle('ups-theme-hc', hc); node.classList.toggle('ups-theme-dark', !hc);
    const t = show.playing ? 'Pause' : 'Play'; if (play.textContent !== t) play.textContent = t;
    const key = JSON.stringify([s.open, s.now]); if (key === was) return; was = key;
    track.replaceChildren(...(s.done ? ['All 12 placed'] : s.now ? ['Revealing ', h('b', null, s.now), ` · ${s.open + 1} of 12`] : [`${s.open} of 12 placed`]));
    tiles.replaceChildren(...s.tiles.map((x) => h('li', { class: x.now ? 'is-now' : x.id ? 'is-in' : null }, h('b', null, x.label), x.id ? [Mono(x.id, name(x.id), 'is-or'), h('span', null, name(x.id))] : h('span', null, x.now ? 'Revealing…' : 'To come'))));
    left.replaceChildren(h('div', { class: 'dn-cap' }, s.left.length ? `Still to be placed · ${s.left.length} ${s.left.length === 1 ? 'franchise' : 'franchises, equal chances'}` : 'Every franchise is placed'), h('ul', null, s.left.map((id) => h('li', null, h('b', null, codeOf(name(id))), h('span', null, name(id))))));
    if (s.open > said) { said = s.open; const x = s.tiles[s.open - 1]; announce('dn-or:' + seed + x.label, `Sample. ${x.label}: ${name(x.id)}.`); }
  }
  let awake = null; const wake = () => { node.classList.add('is-awake'); clearTimeout(awake); awake = setTimeout(() => node.classList.remove('is-awake'), 4000); };
  const keys = (e) => {
    if (!node.isConnected) { removeEventListener('keydown', keys); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const act = { ' ': () => show.play(!show.playing), ArrowRight: () => show.next() }[e.key];
    if (act && !(e.key === ' ' && /^(BUTTON|A)$/.test(e.target?.tagName ?? ''))) { e.preventDefault(); wake(); act(); draw(); }
  };
  node.addEventListener('pointermove', wake); addEventListener('keydown', keys);
  whileOn(node, (ms) => { show.step(ms); draw(); }); draw(); return node;
}

// The Round 6 Order Reveal, as a practice: twelve equal tiles, opened from 6.12 to 6.01. The real order is drawn once by the league's server and recorded there;
// this version has no such draw, so it only ever shows a pretend one, and says Sample the whole time. Nothing is saved, sent or published.
// The TV, the Program picture and the controls all draw the same plain status, and that status never holds a franchise whose tile hasn't opened.
import { h } from '../../lib/dom.js';
import { announce } from '../../core/announcer.js';
import { isCommissioner } from '../commissioner/access.js';
import { drawSix } from '../draft/mock_model.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { createLink, screenOf } from './player.js';
import { Mono, codeOf } from './stage.js';
import { IDS, YEAR } from './night.js';

export const OPEN_MS = 3000, HOLD_MS = 2000, WARM_MS = 4000, REVEAL_LINK = 'ups-order-reveal';
const label = (i) => '6.' + String(12 - i).padStart(2, '0');   // the i-th tile opened

/** order: the twelve franchises, 6.01 first. Time only passes in step(), and a tile never opens early. By hand, a tile starts only when it's told to. */
export function createReveal(order) {
  if (new Set(order).size !== 12 || order.length !== 12) throw new Error('Order reveal: needs each of the twelve franchises once');
  const each = OPEN_MS + HOLD_MS, starts = (n) => WARM_MS + n * each; let clock = 0, playing = true, mode = 'auto', allowed = 12;   // allowed: how many tiles may start by themselves
  const api = {
    step(ms) { if (playing) clock = Math.max(clock, Math.min(clock + ms, mode === 'auto' ? Infinity : starts(allowed) - 1)); return api.state(); },
    play(on) { playing = on; }, get playing() { return playing; },
    mode(m) { const s = api.state(); mode = m === 'manual' ? 'manual' : 'auto'; allowed = mode === 'auto' ? 12 : s.open + (s.now ? 1 : 0); },
    /** Starts the next tile's reveal; while one is being revealed, opens it. */
    take() { const s = api.state(); if (s.done) return s; if (s.now) return api.next(); allowed = Math.max(allowed, s.open + 1); clock = Math.max(clock, starts(s.open)); return api.state(); },
    /** Opens the tile that is next, or being revealed. */
    next() { const n = Math.min(api.state().open, 11); allowed = Math.max(allowed, n + 1); clock = Math.max(clock, starts(n) + OPEN_MS); return api.state(); },
    state() {
      const at = clock - WARM_MS, open = at < 0 ? 0 : Math.min(12, Math.floor(at / each) + (at % each >= OPEN_MS ? 1 : 0)), now = at >= 0 && open < 12 && at % each < OPEN_MS ? open : null;
      const tiles = order.map((_, i) => ({ label: label(i), id: i < open ? order[11 - i] : null, now: i === now }));
      return { open, now: now === null ? null : label(now), tiles, left: IDS.filter((id) => !tiles.some((t) => t.id === id)), done: open === 12, playing, mode };
    },
  };
  return api;
}
/** One practice reveal and what can be done to it. again() is for practice only: the real draw is never rerun. */
export function createRevealNight(seed = Date.now()) {
  let show = createReveal(drawSix(IDS, seed)), run = 0;
  const act = { take: () => show.take(), next: () => show.next(), play: (on) => show.play(on !== false), mode: (m) => show.mode(m), again: () => { const { mode } = show.state(); run += 1; show = createReveal(drawSix(IDS, seed + run)); show.mode(mode); } };
  return { step: (ms) => show.step(ms), command(name, arg) { if (!Object.hasOwn(act, name)) return false; act[name](arg); return true; }, status: () => ({ kind: 'reveal', run, ...show.state() }) };
}
/** What Take would put on the air. The franchise is never in it: not on the page, not in the message to the other window. */
export function previewOf(s) { const n = s.now ? null : s.done ? null : s.open; return n === null ? s : { ...s, now: label(n), tiles: s.tiles.map((t, i) => ({ ...t, now: i === n })) }; }

const name = (id) => franchiseById(id)?.name ?? 'Unknown franchise';
/** The picture. monitor: a small copy inside the controls. */
export function createRevealStage({ monitor = false, tools = null } = {}) {
  const track = h('div', { class: 'dn-trk' }), tiles = h('ol', { class: 'dn-or' }), left = h('div', { class: 'dn-or-left' }); let was = '';
  const node = h('div', { class: 'dn-show is-reveal ups-theme-dark ' + (monitor ? 'is-monitor' : 'is-tv'), inert: monitor }, h('div', { class: 'dn-stage' },
    h('header', { class: 'dn-top' }, h('span', { class: 'dn-ups', 'aria-hidden': 'true' }, 'UPS'), h(monitor ? 'div' : 'h1', { class: 'dn-dn', id: monitor ? null : 'ups-h1', tabindex: monitor ? null : '-1' }, 'Round 6 Order Reveal', h('small', null, String(YEAR + 1))), tools, track, h('span', { class: 'dn-bug' }, 'Sample')),
    h('section', { class: 'dn-or-body', 'aria-label': 'The Round 6 order' }, h('span', { class: 'dn-lbl' }, 'Round 6 order · Revealed from 6.12 to 6.01'), tiles,
      h('p', null, 'On the night: drawn once by the server with equal chances · recorded · published right after the reveal · never rerun'), h('p', null, 'Round 6 takes defensive players, kickers and punters. Round 6 picks can’t be traded.'), left),
    h('div', { class: 'dn-tick' }, h('b', null, 'Sample'), h('span', { class: 'dn-or-say' }, `A pretend draw for practice. It isn’t the ${YEAR + 1} order, and nothing is saved or published.`))));
  function draw(s) {
    const hc = document.documentElement.classList.contains('ups-theme-hc'); node.classList.toggle('ups-theme-hc', hc); node.classList.toggle('ups-theme-dark', !hc);
    const key = JSON.stringify([s.run, s.open, s.now]); if (key === was) return node; was = key;
    track.replaceChildren(...(s.done ? ['All 12 placed'] : s.now ? ['Revealing ', h('b', null, s.now), ` · ${s.open + 1} of 12`] : [`${s.open} of 12 placed`]));
    tiles.replaceChildren(...s.tiles.map((x) => h('li', { class: x.now ? 'is-now' : x.id ? 'is-in' : null }, h('b', null, x.label), x.id ? [Mono(x.id, name(x.id), 'is-or'), h('span', null, name(x.id))] : h('span', null, x.now ? 'Revealing…' : 'To come'))));
    left.replaceChildren(h('div', { class: 'dn-cap' }, s.left.length ? `Still to be placed · ${s.left.length} ${s.left.length === 1 ? 'franchise' : 'franchises, equal chances'}` : 'Every franchise is placed'), h('ul', null, s.left.map((id) => h('li', null, h('b', null, codeOf(name(id))), h('span', null, name(id))))));
    return node;
  }
  return { node, draw };
}

/** The reveal on the TV. whileOn(node, fn): runs fn while the screen is up. leave: where Leave goes. Runs by itself, or from the controls in another window of this browser. */
export function OrderReveal({ whileOn, leave, seed = Date.now() }) {
  const night = createRevealNight(seed), me = 'or' + Math.random().toString(36).slice(2, 10); let said = '', told = 0;
  const tool = (text, fn, key) => h('button', { type: 'button', class: 'dn-tool', 'data-fk': 'dn-or:' + key, on: { click: fn } }, text), run = (cmd, arg) => { night.command(cmd, arg); draw(); tell(); };
  const flip = () => run('play', !night.status().playing), play = tool('Pause', flip, 'play'), open = () => run('next');
  const { node, draw: paint } = createRevealStage({ tools: h('div', { class: 'dn-tools', role: 'group', 'aria-label': 'This practice' }, play, tool('Reveal the next one', open, 'next'), tool('Start again', () => run('again'), 'again'), h('a', { class: 'dn-tool', href: leave, 'data-fk': 'dn-or:leave' }, 'Leave')) });
  const link = createLink('tv', { allowed: isCommissioner, name: REVEAL_LINK, onCommand: (cmd, arg) => (cmd === 'hello' ? tell() : run(cmd, arg)) }), tell = () => link.send({ ...night.status(), tv: screenOf(me) }), bye = () => link.send({ gone: me });
  function draw() {
    const s = night.status(), t = s.playing ? 'Pause' : 'Play'; if (play.textContent !== t) play.textContent = t; paint(s);
    const now = s.run + ':' + s.open; if (s.open && now !== said) { const x = s.tiles[s.open - 1]; announce('dn-or:' + seed + now, `Sample. ${x.label}: ${name(x.id)}.`); } said = now;
  }
  let awake = null; const wake = () => { node.classList.add('is-awake'); clearTimeout(awake); awake = setTimeout(() => node.classList.remove('is-awake'), 4000); };
  const over = () => { removeEventListener('keydown', keys); removeEventListener('hashchange', left); removeEventListener('pagehide', bye); };
  const left = () => { if (!/^#\/draft-night\/watch\/order/.test(location.hash)) { bye(); link.close(); over(); } };
  const keys = (e) => {
    if (!node.isConnected) return over();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const act = { ' ': flip, ArrowRight: open }[e.key];
    if (act && !(e.key === ' ' && /^(BUTTON|A)$/.test(e.target?.tagName ?? ''))) { e.preventDefault(); wake(); act(); }
  };
  node.addEventListener('pointermove', wake); addEventListener('keydown', keys); addEventListener('hashchange', left); addEventListener('pagehide', bye);
  whileOn(node, (ms) => { night.step(ms); draw(); if ((told += ms) > 500) { told = 0; tell(); } }); draw(); return node;
}

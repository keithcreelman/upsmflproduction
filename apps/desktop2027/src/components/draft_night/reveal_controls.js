// The commissioner's desk for the Round 6 Order Reveal: Program and Preview, the buttons, the mode, and what the TV is doing. It runs a pretend draw. The real one
// is made once by the league's server, which isn't ready, so this page can't draw, publish or rerun an order.
import { h } from '../../lib/dom.js';
import { sectionHref } from '../kit/kit.js';
import { forgetWith, isCommissioner } from '../commissioner/access.js';
import { createLink, createTvs, tvWords } from './player.js';
import { createRevealNight, createRevealStage, previewOf, REVEAL_LINK, OPEN_MS, HOLD_MS } from './order_reveal.js';
import { Sec, Desks } from './controls.js';

let desk = null;   // the controls' own practice, used when no TV window is open
forgetWith(() => { desk?.link.close(); desk = null; });
const rows = (list) => list.flatMap(([a, ...b]) => [h('dt', null, a), h('dd', null, ...b)]);

export function RevealControls({ watchHref, whileOn, tabs }) {
  desk ??= (() => { const d = { night: createRevealNight(), tvs: createTvs() }; d.night.command('play', false); d.link = createLink('controls', { allowed: isCommissioner, name: REVEAL_LINK, onStatus: (s) => { d.tvs.hear(s, performance.now()); d.onHeard?.(); } }); return d; })();
  const heard = () => desk.tvs.now(performance.now()), status = () => heard().status ?? desk.night.status(), program = createRevealStage({ monitor: true }), preview = createRevealStage({ monitor: true });
  const say = (cmd, arg) => { if (!desk) return; if (heard().status) desk.link.send(cmd, arg); else desk.night.command(cmd, arg); setTimeout(paint, 60); };
  const btn = (text, key, fn, pri) => h('button', { type: 'button', class: 'ubtn' + (pri ? ' pri' : ''), 'data-fk': 'dn-r:' + key, on: { click: fn } }, text);
  const take = btn('Take', 'take', () => say('take'), true), pause = btn('Pause', 'pause', () => say('play', !status().playing)), again = btn('Start again', 'again', () => say('again'));
  const pTitle = h('span'), nTitle = h('span'), show = h('dl', { class: 'dn-ct-list' }), sync = h('dl', { class: 'dn-ct-list' }), tvLine = h('p', { class: 'dn-ct-note', role: 'status' }); let drawn = '';
  function paint() {
    if (!desk) return;
    const s = status(), tv = heard(), t = (el, v) => { if (el.textContent !== v) el.textContent = v; }; program.draw(s); preview.draw(previewOf(s));
    const next = s.tiles.find((x) => !x.id)?.label; t(pTitle, s.done ? 'All 12 placed' : s.now ? 'Revealing ' + s.now : s.open + ' of 12 placed'); t(nTitle, s.done ? 'Nothing left to reveal' : s.now ? s.now + ' opens' : 'Revealing ' + next);
    take.disabled = s.done; t(take, s.now ? 'Take: open ' + s.now : s.done ? 'Take' : 'Take: reveal ' + next); t(pause, s.playing ? 'Pause' : s.open || s.now ? 'Resume' : 'Start');
    t(tvLine, tv.status ? (tv.count > 1 ? `${tv.count} TV windows are open. Each has its own pretend draw; the first is shown here.` : 'The TV window is open. These controls run it.') : tv.quiet ? 'The TV window stopped answering. Until it’s back, these controls run only the picture on this page.' : 'No TV window is open, so these controls run the picture on this page.');
    const last = s.open ? s.tiles[s.open - 1].label : 'None yet', facts = [['On air', s.done ? 'The whole order' : s.now ? 'Revealing ' + s.now : s.open ? s.tiles[s.open - 1].label + ' opened' : 'Before the first tile'], ['Last opened', last], ['Still to be placed', String(s.left.length)], ['The draw', 'Pretend, made in this browser'], ['TV output', tvWords(tv)]], key = JSON.stringify([facts, s.mode]); if (key === drawn) return; drawn = key;
    const at = document.activeElement?.dataset?.fk, had = page.contains(document.activeElement); sync.replaceChildren(...rows(facts));
    show.replaceChildren(...rows([['Mode', ...[['auto', 'Automatic'], ['manual', 'Manual']].flatMap(([v, text], i) => [i ? ' · ' : null, h('button', { type: 'button', class: 'dn-ct-opt', 'aria-pressed': String(v === s.mode), 'data-fk': 'dn-r:mode:' + v, on: { click: () => say('mode', v) } }, text)])], ['Each tile', `${OPEN_MS / 1000} s to open` + (s.mode === 'manual' ? ', then it waits for Take' : `, then ${HOLD_MS / 1000} s before the next`)], ['Order', '6.12 first, 6.01 last'], ['Franchise treatment', 'Identical for all 12']]));
    if (had && at) page.querySelector(`[data-fk="${CSS.escape(at)}"]`)?.focus();
  }
  const mon = (cls, title, right, stage) => h('figure', { class: 'dn-ct-mon ' + cls }, h('figcaption', null, h('b', null, title), right), stage.node);
  const page = h('div', { class: 'pg dn-ct' }, h('div', { class: 'dn-ct-band is-rehearsal' }, h('b', { class: 'dn-ct-kind' }, 'Rehearsal'), h('span', null, 'Practice only · a pretend draw. Nothing here is saved, sent or published'), h('a', { href: sectionHref('draft-night', 'Rehearsal') }, 'All rehearsals ›')),
    h('div', { class: 'dn-ct-bar' }, h('h1', { id: 'ups-h1', tabindex: '-1' }, 'Commissioner · Round 6 Order Reveal controls'), h('span', null, '· verified commissioner'), h('span', { class: 'dn-ct-end' }, 'The reveal shows an order. It can’t change one.')),
    tabs, Desks(1), h('div', { class: 'dn-ct-cols' },
      h('div', { class: 'dn-ct-main' }, h('div', { class: 'dn-ct-mons' }, mon('is-air', 'Program · on air', pTitle, program), mon('', 'Preview · next', nTitle, preview)),
        h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Reveal controls' }, take, pause, again), h('p', { class: 'dn-ct-note' }, 'Preview never says which franchise is next. Start again is for practice only.'), Sec('Presentation', show)),
      h('div', { class: 'dn-ct-rail' }, Sec('Sync', sync, tvLine, h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'The TV window' }, h('a', { class: 'ubtn', href: watchHref('order'), target: '_blank', rel: 'noopener' }, 'Open the TV window'))),
        Sec('The real draw', h('p', { class: 'dn-ct-note' }, 'Not available yet. The league’s server will draw the order once, with equal chances, keep it on record and publish it right after the reveal. It’s never rerun.')))));
  desk.onHeard = () => { if (page.isConnected) paint(); };
  whileOn(page, (ms) => { if (!desk) return; if (!heard().status) desk.night.step(ms); paint(); });
  desk.link.send('hello'); paint(); return page;
}

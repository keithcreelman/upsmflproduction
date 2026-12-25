// The Draft Night pages: where a replay starts, the TV itself, and the commissioner's controls, rehearsals and viewer link. The TV has none of the
// commissioner's controls on it. While it plays a recording, whoever is watching can pause or move their own copy; that changes nothing for anyone else.
import { h } from '../../lib/dom.js';
import { sectionHref, viewParts, SectionTabs } from '../kit/kit.js';
import { StatePanel } from '../state/state.js';
import { Button } from '../controls/controls.js';
import { Page, PageTitle, Note } from '../../screens/shared.js';
import { choice, pick } from '../../live_rooms/room_kit.js';
import { isCommissioner, forgetWith } from '../commissioner/access.js';
import { franchiseById, SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { store } from '../../core/store.js';
import { createLink, screenOf, PACES } from './player.js';
import { Controls } from './controls.js';
import { OrderReveal } from './order_reveal.js';
import { RevealControls } from './reveal_controls.js';
import { createStage, FranchiseRecap } from './stage.js';
import { openNight, momentOf, liveFeed, LIVE, REPLAY, IDS, YEAR } from './night.js';
import { SCENARIOS, PROPOSED } from './rehearsal.js';
import { lengthOf } from './show_model.js';

export const AREA = 'draft-night';
const LENGTHS = [['standard', `Standard, up to ${lengthOf('standard') / 1000} seconds`], ['compact', `Compact, ${lengthOf('compact') / 1000} seconds`]];
const TICK = 100, SAVED = 'draftnight.viewer', FRESH = 3000;
const isId = (v) => SCENARIOS.some((s) => s.id === v);
/** Runs fn while node is on the page. A page is drawn before it's put in place, so it gets one free turn. */
function whileOn(node, fn) { let last = performance.now(), seen = false; const id = setInterval(() => { if (!node.isConnected) { if (seen) clearInterval(id); seen = true; return; } seen = true; const now = performance.now(); fn(now - last); last = now; }, TICK); return () => clearInterval(id); }
const none = () => StatePanel({ kind: 'empty', title: 'No draft to show', body: 'Draft Night runs from the league’s draft record, and this version doesn’t have one.' });
const section = (title, ...rest) => h('section', { class: 'dn-page-sec' }, h('h2', null, title), ...rest);

// ---------- the TV ----------
let tv = null;   // { key, night, stage, ... } kept while the page redraws around it
const viewer = () => ({ pkg: 'standard', pace: 'show', ...store.get(SAVED, {}) });
const TV = 'tv' + Math.random().toString(36).slice(2, 10);   // tells two TV windows apart; new each time one is opened
function closeTv() { if (!tv) return; tv.stop(); tv.link.send({ gone: TV }); tv.link.close(); removeEventListener('keydown', tv.keys); tv = null; }
forgetWith(() => { if (tv?.night.feed.kind === 'rehearsal') closeTv(); });

function Tools(night) {
  const press = (label, fn, key) => h('button', { type: 'button', class: 'dn-tool', 'data-fk': 'dn-tool:' + key, on: { click: fn } }, label), play = press('Pause', () => night.play(!night.playing), 'play');
  const paint = () => { const t = night.playing ? 'Pause' : 'Play'; if (play.textContent !== t) play.textContent = t; };
  const full = document.fullscreenEnabled ? press('Full screen', fullScreen, 'full') : null;
  return { paint, node: h('div', { class: 'dn-tools', role: 'group', 'aria-label': night.feed.kind === 'live' ? 'This screen' : 'Your copy of the recording' }, night.feed.kind === 'live' ? null : [press('Back a pick', () => night.lastPick(), 'back'), play, press('Next pick', () => night.nextPick(), 'next')], full, h('a', { class: 'dn-tool', href: '#/' + AREA, 'data-fk': 'dn-tool:leave' }, 'Leave')) };
}
function fullScreen() { if (document.fullscreenElement) document.exitFullscreen(); else tv?.stage.node.requestFullscreen?.().catch(() => {}); }
export function TvPage({ redraw } = {}) {
  if (viewParts()[0] === 'order') { closeTv(); if (!isCommissioner()) return Page(PageTitle('Draft Night'), closedPage()); return OrderReveal({ whileOn, leave: sectionHref(AREA, 'Rehearsal') }); }
  const [asked = 'replay', spot = ''] = viewParts(), what = LIVE && asked === 'live' ? 'live' : isId(asked) ? asked : 'replay', key = what + '/' + (what === 'replay' ? asked + '/' + spot : spot);
  if (!REPLAY && what !== 'live') return Page(PageTitle('Draft Night'), none());
  if (isId(what) && !isCommissioner()) return Page(PageTitle('Draft Night'), closedPage());
  if (tv?.key === key) return tv.stage.node;
  closeTv();
  if (what === 'live' && !openNight('live', { speak: false })) return Waiting(redraw);
  const v = viewer(), night = openNight(what, { pkg: v.pkg, pace: what === 'replay' ? v.pace : undefined }), label = /^\d-\d\d$/.test(asked) ? asked.replace('-', '.') : null, at = label ? momentOf(label, night.feed) : asked === 'end' ? night.feed.to : null;
  if (at !== null) night.go(Math.min(night.feed.to, at + (/^\d+$/.test(spot) ? Number(spot) * 1000 : 0)));
  const tools = Tools(night), stage = createStage({ ids: IDS, tools: tools.node }), paint = () => { stage.draw(night); tools.paint(); };
  const tell = () => link.send({ ...night.status(), tv: screenOf(TV) }), link = createLink('tv', { allowed: isCommissioner, onCommand: (name, arg) => (name === 'play' ? night.play(arg) : name === 'next' ? night.nextPick() : name === 'hello' ? tell() : night.command(name, arg)) });
  let awake = null, told = 0;
  const wake = () => { stage.node.classList.add('is-awake'); clearTimeout(awake); awake = setTimeout(() => stage.node.classList.remove('is-awake'), 4000); };
  const keys = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || !stage.node.isConnected) return;
    const onButton = /^(BUTTON|A)$/.test(e.target?.tagName ?? '');
    const act = { ' ': () => night.play(!night.playing), ArrowRight: () => night.nextPick(), ArrowLeft: () => night.lastPick(), f: fullScreen, F: fullScreen }[e.key];
    if (act && !(onButton && e.key === ' ')) { e.preventDefault(); wake(); act(); }
  };
  stage.node.addEventListener('pointermove', wake); addEventListener('keydown', keys);
  const stop = whileOn(stage.node, (ms) => { night.step(ms); paint(); if ((told += ms) > 500) { told = 0; tell(); } });
  const off = night.watch(paint);
  tv = { key, night, stage, link, keys, stop: () => { stop(); off(); clearTimeout(awake); } };
  paint(); return stage.node;
}
/** Until the first board arrives. Looks by itself; nobody has to press anything. */
function Waiting(redraw) {
  const feed = liveFeed(), body = h('p', null, 'Reading the league’s draft board…'), page = Page(PageTitle('Draft Night', 'Live'), h('div', { class: 'msg loading', role: 'status' }, body), h('p', null, h('a', { class: 'ubtn', href: '#/' + AREA }, 'Back to Draft Night')));
  whileOn(page, () => { feed.poke(); if (feed.ready && openNight('live', { speak: false })) redraw(); else { const t = feed.ready ? 'This season’s team names and owners aren’t on record yet, so the show can’t start.' : feed.note ?? 'Reading the league’s draft board…'; if (body.textContent !== t) body.textContent = t; } });
  feed.poke(); return page;
}
/** The TV stops when another page opens. */
globalThis.addEventListener?.('hashchange', () => { if (tv && !/^#\/draft-night\/watch/.test(location.hash)) closeTv(); });
globalThis.addEventListener?.('pagehide', () => tv?.link.send({ gone: TV }));

// ---------- where it starts ----------
const COMMISH = ['Controls', 'Rehearsal', 'Viewer link'];
const closedPage = () => StatePanel({ kind: 'unavailable', title: 'This page isn’t open to you', body: 'Only the commissioner can open it, while signed in.', action: h('a', { class: 'ubtn', href: '#/' + AREA }, 'Back to Draft Night') });
const tabs = (active) => SectionTabs({ area: AREA, label: 'Draft Night sections', sections: ['Start', 'Recaps', 'Round 6 order', ...(isCommissioner() ? COMMISH : [])], active });
const head = (sub) => PageTitle('Draft Night', sub);
const watchHref = (...x) => '#/' + [AREA, 'watch', ...x].join('/');

export function StartPage({ redraw }) {
  if (!REPLAY) return Page(head(), none());
  const v = viewer(), slot = (r, p) => r + '-' + String(p).padStart(2, '0'), start = pick('dn-from', 'Start at', [['', 'The beginning'], ...REPLAY.draft.order.map(([r, p]) => [slot(r, p), 'Pick ' + slot(r, p).replace('-', '.')]), ['end', 'The final report']], '', (x) => { go.href = watchHref(...(x ? [x] : [])); });
  const go = h('a', { class: 'ubtn pri', href: watchHref() }, 'Watch the ' + YEAR + ' replay'), save = (more) => store.set(SAVED, { ...viewer(), ...more });
  return Page(head('The rookie draft as a show, for the TV in the room or your phone'), tabs('Start'),
    LIVE ? section('Live draft', h('div', { class: 'dn-page-row' }, h('a', { class: 'ubtn pri', href: watchHref('live') }, 'Watch the live draft')), Note('Practice server. It follows the picks MFL confirms and can’t change any.')) : StatePanel({ kind: 'empty', title: 'No draft is running', body: 'You can watch the ' + YEAR + ' draft the way it would look on the night. It’s a replay, and says so the whole time.' }),
    section('Watch the replay', h('div', { class: 'dn-page-row' }, start, go), choice('Between picks', 'dn-pace', PACES.map(([id, t]) => [id, t]), v.pace, (x) => { save({ pace: x }); redraw(); }), choice('Each announcement', 'dn-pkg', LENGTHS, v.pkg, (x) => { save({ pkg: x }); redraw(); })),
    section('While you watch', h('dl', { class: 'ukv' }, [['Space', 'Pause or play your copy'], ['Right arrow', 'Next pick'], ['Left arrow', 'Back a pick'], ['F', 'Full screen']].flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)])), Note('Move the pointer or press Tab to see the same choices as buttons. There is no sound.')));
}

// ---------- each franchise's recap ----------
export function RecapsPage({ franchise }) {
  if (!REPLAY) return Page(head(), none());
  const night = openNight('replay', { speak: false }), id = viewParts()[0] && franchiseById(viewParts()[0]) ? viewParts()[0] : franchise.id;
  night.go(night.feed.to);
  const show = pick('dn-recap', 'Franchise', SIM_FRANCHISES.map((f) => [f.id, f.name]), id, (x) => { location.hash = sectionHref(AREA, 'Recaps') + '/' + x; });
  return Page(head(YEAR + ' replay'), tabs('Recaps'), Note('What a franchise did in the ' + YEAR + ' draft, from MFL’s record. Every franchise gets the same page.'), show, h('div', { class: 'dn-show is-flow ups-theme-dark' }, h('div', { class: 'dn-stage' }, FranchiseRecap(night.facts, night.view, id, { headingLevel: 'h2' }))));
}

/** Where the calendar's Round 6 Order Reveal leads, for everyone. No date and no order until the league's server has them. */
export function OrderPage() {
  return Page(head('Round 6 Order Reveal'), tabs('Round 6 order'), StatePanel({ kind: 'empty', title: 'No date set', body: 'The commissioner hasn’t set one. Once it’s set, it goes on the League Calendar as its own event, before the Rookie Draft.' }),
    section('How it will work', h('dl', { class: 'ukv' }, [['What it decides', 'Which franchise picks where in Round 6'], ['The draw', 'Made once, with equal chances for all twelve franchises'], ['The reveal', 'One franchise at a time, from 6.12 to 6.01'], ['Afterward', 'The order is published right away and kept on record. It’s never rerun'], ['Round 6 itself', 'Defensive players, kickers and punters only. These picks can’t be traded']].flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)]))),
    isCommissioner() ? h('div', { class: 'dn-page-row' }, h('a', { class: 'ubtn', href: sectionHref(AREA, 'Controls') + '/order' }, 'Practice the reveal')) : null);
}

// ---------- the commissioner's side ----------
export function ControlsPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  if (!REPLAY) return Page(head(), tabs('Controls'), none());
  return (viewParts()[0] === 'order' ? RevealControls : Controls)({ watchHref, whileOn, tabs: tabs('Controls') });
}

export function RehearsalPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  if (!REPLAY) return Page(head(), tabs('Rehearsal'), none());
  return Page(head('Commissioner · practice only'), tabs('Rehearsal'), h('div', { class: 'dn-warn' }, h('b', null, 'Rehearsal'), 'Nothing here reaches MFL, Discord or the league. It runs on a practice copy of the ' + YEAR + ' draft, and starts fresh each time.'),
    section('Choose what to rehearse', h('ul', { class: 'dn-scn' }, SCENARIOS.map((s) => h('li', null, h('div', null, h('b', null, s.name), h('span', { class: 'muted' }, s.what)), h('a', { class: 'ubtn', href: watchHref(s.id), 'aria-label': 'Rehearse: ' + s.name }, 'Rehearse'))))),
    section('The Round 6 order', h('ul', { class: 'dn-scn' }, h('li', null, h('div', null, h('b', null, 'Order reveal'), h('span', { class: 'muted' }, 'Twelve tiles, opened from 6.12 to 6.01, with a pretend draw. The real draw is made once by the league’s server, which isn’t ready yet.')), h('span', { class: 'dn-page-row' }, h('a', { class: 'ubtn', href: watchHref('order'), 'aria-label': 'Rehearse: Order reveal' }, 'Rehearse'), h('a', { class: 'ubtn', href: sectionHref(AREA, 'Controls') + '/order', 'aria-label': 'Order reveal controls' }, 'Controls'))))),
    section('Not built: these need a league vote', h('ul', { class: 'dn-scn' }, PROPOSED.map(([a, b]) => h('li', null, h('div', null, h('b', null, a), h('span', { class: 'muted' }, b)), h('span', { class: 'state not-available' }, 'Proposed'))))));
}

export function LinkPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  return Page(head('Commissioner'), tabs('Viewer link'), StatePanel({ kind: 'unavailable', title: 'The viewer link isn’t available yet', body: 'It needs a change on the league’s server first. Nothing on this page works until then, and no link exists.' }),
    section('What it will be', h('dl', { class: 'ukv' }, [['What it opens', 'This draft’s show, to watch only'], ['What it never opens', 'Picks, private boards, queues, other pages or these controls'], ['Names shown', 'Franchise names. No personal names'], ['When it ends', 'When the draft ends, or as soon as you revoke it']].flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)]))),
    h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Viewer link, not available yet' }, Button({ label: 'Create the link', disabled: true }), Button({ label: 'Copy link', disabled: true }), Button({ label: 'Revoke now', disabled: true })));
}

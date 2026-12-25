// The Draft Night pages: where a replay starts, the TV itself, and the commissioner's controls, rehearsals and viewer link. The TV has none of the
// commissioner's controls on it. While it plays a recording, whoever is watching can pause or move their own copy; that changes nothing for anyone else.
import { h } from '../../lib/dom.js';
import { sectionHref, viewParts, SectionTabs } from '../kit/kit.js';
import { StatePanel } from '../state/state.js';
import { Button } from '../controls/controls.js';
import { Page, PageTitle, Note } from '../../screens/shared.js';
import { choice, pick, when } from '../../live_rooms/room_kit.js';
import { isCommissioner, forgetWith } from '../commissioner/access.js';
import { franchiseById, SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { store } from '../../core/store.js';
import { createLink, PACES } from './player.js';
import { createStage, FranchiseRecap } from './stage.js';
import { openNight, momentOf, REPLAY, IDS, YEAR } from './night.js';
import { SCENARIOS, PROPOSED } from './rehearsal.js';
import { SLOTS, lengthOf } from './show_model.js';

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
function closeTv() { if (!tv) return; tv.stop(); tv.link.close(); removeEventListener('keydown', tv.keys); tv = null; }
forgetWith(() => { if (tv?.night.feed.kind === 'rehearsal') closeTv(); });

function Tools(night) {
  const press = (label, fn, key) => h('button', { type: 'button', class: 'dn-tool', 'data-fk': 'dn-tool:' + key, on: { click: fn } }, label), play = press('Pause', () => night.play(!night.playing), 'play');
  const paint = () => { const t = night.playing ? 'Pause' : 'Play'; if (play.textContent !== t) play.textContent = t; };
  const full = document.fullscreenEnabled ? press('Full screen', fullScreen, 'full') : null;
  return { paint, node: h('div', { class: 'dn-tools', role: 'group', 'aria-label': night.feed.kind === 'live' ? 'This screen' : 'Your copy of the recording' }, press('Back a pick', () => night.lastPick(), 'back'), play, press('Next pick', () => night.nextPick(), 'next'), full, h('a', { class: 'dn-tool', href: '#/' + AREA, 'data-fk': 'dn-tool:leave' }, 'Leave')) };
}
function fullScreen() { if (document.fullscreenElement) document.exitFullscreen(); else tv?.stage.node.requestFullscreen?.().catch(() => {}); }
export function TvPage() {
  const [asked = 'replay', spot = ''] = viewParts(), what = isId(asked) ? asked : 'replay', key = what + '/' + (what === 'replay' ? asked + '/' + spot : spot);
  if (!REPLAY) return Page(PageTitle('Draft Night'), none());
  if (what !== 'replay' && !isCommissioner()) return Page(PageTitle('Draft Night'), closedPage());
  if (tv?.key === key) return tv.stage.node;
  closeTv();
  const v = viewer(), night = openNight(what, { pkg: v.pkg, pace: what === 'replay' ? v.pace : undefined }), label = /^\d-\d\d$/.test(asked) ? asked.replace('-', '.') : null, at = label ? momentOf(label, night.feed) : asked === 'end' ? night.feed.to : null;
  if (at !== null) night.go(Math.min(night.feed.to, at + (/^\d+$/.test(spot) ? Number(spot) * 1000 : 0)));
  const tools = Tools(night), stage = createStage({ ids: IDS, tools: tools.node }), paint = () => { stage.draw(night); tools.paint(); };
  const link = createLink('tv', { onCommand: (name, arg) => (name === 'play' ? night.play(arg) : name === 'next' ? night.nextPick() : name === 'hello' ? link.send(night.status()) : night.command(name, arg)) });
  let awake = null, told = 0;
  const wake = () => { stage.node.classList.add('is-awake'); clearTimeout(awake); awake = setTimeout(() => stage.node.classList.remove('is-awake'), 4000); };
  const keys = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || !stage.node.isConnected) return;
    const onButton = /^(BUTTON|A)$/.test(e.target?.tagName ?? '');
    const act = { ' ': () => night.play(!night.playing), ArrowRight: () => night.nextPick(), ArrowLeft: () => night.lastPick(), f: fullScreen, F: fullScreen }[e.key];
    if (act && !(onButton && e.key === ' ')) { e.preventDefault(); wake(); act(); }
  };
  stage.node.addEventListener('pointermove', wake); addEventListener('keydown', keys);
  const stop = whileOn(stage.node, (ms) => { night.step(ms); paint(); if ((told += ms) > 500) { told = 0; link.send(night.status()); } });
  const off = night.watch(paint);
  tv = { key, night, stage, link, keys, stop: () => { stop(); off(); clearTimeout(awake); } };
  paint(); return stage.node;
}
/** The TV stops when another page opens. */
addEventListener('hashchange', () => { if (tv && !/^#\/draft-night\/watch/.test(location.hash)) closeTv(); });

// ---------- where it starts ----------
const COMMISH = ['Controls', 'Rehearsal', 'Viewer link'];
const closedPage = () => StatePanel({ kind: 'unavailable', title: 'This page isn’t open to you', body: 'Only the commissioner can open it, while signed in.', action: h('a', { class: 'ubtn', href: '#/' + AREA }, 'Back to Draft Night') });
const tabs = (active) => SectionTabs({ area: AREA, label: 'Draft Night sections', sections: ['Start', 'Recaps', ...(isCommissioner() ? COMMISH : [])], active });
const head = (sub) => PageTitle('Draft Night', sub);
const watchHref = (...x) => '#/' + [AREA, 'watch', ...x].join('/');

export function StartPage({ redraw }) {
  if (!REPLAY) return Page(head(), none());
  const v = viewer(), slot = (r, p) => r + '-' + String(p).padStart(2, '0'), start = pick('dn-from', 'Start at', [['', 'The beginning'], ...REPLAY.draft.order.map(([r, p]) => [slot(r, p), 'Pick ' + slot(r, p).replace('-', '.')]), ['end', 'The final report']], '', (x) => { go.href = watchHref(...(x ? [x] : [])); });
  const go = h('a', { class: 'ubtn pri', href: watchHref() }, 'Watch the ' + YEAR + ' replay'), save = (more) => store.set(SAVED, { ...viewer(), ...more });
  return Page(head('The rookie draft as a show, for the TV in the room or your phone'), tabs('Start'),
    StatePanel({ kind: 'empty', title: 'No draft is running', body: 'You can watch the ' + YEAR + ' draft the way it would look on the night. It’s a replay, and says so the whole time.' }),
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

// ---------- the commissioner's side ----------
let desk = null;   // the controls' own copy of the show, used when no TV window is open
forgetWith(() => { desk?.link.close(); desk = null; });
const names = { sting: 'The pick is in', franchise: 'Franchise card', player: 'Player reveal', facts: 'The facts', before: 'Franchise’s earlier picks', tonight: 'Franchise tonight', journey: 'How the pick got here', trend: 'Position trend', settle: 'Official card' };
const word = (s) => (s.paused ? 'Paused' : s.phase === 'pick' ? `${s.label} · ${names[s.part]}` : { before: 'Before the draft', board: 'On the clock', group: 'Picks just in', recap: 'Round ' + s.round + ' recap', correction: 'Correction', end: 'Final report' }[s.phase]);

export function ControlsPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  if (!REPLAY) return Page(head(), tabs('Controls'), none());
  desk ??= (() => { const d = { night: openNight('replay', { speak: false }), mirror: null, heard: 0, status: null }; d.night.play(false); d.link = createLink('controls', { onStatus: (s) => { d.status = s; d.heard = performance.now(); d.onHeard?.(); } }); return d; })();
  const remote = () => desk.status && performance.now() - desk.heard < FRESH, program = createStage({ ids: IDS, monitor: true }), preview = createStage({ ids: IDS, monitor: true });
  /** The TV's own show, drawn here from what it says it's showing. */
  function source() {
    if (!remote()) return { night: desk.night, status: desk.night.status() };
    const s = desk.status, key = (s.scenario ?? 'replay') + ':' + s.from;
    if (desk.mirror?.key !== key) desk.mirror = { key, night: openNight(s.scenario ?? 'replay', { speak: false, start: s.from }) };
    if (desk.mirror.night.at !== s.at) desk.mirror.night.go(s.at);
    return { night: desk.mirror.night, status: s };
  }
  const say = (name, arg) => { if (!desk) return; if (remote()) desk.link.send(name, arg); else if (name === 'play') desk.night.play(arg); else if (name === 'next') desk.night.nextPick(); else desk.night.command(name, arg); setTimeout(paint, 60); };
  const btn = (label, name, arg) => h('button', { type: 'button', class: 'ubtn', 'data-fk': 'dn-c:' + label, on: { click: () => say(name, typeof arg === 'function' ? arg() : arg) } }, label);
  const line = h('p', { class: 'dn-air', role: 'status' }), pTitle = h('span'), nTitle = h('span'), play = btn('Play the replay', 'play', () => !source().status.playing), mute = btn('Unmute highlights', 'mute', () => !source().status.state.muted), review = btn('Correction: pick under review', 'review', () => source().night.view.official.at(-1)?.label), options = h('div', { class: 'dn-options' }), sync = h('dl', { class: 'ukv' });
  let drawn = '';
  const pauseBtn = h('button', { type: 'button', class: 'ubtn', 'data-fk': 'dn-c:pause', on: { click: () => say(source().status.state.paused ? 'resume' : 'pause') } }, 'Pause presentation');
  function paint() {
    if (!desk) return;
    const { night, status: s } = source(), st = s.state, last = night.view.official.at(-1), tvOn = remote();
    program.draw(night, st); preview.draw(night, s.next);
    const t = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    t(line, tvOn ? 'The TV window is open. These controls run it.' : 'No TV window is open, so these controls run the picture on this page.');
    t(pTitle, word(st) + (st.of && st.phase === 'pick' ? ` · 0:${String(st.seconds).padStart(2, '0')} of 0:${String(st.of).padStart(2, '0')}` : '')); t(nTitle, word(s.next));
    t(pauseBtn, st.paused ? 'Resume presentation' : 'Pause presentation'); t(play, s.playing ? 'Pause the replay' : 'Play the replay'); t(mute, st.muted ? 'Unmute highlights' : 'Mute highlights');
    review.disabled = !last; t(review, last && st.review.includes(last.label) ? 'Clear the review of ' + last.label : last ? 'Correction: ' + last.label + ' under review' : 'Correction: pick under review');
    const facts = [['Last confirmed by MFL', last ? last.label + ', ' + when(last.at) : 'No picks yet'], ['On the air', word(st)], ['Picks waiting for the show', String(st.waiting)], ['On the clock now', night.view.current ? night.view.current.label + ', ' + night.facts.teamName(night.view.current.holder) : 'Nobody'], ['Connection to MFL', s.kind === 'live' ? (night.view.lost ? 'Lost' : 'Connected') : s.kind === 'rehearsal' ? (night.view.lost ? 'Lost, as rehearsed' : 'Rehearsal') : 'Replay of the saved record'], ['TV window', tvOn ? 'Open in this browser' : 'Not open']];
    const key = JSON.stringify([facts, st.mode, st.pkg, st.slots, st.muted]); if (key === drawn) return; drawn = key;
    sync.replaceChildren(...facts.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]));
    const at = document.activeElement?.dataset?.fk, had = options.contains(document.activeElement);
    options.replaceChildren(section('Presentation', choice('Mode', 'dn-mode', [['auto', 'Automatic'], ['manual', 'Manual']], st.mode, (x) => say('mode', x)), choice('Package', 'dn-cpkg', LENGTHS, st.pkg, (x) => say('package', x)), Note(st.mode === 'manual' ? 'Nothing on the TV moves until you press Take. Who is on the clock still updates by itself.' : 'A new pick always cuts in. The show never holds up the draft.')),
      section('Between picks', SLOTS.map(([id, label]) => h('label', { class: 'dn-check' }, (() => { const i = h('input', { type: 'checkbox', 'data-fk': 'dn-slot:' + id, on: { change: () => say('slot', { id, on: i.checked }) } }); i.checked = st.slots[id]; return i; })(), h('span', null, label, id === 'feature' ? h('small', { class: 'muted' }, ' Labeled Editorial') : !night.facts.has(id, night.view, night.feature) ? h('small', { class: 'muted' }, ' Nothing to show right now, so it’s skipped') : null)))));
    if (had && at) options.querySelector(`[data-fk="${CSS.escape(at)}"]`)?.focus();
  }
  const page = Page(head('Commissioner · nothing here can make, change or delay a pick'), tabs('Controls'), line, h('div', { class: 'dn-mons' }, h('figure', null, h('figcaption', null, h('b', null, 'Program'), pTitle), program.node), h('figure', null, h('figcaption', null, h('b', null, 'Preview'), nTitle), preview.node)),
    h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Show controls' }, btn('Take', 'take'), btn('Skip segment', 'skip'), btn('Replay last', 'replay'), mute, pauseBtn, btn('Return to board', 'board'), review),
    h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'The recording' }, play, btn('Next pick', 'next'), h('a', { class: 'ubtn', href: watchHref(), target: '_blank', rel: 'noopener' }, 'Open the TV window')),
    h('div', { class: 'dn-cols' }, options, h('div', null, section('Sync', sync), section('Highlights', Note('No clips are cleared, so none can play and there is no sound. Short facts run in their place.')))));
  desk.onHeard = () => { if (page.isConnected) paint(); };
  whileOn(page, (ms) => { if (!remote()) desk.night.step(ms); paint(); });
  desk.link.send('hello'); paint(); return page;
}

export function RehearsalPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  if (!REPLAY) return Page(head(), tabs('Rehearsal'), none());
  return Page(head('Commissioner · practice only'), tabs('Rehearsal'), h('div', { class: 'dn-warn' }, h('b', null, 'Rehearsal'), 'Nothing here reaches MFL, Discord or the league. It runs on a practice copy of the ' + YEAR + ' draft, and starts fresh each time.'),
    section('Choose what to rehearse', h('ul', { class: 'dn-scn' }, SCENARIOS.map((s) => h('li', null, h('div', null, h('b', null, s.name), h('span', { class: 'muted' }, s.what)), h('a', { class: 'ubtn', href: watchHref(s.id), 'aria-label': 'Rehearse: ' + s.name }, 'Rehearse'))))),
    section('Not built: these need a league vote', h('ul', { class: 'dn-scn' }, PROPOSED.map(([a, b]) => h('li', null, h('div', null, h('b', null, a), h('span', { class: 'muted' }, b)), h('span', { class: 'state not-available' }, 'Proposed'))))));
}

export function LinkPage() {
  if (!isCommissioner()) return Page(head(), closedPage());
  return Page(head('Commissioner'), tabs('Viewer link'), StatePanel({ kind: 'unavailable', title: 'The viewer link isn’t available yet', body: 'It needs a change on the league’s server first. Nothing on this page works until then, and no link exists.' }),
    section('What it will be', h('dl', { class: 'ukv' }, [['What it opens', 'This draft’s show, to watch only'], ['What it never opens', 'Picks, private boards, queues, other pages or these controls'], ['Names shown', 'Franchise names. No personal names'], ['When it ends', 'When the draft ends, or as soon as you revoke it']].flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)]))),
    h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Viewer link, not available yet' }, Button({ label: 'Create the link', disabled: true }), Button({ label: 'Copy link', disabled: true }), Button({ label: 'Revoke now', disabled: true })));
}

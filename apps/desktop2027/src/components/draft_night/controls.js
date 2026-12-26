// The commissioner's controls for Draft Night, laid out as the approved picture: Program and Preview, the buttons, the presentation and the rotation, and a
// rail with sync, the viewer link and the highlight library. Nothing on this page can make, change or delay a pick.
import { h } from '../../lib/dom.js';
import { sectionHref } from '../kit/kit.js';
import { Button } from '../controls/controls.js';
import { timeLabel } from '../../format/index.js';
import { forgetWith, isCommissioner } from '../commissioner/access.js';
import { counted, withReview } from './feed.js';
import { createLink, createTvs, tvWords } from './player.js';
import { createStage } from './stage.js';
import { openNight, IDS, YEAR, LIVE, liveFeed } from './night.js';
import { SLOTS, lengthOf } from './show_model.js';

const AREA = 'draft-night';
let desk = null;   // the controls' own copy of the show, used when no TV window is open
export const leaveDesk = () => { desk?.link.close(); desk = null; };
forgetWith(leaveDesk);

const PARTS = { sting: 'The pick is in', franchise: 'Franchise card', player: 'Player reveal', facts: 'The facts', before: 'Franchise’s earlier picks', tonight: 'Franchise tonight', journey: 'How the pick got here', trend: 'Position trend', settle: 'Settle' };
const word = (s) => (s.paused ? 'Paused' : s.phase === 'pick' ? PARTS[s.part] : { before: 'Before the draft', board: 'The board', group: 'Picks just in', recap: 'Round ' + s.round + ' recap', correction: 'Correction', end: 'Final report' }[s.phase]);
const clock = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'), timeOnly = (ms) => timeLabel(ms).replace(/ ET$/, '');
const BANDS = {
  live: ['Live', 'Live league draft · picks entered in the Draft Room go to MFL and are announced to the league'],
  replay: ['Replay', `Replay of the ${YEAR} draft · nothing here reaches MFL or the league`],
  rehearsal: ['Rehearsal', 'Practice only · nothing here reaches MFL, Discord or the league'],
};
export const Sec = (title, ...rest) => h('section', { class: 'dn-ct-sec' }, h('h2', null, title), ...rest);

/** A pick and its contract are separate facts: this says what MFL shows of the contracts, and says so when nobody has told the show. */
function contracts({ facts, view }, kind) {
  if (kind === 'replay') return 'Not tracked in a replay'; const n = facts.contractCounts(view); if (!view.official.length) return 'No picks yet';
  if (n.scheduled === counted(view).length) return 'Not known: the league’s server doesn’t send this yet';
  return [n.applied ? n.applied + ' in MFL' : null, n.pending ? n.pending + ' being checked' : null, n.failed ? n.failed + ' not confirmed' : null, n.scheduled ? n.scheduled + ' not known' : null].filter(Boolean).join(' · ') || 'None reported';
}
/** The two events the commissioner can run. */
export const Desks = (now) => h('nav', { class: 'dn-ct-desks', 'aria-label': 'What to control' }, [['The draft', sectionHref(AREA, 'Controls')], ['Round 6 Order Reveal', sectionHref(AREA, 'Controls') + '/order']].map(([t, href], i) => h('a', { href, 'aria-current': i === now ? 'page' : null }, t)));
/** watchHref: where the TV window opens. whileOn(node, fn): runs fn while the page is up. tabs: the area's own links. */
export function Controls({ watchHref, whileOn, tabs }) {
  desk ??= (() => { const d = { night: openNight('replay', { speak: false }), mirror: null, tvs: createTvs() }; d.night.play(false); d.link = createLink('controls', { allowed: isCommissioner, onStatus: (s) => { d.tvs.hear(s, performance.now()); d.onHeard?.(); } }); return d; })();
  const heard = () => desk.tvs.now(performance.now()), remote = () => heard().status, program = createStage({ ids: IDS, monitor: true }), preview = createStage({ ids: IDS, monitor: true });
  /** The TV's own show, drawn here from what it says it's showing. */
  function source() {
    if (LIVE) desk.live ??= openNight('live', { speak: false });   // null until the first board arrives
    const own = desk.live ?? desk.night, s = remote(); if (!s) return { night: own, status: own.status() };
    if (s.kind === 'live') return desk.live ? { night: desk.live, status: s } : { night: desk.night, status: desk.night.status() };
    const key = (s.scenario ?? s.kind) + ':' + s.from;
    if (desk.mirror?.key !== key) desk.mirror = { key, night: openNight(s.scenario ?? 'replay', { speak: false, start: s.from }) };
    if (desk.mirror.night.at !== s.at) desk.mirror.night.go(s.at);
    return { night: desk.mirror.night, status: s };
  }
  const say = (name, arg) => { if (!desk) return; if (remote()) desk.link.send(name, arg); else { const own = desk.live ?? desk.night; if (name === 'play') own.play(arg); else if (name === 'next') own.nextPick(); else own.command(name, arg); } setTimeout(paint, 60); };
  const btn = (label, name, arg, pri) => h('button', { type: 'button', class: 'ubtn' + (pri ? ' pri' : ''), 'data-fk': 'dn-c:' + label, on: { click: () => say(name, typeof arg === 'function' ? arg() : arg) } }, label);
  const play = btn('Play the replay', 'play', () => !source().status.playing), mute = btn('Unmute highlights', 'mute', () => !source().status.state.muted), next = btn('Next pick', 'next'), review = btn('Correction: pick under review', 'review', () => source().night.view.official.at(-1)?.label);
  const pTitle = h('span'), nTitle = h('span'), bug = h('b', { class: 'dn-ct-kind' }), says = h('span'), presentation = h('dl', { class: 'dn-ct-list' }), rotation = h('div', { class: 'dn-ct-slots', role: 'group', 'aria-label': 'Downtime rotation' }), sync = h('dl', { class: 'dn-ct-list' }), tvLine = h('p', { class: 'dn-ct-note', role: 'status' });
  const pause = h('button', { type: 'button', class: 'ubtn', 'data-fk': 'dn-c:pause', on: { click: () => say(source().status.state.paused ? 'resume' : 'pause') } }, 'Pause presentation');
  const band = h('div', { class: 'dn-ct-band' }, bug, says, h('a', { href: sectionHref(AREA, 'Rehearsal') }, 'Rehearsal is a separate space ›'));
  /** One line with its choices next to each other, the chosen one in full strength. */
  const pickOne = (name, options, value) => options.flatMap(([v, t, more], i) => [i ? ' · ' : null, h('button', { type: 'button', class: 'dn-ct-opt', 'aria-pressed': String(v === value), 'data-fk': 'dn-c:' + name + ':' + v, on: { click: () => say(name, v) } }, t), more ? h('span', { class: 'muted' }, ' ' + more) : null]);
  const rows = (list) => list.flatMap(([a, ...b]) => [h('dt', null, a), h('dd', null, ...b)]);
  let drawn = '';
  function paint() {
    if (!desk) return;
    const { night, status: s } = source(), st = s.state, last = night.view.official.at(-1), screens = heard(), tvOn = screens.status, t = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    program.draw(night, st); preview.draw(night, s.next);
    band.className = 'dn-ct-band is-' + s.kind; t(bug, BANDS[s.kind][0]); t(says, BANDS[s.kind][1]);
    t(pTitle, word(st) + (st.of && st.phase === 'pick' && !st.paused ? ` · ${clock(st.seconds)} of ${clock(st.of)}` : '')); t(nTitle, s.next.phase === 'board' ? (st.phase === 'board' ? 'The board, next panel' : 'Back to the board') : word(s.next));
    t(tvLine, tvOn ? (screens.count > 1 ? `${screens.count} TV windows are open. These controls run all of them.` : 'The TV window is open. These controls run it.') : screens.quiet ? 'The TV window stopped answering. Until it’s back, these controls run only the picture on this page.' : 'No TV window is open, so these controls run the picture on this page.');
    t(pause, st.paused ? 'Resume presentation' : 'Pause presentation'); t(play, s.playing ? 'Pause the replay' : 'Play the replay'); play.hidden = next.hidden = s.kind === 'live'; t(mute, st.muted ? 'Unmute highlights' : 'Mute highlights');
    review.disabled = !last; t(review, last && st.review.includes(last.label) ? 'Clear the review of ' + last.label : last ? 'Correction: ' + last.label + ' under review' : 'Correction: pick under review');
    const facts = [['Last MFL-confirmed', last ? last.label + ' · ' + timeOnly(last.at) : 'No picks yet'], ['On air', st.phase === 'pick' ? st.label + ' ' + PARTS[st.part].toLowerCase() : word(st)], ['Lag', st.waiting ? st.behind + ' s · ' + st.waiting + (st.waiting === 1 ? ' pick' : ' picks') + ' waiting for the show' : '0 s · the show is up to date'], ...(s.kind === 'live' ? [['MFL last read', timeOnly(night.view.readAt) + ' · ' + Math.max(0, Math.round((night.view.at - night.view.readAt) / 1000)) + ' s ago']] : []),
      ['On the clock', night.view.current ? night.view.current.label + ' ' + night.facts.teamName(night.view.current.holder) : 'Nobody'], ['MFL', s.kind === 'live' ? (night.view.lost ? 'Connection lost' : 'Connected') : s.kind === 'rehearsal' ? (night.view.lost ? 'Lost, as rehearsed' : 'Not used in a rehearsal') : 'Not used in a replay'], ['Rookie contracts', contracts({ facts: night.facts, view: withReview(night.view, st.review) }, s.kind)], ['TV output', tvWords(screens)]];
    const empty = SLOTS.map(([id]) => id).filter((id) => !night.facts.has(id, night.view, night.feature)), key = JSON.stringify([facts, st.mode, st.pkg, st.slots, empty]); if (key === drawn) return; drawn = key;
    const at = document.activeElement?.dataset?.fk, had = page.contains(document.activeElement);
    sync.replaceChildren(...rows(facts));
    presentation.replaceChildren(...rows([['Mode', pickOne('mode', [['auto', 'Automatic'], ['manual', 'Manual']], st.mode)], ['Package', pickOne('package', [['standard', 'Standard', `(up to ${lengthOf('standard') / 1000} s)`], ['compact', 'Compact', `(${lengthOf('compact') / 1000} s)`]], st.pkg)],
      ['A new pick confirms mid-segment', st.mode === 'manual' ? 'It waits for Take. Who is on the clock updates by itself' : 'Cut to it'], ['Franchise treatment', 'Identical for all 12']]));
    rotation.replaceChildren(...SLOTS.map(([id, label]) => h('button', { type: 'button', role: 'switch', class: 'dn-ct-slot', 'aria-checked': String(st.slots[id]), 'data-fk': 'dn-slot:' + id, on: { click: () => say('slot', { id, on: !st.slots[id] }) } }, h('b', { class: st.slots[id] ? 'is-on' : 'is-off', 'aria-hidden': 'true' }, st.slots[id] ? 'On' : 'Off'), h('span', null, label, id === 'feature' ? h('small', null, 'Labeled Editorial') : empty.includes(id) ? h('small', null, 'Nothing to show right now, so it’s skipped') : null))));
    if (had && at) page.querySelector(`[data-fk="${CSS.escape(at)}"]`)?.focus();
  }
  const mon = (cls, name, right, stage) => h('figure', { class: 'dn-ct-mon ' + cls }, h('figcaption', null, h('b', null, name), right), stage.node);
  const page = h('div', { class: 'pg dn-ct' }, band,
    h('div', { class: 'dn-ct-bar' }, h('h1', { id: 'ups-h1', tabindex: '-1' }, 'Commissioner · Draft Night controls'), h('span', null, '· verified commissioner'), h('span', { class: 'dn-ct-end' }, 'Pick entry stays ready. The presentation never blocks it.')),
    tabs, Desks(0), h('div', { class: 'dn-ct-cols' },
      h('div', { class: 'dn-ct-main' }, h('div', { class: 'dn-ct-mons' }, mon('is-air', 'Program · on air', pTitle, program), mon('', 'Preview · next', nTitle, preview)),
        h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Show controls' }, btn('Take', 'take', undefined, true), btn('Skip segment', 'skip'), btn('Replay last', 'replay'), mute, pause, btn('Return to board', 'board'), review),
        h('div', { class: 'dn-ct-two' }, Sec('Presentation', presentation), Sec('Downtime rotation', rotation, h('p', { class: 'dn-ct-note' }, 'The current pick stays on screen throughout. Slots without data are skipped.')))),
      h('div', { class: 'dn-ct-rail' }, Sec('Sync', sync, tvLine, h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'The TV window' }, h('a', { class: 'ubtn', href: watchHref(...(LIVE ? ['live'] : [])), target: '_blank', rel: 'noopener' }, 'Open the TV window'), play, next)),
        Sec('Viewer link', h('dl', { class: 'dn-ct-list' }, rows([['Access', 'Read-only, this event only'], ['Viewers', h('span', { class: 'state not-available' }, 'Not available')], ['Expires', 'When the draft ends']])), h('div', { class: 'dn-btns', role: 'group', 'aria-label': 'Viewer link, not available yet' }, Button({ label: 'Copy link', disabled: true }), Button({ label: 'Revoke now', disabled: true })), h('p', { class: 'dn-ct-note' }, 'There’s no link yet: it needs a change on the league’s server. It will never open picks, boards, admin or these controls.')),
        Sec('Highlight library', h('p', { class: 'dn-ct-note' }, `0 clips cleared for ${YEAR}. Without a cleared clip, short facts run in the highlight slot, and there is no sound.`)))));
  desk.onHeard = () => { if (page.isConnected) paint(); };
  whileOn(page, (ms) => { if (LIVE && !desk.live) liveFeed().poke();   // the desk reads the draft by itself, whether or not a TV is open
    if (desk.live) desk.live.step(ms); else if (!remote()) desk.night.step(ms); paint(); });
  desk.link.send('hello'); paint(); return page;
}

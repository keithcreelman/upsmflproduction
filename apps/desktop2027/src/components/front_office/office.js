// The Front Office with league data: one line of cap and limits that stays in view, and four sections. Each section and each page of the plan has its own address.
// Redrawing a part never moves the reader.
import { h } from '../../lib/dom.js';
import { Page } from '../../screens/shared.js';
import { keepPlace } from '../../lib/keep_place.js';
import { SectionTabs, sectionFrom, sectionHref, sectionSlug } from '../kit/kit.js';
import { askCutWindow, askLeague, liveRead, TagNote } from '../kit/act.js';
import { whose } from '../../core/whose.js';
import { officeTeam } from '../../data/cap_team.js';
import { TAXI } from '../../data/taxi_rule.js';
import { snapshotDateLabel } from '../../format/index.js';
import { onPending } from '../../live/pending.js';
import { openDesk, select, PLAN, AREA } from './desk.js';
import { watchWindows } from './window_watch.js';
import { CapHead } from './cap_head.js';
import { PlanMoves } from './plan_panel.js';
import { RosterTab } from './roster_tab.js';
import { viewAsked } from './contracts_table.js';
import { DecisionsTab, PlanSheet, planPage } from './decisions_page.js';
import { AdjustmentsTab } from './adjustments_tab.js';
import { ActivityTab } from './activity_tab.js';
import { Outcomes } from './outcomes.js';
import { setPagesBeside, reportOn } from './reports.js';
import { phoneSize } from '../../core/screen_size.js';
import './effect.js';   // what a move comes to, for every confirmation in the app

export { AREA };
export const SECTIONS = Object.freeze(['Roster', PLAN, 'Adjustments & Penalties', 'Activity & History']);
const picked = new Map();   // the player last chosen on the auction-contract page, for this visit
const typing = (n) => /^(INPUT|SELECT|TEXTAREA)$/.test(n?.tagName);

export function FrontOffice(snapshot, franchise) {
  const active = sectionFrom(SECTIONS), planning = active === PLAN, at = planning ? planPage() : null, me = franchise.id, chose = () => `${whose()}|${me}`;
  const roster = active === SECTIONS[0], head = h('div', { class: 'fo-head' }), body = h('div', { class: 'fo-body' }), title = h('h2', { id: 'fo-panel-title', class: 'sr-only' }, active);
  setPagesBeside(SECTIONS.filter((s) => s !== active).map((s) => [s, sectionHref(AREA, s)]));
  const desk = () => openDesk(snapshot, officeTeam(snapshot, me), () => refresh());
  let d = desk(); if (roster) viewAsked(d);
  const draw = { [SECTIONS[0]]: () => RosterTab(d), [PLAN]: () => DecisionsTab(d, at, { openMoves: (node) => moves.open(node), selected: picked.get(chose()), onSelect: (id) => picked.set(chose(), id) }), [SECTIONS[2]]: () => AdjustmentsTab(d), [SECTIONS[3]]: () => [Outcomes(d), ActivityTab(d)] }[active];
  // pages that show nothing of the plan aren't drawn again when it changes
  const showsPlan = planning || roster;
  const limits = () => (at === 'compare' ? TagNote('p', 'muted cap fo-limits') : null);
  const drawHead = () => keepPlace(head, null, () => head.replaceChildren(...CapHead(d, { planning, report: roster ? reportOn()?.report ?? null : 'none' }).filter(Boolean)));
  const drawBody = () => keepPlace(body, null, () => body.replaceChildren(...[title, limits(), draw()].flat(5).filter(Boolean)), () => page.querySelector('#ups-h1'));
  // on a phone the page picker and the report's name share one row (reports.css)
  const share = () => { if (roster) body.querySelector('.rp-tbar')?.prepend(jump); };
  const refresh = ({ plan = false } = {}) => { d = desk(); follow(); drawHead(); if (!plan || showsPlan) { drawBody(); share(); } moves.draw(); windows.set(); };

  // someone else signing in, or signing out, puts other plans on this page
  let off = () => {}, book = null; const follow = () => { if (d.book === book) return; off(); const { book: now } = d; book = now; off = now.watch(() => (page.isConnected ? refresh({ plan: true }) : stop())); };
  const jump = h('div', { class: 'fo-jump' }, select('fo-section', 'Front Office section', SECTIONS.map((s) => [s, s]), active, (s) => { location.hash = sectionHref(AREA, s); }));
  const page = Page(head, SectionTabs({ area: AREA, label: 'Front Office sections', sections: SECTIONS, active }), jump, h('section', { class: 'fo-panel', 'aria-label': active }, body),
    h('p', { class: 'muted fo-stamp' }, `MFL rosters and contracts, ${snapshotDateLabel(snapshot.contracts.snapshotDate)}.`));
  page.classList.add('fo-page', 'fo-real'); page.dataset.section = sectionSlug(active);
  const moves = PlanMoves(page, () => d, { fill: PlanSheet });
  // a choice that opens or closes while the page is open changes it at that minute
  const windows = watchWindows({ get: () => d, refresh: () => refresh(), on: () => page.isConnected || (stop(), false) }), looked = () => { if (document.visibilityState !== 'hidden') windows.check(); };
  // turned sideways, the line over the page is drawn for the width it now has
  const narrow = phoneSize(), turned = () => { if (page.isConnected) drawHead(); }; narrow?.addEventListener?.('change', turned);
  drawHead(); drawBody(); share(); moves.draw(); follow(); windows.set(); document.addEventListener('visibilitychange', looked);

  const keys = (e) => { if (!page.isConnected) return stop(); if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'z' || typing(e.target)) return; if (!(e.shiftKey ? d.book.canRedo : d.book.canUndo)) return; e.preventDefault(); (e.shiftKey ? d.redo : d.undo)(); };
  // a send that starts, is confirmed or can't be confirmed changes what this page may offer
  const offSends = onPending(() => (page.isConnected ? refresh() : stop()));
  const stop = () => { off(); offSends(); windows.stop(); narrow?.removeEventListener?.('change', turned); document.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', looked); }; document.addEventListener('keydown', keys);
  // the league's own charges, prices and counts, when this copy can ask; each changes what a plan comes to
  let waiting = false; const news = () => { if (waiting) return; waiting = true; queueMicrotask(() => { waiting = false; if (page.isConnected) refresh(); }); };
  const asks = ['nextSeason', 'midYear', 'cutPrices']; if (d.team.season > TAXI.trackedFrom) asks.push('taxiCallups');   // earlier seasons' call-ups
  for (const name of asks) askLeague(me, name, {}, news);
  askCutWindow();   // whether anyone may cut now
  // which NFL team he was on in a week without points: his weekly statistics say, asked only for the players whose call-up count waits on it
  for (const r of d.team.rows) if (r.taxi.reason === 'team_that_week') liveRead('playerBox', { playerId: r.id }).then((a) => { if (a?.data) news(); });
  return page;
}

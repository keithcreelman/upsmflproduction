// The Front Office with league data: one line of cap and limits that stays in view, six sections, and the plan being worked on beside them.
// Each section and each Cap Plan page has its own address. Redrawing a part never moves the reader.
import { h } from '../../lib/dom.js';
import { Page } from '../../screens/shared.js';
import { keepPlace } from '../../lib/keep_place.js';
import { SectionTabs, sectionFrom, sectionHref, sectionSlug } from '../kit/kit.js';
import { askLeague, liveRead, tagLimitsNote } from '../kit/act.js';
import { whose } from '../../core/whose.js';
import { officeTeam } from '../../data/cap_team.js';
import { TAXI } from '../../data/taxi_rule.js';
import { snapshotDateLabel } from '../../format/index.js';
import { openDesk, select } from './desk.js';
import { CapHead, ClosingSoon } from './cap_head.js';
import { PlanPanel } from './plan_panel.js';
import { RosterTab } from './roster_tab.js';
import { PlanTab, PlanNav, planPage, IS_PLAN } from './plan_tab.js';
import { ActionsTab } from './actions_tab.js';
import { PicksTab } from './picks_tab.js';
import { AdjustmentsTab } from './adjustments_tab.js';
import { ActivityTab } from './activity_tab.js';

export const AREA = 'front-office';
export const SECTIONS = Object.freeze(['Roster & Contracts', 'Cap Plan', 'Contract Actions', 'Draft Picks', 'Adjustments & Penalties', 'Activity & History']);
const picked = new Map();   // the player last chosen under Contract Actions, for this visit
const typing = (n) => /^(INPUT|SELECT|TEXTAREA)$/.test(n?.tagName);

export function FrontOffice(snapshot, franchise) {
  const active = sectionFrom(SECTIONS), planning = active === SECTIONS[1], at = planning ? planPage() : null, me = franchise.id, chose = () => `${whose()}|${me}`;
  const roster = active === SECTIONS[0], head = h('div', { class: 'fo-head' }), soon = h('div', { class: 'fo-soon-at' }), body = h('div', { class: 'fo-body' }), title = h('h2', { id: 'fo-panel-title', class: 'sr-only' }, active);
  const desk = () => openDesk(snapshot, officeTeam(snapshot, me), () => refresh());
  let d = desk();
  const draw = { [SECTIONS[0]]: () => RosterTab(d), [SECTIONS[1]]: () => PlanTab(d, at), [SECTIONS[2]]: () => ActionsTab(d, { selected: picked.get(chose()), onSelect: (id) => picked.set(chose(), id) }), [SECTIONS[3]]: () => PicksTab(d), [SECTIONS[4]]: () => AdjustmentsTab(d), [SECTIONS[5]]: () => ActivityTab(d) }[active];
  // pages that show nothing of the plan aren't drawn again when it changes
  const showsPlan = planning ? !['teams', 'contracts', 'dates'].includes(at) : active !== SECTIONS[5];
  // once, above what it is about: the plan, the actions, and the roster's own column of actions
  const limits = () => { const says = active === SECTIONS[2] || showsPlan && (planning || roster) ? tagLimitsNote() : null; return says ? h('p', { class: 'muted cap fo-limits' }, says) : null; };
  const drawHead = () => { keepPlace(head, null, () => head.replaceChildren(...CapHead(d, { slim: at === 'plan', soon: !roster && active !== SECTIONS[2] }).filter(Boolean))); if (roster) keepPlace(soon, null, () => soon.replaceChildren(...[ClosingSoon(d, { cls: 'sx-do' })].filter(Boolean))); };
  const drawBody = () => keepPlace(body, null, () => body.replaceChildren(...[title, planning ? PlanNav(d, at) : null, limits(), draw()].flat(4).filter(Boolean)), () => page.querySelector('#ups-h1'));
  const refresh = ({ plan = false } = {}) => { d = desk(); follow(); drawHead(); if (!plan || showsPlan) drawBody(); panel.draw(); };

  // someone else signing in, or signing out, puts other plans on this page
  let off = () => {}, book = null; const follow = () => { if (d.book === book) return; off(); const { book: now } = d; book = now; off = now.watch(() => (page.isConnected ? refresh({ plan: true }) : stop())); };
  const jump = h('div', { class: 'fo-jump' }, select('fo-section', 'Front Office section', SECTIONS.map((s) => [s, s]), active, (s) => { location.hash = sectionHref(AREA, s); }));
  const page = Page(head, SectionTabs({ area: AREA, label: 'Front Office sections', sections: SECTIONS, active }), jump, soon, h('section', { class: 'fo-panel', 'aria-label': active }, body),
    h('p', { class: 'muted fo-stamp' }, `MFL rosters and contracts, ${snapshotDateLabel(snapshot.contracts.snapshotDate)}.`));
  page.classList.add('fo-page', 'fo-real'); page.dataset.section = sectionSlug(active);
  const panel = PlanPanel(page, () => d, { shown: !(planning && IS_PLAN.includes(at)), bar: at === 'plan' }); page.append(panel.host);
  drawHead(); drawBody(); panel.draw(); follow();

  const keys = (e) => { if (!page.isConnected) return stop(); if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'z' || typing(e.target)) return; if (!(e.shiftKey ? d.book.canRedo : d.book.canUndo)) return; e.preventDefault(); (e.shiftKey ? d.redo : d.undo)(); };
  const stop = () => { off(); document.removeEventListener('keydown', keys); }; document.addEventListener('keydown', keys);
  // the league's own charges, prices and counts, when this copy can ask; each changes what a plan comes to
  let waiting = false; const news = () => { if (waiting) return; waiting = true; queueMicrotask(() => { waiting = false; if (page.isConnected) refresh(); }); };
  const asks = ['nextSeason', 'midYear', 'cutPrices']; if (d.team.season > TAXI.trackedFrom) asks.push('taxiCallups');   // earlier seasons' call-ups
  for (const name of asks) askLeague(me, name, {}, news);
  // which NFL team he was on in a week without points: his weekly statistics say, asked only for the players whose call-up count waits on it
  for (const r of d.team.rows) if (r.taxi.reason === 'team_that_week') liveRead('playerBox', { playerId: r.id }).then((a) => { if (a?.data) news(); });
  return page;
}

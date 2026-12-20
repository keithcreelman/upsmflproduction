// Home (R02, approved structure; F0 shows it on SIMULATED data). Five sections in the approved order, reordered only by the editorial
// lead rule and the owner's single pin. The first section is "Alerts" (NV1-T renamed Needs You; see OPEN_QUESTIONS OQ-1).
import { h } from '../lib/dom.js';
import { defineScreen } from '../core/tier.js';
import { Card } from '../components/card/card.js';
import { AlertsPanel } from '../components/panel/panel.js';
import { StatePanel } from '../components/state/state.js';
import { ViewingAsBanner } from '../components/banner/banner.js';
import { FranchiseCell, PlayerCell } from '../components/cell/cell.js';
import { Label } from '../components/label/label.js';
import { Stamp } from '../components/stamp/stamp.js';
import { CapFigure, Money } from '../components/money/money.js';
import { Marker } from '../components/marker/marker.js';
import { icon } from '../components/icons.js';
import { countdown, dateTimeLabel, record, amountOrUnknown, moneyExact, STATE } from '../format/index.js';
import { urgencyOf } from '../core/urgency.js';
import { SIM_FRANCHISES, franchiseById } from '../data/sim_franchises.js';
import { SCENARIOS, homeFixtures, simAt, SIM_NOW } from '../data/sim_scenarios.js';
import { homeOrder, leadRuleHolds } from './home_order.js';
import { Page, PageTitle } from './shared.js';

const TITLES = { center: 'UPS Center and Wire', snapshot: 'My snapshot', pulse: 'League pulse' };
const link = (text, route) => h('a', { class: 'ulink', href: `#/${route}` }, text, ' ', icon('arrow-right'));

function spotlight(ctx, fx) {
  const sc = ctx.scenario;
  if (sc.spotlight === 'live') {
    const e = fx.live;
    return Card({ id: 'spotlight', title: `${e.event}: live now`, right: [Marker({ kind: 'otc', onSurface: true }), Marker({ kind: 'live', onSurface: true })], collapse: { locked: true }, children: [
      h('p', null, `You are on the clock in round ${e.round}. `, h('b', null, `${countdown(e.clockMs)} left`), '.'),
      h('p', { class: 'muted' }, e.note), link('Open the Draft Room', 'rookie-draft')] });
  }
  if (sc.spotlight === 'deadline') {
    const d = fx.deadline;
    return Card({ id: 'spotlight', title: d.title, right: Marker({ kind: 'dl', onSurface: true }), collapse: { locked: true }, children: [
      h('ul', { class: 'ulist' }, d.items.map((i) => h('li', null, h('span', null, i.state === 'done' ? h('span', null, icon('check'), ' ') : null, i.text, h('small', null, `Due in ${countdown(i.dueMs)}`)),
        i.state === 'done' ? Label({ family: 'outcome', value: 'applied', text: 'Done' }) : Label({ family: 'urgency', value: urgencyOf(i.dueMs), text: `Due · ${countdown(i.dueMs)}` })))),
      link('Open Front Office', 'front-office')] });
  }
  const m = fx.matchup;
  return Card({ id: 'spotlight', title: `${m.week} matchup`, right: Marker({ kind: 'live', onSurface: true }), collapse: { locked: true }, children: m.opponents.map((o) => h('div', { class: 'hmatch' },
    FranchiseCell({ franchise: franchiseById(o.franchiseId), slot: 'matchupBand' }),
    h('span', { class: 'num' }, `Projected ${o.projected}`), Label({ family: 'data', value: 'sample' }),
    h('span', { class: 'muted' }, `Kickoff ${dateTimeLabel(o.kickoff)}`))).concat([h('p', { class: 'muted reading' }, m.stakes), link('Open My Matchups', 'game-day')]) });
}
function center(fx) {
  const c = fx.center;
  const age = Math.round((SIM_NOW - c.lead.issued) / 3600000);
  return [h('article', { class: 'hlead' }, h('div', { class: 'muted cap' }, c.lead.section, ' · ', c.lead.read, ' · ', `Issued ${age}h ago`), h('h3', { class: 'fline' }, c.lead.headline), h('p', { class: 'reading' }, c.lead.dek)),
    h('ul', { class: 'ulist' }, c.more.map((m) => h('li', null, h('span', null, m.headline, h('small', null, m.section))))), link('Read UPS Center', 'ups-center')];
}
function snapshot(ctx, fx) {
  const s = fx.snapshot;
  const m = s.market;
  return [h('dl', { class: 'ukv' },
    h('dt', null, 'Record'), h('dd', null, h('span', { class: 'num' }, record(s.record.w, s.record.l, s.record.t)), ' ', Label({ family: 'data', value: 'sample' })),
    h('dt', null, 'Cap room'), h('dd', null, CapFigure({ label: '', value: s.cap.room, year: s.cap.year, status: s.cap.status })),
    h('dt', null, 'Dead money room'), h('dd', null, CapFigure({ label: '', value: s.deadMoney.room, year: s.deadMoney.year, status: 'notAvailable', linkTo: { label: 'Open Front Office', route: 'front-office' } })),
    h('dt', null, 'Contracts'), h('dd', null, `${s.contracts.count} on roster · ${s.contracts.tagCandidates} tag candidates`),
    h('dt', null, 'Lineup'), h('dd', null, s.lineup.saved ? 'Saved lineup in place' : STATE.NOT_AVAILABLE)),
    h('div', { class: 'hsub' }, h('h3', { class: 'sec-h' }, 'Market'),
      h('p', null, `Next blind-bid run in ${countdown(m.nextRunMs)} · ${m.pendingBids} pending bids`),
      h('p', { class: 'muted' }, `Roster ${m.roster.have} of ${m.roster.max}: any add needs a drop.`),
      h('p', { class: 'muted' }, `Cap room ${moneyExact(m.bidWarning.capRoom)}: bids above it will fail. Your bid becomes his salary.`), link('Open Market', 'market')),
    h('div', { class: 'hsub' }, h('h3', { class: 'sec-h' }, 'My team news ', h('span', { class: 'muted' }, '(facts only)')),
      h('ul', { class: 'ulist' }, s.news.map((n) => h('li', null, h('span', null, PlayerCell({ name: n.player }), ' ', n.text), Label({ family: 'data', value: 'actual', text: n.kind })))), link('Open full news', 'players'))];
}
function pulse(ctx, fx) {
  return [h('ul', { class: 'ulist' }, fx.pulse.map((p) => h('li', null, h('span', null, FranchiseCell({ franchise: franchiseById(p.franchiseId) }), ' ', p.text, h('small', null, dateTimeLabel(simAt(p.atMs)))),
    h('span', { class: 'num' }, p.amount == null ? '' : Money({ value: p.amount })))))   // a trade has no amount: left blank, never $0
    , link('Open League activity', 'league')];
}

export const homeScreen = defineScreen({
  id: 'home', title: 'Home', destination: 'Home', tier: 'simulated',
  render(ctx) {
    const { state, actions } = ctx;
    const fx = homeFixtures(state.franchiseId);
    const sc = ctx.scenario;
    const order = homeOrder({ lead: sc.lead, pinned: state.home.pinned });
    const view = ctx.alertsView;
    const root = Page(
      PageTitle('Home', `${ctx.franchise.name} · simulated`, h('span', { class: 'sub' }, Stamp({ kind: 'updated', when: SIM_NOW, source: 'Sample' }))),
      ViewingAsBanner({ franchise: ctx.franchise, onChange: (e) => actions.pickFranchise(e.currentTarget) }),
      h('div', { class: 'hsim' },
        h('label', { for: 'sim-scn' }, 'Simulated scenario '),
        (() => { const s = h('select', { id: 'sim-scn', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setScenario(e.target.value) } }, SCENARIOS.map((x) => h('option', { value: x.id }, x.label))); s.value = sc.id; return s; })(),
        h('span', { class: 'muted', id: 'sim-blurb' }, sc.blurb)),
      h('p', { class: 'muted cap', id: 'home-order-note' }, `Order today: ${order.map((k) => ({ alerts: 'Alerts', spotlight: 'Spotlight', center: 'UPS Center', snapshot: 'My snapshot', pulse: 'League pulse' }[k])).join(' · ')}${leadRuleHolds(sc.lead) ? ' (the editorial lead rule holds)' : ''}${state.home.pinned ? ` (you pinned ${TITLES[state.home.pinned]})` : ''}`),
      h('div', { class: 'hsections' }));
    const host = root.querySelector('.hsections');
    const rest = { center: () => center(fx), snapshot: () => snapshot(ctx, fx), pulse: () => pulse(ctx, fx) };
    for (const key of order) {
      if (key === 'alerts') {
        host.append(h('section', { class: 'hsec', id: 'home-alerts', 'aria-labelledby': 'home-alerts-h' }, h('h2', { id: 'home-alerts-h' }, 'Alerts'),
          view ? AlertsPanel({ view, checkedAt: simAt(-2 * 60000), inPanel: false, onDismiss: actions.dismiss, onConfigure: actions.configureAlerts, onRecheck: actions.recheck, onGo: () => {} })
               : StatePanel({ kind: 'loading', title: 'Checking…', body: 'Nothing is reported complete until every check finishes.' })));
      } else if (key === 'spotlight') host.append(spotlight(ctx, fx));
      else {
        const collapsed = state.home.collapsed.includes(key);
        const pinned = state.home.pinned === key;
        host.append(Card({ id: `home-${key}`, title: TITLES[key], pinned,
          right: h('button', { type: 'button', class: 'ucard-toggle', 'aria-pressed': String(pinned), 'data-fk': `home-${key}-pin`, 'aria-label': `${pinned ? 'Unpin' : 'Pin'} ${TITLES[key]} below the spotlight`, on: { click: () => actions.setHome({ pinned: pinned ? null : key }) } }, pinned ? 'Unpin' : 'Pin'),
          collapse: { collapsed, onToggle: (c) => actions.setHome({ collapsed: c ? [...new Set([...state.home.collapsed, key])] : state.home.collapsed.filter((x) => x !== key) }) },
          children: rest[key]() }));
      }
    }
    root.append(h('p', { class: 'muted cap' }, 'Pin one section to sit under the spotlight; collapse the optional ones. Alerts and the spotlight cannot be hidden. ',
      h('button', { type: 'button', class: 'ubtn sm', 'data-fk': 'home-reset', on: { click: () => actions.resetHome() } }, 'Reset to the default layout')));
    return root;
  },
});

import { LEAGUE as LOCAL_STANDINGS } from '../data/league_now.js';
import {ComingUp,MyPlayers,Mentions,leadFacts} from '../components/home/home_more.js';
import {homeFacts,SeasonStrip,HomeUpdates,MyPath,TeamPanel,PulseList} from '../components/home/home_league.js';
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
import { countdown, dateTimeLabel, record, amountOrUnknown, moneyExact, STATE, snapshotDateLabel } from '../format/index.js';
import { urgencyOf } from '../core/urgency.js';
import { SIM_FRANCHISES, franchiseById } from '../data/sim_franchises.js';
import { SCENARIOS, homeFixtures, simAt, SIM_NOW } from '../data/sim_scenarios.js';
import { homeOrder, leadRuleHolds } from './home_order.js';
import { SignedOutHome } from '../components/home/signed_out.js';
import { Page, PageTitle } from './shared.js';
import { LatestIssue, latestIssue } from '../components/standings/center_verified.js';
import { isFinal } from '../components/league/season_model.js';
import { nextLeagueDate } from '../components/standings/calendar_verified.js';

const TITLES = { center: 'UPS Center', snapshot: 'My snapshot', pulse: 'League pulse' };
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
  return Card({ id: 'spotlight', title: `My matchups · ${m.week}`, right: [sc.markers['Game Day']?.includes('live') ? Marker({ kind: 'live', onSurface: true }) : null, link('Open My Matchups', 'game-day')], collapse: { locked: true }, children: [
    h('div', { class: 'hmatch-board' },
      h('div', { class: 'hmatch-own' }, FranchiseCell({ franchise: ctx.franchise, slot: 'homeSpotlight' }),
        h('strong', { class: 'hmatch-own-score num' }, m.myProjected),
        h('span', { class: 'muted cap' }, 'Projected points · Sample')),
      h('div', { class: 'hmatch-opponents' }, m.opponents.map(o =>
        h('div', { class: 'hmatch-opponent' },
          h('div', { class: 'hmatch-opponent-name' }, FranchiseCell({ franchise: franchiseById(o.franchiseId), slot: 'matchupBand' }),
            h('small', { class: 'muted' }, `Kickoff ${dateTimeLabel(o.kickoff)}`)),
          h('div', { class: 'hmatch-opponent-score' }, h('strong', { class: 'num' }, o.projected), h('small', { class: 'muted' }, 'Projected points')))))),
    h('p', { class: 'muted cap' }, m.stakes)] });
}
function center(fx, editorialFirst) {
  const c = fx.center;
  const age = Math.round((SIM_NOW - c.lead.issued) / 3600000);
  return [editorialFirst ? h('p', { class: 'h-editorial-reason cap' }, 'Leads Home today: the editorial lead rule holds — fresh coverage, no action due within 24 hours and no live event within 2 hours.') : null,
    h('div', { class: 'hnewspaper' },
    h('article', { class: 'hlead' }, h('div', { class: 'muted cap strong' }, c.lead.section, ' · Sample editorial'), h('h3', { class: 'fline' }, c.lead.headline), h('p', { class: 'reading' }, c.lead.dek),
      h('div', { class: 'cap muted' }, `Issued ${dateTimeLabel(c.lead.issued)} · ${age}h ago · ${c.lead.read}`, ' · ', Label({ family: 'data', value: 'sample' })),
      h('div', { class: 'hreader-links' }, h('a', { class: 'ubtn pri', href: '#/ups-center/read' }, 'Read the issue'), link('Earlier issues', 'ups-center/archive'))),
    h('div', { class: 'hissue' }, h('h3', null, 'In this issue'), h('ol', { class: 'hcontents' }, c.more.map((m) => h('li', null, h('b', null, m.headline), h('small', { class: 'muted' }, m.section))))))];
}
function snapshot(ctx, fx) {
  const s = fx.snapshot;
  const m = s.market;
  return [h('dl', { class: 'ukv' },
    h('dt', null, 'Record'), h('dd', null, h('span', { class: 'num' }, record(s.record.w, s.record.l, s.record.t)), ' ', Label({ family: 'data', value: 'sample' })),
    h('dt', null, 'Cap room'), h('dd', null, CapFigure({ label: '', value: s.cap.room, year: s.cap.year, status: s.cap.status })),
    h('dt', null, 'Dead money room'), h('dd', null, CapFigure({ label: '', value: s.deadMoney.room, year: s.deadMoney.year, status: 'notAvailable', linkTo: { label: 'Open Front Office', route: 'front-office' } })),
    h('dt', null, 'Contracts'), h('dd', null, `${s.contracts.count} end after ${s.contracts.endYear} · ${s.contracts.tagCandidates} tag candidates`),
    h('dt', null, 'Lineup'), h('dd', null, s.lineup.saved ? 'Saved lineup in place' : STATE.NOT_AVAILABLE)),
    h('section', { class: 'hsub' }, h('h3', null, 'My team news'), h('ul', { class: 'ulist' }, s.news.map((n) => h('li', null, h('span', null, h('b', null, n.player), h('small', null, n.text)), Label({ family: 'data', value: 'sample' })))), link('Open full news', 'players')),
    h('section', { class: 'hsub' }, h('h3', null, 'Market'),
      h('dl', { class: 'ukv' }, h('dt', null, 'Next blind-bid run'), h('dd', null, countdown(m.nextRunMs)), h('dt', null, 'My pending bids'), h('dd', null, m.pendingBids),
        h('dt', null, 'Roster'), h('dd', null, `${m.roster.have} of ${m.roster.max}`), h('dt', null, 'Cap room'), h('dd', null, moneyExact(m.bidWarning.capRoom))),
      h('p', { class: 'muted cap' }, 'Any add needs a drop. Bids above cap room will fail. Your bid becomes his salary.'), link('Open Market', 'market'))];
}
function pulse(ctx, fx) {
  return [h('ul', { class: 'ulist' }, fx.pulse.map((p) => h('li', null, h('span', null, FranchiseCell({ franchise: franchiseById(p.franchiseId) }), ' ', p.text, h('small', null, dateTimeLabel(simAt(p.atMs)))),
    h('span', { class: 'num' }, p.amount == null ? '' : Money({ value: p.amount })))))   // a trade has no amount: left blank, never $0
    , link('Open League activity', 'league')];
}

// Home on league data: the approved board, in one fixed order (the pin moves one optional section up under My path).
/** My snapshot: the team's own numbers, then what is coming up, then its news and moves. */
function teamPanel(snapshot, facts, id) {
  const [numbers, more, ...rest] = TeamPanel(snapshot, facts, id);
  return [numbers, more, h('section', { class: 'hsub', 'aria-labelledby': 'home-dates-h' }, h('div', { class: 'hsec-h' }, h('h3', { id: 'home-dates-h' }, 'Coming up'), link('Calendar', 'calendar')), ComingUp(snapshot.calendar)), ...rest];
}
function leagueHome({ state, actions, franchise }, snapshot) {
  const id = franchise.id, facts = homeFacts(snapshot, id);
  const optional = (key, title, children) => {
    const collapsed = state.home.collapsed.includes(key), pinned = state.home.pinned === key;
    return Card({ id: `home-${key}`, title, pinned, children,
      right: h('button', { type: 'button', class: 'ucard-toggle', 'aria-pressed': String(pinned), 'data-fk': `home-${key}-pin`, 'aria-label': `${pinned ? 'Unpin' : 'Pin'} ${title}`, on: { click: () => actions.setHome({ pinned: pinned ? null : key }) } }, pinned ? 'Unpin' : 'Pin'),
      collapse: { collapsed, onToggle: (c) => actions.setHome({ collapsed: c ? [...new Set([...state.home.collapsed, key])] : state.home.collapsed.filter((x) => x !== key) }) } });
  };
  const lead = leadFacts(snapshot, { week: facts.week, open: Boolean(facts.week) && !isFinal(snapshot, facts.week) }), first = leadRuleHolds(lead);
  const page = h('div', { class: 'pg home-page is-league' }, h('h1', { id: 'ups-h1', tabindex: '-1', class: 'sr-only' }, 'Home'), SeasonStrip(snapshot, facts, id),
    h('div', { class: `hsections${state.home.pinned ? ' h-pinned' : ''}${first ? ' h-editorial-first' : ''}` }, HomeUpdates(snapshot, facts, id), h('div', { id: 'home-lead', class: 'h-lead' }, MyPath(snapshot, facts, id), MyPlayers(snapshot, id, facts.week, { own: facts.mine })),
      optional('center', TITLES.center, snapshot.center && latestIssue(snapshot.center) ? [Mentions(snapshot, id, { own: facts.mine }), LatestIssue(snapshot.center, { home: true, actions: h('div', { class: 'hreader-links' }, link('Earlier issues', 'ups-center/archive')) })] : [h('p', null, 'No issue is available.')]),
      optional('snapshot', facts.mine ? TITLES.snapshot : 'This team', teamPanel(snapshot, facts, id)), optional('pulse', TITLES.pulse, PulseList(snapshot, facts, id))));
  const box = page.querySelector('.hsections'), at = { alerts: 'home-alerts', spotlight: 'home-lead', center: 'home-center', snapshot: 'home-snapshot', pulse: 'home-pulse' };
  box.append(...homeOrder({ lead, pinned: state.home.pinned }).map((k) => page.querySelector(`#${at[k]}`)));
  return page;
}

export const homeScreen = defineScreen({
  id: 'home', title: 'Home', destination: 'Home', tier: 'simulated',
  render(ctx) {
    const { viewer } = ctx;
    if (LOCAL_STANDINGS && viewer?.mode === 'out') return SignedOutHome(LOCAL_STANDINGS, { onSignIn: ctx.actions.signIn, onChoose: ctx.actions.pickFranchise, checking: viewer.checking, connected: ctx.actions.canSignIn() });
    if (LOCAL_STANDINGS) return leagueHome(ctx, LOCAL_STANDINGS);
    const { state, actions } = ctx;
    const fx = homeFixtures(state.franchiseId);
    const sc = ctx.scenario;
        const lead = sc.lead;
    const order = homeOrder({ lead, pinned: state.home.pinned });
    const view = ctx.alertsView;
    const root = Page(
      PageTitle('Home', null, h('span', { class: 'sub' }, Stamp({ kind: 'updated', when: SIM_NOW, source: 'Sample' }))),
      ViewingAsBanner({ franchise: ctx.franchise, onChange: (e) => actions.pickFranchise(e.currentTarget) }),
      h('div', { class: 'hcalendar' }, h('strong', null, sc.label), h('span', { class: 'muted' }, sc.blurb)),
      h('div', { class: `hsections${state.home.pinned ? ' h-pinned' : ''}${leadRuleHolds(lead) ? ' h-editorial-first' : ''}` }));
    root.classList.add('home-page');
    const host = root.querySelector('.hsections');
    const rest = { center: () => center(fx, leadRuleHolds(lead)), snapshot: () => snapshot(ctx, fx), pulse: () => pulse(ctx, fx) };
    for (const key of order) {
      if (key === 'alerts') {
        host.append(h('section', { class: 'hsec', id: 'home-alerts', 'aria-labelledby': 'home-alerts-h' }, h('h2', { id: 'home-alerts-h' }, 'Alerts'),
          view?.summary === 'noalerts' ? h('p', { class: 'h-clear' }, h('strong', { class: 'h-clear-check' }, '✓ No alerts'), h('span', { class: 'muted cap' }, ' · all checks ran · ' + dateTimeLabel(simAt(-2 * 60000))))
          : view ? AlertsPanel({ view, checkedAt: simAt(-2 * 60000), inPanel: false, onDismiss: actions.dismiss, onConfigure: actions.configureAlerts, onRecheck: actions.recheck, onGo: () => {} })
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
    root.append(h('section', { class: 'hreview', 'aria-label': 'Test controls' }, h('div', { class: 'hsim' },
        h('label', { for: 'sim-scn' }, 'Simulated scenario '),
        (() => { const s = h('select', { id: 'sim-scn', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setScenario(e.target.value) } }, SCENARIOS.map((x) => h('option', { value: x.id }, x.label))); s.value = sc.id; return s; })(),
        h('span', { class: 'muted', id: 'sim-blurb' }, sc.blurb)),
      h('p', { class: 'muted cap', id: 'home-order-note' }, `Order today: ${order.map((k) => ({ alerts: 'Alerts', spotlight: 'Spotlight', center: 'UPS Center', snapshot: 'My snapshot', pulse: 'League pulse' }[k])).join(' · ')}${leadRuleHolds(lead) ? ' (the editorial lead rule holds)' : ''}${state.home.pinned ? ` (you pinned ${TITLES[state.home.pinned]})` : ''}`)));
    root.append(h('p', { class: 'muted cap' }, 'Pin one section to sit under the spotlight; collapse the optional ones. Alerts and the spotlight cannot be hidden. ',
      h('button', { type: 'button', class: 'ubtn sm', 'data-fk': 'home-reset', on: { click: () => actions.resetHome() } }, 'Reset to the default layout')));
    return root;
  },
});

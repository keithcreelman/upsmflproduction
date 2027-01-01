import { LEAGUE as LOCAL_STANDINGS } from '../data/league_now.js';
import {MyPlayers,ComingUp,leadFacts} from '../components/home/home_more.js';
import {homeFacts} from '../components/home/home_league.js';
import {MyGame,MySeason,pathStage} from '../components/home/my_game.js';
import {HomeAlerts} from '../components/home/alert_list.js';
import {ClosingOnHome} from '../components/home/closing.js';
import {Strip,Matchups,TradeDeadline,Champion,SeasonOver,DraftDay,AuctionNow,OffseasonList, NoCalendar,BeforeWeekOne} from '../components/home/season_view.js';
import {OffseasonHome,offDesk,stageOf} from '../components/home/offseason_view.js';
import {Snapshot,TeamNews,Market,bandFigures} from '../components/home/rail.js';
import {PulseRows,Wire} from '../components/home/pulse.js';
import {Section,openEditHome} from '../components/home/sections.js';
import {isPhone} from '../core/screen_size.js';
import {FrontIssue,Masthead} from '../components/home/front_issue.js';
import {savedAccount} from '../components/kit/saved.js';
import {phaseOf,homeNow,PLAYING} from '../components/home/phase.js';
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
import { latestIssue } from '../components/standings/center_verified.js';
import { isFinal } from '../components/league/season_model.js';

const TITLES = { center: 'UPS Center', snapshot: 'My snapshot', pulse: 'UPS Wire' };   // the sample build's three cards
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
  return Card({ id: 'spotlight', title: `My matchups · ${m.week}`, right: [sc.markers['Game Day']?.includes('live') ? Marker({ kind: 'live', onSurface: true }) : null, link('Open My Matchup', 'game-day')], collapse: { locked: true }, children: [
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

// Home on league data: the approved boards, by time of year. Alerts first, then the spotlight (or a fresh issue above it), then the sections an owner may arrange.
/** What Edit Home opens with, as last drawn: a phone opens it from the account menu, not from the page's heading. */
let editing = null;
export const editHome = (opener) => (editing ? openEditHome({ opener, ...editing }) : null);
/** The spotlight for this time of year. In a week being played it is the team's own games, whatever else is going on. */
function seasonSpotlight(snapshot, facts, id, phase) {
  const games = () => [facts.path ? (pathStage(facts) === 'done' ? MySeason : MyGame)(snapshot, facts, id) : Matchups(snapshot, facts, id)];
  // two spotlights on one day: the second is an ordinary section, so the page has one element with each id
  const under = (nodes) => { const s = nodes[0]; s.id = 'home-games'; const t = s.querySelector('#spotlight-h'); if (t) { t.id = 'home-games-h'; s.setAttribute('aria-labelledby', t.id); } return nodes; };
  if (phase.id === 'deadline') return [TradeDeadline(snapshot, facts, id, phase), ...under(games())];
  if (phase.id === 'draft') return [DraftDay(snapshot, facts, id, phase)];
  if (phase.id === 'era' || phase.id === 'faa') return [AuctionNow(snapshot, facts, id, phase)];
  if (phase.stage) return phase.id === 'champion' ? [OffseasonHome(snapshot, facts, id, phase), ...under([Champion(snapshot, phase), SeasonOver(snapshot, facts, id)])] : [OffseasonHome(snapshot, facts, id, phase)];
  if (phase.id === 'champion') return [Champion(snapshot, phase), SeasonOver(snapshot, facts, id)];
  if (phase.id === 'preseason') return [BeforeWeekOne(snapshot, facts, id, phase)];
  if (phase.id === 'unknown') return [NoCalendar(phase)];
  if (phase.id === 'offseason') return [OffseasonList(snapshot, facts, id, phase)];
  return games();
}
/** The offseason's two Homes, once the league has opened it and while the planner covers the season ahead. Otherwise the phase is left as it is. */
function withStage(snapshot, id, phase) {
  if (!['offseason', 'champion'].includes(phase.id)) return phase;
  const d = offDesk(snapshot, id); return d?.team.off.open ? { ...phase, stage: stageOf(snapshot, phase.today) } : phase;
}
function leagueHome({ state, actions, franchise, viewer }, snapshot) {
  const id = franchise.id, facts = homeFacts(snapshot, id), phase = withStage(snapshot, id, phaseOf(snapshot, homeNow(snapshot))), { collapsed, pinned } = state.home;
  const titles = facts.mine ? { snapshot: 'My team', news: 'My team news' } : { snapshot: 'This team', news: 'Team news' };
  const optional = (key, title, opts, children) => Section({ key, title, ...opts, collapsed: collapsed.includes(key), first: pinned === key, onOpen: () => actions.setHome({ collapsed: collapsed.filter((x) => x !== key) }), children: collapsed.includes(key) ? null : children() });
  const playing = PLAYING.includes(phase.id), lead = leadFacts(snapshot, { week: facts.week, open: playing && Boolean(facts.week) && !isFinal(snapshot, facts.week) }), live = ['draft', 'era', 'faa'].includes(phase.id);
  if (lead && live) lead.liveWithinHours = 0;
  const stage = !playing ? null : pathStage(facts) ?? (facts.games.length ? 'game' : null), editorial = stage === null && leadRuleHolds(lead), issue = snapshot.center && latestIssue(snapshot.center);
  // in the offseason the lead already says what My team would, and nothing can be bid on: both wait for the season unless the owner puts one first
  const away = phase.stage ? ['snapshot', 'market'].filter((k) => k !== pinned) : [];
  editing = { get: () => state.home, set: actions.setHome, reset: actions.resetHome, titles, away, kept: viewer?.me && savedAccount() ? 'Saved to your account and in this browser' : 'Kept in this browser' };
  const edit = h('button', { type: 'button', class: 'btnlink hedit-open', 'data-fk': 'home-edit', on: { click: (e) => editHome(e.currentTarget) } }, 'Edit Home');
  const phone = isPhone(), parts = {
    alerts: HomeAlerts(snapshot, facts, id, { phone, onSignIn: phone && actions.canSignIn() ? actions.signIn : null, dismissed: state.dismissed, onDismiss: actions.dismiss, onRestore: actions.resetDismissed, closing: facts.mine ? () => ClosingOnHome(snapshot, id) : null }),
    spotlight: h('div', { id: 'home-lead', class: 'h-lead' }, seasonSpotlight(snapshot, facts, id, phase)),
    center: optional('center', TITLES.center, { head: issue ? Masthead(snapshot.center, { first: pinned === 'center' }) : null }, () => (issue ? FrontIssue(snapshot.center, { bare: true }) : h('p', null, 'No issue is available.'))),
    snapshot: optional('snapshot', titles.snapshot, {}, () => Snapshot(snapshot, facts, id, phase)),
    news: optional('news', titles.news, { right: link('Players', 'players') }, () => TeamNews(snapshot, facts, id, { depth: !phase.stage })),
    dates: optional('dates', 'Coming up', { right: link('Calendar', 'calendar') }, () => ComingUp(snapshot.calendar, snapshot.season)),
    market: optional('market', 'Market', { right: link('Market', 'market') }, () => Market(snapshot, facts, id, phase)),
    pulse: optional('pulse', TITLES.pulse, {}, () => Wire(snapshot.center, PulseRows(snapshot.transactions, { rows: facts.moves }))),
  };
  // the rail holds the team's own sections; the one an owner puts first moves out of it, under the spotlight
  const inRail = (phase.stage ? ['dates', 'news', 'snapshot', 'market'] : ['news', 'dates', 'snapshot', 'market']).filter((k) => k !== pinned && !away.includes(k)), rail = h('aside', { id: 'home-rail', class: 'hrail', 'aria-label': facts.mine ? 'My team' : 'This team' }, inRail.map((k) => parts[k]));
  // 'snapshot' stands for the rail in the order. The starters follow the week's game, and whatever the owner put first.
  const order = homeOrder({ lead, pinned: pinned === 'snapshot' ? null : pinned, stage }), nodes = order.map((k) => (k === 'snapshot' ? rail : parts[k]));
  if (pinned === 'snapshot') nodes.splice(nodes.indexOf(stage === 'done' ? parts.alerts : parts.spotlight) + 1, 0, parts.snapshot);
  if (phase.stage && !pinned) { nodes.splice(nodes.indexOf(rail), 1); nodes.splice(nodes.indexOf(parts.spotlight) + 1, 0, rail); }   // deadlines come before the magazine on a phone
  if (playing) nodes.splice(nodes.indexOf(pinned && stage !== 'done' ? parts[pinned] : parts.spotlight) + 1, 0, MyPlayers(snapshot, id, facts.week, { own: facts.mine }));
  return h('div', { class: 'pg home-page is-league' }, h('h1', { id: 'ups-h1', tabindex: '-1', class: 'sr-only' }, 'Home'), Strip(snapshot, phase, phone
    // a phone's heading: the week, the game, the record and the next lock. Cap figures are on Front Office, and Edit Home is in the account menu
    ? { facts, id, record: !phase.stage && facts.row ? record(facts.row.wins, facts.row.losses, facts.row.ties) + (facts.path ? ', seed ' + facts.path.seed : '') : null }
    : { facts, id, after: edit, figures: phase.stage ? null : bandFigures(snapshot, facts) }),
    h('div', { class: `hsections${pinned ? ' has-first' : ''}${editorial ? ' h-editorial-first' : ''}`, 'data-phase': phase.id, 'data-offseason': phase.stage ?? null, 'data-stage': stage }, nodes));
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

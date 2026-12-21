// UPS Desktop 2.0 test site: application entry. Plain ES modules, no framework.
// Order matters: the network guard is installed before anything else can make a request.
import { installNetGuard } from './core/net_guard.js';
installNetGuard();

import { h, $ } from './lib/dom.js';
import { mountAnnouncer, announce, releaseAnnouncement } from './core/announcer.js';
import { installEventRecorder, recordEvent } from './core/events.js';
import { effectiveTheme, applyPrefs } from './core/prefs.js';
import { requireTier, TIERS } from './core/tier.js';
import { register, startRouter, getScreen } from './core/router.js';
import * as S from './core/app_state.js';
import { Ribbon } from './components/ribbon/ribbon.js';
import { renderHeader, installFolding } from './components/header/header.js';
import { Footer } from './components/footer/footer.js';
import { createPopovers, Menu, AlertsPanel } from './components/panel/panel.js';
import { openDialog } from './components/dialog/dialog.js';
import { installToastHost, toast, getMessages, onMessages, resetMessages } from './components/toast/toast.js';
import { Identity, loadIdentityManifest } from './components/identity/identity.js';
import { Button } from './components/controls/controls.js';
import { icon } from './components/icons.js';
import { DESTINATIONS, UTILITIES, simAt } from './data/sim_scenarios.js';
import { SIM_FRANCHISES } from './data/sim_franchises.js';
import { headerCount } from './data/alerts_service.js';
import { routeOf } from './components/header/header.js';
import { openReport } from './feedback/feedback.js';
import { captureContext, loadQueue, exportQueueText, clearQueue } from './feedback/report.js';
import { rulesHelpScreen, privacyScreen, commissionerScreen } from './screens/utilities.js';
import { publicHelpIndex, commissionerActive, commissionerItems, stopCommissioner } from './data/sim_utilities.js';
import { leagueScreen, calendarScreen, upsCenterScreen } from './screens/league.js';
import { auctionsScreen } from './screens/auctions.js';
import { rookieDraftScreen } from './screens/rookie_draft.js';
import { gameDayScreen } from './screens/game_day.js';
import { marketScreen } from './screens/market.js';
import { statisticsScreen } from './screens/statistics.js';
import { playersScreen } from './screens/players.js';
import { frontOfficeScreen } from './screens/front_office.js';
import {LOCAL_STANDINGS} from './data/standings_local.js';
import {LocalAlertsUnavailable} from './components/standings/home_verified.js';
import { homeScreen } from './screens/home.js';
import { settingsScreen, reportsScreen, phasesScreen, buildScreen, notFound, plannedScreen } from './screens/others.js';
import { libraryScreen } from './screens/library.js';
import { plural } from './format/index.js';

const state = S.state;
const PLANNED = DESTINATIONS.filter((d) => d !== 'Home' && d !== 'Front Office' && d !== 'Players' && d !== 'Statistics' && d !== 'Market' && d !== 'Game Day' && d !== 'Rookie Draft' && d !== 'Auctions' && d !== 'League');
[homeScreen, frontOfficeScreen, playersScreen, statisticsScreen, marketScreen, gameDayScreen, rookieDraftScreen, auctionsScreen, leagueScreen, calendarScreen, upsCenterScreen, rulesHelpScreen, privacyScreen, commissionerScreen, settingsScreen, reportsScreen, phasesScreen, buildScreen, libraryScreen, notFound,
  ...PLANNED.map((d) => plannedScreen(routeOf(d), d, d)),
].forEach(register);
const AREA_LINKS = [...DESTINATIONS.map((d) => ({ label: d, href: '#/' + routeOf(d) })), ...UTILITIES.map((u) => ({ label: u.label, href: '#/' + u.id })),
  { label: 'Settings', href: '#/settings' }, { label: 'My reports', href: '#/reports' }, { label: 'Components', href: '#/library' }, { label: 'Phase list', href: '#/phases' }, { label: 'About this build', href: '#/build' }];
const AREAS = [...AREA_LINKS.map((a) => a.label),'Privacy and data','Commissioner rehearsal'];

const els = { ribbon: $('#ups-ribbon'), header: $('#ups-header'), bar: $('#ups-bar'), main: $('#ups-main'), footer: $('#ups-footer') };
let current = { screen: null, id: 'home' };
let pop = null;

function openers() { return { alerts: $('[data-key="alerts"]', els.bar), more: $('[data-key="more"]', els.bar), acct: $('[data-key="acct"]', els.bar), search: $('[data-key="search"]', els.bar) }; }

function alertsNode(inPanel = true) {
  if(LOCAL_STANDINGS)return h('div',{class:'upn',role:'dialog','aria-label':'Alerts'},LocalAlertsUnavailable(),Button({label:'Close',onClick:()=>pop.close(true)}));
  const view = S.alertsView();
  return AlertsPanel({ view, checkedAt: simAt(-2 * 60000), inPanel, onDismiss: S.dismissAlert, onConfigure: () => { pop.close(false); location.hash = '#/settings'; }, onRecheck: () => setTimeout(S.recheck, 300), onGo: () => pop.close(false) });
}
const closeAfterNav = (e) => { setTimeout(() => pop.close(false), 0); };

const actions = {
  refresh: S.notify, reportIssue: (opener) => reportIssue(opener),
  setPrefs: S.setPrefs, setHome: S.setHome, resetHome: () => { S.resetHomeLayout(); announce('home-reset:' + Date.now(), 'Home layout reset to the default.'); },
  setAlertPrefs: S.setAlertPrefs, setFranchise: (id) => { stopCommissioner(); S.setFranchise(id); }, setScenario: S.setScenario, dismiss: S.dismissAlert, resetDismissed: S.resetDismissed,
  recheck: () => setTimeout(S.recheck, 300), configureAlerts: () => { location.hash = '#/settings'; },
  localKeys: S.localKeys,
  clearAllLocal: (e) => confirmDialog({ title: 'Clear everything kept on this device?', body: 'This removes your preferences, Home layout, dismissed updates, report drafts and saved reports from this browser. It cannot be undone.', confirm: 'Clear everything', opener: e && e.currentTarget, onConfirm: () => { S.clearLocal(S.localKeys()); location.reload(); } }),
  exportReports: () => {
    const blob = new Blob([exportQueueText()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'ups-desktop2-reports.json' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('export:' + Date.now(), 'Reports exported as a file.'); toast({ title: 'Reports exported', body: 'A file named ups-desktop2-reports.json was made on this device. Nothing was sent.', kind: 'ok' });
  },
  copyReports: async () => { try { await navigator.clipboard.writeText(exportQueueText()); toast({ title: 'Reports copied', body: 'All saved reports are on the clipboard.', kind: 'ok' }); announce('copy:' + Date.now(), 'Reports copied.'); } catch { toast({ title: 'Not changed', body: 'The browser did not allow copying. Use Export as a file.', kind: 'warn' }); } },
  clearReports: (e) => confirmDialog({ title: 'Clear saved reports?', body: 'This removes the saved reports on this device. It cannot be undone.', confirm: 'Clear saved reports', opener: e && e.currentTarget, onConfirm: () => { clearQueue(); render(); } }),
  pickFranchise: (opener) => openFranchisePicker(opener),
  demoDialog: (opener) => openDialog({ title: 'Example dialog', returnFocus: opener, body: h('p', null, 'Focus stays in this dialog. Escape closes it and focus returns to the button that opened it.'), actions: [{ label: 'Close', variant: 'pri' }] }),
  demoToast: () => { announce('demo-toast:' + Date.now(), 'Example toast shown. It is also listed in Messages.'); toast({ title: 'Example toast', body: 'It pauses while you point at it or focus it, and is saved under Messages.', kind: 'info' }); },
};

function confirmDialog({ title, body, confirm, onConfirm, opener }) {
  return openDialog({ title, body: h('p', null, body), returnFocus: opener, actions: [{ label: 'Cancel', reason: 'cancel' }, { label: confirm, variant: 'pri', onClick: () => onConfirm() }] });
}
function openFranchisePicker(opener) {
  let chosen = state.franchiseId;
  const list = h('ul', { class: 'uscrim-list', role: 'none' }, SIM_FRANCHISES.map((f) => {
    const input = h('input', { type: 'radio', name: 'viewing-as', id: `va-${f.id}`, value: f.id, 'data-no-record': '', on: { change: () => { chosen = f.id; } } });
    input.checked = f.id === chosen;
    return h('li', null, h('label', { class: 'uradio', for: `va-${f.id}` }, input, Identity({ franchise: f, slot: 'tableCell' }), h('span', null, f.name)));
  }));
  return openDialog({ title: 'View as a simulated franchise', returnFocus: opener, size: 'large', initial: 'input:checked',
    body: [h('p', { class: 'muted' }, 'These twelve franchises are a made-up picker for the test site. Choosing one signs nobody in and changes nothing in the league.'), h('fieldset', { class: 'ufieldset' }, h('legend', { class: 'sr-only' }, 'Franchise'), list)],
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'View as this franchise', variant: 'pri', onClick: () => { stopCommissioner(); S.setFranchise(chosen); const f = S.franchise(); releaseAnnouncement('viewing-as'); announce('viewing-as', `Now viewing as ${f.name}, a simulated franchise.`); toast({ title: 'Franchise changed', body: `Viewing as ${f.name} (simulated).`, kind: 'ok' }); } }] });
}
function openSearch(opener) {
  const input = h('input', { type: 'search', class: 'ufield-input', id: 'srch-q', 'aria-label': 'Search destinations and pages', 'data-no-record': '', autocomplete: 'off' });
  const results = h('ul', { class: 'uscrim-list', id: 'srch-res' });
  const all = [...AREA_LINKS, ...publicHelpIndex()];
  const draw = () => { const q = input.value.trim().toLowerCase(); results.replaceChildren(...all.filter((x) => !q || x.label.toLowerCase().includes(q)).map((x) => h('li', null, h('a', { class: 'usearch-hit', href: x.href, on: { click: () => dlg.close('go') } }, x.label)))); };
  input.addEventListener('input', draw); draw();
  const dlg = openDialog({ title: 'Search', returnFocus: opener, initial: '#srch-q', body: [h('p', { class: 'muted' }, 'Search pages and public design guidance. Private bids, notes, draft boards and commissioner records are excluded; real permissions are not verified.'), input, results], actions: [{ label: 'Close' }] });
}
function openMessages(opener) {
  const msgs = getMessages();
  openDialog({ title: `Messages (${msgs.length})`, returnFocus: opener, size: 'large', body: msgs.length ? h('ol', { class: 'ulist' }, msgs.map((m) => h('li', null, h('span', null, h('b', null, m.title), m.body ? h('small', null, m.body) : null)))) : h('p', { class: 'muted' }, 'No messages yet. Everything a toast says is also kept here.'), actions: [{ label: 'Close', variant: 'pri' }] });
}

const headerHandlers = {
  onAlerts: (btn) => { if (pop.isOpen('alerts')) return pop.close(true); pop.open('alerts', alertsNode(), btn, { label: 'Alerts panel' }); },
  onMore: (btn) => {
    if (pop.isOpen('more')) return pop.close(true);
    const go = (hash) => ({ href: hash, onSelect: closeAfterNav });
    const folded = UTILITIES.filter((u) => btn.closest('header').classList.contains(u.fold));
    if (!folded.length) return;
    pop.open('more', Menu({ title: 'More', items: folded.map((u) => ({ label: u.label, ...go('#/' + u.id) })) }), btn, { label: 'More menu' });
  },
  onAccount: (btn) => {
    if (pop.isOpen('acct')) return pop.close(true);
    const f = S.franchise();
    pop.open('acct', Menu({ title: `${f.name} (simulated)`, items: [{ label: 'Change franchise', hint: 'simulated', onSelect: () => { pop.close(false); openFranchisePicker(btn); } }, { label: 'Settings', href: '#/settings', onSelect: closeAfterNav }, { label: 'My reports', href: '#/reports', onSelect: closeAfterNav }, { label: 'Commissioner rehearsal', href: '#/commissioner', onSelect: closeAfterNav }, 'sep', { label: 'Report an issue', onSelect: () => { pop.close(false); reportIssue(btn); } }, { label: 'Classic MFL', disabled: true, hint: 'not connected' }, { label: 'Sign out', disabled: true, hint: 'no sign-in in this build' }] }), btn, { label: 'Account menu' });
  },
  onSearch: (btn) => openSearch(btn),
  onCommissioner: () => { location.hash='#/commissioner'; },
};
function reportIssue(opener) {
  openReport({ opener, areas: AREAS, getContext: () => captureContext({ route: location.hash || '#/home', area: (current.screen && current.screen.title) || 'Home', build: state.build.id, theme: effectiveTheme(state.prefs), viewport: { w: innerWidth, h: innerHeight }, tier: LOCAL_STANDINGS?(window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate'?'Private snapshot candidate (mixed read-only and simulated)':LOCAL_STANDINGS.observedLeague?'Local MFL observation (mixed source dates and simulated)':'Local snapshot review (mixed read-only and simulated)'):TIERS[current.screen ? current.screen.tier : 'simulated'].label, viewingAs: S.franchise(), scenario: S.scenario().label }) });
}

function renderChrome() {
  const sc = S.scenario();
  const markers = {}; for (const [k, v] of Object.entries(LOCAL_STANDINGS?{}:sc.markers)) markers[k] = v;
  renderHeader(els.bar, { destinations: DESTINATIONS, current: current.screen ? current.screen.destination : 'Home', markers, utilities: UTILITIES, franchise: S.franchise(), alerts: LOCAL_STANDINGS?{state:"unchecked",label:"Alerts, live checks not run"}:S.alertsHeader(), commissioner: current.id==='commissioner'&&commissionerActive(S.franchise().id)?{n:commissionerItems(S.franchise().id).length,simulated:true}:null, handlers: headerHandlers,
    alertsOpen: pop.isOpen('alerts'), moreOpen: pop.isOpen('more'), acctOpen: pop.isOpen('acct') });
  els.footer.replaceChildren(Footer({ build: state.build, messageCount: getMessages().length, onMessages: openMessages, onReport: reportIssue }));
}
const focusKey = (el) => (el && (el.id || (el.dataset && (el.dataset.fk || el.dataset.key)))) || null;
function renderScreen() {
  const active = document.activeElement && els.main.contains(document.activeElement) ? document.activeElement : null;
  const key = focusKey(active);
  const sy = scrollY;
  const s = current.screen;
  requireTier(s.tier, `screen "${s.id}"`);
  els.ribbon.replaceChildren(Ribbon({ tier: s.tier }));
  els.main.replaceChildren(s.render({ state, actions, franchise: S.franchise(), scenario: S.scenario(), alertsView: S.alertsView() }));
  if (active) {
    const t = key && els.main.querySelector(`[id="${CSS.escape(key)}"], [data-fk="${CSS.escape(key)}"]`);
    if (t) t.focus({ preventScroll: true });
    else { const h1 = $('#ups-h1'); if (h1) h1.focus({ preventScroll: true }); }   // the control is gone (for example a dismissed update): never drop focus to the page body
  }
  scrollTo(0, sy);
}
function render() {
  renderChrome(); renderScreen();
  if (pop.current) { const o = openers()[pop.current.key]; if (o) { pop.current.opener = o; o.setAttribute('aria-expanded', 'true'); } }   // the header was rebuilt: re-point the open panel at the new button
  if (pop.isOpen('alerts')) { const cur = pop.current; const body = alertsNode(); cur.node.replaceChildren(body); }
  const m = $('#ups-messages'); if (m) m.textContent = `Messages (${getMessages().length})`;
}

function onRoute(screen, id) {
  const first = !current.screen;
  if(id!=='commissioner')stopCommissioner();
  current = { screen, id };
  pop && pop.close(false);
  document.title = `${screen.title} · UPS Desktop 2.0 test site`;
  render();
  recordEvent('screen', screen.title);
  releaseAnnouncement('route');
  announce('route', `${screen.title} page`);
  if (!first) { scrollTo(0, 0); const h1 = $('#ups-h1'); if (h1) h1.focus({ preventScroll: true }); }
}

let lastSummary = null;
S.subscribe(() => {
  render();
  const v = S.alertsView();
  if (!LOCAL_STANDINGS && v && v.summary !== lastSummary + '') {
    const k = `alerts:${S.scenario().id}:${v.summary}:${v.required.length}`;
    const hc = headerCount(v);
    announce(k, hc.label.replace(/^Alerts, /, 'Alerts: '));
    lastSummary = v.summary;
  }
});

async function start() {
  applyPrefs(state.prefs);
  mountAnnouncer(); installToastHost(); installEventRecorder(); resetMessages();
  pop = createPopovers(els.header);
  onMessages((n) => { const m = $('#ups-messages'); if (m) m.textContent = `Messages (${n})`; });
  { // the build stamp arrives as a script file (build-info.js), never through the network API: the content policy forbids any request
    const b = window.__UPS_BUILD__;
    if (b) state.build = { id: String(b.buildId || 'dev'), short: String(b.buildId || 'dev'), dateLabel: String(b.builtDate || '').slice(0, 10) || 'dev build', commit: b.commit || null, builtAt: b.builtAt || null, digest: b.digest || null };
  }
  loadIdentityManifest();
  installFolding(els.bar);
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.querySelector('.udlg-layer')) { e.preventDefault(); openSearch(openers().search); }
  });
  // The skip link must not change the hash (the hash is the route): move focus to the main region instead.
  document.querySelector('.uskip').addEventListener('click', (e) => { e.preventDefault(); els.main.focus(); });
  startRouter(onRoute);
  // Snapshot mode has no alert checks. A delayed simulation notification would
  // also rebuild the screen and discard in-progress read-only filters.
  if (!LOCAL_STANDINGS) S.settleAlerts();
  window.__upsReady = true;
}
start();

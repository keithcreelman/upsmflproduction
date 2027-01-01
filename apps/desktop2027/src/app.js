// UPS Desktop 2.0 test site: application entry. Plain ES modules, no framework.
// Order matters: the network guard is installed before anything else can make a request.
import { installNetGuard } from './core/net_guard.js';
import { openLive } from './live/client.js';
installNetGuard();
const live = openLive();   // takes a sign-in out of the address before anything else reads it

import { h, $ } from './lib/dom.js';
import { mountAnnouncer, announce, releaseAnnouncement } from './core/announcer.js';
import { installEventRecorder, recordEvent } from './core/events.js';
import { effectiveTheme, applyPrefs } from './core/prefs.js';
import { requireTier, TIERS } from './core/tier.js';
import { register, startRouter, getScreen } from './core/router.js';
import * as S from './core/app_state.js';
import { enterStep, returnTo, startHere, keepScrolls, watchPage } from './core/view_state.js';
import { Ribbon } from './components/ribbon/ribbon.js';
import { renderHeader, installFolding } from './components/header/header.js';
import { Footer, noticesWords } from './components/footer/footer.js';
import { createPopovers, Menu, AlertsPanel } from './components/panel/panel.js';
import { leaveWindows, openDialog, whenDialogsClose } from './components/dialog/dialog.js';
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
import { draftNightScreen } from './screens/draft_night.js';
import { gameDayScreen } from './screens/game_day.js';
import { marketScreen } from './screens/market.js';
import { statisticsScreen } from './screens/statistics.js';
import { playersScreen } from './screens/players.js';
import { frontOfficeScreen } from './screens/front_office.js';
import { playerScreen } from './components/player/profile.js';
import { BUILT_LEAGUE, LEAGUE as LOCAL_STANDINGS, setLeague } from './data/league_now.js';
import { createLiveCenter } from './data/center_now.js';
import { ClosingInPanel } from './components/home/closing.js';
import { createRefresh } from './live/refresh.js';
import { SiteSearch, placeSearch } from './components/header/site_search.js';
import { CalendarPanel } from './components/header/calendar_panel.js';
import { measured, roomUnder, followWindow } from './components/header/measured.js';
import { AccountMenu } from './components/header/account_menu.js';
import { openWelcome, welcomeDue } from './components/home/welcome.js';
import { PhoneMenu } from './components/header/phone_menu.js';
import { PhoneBar } from './components/header/phone_bar.js';
import { SectionMenu, installSectionMenus, navKey } from './components/header/section_menu.js';
import { navNow } from './components/header/nav_now.js';
import { addPageAux } from './components/header/page_aux.js';
import { sitePages } from './data/site_pages.js';
import { openSignIn, sessionLine, signOutOf } from './components/league/sign_in.js';
import { leagueCount } from './data/alerts_league.js';
import { leagueMarkers } from './components/header/league_markers.js';
import { createLiveCalendar } from './data/live_calendar.js';
import { homeFacts } from './components/home/home_league.js';
import { AlertsPanel as LeagueAlerts, alertsFor } from './components/home/alert_list.js';
import { Page } from './screens/shared.js';
import { StatePanel } from './components/state/state.js';
import { askLeague, askTagLimits, setLive, onCutChange } from './components/kit/act.js';
import { markSlides } from './components/kit/slide.js';
import { SAVED_ITEMS_ENABLED, ALERTS_SAVED_ENABLED } from './live/saved_switch.js';
import { LIVE_CONFIG } from './live/config.js';
import { createAccount } from './data/account.js';
import { useAccount, savedAccount } from './components/kit/saved.js';
import { keepApart, onWhose, ownThings, whose } from './core/whose.js';
import { store } from './core/store.js';
import { LEAGUE_LINKS } from './data/league_links.js';
import { isCommissioner, onCommissioner, useCommissioner } from './components/commissioner/access.js';
import { itemsNow, useDates } from './components/commissioner/workspace.js';
import { useReview } from './components/commissioner/contract_review.js';
import { useOwnerNames, askOwnerNames, forgetOwnerNames } from './data/owner_names.js';
import { CommissionerBand, TeamTools } from './components/commissioner/frame.js';
import { clearOldDrafts } from './components/market/trade_drafts.js';
import { homeScreen, editHome } from './screens/home.js';
import { phoneSize } from './core/screen_size.js';
import { settingsScreen, reportsScreen, phasesScreen, buildScreen, notFound, plannedScreen } from './screens/others.js';
import { libraryScreen } from './screens/library.js';
import { plural } from './format/index.js';
import { viewerOf, bandFor, PRIVATE_TO_OWNER, asksWhose } from './core/viewer.js';
import { addSeasonLine } from './components/header/season_line.js';
import { ViewingBand } from './components/banner/banner.js';
import { RULEBOOK } from './data/rulebook.js';
import { topicHref } from './components/rules/rulebook.js';

const state = S.state;
// a phone keeps one bar and one line above the page, on league data only (approved Jan 1, 2027); 600 px and wider is as it was
const phoneMedia = phoneSize();
const onPhone = () => Boolean(LOCAL_STANDINGS) && phoneMedia.matches;
const PLANNED = DESTINATIONS.filter((d) => d !== 'Home' && d !== 'Front Office' && d !== 'Players' && d !== 'Statistics' && d !== 'Market' && d !== 'Game Day' && d !== 'Rookie Draft' && d !== 'Auctions' && d !== 'League');
[homeScreen, frontOfficeScreen, playersScreen, playerScreen, statisticsScreen, marketScreen, gameDayScreen, rookieDraftScreen, draftNightScreen, auctionsScreen, leagueScreen, calendarScreen, upsCenterScreen, rulesHelpScreen, privacyScreen, commissionerScreen, settingsScreen, reportsScreen, phasesScreen, buildScreen, libraryScreen, notFound,
  ...PLANNED.map((d) => plannedScreen(routeOf(d), d, d)),
].forEach(register);
const AREA_LINKS = [...DESTINATIONS.map((d) => ({ label: d, href: '#/' + routeOf(d) })), ...UTILITIES.map((u) => ({ label: u.label, href: '#/' + u.id })),
  { label: 'Settings', href: '#/settings' }, { label: 'My reports', href: '#/reports' }, ...(LOCAL_STANDINGS ? [{ label: 'Privacy and data', href: '#/settings-privacy' }, { label: 'About this data', href: '#/build' }, ...RULEBOOK.topics.map((t) => ({ label: 'Rules: ' + t.title, href: topicHref(t.id) }))]
    : [{ label: 'Components', href: '#/library' }, { label: 'Phase list', href: '#/phases' }, { label: 'About this build', href: '#/build' }])];
const AREAS = LOCAL_STANDINGS ? AREA_LINKS.map((a) => a.label).filter((l) => !l.startsWith('Rules: ')) : [...AREA_LINKS.map((a) => a.label),'Privacy and data','Commissioner rehearsal'];

const bandHost = h('div', { id: 'ups-band' }); $('#ups-bar').after(bandHost);   // inside the header block, so the docked panels, which start at its bottom edge, start under the band
const els = { ribbon: $('#ups-ribbon'), header: $('#ups-header'), bar: $('#ups-bar'), main: $('#ups-main'), footer: $('#ups-footer'), bottom: $('#ups-bottom') };
let current = { screen: null, id: 'home' };
let pop = null;

/** Who is here, and whose team is on the page. The header is the reader's; only the page follows the team being looked at. */
const viewer = () => viewerOf({ league: !!LOCAL_STANDINGS, session: live.session.current(), looking: state.looking, franchiseId: state.franchiseId });
const mine = () => { const v = viewer(); return v.mode === 'viewing' ? SIM_FRANCHISES.find((f) => f.id === v.me) || S.franchise() : S.franchise(); };
const stopLooking = () => { const own = viewer().me; S.stopLooking(own); announce('viewing-as:' + Date.now(), own ? 'Back to your own team.' : 'No longer viewing a team.'); };
const signIn = (opener) => { store.set('returnTo', { route: location.hash, at: Date.now() }); return openSignIn({ live, opener }); };
const signOutHere = () => signOutOf(live);

function openers() { return { alerts: $('[data-key="alerts"]', els.bar), more: $('[data-key="more"]', els.bar), acct: $('[data-key="acct"]', els.bar), search: $('[data-key="search"]', els.bar), menu: $('[data-key="menu"]', els.bottom), cal: calendarButton() }; }
/** Calendar's own button, or More or Menu when Calendar is folded into it. */
function calendarButton() { const b = $('[data-key="u:calendar"]', els.bar); return [b, $('[data-key="more"]', els.bar), $('[data-key="menu"]', els.bottom)].find((x) => x && x.offsetWidth) ?? b; }

function alertsNode(inPanel = true) {
  if (LOCAL_STANDINGS) return LeagueAlerts(LOCAL_STANDINGS, homeFacts(LOCAL_STANDINGS, mine().id), mine().id, { dismissed: state.dismissed, onDismiss: S.dismissAlert, onRestore: S.resetDismissed, onConfigure: () => { pop.close(false); location.hash = '#/settings/notifications'; }, onClose: () => pop.close(true), onGo: closeAfterNav, closing: viewer().me && mine().id === viewer().me ? () => ClosingInPanel(LOCAL_STANDINGS, mine().id) : null });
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
  clearAllLocal: (e) => confirmDialog({ title: 'Clear everything kept on this device?', body: (whose() === null ? 'This removes your preferences, Home layout, dismissed updates, saved plans, report drafts and saved reports from this browser, for everyone who uses it.' : (whose() ? 'This removes your own plans, lists, drafts and reports from this browser, and' : 'This removes') + ' this browser’s own choices, such as its colors. What another owner keeps here stays.') + (S.keepsMoves() ? ' A move MFL hasn’t confirmed stays listed until MFL shows how it ended.' : '') + ' It cannot be undone.' + (savedAccount() ? ' What is saved to an account stays there, and comes back when its owner signs in.' : ''), confirm: 'Clear everything', opener: e && e.currentTarget, onConfirm: () => { clearOldDrafts(); S.clearLocal(S.localKeys()); location.reload(); } }),
  exportReports: () => {
    const blob = new Blob([exportQueueText()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'ups-desktop2-reports.json' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('export:' + Date.now(), 'Reports exported as a file.'); toast({ title: 'Reports exported', body: 'A file named ups-desktop2-reports.json was made on this device. Nothing was sent.', kind: 'ok' });
  },
  copyReports: async () => { try { await navigator.clipboard.writeText(exportQueueText()); toast({ title: 'Reports copied', body: 'All saved reports are on the clipboard.', kind: 'ok' }); announce('copy:' + Date.now(), 'Reports copied.'); } catch { toast({ title: 'Not changed', body: 'The browser did not allow copying. Use Export as a file.', kind: 'warn' }); } },
  clearReports: (e) => confirmDialog({ title: 'Clear saved reports?', body: 'This removes the saved reports on this device. It cannot be undone.', confirm: 'Clear saved reports', opener: e && e.currentTarget, onConfirm: () => { clearQueue(); render(); } }),
  pickFranchise: (opener) => openFranchisePicker(opener), signIn, canSignIn: () => live.connected,
  demoDialog: (opener) => openDialog({ title: 'Example dialog', returnFocus: opener, body: h('p', null, 'Focus stays in this dialog. Escape closes it and focus returns to the button that opened it.'), actions: [{ label: 'Close', variant: 'pri' }] }),
  demoToast: () => { announce('demo-toast:' + Date.now(), 'Example toast shown. It is also listed under Notices on this page.'); toast({ title: 'Example toast', body: 'It pauses while you point at it or focus it, and is listed under Notices on this page.', kind: 'info' }); },
};

function confirmDialog({ title, body, confirm, onConfirm, opener }) {
  return openDialog({ title, body: h('p', null, body), returnFocus: opener, actions: [{ label: 'Cancel', reason: 'cancel' }, { label: confirm, variant: 'pri', onClick: () => onConfirm() }] });
}
function openFranchisePicker(opener) {
  let chosen = state.franchiseId;
  const real = !!LOCAL_STANDINGS;
  const list = h('ul', { class: 'uscrim-list', role: 'none' }, SIM_FRANCHISES.map((f) => {
    const input = h('input', { type: 'radio', name: 'viewing-as', id: `va-${f.id}`, value: f.id, 'data-no-record': '', on: { change: () => { chosen = f.id; } } });
    input.checked = f.id === chosen;
    return h('li', null, h('label', { class: 'uradio', for: `va-${f.id}` }, input, Identity({ franchise: f, slot: 'tableCell' }), h('span', null, f.name)));
  }));
  return openDialog({ title: real ? 'View another team' : 'View as a simulated franchise', returnFocus: opener, size: 'large', initial: 'input:checked',
    body: [h('p', { class: 'muted' }, real ? 'See the site as any team would. This is not a sign-in and changes nothing in the league.' : 'These twelve franchises are a made-up picker for the test site. Choosing one signs nobody in and changes nothing in the league.'), h('fieldset', { class: 'ufieldset' }, h('legend', { class: 'sr-only' }, 'Franchise'), list)],
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: real ? 'View this team' : 'View as this franchise', variant: 'pri', onClick: () => { stopCommissioner(); S.setFranchise(chosen); const f = S.franchise(); releaseAnnouncement('viewing-as'); announce('viewing-as', real ? `Now viewing ${f.name}.` : `Now viewing as ${f.name}, a simulated franchise.`); toast(real ? { title: 'Team changed', body: `Now viewing ${f.name}.`, kind: 'ok' } : { title: 'Franchise changed', body: `Viewing as ${f.name} (simulated).`, kind: 'ok' }); } }] });
}
/** The signed-in owner's own team, or ''. Only that owner's private work is ever listed. */
const me = () => viewer().me;
function openSearch(opener) {
  if (LOCAL_STANDINGS) {
    if (pop.isOpen('search')) return pop.close(true);
    const button = opener || openers().search, node = SiteSearch({ opener: button, pages: sitePages(AREA_LINKS), me: me(), onClose: (back) => pop.close(back) }), wrap = pop.open('search', node, button, { label: 'Search', cls: 'is-search' });
    const place = () => { if (wrap.isConnected) placeSearch(wrap, els.header, openers().search, els.bar); else removeEventListener('resize', place); };
    addEventListener('resize', place); return place();
  }
  const input = h('input', { type: 'search', class: 'ufield-input', id: 'srch-q', 'aria-label': 'Search destinations and pages', 'data-no-record': '', autocomplete: 'off' });
  const results = h('ul', { class: 'uscrim-list', id: 'srch-res' });
  const all = [...AREA_LINKS, ...publicHelpIndex()];
  const draw = () => { const q = input.value.trim().toLowerCase(); results.replaceChildren(...all.filter((x) => !q || x.label.toLowerCase().includes(q)).map((x) => h('li', null, h('a', { class: 'usearch-hit', href: x.href, on: { click: () => dlg.close('go') } }, x.label)))); };
  input.addEventListener('input', draw); draw();
  const dlg = openDialog({ title: 'Search', returnFocus: opener, initial: '#srch-q', body: [h('p', { class: 'muted' }, 'Search pages and public design guidance. Private bids, notes, draft boards and commissioner records are excluded; real permissions are not verified.'), input, results], actions: [{ label: 'Close' }] });
}
function openMessages(opener) {
  const msgs = getMessages();   // this page's own notices: nothing from another owner, and nothing that is kept
  openDialog({ title: noticesWords(msgs.length), returnFocus: opener, size: 'large', body: msgs.length ? h('ol', { class: 'ulist' }, msgs.map((m) => h('li', null, h('span', null, h('b', null, m.title), m.body ? h('small', null, m.body) : null)))) : h('p', { class: 'muted' }, 'No notices yet. What this page tells you as you use it is listed here.'), actions: [{ label: 'Close', variant: 'pri' }] });
}

let calendarMine = true;
/** No panel is taller than what is left of the window; a longer one scrolls inside. */
const fitPanels = () => measured('panels', { '.acm, .cal-p, .sec-menu, .phone-menu': { 'max-height': roomUnder(els.bar, { below: els.bottom.offsetHeight }) } });
const calendarNode = () => CalendarPanel(LOCAL_STANDINGS, { id: me() || null, mine: calendarMine && !!me(), onView: (own) => { calendarMine = own; redrawPop('cal', calendarNode, `[data-view="${own ? 'mine' : 'league'}"]`); }, onGo: closeAfterNav });
const accountNode = () => {
  const s = live.session.current(), btn = () => openers().acct, away = (run) => () => { pop.close(false); run(btn()); };
  return AccountMenu({ franchise: mine(), signedIn: s.signedIn, commissioner: isCommissioner(), viewing: viewer().mode === 'viewing', theme: state.prefs.theme, page: onPhone() ? phonePage(viewer(), btn) : null, on: {
    leave: closeAfterNav, theme: (id) => S.setPrefs({ theme: id }), signIn: away(signIn), signOut: () => { pop.close(false); signOutHere(); }, back: () => { pop.close(true); stopLooking(); }, viewTeam: away(openFranchisePicker), report: away(reportIssue) } });
};
const signInUnknown = () => live.session.current().state === 'check_failed';
/** What a phone keeps in the account menu: what the band and the ribbon under the header say and do on a wider screen. */
function phonePage(v, btn) {
  const team = S.franchise(), looking = v.mode === 'viewing' || v.mode === 'guest', now = refresh.current(), away = (run) => () => { pop.close(false); run(btn()); };
  const visit = !looking ? null : {
    note: v.mode === 'guest' ? (signInUnknown() ? 'Your sign-in couldn’t be checked.' : 'You’re not signed in.') + ' This page shows what the whole league can see.' : 'This isn’t your team. Yours is ' + mine().name + '.',
    choose: away(openFranchisePicker), stop: () => { pop.close(true); stopLooking(); }, stopWords: v.mode === 'guest' ? 'Stop viewing' : 'Back to my team',
    hidden: 'Private to ' + team.name + '’s owner, so never shown here: ' + PRIVATE_TO_OWNER.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join('; ') + '. This page has only what the whole league can see.',
    tools: v.mode === 'viewing' ? TeamTools({ franchise: team, opened: closeAfterNav }) : null };
  const canRefresh = now && now.state !== 'not_connected' && now.state !== 'loading';
  return { visit, unknown: signInUnknown(),
    refresh: !canRefresh ? null : { note: now.updating ? 'Updating…' : now.state === 'stale' || now.state === 'failed' ? 'The latest try didn’t load' : null, run: () => { pop.close(true); refresh.run({ force: true }); } },
    about: window.__UPS_BUILD__?.tier === 'hosted-snapshot-candidate' ? 'Private test' : null,
    artwork: window.__UPS_BUILD__?.artwork === 'review',
    editHome: current.id === 'home' && v.mode !== 'out' ? away(editHome) : null };
}
/** Whose team the header of a phone names, and whose it is. null on a wider screen, where the band under the header says it. */
function compactFor(v) {
  if (!onPhone()) return null;
  // a check that failed doesn't know whether anyone is signed in, so it isn't said
  const unknown = signInUnknown();
  if (v.mode === 'out') return { franchise: null, name: 'Choose a team', note: v.checking ? 'Checking sign-in…' : unknown ? 'Sign-in not checked' : 'Not signed in' };
  const franchise = v.mode === 'own' ? mine() : S.franchise();
  return { franchise, name: franchise.name, note: v.mode === 'own' ? 'Your team' : v.mode === 'guest' ? (unknown ? 'Visiting · sign-in not checked' : 'Visiting · not signed in') : 'Visiting · read-only' };
}
/** Draws an open panel again where it stands, with the keyboard still on the same control. */
function redrawPop(key, make, to = null) {
  if (!pop.isOpen(key)) return; const node = pop.current.node, at = node.contains(document.activeElement) ? document.activeElement : null, fk = at?.dataset.fk;
  node.replaceChildren(make()); if (at) (node.querySelector(to ?? (fk ? `[data-fk="${fk}"]` : 'button, a')) ?? node.querySelector('button, a'))?.focus({ preventScroll: true });
}

const headerHandlers = {
  onCalendar: LOCAL_STANDINGS ? (btn) => { if (pop.isOpen('cal')) return pop.close(true); fitPanels(); pop.open('cal', calendarNode(), btn, { label: 'Calendar panel' }); } : null,
  onAlerts: (btn) => { if (pop.isOpen('alerts')) return pop.close(true); pop.open('alerts', alertsNode(), btn, { label: 'Alerts panel' }); },
  onMore: (btn) => {
    if (pop.isOpen('more')) return pop.close(true);
    const go = (hash) => ({ href: hash, onSelect: closeAfterNav });
    const head = btn.closest('header').classList, folded = UTILITIES.filter((u) => head.contains('is-compact') || head.contains(u.fold));
    if (!folded.length) return;
    pop.open('more', Menu({ title: 'More', items: folded.map((u) => (u.id === 'calendar' && LOCAL_STANDINGS ? { label: u.label, onSelect: () => headerHandlers.onCalendar(btn) } : { label: u.label, ...go('#/' + u.id) })) }), btn, { label: 'More menu' });
  },
  onMenu: (btn) => {
    if (pop.isOpen('menu')) return pop.close(true);
    fitPanels(); const wide = () => setTimeout(() => { if (pop.isOpen('menu') && !openers().menu?.offsetWidth) pop.close(false); if (!pop.isOpen('menu')) removeEventListener('resize', wide); }, 60);   // the header folds 30 ms after a resize
    pop.open('menu', PhoneMenu({ destinations: DESTINATIONS, current: current.screen?.destination ?? null, markers: markersNow(), utilities: UTILITIES, page: current.id, onGo: closeAfterNav, onCalendar: LOCAL_STANDINGS ? () => headerHandlers.onCalendar(btn) : null }), btn, { label: 'Menu', cls: 'is-sheet' });
    addEventListener('resize', wide);
  },
  onAccount: (btn) => {
    if (pop.isOpen('acct')) return pop.close(true);
    const f = mine();
    if (LOCAL_STANDINGS) fitPanels();
    if (LOCAL_STANDINGS) return pop.open('acct', accountNode(), btn, { label: 'Account' });
    pop.open('acct', Menu({ title: `${f.name} (simulated)`, items: [{ label: 'Change franchise', hint: 'simulated', onSelect: () => { pop.close(false); openFranchisePicker(btn); } }, { label: 'Settings', href: '#/settings', onSelect: closeAfterNav }, { label: 'My reports', href: '#/reports', onSelect: closeAfterNav }, { label: 'Commissioner rehearsal', href: '#/commissioner', onSelect: closeAfterNav }, 'sep', { label: 'Report an issue', onSelect: () => { pop.close(false); reportIssue(btn); } }, { label: 'Classic MFL', disabled: true, hint: 'not connected' }, { label: 'Sign out', disabled: true, hint: 'no sign-in in this build' }] }), btn, { label: 'Account menu' });
  },
  onSearch: (btn) => openSearch(btn), onSignIn: (btn) => signIn(btn),
  onCommissioner: () => { location.hash='#/commissioner'; },
};
function reportIssue(opener) {
  openReport({ opener, areas: AREAS, getContext: () => captureContext({ route: location.hash || '#/home', area: (current.screen && current.screen.title) || 'Home', build: state.build.id, theme: effectiveTheme(state.prefs), viewport: { w: innerWidth, h: innerHeight }, tier: LOCAL_STANDINGS?(window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate'?'Private snapshot candidate (mixed read-only and simulated)':LOCAL_STANDINGS.observedLeague?'Local MFL observation (mixed source dates and simulated)':'Local snapshot review (mixed read-only and simulated)'):TIERS[current.screen ? current.screen.tier : 'simulated'].label, viewingAs: S.franchise(), scenario: S.scenario().label }) });
}

/** What is happening now, by destination: from the league's data and dates, or the practice scene. */
function markersNow() { const v = viewer(), out = v.mode === 'out' || v.mode === 'guest'; return LOCAL_STANDINGS ? leagueMarkers(LOCAL_STANDINGS, out ? null : mine().id) : { ...S.scenario().markers }; }
/** The phone's bottom bar, drawn with the header and kept on the same control. The page shows it only where the header has no room for the destinations. */
function drawBar(markers, destinations) {
  const at = els.bottom.contains(document.activeElement) ? document.activeElement.dataset.key : null, bar = PhoneBar({ destinations, current: current.screen?.destination ?? null, markers, menuOpen: pop.isOpen('menu'), onMenu: headerHandlers.onMenu });
  els.bottom.replaceChildren(...(bar ? [bar] : [])); if (at) els.bottom.querySelector(`[data-key="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
}
const openSection = (name, link, { focus }) => { fitPanels(); pop.open(navKey(name), SectionMenu({ name, now: LOCAL_STANDINGS ? navNow(LOCAL_STANDINGS, name) : '', here: location.hash.split('/').slice(0, 3).join('/'), onGo: closeAfterNav }), link, { focus, label: `${name} menu`, cls: 'is-nav' }); };
function renderChrome() {
  const sc = S.scenario();
  const v = viewer(), out = v.mode === 'out' || v.mode === 'guest', markers = markersNow();
  // signed out on the connected site with no team chosen, the header is the approved short one; a copy nobody can sign in to keeps its pages in reach
  const compact = compactFor(v);
  renderHeader(els.bar, { compact, out: out ? { checking: v.checking } : null, destinations: v.mode === 'out' && live.connected ? [] : DESTINATIONS, current: current.screen ? current.screen.destination : 'Home', page: current.id, markers, utilities: UTILITIES, franchise: mine(), alerts: LOCAL_STANDINGS?leagueCount(alertsFor(LOCAL_STANDINGS,mine().id)):S.alertsHeader(), commissioner: LOCAL_STANDINGS?(isCommissioner()?{n:itemsNow().length,here:current.id==='commissioner'}:null):current.id==='commissioner'&&commissionerActive(S.franchise().id)?{n:commissionerItems(S.franchise().id).length,simulated:true}:null, handlers: headerHandlers,
    alertsOpen: pop.isOpen('alerts'), moreOpen: pop.isOpen('more'), acctOpen: pop.isOpen('acct'), calendarOpen: pop.isOpen('cal'), bar: true });
  drawBar(markers, v.mode === 'out' && live.connected ? [] : DESTINATIONS);
  // on a phone the header's own button says whose team this is and holds what the band holds; the signed-out line naming an unchosen team stays
  const asked = live.connected && asksWhose(v, location.hash) ? null : bandFor(v, current.id), band = compact && asked !== 'out' ? null : asked, had = bandHost.contains(document.activeElement) ? document.activeElement.dataset.key : null, open = [...bandHost.querySelectorAll('details')].map((d) => d.open), cm = current.id === 'commissioner' ? CommissionerBand({ name: mine()?.name ?? 'the commissioner' }) : null;
  bandHost.replaceChildren(...(cm ? [cm] : []), ...(band ? [ViewingBand({ kind: band, franchise: S.franchise(), mine: v.me ? mine()?.name ?? '' : '', hidden: PRIVATE_TO_OWNER, tools: cm || band !== 'viewing' ? null : TeamTools({ franchise: S.franchise() }), onChoose: openFranchisePicker, onSignIn: v.me ? null : signIn, onStop: band === 'out' ? null : stopLooking })] : []));
  [...bandHost.querySelectorAll('details')].forEach((d, i) => { if (open[i] && open.length === bandHost.querySelectorAll('details').length) d.open = true; });
  if (had) (bandHost.querySelector(`[data-key="${had}"]`) || els.main).focus({ preventScroll: true });
  els.footer.replaceChildren(Footer({ build: state.build, messageCount: getMessages().length, onMessages: openMessages, onReport: reportIssue }));
}
// the league's own dates and MFL's trade lock, read again as the pages are, so no page rests on the day this copy was made
const dates = createLiveCalendar({ read: live.connected ? (season) => live.session.phone.read('/api/league-events', { season, from: 'all', limit: 50 }).then((r) => (r?.status === 200 ? r.body : null)) : null,
  onNew: () => { setLeague(dates.on(LOCAL_STANDINGS)); if (current.screen) whenDialogsClose(render); } });
// UPS Center as published now: the list and any issue newer than this copy, through this site's own server (data/center_now.js)
const fromCenter = async (path, fields) => { const r = await live.session.phone.read(path, fields); return r?.status === 200 ? r.body : [400, 403, 404].includes(r?.status) ? { ok: false } : null; };
const asOwner = () => ({ MFL_USER_ID: live.session.phone.U.submit.token() }), centerKept = ownThings(store);
const center = createLiveCenter({ built: BUILT_LEAGUE?.center ?? null, keep: { get: () => centerKept.get('upsCenter'), set: (v) => centerKept.set('upsCenter', v) },
  ask: live.connected ? { list: () => fromCenter('/center/issues'), issue: (id) => fromCenter('/center/issue', { id, ...asOwner() }), picture: () => fromCenter('/center/picture', asOwner()) } : null,
  onNew: () => { setLeague(center.on(LOCAL_STANDINGS)); if (current.screen) whenDialogsClose(render); } });
onWhose(() => center.ask());
const refresh = createRefresh({ live, put: (next) => { setLeague(center.on(dates.on(next))); dates.ask(next.season); center.ask(); }, onChange: () => { askLeague(live.session.current().fid, 'nextSeason', {}, redrawSoon); askTagLimits(redrawSoon); if (!current.screen) return; if (document.querySelector('.udlg-layer')) drawRibbon(); whenDialogsClose(render); } });
/** Signed out, a page about one team starts by asking whose. */
function WhoseTeam(title) {
  const see = (f) => { S.setFranchise(f.id); releaseAnnouncement('viewing-as'); announce('viewing-as', `Now looking at ${f.name}.`); $('#ups-h1')?.focus({ preventScroll: true }); };
  return Page(h('h1', { id: 'ups-h1', tabindex: '-1' }, title), h('section', { class: 'whose', 'aria-labelledby': 'whose-h' }, h('h2', { id: 'whose-h' }, 'Which team would you like to see?'), h('p', { class: 'muted' }, 'This page is about one team, and nobody is signed in. You can look at any team as the whole league can see it.'),
    h('ul', { class: 'whose-list' }, SIM_FRANCHISES.map((f) => h('li', null, h('button', { type: 'button', class: 'ubtn', dataset: { fk: `whose-${f.id}` }, on: { click: () => see(f) } }, Identity({ franchise: f, slot: 'tableCell' }), h('span', null, f.name))))),
    h('p', null, Button({ label: 'Sign in to see your own team', variant: 'pri', onClick: (e) => signIn(e.currentTarget) }))));
}
function drawRibbon() { els.ribbon.replaceChildren(Ribbon({ tier: current.screen.tier, now: refresh.current(), onRefresh: () => refresh.run({ force: true }), line: onPhone() })); }
// crossing the phone width (a phone turned sideways) redraws what is drawn differently there: the bar, the line under it and Home. Never a page with a form on it
phoneMedia.addEventListener('change', () => {
  if (!LOCAL_STANDINGS || !current.screen) return;
  pop.close(false); renderChrome(); drawRibbon();
  if (current.id === 'home') whenDialogsClose(render);
});
const focusKey = (el) => (el && (el.id || (el.dataset && (el.dataset.fk || el.dataset.key)))) || null;
function renderScreen() {
  const active = document.activeElement && els.main.contains(document.activeElement) ? document.activeElement : null;
  const key = focusKey(active);
  const sy = scrollY;
  const s = current.screen;
  requireTier(s.tier, `screen "${s.id}"`);
  drawRibbon();
  let page;
  const asks = live.connected && asksWhose(viewer(), location.hash);
  try { page = asks ? WhoseTeam(s.title) : s.render({ state, actions, franchise: S.franchise(), scenario: S.scenario(), alertsView: S.alertsView(), viewer: viewer() }); }
  catch (e) {   // one page that can't be drawn never takes the rest of the site, or the live connection, with it
    setTimeout(() => { throw e; });
    page = Page(h('h1', { id: 'ups-h1', tabindex: '-1' }, s.title), StatePanel({ kind: 'error', title: 'This page didn’t open.', body: 'The other pages still work. Try again, and report it if it keeps happening.', action: Button({ label: 'Try again', onClick: () => render() }) }));
  }
  if (LOCAL_STANDINGS && !asks) { addSeasonLine(page, LOCAL_STANDINGS, location.hash); addPageAux(page, { hash: location.hash, commissioner: isCommissioner() }); }
  const opened = [...els.main.querySelectorAll('details[open][data-more]')].map((n) => n.dataset.more);   // what the reader opened stays open when new data draws the page again
  els.main.replaceChildren(page); markSlides(els.main);
  for (const n of els.main.querySelectorAll('details[data-more]')) if (opened.includes(n.dataset.more)) n.open = true;
  if (active) {
    const t = key && els.main.querySelector(`[id="${CSS.escape(key)}"], [data-fk="${CSS.escape(key)}"]`);
    if (t) t.focus({ preventScroll: true });
    else { const h1 = $('#ups-h1'); if (h1) h1.focus({ preventScroll: true }); }   // the control is gone (for example a dismissed update): never drop focus to the page body
  }
  keepScrolls(els.main); scrollTo(0, sy);
}
function render() {
  renderChrome(); renderScreen();
  if (pop.current) { const key = pop.current.key, o = openers()[key] ?? (key.startsWith('nav:') ? $(`[data-key="d:${CSS.escape(key.slice(4))}"]`, els.bar) : null); if (o) { pop.current.opener = o; o.setAttribute('aria-expanded', 'true'); } }   // the header was rebuilt: re-point the open panel at the new button
  if (pop.isOpen('alerts')) { const cur = pop.current; const body = alertsNode(), within = cur.node.contains(document.activeElement); cur.node.replaceChildren(body); if (within) body.querySelector('button, a')?.focus({ preventScroll: true }); }
  redrawPop('cal', calendarNode); redrawPop('acct', accountNode);
  const m = $('#ups-messages'); if (m) m.textContent = noticesWords(getMessages().length);
}

/** Gives each step of the browser's history a name, so Back returns to a page as it was left (core/view_state.js). -> whether the reader has been here before. */
let entries = 0;
function arrive() {
  const isNew = !history.state?.upsEntry; if (isNew) history.replaceState({ ...history.state, upsEntry: `e${++entries}-${performance.timeOrigin}` }, '');
  return enterStep(history.state.upsEntry, els.main, isNew);
}

function onRoute(screen, id) {
  leaveWindows(true);   // first, so no window from the page being left is over the next one, and the keyboard goes on to that page's title
  if (namesFor) askOwnerNames();   // only when the last try got no answer
  const back = arrive();
  if (LOCAL_STANDINGS && id === 'commissioner') screen = isCommissioner() ? { ...screen, title: 'Commissioner' } : notFound;   // for anyone else the address is like any that doesn't exist
  const first = !current.screen, sameScreen = !first && current.id === id;
  if(id!=='commissioner')stopCommissioner();
  current = { screen, id };
  pop && pop.close(false);
  document.title = LOCAL_STANDINGS ? `${screen.title} · UPS` : `${screen.title} · UPS Desktop 2.0 test site`;
  render();
  recordEvent('screen', screen.title);
  releaseAnnouncement('route');
  announce('route', `${screen.title} page`);
  if (sameScreen) { const tab = els.main.querySelector(':is(.kit-tabs,[data-rail]) [aria-current="page"]'); if (tab) { tab.focus({ preventScroll: true }); if (back) return returnTo(els.main); if (tab.getBoundingClientRect().top < 0) scrollTo(0, 0);   // opened from far down another list: start at its top
    return startHere(); } }
  if (!first) { if (!back) scrollTo(0, 0); const h1 = $('#ups-h1'); if (h1) h1.focus({ preventScroll: true }); }
  if (back) returnTo(els.main); else startHere();
  welcome();
}
/** The first visit's welcome: on an owner's own Home, once it is known who they are and no other window is open. */
function welcome() {
  if (!LOCAL_STANDINGS || !live.connected || current.id !== 'home' || viewer().mode !== 'own' || !welcomeDue()) return;
  const v = alertsFor(LOCAL_STANDINGS, me()), n = v?.required.length; openWelcome({ today: n ? `${plural(n, 'action')} required` : v && !v.failed.length ? 'no actions required' : null });   // a check that couldn't run is never told as clear
}

let lastSummary = null;
S.subscribe(() => {
  leaveWindows(); render();
  setTimeout(welcome);
  const v = S.alertsView();
  if (!LOCAL_STANDINGS && v && v.summary !== lastSummary + '') {
    const k = `alerts:${S.scenario().id}:${v.summary}:${v.required.length}`;
    const hc = headerCount(v);
    announce(k, hc.label.replace(/^Alerts, /, 'Alerts: '));
    lastSummary = v.summary;
  }
});

/** Redraws once no window is open and nobody is typing on the page. */
let redrawing = false;
function redrawSoon() {
  if (redrawing) return; redrawing = true;
  const go = () => { if (els.main.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return document.activeElement.addEventListener('blur', () => setTimeout(go), { once: true }); return whenDialogsClose(() => { redrawing = false; if (current.screen) render(); }); };
  setTimeout(go);
}
const LOOK_AGAIN = 5 * 60000;
function startSaving(client) {
  keepApart(true);
  const season = Number(LIVE_CONFIG.season), account = createAccount({ client, alerts: ALERTS_SAVED_ENABLED, store, who: () => whose() || '', seasons: [String(season), String(season + 1)], heard: (body) => toast({ title: 'Your saved work', body, kind: 'info' }), redraw: (what) => { if (what === 'settings') S.reloadPersonal(); redrawSoon(); } });
  useAccount(account); let seen = 0; const look = () => { seen = Date.now(); account.look(); };
  onWhose(() => { S.reloadPersonal(); seen = Date.now(); account.person(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && whose() && Date.now() - seen > LOOK_AGAIN) look(); });
}

let namesFor = '';
/** The names belong to one sign-in: another person, or nobody known, and they go before anything else is drawn. */
function followSignIn(s) { const now = s.signedIn ? s.fid : ''; if (now !== namesFor) { namesFor = now; if (forgetOwnerNames() && current.screen) render(); } if (now) askOwnerNames(); }
async function start() {
  applyPrefs(state.prefs);
  mountAnnouncer(); installToastHost(); installEventRecorder(); resetMessages();
  pop = createPopovers(els.header);
  onMessages((n) => { const m = $('#ups-messages'); if (m) { m.textContent = noticesWords(n); m.hidden = !n; } });
  onWhose(() => leaveWindows()); addEventListener('pageshow', (e) => { if (e.persisted) leaveWindows(true); });   // another person here, or a page the browser kept whole and shows again on Back
  onWhose(resetMessages);   // one person's notices are never left for the next
  { // the build stamp arrives as a script file (build-info.js), never through the network API: the content policy forbids any request
    const b = window.__UPS_BUILD__;
    if (b) state.build = { id: String(b.buildId || 'dev'), short: String(b.buildId || 'dev'), dateLabel: String(b.builtDate || '').slice(0, 10) || 'dev build', commit: b.commit || null, builtAt: b.builtAt || null, digest: b.digest || null };
  }
  loadIdentityManifest();
  followWindow(els.bar, () => els.bottom.offsetHeight); installFolding(els.bar); installSectionMenus({ host: els.header, pop, show: openSection });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !document.querySelector('.udlg-layer')) { e.preventDefault(); openSearch(openers().search); }
  });
  // The skip link must not change the hash (the hash is the route): move focus to the main region instead.
  document.querySelector('.uskip').addEventListener('click', (e) => { e.preventDefault(); els.main.focus(); });
  // after a send: let a read that began before it finish, then read again
  setLive(live, async () => { if (refresh.current().updating || refresh.current().state === 'loading') await refresh.run(); return refresh.run({ force: true }); });
  // an owner's own things on their own account as well as in this browser. With the switch off none of this exists and the browser keeps each owner's apart by itself (core/whose.js)
  if (SAVED_ITEMS_ENABLED && live.saved) startSaving(live.saved);
  useCommissioner(live.commissioner ?? null); if (live.commissioner) useReview(() => live.session.phone.read('/commissioner/contract-history', { MFL_USER_ID: live.session.phone.U.submit.token() })); if (live.commissioner) useDates((season) => live.session.phone.read('/api/league-events', { season, from: 'all', limit: 50 }).then((r) => (r?.status === 200 ? r.body : null)));
  // owners' names, for a signed-in league member only: asked for after sign-in, kept in memory, gone at once with the sign-in
  useOwnerNames(live.connected ? () => live.session.phone.read('/league/owner-names', { MFL_USER_ID: live.session.phone.U.submit.token() }) : null, redrawSoon);
  live.session.subscribe(followSignIn);
  watchPage(els.main);
  const again = startRouter(onRoute);
  onCommissioner(() => { pop.close(false); if (location.hash.startsWith('#/commissioner')) again(); else if (current.screen) renderChrome(); });
  onCutChange((asked) => { if (current.screen && location.hash === asked) redrawSoon(); });   // cuts closed or reopened while the page was open
  if (live.connected) {
    let was = '';
    live.session.subscribe((s) => { if (s.signedIn && was !== s.fid) { was = s.fid; askLeague(s.fid, 'nextSeason', {}, redrawSoon); const back = store.get('returnTo'); store.remove('returnTo'); S.stopLooking(s.fid); announce('signed-in', sessionLine(s)); if (typeof back?.route === 'string' && /^#\/[a-z0-9/-]+$/.test(back.route) && Date.now() - back.at < 60 * 60000 && /^#?\/?(?:home)?$/.test(location.hash)) location.hash = back.route; } else if (!s.signedIn) was = ''; if (s.state === 'ended' || s.state === 'check_failed') toast(s.state === 'ended' ? { title: 'Not signed in', body: s.why, kind: 'warn' } : { title: 'Couldn’t check your sign-in', body: 'You may still be signed in. Try again in a few minutes.', kind: 'warn' }); });
    let here = '';   // signed out: the page is drawn again at once, so nothing that was theirs stays on the screen
    live.session.subscribe((s) => { if (s.signedIn) here = s.fid; else if (here && s.state !== 'checking') { here = ''; pop.close(false); S.stopLooking(); } else if (current.screen && viewer().mode === 'out') { renderChrome(); if (current.id === 'home') renderScreen(); } });
    live.session.check();
    refresh.run(); center.ask();
  }
  // Snapshot mode has no alert checks. A delayed simulation notification would
  // also rebuild the screen and discard in-progress read-only filters.
  if (!LOCAL_STANDINGS) S.settleAlerts();
  window.__upsReady = true;
}
start();

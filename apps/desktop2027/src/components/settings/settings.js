// Settings with league data (settings boards 6 and 7, utilities boards 8 and 19; R11, R12 T2 and T5, UV1-Q3): six sections in a rail, each with its own address.
// What isn't connected says so where the choice is made. Nothing here sends anything, and no choice changes what a person must do.
import { h } from '../../lib/dom.js';
import { LEAGUE as LOCAL_STANDINGS } from '../../data/league_now.js';
import { store } from '../../core/store.js';
import { whose, holdsOld } from '../../core/whose.js';
import { THEMES, POS_STYLES, DENSITIES, DEFAULT_PREFS, effectiveTheme } from '../../core/prefs.js';
import { SIM_FRANCHISES, franchiseById } from '../../data/sim_franchises.js';
import { LEAGUE_LINKS } from '../../data/league_links.js';
import { alertChoices } from '../../data/alert_choices.js';
import { savedViewList, nameTrouble, changeView, NAME_MOST } from '../../data/saved_views.js';
import { plural } from '../../format/index.js';
import { icon } from '../icons.js';
import { Card } from '../card/card.js';
import { Segmented, Button } from '../controls/controls.js';
import { DataTable } from '../table/table.js';
import { openDialog } from '../dialog/dialog.js';
import { toast } from '../toast/toast.js';
import { PageHead, sectionFrom, sectionHref, sectionSlug } from '../kit/kit.js';
import { AccountCard, savedAccount } from '../kit/saved.js';
import { session, askSignIn, connected } from '../kit/act.js';
import { NotConnected } from '../rules/help_more.js';
import { ALERT_KINDS, TeamDetails } from '../rules/help_more.js';
import { Note } from '../../screens/shared.js';

const AREA = 'settings';
export const SETTINGS_SECTIONS = Object.freeze(['Account', 'Notifications', 'Appearance and accessibility', 'Saved views', 'Privacy and data', 'Access history']);
const STORED = [[/^prefs(\.by\.|$)/, 'Appearance choices'], [/^upsCenter\.by\./, 'The last UPS Center issues read'], [/^alertChoices(\.by\.|$)/, 'Notification choices'], [/^ruleProposal(\.by\.|$)/, 'A rule change you’re writing'], [/^home(\.by\.|$)/, 'Home layout'], [/^account\./, 'What was last saved to an account'], [/^watchlist\./, 'Watchlist'], [/^statsViews\./, 'Saved Statistics views'], [/^draftlist\./, 'Your own prospect list'], [/^market\.trades\./, 'Trade drafts'], [/^office\.sets?\./, 'Column sets you named'], [/^viewingAs$/, 'The team you’re viewing'], [/^plans?\./, 'Saved scenarios and versions'], [/^draftboard\./, 'Your draft board and list'], [/^mocks\./, 'Practice drafts'], [/^draftpick\./, 'A draft pick you started'], [/^auctionplan\./, 'Auction target prices and notes'], [/report|queue|draft/i, 'Reports you’ve saved or started']];
/** What this browser keeps, in plain words. Anything unnamed is counted, never hidden. */
export function storedNames(keys) {
  const names = keys.map((k) => (STORED.find(([re]) => re.test(k)) || [])[1]), other = names.filter((n) => !n).length;
  return [...new Set(names.filter(Boolean)), ...(other ? [plural(other, 'other setting')] : [])];
}
const muted = (...x) => h('p', { class: 'muted cap' }, x);
const title = (text, note = null) => h('div', { class: 'sx-set-h' }, h('h2', { id: 'set-h', tabindex: '-1' }, text), note ? h('span', { class: 'muted cap' }, note) : null);
const row = (name, note, control, id = null) => h('div', { class: 'sx-set-row', id }, h('div', null, h('h3', null, name), note ? h('p', { class: 'muted cap' }, note) : null), h('div', { class: 'sx-set-c' }, control));
const aside = (...boxes) => h('aside', { class: 'sx-set-side', 'aria-label': 'About these settings' }, boxes.map(([t, ...body]) => h('section', null, h('h3', null, t), body.map((x) => (typeof x === 'string' ? h('p', null, x) : x)))));
/** A real switch that says On or Off in words. */
function Switch({ id, label, on, onChange, disabled = false, onWord = 'On' }) {
  return h('button', { type: 'button', class: 'sx-switch', role: 'switch', 'aria-checked': String(on), 'aria-label': label, disabled, 'data-fk': 'set-' + id, on: { click: () => onChange(!on) } }, h('span', { class: 'hswitch-i', 'aria-hidden': 'true' }), h('span', { 'aria-hidden': 'true' }, on ? onWord : 'Off'));
}

// ---------- Account ----------
function Account({ state, actions }) {
  const s = session(), mine = franchiseById(whose() || '') ?? null;
  const team = h('select', { id: 'set-fr', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setFranchise(e.target.value) } }, SIM_FRANCHISES.map((f) => h('option', { value: f.id }, f.name))); team.value = state.franchiseId;
  return [title('Account'), row(s.signedIn ? `Signed in as ${mine?.name ?? 'your team'}` : connected() ? 'You’re not signed in' : 'Sign-in isn’t available here', 'You sign in with your MFL username and password. UPS passes the password to MFL once and never keeps it.', !s.signedIn && connected() ? Button({ label: 'Sign in with MFL', variant: 'pri', onClick: (e) => askSignIn(e.currentTarget) }) : null, 'set-signed'),
    LOCAL_STANDINGS && savedAccount() ? null : row('What you choose here', 'Kept in this browser only. It doesn’t follow you to another device.', null),
    AccountCard(), TeamDetails(),
    Card({ id: 'set-team', title: 'View as another team', children: [h('label', { class: 'fo-field', for: 'set-fr' }, 'Team', team), Note('See the site the way another team would. This isn’t a sign-in, and it can’t change anything in the league.')] })];
}

// ---------- Notifications (board 6). Nothing here is connected, so the first line says so. ----------
const DISCORD = Object.freeze({ required: ['Lineup reminder before kickoff', 'As today'], transactions: ['League posts in #transactions', 'As today'], draft: ['On-the-clock message', 'As today'], auction: ['Auction messages', 'As today'], news: ['Not offered on Discord', null], league: ['League channels', 'As today'], editorial: ['#ups-wire', 'As today'] });
/** Board 6's own words for each kind. */
const ABOUT = Object.freeze({ transactions: 'Your bids, adds, trades and contract results', draft: 'On the clock, picks made, your queue', auction: 'Outbid, won, nomination windows. Optional updates, never counted in Alerts', news: 'Injury designations; score changes labeled Official scoring correction, MFL score updated, MFL score added or UPS data correction', league: 'League-wide trades, posted rulings, calendar changes', editorial: 'New UPS Center issues' });
const Later = () => h('span', { class: 'state not-verified' }, 'Later');
function Notifications({ actions }) {
  const kept = alertChoices(store), saved = kept.get(), rows = [['required', 'Required actions', 'Deadlines, lineups short of legal, mandatory nominations'], ...ALERT_KINDS.map(([key, label, note]) => [key, key === 'editorial' ? 'Editorial publications' : label, ABOUT[key] ?? note])];
  const site = ([key, label]) => { if (key === 'required') return [h('span', { class: 'state not-verified' }, 'Always in Alerts'), muted('Can’t be turned off. Turning off a notice never hides an obligation.')]; const on = saved[key] !== false; return [Switch({ id: 'n-' + key, label: `${label} on this site`, on, onWord: 'Immediate', onChange: (v) => { kept.set(key, v); actions.refresh(); } }), key === 'news' ? h('small', { class: 'sx-set-note' }, 'Your roster and watchlist only') : null]; };
  return [title('Notifications', 'On this site and on Discord. Each kind is set separately.'),
    NotConnected((whose() === '' ? 'You aren’t signed in, so your choices last only until you close this page or sign in.' : 'Your choices are kept in this browser.') + ' They don’t change any alert yet, here or on Discord.'),
    h('div', { id: 'set-alerts' }, DataTable({ caption: 'Notification choices by kind', tableClass: 'dt-text sx-notices', rows: rows.map((r) => ({ id: r[0], r })), columns: [
      { key: 'kind', label: 'Category', id0: true, render: ({ r }) => [h('b', null, r[1]), h('small', { class: 'sx-set-note' }, r[2])] },
      { key: 'site', label: 'On this site', render: ({ r }) => site(r) },
      { key: 'discord', label: 'Discord direct message', render: ({ r }) => { const [what, how] = DISCORD[r[0]]; return [what, how ? h('small', { class: 'sx-set-note' }, how) : null]; } },
      { key: 'digest', label: 'Digest', render: Later }] })),
    muted('Discord messages keep working as they do today. They can’t be changed here yet.'), muted('The plan is one event, one notice: never both a site notice and a Discord message for the same thing unless you choose both.')];
}
const aboutNotifications = () => aside(['What notices say', 'Facts only: what happened, the deadline and where to act. Never a recommendation.'], ['Privacy', 'No notice contains another owner’s private information: no bids, maximums, watchlists or notes.'],
  ['Alerts are separate', 'Alerts always shows every required action first, whatever you choose here. Optional updates follow below a divider.']);

// ---------- Appearance and accessibility (board 7) ----------
const LINES = ['is-text', 'is-link', 'is-good', 'is-warn'];
function ThemeCards({ state, actions }) {
  const list = THEMES.filter((t) => t.id !== 'match'), now = state.prefs.theme, shown = effectiveTheme(state.prefs), pick = (id) => actions.setPrefs({ theme: id });
  const move = (e, i) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const to = list[(i + step + list.length) % list.length].id; pick(to); document.querySelector(`[data-fk="set-theme-${to}"]`)?.focus(); };
  return h('div', { class: 'sx-themes', role: 'radiogroup', 'aria-label': 'Theme' }, list.map((t, i) => h('button', { type: 'button', role: 'radio', class: 'sx-theme', 'aria-checked': String(now === t.id), tabindex: (now === 'match' ? i === 0 : now === t.id) ? '0' : '-1', 'data-fk': 'set-theme-' + t.id, on: { click: () => pick(t.id), keydown: (e) => move(e, i) } },
    h('span', { class: 'sx-theme-pic ups-theme-' + t.id, 'aria-hidden': 'true' }, LINES.map((c) => h('span', { class: c }))), h('span', { class: 'sx-theme-n' }, h('b', null, t.label), h('small', null, now === t.id ? 'Selected' : now === 'match' && shown === t.id ? 'Your device' : '')))));
}
function Appearance({ state, actions }) {
  const p = state.prefs, set = (k) => (v) => actions.setPrefs({ [k]: v }), seg = (k, label, list) => Segmented({ name: k, label, options: list, value: p[k], onChange: set(k) });
  return [title('Appearance and accessibility'), h('h3', { class: 'sx-set-sub' }, 'Theme ', h('span', { class: 'muted cap' }, 'Three themes')), ThemeCards({ state, actions }),
    row('Match my device', 'The default. Uses Light or Dark to match your device; it isn’t a fourth theme. Choosing a theme above turns it off.', Switch({ id: 'match', label: 'Match my device', on: p.theme === 'match', onChange: (on) => actions.setPrefs({ theme: on ? 'match' : effectiveTheme(p) }) }), 'set-appearance'),
    row('Position colors', 'Vibrant or Plain, in any theme.', seg('pos', 'Position colors', POS_STYLES)), row('Density', 'Compact fits more rows in tables.', seg('density', 'Density', DENSITIES)),
    row('Larger text', 'Raises text size across the site.', Switch({ id: 'text', label: 'Larger text', on: p.text === 'larger', onChange: (on) => actions.setPrefs({ text: on ? 'larger' : 'standard' }) })),
    row('Reduce motion', 'Turns off animation, live scores and pick announcements included. Off follows your device.', Switch({ id: 'motion', label: 'Reduce motion', on: p.motion === 'reduced', onChange: (on) => actions.setPrefs({ motion: on ? 'reduced' : 'system' }) })),
    h('h3', { class: 'sx-set-sub' }, 'Saved views'), SavedList({ state, actions }),
    h('div', { class: 'sx-set-reset' }, Button({ label: 'Reset to default', id: 'set-reset', onClick: () => { actions.setPrefs({ ...DEFAULT_PREFS }); toast({ title: 'Appearance is back to default', body: 'Saved views were kept.', kind: 'ok' }); } }), muted('Restores Match my device, Vibrant, Comfortable, standard text and motion. Saved views are kept.'))];
}
const aboutAppearance = () => aside(['Remembered', (savedAccount() ? 'Kept in this browser, and on your account when you save there,' : 'Kept in this browser') + ' from one season to the next. Nothing resets when the season changes.' + (savedAccount() ? '' : ' Keeping your devices in step comes later.')],
  ['Also in the account menu', 'The theme switch is one click from any page.'], ['Franchise colors', 'Your franchise colors and artwork appear inside each theme. They never add a theme.']);

// ---------- Saved views (board 7) ----------
const TAKEN = Object.freeze({ statistics: [], roster: ['Overview', 'Roster Overview', 'Matchups & Projections', 'Upcoming Schedule', 'Contracts & Cuts', 'Performance', 'Next Season', 'Usual', 'Contracts', 'Off-season'], league: ['Usual', 'Contracts', 'Performance', 'Efficiency', 'Off-season'] });
function rename(id, view, opener, again) {
  const field = h('input', { id: 'set-view-name', class: 'field', type: 'text', maxlength: String(NAME_MOST[view.from]), autocomplete: 'off', value: view.name }), said = h('p', { role: 'status', class: 'muted cap' });
  openDialog({ title: 'Rename this view', returnFocus: opener, initial: '#set-view-name', body: [h('label', { class: 'fo-field', for: 'set-view-name' }, 'Name', field), said],
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Rename', variant: 'pri', keepOpen: true, onClick: (api) => { const why = nameTrouble(id, view, field.value, TAKEN[view.from]); if (why) { said.textContent = why; field.focus(); return; } changeView(id, view, field.value); api.close('done'); again(); } }] });
}
const remove = (id, view, opener, again) => openDialog({ title: `Delete “${view.name}”?`, returnFocus: opener, body: h('p', null, `This removes the view from ${view.page}. The players and numbers in it aren’t changed.`), actions: [{ label: 'Keep it', reason: 'cancel' }, { label: 'Delete', variant: 'pri', onClick: () => { changeView(id, view, null); again(); } }] });
function SavedViews({ state, actions }) {
  return [title('Saved views', 'Tables you have named'), SavedList({ state, actions })];
}
function SavedList({ state, actions }) {
  const id = whose() || state.franchiseId, list = savedViewList(id), again = () => { actions.refresh(); document.getElementById('set-h')?.focus(); };
  return whose() === '' ? Note('Sign in to see the views you saved.') : !list.length ? h('p', { id: 'set-views' }, 'You haven’t saved a view yet. In ', h('a', { class: 'ulink', href: sectionHref('statistics', 'Player stats') }, 'Statistics'), ' choose Saved views; in ', h('a', { class: 'ulink', href: sectionHref('front-office', 'Roster') }, 'Front Office'), ' choose Change columns.')
    : h('div', { id: 'set-views' }, DataTable({ caption: 'Your saved views', tableClass: 'dt-text', rows: list.map((v, i) => ({ id: String(i), v })), columns: [{ key: 'name', label: 'View', id0: true, render: ({ v }) => h('b', null, v.name) }, { key: 'page', label: 'Page', render: ({ v }) => v.page },
      { key: 'do', label: 'Change', render: ({ v }) => h('div', { class: 'sx-set-do' }, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Rename ${v.name}`, on: { click: (e) => rename(id, v, e.currentTarget, again) } }, 'Rename'), h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Delete ${v.name}`, on: { click: (e) => remove(id, v, e.currentTarget, again) } }, 'Delete')) }] }));
}

// ---------- Privacy and data (utilities board 8) ----------
const No = (text = 'Not available yet') => h('span', { class: 'state not-verified' }, text);
function Privacy({ actions }) {
  const names = storedNames(actions.localKeys()), ul = (...x) => h('ul', { class: 'ut-lines' }, x.map((t) => h('li', null, t)));
  return [title('Privacy and data'), h('h3', { class: 'sx-set-sub' }, 'What UPS measures'), Note('This site doesn’t count anything yet. When counting is approved, this is the plan.'),
    h('div', { class: 'sx-two' }, h('div', null, h('h4', null, 'Would be counted'), ul('How many times each page and feature is opened, per day.', 'How many steps of a task are finished, per day.', 'Page views and unique visitors, as two separate numbers.')),
      h('div', null, h('h4', null, 'Never recorded'), ul('Your browsing history or the order of pages you open.', 'Your franchise, device or session.', 'Your private activity: watchlist, plans, bids, notes, draft board.'))),
    muted('Only the commissioner would see the totals, and they would never be published. How unique visitors could be counted without identifying anyone isn’t decided.'),
    h('h3', { class: 'sx-set-sub' }, 'Calendar feeds'), row('League calendar feed', 'Every league date, for Apple, Google or Outlook.', No()), row('My calendar feed', 'Only your own deadlines and obligations.', No()),
    h('h3', { class: 'sx-set-sub' }, 'The commissioner and your data'),
    row('When the commissioner views your franchise', 'They see what your league pages show. The site is designed never to show them your watchlist, plans, auction maximums, notes, draft board, mock drafts or pending blind bids, not even how many. Published results stay visible to everyone.', null),
    row('Access history', 'Designed to list each time the commissioner views your franchise or changes something on it.', h('a', { class: 'ubtn sm', href: sectionHref(AREA, 'Access history') }, 'Open')), row('Discord connection', 'Discord messages work as they do today. This site isn’t connected to them.', No('Not connected')),
    Card({ id: 'set-local', title: 'Kept in this browser', children: [names.length ? h('ul', { class: 'ulist' }, names.map((n) => h('li', null, h('span', null, n)))) : Note('Nothing yet.'), whose() ? Note('Only your own things and this browser’s own choices are listed. Another owner’s stay hidden.') : whose() === '' ? Note('Sign in to see what you keep here.') : null,
      holdsOld(store) ? Note('Some lists saved here earlier don’t say who made them, so they aren’t shown to anyone. They weren’t deleted.') : null, Note(savedAccount() ? 'What you save to your account is also there on your other devices.' : 'Clearing the browser removes these, and they don’t follow you to another device.'), Button({ label: 'Clear everything kept here', onClick: (e) => actions.clearAllLocal(e) })] }),
    row('Reports', 'Report an issue saves your note in this browser. Nothing is sent until you copy or export it yourself.', h('a', { class: 'ubtn sm', href: '#/reports' }, 'My reports'))];
}
const aboutPrivacy = () => aside(['Plain answers', h('p', null, h('b', null, 'Is my browsing tracked? '), 'No. This site counts nothing yet.'), h('p', null, h('b', null, 'Can the commissioner read my plans or bids? '), 'The site is designed so they can’t.'), h('p', null, h('b', null, 'Who sees owner names? '), 'Names stay off this site until that is decided.'), 'These protections are designed. They haven’t been independently checked yet.'],
  ['Not shown to anyone', 'Pending and losing blind bids, trade notes and private messages. Only moves MFL has already recorded are listed.'], ['Viewing another team', 'It only changes which team the pages are about. It isn’t a sign-in and it can’t change anything in the league.'], ['About this data', h('a', { class: 'ulink', href: '#/build' }, 'Where each number comes from ', icon('arrow-right'))]);

// ---------- Access history (utilities board 19, UV1-Q3). The record itself isn't built, so there are no rows and no claim that anything is recorded. ----------
function AccessHistory() {
  const tier = (when, what, text) => h('div', null, h('small', { class: 'sx-set-note' }, when), h('h3', null, what), h('p', { class: 'muted cap' }, text));
  return [title('Access history', 'When the commissioner viewed or changed your franchise'), h('p', { class: 'ut-notice', role: 'note' }, h('b', null, 'Not built yet. '), 'Nothing is being recorded, so an empty list here doesn’t mean nobody looked.'),
    h('div', { class: 'sx-tiers' }, tier('Would not be listed', 'League-wide pages', 'Standings, rosters, transactions and results are open to the whole league, the commissioner included.'), tier('Would be listed here', 'The commissioner views your franchise', 'Read-only, with a reason. No alert and no Discord message.'),
      tier('Would be listed, and you’d be told', 'A change, or exceptional access', 'Any change to your franchise, and any exceptional access to protected information. Exceptional access would also be open to a check that doesn’t depend on the commissioner.')),
    h('div', { id: 'set-access' }, DataTable({ caption: 'Access history', tableClass: 'dt-text', rows: [{ id: 'none' }], columns: [{ key: 'when', label: 'When', id0: true, render: () => 'Not available' }, { key: 'what', label: 'What and why', render: () => 'Not available' }, { key: 'details', label: 'Details', render: () => 'The record starts once it is built and checked. Access to your private items isn’t part of the commissioner’s tools; if it is ever allowed, it needs its own review first.' }] }))];
}
const aboutAccess = () => aside(['Designed never to be shown to the commissioner', 'Your watchlist, plans, scenarios and notes, draft board and mock drafts, auction maximums and pending blind bids, including how many you have.'], ['How far this goes', 'Access history is designed, not built or checked yet. Classic MFL and MFL’s own pages would be outside it, including today’s way of switching teams on MFL.']);

const DRAW = Object.freeze({ Account: [Account, () => null], Notifications: [Notifications, aboutNotifications], 'Appearance and accessibility': [Appearance, aboutAppearance], 'Saved views': [SavedViews, () => null], 'Privacy and data': [Privacy, aboutPrivacy], 'Access history': [AccessHistory, aboutAccess] });
/** section: for an older address that named one page (#/settings-privacy). */
export function LeagueSettings(ctx, section = null) {
  const at = section ?? sectionFrom(SETTINGS_SECTIONS), [main, side] = DRAW[at], own = franchiseById(whose() || ''), about = side();
  const link = (s) => h('li', null, h('a', { href: sectionHref(AREA, s), class: s === 'Access history' ? 'is-under' : null, 'aria-current': s === at ? 'page' : null, 'data-fk': 'tab:' + sectionSlug(s) }, s));
  return h('div', { class: 'pg research-page ut-page ut-settings sx-set' }, PageHead({ title: 'Settings', stamp: own?.name ?? (LOCAL_STANDINGS && savedAccount() ? null : 'Kept in this browser only') }),
    h('div', { class: 'sx-set-grid' + (about ? '' : ' no-side') }, h('div', { class: 'sx-rail' }, h('nav', { 'aria-label': 'Settings sections', 'data-rail': '' }, h('ul', { role: 'list' }, SETTINGS_SECTIONS.map(link))),
      h('div', null, h('h2', { class: 'sx-rail-h' }, 'Elsewhere'), h('ul', { role: 'list' }, h('li', null, h('span', { class: 'sx-rail-x' }, 'Franchise appearance', h('small', { class: 'sx-set-note' }, 'Kept in Identity Studio'))), h('li', null, h('a', { href: LEAGUE_LINKS.lite.href, target: '_blank', rel: 'noopener noreferrer' }, LEAGUE_LINKS.lite.label, ' ', icon('external'), h('span', { class: 'sr-only' }, ' (opens outside Desktop 2.0)')))))),
      h('div', { class: 'sx-set-main' }, main(ctx)), about));
}

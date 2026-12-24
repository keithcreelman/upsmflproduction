// The smaller screens: planned destinations, Settings, My reports, Phase list, Build, Not found. All carry a data tier.
import { h } from '../lib/dom.js';
import { LEAGUE as LOCAL_STANDINGS } from '../data/league_now.js';
import { defineScreen } from '../core/tier.js';
import { Card } from '../components/card/card.js';
import { Segmented, Checkbox, Button } from '../components/controls/controls.js';
import { StatePanel } from '../components/state/state.js';
import { Label } from '../components/label/label.js';
import { Identity } from '../components/identity/identity.js';
import { dateTimeLabel, plural } from '../format/index.js';
import { THEMES, POS_STYLES, DENSITIES, MOTIONS } from '../core/prefs.js';
import { SIM_FRANCHISES } from '../data/sim_franchises.js';
import { SCENARIOS } from '../data/sim_scenarios.js';
import { PHASES } from '../data/phases.js';
import { loadQueue } from '../feedback/report.js';
import { store } from '../core/store.js';
import { whose, holdsOld } from '../core/whose.js';
import { Page, PageTitle, Note } from './shared.js';
import { DataTable } from '../components/table/table.js';
import { PageHead } from '../components/kit/kit.js';
import { AccountCard, savedAccount } from '../components/kit/saved.js';
import { snapshotDateLabel } from '../format/index.js';
import { RULEBOOK } from '../data/rulebook.js';
import { playerIndex, readsOf } from '../data/player_index.js';
import { readText, resultReads, missingLine } from '../components/standings/as_of.js';
import { lastFinalWeek } from '../components/league/season_model.js';
import { etClock, etDay } from '../live/when.js';
import { AlertChoices, TeamDetails } from '../components/rules/help_more.js';
import { LEAGUE_HISTORY } from '../data/league_history.js';

/** One screen per destination that is not built yet. It says so plainly and names the phase; it never shows fake content. */
export function plannedScreen(id, title, destination) {
  const phase = PHASES.find((p) => p.areas.includes(title));
  return defineScreen({ id, title, destination, tier: 'simulated', render: () => Page(PageTitle(title, 'Not built yet'),
    StatePanel({ kind: 'empty', title: `${title} is not part of this foundation build.`, body: phase ? `Planned for ${phase.id}: ${phase.name}. The approved design is in the Gate 1C study.` : 'Planned for a later phase. The order is set by the commissioner after M6.',
      action: h('a', { class: 'ubtn', href: '#/phases' }, 'See the phase list') })) });
}
export const notFound = defineScreen({ id: 'not-found', title: 'Page not found', tier: 'simulated', render: () => Page(PageTitle('Page not found'), StatePanel({ kind: 'error', title: LOCAL_STANDINGS ? 'That address doesn’t match a page.' : 'That address does not match a page in this build.', action: h('a', { class: 'ubtn', href: '#/home' }, 'Go to Home') })) });

export const phasesScreen = defineScreen({ id: 'phases', title: 'Phase list', tier: 'simulated', render: () => LOCAL_STANDINGS ? notFound.render() : Page(PageTitle('Phase list', 'Milestones M0 to M6'),
  Note('Each phase ships as a draft you can open on a phone. M0 and M1 are available. M2 through M6 are in progress, with sample Front Office, Players, Statistics, Market and Game Day views. Rookie Draft, Auctions, League, UPS Center, Rules & Help and the commissioner rehearsal are also available as sample-only follow-ons.'),
  h('ol', { class: 'ulist phases' }, PHASES.map((p) => h('li', null, h('span', null, h('b', null, `${p.id} · ${p.name}`), h('small', null, p.note)), Label({ family: 'data', value: p.built ? 'sample' : 'notAvailable', text: p.built ? 'In this build' : ['M2','M3','M4','M5','M6'].includes(p.id) ? 'In progress' : 'Not built yet' })))),
  Note('Estimates are not shown here: they are a judgment, to be re-set after M0 with measured velocity.')) });

// ---------- with league data ----------
const STORED = [[/^prefs(\.by\.|$)/, 'Appearance choices'], [/^alertChoices(\.by\.|$)/, 'Notification choices'], [/^ruleProposal(\.by\.|$)/, 'A rule change you’re writing'], [/^home(\.by\.|$)/, 'Home layout'], [/^account\./, 'What was last saved to an account'], [/^watchlist\./, 'Watchlist'], [/^statsViews\./, 'Saved Statistics views'], [/^draftlist\./, 'Your own prospect list'], [/^market\.trades\./, 'Trade drafts'], [/^office\.sets?\./, 'Column sets you named'], [/^viewingAs$/, 'The team you’re viewing'], [/^plans?\./, 'Saved plans and scenarios'], [/^draftboard\./, 'Your draft board and list'], [/^mocks\./, 'Practice drafts'], [/^draftpick\./, 'A draft pick you started'], [/^auctionplan\./, 'Auction target prices and notes'], [/report|queue|draft/i, 'Reports you’ve saved or started']];
/** What this browser keeps, in plain words. Anything unnamed is counted, never hidden. */
export function storedNames(keys) {
  const names = keys.map((k) => (STORED.find(([re]) => re.test(k)) || [])[1]), other = names.filter((n) => !n).length;
  return [...new Set(names.filter(Boolean)), ...(other ? [plural(other, 'other setting')] : [])];
}
function LeagueSettings({ state, actions }) {
  const seg = (key, label, list) => h('div', { class: 'srow' }, h('span', { class: 'slabel', id: `s-${key}` }, label), Segmented({ name: key, label, options: list, value: state.prefs[key], onChange: (v) => actions.setPrefs({ [key]: v }) }));
  const names = storedNames(actions.localKeys());
  const team = h('select', { id: 'set-fr', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setFranchise(e.target.value) } }, SIM_FRANCHISES.map((f) => h('option', { value: f.id }, f.name)));
  team.value = state.franchiseId;
  return h('div', { class: 'pg research-page ut-page ut-settings' }, PageHead({ title: 'Settings', stamp: savedAccount() ? null : 'Kept in this browser only' }), h('div', { class: 'ut-settings-league' },
    Card({ id: 'set-appearance', title: 'Appearance', children: [seg('theme', 'Theme', THEMES), seg('density', 'Spacing', DENSITIES), seg('pos', 'Position colors', POS_STYLES), seg('motion', 'Motion', MOTIONS),
      Note('Match my device follows your device between Dark and Light. High Contrast stays on until you change it. To make text larger, use your browser’s zoom.')] }),
    AlertChoices(), TeamDetails(),
    Card({ id: 'set-team', title: 'View as another team', children: [h('label', { class: 'fo-field', for: 'set-fr' }, 'Team', team), Note('See the site the way another team would. This isn’t a sign-in, and it can’t change anything in the league.')] }),
    AccountCard(), Card({ id: 'set-local', title: 'Kept in this browser', children: [names.length ? h('ul', { class: 'ulist' }, names.map((n) => h('li', null, h('span', null, n)))) : Note('Nothing yet.'), whose() ? Note('Only your own things and this browser’s own choices are listed. Another owner’s stay hidden.') : whose() === '' ? Note('Sign in to see what you keep here.') : null, holdsOld(store) ? Note('Some lists saved here earlier don’t say who made them, so they aren’t shown to anyone. They weren’t deleted.') : null, Button({ label: 'Clear everything kept here', onClick: (e) => actions.clearAllLocal(e) })] }),
    h('p', null, h('a', { class: 'ulink', href: '#/settings-privacy' }, 'Privacy and data'), ' · ', h('a', { class: 'ulink', href: '#/build' }, 'About this data'))));
}
/** [what, where it comes from, how current]. A part this version doesn't have is left out, never dated. */
export function dataSources(s, past = LEAGUE_HISTORY) {
  const day = snapshotDateLabel, index = playerIndex(s), join = (...parts) => parts.filter(Boolean).join(' · '), rows = [
    ['Regular-season standings and scores', 'MFL', s.throughWeek < 1 ? 'No week is final yet' : join(`Through Week ${s.throughWeek}`, readText(readsOf(s.throughWeek, s.snapshotDate, (s.regular && s.resultReads || []).filter((r) => r.week <= s.throughWeek))))],
    s.postseason && ['Weekly results, playoff games included', 'MFL', join(`Through Week ${lastFinalWeek(s)}`, readText(resultReads(s)))],
    index.everyoneReads && ['Every player’s scores and ranks, free agents included', 'MFL', index.through < 1 ? 'No week is final yet' : join(`Through Week ${index.through}`, readText(index.everyoneReads), missingLine(index))],
    index.projections && ['Projected points', 'MFL’s estimates', join(`Week ${index.projections.week}`, 'read ' + day(etDay(index.projections.readAt)))],
    s.rosters && ['Rosters', 'MFL', day(s.rosters.snapshotDate)],
    s.market && ['Free agents', 'MFL', day(s.market.snapshotDate)],
    s.contracts && ['Contracts and cap', 'MFL and the league’s contract records', day(s.contracts.snapshotDate)],
    s.injuries && ['Injuries', 'MFL', day(s.injuries.snapshotDate)],
    s.transactions && ['Moves, trades and auction wins', 'MFL’s transaction log', day(s.transactions.snapshotDate)],
    s.draft && ['Draft picks and results', 'MFL, and the league’s workbook for drafts through 2017', day(s.draft.snapshotDate)],
    s.calendar && ['League dates', 'The league calendar. Dates marked Expected come from league rules', day(s.calendar.snapshotDate)],
    s.center && ['UPS Center', 'Published issues, word for word', day(s.center.snapshotDate)],
    past && ['Past seasons, owners and records', 'MFL’s scores and standings, and the league’s ownership record', `2010 to ${past.through}`],
    past?.forecasts?.saved?.length && ['Saved forecasts', 'The league’s own season forecast, run on past dates', 'Each shows its date'],
    ['Rules', 'The league rulebook', day(RULEBOOK.textDate)]];
  return rows.filter(Boolean).map(([what, from, asOf]) => ({ what, from, asOf }));
}
const liveTimes = (s) => Object.values(s.live ?? {}).filter(Number.isFinite);
const LeagueData = ({ state }) => h('div', { class: 'pg research-page ut-page ut-help' }, PageHead({ title: 'About this data', stamp: 'League data from ' + snapshotDateLabel(LOCAL_STANDINGS.snapshotDate) + (liveTimes(LOCAL_STANDINGS).length ? ' · parts of it updated ' + etClock(Math.max(...liveTimes(LOCAL_STANDINGS))) : '') }), h('div', { class: 'ut-about ut-rule' },
  DataTable({ caption: 'Where each part comes from and how current it is', tableClass: 'dt-text ut-table', rows: dataSources(LOCAL_STANDINGS), columns: [{ key: 'what', label: 'What you see', id0: true }, { key: 'from', label: 'Where it comes from' }, { key: 'asOf', label: 'As of' }] }),
  h('section', null, h('h2', null, 'Good to know'), h('ul', { class: 'ut-lines' }, [
    'Pages show the league as of the dates above. A part that reads MFL live shows its own time.',
    'Not available means the number isn’t known. It never means zero.',
    LEAGUE_HISTORY ? 'League history uses each season’s own team names and owners.' : 'Teams are shown under the name they use today.',
    'Nothing on this site changes your roster, contracts, bids or trades in MFL. Keep using the current site for league moves.'].map((x) => h('li', null, x)))),
  h('p', { class: 'muted cap' }, `Version ${state.build.short}`)));

export const settingsScreen = defineScreen({ id: 'settings', title: 'Settings', tier: 'simulated', render(ctx) {
  if (LOCAL_STANDINGS) return LeagueSettings(ctx);
  const { state, actions } = ctx;
  const seg = (key, label, list) => h('div', { class: 'srow' }, h('span', { class: 'slabel', id: `s-${key}` }, label), Segmented({ name: key, label, options: list, value: state.prefs[key], onChange: (v) => actions.setPrefs({ [key]: v }) }));
  const local = actions.localKeys();
  const sections = [['set-appearance','Appearance'],['set-alerts','Alerts'],['set-sim','Simulation'],['set-privacy','Privacy and data'],['set-local','On this device']];
  const jump = id => {
    const title = document.getElementById(id)?.querySelector('h2');
    if (title) { title.tabIndex = -1; title.focus(); title.scrollIntoView({block:'start'}); }
  };
  return h('div',{class:'pg research-page ut-page ut-settings'},PageTitle('Settings', 'Kept on this device only'),
    h('div',{class:'ut-split ut-settings-layout'},h('nav',{class:'ut-rail','aria-label':'Settings sections'},sections.map(([id,label])=>Button({label,onClick:()=>jump(id)}))),
    h('div',{class:'ut-settings-content'},
    Card({ id: 'set-appearance', title: 'Appearance', children: [seg('theme', 'Theme', THEMES), seg('pos', 'Position colors', POS_STYLES), seg('density', 'Density', DENSITIES), seg('motion', 'Motion', MOTIONS),
      Note('Match my device follows your device between Dark and Light. High Contrast is chosen here and stays until you change it.')] }),
    Card({ id: 'set-alerts', title: 'Alerts', children: [Note('Required actions cannot be turned off. These optional updates can.'),
      Checkbox({ label: 'Injury update', checked: state.alertPrefs.injury, onChange: (v) => actions.setAlertPrefs({ ...state.alertPrefs, injury: v }) }),
      Checkbox({ label: 'Outbid update', checked: state.alertPrefs.outbid, onChange: (v) => actions.setAlertPrefs({ ...state.alertPrefs, outbid: v }) }),
      Button({ label: 'Bring back dismissed updates', onClick: () => actions.resetDismissed() })] }),
    Card({ id: 'set-sim', title: 'Simulation', children: [Note('The franchise and scenario are made up for the test site. Nothing signs you in.'),
      h('label', { for: 'set-fr' }, 'Viewing as ', (() => { const s = h('select', { id: 'set-fr', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setFranchise(e.target.value) } }, SIM_FRANCHISES.map((f) => h('option', { value: f.id }, f.name))); s.value = state.franchiseId; return s; })()),
      h('label', { for: 'set-sc' }, 'Scenario ', (() => { const s = h('select', { id: 'set-sc', class: 'field', 'data-no-record': '', on: { change: (e) => actions.setScenario(e.target.value) } }, SCENARIOS.map((x) => h('option', { value: x.id }, x.label))); s.value = state.scenarioId; return s; })())] }),
    Card({ id: 'set-privacy', title: 'Privacy and data', children: [Note('Review designed protections and sample access history.'), h('a',{class:'ulink',href:'#/settings-privacy'},'Open Privacy and data')] }),
    Card({ id: 'set-local', title: 'Work kept on this device', children: [local.length ? h('ul', { class: 'ulist' }, local.map((k) => h('li', null, h('span', null, k)))) : Note('Nothing is stored yet.'),
      Note('Preferences, Home layout, dismissed updates, sample watchlists, saved Statistics filters, report drafts and saved reports live in this browser only. Clearing the browser removes them.'),
      Button({ label: 'Clear everything kept here', onClick: () => actions.clearAllLocal() })] }), h('aside',{class:'ut-context ut-settings-context'},h('h2',null,'Session and data'),Note('These settings apply only in this browser. No league account is connected.'),h('a',{class:'ulink',href:'#/build'},'About this build')))));
} });

export const reportsScreen = defineScreen({ id: 'reports', title: 'My reports', tier: 'simulated', render(ctx) {
  const q = loadQueue().slice().reverse();
  return h('div', { class: 'pg ut-page' }, PageTitle('My reports', `${plural(q.length, 'report')} saved on this device`),
    Note('Nothing is sent from this site. Export the queue as a file or copy it, and send it yourself.'), whose() === '' ? Note('You aren’t signed in. Sign in to see the reports you saved.') : null,
    h('div', { class: 'filters' }, Button({ label: 'Export as a file', onClick: () => ctx.actions.exportReports(), disabled: !q.length }), Button({ label: 'Copy all', onClick: () => ctx.actions.copyReports(), disabled: !q.length }), Button({ label: 'Clear saved reports', onClick: () => ctx.actions.clearReports(), disabled: !q.length })),
    q.length ? h('ul', { class: 'ulist' }, q.map((r) => h('li', null, h('span', null, h('b', null, r.area), ' · ', r.note || '(no note)', h('small', null, LOCAL_STANDINGS ? dateTimeLabel(new Date(r.at)) : `${dateTimeLabel(new Date(r.at))} · build ${r.build} · ${r.theme} · ${r.viewport}`)), Label({ family: 'data', value: r.status === 'shared' ? 'actual' : 'notVerified', text: r.status === 'shared' ? 'Shared' : r.status === 'copied' ? 'Copied' : 'Saved' }))))
      : StatePanel({ kind: 'empty', title: 'No reports yet.', body: 'Use Report an issue in the footer on any page.' }));
} });

export const buildScreen = defineScreen({ id: 'build', title: LOCAL_STANDINGS ? 'About this data' : 'About this build', tier: 'simulated', render(ctx) {
  if (LOCAL_STANDINGS) return LeagueData(ctx);
  const b = ctx.state.build;
  return Page(PageTitle('About this build'), Card({ id: 'build-card', title: 'Build', children: [h('dl', { class: 'ukv' },
    ...[['Build ID', b.id], ['Commit', b.commit || 'Not available'], ['Built', b.builtAt || 'Not available'], ['Data tier', 'Simulated'], ['Network', 'No requests except this site’s own files'], ['Files digest', b.digest || 'Not available']].flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]))] }),
    Note('This is a test site. It does not read or change anything in the league.'));
} });

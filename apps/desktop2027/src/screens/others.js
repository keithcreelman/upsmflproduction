// The smaller screens: planned destinations, Settings, My reports, Phase list, Build, Not found. All carry a data tier.
import { h } from '../lib/dom.js';
import { LOCAL_STANDINGS } from '../data/standings_local.js';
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
import { Page, PageTitle, Note } from './shared.js';

/** One screen per destination that is not built yet. It says so plainly and names the phase; it never shows fake content. */
export function plannedScreen(id, title, destination) {
  const phase = PHASES.find((p) => p.areas.includes(title));
  return defineScreen({ id, title, destination, tier: 'simulated', render: () => Page(PageTitle(title, 'Not built yet'),
    StatePanel({ kind: 'empty', title: `${title} is not part of this foundation build.`, body: phase ? `Planned for ${phase.id}: ${phase.name}. The approved design is in the Gate 1C study.` : 'Planned for a later phase. The order is set by the commissioner after M6.',
      action: h('a', { class: 'ubtn', href: '#/phases' }, 'See the phase list') })) });
}
export const notFound = defineScreen({ id: 'not-found', title: 'Page not found', tier: 'simulated', render: () => Page(PageTitle('Page not found'), StatePanel({ kind: 'error', title: 'That address does not match a page in this build.', action: h('a', { class: 'ubtn', href: '#/home' }, 'Go to Home') })) });

export const phasesScreen = defineScreen({ id: 'phases', title: 'Phase list', tier: 'simulated', render: () => Page(PageTitle('Phase list', 'Milestones M0 to M6'),
  Note('Each phase ships as a draft you can open on a phone. M0 and M1 are available. M2 through M6 are in progress, with sample Front Office, Players, Statistics, Market and Game Day views. Rookie Draft, Auctions, League, UPS Center, Rules & Help and the commissioner rehearsal are also available as sample-only follow-ons.'),
  h('ol', { class: 'ulist phases' }, PHASES.map((p) => h('li', null, h('span', null, h('b', null, `${p.id} · ${p.name}`), h('small', null, p.note)), Label({ family: 'data', value: p.built ? 'sample' : 'notAvailable', text: p.built ? 'In this build' : ['M2','M3','M4','M5','M6'].includes(p.id) ? 'In progress' : 'Not built yet' })))),
  Note('Estimates are not shown here: they are a judgment, to be re-set after M0 with measured velocity.')) });

export const settingsScreen = defineScreen({ id: 'settings', title: 'Settings', tier: 'simulated', render(ctx) {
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
  return Page(PageTitle('My reports', `${plural(q.length, 'report')} saved on this device`),
    Note('Nothing is sent from this site. Export the queue as a file or copy it, and send it yourself.'),
    h('div', { class: 'filters' }, Button({ label: 'Export as a file', onClick: () => ctx.actions.exportReports(), disabled: !q.length }), Button({ label: 'Copy all', onClick: () => ctx.actions.copyReports(), disabled: !q.length }), Button({ label: 'Clear saved reports', onClick: () => ctx.actions.clearReports(), disabled: !q.length })),
    q.length ? h('ul', { class: 'ulist' }, q.map((r) => h('li', null, h('span', null, h('b', null, r.area), ' · ', r.note || '(no note)', h('small', null, `${dateTimeLabel(new Date(r.at))} · build ${r.build} · ${r.theme} · ${r.viewport}`)), Label({ family: 'data', value: r.status === 'shared' ? 'actual' : 'notVerified', text: r.status === 'shared' ? 'Shared' : r.status === 'copied' ? 'Copied' : 'Saved' }))))
      : StatePanel({ kind: 'empty', title: 'No reports yet.', body: 'Use Report an issue in the footer on any page.' }));
} });

export const buildScreen = defineScreen({ id: 'build', title: 'About this build', tier: 'simulated', render(ctx) {
  const b = ctx.state.build;
  return Page(PageTitle('About this build'), Card({ id: 'build-card', title: 'Build', children: [h('dl', { class: 'ukv' },
    ...[['Build ID', b.id], ['Commit', b.commit || 'Not available'], ['Built', b.builtAt || 'Not available'], ['Data tier', LOCAL_STANDINGS?.observedLeague ? 'Local-only mixed: one observed MFL standings and scores capture; all other verified data retains its recorded snapshot date; otherwise simulated' : LOCAL_STANDINGS ? 'Local-only mixed: verified Home snapshot and completed matchups, Overall standings, Scores & Schedule, franchise rosters, player research and recorded Front Office contracts, Game Day, Market free agents, injury listings and Draft picks/results; otherwise simulated' : 'Simulated'], ['Network', 'No requests except this site’s own files'], ['Files digest', b.digest || 'Not available']].flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]))] }),
    Note(LOCAL_STANDINGS?(window.__UPS_BUILD__?.tier==='hosted-snapshot-candidate'?'Private snapshot candidate. All allowed reviewers can read the entire snapshot. No live league access or write.':LOCAL_STANDINGS.observedLeague?'Local one-time read-only MFL observation; no browser live request, recurring sync, or writes.':'Local snapshot review only. No live league access or write.'):'This is a test site. It does not read or change anything in the league.'));
} });

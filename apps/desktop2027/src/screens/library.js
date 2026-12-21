// Component library: every F0 component in its states, on simulated data. Also the page the regression tests walk for coverage.
import { h } from '../lib/dom.js';
import { defineScreen } from '../core/tier.js';
import { Card } from '../components/card/card.js';
import { Label, LABELS } from '../components/label/label.js';
import { Marker, MARKERS } from '../components/marker/marker.js';
import { Money, CapFigure } from '../components/money/money.js';
import { Stamp } from '../components/stamp/stamp.js';
import { StatePanel, STATE_KINDS } from '../components/state/state.js';
import { PageBanner } from '../components/banner/banner.js';
import { Identity } from '../components/identity/identity.js';
import { DataTable } from '../components/table/table.js';
import { PlayerCell, FranchiseCell, PositionChip } from '../components/cell/cell.js';
import { Button } from '../components/controls/controls.js';
import { icon, ICON_NAMES } from '../components/icons.js';
import { SIM_FRANCHISES } from '../data/sim_franchises.js';
import { SIM_NOW } from '../data/sim_scenarios.js';
import { Page, PageTitle, Note } from './shared.js';

const row = (...c) => h('div', { class: 'lrow' }, ...c);
export const libraryScreen = defineScreen({ id: 'library', title: 'Components', tier: 'simulated', render(ctx) {
  const a = ctx.actions;
  const franchises = SIM_FRANCHISES.slice(0, 5);
  const rows = [['QB', 'Sample Player A', 'KCC', 150, 12000], ['RB', 'Sample Player B', 'NEP', 220, null], ['WR', 'Sample Player C', 'JAC', 90, 5000], ['TE', 'Sample Player D', 'DAL', null, 1000], ['DL', 'Sample Player E', 'SFO', 60, 3000]]
    .map(([pos, name, team, pts, sal]) => ({ pos, name, team, pts, sal }));
  return Page(PageTitle('Components', 'Every component in its states, on made-up data'),
    Note('Reference for review. Each item is a real component from the library; the data is simulated.'),
    Card({ id: 'lib-labels', title: 'Status labels', children: Object.entries(LABELS).map(([fam, vals]) => h('div', null, h('h3', { class: 'sec-h' }, fam), row(...Object.keys(vals).map((v) => Label({ family: fam, value: v }))))) }),
    Card({ id: 'lib-markers', title: 'Markers', children: [row(...Object.keys(MARKERS).map((k) => Marker({ kind: k, onSurface: true }))), Note('Markers show only a condition that is happening now. None is permanent, and none is counted as an action.')] }),
    Card({ id: 'lib-money', title: 'Money, cap figures and unknowns', children: [row(Money({ value: 12000 }), Money({ value: 0 }), Money({ value: null }), Money({ value: 41500, compact: true })),
      row(CapFigure({ label: 'Cap room', value: 8000, year: 2027, status: 'provisional' }), CapFigure({ label: 'Cap room', value: 8000, year: 2026, status: 'confirmed' }), CapFigure({ label: 'Room', value: 41500, year: 2027, status: 'projected', bound: 'atMost' }), CapFigure({ label: 'Dead money room', value: null, year: 2027, status: 'notAvailable', linkTo: { label: 'Open Front Office', route: 'front-office' } })),
      Note('An unknown amount reads Not available. It is never shown as zero dollars.')] }),
    Card({ id: 'lib-stamps', title: 'Stamps', children: [row(Stamp({ kind: 'updated', when: SIM_NOW, source: 'Sample' }), Stamp({ kind: 'asOf', when: SIM_NOW, source: 'Sample' }), Stamp({ kind: 'updated', when: SIM_NOW, source: 'Sample', timeRecorded: false }), Stamp({ kind: 'updated', when: null, source: 'Sample' }))] }),
    Card({ id: 'lib-identity', title: 'Identity slots', children: [row(...franchises.map((f) => Identity({ franchise: f, slot: 'accountMark' }))), row(...franchises.map((f) => FranchiseCell({ franchise: f }))),
      ...(window.__UPS_BUILD__?.artwork === 'review' ? [
        h('h3',null,ctx.franchise.name+' · identity family'),
        row(Identity({franchise:ctx.franchise,slot:'tableCell'}),Identity({franchise:ctx.franchise,slot:'standingsMark'}),Identity({franchise:ctx.franchise,slot:'homeSpotlight'}),Identity({franchise:ctx.franchise,slot:'franchiseLockup'})),
        Identity({franchise:ctx.franchise,slot:'franchiseBanner'})
      ]:[]), Note(window.__UPS_BUILD__?.artwork === 'review' ? 'Private candidate artwork · V12 approval pending.' : 'Artwork not present; labeled initials are the fallback.')] }),
    Card({ id: 'lib-table', title: 'Data table', children: [DataTable({ caption: 'Sample players', region: 'Sample players table', columns: [
      { key: 'name', label: 'Player', id0: true, sortable: true, render: (r) => PlayerCell({ name: r.name, pos: r.pos, team: r.team }) },
      { key: 'pts', label: 'Points', num: true, sortable: true, render: (r) => (r.pts == null ? null : r.pts.toFixed(1)) },
      { key: 'sal', label: 'Salary', num: true, sortable: true, render: (r) => Money({ value: r.sal }) }], rows, sort: { key: 'pts', dir: 'desc' } }), row(PositionChip('K'), PositionChip('XYZ'))] }),
    Card({ id: 'lib-states', title: 'State patterns', children: STATE_KINDS.map((k) => StatePanel({ kind: k, title: `${k[0].toUpperCase()}${k.slice(1)} state`, body: 'Text always carries the meaning; the border style is a second cue.' })) }),
    Card({ id: 'lib-banners', title: 'Banners', children: ['stale', 'error', 'unavail', 'success', 'info'].map((k) => PageBanner({ kind: k, title: k, text: 'A page-level line.' })) }),
    Card({ id: 'lib-icons', title: 'Icons (one module, one switch)', children: [row(...ICON_NAMES.map((n) => h('span', { class: 'licon' }, icon(n), ' ', n))), row(...ICON_NAMES.map((n) => h('span', { class: 'licon' }, icon(n, 'svg'), ' ', n))), Note('Top row: current glyph set. Bottom row: the proposed drawn set (DEC-1 option B), not approved.')] }),
    Card({ id: 'lib-feedback', title: 'Dialog, toast and announcements', children: [row(Button({ label: 'Open a dialog', onClick: (e) => a.demoDialog(e.currentTarget) }), Button({ label: 'Show a toast', onClick: () => a.demoToast() })),
      Note('The toast does not speak a second time: its outcome is announced once and also listed under Messages in the footer.')] }));
} });

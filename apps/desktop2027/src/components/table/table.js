// Data table (CR8, CR-A1, G2-13). Sized to its columns (never stretched), frozen identity column, persistent header, sortable columns,
// and a scrolling region that is NAMED and focusable so keyboard users can scroll it (WCAG 2.1.1).
// DataTable({ caption, region, columns, rows, sort?, onSort?, mineKey?, foot?, definitions? })
//   columns: [{ key, label, sub? (a second, smaller line in the header), num?, id?, id0?, sortable?, render?(row) -> Node|string, sortValue?(row) }]
//            fit: 1 or more lets Quick look hide the column when the page has no room for it, highest first. Without it the column always stays
//            a missing value renders "Not available", never "0" and never an empty cell
//   rows: array of objects; mineKey: (row) => boolean  marks the viewing franchise's row; rowClass: (row) => string|null  any other state a row shows;
//         expand: (row) => Node|null  drawn across the whole table under that row (the row's own button says whether it is open)
// Sorting announces its result once (announcer) and keeps focus on the sort button.
import { h, clear } from '../../lib/dom.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { icon } from '../icons.js';
import { STATE } from '../../format/index.js';

export function DataTable({ caption, region, columns, rows, sort, onSort, mineKey, rowClass, expand, foot, definitions, grouping, tableClass }) {
  const state = { sort: sort ? { ...sort } : null };
  const cellClass = (c) => [c.num ? 'num' : '', c.id ? 'id' : '', c.id0 ? 'id id0' : ''].join(' ').trim();
  const sorted = () => {
    const list = rows.slice();
    if (!state.sort) return list;
    const c = columns.find((x) => x.key === state.sort.key);
    const val = (r) => (c.sortValue ? c.sortValue(r) : r[c.key]);
    const dir = state.sort.dir === 'desc' ? -1 : 1;
    return list.sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;                 // unknown values sort last in either direction; they are never treated as 0
      if (vb == null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
    });
  };
  const table = h('table', { class: 'dt'+(tableClass?' '+tableClass:'') });
  const live = h('span', { class: 'sr-only dt-sorted' });
  const labelOf = (c) => (c.sub ? h('span', { class: 'dt-two' }, c.label, h('small', null, c.sub)) : c.label);
  const sortText = () => (state.sort ? `Sorted by ${columns.find((c) => c.key === state.sort.key).label} (${state.sort.dir === 'desc' ? 'high to low' : 'low to high'})` : 'Not sorted');
  function render() {
    clear(table);
    table.append(h('caption', { class: 'sr-only' }, caption));
    table.append(h('thead', null, h('tr', null, columns.map((c) => {
      const s = state.sort && state.sort.key === c.key ? state.sort : null;
      const th = h('th', { scope: 'col', class: cellClass(c), 'data-column':c.key, 'data-fit':c.fit || null, 'aria-sort': s ? (s.dir === 'desc' ? 'descending' : 'ascending') : null });
      if (c.sortable) {
        th.append(h('button', { type: 'button', class: 'sortbtn', dataset: { k: c.key }, on: { click: () => toggle(c) } }, labelOf(c), s ? h('span', { class: 'ind', 'aria-hidden': 'true' }, icon(s.dir === 'desc' ? 'sort-desc' : 'sort-asc')) : null));
      } else th.append(labelOf(c));
      return th;
    }))));
    const more = (r) => { const node = expand?.(r); return node ? h('tr', { class: 'dt-more' }, h('td', { colspan: columns.length }, node)) : null; };
    const rowNode = (r) => [rowOf(r), more(r)], rowOf = (r) => h('tr', { class: [mineKey && mineKey(r) ? 'mine' : null, rowClass ? rowClass(r) : null].filter(Boolean).join(' ') || null }, columns.map((c) => {
      const v = c.render ? c.render(r) : r[c.key];
      const content = v == null || v === '' ? STATE.NOT_AVAILABLE : v;
      return h(c.id0 ? 'th' : 'td', { scope: c.id0 ? 'row' : null, class: cellClass(c), 'data-column':c.key }, content);
    }));
    const ordered = sorted();
    if (grouping) {
      for (const group of grouping.groups) {
        const members = ordered.filter(r => grouping.key(r) === group);
        if (!members.length) continue;
        const expanded = !grouping.collapsed.has(group);
        const button = h('button', { type:'button', class:'dt-group-toggle', 'aria-expanded':String(expanded), 'aria-label':(expanded?'Collapse ':'Expand ')+group, dataset:{group}, on:{click:()=>{
          if (expanded) grouping.collapsed.add(group); else grouping.collapsed.delete(group);
          render();
          table.querySelector(`.dt-group-toggle[data-group="${CSS.escape(group)}"]`)?.focus();
        }}}, expanded?'Collapse':'Expand');
        // An optional trailing summary starts at a named column. Remaining columns
        // retain their normal alignment; other grouped tables keep a single spanning header.
        const start=grouping.summaryFrom ? columns.findIndex(c=>c.key===grouping.summaryFrom) : -1;
        // Where columns can give way to fit, every cell stands on its own, so hiding a column hides it here too.
        const fits=start>0&&columns.some(c=>c.fit),span=start>0?(fits?1:start):columns.length;
        const summaries=start>0 ? columns.slice(span).map((c,i)=>span+i<start?h('td',{'data-column':c.key}):h('td',{class:cellClass(c)+' dt-group-total','data-column':c.key},grouping.summary(c,members))) : [];
        table.append(h('tbody', null, h('tr', {class:'dt-group'}, h('th', {scope:'rowgroup',colspan:span>1?span:null,class:fits?'is-free':null}, group, ' · ', members.length, ' ', grouping.note?.(group) ?? null, button), summaries),
          expanded ? members.map(rowNode) : []));
      }
    } else table.append(h('tbody', null, ordered.map(rowNode)));
    if (foot) table.append(h('tfoot', null, h('tr', null, columns.map((c) => h('td', { class: cellClass(c) }, foot[c.key] == null ? '' : foot[c.key])))));
    live.textContent = sortText();
  }
  function toggle(c) {
    const same = state.sort && state.sort.key === c.key;
    state.sort = { key: c.key, dir: same ? (state.sort.dir === 'asc' ? 'desc' : 'asc') : (c.num ? 'desc' : 'asc') };
    releaseAnnouncement('sort:' + caption);
    render();
    const b = table.querySelector(`.sortbtn[data-k="${CSS.escape(c.key)}"]`); if (b) b.focus();
    announce('sort:' + caption, sortText());
    onSort && onSort(state.sort);
  }
  render();
  const scroll = h('div', { class: 'dt-scroll', role: 'region', tabindex: '0', 'aria-label': region || caption }, table);
  return h('div', { class: 'dt-wrap' }, scroll, live, definitions ? h('dl', { class: 'dt-defs' }, definitions.map(([t, d]) => [h('dt', null, t), h('dd', null, d)])) : null);
}

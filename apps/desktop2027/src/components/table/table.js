// Data table (CR8, CR-A1, G2-13). Sized to its columns (never stretched), frozen identity column, persistent header, sortable columns,
// and a scrolling region that is NAMED and focusable so keyboard users can scroll it (WCAG 2.1.1).
// first?(row) -> number: groups that keep their order whatever the sort, lowest first.
// DataTable({ caption, region, columns, rows, sort?, onSort?, mineKey?, foot?, definitions? })
//   columns: [{ key, label, sub? (a second, smaller line in the header), num?, id?, id0?, sortable?, render?(row) -> Node|string, sortValue?(row) }]
//            lowFirst: the first press of a number's heading puts the lowest first, for a figure where less is better. ties(a, b): the order of rows with the same value, whichever way the column runs
//            fit: 1 or more lets Quick look hide the column when the page has no room for it, highest first. Without it the column always stays
//            group: { key, label, short? } puts the column under a heading shared with its neighbors of the same key, with a line where one group ends and the next begins
//            figures: [{ key, name, full?, value(row), lowFirst?, own? }] when one column holds several figures. Each has a button of its own in the heading and a line of its own in the Sort menu, and
//              the table is sorted by the figure's key. With one figure the whole heading is its button. value: null when he can't be ranked, which puts him last both ways
//            a missing value renders "Not available", never "0" and never an empty cell
//            phone: on a phone a table with any of these becomes a list of rows instead of a squeezed table. 'lead' (a star, a tick), 'name', 'figure' (beside the
//              name, with its heading), 'under' (two of them, on a second line). A column without it is left out there, unless the list is sorted by it. phoneLabel: a
//              shorter heading for that list. A Sort menu takes the place of the headings. 'more': in the list, but folded until the row's own "n more" is pressed (phoneMore).
//            phoneHead: the names of the figures under each player are said once, in a strip above the list, and each figure keeps its name for a screen reader.
//              phoneMore.arrow: the row's "n more" is an arrow beside the name, and still says "n more" to a screen reader.
//   rows: array of objects; mineKey: (row) => boolean  marks the viewing franchise's row; rowClass: (row) => string|null  any other state a row shows;
//         expand: (row) => Node|null  drawn across the whole table under that row (the row's own button says whether it is open)
// Sorting announces its result once (announcer) and keeps focus on the sort button.
import { h, clear } from '../../lib/dom.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { icon } from '../icons.js';
import { STATE } from '../../format/index.js';
import { viewState } from '../../core/view_state.js';

/** A shared heading covers only the columns that are showing, and goes when none of its columns are. */
export const joinGroups = (table, gone) => table.querySelectorAll('tr.grp > [data-of]').forEach((cell) => { const n = cell.dataset.of.split(' ').filter((k) => !gone.has(k)).length; cell.hidden = n === 0; if (n) cell.colSpan = n; });
// One column with several figures (R-18, approved January 1, 2027): its heading sorts by the first, and a small arrow beside it lists the others. Escape, a click
// elsewhere or a choice closes the list, and the keyboard goes back to the arrow.
let openList = null;
const shutList = (focus = false) => { const m = openList; if (!m) return; openList = null; m.list.hidden = true; m.button.setAttribute('aria-expanded', 'false'); if (focus) m.button.focus({ preventScroll: true }); };
const TAKES_FOCUS = 'a[href], button, input, select, textarea, summary, label, [tabindex]:not([tabindex="-1"])';
globalThis.document?.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !openList) return; e.stopImmediatePropagation(); e.preventDefault(); shutList(true); }, true);
// a click on another control keeps the keyboard there; a click on nothing in particular hands it back to the arrow
globalThis.document?.addEventListener('click', (e) => { const path = e.composedPath(); if (openList && !path.includes(openList.node)) shutList(!path.some((n) => n.matches?.(TAKES_FOCUS))); }, true);
/** Puts the keyboard back on what sorts by `key` under root: its button, or the arrow of the closed list that holds it. */
export function focusSort(root, key) { const b = root.querySelector(`.sortbtn[data-k="${CSS.escape(key)}"]`), list = b?.closest('.dt-list'); (list?.hidden ? list.parentElement.querySelector('.dt-pick') : b)?.focus({ preventScroll: true }); }
export function DataTable({ caption, region, columns, rows, sort, first, onSort, mineKey, rowClass, expand, foot, definitions, grouping, tableClass, phoneRows, phoneMore = null, sortMenu = true, phoneHead = false }) {
  // what can be sorted by: a column, or one of the figures inside it
  const sorts = new Map(columns.flatMap((c) => (c.figures?.length ? c.figures.map((f) => [f.key, { c, f, label: f.full ?? f.name, value: f.value, low: f.lowFirst, num: true }]) : c.sortable ? [[c.key, { c, f: null, label: c.label, value: c.sortValue ?? ((r) => r[c.key]), low: c.lowFirst, num: c.num }]] : []))), holds = (c, key) => sorts.get(key)?.c === c;
  // The order a reader picks is kept for Back and for a page drawn again with new data. A caller that takes onSort keeps the order itself.
  const kept = onSort ? null : viewState(`table:${caption}:${JSON.stringify(sort ?? null)}`, { sort: null }), chosen = kept?.now.sort;
  const state = { sort: chosen && sorts.has(chosen.key) ? { ...chosen } : sort ? { ...sort } : null };
  // neighbors with the same group, in the order the columns stand
  const runs = columns.some((c) => c.group) ? columns.reduce((all, c) => { const last = all.at(-1), key = c.group?.key ?? null; if (last && last.key === key) last.of.push(c.key); else all.push({ key, label: c.group?.label ?? null, short: c.group?.short ?? null, of: [c.key] }); return all; }, []) : null;
  const starts = new Map((runs ?? []).filter((r) => r.key).flatMap((r) => r.of.map((k, i) => [k, `in-${r.key}${i ? '' : ' gstart'}`])));
  const cellClass = (c) => [c.num ? 'num' : '', c.id ? 'id' : '', c.id0 ? 'id id0' : '', starts.get(c.key) ?? ''].join(' ').replace(/ +/g, ' ').trim();
  const sorted = () => {
    const list = rows.slice();
    if (!state.sort) return list;
    const at_ = sorts.get(state.sort.key); if (!at_) return list;
    const { c, value: val } = at_;
    const dir = state.sort.dir === 'desc' ? -1 : 1;
    return list.sort((a, b) => {
      const lead = first ? first(a) - first(b) : 0; if (lead) return lead;
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;                 // unknown values sort last in either direction; they are never treated as 0
      if (vb == null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir || (c.ties ? c.ties(a, b) : 0);
    });
  };
  const listed = columns.some((c) => c.phone), role = (r) => (listed ? r : null);   // the roles stay when a phone lays the rows out as a list
  const table = h('table', { class: 'dt'+(tableClass?' '+tableClass:'')+(listed?' is-list':''), role: role('table') });
  const places = new Map(); for (const c of columns) if (c.phone) places.set(c.key, c.phone === 'lead' || c.phone === 'under' ? c.phone + [...places.values()].filter((x) => x.startsWith(c.phone)).length : c.phone);
  // columns of one set go together: when one of them has a place or sets the order, all of them have one
  const inSet = (c) => Boolean(c.set) && columns.some((x) => x.set === c.set && (places.has(x.key) || holds(x, state.sort?.key)));
  const place = (c) => (listed ? places.get(c.key) ?? (inSet(c) ? 'under-set' : holds(c, state.sort?.key) ? 'figure' : 'off') : null), nameOf = (c) => c.phoneLabel ?? (typeof c.label === 'string' ? c.label : '');
  // a phone has no column headings, so what a heading says once about its whole column (phoneNote) is said once above the list
  const saidOnce = listed && columns.some((c) => c.phoneNote) ? h('p', { class: 'dt-said' }) : null, sayOnce = () => { if (!saidOnce) return; const t = columns.filter((c) => c.phoneNote && place(c) !== 'off').map((c) => c.phoneNote).join(' '); saidOnce.textContent = t; saidOnce.hidden = !t; };
  const startsAt = (key) => { const x = sorts.get(key); return x?.num && !x.low ? 'desc' : 'asc'; }, orders = listed && sortMenu ? columns.filter((c) => (c.sortable || c.figures?.length) && nameOf(c)) : [], option = (key, words) => h('option', { value: key }, words), pickSort = (key, dir) => { state.sort = { key, dir }; releaseAnnouncement('sort:' + caption); render(); announce('sort:' + caption, sortText()); told(); };
  const sorter = orders.length ? h('select', { class: 'field', 'aria-label': 'Sort by', on: { change: (e) => { if (sorts.has(e.target.value)) pickSort(e.target.value, startsAt(e.target.value)); } } }, state.sort ? null : h('option', { value: '' }, 'Usual order'), orders.map((c) => (c.figures?.length > 1 ? h('optgroup', { label: c.menuLabel ?? nameOf(c) }, c.figures.map((f) => option(f.key, f.full ?? f.name))) : option(c.figures?.length ? c.figures[0].key : c.key, (c.menuLabel ?? nameOf(c)) + (c.sub ? ', ' + c.sub : ''))))) : null;
  const turn = h('button', { type: 'button', class: 'ubtn sm', title: 'Reverse the order', on: { click: () => { if (state.sort) pickSort(state.sort.key, state.sort.dir === 'asc' ? 'desc' : 'asc'); } } });
  const told = () => { kept?.put({ sort: state.sort }); onSort && onSort(state.sort); };
  const live = h('span', { class: 'sr-only dt-sorted' }), strip = listed && phoneHead ? h('div', { class: 'dt-phead', 'aria-hidden': 'true' }) : null;
  const labelOf = (c) => (c.sub ? h('span', { class: 'dt-two' }, c.label, h('small', null, c.sub)) : c.label);
  const sortText = () => (state.sort ? `Sorted by ${sorts.get(state.sort.key).label} (${state.sort.dir === 'desc' ? 'high to low' : 'low to high'})` : 'Not sorted');
  function render() {
    clear(table); sayOnce();
    if (strip) strip.replaceChildren(...columns.filter((c) => String(place(c)).startsWith('under')).map((c) => h('span', null, nameOf(c))));
    table.append(h('caption', { class: 'sr-only' }, caption));
    table.append(h('thead', { role: role('rowgroup') }, runs ? h('tr', { class: 'grp', role: role('row') }, runs.map((r) => (r.label ? h('th', { scope: 'colgroup', colspan: r.of.length, class: `in-${r.key} gstart`, 'data-of': r.of.join(' ') }, r.short ? [h('span', { class: 'dt-long' }, r.label), h('span', { class: 'dt-short' }, r.short)] : r.label) : h('td', { colspan: r.of.length, 'data-of': r.of.join(' ') })))) : null, h('tr', { role: role('row') }, columns.map((c) => {
      const s = state.sort && holds(c, state.sort.key) ? state.sort : null, mark = () => h('span', { class: 'ind', 'aria-hidden': 'true' }, icon(s.dir === 'desc' ? 'sort-desc' : 'sort-asc')), press = (key, words) => h('button', { type: 'button', class: 'sortbtn', dataset: { k: key }, on: { click: () => toggle(key) } }, words, s?.key === key ? mark() : null);
      const th = h('th', { scope: 'col', role: role('columnheader'), class: cellClass(c), 'data-column':c.key, 'data-fit':c.fit || null, 'data-set':c.set || null, 'aria-sort': s ? (s.dir === 'desc' ? 'descending' : 'ascending') : null });
      if (c.figures?.length > 1) th.append(figures(c, s, press, mark));
      else if (c.sortable || c.figures?.length) th.append(press(c.figures?.[0]?.key ?? c.key, labelOf(c)));
      else th.append(labelOf(c));
      return th;
    }))));
    const more = (r) => { const node = expand?.(r); return node ? h('tr', { class: 'dt-more', role: role('row') }, h('td', { colspan: columns.length, role: role('cell') }, node)) : null; };
    const rowNode = (r) => [rowOf(r), more(r)], rowOf = (r) => h('tr', { role: role('row'), class: [mineKey && mineKey(r) ? 'mine' : null, rowClass ? rowClass(r) : null, phoneMore?.open.has(phoneMore.key(r)) ? 'is-open' : null].filter(Boolean).join(' ') || null }, columns.map((c) => {
      const v = c.render ? c.render(r) : r[c.key];
      const content = v == null || v === '' ? STATE.NOT_AVAILABLE : v;
      return h(c.id0 ? 'th' : 'td', { scope: c.id0 ? 'row' : null, role: role(c.id0 ? 'rowheader' : 'cell'), class: `${cellClass(c)}${holds(c, state.sort?.key) ? ' is-by' : ''}`.trim(), 'data-column':c.key, 'data-phone': place(c), 'data-label': listed ? nameOf(c) || null : null }, content);
    }), restOf(r));
    /** On a phone the rest of a row is folded under its own button. A wider screen shows every column, so it isn't there. */
    const restOf = (r) => { const n = phoneMore ? columns.filter((c) => place(c) === 'more').length : 0; if (!n) return null; const id = phoneMore.key(r), on = phoneMore.open.has(id);
      return h('td', { class: 'dt-rest', role: role('cell') }, h('button', { type: 'button', class: phoneMore.arrow ? 'dt-rest-b is-arrow' : 'dt-rest-b', 'aria-expanded': String(on), on: { click: (e) => { const now = !phoneMore.open.has(id), tr = e.currentTarget.closest('tr'); phoneMore.open[now ? 'add' : 'delete'](id); tr.classList.toggle('is-open', now); e.currentTarget.setAttribute('aria-expanded', String(now)); e.currentTarget.firstChild.textContent = now ? 'Less' : `${n} more`; } } }, h('span', null, on ? 'Less' : `${n} more`), h('span', { class: 'sr-only' }, phoneMore.name ? ` for ${phoneMore.name(r)}` : ''))); };
    const ordered = sorted();
    if (grouping) {
      for (const group of grouping.groups) {
        const members = ordered.filter(r => grouping.key(r) === group);
        if (!members.length) continue;
        const expanded = !grouping.collapsed.has(group);
        const button = h('button', { type:'button', class:'dt-group-toggle', 'aria-expanded':String(expanded), 'aria-label':(expanded?'Collapse ':'Expand ')+group, dataset:{group}, on:{click:()=>{
          if (expanded) grouping.collapsed.add(group); else grouping.collapsed.delete(group);
          grouping.onFold?.();
          render();
          table.querySelector(`.dt-group-toggle[data-group="${CSS.escape(group)}"]`)?.focus();
        }}}, h('span',{class:'dt-chev','aria-hidden':'true'},expanded?'▾':'▸'));
        // An optional trailing summary starts at a named column. Remaining columns
        // retain their normal alignment; other grouped tables keep a single spanning header.
        const start=grouping.summaryFrom ? columns.findIndex(c=>c.key===grouping.summaryFrom) : -1;
        // Where columns can give way to fit, every cell stands on its own, so hiding a column hides it here too.
        const fits=start>0&&columns.some(c=>c.fit),span=start>0?(fits?1:start):columns.length;
        const summaries=start>0 ? columns.slice(span).map((c,i)=>span+i<start?h('td',{'data-column':c.key,class:starts.get(c.key)??null}):h('td',{class:cellClass(c)+' dt-group-total','data-column':c.key,'data-label':listed?nameOf(c)||null:null},grouping.summary(c,members))) : [];
        table.append(h('tbody', null, h('tr', {class:'dt-group', 'data-group': grouping.tone?.(group) ?? null}, h('th', {scope:'rowgroup',colspan:span>1?span:null,class:fits?'is-free':null}, group, ' · ', grouping.count?.(group, members) ?? members.length, ' ', grouping.note?.(group) ?? null, button, grouping.under?.(group) ?? null), summaries),
          expanded ? members.map(rowNode) : []));
      }
    } else table.append(h('tbody', { role: role('rowgroup') }, ordered.map(rowNode)));
    if (phoneRows && !grouping) hideLater(ordered.length);
    if (foot) table.append(h('tfoot', null, h('tr', null, columns.map((c) => h('td', { class: cellClass(c) }, foot[c.key] == null ? '' : foot[c.key])))));
    live.textContent = sortText(); if (sorter) { sorter.value = state.sort?.key ?? ''; const up = state.sort?.dir === 'asc', words = sorts.get(state.sort?.key)?.c.id0; turn.textContent = words ? (up ? 'A to Z' : 'Z to A') : up ? 'Lowest first' : 'Highest first'; }
  }
  /** The heading of a column with several figures. */
  function figures(c, s, press, mark) {
    const [main, ...others] = c.figures, named = (f) => [h('span', { class: 'sr-only' }, f.full ? '' : `${typeof c.label === 'string' ? c.label : ''}, `), f.full && f.full !== f.name ? [h('span', { 'aria-hidden': 'true' }, f.name), h('span', { class: 'sr-only' }, f.full)] : f.name];
    const first = h('button', { type: 'button', class: 'sortbtn', dataset: { k: main.key }, on: { click: () => toggle(main.key) } }, labelOf(c), h('span', { class: 'sr-only' }, `, sort by ${main.full ?? main.name}`), s?.key === main.key ? mark() : null);
    const list = h('span', { class: 'dt-list', role: 'group', 'aria-label': `Sort ${typeof c.label === 'string' ? c.label : ''} by`, hidden: true }, others.map((f) => press(f.key, named(f))));
    const arrow = h('button', { type: 'button', class: 'dt-pick', 'aria-expanded': 'false', 'aria-label': `Sort ${typeof c.label === 'string' ? c.label : ''} by another figure`, on: { click: () => {
      const was = openList?.list === list; shutList(); if (was) return; list.hidden = false; arrow.setAttribute('aria-expanded', 'true'); openList = { node: box, list, button: arrow };
    } } }, h('span', { 'aria-hidden': 'true' }, '▾'));
    const on = others.find((f) => f.key === s?.key), box = h('span', { class: 'dt-figs' }, h('span', { class: 'dt-head' }, first, arrow, list), on ? h('small', { class: 'dt-by' }, `by ${on.name}`, mark()) : null);
    return box;
  }
  function toggle(key) {
    const same = state.sort && state.sort.key === key;
    state.sort = { key, dir: same ? (state.sort.dir === 'asc' ? 'desc' : 'asc') : startsAt(key) };
    releaseAnnouncement('sort:' + caption);
    render();
    shutList(); focusSort(table, key);
    announce('sort:' + caption, sortText());
    told();
  }
  // phoneRows: { shown, step, onShow }. On a phone a long list shows its first rows and a button for more; the rest are there, and a wider screen shows them all.
  const moreBtn = phoneRows ? h('button', { type: 'button', class: 'ubtn dt-later-btn', on: { click: () => { const from = phoneRows.shown; phoneRows.onShow(phoneRows.shown = from + phoneRows.step); hideLater(rows.length); table.querySelectorAll('tbody > tr')[from]?.querySelector('a,button')?.focus({ preventScroll: true }); } } }) : null;
  function hideLater(n) { [...table.querySelectorAll('tbody > tr')].forEach((tr, i) => tr.classList.toggle('dt-later', i >= phoneRows.shown)); moreBtn.hidden = n <= phoneRows.shown; moreBtn.textContent = `Show ${Math.min(phoneRows.step, n - phoneRows.shown)} more of ${n - phoneRows.shown}`; }
  render();
  const scroll = h('div', { class: 'dt-scroll', role: 'region', tabindex: '0', 'aria-label': region || caption }, table);
  return h('div', { class: 'dt-wrap' }, sorter ? h('div', { class: 'dt-order' }, h('span', { 'aria-hidden': 'true' }, 'Sort'), sorter, turn) : null, saidOnce, strip, scroll, moreBtn, live, definitions ? h('dl', { class: 'dt-defs' }, definitions.map(([t, d]) => [h('dt', null, t), h('dd', null, d)])) : null);
}

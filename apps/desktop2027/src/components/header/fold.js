// Space-based header folding (NV1-Q3, NV1-S, NA6, NA14, NA15, G2-05). There are NO width thresholds: each step applies only while the
// header actually overflows. Type never shrinks at any step. Order of steps, then the two-row fallback, then wrapping at extreme zoom.
// Ported from the Gate 1C reference runtime (components/shell/assets/shell.js) without the lab-only labels.
export const FOLD_STEPS = Object.freeze(['f-ups', 'f-rh', 'f-cal', 'n-tr', 'tight', 'n-hide', 's-icon', 'tight2', 'tight3']);
export const FOLD_LABEL = Object.freeze({ 'f-ups': 'UPS Center → More', 'f-rh': 'Rules & Help → More', 'f-cal': 'Calendar → More', 'n-tr': 'name shortened', tight: 'spacing step 1', 'n-hide': 'logo only', 's-icon': 'Search icon', tight2: 'spacing step 2', tight3: 'extra spacing step', two: 'two-row fallback', menu: 'one row with Menu', nwrap: 'destinations wrap (zoom reflow)' });
const UTIL_NAME = Object.freeze({ 'f-cal': 'Calendar', 'f-rh': 'Rules & Help', 'f-ups': 'UPS Center' });

/** The approved phone header (Game Day ruling, December 24, 2026, item 4): one row. The nine destinations and the utilities open from Menu; Search, Alerts, the
 *  account and Commissioner stay in the bar. Used only where the two-row header can't hold the destinations. false: it isn't offered, or it doesn't fit either. */
function phoneRow(h, over, apply) {
  if (!h.querySelector('.ush-nav') || !h.querySelector('.ush-menu')) return null;
  FOLD_STEPS.forEach((c) => h.classList.remove(c)); h.classList.remove('two', 'folded'); h.classList.add('is-phone');
  return ['menu'].concat(apply(FOLD_STEPS.filter((c) => !c.startsWith('f-')), over));
}
export function foldHeader(h) {
  FOLD_STEPS.forEach((c) => h.classList.remove(c));
  h.classList.remove('folded', 'ovx', 'two', 'nwrap', 'is-phone');
  if (!h.clientWidth || h.dataset.fold === '0') return [];
  // The page being read folds last, so its name stays marked in the header while there is room (UV1, LV1 boards).
  const here = h.querySelector('.ush-u[aria-current="page"]'), own = here && FOLD_STEPS.find((c) => here.classList.contains(c));
  const steps = own ? FOLD_STEPS.filter((c) => c !== own).toSpliced(FOLD_STEPS.indexOf('s-icon'), 0, own) : FOLD_STEPS;
  const over = () => h.scrollWidth > h.clientWidth;
  const apply = (list, test) => {
    const ap = [];
    for (const c of list) {
      if (!test()) break;
      if ((c === 'n-tr' || c === 'n-hide') && !h.querySelector('.ush-fn')) continue;
      if (c.startsWith('f-')) { if (!h.querySelector('.ush-u.' + c)) continue; h.classList.add('folded'); }
      h.classList.add(c); ap.push(c);
    }
    return ap;
  };
  let ap = apply(steps, over);
  if (over() && h.dataset.two === '1') {
    FOLD_STEPS.forEach((c) => h.classList.remove(c)); h.classList.remove('folded'); h.classList.add('two');
    const brk = h.querySelector('.ush-brk');
    const o2 = () => {
      if (over()) return true;
      const kids = [...h.children].filter((e) => e.offsetWidth && e !== brk);
      const mid = (e) => e.offsetTop + e.offsetHeight / 2;
      const r1 = kids.filter((e) => brk.compareDocumentPosition(e) & 2), r2 = kids.filter((e) => brk.compareDocumentPosition(e) & 4);
      const spread = (a) => (a.length ? Math.max(...a.map(mid)) - Math.min(...a.map(mid)) : 0);
      const half = (h.querySelector('.ush-nav a') ?? h.querySelector('.ush-search')).offsetHeight / 2;   // signed out there are no destinations
      return spread(r1) > half || spread(r2) > half;
    };
    ap = ['two'].concat(apply(steps, o2));
    // WCAG 1.4.10 (200% zoom): if row 1 still cannot hold the destinations and their markers, the destinations wrap instead of overflowing.
    if (o2()) {
      const phone = phoneRow(h, over, apply);
      if (phone) { ap = phone; if (over()) { h.classList.add('nwrap'); ap.push('nwrap'); } } else { h.classList.add('nwrap'); ap.push('nwrap'); }
      if (over()) h.classList.add('ovx');
    }
  } else if (over()) h.classList.add('ovx');
  h.dataset.steps = ap.join(' ');
  const more = h.querySelector('.ush-more');
  if (more) more.classList.toggle('is-here', Boolean(own && h.classList.contains(own)));
  if (more) more.setAttribute('aria-label', 'More: ' + ['f-cal', 'f-rh', 'f-ups'].filter((c) => h.classList.contains(c)).map((c) => UTIL_NAME[c]).join(', '));
  return ap;
}

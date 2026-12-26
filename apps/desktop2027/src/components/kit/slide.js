// Rows that slide on a phone (kit.css): tabs and rows of choices. It brings the chosen one into view after a page is drawn, and says which edge has more,
// so the edge can fade. On a wider window the rows wrap or fit, nothing slides, and none of this shows.
const ROWS = '.kit-tabs, .is-slide';
export function markSlides(root) {
  for (const row of root.querySelectorAll(ROWS)) {
    const mark = () => {
      const max = row.scrollWidth - row.clientWidth, more = max <= 1 ? [] : [row.scrollLeft > 1 ? 'start' : null, row.scrollLeft < max - 1 ? 'end' : null].filter(Boolean);
      if (more.length) row.dataset.more = more.join(' '); else delete row.dataset.more;
    };
    if (!row.dataset.slide) { row.dataset.slide = '1'; row.addEventListener('scroll', mark, { passive: true }); }
    if (!row.querySelector('a, button, input, select')) { if (row.scrollWidth > row.clientWidth + 1) row.tabIndex = 0; else row.removeAttribute('tabindex'); }   // nothing inside to tab to: the row itself takes the keyboard, so the arrows can slide it
    const on = row.querySelector('[aria-current="page"], [aria-pressed="true"]');
    if (on && row.scrollWidth > row.clientWidth + 1) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    mark();
  }
}

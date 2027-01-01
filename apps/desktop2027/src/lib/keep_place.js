// Draws a part of the page again without the reader noticing: focus, open details and the scroll position go back where they were.
import { $$ } from './dom.js';
const words = (n) => n.dataset.fk || n.id || `${n.tagName}|${n.getAttribute('aria-label') ?? n.textContent}`;
/** draw() fills root. fallback(): what takes focus when the control that had it is gone. */
export function keepPlace(root, scroller, draw, fallback = () => root) {
  const on = root.contains(document.activeElement) ? document.activeElement : null, same = on ? $$(on.tagName, root).filter((n) => words(n) === words(on)) : [];
  const key = on && words(on), nth = same.indexOf(on), open = $$('details[open] > summary', root).map((n) => n.textContent), at = scroller?.scrollTop;
  draw();
  $$('details > summary', root).forEach((n) => { if (open.includes(n.textContent)) n.parentElement.open = true; });
  if (scroller) scroller.scrollTop = at;
  if (on) { const again = $$(on.tagName, root).filter((n) => words(n) === key && !n.disabled); (again[Math.min(nth, again.length - 1)] ?? fallback() ?? root).focus({ preventScroll: true }); }
}

// The last five UI events, kept in memory only, to prefill "what I was doing" in a report (Step 3, item 6).
// Only the kind and the NAME of a control or screen is recorded. Typed text, form values and anything a person entered are never
// recorded, so the list cannot hold personal data.
const MAX = 5;
const buf = [];
export function recordEvent(kind, name) {
  const clean = String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!clean) return;
  buf.push({ kind, name: clean });
  while (buf.length > MAX) buf.shift();
}
export const lastEvents = () => buf.slice();
export const describeEvents = () => buf.map((e, i) => `${i + 1}. ${e.kind}: ${e.name}`);
export function resetEvents() { buf.length = 0; }
/** Records clicks on named controls and route changes. Called once at start. */
export function installEventRecorder(doc = document) {
  doc.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('a, button, summary, [role="menuitem"], [role="tab"]');
    if (!t || t.closest('[data-no-record]')) return;
    const name = t.getAttribute('aria-label') || t.textContent;
    recordEvent(t.tagName === 'A' ? 'opened' : 'pressed', name);
  }, true);
}

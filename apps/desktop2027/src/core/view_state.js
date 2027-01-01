// What a reader chose on a page they come back to: the view, filters, order, how many rows and how far they had scrolled. ONE memory for the whole site, kept
// by step of the browser's history, so Back (and Forward) shows a page as it was left while the same page opened by a link starts as it always does.
// It lives in the page's memory for this visit. It belongs to one person: signing out, or somebody else signing in, empties it. It never holds what somebody is
// about to send: bids, offers, lineups, contract moves, forms and windows are never registered here. A builder adds a view in one of three ways:
//   viewState(name, start)   choices a view keeps itself: { now, put(changes) }. `now` is what was chosen here before, or start.
//   followState(name, x)     choices a file already keeps for the visit in one object or Map: put back as they were when the reader returns to that step.
//   nothing at all           a DataTable's order, every scrolling region and open details take part by themselves.
import { onWhose, whose } from './whose.js';

const steps = new Map(), followed = new Map(), begun = new Map(), MOST = 60;   // MOST: steps remembered; the oldest go first
let step = null, left = '';   // left: the address the reader is leaving
const memory = (id) => { if (!steps.has(id)) { steps.set(id, { y: null, views: new Map(), scrolls: new Map(), open: [], state: null, before: null }); if (steps.size > MOST) steps.delete(steps.keys().next().value); } return steps.get(id); };
const copy = (v) => { try { return structuredClone(v); } catch { return undefined; } };   // something that can't be copied isn't remembered

/** One view's choices at this step. put() keeps only the names start has, so a view can't leave anything else behind. */
export function viewState(name, start) {
  const at = step, was = at ? memory(at).views.get(name) : undefined, now = { ...start, ...(was === undefined ? null : copy(was)) };
  return { now, back: was !== undefined, put(changes) {
    Object.assign(now, Object.fromEntries(Object.keys(start).filter((k) => Object.hasOwn(changes, k)).map((k) => [k, changes[k]])));
    if (at && steps.has(at)) { const c = copy(now); if (c === undefined) memory(at).views.delete(name); else memory(at).views.set(name, c); }   // a page that finishes late still writes to its own step
  } };
}
/** x: a plain object or a Map its file keeps for the visit. Its contents change, never the object itself. */
export function followState(name, x) { followed.set(name, x); begun.set(name, contents(x)); return x; }
function contents(x) { return copy(x instanceof Map ? new Map(x) : { ...x }); }
function putBack(x, was) { if (x instanceof Map) { x.clear(); for (const [k, v] of was) x.set(k, v); } else { for (const k of Object.keys(x)) if (!Object.hasOwn(was, k)) delete x[k]; Object.assign(x, was); } }

/** The router has a new address; the old page is still on the screen. id: this history step's own name. isNew: it was opened just now, by a link. -> whether the reader has been here before. */
export function enterStep(id, root, isNew = false) {
  stopWaiting(); const from = step && steps.has(step) ? { id: step, at: left } : null;
  if (step && step !== id && steps.has(step)) { const m = memory(step); m.state = new Map([...followed].map(([k, x]) => [k, contents(x)]).filter(([, v]) => v !== undefined)); m.open = openOnes(root); }
  const back = steps.has(id), m = memory(id); if (back) { steps.delete(id); steps.set(id, m); }
  if (back && step !== id && m.state) for (const [k, v] of m.state) if (followed.has(k)) putBack(followed.get(k), copy(v));
  if (isNew && !back && from) m.before = from.at ? from : memory(from.id).before;   // no address left behind: the same step was started over in place
  step = id; return back;
}
/** A link that says "Back to …": when that page is behind this one in the browser's own history, goes back to it, as it was left. -> whether it did. */
export function backTo(href) {
  let n = 1; for (let b = step && steps.has(step) ? memory(step).before : null; b; b = steps.has(b.id) ? memory(b.id).before : null, n += 1) if (b.at === href) { history.go(-n); return true; }
  return false;
}
/** A page just opened by a link stands where the browser now has it. */
export function startHere() { if (step) memory(step).y = scrollY; }
/** Nothing anybody chose is left, and every file's own choices are as they were when the page loaded. */
export function forgetSteps() { stopWaiting(); steps.clear(); for (const [k, x] of followed) if (begun.get(k) !== undefined) putBack(x, copy(begun.get(k))); }

// ---------- how far the reader had scrolled, the page and any region in it ----------
const quote = (s) => s.replace(/["\\]/g, '\\$&'), called = (n) => (n.id ? `[id="${quote(n.id)}"]` : n.getAttribute('aria-label') ? `${n.tagName.toLowerCase()}[aria-label="${quote(n.getAttribute('aria-label'))}"]` : n.classList.length ? `${n.tagName.toLowerCase()}.${[...n.classList].map((c) => CSS.escape(c)).join('.')}` : null);
/** The details in the page by name: their own, or the words on them. A menu that drops down isn't one: it opens closed. */
const parts = (root) => { const seen = new Map(); return [...root.querySelectorAll('details')].filter((d) => !d.classList.contains('fo-menu')).map((d) => { const k = d.dataset.more ?? (d.id ? `#${d.id}` : d.querySelector('summary')?.textContent ?? ''), n = 1 + (seen.has(k) ? seen.get(k) : 0); seen.set(k, n); return [d, `${n} ${k}`]; }); };
const openOnes = (root) => (root ? parts(root).filter(([d]) => d.open).map(([, k]) => k) : []);
let waiting = null;   // where the page still has to get to, while its content is arriving
function stopWaiting() { waiting?.end(); waiting = null; }
/** Once, at the start: listens to every scroll in the page, and to its "Back to" links. */
export function watchPage(root) {
  addEventListener('hashchange', (e) => { left = e.oldURL ? new URL(e.oldURL).hash : ''; });   // heard before the router, which starts after this
  root.addEventListener('click', (e) => { const a = e.target.closest?.('a[data-back]'); if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && backTo(a.getAttribute('href'))) e.preventDefault(); });
  addEventListener('scroll', () => { if (step && !waiting) memory(step).y = scrollY; }, { passive: true });
  root.addEventListener('scroll', (e) => {
    const n = e.target; if (!step || waiting || n === root || !(n instanceof Element) || !n.isConnected || n.closest('.udlg-layer')) return;
    const key = called(n); if (!key) return; const nth = [...root.querySelectorAll(key)].indexOf(n); memory(step).scrolls.set(`${nth} ${key}`, [n.scrollLeft, n.scrollTop]);
  }, { passive: true, capture: true });
}
function scrollTo_(root, wanted) {   // -> whether everything is where it was
  let done = true;
  for (const [key, [left, top]] of wanted.scrolls) { const at = key.indexOf(' '), n = root.querySelectorAll(key.slice(at + 1))[Number(key.slice(0, at))]; if (!n) { done = false; continue; } if (Math.abs(n.scrollLeft - left) > 1) n.scrollLeft = left; if (Math.abs(n.scrollTop - top) > 1) n.scrollTop = top; if (Math.abs(n.scrollLeft - left) > 1 || Math.abs(n.scrollTop - top) > 1) done = false; }
  if (wanted.y !== null) { if (Math.abs(scrollY - wanted.y) > 1) scrollTo(0, wanted.y); if (Math.abs(scrollY - wanted.y) > 1) done = false; }
  return done;
}
/** After the same step was drawn again (new data came in): regions inside the page go back where they were. The page itself is the caller's. */
export function keepScrolls(root) { if (step) scrollTo_(root, { y: null, scrolls: memory(step).scrolls }); }
const WAIT_MS = 6000, HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
/** Back on a page: opens what was open and goes to the same place, again as its content arrives, until the reader takes over. */
export function returnTo(root) {
  if (!step) return; const m = memory(step), wanted = { y: m.y === null ? 0 : m.y, scrolls: new Map(m.scrolls) };
  const open = () => { for (const [d, k] of parts(root)) if (m.open.includes(k) && !d.open) d.open = true; };
  open(); if (scrollTo_(root, wanted)) return;
  const at = step, look = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (step === at && waiting === mine) { open(); if (scrollTo_(root, wanted)) stopWaiting(); } }); });
  let frame = 0; const timer = setTimeout(() => stopWaiting(), WAIT_MS), hands = () => stopWaiting();
  const mine = waiting = { end() { look.disconnect(); clearTimeout(timer); cancelAnimationFrame(frame); HANDS.forEach((k) => removeEventListener(k, hands, true)); if (step === at) memory(at).y = scrollY; } };
  HANDS.forEach((k) => addEventListener(k, hands, { capture: true, passive: true })); look.observe(root, { childList: true, subtree: true });
}

// One person's choices are never shown to the next. What was chosen before anybody had signed in may stay with the person who then does.
let was = whose(); onWhose((now) => { if (was) forgetSteps(); was = now; });

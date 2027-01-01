// Hash router. #/<screen-id>; no history API tricks, no server rules needed on a static host.
// Each screen is defined with defineScreen(), which refuses a missing data tier, so no route can render without its ribbon.
import { requireTier } from './tier.js';
import { movedPage } from '../data/moved_pages.js';
const screens = new Map();
export function register(screen) { if (screens.has(screen.id)) throw new Error(`router: duplicate screen ${screen.id}`); screens.set(screen.id, screen); }
export const screenIds = () => [...screens.keys()];
export const getScreen = (id) => screens.get(id) || null;
export function parseHash(hash) {
  const m = /^#\/([a-z0-9-]*)/i.exec(hash || '');
  return m && m[1] ? m[1].toLowerCase() : 'home';
}
/** Resolves a hash to a screen definition (the "not found" screen when unknown). Throws if the screen has no valid tier. */
export function resolve(hash) {
  const id = parseHash(hash);
  const s = screens.get(id) || screens.get('not-found');
  requireTier(s.tier, `screen "${s.id}"`);
  return s;
}
export function startRouter(onChange) {
  // a page that moved is opened where it is now, and the address says so; Back still goes to the page before it
  const go = () => { const to = movedPage(location.hash); if (to) history.replaceState(history.state, '', to); return onChange(resolve(location.hash), parseHash(location.hash)); };
  addEventListener('hashchange', go);
  go();
  return go;
}

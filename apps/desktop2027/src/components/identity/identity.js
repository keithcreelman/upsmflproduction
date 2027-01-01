// Identity slot: logo first, labeled initials as fallback. Default builds contain no art; private review builds load pinned candidate assets.
// Artwork is never recolored, filtered or masked (T4).
//
// Props: Identity({ franchise: {id,name}, slot: 'headerLogo'|'accountMark'|'tableCell'|'matchupBand'|'homeSpotlight'|'eventBroadcast' })
// States: initials (default, no artwork) | art (manifest has an image for this franchise)
import { h } from '../../lib/dom.js';
import { REVIEW_FRANCHISES } from '../../data/identity_review.js';
import { initialsOf } from '../../format/index.js';

export const SLOTS = Object.freeze({ headerLogo: 'header-logo', accountMark: 'account-mark', tableCell: 'table-cell', matchupBand: 'matchup-band', homeSpotlight: 'home-spotlight', eventBroadcast: 'event-broadcast', standingsMark: 'standings-mark', franchiseLockup: 'franchise-lockup', franchiseBanner: 'franchise-banner' });
export const SLOT_FAMILY=Object.freeze({headerLogo:'large',accountMark:'large',tableCell:'small',standingsMark:'large',matchupBand:'primary',homeSpotlight:'primary',eventBroadcast:'primary',franchiseLockup:'lockup',franchiseBanner:'banner'});
// The short codes on the approved boards, each tied to the name it was drawn for: after a rename the plain initials show until a new code is approved.
const CODES = Object.freeze({ 'C-Town Chivalry': 'CTC', HammerTime: 'HT', 'Blake Bombers': 'BB', 'Pure Greatness': 'PG', 'Real Deal Creel': 'RDC', Hawks: 'HWK', CBP: 'CBP', 'Cleon Ca$h': 'CC', 'L.A. Looks': 'LAL', 'Sex Manther': 'SM', Gride: 'GRI', 'The Long Haulers': 'LH' });
const LIME = 'Real Deal Creel';   // its approved colors; no other franchise has any yet
/** A franchise's short code, as its mark shows it where there is no artwork. */
export const codeFor = (name) => (Object.hasOwn(CODES, name) ? CODES[name] : initialsOf(name));
let manifest = { version: 0, franchises: {} };
/** Reads the optional identity manifest from window.__UPS_IDENTITY__ (a script the page loads; never a request). Missing or invalid means
 *  "no artwork": never an error. The stamped review mode is explicitly not V12 approval. */
export function loadIdentityManifest(win = typeof window === 'undefined' ? null : window) {
  const j = win && win.__UPS_IDENTITY__;
  manifest = { version: 0, franchises: {} };
  if (!j && win?.__UPS_BUILD__?.artwork === 'review') manifest = {version: 1, franchises: REVIEW_FRANCHISES};
  if (j && typeof j === 'object' && j.franchises && typeof j.franchises === 'object') manifest = { version: Number.isInteger(j.version) ? j.version : 0, franchises: j.franchises };
  return manifest;
}
export const manifestSize = () => Object.keys(manifest.franchises).length;
export function setIdentityManifestForTest(m) { manifest = m; }

export function Identity({ franchise, slot = 'accountMark', optional = false }) {
  if (!SLOTS[slot]) throw new Error(`Identity: unknown slot ${slot}`);
  const name = (franchise && franchise.name) || 'Franchise not identified';
  const art = franchise && manifest.franchises[franchise.id];
  const cls = `u-ident u-ident-${SLOTS[slot]}`;
  const root = document.documentElement;
  const theme = root.classList.contains('ups-theme-hc') ? 'hc' : root.classList.contains('ups-theme-dark') ? 'dark' : root.classList.contains('ups-theme-light') ? 'light' : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const src = art?.[SLOT_FAMILY[slot]]?.[theme] || art?.large?.[theme] || art?.src;
  const fallback = () => h('span', { class: `${cls} u-init${name === LIME ? ' is-lime' : ''}`, role: 'img', 'aria-label': `${name} (initials; artwork not available)`, title: 'Initials · artwork not available' }, codeFor(name));
  if (typeof src === 'string' && /^\.?\/?identity\/[A-Za-z0-9_.-]+\.(svg|png|webp)$/.test(src)) {
    const img = h('img', {alt:'',on:{error:()=>img.parentElement?.replaceWith(fallback())}});
    img.src=src;
    return h('span', { class: `${cls} is-art`, role: 'img', 'aria-label': `${name} logo` }, img);
  }
  return optional ? null : fallback();
}

// The data tier. ONE module owns it (Gate 2 proposal §4, C2-Q5). Every screen carries a ribbon naming the tier of the data it shows.
//   Simulated                    fixtures made for the test site; always labeled
//   Verified read-only           public league data checked against its source (not available in F0)
//   Authorized test transaction  the test league only, with the commissioner's go for each write (not available in F0)
// F0 only ever shows Simulated: setting any other tier throws. A screen without a valid tier cannot be defined or rendered.
export const TIERS = Object.freeze({
  simulated: Object.freeze({ id: 'simulated', code: 'T0', label: 'Simulated', short: 'Simulated data', detail: 'Every figure on this page is a made-up sample. Nothing here comes from the league.' }),
  verified: Object.freeze({ id: 'verified', code: 'T1', label: 'Verified read-only', short: 'Verified read-only data', detail: 'Public league data, checked against its source. You can look; nothing here changes the league.' }),
  authorized: Object.freeze({ id: 'authorized', code: 'T2', label: 'Authorized test transaction', short: 'Authorized test transaction', detail: 'Actions here run only in the test league, and only after each one is approved.' }),
});
export const F0_ALLOWED = Object.freeze(['simulated']);
let allowed = F0_ALLOWED;

export function isValidTier(id) { return Object.prototype.hasOwnProperty.call(TIERS, id); }
/** Returns the tier record or throws. Used by the router, the ribbon and every screen definition. */
export function requireTier(id, who = 'screen') {
  if (!isValidTier(id)) throw new Error(`${who}: a data tier is required (one of ${Object.keys(TIERS).join(', ')}); got ${String(id)}`);
  if (!allowed.includes(id)) throw new Error(`${who}: tier "${id}" is not available in this build (allowed: ${allowed.join(', ')})`);
  return TIERS[id];
}
/** Defines a screen. Refuses a missing or disallowed tier, so a screen that could render without a ribbon cannot exist. */
export function defineScreen(def) {
  if (!def || !def.id || typeof def.render !== 'function') throw new Error('defineScreen: id and render are required');
  requireTier(def.tier, `screen "${def.id}"`);
  return Object.freeze({ ...def });
}
/** For the test of the guard only; production code never widens the allowed set in F0. */
export function __setAllowedForTest(list) { allowed = list; }
export const currentBuildTiers = () => allowed.slice();

// The one clock for every rule that opens, closes or locks by time. The league server says what time it is; from then on this only counts what has passed,
// so a computer whose clock is wrong, or is changed while the page is open, can't unlock a player or reopen a window.
// Until the server has said the time, leagueNow() falls back to the computer's clock for showing things, and lockTime() says null: nothing may be judged open or started by it.
const connected = () => globalThis.__UPS_BUILD__?.network === 'read-only';
export function createClock({ wall = () => Date.now(), timer = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now()) } = {}) {
  let at = null, wall0 = 0, timer0 = 0;
  // Both are counted and the larger wins: a sleeping computer can stop the timer, and a clock set back would otherwise give time back.
  const passed = () => Math.max(0, wall() - wall0, timer() - timer0);
  return {
    /** unix: the server's time in seconds. Returns whether it was usable. */
    sync(unix) { const n = Number(unix); if (!(n > 1e9 && n < 4e9)) return false; at = n * 1000; wall0 = wall(); timer0 = timer(); return true; },
    now: () => (at === null ? null : at + passed()),
    clear() { at = null; },
  };
}
const clock = createClock();
export const syncLeagueClock = (unix) => clock.sync(unix);
export const clearLeagueClock = () => clock.clear();   // for tests
/** Milliseconds, the server's time once it is known. For showing things. */
export const leagueNow = () => clock.now() ?? Date.now();
/** Milliseconds for a rule, or null on the connected site when the server hasn't said the time. A dated copy sends nothing and has no server, so there the computer's clock is used. */
export const lockTime = () => clock.now() ?? (connected() ? null : Date.now());
/** A time taken on this computer's clock, said on the league's. Used for when something was read, so its age and its date don't depend on the computer either. */
export const onLeagueClock = (ms) => (Number.isFinite(ms) && clock.now() !== null ? Math.round(ms + clock.now() - Date.now()) : ms);

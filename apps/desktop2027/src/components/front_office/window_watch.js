// A contract choice that opens or closes while the page is open: the page is drawn again at that minute and says what closed, so an expired choice never stays on show (R-12, approved December 31, 2026).
// The check that matters is still made again when anything is sent. A dated copy is judged by its data's own time, which doesn't move, so it has nothing to wait for.
import { leagueNow } from '../../live/league_clock.js';
import { nowOr } from '../../data/today.js';
import { actionsOf } from './action_states.js';
import { say } from './desk.js';

const NAME = { mym: 'MYM', extend: 'extension', tag: 'tag', rs: 'restructure' }, LONGEST = 30 * 60e3;   // a computer that slept, or a timer that ran slow, is caught within half an hour, and at once when the page is looked at again
const all = (d) => d.team.rows.flatMap((r) => actionsOf(d, r)), open = (d) => new Map(all(d).filter((a) => a.st === 'open' && a.to).map((a) => [`${a.r.id}|${a.k}|${a.to}`, a]));
/** The next time any choice of this team's opens or closes, or null. */
export const nextChange = (d) => all(d).flatMap((a) => [a.from, a.to]).filter((t) => Number.isFinite(t) && t > d.now).reduce((a, b) => (a === null || b < a ? b : a), null);
/** What was open and has closed since: "Dak Prescott’s MYM window has closed." A plan that used one says so itself, on the plan. */
export function closedWords(before, d) {
  const gone = [...before.values()].filter((a) => a.to <= d.now); if (!gone.length) return ''; const one = (a) => `${a.r.name}’s ${NAME[a.k] ?? 'contract'} window`;
  const planned = gone.filter((a) => d.inPlan(a.r.id)); return `${gone.length > 2 ? `${gone.length} contract windows have` : `${gone.map(one).join(' and ')} ${gone.length === 1 ? 'has' : 'have'}`} closed.${planned.length ? ` ${planned.map((a) => a.r.name).join(', ')}: check your plan, because a move that has closed no longer counts.` : ''}`;
}
/** get: the page as it stands. refresh: draws it again. set() after every drawing; stop() when the page is left. moves: false for a dated copy. */
export function watchWindows({ get, refresh, on = () => true, now = leagueNow, moves = nowOr(0) > 0, wait = setTimeout, clear = clearTimeout }) {
  let timer = null, busy = false;
  const check = () => { timer = null; if (!on()) return; const d = get(), t = nextChange(d); if (t === null || now() < t) return set(); const before = open(d); busy = true; refresh(); busy = false; const words = closedWords(before, get()); if (words) say(words); set(); };
  function set() { if (!moves || busy) return; if (timer !== null) clear(timer); timer = null; const t = nextChange(get()); if (t !== null) timer = wait(check, Math.max(250, Math.min(LONGEST, t - now() + 250))); }
  return { set, check: () => { if (moves) { if (timer !== null) clear(timer); check(); } }, stop: () => { if (timer !== null) clear(timer); timer = null; } };
}

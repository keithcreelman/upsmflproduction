// Whether the person signed in is the commissioner. The league says so (/api/me answers is_commish for the sign-in it was sent), and the team has to be the
// commissioner's own. Both have to agree, for the same sign-in, on an answer read during this visit. Anything else is no: not signed in, still checking, no
// answer, an odd answer, another team, or a team someone chose to look at.
// This decides what the page draws. It protects nothing by itself: the league server has to check the sign-in again on every commissioner read and change.
import { SIGN_IN_KEY } from './phone.js';

export const COMMISSIONER_TEAM = '0008';
/** The league's answer, read strictly. A name, a number or a word that looks like yes is not yes. */
export const saysCommissioner = (r, team) => team === COMMISSIONER_TEAM && r?.status === 200 && r.body !== null && typeof r.body === 'object' && r.body.configured === true && r.body.is_commish === true && r.body.franchise_id === team;

/** session: src/live/session.js. ask() -> { status, body }: /api/me with the sign-in in it and nothing else. listen: the window's addEventListener. */
export function createCommissioner({ session, ask, listen = null }) {
  let team = '', turn = 0; const told = new Set();
  const set = (next) => { if (team === next) return; team = next; for (const fn of told) fn(team !== ''); };
  /** True only while the very sign-in that was proven is still the one signed in. */
  const proven = () => { const s = session.current(); return team !== '' && s.signedIn === true && s.fid === team; };
  async function look(s) {
    const mine = ++turn; set('');   // whatever was proven before was about an earlier check
    if (!s.signedIn || s.fid !== COMMISSIONER_TEAM) return;
    let r = null; try { r = await ask(); } catch { /* no answer is no */ }
    const now = session.current();
    if (mine === turn && now.signedIn === true && now.fid === s.fid && saysCommissioner(r, s.fid)) set(s.fid);
  }
  session.subscribe(look);
  // signed out, or signed in as someone else, in another tab of this browser
  listen?.('storage', (e) => { if (e.key === SIGN_IN_KEY || e.key === null) { turn++; set(''); } });   // session.js signs this tab out, or checks the new sign-in
  return Object.freeze({ proven, subscribe: (fn) => { told.add(fn); return () => told.delete(fn); } });
}

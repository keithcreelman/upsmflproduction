// Who is here, and whose team is on the screen. Two different things, kept apart (approved Home board f08, Shell board f08, UV1-Q3):
//   sample    the made-up build: no league, no sign-in
//   own       signed in, and the page shows that owner's own team
//   viewing   signed in, and the page shows somebody else's team. The header keeps the person's own identity; a band says whose team it is
//   guest     nobody is signed in, and a person chose a team to look at
//   out       nobody is signed in and no team was chosen: no page may say a team is theirs
// Pure, so a test can prove it. `team` is only what a team page draws; it is never the reader's own unless mode is 'own' or 'sample'.
export function viewerOf({ league, session = null, looking = false, franchiseId = '' }) {
  if (!league) return Object.freeze({ mode: 'sample', me: '', team: franchiseId, checking: false });
  const me = session?.signedIn ? session.fid || '' : '', checking = session?.state === 'checking';
  if (me) return Object.freeze({ mode: franchiseId === me ? 'own' : 'viewing', me, team: franchiseId, checking });
  return Object.freeze({ mode: looking ? 'guest' : 'out', me: '', team: franchiseId, checking });
}
/** Pages that draw one team. Signed out, with no team chosen, the band under the header says which one they show. */
export const TEAM_PAGES = Object.freeze(['front-office', 'game-day', 'market', 'rookie-draft', 'auctions', 'players']);
/** Signed out with no team chosen, a page that is only about one team asks which one. It never opens on somebody's team by itself (Keith, Dec 27, 2026).
 *  Pages about the whole league (scoreboard, playoffs, results, history, rooms) open as they are, and so do the ones that ask for the sign-in themselves (My bids, Offers). */
export function asksWhose(viewer, hash) {
  if (viewer.mode !== 'out' || viewer.checking) return false;
  const [area, page = '', more = ''] = (hash || '').replace(/^#\//, '').split('?')[0].split('/');
  return area === 'front-office' || (area === 'market' && !['results', 'my-bids'].includes(page) && !(page === 'trade-war-room' && ['offers', 'trade-block', 'history'].includes(more))) || (area === 'game-day' && ['', 'my-matchups', 'matchup', 'lineup'].includes(page)) || (['auctions', 'rookie-draft'].includes(area) && ['', 'prepare'].includes(page));
}
/** Whether the band is drawn over this page, and which: 'viewing', 'guest', 'out' or null. */
export function bandFor(viewer, page) {
  if (viewer.mode === 'viewing' || viewer.mode === 'guest') return viewer.mode;
  return viewer.mode === 'out' && !viewer.checking && TEAM_PAGES.includes(page) ? 'out' : null;
}
/** What is private to an owner and is never on a page about their team for anyone else (UV1-Q2). */
export const PRIVATE_TO_OWNER = Object.freeze(['Alerts and what they have to do', 'Watchlist', 'Cap plan scenarios and notes', 'Auction proxy maximums', 'Draft board, queue and mock drafts', 'Pending blind bids, and how many', 'Trade offers']);

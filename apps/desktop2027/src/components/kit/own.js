// Whose team the page is about, in words. Choosing a team to look at doesn't make it the reader's: "your" is said only to the signed-in owner of that team
// (ruled Dec 27, 2026). Everybody else reads "this team's". What a reader keeps for themself (a plan, a watchlist, a view) is still theirs.
import { session } from './act.js';
export const isOwn = (id) => { const s = session(); return s.signedIn && s.fid === id; };
/** The first words for the owner, the second for anybody else. */
export const ownOr = (id, mine, theirs) => (isOwn(id) ? mine : theirs);
/** A tab that says "My" for its owner, and only what it is for anybody else. The address stays the same. */
export const tabFor = (id) => (name) => ownOr(id, name, { 'My picks': 'Picks', 'My board': 'Board', 'My Matchups': 'Matchups', 'My Calendar': 'Team calendar', 'My results': 'Team results' }[name] ?? name);
/** "Your 2027 picks" for the owner, "This team’s 2027 picks" for anybody else. For text whose only claim is "your". */
export const your = (id, text) => ownOr(id, text, text.replace(/\bYour\b/g, 'This team’s').replace(/\byour\b/g, 'this team’s'));

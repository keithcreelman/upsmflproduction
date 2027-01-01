// What is on the screen now: the address, the team, the person signed in and the league data the page was drawn from. A window that starts a move takes a note
// of it when it opens, and the note is compared again right before anything is checked and right before anything is sent. Any difference means no.
// It reads each of them when asked instead of waiting to be told: the browser changes the address before it tells the page (Back does), and a press can land between the two.
import { state } from './app_state.js';
import { whose } from './whose.js';
import { LEAGUE } from '../data/league_now.js';

let turn = 0;   // goes up at every arrival, so Home and back to the same address is not the same visit
const marks = new WeakMap();
/** What a move rests on in the league's data: the season, the week, who is on which roster and the contracts. Live scores change every half minute and aren't in it. */
export function dataMark(league) {
  if (!league) return '';
  if (!marks.has(league)) marks.set(league, JSON.stringify([league.season, league.contracts?.season ?? null, league.rosters?.week ?? null, league.rosters?.rows ?? null, league.contracts?.rows ?? null, league.contracts?.summaries ?? null]));
  return marks.get(league);
}
export const hereNow = () => Object.freeze({ turn, address: globalThis.location?.hash ?? '', team: state.franchiseId, who: whose(), data: dataMark(LEAGUE) });
/** Another page, another team or another person since the note was taken. No note at all is the same as a wrong one. */
export function movedOn(from) {
  const now = hereNow(); if (!from || typeof from !== 'object') return 'page';
  return from.turn !== now.turn || from.address !== now.address ? 'page' : from.who !== now.who ? 'person' : from.team !== now.team ? 'team' : null;
}
const WHY = Object.freeze({ page: 'You left the page this was opened on.', person: 'Who is signed in changed after this was opened.', team: 'The team on the page changed after this was opened.', data: 'The league’s rosters or contracts were updated after this was opened.' });
/** Why nothing may be checked or sent from something that took `from`, in words, or null when it still belongs to what is on the screen. */
export function notHere(from) {
  const why = movedOn(from) ?? (from.data === dataMark(LEAGUE) ? null : 'data');
  return why && `${WHY[why]} Open it again from the page to go on.`;
}
/** A page has opened, or the same one was opened again. */
export const arrived = () => { turn += 1; };

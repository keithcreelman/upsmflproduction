// The next several weeks side by side, for any list of players: a roster's, the market's or a comparison's (R-13, approved December 31, 2026). It knows nothing about rosters or franchises.
//   weeksAhead({first, last, count, of}) -> {weeks, line(player, week), average(player), cell(player, week)}
//     first  the first week shown. last: the last week of the UPS season: a week after it is never shown, and how many are missing is in `after`
//     of(player, week) -> {game: {opponent, home}, bye, allows, adjusted} or null. allows and adjusted: {rank, of, perGame}, what that team gives up to the player's position
// Every rank in a row is the one known when the first of the weeks began, so the row is measured one way. It describes what teams have given up. It never recommends a starter.
import {h} from '../../lib/dom.js';
import {halfUpText} from '../../data/half_up.js';

const GIVES=['Allows little','Below average','Average','Above average','Allows a lot'];
/** Which fifth of the league: 5 gives up the most. */
export const fifthOf=a=>Math.max(1,Math.ceil((a.of-a.rank+1)/a.of*5)),givesOf=a=>GIVES[fifthOf(a)-1];
/** The raw rank on its color, 1 gives up the most. The words are on it for a screen reader and a pointer, so color is never the only sign. */
export const RankChip=a=>h('span',{class:'mx-chip is-f'+fifthOf(a),title:`${givesOf(a)}: ${a.rank} of ${a.of}, where 1 gives up the most`},String(a.rank),h('span',{class:'sr-only'},` of ${a.of}, ${givesOf(a).toLowerCase()}`));
/** "vs GB" or "at GB". */
export const against=g=>`${g.home?'vs':'at'} ${g.opponent}`;
export function weeksAhead({first,last,count=4,of}){
 const all=first==null?[]:Array.from({length:count},(_,i)=>first+i),weeks=all.filter(w=>w<=last),line=(p,w)=>of(p,w);
 return Object.freeze({weeks,after:all.filter(w=>w>last),line,
  /** A plain average of what these opponents give up a game to his position, and how many games are in it. No weighting: it isn't a rating. */
  average(p){const got=weeks.map(w=>line(p,w)?.allows).filter(Boolean);return got.length?{value:got.reduce((a,x)=>a+x.perGame,0)/got.length,games:got.length}:null;},
  cell(p,w){const x=line(p,w),gray=t=>h('span',{class:'rp-few'},t);if(!x)return gray('No game');if(!x.game)return gray(x.bye?'Bye':'Not known');
   return [h('b',null,against(x.game)),' ',x.allows?RankChip(x.allows):null,h('small',{class:'rp-b'},x.allows?`adjusted ${x.adjusted?x.adjusted.rank:'–'}`:'no rank yet')];}});
}
export const allowedText=v=>halfUpText(v);

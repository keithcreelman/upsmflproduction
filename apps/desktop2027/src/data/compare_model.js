// What Compare may set side by side, and what it may call highest. Pure data, no page code.
// Each column is a player in a season. "Highest" is a printed fact: it is used only when every column is the same season and the same position,
// or on a row that already compares each player with his own position. Salary and contract rows are never marked: cheaper or longer isn't better by itself.
import {halfUp} from './half_up.js';
import {sameScoring,changesBetween} from './scoring_seasons.js';

export const GROUPS=Object.freeze([['production','Production'],['consistency','Consistency'],['opportunity','Opportunity'],['value','Value'],['contract','Contract'],['next','What’s next'],['dynasty','Dynasty']]);
export const LAYOUTS=Object.freeze([['balanced','Balanced',['production','consistency','value','contract']],['production','Production',['production','consistency','opportunity']],['contract','Contract',['value','contract','dynasty']],['all','Everything',GROUPS.map(g=>g[0])]]);
const KEYS=new Set(GROUPS.map(g=>g[0]));
/** The groups that are open, read back from storage. The balanced ones when nothing usable was kept. */
export const readOpen=v=>Array.isArray(v)?[...new Set(v.filter(k=>KEYS.has(k)))]:[...LAYOUTS[0][2]];
export const layoutOf=open=>LAYOUTS.find(([,,g])=>g.length===open.length&&g.every(k=>open.includes(k)))?.[0]??null;
/** Which columns hold the best figure. -> Set of positions in the list; empty when there is nothing to call best. */
export function leaders(values){const got=values.filter(v=>v!==null&&v!==undefined);if(got.length<2||new Set(got).size<2)return new Set();const most=Math.max(...got);return new Set(values.flatMap((v,i)=>v===most?[i]:[]));}
/** columns: [{id, season, pos}] → what kind of comparison it is. */
export function kindOf(columns){
 const seasons=new Set(columns.map(c=>c.season)),positions=new Set(columns.map(c=>c.pos)),players=new Set(columns.map(c=>c.id));
 const samePosition=positions.size===1,sameSeason=seasons.size===1,years=[...seasons];
 return {samePosition,sameSeason,onePlayer:players.size===1&&columns.length>1,sameRules:years.every(y=>sameScoring(y,years[0])),highlights:samePosition&&sameSeason,changes:sameSeason?[]:changesBetween(Math.min(...years),Math.max(...years))};
}
/** One list order with a player moved one place, or swapped for another. */
export function shift(ids,id,by){const i=ids.indexOf(id),to=i+by;if(i<0||to<0||to>=ids.length)return ids;const out=ids.slice();out.splice(i,1);out.splice(to,0,id);return out;}
/** The two columns focus starts with: the first two picked, or one player's last two seasons. seasonsOf(id): his seasons, newest first. */
export function firstFocus(ids,season,seasonsOf){
 if(ids.length>1)return [{id:ids[0],season},{id:ids[1],season}];if(!ids.length)return null;
 const mine=seasonsOf(ids[0]);return [{id:ids[0],season:mine[0]??season},{id:ids[0],season:mine[1]??mine[0]??season}];
}
/** a − b to one decimal, or null when either isn't known. */
export const difference=(a,b)=>a===null||a===undefined||b===null||b===undefined?null:halfUp(a-b);
/** The facts the lead line names. Points per $1,000 is a plain number: never marked and not here (profile answers, round 3, December 23, 2026). */
export const LEADS=Object.freeze({position:'Strongest against his own position',later:'Lowest salary next season',ppg:'Highest PPG'});

// Which season a restructure, extension or tag made today would be for, and whether the off-season is open. Pure data, nothing guessed.
//
// UPS opens its off-season before MFL opens its next season. Until MFL does, its contracts still show the season just played, so the next season's
// salaries are each contract's later years. `ahead` is 1 then and 0 once MFL's own season is the one being planned.
import {weekOneDay,SEASON_WEEKS} from './cap_cut.js';
/** The moment the league set for each off-season to open. A season that isn't here hasn't been set. 2027: Friday, January 8, 8:00 PM Eastern. */
export const OPENINGS=Object.freeze({2027:Object.freeze({at:Date.UTC(2027,0,9,1),day:'2027-01-08',time:'20:00'})});
const DAY=86400000;
const start=(s,season,key)=>s.calendar?.rows?.find(r=>r.season===season&&r.key===key&&r.start)?.start??null;
/** today: Eastern date. asOf: seconds. -> {season, ahead, opens, open, deadline}   open: true, false, or null when nobody has set the date */
export function offseasonOf(snapshot,today,asOf){
 const now=snapshot.season,last=start(snapshot,now,'contractDeadline'),ahead=today>(last??weekOneDay(now))?1:0,season=now+ahead,opens=OPENINGS[season]??null;
 return Object.freeze({season,ahead,opens,open:ahead===0?true:opens?asOf*1000>=opens.at:null,deadline:start(snapshot,season,'contractDeadline')});
}
/** Finished weeks for a cut's price: all of them once Week 17 is over, whatever week MFL still shows. */
export const weeksFinished=(season,today,shown)=>Date.parse(today)>=Date.parse(weekOneDay(season))+SEASON_WEEKS*7*DAY?SEASON_WEEKS:shown;
/** The one sentence for a move MFL can't take yet. It says nothing about whether a request would be kept: the league hasn't decided that. */
export const notOpenYet=season=>'The league can’t record '+season+' contracts until MFL opens the '+season+' season.';
/** Players this team cut from the first day of the auction on. Their charges land next season; the amounts aren't in the league data. */
export function cutsAhead(snapshot,franchiseId,dayOf){
 const auction=start(snapshot,snapshot.season,'freeAgentAuction');
 if(!snapshot.transactions||!auction)return null;
 const names=new Map([...(snapshot.market?.rows??[]),...(snapshot.transactions.players??[]),...(snapshot.rosters?.rows??[])].map(p=>[p.playerId,p.name]));
 return snapshot.transactions.rows.filter(m=>m.franchiseId===franchiseId&&['freeAgent','blindBid','commissioner'].includes(m.kind)&&dayOf(m.at)>=auction)
  .flatMap(m=>m.removed.filter(x=>x[0]==='p').map(x=>({id:x.slice(1),name:names.get(x.slice(1))??null,day:dayOf(m.at)})));
}

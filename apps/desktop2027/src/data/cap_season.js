// Which season a restructure, extension or tag made today would be for, and whether the off-season is open. Pure data, nothing guessed.
//
// UPS opens its off-season before MFL opens its next season. Until MFL does, its contracts still show the season just played, so the next season's
// salaries are each contract's later years. `ahead` is 1 then and 0 once MFL's own season is the one being planned (league_season.js says which that is).
import {weekOneDay,weekOf,cutCost,SEASON_WEEKS} from './cap_cut.js';
import {seasonState,contractSeason} from './league_season.js';
/** The moment the league set for each off-season to open. A season that isn't here hasn't been set. 2027: Friday, January 8, 8:00 PM Eastern. */
export const OPENINGS=Object.freeze({2027:Object.freeze({at:Date.UTC(2027,0,9,1),day:'2027-01-08',time:'20:00'})});
/** The kinds of move the commissioner has turned on for a season: extension, tag, restructure, option. Opening the offseason turns none of them on.
 * Nothing the site can read says which are on, so each stays off here until this says otherwise. Seasons before 2027 had no such switch. */
export const KINDS_ON=Object.freeze({2027:Object.freeze([])});
const DAY=86400000;
const start=(s,season,key)=>s.calendar?.rows?.find(r=>r.season===season&&r.key===key&&r.start)?.start??null;
/** today: Eastern date. asOf: seconds. -> {season, ahead, opens, open, on, deadline}   open: true, false, or null when nobody has set the date. on: the kinds turned on, or null for a season without the switch */
export function offseasonOf(snapshot,today,asOf){
 const now=contractSeason(snapshot),ahead=seasonState(snapshot,today).planning-now,season=now+ahead,opens=OPENINGS[season]??null;
 return Object.freeze({season,ahead,opens,open:ahead===0?true:opens?asOf*1000>=opens.at:null,on:season<2027?null:snapshot.kindsOn?.[season]??KINDS_ON[season]??[],deadline:start(snapshot,season,'contractDeadline')});
}
/** Whether one kind of move is open: the offseason has opened and the commissioner has turned that kind on. */
export const kindOpen=(off,kind)=>off.open!==true?off.open:off.on===null||off.on.includes(kind);
/** Finished weeks for a cut's price: all of them once Week 17 is over, whatever week MFL still shows, and none before Week 1. */
export const weeksFinished=(season,today,shown)=>today<weekOneDay(season)?0:Date.parse(today)>=Date.parse(weekOneDay(season))+SEASON_WEEKS*7*DAY?SEASON_WEEKS:shown;
/** The one sentence for a move this site can't send because MFL's own season is still the one before. A limit of this site, not a league rule. */
export const notOpenYet=season=>'This site can’t send '+season+' moves yet. MFL shows them after it opens its '+season+' season.';
/** Players this team cut from the first day of the auction on. Their charges land next season; the amounts aren't in the league data. */
export function cutsAhead(snapshot,franchiseId,dayOf){
 const auction=start(snapshot,snapshot.season,'freeAgentAuction');
 if(!snapshot.transactions||!auction)return null;
 const names=new Map([...(snapshot.market?.rows??[]),...(snapshot.transactions.players??[]),...(snapshot.rosters?.rows??[])].map(p=>[p.playerId,p.name]));
 return snapshot.transactions.rows.filter(m=>m.franchiseId===franchiseId&&['freeAgent','blindBid','commissioner'].includes(m.kind)&&dayOf(m.at)>=auction)
  .flatMap(m=>m.removed.filter(x=>x[0]==='p').map(x=>({id:x.slice(1),name:names.get(x.slice(1))??null,day:dayOf(m.at)})));
}

/**
 * For the check when the league year turns: how many of a team's cuts since the auction began must have left a charge. {cut, sure: [player ids], when: {player id: when he was last cut}}. Sure only when the price he was signed
 * at this season is on record and even a one-year contract at that price still costs something on the day he was cut. Every other cut may have been free.
 */
export function chargesDue(snapshot,franchiseId,dayOf){
 const cut=cutsAhead(snapshot,franchiseId,dayOf);if(!cut)return {cut:0,sure:[],when:{}};
 const rows=snapshot.transactions.rows,season=snapshot.season;
 const sure=rows.filter(m=>m.franchiseId===franchiseId&&['freeAgent','blindBid'].includes(m.kind)&&dayOf(m.at)>=start(snapshot,season,'freeAgentAuction')).flatMap(m=>m.removed.filter(x=>x[0]==='p').map(x=>[x,m.at])).filter(([ref,at])=>{
  const got=rows.filter(m=>m.added.includes(ref)&&m.at<at).sort((a,b)=>b.at-a.at)[0];if(!got||!Number.isFinite(got.amount)||!['blindBid','freeAgentAuction'].includes(got.kind))return false;
  const p=got.amount,price=cutCost({contractStatus:'Vet-WW',currentSalary:p,tcv:p,term:1,remainingYears:1,salarySchedule:[p]},{completedWeeks:dayOf(at)<weekOneDay(season)?0:(weekOf(at,season)||SEASON_WEEKS),startWeek:weekOf(got.at,season)||1});
  return price.cost>0;
 });
 const when={};for(const m of rows)if(m.franchiseId===franchiseId&&['freeAgent','blindBid','commissioner'].includes(m.kind)&&dayOf(m.at)>=start(snapshot,season,'freeAgentAuction'))for(const x of m.removed)if(x[0]==='p')when[x.slice(1)]=Math.max(when[x.slice(1)]??-Infinity,m.at);
 return {cut:cut.length,sure:[...new Set(sure.map(([ref])=>ref.slice(1)))],when};
}

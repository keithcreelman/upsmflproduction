// The rules both auctions and the draft room run on, in one place. Sources: docs/league_context_v1.md sections A1 to A3, B4 and C2, and the approved Auctions
// and Rookie Draft reviews. Nothing here talks to a network. Times are milliseconds unless a name says otherwise.
import {AUCTION_LIMIT} from '../data/roster_limit.js';
import {etDay} from '../live/when.js';
const HOUR=3600000;
export const HOURS=HOUR;
/** clock: how long a player stays open after the lead last changed. MFL runs the real clock; this is the league's own estimate of it. */
export const AUCTION_RULES=Object.freeze({
 faa:Object.freeze({id:'faa',name:'Free Agent Auction',clock:24*HOUR,increment:1000,opening:1000,nominations:2,rosterMost:AUCTION_LIMIT,rosterLeast:27,capLimit:300000,capFloor:260000,reserve:1000}),
 era:Object.freeze({id:'era',name:'Expired Rookie Auction',clock:36*HOUR,increment:1000,opening:1000,nominations:1,window:12*HOUR,windows:6})});
/**
 * How many players a team could end up with, for the roster limit: everyone on its roster, everyone it leads or has a bid waiting on, and this one.
 * WAITING FOR THE COMMISSIONER'S RULING. Until then every player a team leads counts toward the 35. This is the one place that says so.
 */
export const LEADS_COUNT_TOWARD_LIMIT=true;
export const couldHave=({size,withLeads},leads)=>(LEADS_COUNT_TOWARD_LIMIT?withLeads:size)+(leads?0:1);
/**
 * Cut, then bid again (ruled December 17 and 18, 2026): a team can't nominate or bid on a player it cut this offseason if he entered the offseason under contract,
 * whenever it cut him. Two exceptions: expired rookies, and expired veterans it tagged and then cut.
 */
export const OWN_CUT='You released him this offseason while he was under contract, so you can’t bid on him. That doesn’t apply to an expired rookie, or to an expired veteran you tagged.';
/** MFL settles a player some minutes after his time runs out. Past this long with nothing recorded, the room stops saying that a result is coming. */
export const RESULT_WAIT=3*HOUR;
/** A legal lineup: the 18 starters. Taxi and injured reserve players can't start. */
export const LINEUP=Object.freeze({QB:1,RB:2,WR:2,TE:1,PK:1,PN:1,DL:2,LB:2,DB:2,flex:2,superflex:1,defense:1});

const WALL=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const wall=ms=>WALL.format(new Date(ms)).replace(', ','T');
/** The moment an Eastern date and clock time happen. */
export function easternTime(day,clock='00:00'){
 for(const offset of [4,5]){const ms=Date.parse(day+'T'+clock+':00Z')+offset*HOUR;if(wall(ms)===day+'T'+clock)return ms;}
 throw Error('no such Eastern time: '+day+' '+clock);
}
export const nextDay=day=>new Date(Date.parse(day+'T00:00:00Z')+24*HOUR).toISOString().slice(0,10);
/**
 * Whether players can be nominated right now, and for how long.
 * event: {id, opensAt, lastNominationDay, windows}  → {phase:'before'|'open'|'final'|'over', key, from, to, number, most, least, next}
 *  Free Agent Auction: an Eastern calendar day; two are both the least and the most, and on the last day there is no most.
 *  Expired Rookie Auction: six 12-hour windows from the opening; at most one in each and none is required.
 */
export function nominationWindow(event,now){
 const rules=AUCTION_RULES[event.id],none={key:null,from:null,to:null,number:null,most:0,least:0};
 if(now<event.opensAt)return {...none,phase:'before',next:event.opensAt};
 if(event.id==='era'){
  const number=Math.floor((now-event.opensAt)/rules.window)+1,from=event.opensAt+(number-1)*rules.window;
  return number>rules.windows?{...none,phase:'over',next:null}:{phase:number===rules.windows?'final':'open',key:'w'+number,from,to:from+rules.window,number,most:rules.nominations,least:0,next:null};
 }
 const day=etDay(now),last=event.lastNominationDay;
 if(last&&day>last)return {...none,phase:'over',next:null};
 const from=Math.max(easternTime(day),event.opensAt),number=Math.round((Date.parse(day)-Date.parse(etDay(event.opensAt)))/(24*HOUR))+1;
 return {phase:day===last?'final':'open',key:day,from,to:easternTime(nextDay(day)),number,most:day===last?Infinity:rules.nominations,least:rules.nominations,next:null};
}
/** The window a nomination made at this moment counts in: the same key nominationWindow gives. */
export const windowKey=(event,at)=>event.id==='era'?'w'+(Math.floor((at-event.opensAt)/AUCTION_RULES.era.window)+1):etDay(at);

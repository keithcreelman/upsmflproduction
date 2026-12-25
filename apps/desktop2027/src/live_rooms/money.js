// What a team can still spend and which spots it still has to fill, under the Free Agent Auction rules. Plain arithmetic on a roster and a price list.
// The answer is only as good as what goes in: any part that isn't known makes the answer unknown, never a number.
import {AUCTION_RULES,LINEUP} from './rules.js';
import {POSITIONS} from '../format/index.js';
const NONE=Object.freeze(Object.fromEntries(POSITIONS.map(p=>[p,0])));   // a count starts at nobody
const over=(n,least)=>Math.max(0,n-least),short=(n,least)=>Math.max(0,least-n);
/** The fewest players still needed for a legal lineup, and at which spots. counts: {QB: 2, ...}, players who can start. */
export function lineupNeeds(counts){
 const tally={...NONE,...counts},n=p=>tally[p],needs={};
 for(const p of POSITIONS)needs[p]=short(n(p),LINEUP[p]);
 const flexible=over(n('RB'),LINEUP.RB)+over(n('WR'),LINEUP.WR)+over(n('TE'),LINEUP.TE);
 needs.flex=short(flexible,LINEUP.flex);
 needs.superflex=short(over(n('QB'),LINEUP.QB)+over(flexible,LINEUP.flex),LINEUP.superflex);
 needs.defense=short(over(n('DL'),LINEUP.DL)+over(n('LB'),LINEUP.LB)+over(n('DB'),LINEUP.DB),LINEUP.defense);
 return {needs,total:Object.values(needs).reduce((a,b)=>a+b,0)};
}
const NEED_NAMES=Object.freeze({flex:'RB, WR or TE',superflex:'QB, RB, WR or TE',defense:'DL, LB or DB'});
/** ["1 PN", "2 RB, WR or TE"] */
export const needsText=needs=>Object.entries(needs).filter(([,n])=>n>0).map(([k,n])=>n+' '+(NEED_NAMES[k]??k));
/** roster: [{pos, status, salary}]. A player whose position isn't known can't fill a spot, and is counted so the page can say so. */
export function rosterFacts(roster){
 const counts={...NONE};let size=0,taxi=0,ir=0,unknown=0,salary=0,blank=0;
 for(const p of roster){
  if(p.status==='TAXI_SQUAD'){taxi++;continue;}
  if(p.salary===null||p.salary===undefined)blank++;else salary+=p.salary*(p.status==='INJURED_RESERVE'?.5:1);
  if(p.status==='INJURED_RESERVE'){ir++;continue;}
  size++;if(POSITIONS.includes(p.pos))counts[p.pos]++;else unknown++;
 }
 return {counts,size,taxi,ir,unknown,salary:blank?null:salary};
}
/**
 * Where a team stands. committed: what its leading bids hold: for the team itself its own maximums, for anyone else the prices everyone can see.
 * → {size, spots, needs, committed, spent, available, floorLeft}   available is null when a part is missing.
 */
export const standing=({roster,...rest})=>standingOf(rosterFacts(roster),rest);
/** The same from a roster already counted: {counts, size, taxi, ir, unknown, salary}. The room server sends that for every team, not each team's players. */
export function standingOf(facts,{adjustments=null,leading=[],limit=AUCTION_RULES.faa.capLimit}){
 const lead=leading.map(l=>({...l,holds:l.max??l.price})),committed=lead.some(l=>!Number.isFinite(l.holds))?null:lead.reduce((n,l)=>n+l.holds,0);
 const spent=facts.salary===null||adjustments===null?null:facts.salary+adjustments,available=spent===null||committed===null?null:limit-spent-committed;
 const counts={...facts.counts};for(const l of lead)if(POSITIONS.includes(l.pos))counts[l.pos]++;
 return {...facts,adjustments,leading:lead,committed,spent,available,limit,size:facts.size,withLeads:facts.size+lead.length,openSpots:AUCTION_RULES.faa.rosterMost-facts.size-lead.length,now:lineupNeeds(facts.counts),ifAllWon:lineupNeeds(counts),countsIfWon:counts,
  floorLeft:spent===null?null:Math.max(0,AUCTION_RULES.faa.capFloor-spent)};
}
const usd=n=>'$'+n.toLocaleString('en-US');
/**
 * Over the cap: by how much, and whether it already is (its salaries and adjustments alone) or would be only if it won everyone it leads. null when it isn't, or
 * when a figure is missing. The limit applies from the start of the Free Agent Auction, so a team already over it isn't valid; a leading bid can still be lost.
 */
export const overCap=stand=>stand&&stand.available!==null&&stand.available<0?{by:-stand.available,already:stand.spent>stand.limit}:null;
/**
 * WAITING FOR THE COMMISSIONER'S RULING: does a player a team leads count as one of its players before he is won? This is the one place to put the answer: true or false. Anything else is no answer yet.
 * Until then each side of the question is taken the careful way. For the 35, everyone it leads counts, so it can't win its way past the limit. For the 27 and the lineup
 * nobody it leads counts, so the money for those spots stays kept back until he is won (the approved arithmetic, AV1).
 */
export const LEADS_RULING=null;
export const leadsCount=(ruling=LEADS_RULING)=>ruling===true||ruling===false?{limit:ruling,reserve:ruling}:{limit:true,reserve:false};
/** How many players a team could end up with, for the 35. leads: it already leads this one. */
export const couldEndWith=({size,withLeads},leads,ruling)=>(leadsCount(ruling).limit?withLeads:size)+(leads?0:1);
/** The spots a team still has to fill, up to 27 players and a legal lineup: before it gets this player, and with him. */
export function spotsOwed(team,{pos,leads=false,to=AUCTION_RULES.faa.rosterLeast,ruling}){
 const counted=leadsCount(ruling).reserve,size=counted?team.withLeads-(leads?1:0):team.size,base=counted?team.countsIfWon:team.counts,counts=n=>({...base,[pos]:base[pos]+n-(counted&&leads?1:0)}),owed=n=>{const needs=lineupNeeds(counts(n));return {keep:Math.max(0,to-size-n,needs.total),needs:needs.needs};};
 return {before:owed(0),after:owed(1)};
}
/**
 * The most this team can bid on this player now, and why. Money kept back is $1,000 for every spot it would still have to fill afterward, up to 27 players
 * and a legal lineup. current: what this team already holds on him (its own maximum), because a raise replaces it and never counts twice.
 * A bid can't be taken back, and every player this team leads can be won. So a bid that would make more than 35 players if it won everyone it leads is refused.
 * The same count goes for the lineup: everyone it leads takes a spot and can fill one of the lineup's, and what the lineup still needs has to fit in the rest.
 * A raise adds nobody and is never refused for either.
 * to: 27 is the rule. ruling: only tests give it.
 */
export function mostFor(team,{pos,current=0,leads=false,to=AUCTION_RULES.faa.rosterLeast,ruling}){
 const rules=AUCTION_RULES.faa,no=(code,why,needs=null)=>({known:true,most:0,keep:null,reserve:null,needs,code,why,warn:null});
 if(team.available===null)return {known:false,code:'unknown',why:'Your room can’t be confirmed right now.',warn:null};
 if(!POSITIONS.includes(pos))return {known:false,code:'unknown',why:'His position isn’t listed.',warn:null};
 if(team.available+current<0)return no('over_cap','You’re over the cap by '+usd(-team.available)+(team.spent>team.limit?'.':' if you win everyone you lead.'));
 if(team.size>=rules.rosterMost)return no('roster_full','Your roster is full at '+rules.rosterMost+'. Release someone first.');
 const plus=(counts,n)=>({...counts,[pos]:counts[pos]+n}),alone=lineupNeeds(plus(team.counts,1)),spots=rules.rosterMost-team.size-1;
 if(alone.total>spots)return no('spots_needed','Every spot you have left is needed for '+needsText(alone.needs).join(' and ')+'.',alone.needs);
 const size=team.withLeads+(leads?0:1),possible=couldEndWith(team,leads,ruling),after=lineupNeeds(plus(team.countsIfWon,leads?0:1)),owed=spotsOwed(team,{pos,leads,to,ruling}).after,keep=owed.keep,reserve=keep*rules.reserve;
 if(!leads&&possible>rules.rosterMost)return no('over_if_all_won','If you won him and everyone you lead or have a bid waiting on, you’d have '+possible+' players. The most is '+rules.rosterMost+'.');
 // everyone it leads takes a spot, exactly as in the line above, and fills one of the lineup's
 const lineup=lineupNeeds(plus(leadsCount(ruling).limit?team.countsIfWon:team.counts,1));
 if(!leads&&lineup.total>rules.rosterMost-possible)return no('spots_needed','If you won him and everyone you lead or have a bid waiting on, you’d have no room left under '+rules.rosterMost+' players for '+needsText(lineup.needs).join(' and ')+'.',lineup.needs);
 const warn=size>rules.rosterMost?'If you win everyone you lead, you’d have '+size+' players. The most is '+rules.rosterMost+'.':after.total>rules.rosterMost-size?'If you win everyone you lead, you’d run out of spots for '+needsText(after.needs).join(' and ')+'.':null;
 return {known:true,most:Math.max(0,team.available+current-reserve),keep,reserve,needs:owed.needs,code:null,why:null,warn};
}

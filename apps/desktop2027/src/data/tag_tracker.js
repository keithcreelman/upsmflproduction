// The league-wide tag tracker: every player whose contract ends, what a tag is estimated to cost, how he scored, and whether he can be tagged. Pure.
// It holds only what every owner may see: contracts, estimates and finished tags. What an owner has chosen and not locked isn't read here at all.
import {TAG_BANDS} from './tag_prices.js';
import {tagHold} from './tag_holds.js';
export const ELIGIBLE=Object.freeze({yes:'Can be tagged',review:'Awaiting review',no:'Can’t be tagged',open:'Not known',locked:'Tagged'});
/** An expiring rookie contract. He can be tagged; an extension is almost always the better option, and no estimate is shown for him (ruled Dec 9, 2026). */
export const expiringRookie=r=>/^Rookie/.test(r.contract.contractStatus);
export const tierWords=t=>t?.band==null?null:t.group==='PK'?'PK/PN':t.group+' '+TAG_BANDS[t.group][t.band].from+(TAG_BANDS[t.group][t.band].to===null?' and lower':' to '+TAG_BANDS[t.group][t.band].to);
/** teams: officeTeam() for every team. -> [{row, franchiseId, side, salary, price, atLeast, ranks, change, state, why}] */
export function trackerRows(teams){
 return teams.flatMap(t=>t.rows.filter(r=>r.contract&&r.finalYear&&r.status!=='taxi').map(r=>{
  const g=r.tag,tagged=r.kind==='Tag',state=r.tagLimit?'no':!g?.side?'open':tagHold(r)?'review':'yes',price=['yes','review'].includes(state)&&g.ok?g.price:null;
  return {row:r,franchiseId:t.franchiseId,side:g?.side??null,salary:r.contract.currentSalary,price,atLeast:price!==null&&g.atLeast,ranks:price===null?null:tierWords(g),change:price===null?null:price-r.contract.currentSalary,state,
   why:tagged?'Tagged in '+t.season+', so he goes to the auction.':r.tagLimit?r.tagLimit.why:g?.side?g.why:'MFL lists no position for him.'};
 }));
}
export const SORTS=Object.freeze([['price','Tag estimate'],['change','Change'],['salary','Salary now'],['ppg','PPG'],['name','Player'],['team','Team']]);
/** Filters and puts in order. want: {team, position, side, state, least, most, sort}. nameOf(team). A figure nobody has goes last. */
export function trackerList(rows,want,nameOf){
 const has=(v,x)=>!v||v===x,at=r=>r.price??null,value={price:at,change:r=>r.change,salary:r=>r.salary,ppg:r=>r.row.ppg??null}[want.sort];
 const list=rows.filter(r=>has(want.team,r.franchiseId)&&has(want.position,r.row.pos)&&has(want.side,r.side)&&has(want.state,r.state)&&(want.least==null||r.salary>=want.least)&&(want.most==null||r.salary<=want.most));
 const byName=(a,b)=>a.row.name.localeCompare(b.row.name);
 return list.sort((a,b)=>value?(value(b)??-Infinity)-(value(a)??-Infinity)||byName(a,b):want.sort==='team'?nameOf(a.franchiseId).localeCompare(nameOf(b.franchiseId))||byName(a,b):byName(a,b));
}

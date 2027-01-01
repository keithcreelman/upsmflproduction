// Players › Injuries: who is on MFL's list, what kind of return date each row has, and what changed since an earlier read. Pure data, no page code.
// The designation, his UPS roster place and lineup eligibility are three separate facts. A return date never says a player is healthy.
import {listingOf} from '../live/listing.js';
import {todayOr} from './today.js';
import {BUILT_LEAGUE} from './league_now.js';

/** The date MFL gives a player it lists as out until the season is over, by season. A season that isn't here has none: its dates stay unconfirmed MFL dates. */
export const SEASON_END=Object.freeze({2026:'2027-02-15'});
export const SCOPES=Object.freeze([['all','All players'],['rostered','UPS rostered'],['mine','My roster'],['free','Free agents'],['watch','Watchlist'],['changed','Recently changed']]);
/** The five kinds of return date. MFL's list only ever gives the last three; the first two need a team's announcement or a report with its source. */
export const RETURN_KINDS=Object.freeze([['confirmed','Confirmed return date','team announcement'],['estimate','Estimate','reported estimate'],['seasonEnd','Through season end','MFL estimate, MFL’s date kept'],['unconfirmed','Unconfirmed MFL date','MFL’s date, not confirmed'],['none','Not available','no date given']]);
const ORDER=['Questionable','Doubtful','Out','IR','IR-R','IR-PUP','IR-NFI','Suspended','Holdout'];
export const isRetired=status=>listingOf(status)==='RETIRED';
/** How a listing reads on screen. Every word is MFL's own; only its capitals change for a retired player. */
export const listingText=status=>isRetired(status)?'Retired':listingOf(status);
/** 'Dec 27, 2026' → '2026-12-27'. Null for anything else: a date that can't be read is never compared. */
export function dayOf(text){const t=/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(text??''),m=t?'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(t[1]):-1;return m<0||m%3?null:t[3]+'-'+String(m/3+1).padStart(2,'0')+'-'+t[2].padStart(2,'0');}
/** {kind, date, passed}: what MFL's date is, and whether it has gone by. A passed date changes nothing else. */
export function returnOf(row,{season,today}){
 const date=row?.expectedReturn??null,day=dayOf(date);if(!date)return Object.freeze({kind:'none',date:null,passed:false});
 return Object.freeze({kind:day!==null&&day===SEASON_END[season]?'seasonEnd':'unconfirmed',date,passed:day!==null&&day<today});
}
/** Whether his UPS roster place lets him be in a lineup. Only the place is judged here: not the injury, a bye or a game that has started. */
export const lineupPlace=p=>!p.franchiseId?{value:null,why:null}:p.rosterStatus==='ROSTER'?{value:true,why:null}:p.rosterStatus==='INJURED_RESERVE'?{value:false,why:'IR slot'}:p.rosterStatus==='TAXI_SQUAD'?{value:false,why:'taxi squad'}:{value:null,why:null};
export const ROSTER_PLACE=Object.freeze({ROSTER:'Active roster',INJURED_RESERVE:'IR slot',TAXI_SQUAD:'Taxi squad'});

const people=s=>new Set([...(s.rosters?.rows??[]),...(s.market?.rows??[])].map(r=>r.playerId)),byPlayer=s=>new Map((s.injuries?.rows??[]).map(r=>[r.playerId,r]));
/**
 * What is different from an earlier read: Map of player ID → {was, wasDetail}. Null when there is no earlier read to compare, which is not "nothing changed".
 * `was` null: he wasn't listed then. A player the earlier read didn't cover is left out.
 */
export function changesSince(now,before){
 if(!now?.injuries?.rows||!before?.injuries?.rows||now===before||!now.live?.injuries||now.notUpdated?.injuries)return null;
 const then=byPlayer(before),covered=people(before),listed=byPlayer(now),here=people(now),out=new Map();
 for(const [id,row] of listed){
  const old=then.get(id),was=listingOf(old?.status);if(!covered.has(id)||isRetired(row.status))continue;
  if(was!==listingOf(row.status)||(old?.detail??null)!==(row.detail??null))out.set(id,Object.freeze({was,wasDetail:old?.detail??null}));
 }
 for(const [id,old] of then)if(covered.has(id)&&!isRetired(old.status)&&!listed.has(id)&&here.has(id))out.set(id,Object.freeze({was:listingOf(old.status),wasDetail:old.detail??null}));
 return out;
}
/**
 * The page's rows: every listed player at a UPS position, plus the ones who left the list since the earlier read.
 * retired: how many MFL lists as retired. They aren't injured, so they are counted here and nowhere else.
 */
export function injuryList(snapshot,index,before=BUILT_LEAGUE){
 const today=todayOr(snapshot.injuries.snapshotDate),changed=changesSince(snapshot,before),rows=[];let retired=0;
 for(const row of snapshot.injuries.rows){
  const p=index.byId.get(row.playerId);if(!p?.pos)continue;if(isRetired(row.status)){retired++;continue;}
  rows.push(Object.freeze({p,id:p.id,status:listingOf(row.status),detail:row.detail??null,returns:returnOf(row,{season:snapshot.season,today}),change:changed?.get(p.id)??null}));
 }
 const here=new Set(rows.map(r=>r.id));
 for(const [id,change] of changed??[]){const p=index.byId.get(id);if(p?.pos&&!here.has(id))rows.push(Object.freeze({p,id,status:null,detail:null,returns:returnOf(null,{season:snapshot.season,today}),change}));}
 return Object.freeze({rows:Object.freeze(rows),retired,compared:changed!==null,earlier:changed?before.injuries.snapshotDate:null,readAt:snapshot.live?.injuries??null,day:snapshot.injuries.snapshotDate});
}
/** Whether a row belongs to one of the six lists. A player who left the list is only ever in "Recently changed". */
export function inScope(row,scope,{franchiseId,watched}){
 if(scope==='changed')return row.change!==null;if(row.status===null)return false;
 return scope==='all'||(scope==='rostered'?!!row.p.franchiseId:scope==='mine'?row.p.franchiseId===franchiseId:scope==='free'?!row.p.franchiseId:watched.has(row.id));
}
/** [['Questionable', 179], …] in the list's own order; a word MFL adds later goes last. */
export function designationCounts(rows){
 const n=new Map();for(const r of rows)if(r.status)n.set(r.status,n.has(r.status)?n.get(r.status)+1:1);
 const at=s=>{const i=ORDER.indexOf(s);return i<0?ORDER.length:i;};return [...n].sort((a,b)=>at(a[0])-at(b[0])||a[0].localeCompare(b[0]));
}
export const sortChoices=season=>[['points',season+' points'],['return','Expected return'],['name','Player'],['status','Designation']];
export function sortInjuries(rows,key){
 const name=(a,b)=>(a.p.name??'').localeCompare(b.p.name??''),up=(x,y)=>x===null||y===null?(x===null)-(y===null):x<y?-1:x>y?1:0,place=r=>{const i=ORDER.indexOf(r.status);return r.status===null?null:i<0?ORDER.length:i;};
 const by={points:(a,b)=>{const x=a.p.points??-Infinity,y=b.p.points??-Infinity;return x===y?0:y>x?1:-1;},return:(a,b)=>up(dayOf(a.returns.date),dayOf(b.returns.date)),status:(a,b)=>up(place(a),place(b)),name}[key];
 return rows.slice().sort((a,b)=>{const d=by(a,b);return Number.isNaN(d)||d===0?name(a,b):d;});
}
/** What the NFL's own report gives him this week. Null: this copy has no current report for him, which is not the same as "not on it". */
export function gameStatus(read,id){const r=read?.players?.[id]?.report;return !r?null:Object.freeze({status:r.status??null,practice:r.practice??null,injury:r.injury??null});}

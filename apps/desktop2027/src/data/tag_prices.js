// What a tag costs. Pure arithmetic: no page code, nothing is sent anywhere.
//
// Copied from worker/src/tag_estimates.js on branch claude/tag-estimates-route-b at commit a3ea10732 (bands, exact money helpers, tier prices and
// priceVeteran). tests/tag_prices.check.mjs runs the original beside this copy. Rules: docs/league_context_v1.md, C8 and C8-A.
//
//   price = the higher of the group price and 110% of his average annual value at last September's contract deadline, rounded up to the next $1,000.
//   Group price: the average of a band of the position's averages at that deadline (taxi left out), rounded up to $1,000. His regular-season points
//   rank picks the band. Kickers and punters: his own average plus $1,000. No points rank (he didn't play): the position's lowest group price.
//   Not in the deadline record: no 110% floor, the group price stands. What can't be worked out is null, never $0.
const band=(from,to,averageFrom,averageTo)=>Object.freeze({from,to,averageFrom,averageTo});
const line=()=>Object.freeze([band(1,6,1,6),band(7,null,7,12)]);
/** Rank bands for the 2027 tags. RB second band is 5 to 12 (settled 2026-12-09). from/to: points rank; averageFrom/averageTo: the salaries averaged. */
export const TAG_BANDS=Object.freeze({
 QB:Object.freeze([band(1,5,1,5),band(6,15,6,15),band(16,null,16,24)]),
 RB:Object.freeze([band(1,4,1,4),band(5,12,5,12),band(13,null,13,31)]),
 WR:Object.freeze([band(1,6,1,6),band(7,14,7,14),band(15,null,15,40)]),
 TE:Object.freeze([band(1,3,1,3),band(4,6,4,6),band(7,null,7,13)]),
 DL:line(),LB:line(),DB:line(),
 PK:Object.freeze([band(1,null,null,null)])});
/** Kickers and punters are one group here. */
export function tagGroup(position){
 const p=String(position??'').trim().toUpperCase();
 return ['QB','RB','WR','TE','LB'].includes(p)?p:['DE','DT','DL'].includes(p)?'DL':['CB','S','DB'].includes(p)?'DB':['PK','PN','K'].includes(p)?'PK':'';
}
/** One tag for offense, one for everyone else, kickers and punters included. */
export const tagSide=position=>{const g=tagGroup(position);return !g?null:['QB','RB','WR','TE'].includes(g)?'offense':'defense';};
/** 110% of an average, up to the next $1,000. Whole-number arithmetic, so $50,000 is $55,000 and not $56,000. */
export function tagFloor(average){
 const a=Math.floor(Number(average));
 if(!(a>0))return 0;
 const n=a*11+9999;
 return (n-n%10000)/10000*1000;
}
export function bandPrice(sum,count){
 const s=Math.floor(Number(sum)),c=Math.floor(Number(count));
 if(!(c>0)||!(s>0))return 0;
 const d=c*1000,n=s+d-1;
 return (n-n%d)/d*1000;
}
/** The price of each rank band, from the deadline record's rows [{position, average, taxi}]. */
export function bandPrices(rows,bands=TAG_BANDS){
 const pool={};
 for(const r of rows){const g=tagGroup(r.position);if(!r.taxi&&g&&r.average>0)(pool[g]??=[]).push(r.average);}
 return Object.fromEntries(Object.entries(bands).map(([g,list])=>{
  const sorted=(pool[g]??[]).sort((a,b)=>b-a);
  return [g,list.map(b=>{if(g==='PK')return 0;const v=sorted.slice(b.averageFrom-1,b.averageTo);return bandPrice(v.reduce((n,x)=>n+x,0),v.length);})];
 }));
}
/** rows: [{id, position, points, name?}] -> Map id -> {group, rank, points}. Most points is 1; ties by name, then id. */
export function pointsRanks(rows){
 const groups=new Map(),out=new Map();
 for(const r of rows){const g=tagGroup(r.position);if(!g||!r.id)continue;if(!groups.has(g))groups.set(g,[]);groups.get(g).push({id:String(r.id),points:r.points,name:String(r.name??'').toLowerCase()});}
 for(const [group,list] of groups){
  list.sort((a,b)=>b.points-a.points||(a.name<b.name?-1:a.name>b.name?1:0)||(a.id<b.id?-1:a.id>b.id?1:0));
  list.forEach((x,i)=>out.set(x.id,{group,rank:i+1,points:x.points,tied:list[i-1]?.points===x.points}));
 }
 return out;
}
/** -> {price, band (index, null when unranked), bandPrice, floor, from:'group'|'floor'} or null. average: his average in the deadline record, or null. */
export function tagPrice({position,rank,average,prices,bands=TAG_BANDS}){
 const group=tagGroup(position);
 if(!group||!prices?.[group])return null;
 const own=average>0?Math.floor(average):0,floor=tagFloor(own),i=rank>0?bands[group].findIndex(b=>rank>=b.from&&(b.to===null||rank<=b.to)):-1;
 const known=prices[group].filter(p=>p>0),base=i<0?Math.max(1000,known.length?Math.min(...known):0):group==='PK'?Math.max(1000,own+1000):prices[group][i];
 return base>0?{price:Math.max(base,floor),group,band:i<0?null:i,bandPrice:base,floor,from:floor>base?'floor':'group'}:null;
}
const K=n=>Math.round(n/100)/10+'K';
/** MFL's contract text for a tag, in the words site/m/front_office_tag_submit.js and build_tag_tracking.py use. t: an answer from tagPrice or tagEstimate with a price. */
export function tagText(t,bands=TAG_BANDS){
 const b=t.band===null||t.group==='PK'?null:bands[t.group][t.band];
 const formula=t.group==='PK'?'K/P rule: prior AAV + 1,000':b?'Avg Top '+b.averageFrom+'-'+b.averageTo+' '+t.group+' AAV':'Fallback: lowest '+t.group+' tier salary';
 return ['CL 1','TCV '+K(t.price),'AAV '+K(t.price),'GTD '+K(Math.round(t.price*0.75)),'Tag',...(t.band===null?[]:['Tier '+(t.band+1)]),'Formula: '+formula+(t.from==='floor'?' | 10% AAV floor (rounded up to $1K)':'')].join('| ');
}

// The weeks a report covers, once, for every report (R-10, approved December 31, 2026), and every figure that follows them.
// Nothing here is a new calculation. It asks the app's own functions for one run of weeks and keeps the answers together, so two columns of a report can't cover different weeks unnoticed.
//   Last 4 weeks is always the last four completed weeks, whatever period is chosen.
//   The games a rank needs follow the period: half its weeks, rounded up. Rates need their own number of chances for those weeks (minimums.js). Seven is only the answer for fourteen weeks.
//   A figure that isn't on record for the period is missing, never 0.
// Pure: no page code, no reads.
import {indexForWeeks} from './player_index.js';
import {pastIndex,bookSeasons,boxTotals} from './statistics_model.js';
import {efficiencySums,figureOf,FLOOR,COUNTS} from './efficiency.js';
import {redZoneSums,zoneTo,NO_RUSHES} from './red_zone.js';
import {rateLeast,RATE_LEAST} from './minimums.js';
import {trendWeeks,trendOf,PERCENT_LEAST} from './trend.js';
import {scoringSplit,topTwelveWeeks,availability,rosterWeeks,playedWeeks} from './starter_level.js';
import {expectedReader,expectedBook,xfpStatus,XFP_POSITIONS} from './expected_points.js';
import {STATS,volumeOf,VOLUME} from './football_stats.js';
import {aGame,scoresOf} from './games.js';

export const PERIODS=Object.freeze(['reg','full','last4','custom']);
const weekWords=(a,b)=>(b<a?'no weeks yet':a===b?`Wk ${a}`:`Wk ${a}–${b}`);
/** Weeks 1 to `through` of an index: the last completed week a custom period may end at. */
export const lastWeek=index=>index.through;
/** A choice as it can be used with this league: the weeks put in order and kept inside the completed ones, and a season nobody has turned back into the regular season. */
export function periodChoice(index,book,choice){
 const key=typeof choice==='string'?choice:choice?.key,past=/^\d{4}$/.test(String(key))?Number(key):null;
 if(past)return book&&past!==book.season&&book.seasons?.[past]?{key:String(past)}:{key:'reg'};
 if(key==='custom'){const T=Math.max(1,index.through),in_=(v,or)=>Math.min(T,Math.max(1,Number.isInteger(Number(v))&&Number(v)>0?Number(v):or)),a=in_(choice.from,1),b=in_(choice.to,T);return {key,from:Math.min(a,b),to:Math.max(a,b)};}
 return {key:PERIODS.includes(key)?key:'reg'};
}
/** What can be chosen: [{key, label, from, to, season}]. A period with no completed week isn't offered. */
export function periodList(index,book,custom=null){
 const R=index.regularThrough,T=index.through,s=index.season,out=[{key:'reg',label:'Regular season',from:1,to:R,season:s}];
 if(T>R)out.push({key:'full',label:'Full season with playoffs',from:1,to:T,season:s});
 if(T>4)out.push({key:'last4',label:'Last 4 weeks',from:T-3,to:T,season:s});
 if(T>1){const c=custom?.key==='custom'?periodChoice(index,book,custom):{from:1,to:T};out.push({key:'custom',label:'Custom weeks',from:c.from,to:c.to,season:s});}
 for(const year of bookSeasons(book))if(year!==s&&year<s)out.push({key:String(year),label:`${year} regular season`,from:1,to:book.seasons[year].regular,season:year});
 return out;
}
const made=new WeakMap();
/**
 * One period, worked out once: {key, label, season, past, from, to, weeks, least, index, span, wide, words, heading}.
 * index: the players over those weeks, with PPG and ranks of their own. wide and span: the whole season and the weeks to count in it, for startable weeks and availability.
 */
export function periodOf(index,book,choice){
 const c=periodChoice(index,book,choice),id=[c.key,c.from,c.to].join();
 if(!made.has(index))made.set(index,new Map());
 const kept=made.get(index),was=kept.get(id);if(was&&was.book===book)return was;
 const row=periodList(index,book,c).find(p=>p.key===c.key)??periodList(index,book)[0],{key,label,from,to,season}=row,past=season!==index.season;
 const own=past?pastIndex(book,season,index):key==='reg'?index:indexForWeeks(index,from,to),wide=past?own:Object.freeze({...index,regularThrough:index.through});
 const out=Object.freeze({key,label,season,past,from,to,weeks:to-from+1,least:own.ppgMinimum,index:own,current:index,wide,span:past?null:Object.freeze({from,to}),book,words:weekWords(from,to),heading:`${past?`${season}, `:''}${weekWords(from,to)}`});
 kept.set(id,out);return out;
}
/** The sentences that say where a figure's weeks differ from the period's, or aren't checked. shown: which kinds of column are on the page: {last4, share, past, xfp}. */
export function coverage(P,{last4=false,share=false,timed=true}={}){
 const out=[],ix=P.current,w=trendWeeks(ix,ix.through);
 if(last4&&!P.past&&w&&P.key!=='full'&&P.key!=='last4'&&P.to<w.recent[1])out.push(`Last 4 weeks is always Weeks ${w.recent.join('–')}${P.to<w.recent[0]?', outside this period':', outside this period in part'}.`);
 if(share&&!P.past&&P.to>ix.regularThrough){const a=ix.regularThrough+1;out.push(`Zeros in ${a===ix.through?`Week ${a}`:`Weeks ${a}–${ix.through}`} haven’t been checked against NFL snaps.`);}
 if(P.past&&timed)out.push(`${P.season} has no last-4-weeks, startable, availability, efficiency or red-zone figures here.`);
 return out;
}

// ---------- one player's figures over a period ----------
const mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:null;
const SHARE=Object.freeze({rshare:['rush_att',['RB']],tshare:['targets',['RB','WR','TE']],ashare:['receiving_air_yards',['WR','TE']],rzshare:['rush_in20',['QB','RB']]});
const ZONES=Object.freeze({rz20:'in20',rz10:'in10',rz5:'in5',rztd:'td'}),RATES=['qepa','qcpoe','ropp','rsucc','ypr','cepa','ypt','catchp'],BOX_RATES=['comp','fgp','pavg','in20p'],CHANCE=Object.freeze({comp:'pass_att',fgp:'fg_att',pavg:'punts',in20p:'punts',pnet:'punts'});
/** The rates that need their own number of chances to be ranked. Every other figure needs the period's games. */
const BY_CHANCES=new Set(['comp',...RATES]);
const LOW=new Set(['intt']),UNRANKED=/^fg(u45|4559|60)/;
const readers=new WeakMap();
/**
 * Everything a report shows for one period: {P, of(id), xfpStatus(pos)}.
 * of(id): {g, ok, ppg, rank, v, n, q, r, split, top12, avail, xfp, cover}. g: games. ok: enough of them for a rank. v: figures by name, a game where they are amounts; n: the chances behind one;
 * q[k]: whether it can be ranked; r[k]: its place among NFL players at his position. split, top12, avail: starter_level.js, over the period's weeks. xfp: what the expected-points reader says. null means it isn't on record.
 */
export function reportReader(P,xbook=expectedBook()){
 if(!readers.has(P))readers.set(P,new Map());
 const had=readers.get(P).get(xbook);if(had)return had;
 const {index,book,past,from,to,wide,span}=P,posOf=id=>index.byId.get(id)?.pos,box=book?boxTotals(book,index,from,to):null,eff=!past&&book?efficiencySums(book,P.season,from,to,posOf):null,zone=!past&&book&&zoneTo(book,P.season,to)===to?redZoneSums(book,P.season,from,to):null;
 const lines=new Map(),tables=new Map();
 function work(p){
  const id=p.id,pos=p.pos,b=p.games?box?.byId.get(id):null,t=b?.totals,v={},n={},xfp=XFP_POSITIONS.includes(pos)?expectedReader(index,xbook).of(p):null;
  if(b){
   const amount=read=>b.unscored?null:aGame(b,read);
   for(const [k,s] of Object.entries(STATS)){if(!s.pos.includes(pos)||s.share||RATES.includes(k))continue;if(s.amount)v[k]=amount(s.amount);else if(BOX_RATES.includes(k)){v[k]=s.rate(t);n[k]=t[CHANCE[k]]??null;}}
   v.vol=VOLUME[pos]?amount(volumeOf(pos)):null;
   if(pos==='PN'&&typeof t.punt_net_yds==='number'&&t.punts>0){v.pnet=t.punt_net_yds/t.punts;n.pnet=t.punts;}
   if(pos==='PK'){v.fgt=v.fga;v.xpt=amount(x=>typeof x.xp_att==='number'?x.xp_att:null);}
   for(const [k,[field,who]] of Object.entries(SHARE)){if(!who.includes(pos))continue;const c=b.chances?.[field];if(c){v[k]=c.share;n[k]=[c.his,c.team];}}
   if(!past&&['QB','RB'].includes(pos)&&b.games){const z=zone?.get(id)??(zone&&(t.rush_att===0||b.lines===0)?NO_RUSHES:null);if(z)for(const [k,f] of Object.entries(ZONES))v[k]=aGame(b,()=>z[f]);}
   if(!past&&eff){const e=eff.get(id);
    for(const k of RATES){const q=figureOf(k,pos,e,t,{least:0,small:true});if(q){n[k]=q.count;v[k]=q.count>=FLOOR?q.value:null;}}
    if(COUNTS.ez.pos.includes(pos)&&b.games){const q=e?COUNTS.ez.of(e):t.targets===0?0:null;v.ez=aGame(b,()=>q);}
    if(pos==='PK'&&(e||t.fg_att===0))for(const k of ['fgu45','fg4559','fg60']){v[k]=e?e[COUNTS[k].made]:0;n[k]=e?COUNTS[k].of(e):0;if(n[k])v[k+'p']=100*v[k]/n[k];}}
  }
  if(xfp?.shown){v.xfp=xfp.expected;v.cppg=xfp.comparable;v.xpm=xfp.shown.over;}
  return {p,v,n,xfp,box:b};
 }
 const enough=(o,k)=>{const p=o.p;if(k==='xfp'||k==='cppg'||k==='xpm')return xfpStatus(p.pos,xbook)!=='suspended'&&o.xfp?.used>=P.least;if(!BY_CHANCES.has(k))return p.games>=P.least;const m=RATE_LEAST[p.pos];return Boolean(m)&&o.box?.totals?.[m.field]>=rateLeast(p.pos,P.weeks);};
 function table(pos){
  if(tables.has(pos))return tables.get(pos);
  const all=index.players.filter(p=>p.pos===pos).map(work),orders=new Map();
  for(const o of all)lines.set(o.p.id,o);
  const order=k=>{if(!orders.has(k))orders.set(k,all.filter(o=>o.v[k]!=null&&enough(o,k)).map(o=>o.v[k]));return orders.get(k);};
  tables.set(pos,{order});return tables.get(pos);
 }
 const kept=new Map();
 const NOBODY=Object.freeze({g:0,ok:false,ppg:null,rank:null,v:Object.freeze({}),n:Object.freeze({}),q:()=>false,r:()=>null,of:()=>0,split:null,top12:null,avail:null,xfp:null,cover:null,player:null});
 function of(id){
  if(kept.has(id))return kept.get(id);
  const p=index.byId.get(id),now=past?null:P.current.byId.get(id);let out=NOBODY;
  if(p){const {order}=table(p.pos),o=lines.get(id);
   const r=k=>{const v=o.v[k];if(v==null||UNRANKED.test(k)||!enough(o,k))return null;return 1+order(k).filter(y=>LOW.has(k)?y<v-1e-9:y>v+1e-9).length;};
   out=Object.freeze({g:p.games,ok:p.games>=P.least&&p.games>0,ppg:p.games?p.ppg:null,rank:p.ppgRank?.rank??null,v:Object.freeze(o.v),n:Object.freeze(o.n),q:k=>o.v[k]!=null&&enough(o,k),r,of:k=>order(k).length,
    split:past?null:scoringSplit(now,wide,span),top12:topTwelveWeeks(past?{...p,finishes:p.finishes?.map((f,i)=>f&&{...f,week:f.week??i+1})}:now,past?index:wide,past?null:span),
    avail:past||!book?null:availability(now,wide,rosterWeeks(book,P.current,id),span),xfp:o.xfp,cover:o.box?.cover??null,player:p});}
  else if(now&&!past){const a=book?availability(now,wide,rosterWeeks(book,P.current,id),span):null;out=Object.freeze({...NOBODY,avail:a});}
  kept.set(id,out);return out;
 }
 const out=Object.freeze({P,of,box,status:pos=>XFP_POSITIONS.includes(pos)?xfpStatus(pos,xbook):null,least:pos=>rateLeast(pos,P.weeks),unit:pos=>RATE_LEAST[pos]?.unit??null,chances:(id,pos)=>box?.byId.get(id)?.totals?.[RATE_LEAST[pos]?.field]??null,hasEfficiency:Boolean(eff),hasZone:Boolean(zone)});
 readers.get(P).set(xbook,out);return out;
}

// ---------- the last four completed weeks ----------
const formOf=new WeakMap();
/** Which efficiency figure a change is given for: one for each position. */
export const TREND_RATE=Object.freeze({QB:'qepa',RB:'ypr',WR:'ypt',TE:'ypt'});
/**
 * The last four completed weeks against every week before them (M-4), the same on every page and for every period: {weeks, of(id)}. weeks: {recent, before}, or null before Week 5.
 * of(id): {g, ppg, last: PPG there, ppgBy, vol, xfp, rshare, tshare, eff}: each a trendOf() answer or null for too few games or chances. A 0.0 in a game the NFL says he didn't play isn't a game.
 */
export function recentForm(index,book,xbook=expectedBook()){
 if(!formOf.has(index))formOf.set(index,new Map());const kept=formOf.get(index).get(book);if(kept&&kept.xbook===xbook)return kept.out;
 const weeks=trendWeeks(index,index.through),wide={...index,regularThrough:index.through},posOf=id=>index.byId.get(id)?.pos,here=book&&book.season===index.season&&weeks&&book.seasons[book.season].through>=weeks.recent[1];
 const part=w=>here?{box:boxTotals(book,index,...w),eff:efficiencySums(book,index.season,...w,posOf)}:null,late=weeks&&part(weeks.recent),early=weeks&&part(weeks.before),x=xbook?.seasons?.[index.season]?.players,xw=x?new Map(x.map(([id,pos,w])=>[String(id),{pos,weeks:new Map(w.map(l=>[l[0],l]))}])):null,done=new Map();
 function work(id){
  const p=index.byId.get(id);if(!p||!weeks)return Object.freeze({g:0,last:null});
  const real=new Set(playedWeeks(p,wide).map(f=>f.week)),all=scoresOf(p),side=([a,b])=>{const o=[];for(let w=a;w<=b;w++)if(typeof all[w-1]==='number'&&real.has(w))o.push([w,all[w-1]]);return o;},a=side(weeks.recent),b=side(weeks.before),pos=p.pos,pts=l=>mean(l.map(q=>q[1])),out={g:a.length,last:pts(a)};
  out.ppg=trendOf({now:out.last,before:pts(b),games:[a.length,b.length],percentFrom:PERCENT_LEAST.points});
  const L=late?.box?.byId.get(id),B=early?.box?.byId.get(id),games=[L,B].map(x=>x?x.games:0);
  if(L&&B){
   out.vol=trendOf({now:aGame(L,volumeOf(pos)),before:aGame(B,volumeOf(pos)),games,percentFrom:PERCENT_LEAST[pos]??null});
   for(const k of ['rshare','tshare']){const [field,who]=SHARE[k],c=L.chances?.[field],d=B.chances?.[field];if(who.includes(pos)&&c&&d)out[k]=trendOf({now:c.share,before:d.share,games});}
   const k=TREND_RATE[pos],m=RATE_LEAST[pos];
   if(k&&m&&L.totals[m.field]>=rateLeast(pos,4)&&B.totals[m.field]>=rateLeast(pos,weeks.before[1])){const c=figureOf(k,pos,late.eff?.get(id),L.totals,{least:0,small:true}),d=figureOf(k,pos,early.eff?.get(id),B.totals,{least:0,small:true});if(c&&d)out.eff=trendOf({now:c.value,before:d.value,games});}
  }
  if(XFP_POSITIONS.includes(pos)&&xfpStatus(pos,xbook)!=='suspended'){const m=xw?.get(id),y=l=>l.map(([w])=>m?.pos===pos?m.weeks.get(w):null).filter(q=>q&&q.length>2).map(q=>q[2]),c=y(a),d=y(b);out.xfp=trendOf({now:mean(c),before:mean(d),games:[c.length,d.length],percentFrom:PERCENT_LEAST.points});}
  return Object.freeze(out);
 }
 const out=Object.freeze({weeks,of:id=>{if(!done.has(id))done.set(id,work(id));return done.get(id);}});formOf.get(index).set(book,{xbook,out});return out;
}

// ---------- how he stood before one week ----------
const befores=new WeakMap();
/**
 * What was known about each player before a week (R-13): of(id) -> {g, ppg, rank, least, last: {ppg, games} or null, start: {top, games} or null}. Nothing from that week or a later one is in it.
 * PPG and startable weeks are the regular season's before it. last: the four weeks before it, UPS playoffs included, leaving out a week the NFL says he didn't play.
 */
export function formBeforeWeek(index,week){
 if(!befores.has(index))befores.set(index,new Map());const kept=befores.get(index);if(kept.has(week))return kept.get(week);
 const to=Math.min(week-1,index.regularThrough),own=to>=1?(to===index.regularThrough?index:indexForWeeks(index,1,to)):null,wide={...index,regularThrough:index.through},span={from:1,to},done=new Map();
 const work=id=>{const now=index.byId.get(id),p=own?.byId.get(id);if(!now)return null;
  const got=playedWeeks(now,wide).filter(f=>f.week>=week-4&&f.week<week).map(f=>f.points),split=own?scoringSplit(now,wide,span):null;
  return Object.freeze({g:p?p.games:0,ppg:p?.games?p.ppg:null,rank:p?.ppgRank?.rank??null,least:own?.ppgMinimum??null,last:got.length?Object.freeze({ppg:mean(got),games:got.length}):null,start:split?Object.freeze({top:split.count.boom+split.count.start,games:split.games}):null});};
 const out=Object.freeze({week,to,least:own?.ppgMinimum??null,of:id=>{if(!done.has(id))done.set(id,work(id));return done.get(id);}});kept.set(week,out);return out;
}

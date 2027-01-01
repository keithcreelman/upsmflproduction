// Past auctions as facts: every season's totals, what each current owner has done, and what became of a win. Pure: no page code.
// A season's results belong to whoever owned the team that season. The league's ownership register says since when that is today's owner; earlier seasons are
// left out, never handed to today's owner. The winning bid is the record of the auction and never changes; the contract chosen later is a separate fact.
import {CONTRACT_LOG} from '../../data/contract_log_2026.js';
import {unpackRow} from '../../data/contract_log.js';
import {isAmount,plural} from '../../format/index.js';
import {totals} from './auction_model.js';
export const GROUPS=Object.freeze(['QB','RB','WR','TE','K/P','IDP']);
const GROUP={QB:0,RB:1,WR:2,TE:3,PK:4,PN:4,DL:5,LB:5,DB:5};
/** 0 to 5, or null when his position isn't listed. */
export const groupOf=pos=>GROUP[pos]??null;
/** Nominations in one auction's log. null when this copy has no log for it. */
export const nominationRows=(replay,id)=>replay?.events?.[id]?.rows.filter(r=>r[1]==='N')??null;

// ---------- every season ----------
/** One row a season, newest first: {season, faa, era}. Each side: {nominations, won, total, top: [name, amount], atLow}, or null when that auction wasn't held. */
export function seasonRows({history,season,wins,replay}){
 const now=id=>{const t=totals(wins[id]);return t.won?{nominations:nominationRows(replay,id)?.length??null,won:t.won,total:t.spent,top:t.top?[t.top.name,t.top.amount]:null,atLow:t.atLow}:null;};
 return [{season,faa:now('faa'),era:now('era')},...history.map(s=>({season:s.season,faa:s.faa,era:s.era})).sort((a,b)=>b.season-a.season)];
}

// ---------- each current owner's own seasons ----------
const add=(a,b)=>a.map((v,i)=>v+b[i]);
/**
 * The Free Agent Auction, 2021 on, for every franchise under today's owner only.
 * → [{franchiseId, seasons, won, total, average, high: {amount, season}, atLow, spend: [by GROUPS], unlisted, noms: [by GROUPS] | null, now: {won, total, points, top}}].
 */
export function franchiseResearch({since,history,season,wins,replay,index,ids}){
 const opened=nominationRows(replay,'faa');
 return ids.map(id=>{
  if(!since[id])throw Error('No owner on record for franchise '+id);
  const out={franchiseId:id,since:since[id],seasons:[],won:0,total:0,high:null,atLow:0,spend:GROUPS.map(()=>0),unlisted:0,noms:GROUPS.map(()=>0),nomsUnlisted:0},high=(amount,y)=>{if(!out.high||amount>out.high.amount)out.high={amount,season:y};};
  for(const s of history){
   if(s.season<since[id])continue;const t=s.faa?.teams.find(x=>x[0]===id);out.seasons.push(s.season);if(!t)continue;
   const [,won,total,top,low,spend,noms]=t;out.won+=won;out.total+=total;out.atLow+=low;out.spend=add(out.spend,spend);out.noms=add(out.noms,noms);if(won)high(top,s.season);
  }
  const mine=wins.filter(w=>w.franchiseId===id),known=mine.every(w=>isAmount(w.amount)),points=mine.map(w=>w.player?.points??null);
  out.seasons.push(season);out.won+=mine.length;
  for(const w of mine){if(!isAmount(w.amount))continue;out.total+=w.amount;out.atLow+=w.amount===1000;high(w.amount,season);const g=groupOf(w.pos);if(g===null)out.unlisted+=w.amount;else out.spend[g]+=w.amount;}
  if(!known)out.total=null;
  if(opened)for(const [,,team,player] of opened){if(team!==id)continue;const g=groupOf(index.byId.get(player)?.pos??replay.players.find(p=>p[0]===player)?.[2]);if(g===null)out.nomsUnlisted++;else out.noms[g]++;}else out.noms=null;
  out.seasons.sort((a,b)=>a-b);
  return {...out,average:out.total===null||!out.won?null:out.total/out.won,now:{won:mine.length,total:known?mine.reduce((n,w)=>n+w.amount,0):null,points:points.filter(v=>v!==null).reduce((n,v)=>n+v,0),unscored:points.filter(v=>v===null).length,top:mine.filter(w=>isAmount(w.amount)).sort((a,b)=>b.amount-a.amount||a.at-b.at).slice(0,2)}};
 });
}
/** The largest shares, as whole percents: [['RB', 39], …]. A share under 1% isn't listed. unlisted: what went to a position MFL doesn't list; it counts in the whole. */
export function shares(values,most=3,unlisted=0){
 const all=values.reduce((a,b)=>a+b,unlisted);
 return all?values.map((v,i)=>[GROUPS[i],Math.round(v/all*100)]).filter(([,p])=>p>0).sort((a,b)=>b[1]-a[1]).slice(0,most):[];
}

// ---------- what became of a win ----------
const HOW={blindBid:'by waiver',freeAgent:'as a free agent',trade:'by trade',commissioner:'by the commissioner',freeAgentAuction:'in the Free Agent Auction',expiredRookieAuction:'in the Expired Rookie Auction'};
const ref=id=>'p'+id,gained=(r,team,x)=>r.franchiseId===team&&r.added.includes(x)||r.partnerId===team&&r.removed.includes(x),lost=(r,team,x)=>r.franchiseId===team&&r.removed.includes(x)&&r.kind!=='ir'&&r.kind!=='taxi'||r.partnerId===team&&r.added.includes(x);
const shape=(type,years)=>years+'-year'+(/-FL$/.test(type)?' · front-loaded':/-BL$/.test(type)?' · back-loaded':'');
/**
 * The contract side of a win, kept apart from the winning bid.
 * → {state: 'kept'|'left'|'again', election: words, schedule: [salary each year] | null, total | null, salaryNow | null}
 * A player who left and came back has a different contract now: its salary is given, never as the schedule of this win.
 */
export function afterWin(win,{snapshot,contracts,log=CONTRACT_LOG}){
 const x=ref(win.playerId),c=contracts.get(win.playerId)??null,mine=c?.franchiseId===win.franchiseId,later=snapshot.transactions.rows.filter(r=>r.at>win.at).sort((a,b)=>a.at-b.at),out={state:'left',election:'Left the roster',schedule:null,total:null,salaryNow:null};
 if(!mine)return out;
 if(later.some(r=>lost(r,win.franchiseId,x))){const back=later.filter(r=>gained(r,win.franchiseId,x)&&r.kind!=='ir'&&r.kind!=='taxi').at(-1);return {...out,state:'again',election:'Left, then acquired again'+(back?' '+(HOW[back.kind]??''):''),salaryNow:c.currentSalary};}
 const said=log.season===snapshot.season?log.rows.map(unpackRow).filter(r=>!r.void&&r.player===win.playerId&&r.team===win.franchiseId&&r.at>win.at&&r.kind!=='tag').sort((a,b)=>a.at-b.at):[];
 const WORD={myac:r=>shape(r.now.type,r.now.years.length)+' (MYAC)',mym:r=>shape(r.now.type,r.now.years.length)+' (MYM, in season)',extension:()=>'extended',restructure:()=>'restructured'};
 const parts=said.map(r=>WORD[r.kind](r)),schedule=c.salarySchedule?.filter(isAmount)??[],plain=c.term===1?'Kept 1 year':c.term?shape(c.contractStatus,c.term):'Not available',words=parts.length?parts.join(', then '):plain;
 return {state:'kept',election:words[0].toUpperCase()+words.slice(1),schedule:schedule.length?schedule:null,total:isAmount(c.tcv)?c.tcv:null,salaryNow:c.currentSalary};
}
export const contractsById=snapshot=>new Map((snapshot.contracts?.rows??[]).map(c=>[c.playerId,c]));
/** "2021–26", or one year. A gap is spelled out. */
export function seasonsText(years){
 if(!years.length)return 'None';const a=years[0],b=years.at(-1);return years.length===1?String(a):b-a+1===years.length?a+'–'+String(b).slice(2):plural(years.length,'season')+': '+years.join(', ');
}

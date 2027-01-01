// Auction results from the season's recorded wins. Totals are only given when every winning bid is known.
import {capRoom} from '../../data/cap_room.js';
import {isAmount} from '../../format/index.js';
export const AUCTIONS=Object.freeze([{kind:'freeAgentAuction',name:'Free Agent Auction',key:'freeAgentAuction'},{kind:'expiredRookieAuction',name:'Expired Rookie Auction',key:'expiredRookieAuction'}]);
/** One row per player won: the winning team, the price and the day, and where the player stands today. */
export function auctionWins(transactions,index,kind){
 const names=new Map(transactions.players.map(p=>['p'+p.playerId,p]));
 return transactions.rows.filter(r=>r.kind===kind).flatMap(r=>r.added.map(ref=>{
  const id=ref.slice(1),player=index?.byId.get(id)??null,listed=names.get(ref);
  return {playerId:id,name:player?.name??listed?.name??null,pos:player?.pos??null,franchiseId:r.franchiseId,amount:r.added.length===1&&isAmount(r.amount)?r.amount:null,at:r.at,player};
 }));
}
const total=rows=>rows.some(r=>r.amount===null)?null:rows.reduce((n,r)=>n+r.amount,0);
export function totals(rows){
 const spent=total(rows),known=rows.filter(r=>r.amount!==null),top=known.reduce((a,r)=>!a||r.amount>a.amount?r:a,null),low=known.length?Math.min(...known.map(r=>r.amount)):null;
 return {won:rows.length,spent,average:spent===null||!rows.length?null:spent/rows.length,top,low,atLow:known.filter(r=>r.amount===low).length};
}
/** Every team, including one that won nobody, most spent first. */
export const byTeam=(rows,teams)=>teams.map(id=>{const mine=rows.filter(r=>r.franchiseId===id);return {franchiseId:id,...totals(mine)};}).sort((a,b)=>(b.spent??-1)-(a.spent??-1)||a.franchiseId.localeCompare(b.franchiseId));
export const byPosition=(rows,positions)=>[...positions,null].map(pos=>({pos,...totals(rows.filter(r=>r.pos===pos))})).filter(r=>r.won);
const day=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));
export function byDay(rows){
 const days=new Map();for(const r of rows){const d=day(r.at);if(!days.has(d))days.set(d,[]);days.get(d).push(r);}
 return [...days].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,list])=>({date,...totals(list)}));
}
/** Where a team stands: the room its contracts give now, and the season of the coming auction from what is signed today. Once contracts have rolled over those are the same season. */
export function teamStanding(snapshot,franchiseId){
 const now=capRoom({snapshot,franchiseId}),next=capRoom({snapshot,franchiseId,season:snapshot.season+1}),rows=snapshot.contracts?.rows.filter(r=>r.franchiseId===franchiseId)??[],last=rows.filter(r=>r.endSeason>snapshot.season);
 return {franchiseId,now,next,signed:rows.length?last.length:null,ending:rows.length?rows.length-last.length:null};
}

// This season's league moves from MFL's own log. Nothing is taken on trust: the whole log is played backward from the recorded rosters,
// and one move that does not fit (wrong franchise, wrong roster status, wrong pick holder) refuses the build.
// Left out on purpose: open-auction bids (they can show a proxy bid being pushed), trade messages and expiry times, lock/unlock and processing records.
// Losing blind bids are not in this export. Contract terms and free-agent salaries are not in it either, so none are shown or estimated.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {MARKET_SOURCES} from './market_snapshot.mjs';
import {DRAFT_SOURCES} from './draft_snapshot.mjs';
import {easternParts} from './league_calendar_snapshot.mjs';
import {PINS} from './source_pins.mjs';
import {REF,moveOf} from '../../src/data/transaction_rows.js';
export {MOVE_KINDS,REF,tradeAsset} from '../../src/data/transaction_rows.js';
export const TRANSACTION_SOURCES=Object.freeze({
 transactions:{commit:SOURCE.commit,path:SOURCE.folder+'/transactions.json',sha256:PINS.digests.transactions},
 results:DRAFT_SOURCES.results,directory:MARKET_SOURCES.directory
});
const refuse=why=>{throw Error('Transaction snapshot refused: '+why);};
const displayName=n=>{const i=n.indexOf(', ');return i<1?n:n.slice(i+2)+' '+n.slice(0,i);};
const cleanName=n=>typeof n==='string'&&n.trim()===n&&n.length>0&&n.length<=120&&!/[@<>\\/\x00-\x1f\x7f]/.test(n);
export function reconcileTransactions(raw,snapshot,pins=PINS){
 const log=raw.transactions?.transactions?.transaction,ids=new Set(snapshot.rows.map(r=>r.franchiseId)),season=pins.season;
 const units=[raw.results?.draftResults?.draftUnit].flat(),picks=units.flatMap(u=>u?.draftPick??[]);
 if(!Array.isArray(log)||!log.length||ids.size!==12||!picks.length)refuse('source coverage');
 const auction=key=>{const r=snapshot.calendar.rows.find(r=>r.key===key&&r.season===season&&r.basis==='recorded');return r?.start&&r.end?r:refuse('auction dates');};
 const auctions=[['freeAgentAuction',auction('freeAgentAuction')],['expiredRookieAuction',auction('expiredRookieAuction')]];
 const winKind=at=>{const day=easternParts(at*1000).day;return auctions.find(([,r])=>day>=r.start&&day<=r.end)?.[0]??'unlisted';};
 const all=[];let bids=0;
 log.forEach((t,i)=>{
  const row=moveOf(t,{ids,season,winKind});
  if(row==='bid'){bids++;return;}
  if(!row)return;
  all.push({row,order:i});
 });
 const drafted=new Map();
 for(const p of picks){
  const ref='d'+season+'-'+Number(p.round)+'-'+p.pick;
  if(!REF.test(ref)||drafted.has(ref)||!ids.has(p.franchise)||!/^\d{1,10}$/.test(p.player)||!/^\d{10}$/.test(p.timestamp))refuse('draft selection');
  drafted.set(ref,p.franchise);
  all.push({row:{at:Number(p.timestamp),kind:'draft',franchiseId:p.franchise,partnerId:null,added:['p'+p.player],removed:[ref],amount:null,byCommissioner:false},order:log.length});
 }
 // Newest first; MFL's own order breaks ties.
 all.sort((a,b)=>b.row.at-a.row.at||a.order-b.order);
 // Backward from the rosters. "?" = on that roster, status not recorded at that moment.
 const now=new Map(snapshot.rosters.rows.map(p=>['p'+p.playerId,{f:p.franchiseId,s:p.rosterStatus}]));
 const future=new Map(snapshot.draft.inventory.map(p=>['f'+p.year+'-'+p.round+'-'+p.originalFranchiseId,p.holderFranchiseId])),slots=new Map(drafted);
 const unlisted=[];
 for(const {row} of all){
  const F=row.franchiseId,where=row.kind+' on '+easternParts(row.at*1000).day;
  const undoAdd=p=>{const c=now.get(p);if(!c||c.f!==F||!(['ROSTER','?'].includes(c.s)||row.kind==='commissioner'))refuse('an added player is not on that roster afterward: '+where);now.delete(p);};
  const undoDrop=p=>{if(now.has(p))refuse('a released player is still on a roster: '+where);now.set(p,{f:F,s:'?'});};
  if(row.kind==='unlisted'){if(row.added.some(p=>now.get(p)?.f===F))refuse('an auction outside the league auctions changed a roster');unlisted.push(row);continue;}
  if(row.kind==='trade'){
   for(const [from,to,refs] of [[F,row.partnerId,row.removed],[row.partnerId,F,row.added]])for(const ref of refs){
    if(ref[0]==='m')continue;
    const map=ref[0]==='p'?now:ref[0]==='f'?future:slots,c=map.get(ref);
    if((ref[0]==='p'?c?.f:c)!==to)refuse('a traded asset is not with the franchise that received it: '+where);
    map.set(ref,ref[0]==='p'?{f:from,s:'?'}:from);
   }
  }else if(row.kind==='ir'||row.kind==='taxi'){
   const list=row.kind==='ir'?'INJURED_RESERVE':'TAXI_SQUAD';
   for(const [refs,after,before] of [[row.removed,'ROSTER',list],[row.added,list,'ROSTER']])for(const p of refs){
    const c=now.get(p);if(!c||c.f!==F||![after,'?'].includes(c.s))refuse('a roster status does not match: '+where);
    now.set(p,{f:F,s:before});
   }
  }else{row.added.forEach(undoAdd);if(row.kind!=='draft')row.removed.forEach(undoDrop);}
 }
 // Every future pick must trace back to the franchise it started with.
 for(const [ref,holder] of future)if(ref.slice(-4)!==holder)refuse('a future pick does not trace back to its original franchise');
 const rows=all.map(x=>x.row).filter(r=>r.kind!=='unlisted');
 const directory=new Map((raw.directory?.players?.player??refuse('player directory')).map(p=>[p.id,p])),rostered=new Map(snapshot.rosters.rows.map(p=>[p.playerId,p]));
 const seen=[...new Set(rows.flatMap(r=>[...r.added,...r.removed]).filter(x=>x[0]==='p').map(x=>x.slice(1)))].sort((a,b)=>a-b);
 const named=id=>{const r=rostered.get(id),d=directory.get(id);
  if(r&&cleanName(r.name))return {playerId:id,name:r.name,position:r.position??null};
  return {playerId:id,name:d&&cleanName(d.name)?displayName(d.name):null,position:d&&/^[A-Z]{1,5}$/.test(d.position)?d.position:null};};
 const days=unlisted.map(r=>easternParts(r.at*1000).day).sort();
 return {snapshotDate:pins.snapshotDate,sourceCommit:pins.commit,players:seen.map(named),rows,bidsNotListed:bids,otherAuctionWins:unlisted.length,otherAuctionFrom:days[0]??null,otherAuctionTo:days.at(-1)??null};
}
export function readTrackedTransactions(cwd,snapshot){
 const raw=Object.fromEntries(Object.entries(TRANSACTION_SOURCES).map(([key,p])=>{
  const bytes=execFileSync('git',['show',p.commit+':'+p.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
  if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)refuse('source digest mismatch: '+key);
  return [key,JSON.parse(bytes.toString('utf8'))];
 }));
 return reconcileTransactions(raw,snapshot);
}

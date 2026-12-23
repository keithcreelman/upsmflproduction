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
export const TRANSACTION_SOURCES=Object.freeze({
 transactions:{commit:SOURCE.commit,path:SOURCE.folder+'/transactions.json',sha256:PINS.digests.transactions},
 results:DRAFT_SOURCES.results,directory:MARKET_SOURCES.directory
});
export const MOVE_KINDS=Object.freeze(['trade','blindBid','freeAgent','freeAgentAuction','expiredRookieAuction','draft','ir','taxi','commissioner']);
/** p<player> · f<year>-<round>-<original franchise> future pick · d<year>-<round>-<slot> official pick · m<dollars> traded salary */
export const REF=/^(?:p\d{1,10}|f20\d\d-[1-6]-00(?:0[1-9]|1[0-2])|d20\d\d-[1-6]-(?:0[1-9]|1[0-2])|m[1-9]\d{0,6})$/;
const refuse=why=>{throw Error('Transaction snapshot refused: '+why);};
const SILENT=new Set(['LOCK_ALL_PLAYERS','UNLOCK_ALL_PLAYERS','BBID_AUTO_PROCESS_WAIVERS']);
const displayName=n=>{const i=n.indexOf(', ');return i<1?n:n.slice(i+2)+' '+n.slice(0,i);};
const cleanName=n=>typeof n==='string'&&n.trim()===n&&n.length>0&&n.length<=120&&!/[@<>\\/\x00-\x1f\x7f]/.test(n);
const items=(text,why)=>{if(typeof text!=='string'||(text!==''&&!/^(?:[A-Z0-9_]+,)+$/.test(text)))refuse(why);return text.split(',').filter(Boolean);};
const players=(text,why)=>items(text,why).map(x=>/^\d{1,10}$/.test(x)?'p'+x:refuse(why));
const dollars=v=>/^[1-9]\d{0,6}$/.test(v)?Number(v):refuse('amount');
export function tradeAsset(token,season){
 let m;
 if(/^\d{1,10}$/.test(token))return 'p'+token;
 if((m=/^BB_(\d+)$/.exec(token)))return 'm'+dollars(m[1]);
 // MFL counts a current-year pick's round and slot from zero: DP_0_3 is pick 1.04.
 if((m=/^DP_(\d)_(\d{1,2})$/.exec(token))){const r='d'+season+'-'+(Number(m[1])+1)+'-'+String(Number(m[2])+1).padStart(2,'0');if(REF.test(r))return r;}
 if((m=/^FP_(\d{4})_(\d{4})_(\d)$/.exec(token))){const r='f'+m[2]+'-'+m[3]+'-'+m[1];if(REF.test(r))return r;}
 return refuse('unknown trade asset');
}
export function reconcileTransactions(raw,snapshot,pins=PINS){
 const log=raw.transactions?.transactions?.transaction,ids=new Set(snapshot.rows.map(r=>r.franchiseId)),season=pins.season;
 const units=[raw.results?.draftResults?.draftUnit].flat(),picks=units.flatMap(u=>u?.draftPick??[]);
 if(!Array.isArray(log)||!log.length||ids.size!==12||!picks.length)refuse('source coverage');
 const auction=key=>{const r=snapshot.calendar.rows.find(r=>r.key===key&&r.season===season&&r.basis==='recorded');return r?.start&&r.end?r:refuse('auction dates');};
 const auctions=[['freeAgentAuction',auction('freeAgentAuction')],['expiredRookieAuction',auction('expiredRookieAuction')]];
 const all=[];let bids=0;
 log.forEach((t,i)=>{
  if(SILENT.has(t.type)){if(t.franchise!=='')refuse('league-wide record names a franchise');return;}
  const at=/^\d{10}$/.test(t.timestamp)?Number(t.timestamp):refuse('time');
  if(!ids.has(t.franchise))refuse('unknown franchise');
  if(t.by_commish!==undefined&&t.by_commish!=='1')refuse('commissioner marker');
  const row={at,kind:null,franchiseId:t.franchise,partnerId:null,added:[],removed:[],amount:null,byCommissioner:t.by_commish==='1'};
  const parts=typeof t.transaction==='string'?t.transaction.split('|'):[];
  const shape=n=>{if(parts.length!==n)refuse('record shape: '+t.type);};
  if(t.type==='AUCTION_BID'||t.type==='AUCTION_INIT'){bids++;return;}
  if(t.type==='TRADE'){
   // A side that sent nothing is a lone comma. The commissioner's three-team trades are logged as two-team records, some one-sided.
   if(!ids.has(t.franchise2)||t.franchise2===t.franchise)refuse('trade partner');
   const side=s=>s===','?[]:items(s,'trade assets').map(x=>tradeAsset(x,season));
   Object.assign(row,{kind:'trade',partnerId:t.franchise2,removed:side(t.franchise1_gave_up),added:side(t.franchise2_gave_up)});
  }else if(t.type==='BBID_WAIVER'){shape(3);Object.assign(row,{kind:'blindBid',added:players(parts[0],'blind bid'),amount:dollars(parts[1]),removed:players(parts[2],'blind bid')});if(row.added.length!==1)refuse('blind bid');}
  else if(t.type==='FREE_AGENT'||t.type==='LOAD_ROSTERS'){shape(2);Object.assign(row,{kind:t.type==='FREE_AGENT'?'freeAgent':'commissioner',added:players(parts[0],'roster move'),removed:players(parts[1],'roster move')});if(row.kind==='commissioner'&&!row.byCommissioner)refuse('roster load without the commissioner marker');}
  else if(t.type==='AUCTION_WON'){shape(3);const day=easternParts(at*1000).day;Object.assign(row,{kind:auctions.find(([,r])=>day>=r.start&&day<=r.end)?.[0]??'unlisted',added:players(parts[0]+',','auction win'),amount:dollars(parts[1])});}
  // added = moved onto the list (IR or taxi squad); removed = moved back to the active roster
  else if(t.type==='IR')Object.assign(row,{kind:'ir',added:players(t.deactivated,'IR move'),removed:players(t.activated,'IR move')});
  else if(t.type==='TAXI')Object.assign(row,{kind:'taxi',added:players(t.demoted,'taxi move'),removed:players(t.promoted,'taxi move')});
  else refuse('unknown record type');
  if(!row.added.length&&!row.removed.length)refuse('empty move');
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

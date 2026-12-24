// A4-T1-08: recorded draft inventory and results; no future official slot or transaction inference.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {ROSTER_SOURCE} from './rosters_snapshot.mjs';
import {MARKET_SOURCES} from './market_snapshot.mjs';
import {PINS} from './source_pins.mjs';
import {readOwnership} from './ownership_register.mjs';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
const IDS=SIM_FRANCHISES.map(f=>f.id).sort();
export const DRAFT_SOURCES=Object.freeze({
 assets:ROSTER_SOURCE.assets,
 results:{commit:SOURCE.commit,path:SOURCE.folder+'/draftResults.json',sha256:PINS.digests.draftResults},
 history:MARKET_SOURCES.history,
 older:{commit:SOURCE.commit,path:PINS.older.path,blob:PINS.older.blob}
});
const refuse=why=>{throw Error('Draft snapshot refused: '+why);};
const key=(year,round,original)=>[year,round,original].join('|');
const idOk=id=>typeof id==='string'&&/^\d{1,10}$/.test(id);
const nameOk=name=>typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f]/.test(name);
const official=(year,round,slot)=>key(year,round,slot);
// Every past pick carries the team name of its own season, and which of today's teams its owner has now (null: an owner no longer in UPS).
export function reconcileDraft(raw,pins=PINS,ownership){
 if(!ownership)refuse('no ownership register');
 const assets=raw.assets?.by_fid,meta=raw.assets?.meta,old=raw.older?.picks,history=raw.history?.picks,results=raw.results?.draftResults?.draftUnit;
 if(!assets||Object.keys(assets).sort().join()!==IDS.join()||meta?.year!=='2026'||meta.league_id!=='74598'||meta.generated_at_utc!==pins.assets.generatedAt||
 !Array.isArray(old)||old.length!==72||raw.older?.meta?.generated_at_utc!==pins.older.generatedAt||!Array.isArray(history)||history.length!==pins.totals.history||
 !Array.isArray(results?.draftPick)||results.draftPick.length!==72||results.unit!=='LEAGUE')refuse('source coverage');
 const oldByPick=new Map();
 for(const p of old){
  if(p.year!=='2027'||!Number.isInteger(p.round)||p.round<1||p.round>6||!IDS.includes(p.original_owner_fid)||!IDS.includes(p.current_owner_fid))refuse('invalid older pick');
  const k=key(p.year,p.round,p.original_owner_fid);if(oldByPick.has(k))refuse('duplicate older pick');oldByPick.set(k,p.current_owner_fid);
 }
 const inventory=[],seen=new Set();
 for(const fid of IDS){
  const a=assets[fid];
  if(!Array.isArray(a.future_picks)||!Array.isArray(a.current_picks)||a.current_picks.length!==0)refuse('unexpected asset type');
  for(const p of a.future_picks){
   if(p.year!=='2027'||!['1','2','3','4','5'].includes(p.round)||!IDS.includes(p.original_fid)||p.asset_id!=='FP_'+p.year+'_'+p.round+'_'+p.original_fid)refuse('invalid inventory pick');
   const k=key(p.year,p.round,p.original_fid);
   if(seen.has(k)||!oldByPick.has(k))refuse('duplicate inventory or missing earlier reference');
   seen.add(k);inventory.push({year:2027,round:Number(p.round),originalFranchiseId:p.original_fid,holderFranchiseId:fid,olderRecordDiffers:oldByPick.get(k)!==fid});
  }
 }
 if(inventory.length!==60||inventory.filter(p=>p.olderRecordDiffers).length!==pins.totals.olderDiffers)refuse('inventory or comparison totals');
 for(const id of IDS)for(let round=1;round<=5;round++)if(!seen.has(key('2027',round,id)))refuse('missing original franchise round');
 const historyRows=[],bySlot=new Map(),playersBySeason=new Set();
 for(const p of history){
  if(!Number.isInteger(p.season)||p.season<2012||p.season>2026||!Number.isInteger(p.round)||p.round<1||p.round>6||
    !Number.isInteger(p.slot)||p.slot<1||p.slot>12||!idOk(p.player_id)||!nameOk(p.player_name)||
    typeof p.position!=='string'||!/^[A-Z+]{0,10}$/.test(p.position)||(p.franchise_id!==null&&!IDS.includes(p.franchise_id)))refuse('invalid historical selection');
  const k=official(p.season,p.round,p.slot),playerKey=key(p.season,p.player_id,'');
  if(bySlot.has(k)||playersBySeason.has(playerKey))refuse('duplicate historical selection');
  playersBySeason.add(playerKey);
  const row={year:p.season,round:p.round,slot:p.slot,franchiseId:p.franchise_id,teamName:p.franchise_id===null?null:ownership.teamName(p.season,p.franchise_id),todaysTeamId:p.franchise_id===null?null:ownership.todaysTeam(p.season,p.franchise_id),playerId:p.player_id,name:p.player_name,position:p.position||null};
  bySlot.set(k,row);historyRows.push(row);
 }
 const checked=new Set();
 for(const p of results.draftPick){
  if(!/^0[1-6]$/.test(p.round)||!/^(0[1-9]|1[0-2])$/.test(p.pick))refuse('invalid MFL slot');
  const k=official(2026,Number(p.round),Number(p.pick)),h=bySlot.get(k);
  if(checked.has(k)||!h||h.playerId!==p.player||h.franchiseId!==p.franchise)refuse('MFL result and history disagreement');
  checked.add(k);
 }
 if(checked.size!==72||historyRows.filter(p=>p.year===2026).length!==72||historyRows.filter(p=>p.franchiseId===null).length!==pins.totals.historyUnmapped)refuse('historical verification totals');
 return {inventory,history:historyRows.sort((a,b)=>b.year-a.year||a.round-b.round||a.slot-b.slot),snapshotDate:SOURCE.snapshotDate,inventoryAt:meta.generated_at_utc,olderAt:raw.older.meta.generated_at_utc,historyAt:raw.history.meta?.generated_at_utc,sourceCommit:SOURCE.commit,assetsCommit:ROSTER_SOURCE.assets.commit,verifiedSelections:checked.size,olderMismatches:pins.totals.olderDiffers};
}
export function checkedDraft(read,ownership){
 const raw=Object.fromEntries(Object.entries(DRAFT_SOURCES).map(([k,p])=>{
  const bytes=read(p);
  const digest=p.sha256?createHash('sha256').update(bytes).digest('hex'):createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(digest!==(p.sha256??p.blob))refuse('source digest mismatch: '+k);
  return [k,JSON.parse(bytes.toString('utf8'))];
 }));
 return reconcileDraft(raw,PINS,ownership);
}
export function readTrackedDraft(cwd){
 return checkedDraft(p=>execFileSync('git',['show',p.commit+':'+p.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}),readOwnership(cwd,PINS.season));
}

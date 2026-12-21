// A4-T1-03: tracked roster membership/status + independently recorded franchise assets.
// Do not emit contracts, money, picks, owner names, or current NFL availability claims.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
import {SOURCE} from './standings_snapshot.mjs';
export const ROSTER_SOURCE=Object.freeze({
  date:SOURCE.snapshotDate,season:SOURCE.season,week:15,
  roster:Object.freeze({commit:SOURCE.commit,path:SOURCE.folder+'/rosters.json',sha256:'c0db716b763b8f712b255096c9bce5b88bf13e7e84e72ef6fb0af7527396fd86'}),
  assets:Object.freeze({commit:'6e565094c87ea6ea3e9265ceec4eea81fb48cf4a',path:'site/rookies/franchise_assets_2026.json',sha256:'358d4e760ce666487758db0b728321b22aac67cc8b1f6aa20a9057aa0c8dc276'})
});
const IDS=SIM_FRANCHISES.map(f=>f.id).sort();
const STATUS=['ROSTER','INJURED_RESERVE','TAXI_SQUAD'];
const refuse=why=>{throw new Error('Roster snapshot refused: '+why);};
const idOk=id=>typeof id==='string'&&/^\d{1,10}$/.test(id);
const codeOk=code=>typeof code==='string'&&/^[A-Z]{1,5}$/.test(code);
const nameOk=name=>typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f]/.test(name);
function exactFranchises(ids){
  if(ids.length!==IDS.length||new Set(ids).size!==IDS.length||ids.some(id=>!IDS.includes(id)))refuse('franchise coverage');
}
export function reconcileRosters(rosterExport,assetsExport){
  const franchises=rosterExport.rosters?.franchise;
  const assets=assetsExport.by_fid,meta=assetsExport.meta;
  if(!Array.isArray(franchises)||!assets||!meta||meta.year!==String(ROSTER_SOURCE.season)||meta.league_id!=='74598'||meta.n_franchises!==12||
    meta.generated_at_utc!=='2026-12-20T15:26:28.959982+00:00')refuse('source metadata');
  exactFranchises(franchises.map(f=>f.id));exactFranchises(Object.keys(assets));
  const byPlayer=new Map();
  for(const f of franchises){
    if(f.week!==String(ROSTER_SOURCE.week)||!Array.isArray(f.player))refuse('roster week or player list');
    for(const p of f.player){
      if(!idOk(p.id)||byPlayer.has(p.id)||!STATUS.includes(p.status))refuse('invalid or duplicate roster player');
      byPlayer.set(p.id,{franchiseId:f.id,rosterStatus:p.status});
    }
  }
  const rows=[],seen=new Set();
  for(const id of IDS){
    if(!Array.isArray(assets[id].players))refuse('missing asset players');
    for(const p of assets[id].players){
      const roster=byPlayer.get(p.player_id);
      if(!roster||seen.has(p.player_id)||roster.franchiseId!==id||roster.rosterStatus!==p.roster_status)refuse('membership or status disagreement');
      if(!nameOk(p.display)||!codeOk(p.position)||!codeOk(p.nfl_team))refuse('invalid player directory fields');
      seen.add(p.player_id);
      rows.push(Object.freeze({franchiseId:id,playerId:p.player_id,name:p.display,position:p.position,nflTeam:p.nfl_team,rosterStatus:p.roster_status}));
    }
  }
  if(byPlayer.size!==482||seen.size!==482||rows.length!==482)refuse('expected 482 matching players');
  const counts=Object.fromEntries(STATUS.map(s=>[s,rows.filter(p=>p.rosterStatus===s).length]));
  if(counts.ROSTER!==356||counts.INJURED_RESERVE!==40||counts.TAXI_SQUAD!==86)refuse('status totals');
  return Object.freeze({snapshotDate:ROSTER_SOURCE.date,season:ROSTER_SOURCE.season,week:ROSTER_SOURCE.week,
    rosterCommit:ROSTER_SOURCE.roster.commit,assetsCommit:ROSTER_SOURCE.assets.commit,assetsAt:meta.generated_at_utc,
    rows:Object.freeze(rows.sort((a,b)=>a.franchiseId.localeCompare(b.franchiseId)||a.name.localeCompare(b.name)||a.playerId.localeCompare(b.playerId)))});
}
export function checkedRosters(read){
  const decoded=Object.fromEntries(['roster','assets'].map(key=>{
    const p=ROSTER_SOURCE[key],bytes=read(p);
    if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)refuse('source digest mismatch: '+key);
    return [key,JSON.parse(bytes.toString('utf8'))];
  }));
  return reconcileRosters(decoded.roster,decoded.assets);
}
export function readTrackedRosters(cwd){
  return checkedRosters(p=>execFileSync('git',['show',p.commit+':'+p.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}));
}

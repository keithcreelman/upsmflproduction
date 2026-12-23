// A4-T1-05: recorded contracts only. No inferred transactions, executable cap room, or raw contractInfo in UI.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {ROSTER_SOURCE,reconcileRosters} from './rosters_snapshot.mjs';
import {PINS} from './source_pins.mjs';
import {parseTeamRows,etDate} from '../../src/data/cap_adjustments.js';
import {parseContract as readContract,wholeDollars as int} from '../../src/data/contract_text.js';
const pin=name=>({commit:SOURCE.commit,path:SOURCE.folder+'/'+name+'.json',sha256:PINS.digests[name]});
export const CONTRACT_SOURCES=Object.freeze({
 rosters:ROSTER_SOURCE.roster,assets:ROSTER_SOURCE.assets,
 salaries:pin('salaries'),
 league:pin('league'),
 leagueStandings:pin('leagueStandings')
});
const fail=why=>{throw Error('Contract snapshot refused: '+why);};
export const parseContract=p=>readContract(p,SOURCE.season);
export function reconcileContracts(raw,snapshot){
 const directory=reconcileRosters(raw.rosters,raw.assets);
 if(snapshot.rosters.rows.length!==directory.rows.length||directory.rows.some((p,i)=>JSON.stringify(p)!==JSON.stringify(snapshot.rosters.rows[i])))fail('roster projection disagreement');
 const salaries=new Map();
 for(const p of raw.salaries.salaries.leagueUnit.player){if(salaries.has(p.id))fail('duplicate salary player');salaries.set(p.id,p);}
 const assets=new Map(Object.entries(raw.assets.by_fid).flatMap(([id,f])=>f.players.map(p=>[p.player_id,{...p,franchiseId:id}])));
 const rows=[];
 for(const f of raw.rosters.rosters.franchise)for(const p of f.player){
  const s=salaries.get(p.id),a=assets.get(p.id);
  if(!s||!a||a.franchiseId!==f.id||['salary','contractYear','contractStatus','contractInfo'].some(key=>p[key]!==s[key])||
    int(a.salary)!==int(p.salary)||String(a.contract_year)!==p.contractYear||a.contract_status!==p.contractStatus||a.roster_status!==p.status)fail('recorded contract disagreement');
  rows.push({playerId:p.id,franchiseId:f.id,rosterStatus:p.status,...parseContract(p)});
 }
 const league=raw.league.league,capSetting=int(league.salaryCapAmount),irPercent=int(league.includeIRWithSalary);
 const ids=snapshot.rows.map(r=>r.franchiseId).sort(),lf=league.franchises.franchise,standings=raw.leagueStandings.leagueStandings.franchise;
 if(ids.length!==12||capSetting!==300000||irPercent!==50||[lf,standings].some(list=>list.length!==12||list.map(f=>f.id).sort().join()!==ids.join())||lf.some(f=>f.salaryCapAmount!==''))fail('cap settings or franchise coverage');
 const summaries=ids.map(franchiseId=>{
  const own=rows.filter(r=>r.franchiseId===franchiseId);
  const reported=standings.find(f=>f.id===franchiseId).salary;
  if(!/^\$\d+\.00$/.test(reported))fail('invalid standings salary');
  const reportedSalary=int(reported.slice(1,-3));
  const subtotals=['ROSTER','INJURED_RESERVE','TAXI_SQUAD'].map(status=>({status,amounts:[0,1,2].map(i=>own.filter(r=>r.rosterStatus===status).reduce((sum,r)=>sum+(r.salarySchedule[i]??0),0))}));
  const gross=[0,1,2].map(i=>subtotals.reduce((sum,r)=>sum+r.amounts[i],0));
  return {franchiseId,reportedSalary,capSetting,reportedDifference:capSetting-reportedSalary,subtotals,gross,operativeRoom:null};
 });
 return {season:SOURCE.season,snapshotDate:SOURCE.snapshotDate,sourceCommit:SOURCE.commit,irPercent,rows,summaries};
}
export function checkedContracts(read,snapshot){
 const raw=Object.fromEntries(Object.entries(CONTRACT_SOURCES).map(([key,p])=>{
  const bytes=read(p);if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)fail('source digest mismatch: '+key);
  return [key,JSON.parse(bytes.toString('utf8'))];
 }));
 return reconcileContracts(raw,snapshot);
}
export function readTrackedContracts(cwd,snapshot){
 return checkedContracts(p=>execFileSync('git',['show',p.commit+':'+p.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}),snapshot);
}

/**
 * MFL's salary adjustments for one season, team by team: {season,snapshotDate,teams:[{franchiseId,total,items}]}. raw: the salaryAdjustments export.
 * names: playerId -> name. The entry's own text never leaves this function, because it can hold ids and names; only the parts the page shows do.
 * Refuses unless every row belongs to a known team and every team's entries add up to MFL's salary total less its salaries.
 */
export function reconcileAdjustments(raw,contracts,names=new Map()){
 const list=raw?.salaryAdjustments?.salaryAdjustment,season=contracts.season,known=new Set(contracts.summaries.map(s=>s.franchiseId));
 if(!list)fail('salary adjustments missing');
 const all=[].concat(list),byTeam=new Map([...known].map(id=>[id,[]]));
 for(const r of all){
  if(!known.has(r?.franchise_id))fail('adjustment for an unknown franchise');
  const posted=etDate(r.timestamp);
  if(!posted||!/^-?\d+$/.test(r.amount??''))fail('invalid adjustment');
  byTeam.get(r.franchise_id).push({amount:r.amount,franchise_id:r.franchise_id,explanation:r.description,posted:r.timestamp});
 }
 const teams=contracts.summaries.map(s=>{
  const own=status=>s.subtotals.find(x=>x.status===status).amounts[0],expected=s.reportedSalary-own('ROSTER')-own('INJURED_RESERVE')*contracts.irPercent/100;
  const parsed=parseTeamRows(byTeam.get(s.franchiseId),{fid:s.franchiseId,season,total:expected,resolveName:id=>names.get(id)??null});
  if(parsed.unverified||parsed.duplicates||!parsed.reconciled||parsed.total!==expected)fail('adjustments do not add up to the reported salary');
  const items=parsed.items.map(({category,amount,playerId,playerName,posted,cutDate,detail})=>({category,amount,playerId,playerName:playerName?.replace(/^([^,]+), (.+)$/,'$2 $1')??null,posted:posted??null,cutDate,detail}));
  return {franchiseId:s.franchiseId,total:parsed.total,items};
 });
 return {season,snapshotDate:contracts.snapshotDate,teams};
}

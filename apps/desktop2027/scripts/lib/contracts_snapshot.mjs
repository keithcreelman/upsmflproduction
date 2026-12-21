// A4-T1-05: recorded contracts only. No inferred transactions, executable cap room, or raw contractInfo in UI.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {ROSTER_SOURCE,reconcileRosters} from './rosters_snapshot.mjs';
const pin=(name,sha256)=>({commit:SOURCE.commit,path:SOURCE.folder+'/'+name+'.json',sha256});
export const CONTRACT_SOURCES=Object.freeze({
 rosters:ROSTER_SOURCE.roster,assets:ROSTER_SOURCE.assets,
 salaries:pin('salaries','df328013adedc13dd402a71a549daa0a149d71e40721a7d3d5def31f92c5a47a'),
 league:pin('league','30718d23d9e6e912c35c44799c1d14db77238d9d27be25e9111159fec2ace201'),
 leagueStandings:pin('leagueStandings',SOURCE.digests.leagueStandings)
});
const fail=why=>{throw Error('Contract snapshot refused: '+why);};
const int=v=>{if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v)))fail('invalid amount');return Number(v);};
const k=v=>{if(!/^\d+(?:\.\d{1,3})?$/.test(v))fail('invalid contract money');return Math.round(Number(v)*1000);};
const codes=new Set('Rookie-Draft Vet-Ext2-FL Vet-WW-BL Vet-Ext1-FL Vet-Ext1 Vet-FAA-FL Vet-FAA Vet-WW Vet-ERA Rookie-WW Vet-MYM Vet-Ext1-BL Vet-Ext2-BL Vet-Ext2 Vet-FAA-BL Tag Rookie-FAA Rookie-MYM Vet-ERA-BL'.split(' '));
export function parseContract(p){
 const salary=int(p.salary),remainingYears=int(p.contractYear),info=p.contractInfo;
 if(typeof info!=='string'||!codes.has(p.contractStatus))fail('unknown contract status or missing info');
 const parts=info.split('|').map(s=>s.trim());
 const get=(re)=>{const found=parts.filter(s=>re.test(s));if(found.length!==1)fail('missing or duplicate contract field');return found[0].match(re);};
 const term=Number(get(/^CL\s+([123])$/i)[1]);
 const tcv=k(get(/^TCV\s+(\d+(?:\.\d+)?)K?$/i)[1]);
 const aavSegments=get(/^AAV\s+(\d+(?:\.\d+)?K?(?:,\s*\d+(?:\.\d+)?K?)*)$/i)[1].split(',').map(v=>k(v.trim().replace(/K$/i,'')));
 if(remainingYears<1||remainingYears>term)fail('remaining years exceed term');
 const schedule=[...info.matchAll(/\bY([123])\s*[-:]\s*(\d+(?:\.\d+)?)\s*K?/gi)];
 let values;
 if(schedule.length){
  if(schedule.length!==term||schedule.some((m,i)=>Number(m[1])!==i+1))fail('invalid explicit schedule');
  values=schedule.map(m=>k(m[2]));
 }else if(term===1){values=[salary];}else fail('missing multiyear schedule');
 if(values.reduce((a,b)=>a+b,0)!==tcv||values[term-remainingYears]!==salary)fail('schedule disagrees with recorded salary or total');
 const g=parts.filter(s=>/^GTD:/i.test(s));
 const guarantees=g.map(v=>v.match(/^GTD:\s*(\d+(?:\.\d+)?)(K?)$/i));
 const guarantee=g.length===1?guarantees[0]:null;
 if(guarantees.some(v=>!v))fail('invalid guarantee');
 return {currentSalary:salary,remainingYears,term,contractStatus:p.contractStatus,tcv,aavSegments,recordedGuarantee:guarantee?(guarantee[2]?k(guarantee[1]):int(guarantee[1])):null,
  guaranteeAmbiguous:g.length>1,explicitSchedule:!!schedule.length,salarySchedule:Array.from({length:3},(_,i)=>i<remainingYears?values[term-remainingYears+i]:null),endSeason:SOURCE.season+remainingYears-1};
}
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

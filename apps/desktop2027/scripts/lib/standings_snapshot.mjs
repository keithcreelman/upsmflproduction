// A4-T1-01/02: frozen regular-season sources only, no live reads, no private fields emitted.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { validateStandingsCandidate, compareStandingsCandidates } from './standings_candidate.mjs';
import { SIM_FRANCHISES } from '../../src/data/sim_franchises.js';
export const SOURCE = Object.freeze({
  commit:'09eaf39d5220b7973b81faee8c07f7221401ab21',
  commitUtc:'2026-12-20T15:11:12Z',
  snapshotDate:'2026-12-20', season:2026, throughWeek:14,
  folder:'data/mfl-snapshots/2026-12-20',
  digests:Object.freeze({
    leagueStandings:'8d792bfb7dfc8e2b926002c799fb2cf72563a044af53e8c1129ba90cee4c6a78',
    schedule:'6629f402d55d12433aa6749ac8fb0df16e00ccd537cbc5c428d76633e1ce5b47',
    weeklyResults:'be242e71f36a1640cb884b922db05ffe19657c421eb20a4afbd303ac8cee41b7'
  })
});
const IDS=SIM_FRANCHISES.map(f=>f.id).sort();
const refuse=(why)=>{throw new Error('Standings snapshot refused: '+why);};
function count(v){if(typeof v!=='string'||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))refuse('invalid record');return Number(v);}
function tenths(v){if(typeof v!=='string'||!/^\d+(?:\.\d)?$/.test(v)||!Number.isSafeInteger(Math.round(Number(v)*10)))refuse('invalid score');return Math.round(Number(v)*10);}
function derive(weeks,flagged){
  if(!Array.isArray(weeks))refuse('missing weekly rows');
  const byId=new Map(IDS.map(id=>[id,{franchiseId:id,wins:0,losses:0,ties:0,weekly:new Map(),opponent:0,games:0}]));
  const matches=new Set(),matchKeys=new Set(),seenWeeks=new Set();
  for(const week of weeks){
    const n=count(week.week);
    if(n<1||n>17||seenWeeks.has(n))refuse('invalid or duplicate week');
    seenWeeks.add(n);
    if(n>SOURCE.throughWeek){
      if(flagged&&(week.matchup||[]).some(m=>m.regularSeason!=='0'))refuse('unexpected regular-season game after cutoff');
      continue;
    }
    if(!Array.isArray(week.matchup))refuse('missing completed matchup');
    for(const m of week.matchup){
      if(flagged&&m.regularSeason!=='1')refuse('non-regular matchup in regular-season window');
      if(!Array.isArray(m.franchise)||m.franchise.length!==2)refuse('invalid matchup');
      const [a,b]=m.franchise.map(f=>({id:f.id,score:tenths(f.score),result:f.result}));
      if(a.id===b.id||!byId.has(a.id)||!byId.has(b.id))refuse('unknown matchup ID');
      const expected=a.score>b.score?['W','L']:a.score<b.score?['L','W']:['T','T'];
      if(a.result!==expected[0]||b.result!==expected[1])refuse('score and result conflict');
      const pair=[a,b].sort((x,y)=>x.id.localeCompare(y.id));
      const key=JSON.stringify([n,...pair.map(f=>f.id)]);
      // A franchise cannot have two head-to-head meetings with the same opponent in one UPS week.
      if(matchKeys.has(key))refuse('duplicate matchup');
      matchKeys.add(key);
      for(const [x,y] of [[a,b],[b,a]]){
        const r=byId.get(x.id);
        if(r.weekly.has(n)&&r.weekly.get(n)!==x.score)refuse('conflicting weekly score');
        r.weekly.set(n,x.score);r.opponent+=y.score;r.games++;
        r[{W:'wins',L:'losses',T:'ties'}[x.result]]++;
      }
      // Retain only sanitized matchup values for comparison and local score review.
      matches.add(JSON.stringify([n,...pair.map(f=>[f.id,f.score,f.result])]));
    }
  }
  if(matches.size!==222||matchKeys.size!==222)refuse('expected 222 unique matchups');
  const rows=IDS.map(id=>{
    const r=byId.get(id);
    if(r.games!==37||r.weekly.size!==SOURCE.throughWeek)refuse('incomplete franchise coverage');
    return {franchiseId:id,wins:r.wins,losses:r.losses,ties:r.ties,
      pointsFor:[...r.weekly.values()].reduce((a,b)=>a+b,0)/10,
      pointsAgainst:Math.round(r.opponent*10/r.games)/100};
  });
  return {rows,keys:[...matches].sort()};
}
export function reconcileSnapshot(raw){
  const a=derive(raw.schedule?.schedule?.weeklySchedule,false);
  const b=derive(raw.weeklyResults?.allWeeklyResults?.weeklyResults,true);
  if(JSON.stringify(a.keys)!==JSON.stringify(b.keys))refuse('matchup exports disagree');
  const normalize=rows=>validateStandingsCandidate({schema:'ups-standings-candidate-v1',season:SOURCE.season,
    throughWeek:SOURCE.throughWeek,asOfUtc:SOURCE.commitUtc,sourceSha256:SOURCE.digests.weeklyResults,rows});
  // The candidate timestamp is the recorded Git commit time, not API capture time.
  const candidate=normalize(b.rows), comparison=compareStandingsCandidates(candidate,normalize(a.rows));
  if(!comparison.matched||comparison.comparedFields!==60)refuse('normalized exports disagree');
  const summary=raw.leagueStandings?.leagueStandings?.franchise;
  if(!Array.isArray(summary)||summary.length!==IDS.length||new Set(summary.map(f=>f.id)).size!==IDS.length)refuse('invalid standings summary coverage');
  for(const r of candidate.rows){
    const s=summary.find(f=>f.id===r.franchiseId);
    if(!s||count(s.h2hw)!==r.wins||count(s.h2hl)!==r.losses||count(s.h2ht??'0')!==r.ties||tenths(s.pf)!==Math.round(r.pointsFor*10))
      refuse('standings summary disagrees');
  }
  // Emit only the already cross-checked normalized regular-season matchup values.
  const matchups=b.keys.map(key=>{
    const [week,[franchiseA,scoreA,resultA],[franchiseB,scoreB,resultB]]=JSON.parse(key);
    return Object.freeze({week,franchiseA,franchiseB,pointsA:scoreA/10,pointsB:scoreB/10,resultA,resultB});
  }).sort((x,y)=>x.week-y.week||x.franchiseA.localeCompare(y.franchiseA)||x.franchiseB.localeCompare(y.franchiseB));
  return Object.freeze({snapshotDate:SOURCE.snapshotDate,season:SOURCE.season,throughWeek:SOURCE.throughWeek,
    sourceCommit:SOURCE.commit,sourceCommitUtc:SOURCE.commitUtc,rows:candidate.rows,matchups:Object.freeze(matchups)});
}
export function checkedSnapshot(read){
  const raw={};
  for(const [name,digest] of Object.entries(SOURCE.digests)){
    const bytes=read(name);
    if(createHash('sha256').update(bytes).digest('hex')!==digest)refuse('source digest mismatch: '+name);
    raw[name]=JSON.parse(bytes.toString('utf8'));
  }
  return reconcileSnapshot(raw);
}
export function readTrackedSnapshot(cwd){
  // Git object reads only. No checkout, fetch, auth token, MFL, Worker, or database.
  return checkedSnapshot(name=>execFileSync('git',['show',SOURCE.commit+':'+SOURCE.folder+'/'+name+'.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}));
}

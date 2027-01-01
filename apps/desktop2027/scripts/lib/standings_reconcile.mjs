// A4-T1-01/02: frozen regular-season sources only, no live reads, no private fields emitted.
import { validateStandingsCandidate, compareStandingsCandidates } from './standings_candidate.mjs';
import { SIM_FRANCHISES } from '../../src/data/sim_franchises.js';
import { PINS } from './source_pins.mjs';
export const SOURCE = Object.freeze({commit:PINS.commit,commitUtc:PINS.commitUtc,snapshotDate:PINS.snapshotDate,season:PINS.season,
  throughWeek:PINS.throughWeek,folder:PINS.folder,
  digests:Object.freeze({leagueStandings:PINS.digests.leagueStandings,schedule:PINS.digests.schedule,weeklyResults:PINS.digests.weeklyResults})});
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
// MFL's standings summary keeps the regular-season record. Its points total held every completed postseason week until December 28, 2026, and only the regular season from
// December 29. Either is exact, so either is taken, but one of the two has to fit all 12 franchises to the tenth. A mix is refused.
// Bye teams are listed beside the matchups. A completed week must score all 12 franchises once, so the expected total stays exact.
function laterPoints(weeks){
  const later=new Map(IDS.map(id=>[id,0]));
  for(const week of weeks){
    const n=count(week.week);
    if(n<=SOURCE.throughWeek||n>=PINS.rosterWeek)continue;
    const teams=[...(week.matchup||[]).flatMap(m=>m.franchise),...(week.franchise||[])];
    if(teams.length!==IDS.length||new Set(teams.map(f=>f.id)).size!==IDS.length)refuse('incomplete postseason week');
    for(const f of teams){if(!later.has(f.id))refuse('unknown postseason franchise');later.set(f.id,later.get(f.id)+tenths(f.score));}
  }
  return later;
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
  const later=laterPoints(raw.weeklyResults.allWeeklyResults.weeklyResults);
  const listed=r=>summary.find(f=>f.id===r.franchiseId),fits=extra=>candidate.rows.every(r=>tenths(listed(r).pf)===Math.round(r.pointsFor*10)+extra(r.franchiseId));
  for(const r of candidate.rows){
    const s=listed(r);
    if(!s||count(s.h2hw)!==r.wins||count(s.h2hl)!==r.losses||count(s.h2ht??'0')!==r.ties)refuse('standings summary disagrees');
  }
  if(!fits(id=>later.get(id))&&!fits(()=>0))refuse('standings summary disagrees');
  // Emit only the already cross-checked normalized regular-season matchup values.
  const matchups=b.keys.map(key=>{
    const [week,[franchiseA,scoreA,resultA],[franchiseB,scoreB,resultB]]=JSON.parse(key);
    return Object.freeze({week,franchiseA,franchiseB,pointsA:scoreA/10,pointsB:scoreB/10,resultA,resultB});
  }).sort((x,y)=>x.week-y.week||x.franchiseA.localeCompare(y.franchiseA)||x.franchiseB.localeCompare(y.franchiseB));
  return Object.freeze({snapshotDate:SOURCE.snapshotDate,season:SOURCE.season,throughWeek:SOURCE.throughWeek,
    sourceCommit:SOURCE.commit,sourceCommitUtc:SOURCE.commitUtc,rows:candidate.rows,matchups:Object.freeze(matchups)});
}

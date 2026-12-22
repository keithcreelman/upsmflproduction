// A4-T1-04: actual recorded regular-season player scores, current roster population only.
// MFL has no score for some player-weeks; do not treat missing as zero or NFL games played.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {PINS} from './source_pins.mjs';
const refuse=why=>{throw new Error('Player scores snapshot refused: '+why);};
const pidOk=id=>typeof id==='string'&&/^\d{1,10}$/.test(id);
function tenths(v){
  if(typeof v!=='string'||!/^\-?\d+(?:\.\d)?$/.test(v)||!Number.isSafeInteger(Math.round(Number(v)*10)))refuse('invalid score');
  return Math.round(Number(v)*10);
}
function matchKey(week,a,b){return JSON.stringify([week,...[a,b].sort()]);}
export function reconcilePlayerScores(raw,snapshot,pins=PINS){
  const through=snapshot.throughWeek;
  if(through!==SOURCE.throughWeek||!Array.isArray(snapshot.matchups)||!Array.isArray(snapshot.rosters?.rows))refuse('missing verified standings or rosters');
  const expected=new Map(snapshot.matchups.map(m=>[matchKey(m.week,m.franchiseA,m.franchiseB),m]));
  if(expected.size!==222)refuse('matchup coverage');
  const weeks=raw.allWeeklyResults?.weeklyResults;
  if(!Array.isArray(weeks))refuse('missing weekly results');
  const matchKeys=new Set(),weekKeys=new Set(),teamWeeks=new Map(),playerWeeks=new Map(),lineups=new Map();
  for(const w of weeks){
    const week=Number(w.week);
    if(!Number.isInteger(week)||week<1||week>17||weekKeys.has(week))refuse('invalid week');
    weekKeys.add(week);
    if(week>through)continue;
    if(!Array.isArray(w.matchup))refuse('missing matchup rows');
    for(const m of w.matchup){
      if(m.regularSeason!=='1'||!Array.isArray(m.franchise)||m.franchise.length!==2)refuse('non-regular or malformed matchup');
      const [a,b]=m.franchise,key=matchKey(week,a.id,b.id),verified=expected.get(key);
      if(!verified||matchKeys.has(key))refuse('unexpected or repeated matchup');
      matchKeys.add(key);
      for(const f of [a,b]){
        const isA=f.id===verified.franchiseA;
        const teamScore=tenths(f.score);
        if(teamScore!==Math.round((isA?verified.pointsA:verified.pointsB)*10)||f.result!==(isA?verified.resultA:verified.resultB))refuse('team score or outcome mismatch');
        if(!Array.isArray(f.player))refuse('missing player rows');
        const ids=new Set(),entries=[];let starterSum=0;
        for(const p of f.player){
          if(!pidOk(p.id)||ids.has(p.id)||!['starter','nonstarter'].includes(p.status))refuse('invalid or duplicate player row');
          ids.add(p.id);
          const score=Object.hasOwn(p,'score')?tenths(p.score):null;
          // Missing starter score contributes no reported points to the team total,
          // but remains null at the player level.
          if(p.status==='starter'&&score!==null)starterSum+=score;
          entries.push([p.id,score,p.status]);
          const k=week+'|'+p.id,v=JSON.stringify([f.id,score,p.status]);
          if(playerWeeks.has(k)&&playerWeeks.get(k).signature!==v)refuse('conflicting repeated player-week');
          playerWeeks.set(k,{signature:v,score});
        }
        if(starterSum!==teamScore)refuse('starter total disagrees with recorded franchise score');
        // Check the explicit submitted starter/nonstarter ID lists against the player rows.
        for(const [field,status] of [['starters','starter'],['nonstarters','nonstarter']]){
          if(typeof f[field]!=='string'||f[field].split(',').filter(Boolean).sort().join(',')!==entries.filter(e=>e[2]===status).map(e=>e[0]).sort().join(','))refuse('lineup membership disagreement');
        }
        const teamKey=week+'|'+f.id,signature=JSON.stringify(entries.sort((x,y)=>x[0].localeCompare(y[0])));
        if(teamWeeks.has(teamKey)&&teamWeeks.get(teamKey)!==signature)refuse('conflicting repeated franchise-week player list');
        teamWeeks.set(teamKey,signature);
        const lineup={week,franchiseId:f.id,points:teamScore/10,players:entries.map(([playerId,score,status])=>({playerId,points:score===null?null:score/10,status}))};
        lineups.set(teamKey,lineup);
      }
    }
  }
  if(matchKeys.size!==222||teamWeeks.size!==168||playerWeeks.size!==pins.totals.playerWeeks)refuse('incomplete player-week coverage');
  const rows=snapshot.rosters.rows.map(p=>{
    const scores=Array.from({length:through},(_,i)=>playerWeeks.get((i+1)+'|'+p.playerId)?.score??null);
    const available=scores.filter(s=>s!==null),total=available.reduce((a,b)=>a+b,0);
    return Object.freeze({playerId:p.playerId,weeks:Object.freeze(scores.map(s=>s===null?null:s/10)),scoredWeeks:available.length,
      points:available.length?total/10:null,ppg:available.length?total/10/available.length:null});
  });
  if(rows.length!==pins.totals.rostered||new Set(rows.map(p=>p.playerId)).size!==pins.totals.rostered||
    rows.filter(p=>p.scoredWeeks>0).length!==pins.totals.rosterScored||rows.reduce((n,p)=>n+p.scoredWeeks,0)!==pins.totals.rosterScoredWeeks)refuse('current roster score coverage');
  return Object.freeze({sourceCommit:SOURCE.commit,snapshotDate:SOURCE.snapshotDate,season:SOURCE.season,throughWeek:through,
    uniquePlayerWeeks:playerWeeks.size,teamWeeks:teamWeeks.size,lineups:Object.freeze([...lineups.values()].sort((a,b)=>a.week-b.week||a.franchiseId.localeCompare(b.franchiseId))),rows:Object.freeze(rows)});
}
export function checkedPlayerScores(read,snapshot){
  const bytes=read();
  if(createHash('sha256').update(bytes).digest('hex')!==SOURCE.digests.weeklyResults)refuse('source digest mismatch');
  return reconcilePlayerScores(JSON.parse(bytes.toString('utf8')),snapshot);
}
export function readTrackedPlayerScores(cwd,snapshot){
  return checkedPlayerScores(()=>execFileSync('git',['show',SOURCE.commit+':'+SOURCE.folder+'/weeklyResults.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}),snapshot);
}

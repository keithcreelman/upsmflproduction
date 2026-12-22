// Postseason results and the current week's pairings. Two independent exports (schedule, weeklyResults) must agree on every pair and score.
// Bracket names, seeds and draft-order implications are NOT in these exports, so none is stated or inferred.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
import {PINS} from './source_pins.mjs';
const refuse=why=>{throw Error('Postseason snapshot refused: '+why);};
const IDS=new Set(SIM_FRANCHISES.map(f=>f.id));
const LAST_WEEK=17;
const asList=v=>v===undefined||v===null?[]:Array.isArray(v)?v:[v];
const tenths=v=>{if(typeof v!=='string'||!/^\d+(?:\.\d)?$/.test(v))refuse('invalid score');return Math.round(Number(v)*10);};
function games(weeks,flagged,pins){
 if(!Array.isArray(weeks))refuse('missing weeks');
 const out=new Map(),seen=new Set();
 for(const w of weeks){
  const week=Number(w.week);
  if(!Number.isInteger(week)||week<1||week>LAST_WEEK||seen.has(week))refuse('invalid or duplicate week');
  seen.add(week);
  if(week<=pins.throughWeek||week>pins.rosterWeek)continue;
  const teams=new Set();
  for(const m of asList(w.matchup)){
   if(flagged&&m.regularSeason!=='0')refuse('regular-season flag after the cutoff');
   if(!Array.isArray(m.franchise)||m.franchise.length!==2)refuse('invalid matchup');
   const pair=[...m.franchise].sort((a,b)=>a.id<b.id?-1:1);
   for(const f of pair){if(!IDS.has(f.id)||teams.has(f.id))refuse('unknown or repeated franchise');teams.add(f.id);}
   const done=week<pins.rosterWeek;
   const [a,b]=done?pair.map(f=>tenths(f.score)):[null,null];
   if(done){const want=a>b?['W','L']:a<b?['L','W']:['T','T'];if(pair[0].result!==want[0]||pair[1].result!==want[1])refuse('score and result conflict');}
   out.set([week,pair[0].id,pair[1].id].join('|'),{week,franchiseA:pair[0].id,franchiseB:pair[1].id,
    ...(done?{pointsA:a/10,pointsB:b/10,resultA:pair[0].result,resultB:pair[1].result}:{})});
  }
 }
 return [...out.entries()].sort(([a],[b])=>a<b?-1:1).map(([,g])=>g);
}
// A week is complete only when MFL has moved the league to a later week. The current week carries pairings, never a score.
export function reconcilePostseason(raw,pins=PINS){
 const a=games(raw.schedule?.schedule?.weeklySchedule,false,pins),b=games(raw.weeklyResults?.allWeeklyResults?.weeklyResults,true,pins);
 if(JSON.stringify(a)!==JSON.stringify(b))refuse('exports disagree');
 return Object.freeze({currentWeek:pins.rosterWeek,completed:b.filter(g=>g.week<pins.rosterWeek),upcoming:b.filter(g=>g.week===pins.rosterWeek)});
}
export function readTrackedPostseason(cwd,pins=PINS){
 const raw={};
 for(const name of ['schedule','weeklyResults']){
  const bytes=execFileSync('git',['show',pins.commit+':'+pins.folder+'/'+name+'.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
  if(createHash('sha256').update(bytes).digest('hex')!==pins.digests[name])refuse('source digest mismatch: '+name);
  raw[name]=JSON.parse(bytes.toString('utf8'));
 }
 return reconcilePostseason(raw,pins);
}

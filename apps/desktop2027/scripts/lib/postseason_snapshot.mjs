// Postseason results and the current week's pairings. Two independent exports (schedule, weeklyResults) must agree on every pair and score.
// Bracket names, seeds and draft-order implications are NOT in these exports, so none is stated or inferred.
// Also here: the recorded lineups of the completed postseason weeks, and the recorded champion of every finished season.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
import {PINS} from './source_pins.mjs';
import {readOwnership,plainTeamName,shownTeamName} from './ownership_register.mjs';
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

// Lineups of the completed postseason weeks, in the shape of the regular-season lineups. A franchise with a bye has a recorded score too.
// Refused unless every franchise appears once a week, the starters add up to the recorded score, and matchup scores are the published ones.
export function reconcilePostseasonLineups(raw,postseason,pins=PINS){
 const rows=[],weeks=asList(raw.weeklyResults?.allWeeklyResults?.weeklyResults);
 const published=new Map(postseason.completed.flatMap(g=>[[g.week+'|'+g.franchiseA,g.pointsA],[g.week+'|'+g.franchiseB,g.pointsB]]));
 for(let week=pins.throughWeek+1;week<pins.rosterWeek;week++){
  const found=weeks.filter(w=>Number(w.week)===week);
  if(found.length!==1)refuse('lineup week');
  const paired=asList(found[0].matchup).flatMap(m=>asList(m.franchise)),teams=[...paired,...asList(found[0].franchise)];
  if(teams.length!==IDS.size||new Set(teams.map(f=>f.id)).size!==IDS.size||teams.some(f=>!IDS.has(f.id)))refuse('lineup coverage');
  for(const f of teams){
   const total=tenths(f.score),seen=new Set();let sum=0;
   const players=asList(f.player).map(p=>{
    if(!/^\d{1,6}$/.test(p.id||'')||seen.has(p.id)||!['starter','nonstarter'].includes(p.status))refuse('lineup player');
    seen.add(p.id);
    const none=p.score===undefined||p.score==='';
    if(!none&&!/^-?\d+(?:\.\d)?$/.test(p.score))refuse('lineup score');
    const n=none?null:Math.round(Number(p.score)*10);
    if(p.status==='starter')sum+=n??0;
    return {playerId:p.id,points:n===null?null:n/10,status:p.status};
   });
   if(!players.length||sum!==total)refuse('starters do not add up to the recorded score');
   if(paired.includes(f)&&published.get(week+'|'+f.id)!==total/10)refuse('lineup and matchup scores conflict');
   rows.push({week,franchiseId:f.id,points:total/10,players});
  }
 }
 return {rows:rows.sort((a,b)=>a.week-b.week||(a.franchiseId<b.franchiseId?-1:1))};
}
export function readTrackedPostseasonLineups(cwd,postseason,pins=PINS){
 const bytes=execFileSync('git',['show',pins.commit+':'+pins.folder+'/weeklyResults.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha256').update(bytes).digest('hex')!==pins.digests.weeklyResults)refuse('source digest mismatch: weeklyResults');
 return reconcilePostseasonLineups({weeklyResults:JSON.parse(bytes.toString('utf8'))},postseason,pins);
}

// The champion of each finished season under the team name of that season. Final finishes give the franchise; the season records give the name.
// Where the recorded playoff bracket exists, it must name the same champion. Owner names in these files are never read into the result.
const CHAMPION_FILES=Object.freeze({
 finishes:['tests/fixtures/final_finish_history_2010_2025.json','d44660a49e4e7d93262c3368f79f4448488ce7a322c07abe02c8eca7829c8842'],
 brackets:['tests/fixtures/playoff_brackets_recorded.json','1a058a1c580395804a5b7cb13b881920151f231ff073a4d5f4bb6776c296dec8'],
 seasons:['site/standings/allplay_history.json','25e6375a61ff98a962c018f9d526528094613b3f1cdf6f80dbbdb50f6512e24c']});
const plainName=plainTeamName;
// The league's ownership register must name the same champion, under the same team name, for every season.
export function reconcileChampions(raw,season,ownership){
 if(!ownership)refuse('no ownership register');
 const years=Object.keys(raw.finishes?.finishes??{}).map(Number).sort((a,b)=>b-a),rows=[];
 if(!years.length||years[0]!==season-1||years.some((y,i)=>i&&years[i-1]-y!==1))refuse('champion seasons');
 for(const year of years){
  const winners=Object.entries(raw.finishes.finishes[year]).filter(([,n])=>n===1).map(([id])=>id);
  if(winners.length!==1||!IDS.has(winners[0]))refuse('champion of '+year);
  const teamName=plainName(raw.seasons?.seasons?.[year]?.franchises?.[winners[0]]?.team);
  if(!teamName)refuse('champion team name of '+year);
  const bracket=asList(raw.brackets?.brackets?.[year]?.seeds).filter(s=>s.final_finish===1);
  if(bracket.length>1||(bracket.length&&(bracket[0].franchise_id!==winners[0]||plainName(bracket[0].franchise_name)!==teamName)))refuse('records disagree on the champion of '+year);
  const recorded=ownership.champion(year);if(recorded.franchiseId!==winners[0]||recorded.teamName!==shownTeamName(teamName))refuse('the ownership register disagrees on the champion of '+year);
  rows.push({year,franchiseId:winners[0],teamName:shownTeamName(teamName),sources:bracket.length?2:1});
 }
 return {rows};
}
export function readTrackedChampions(cwd,pins=PINS){
 const raw={};
 for(const [key,[file,digest]] of Object.entries(CHAMPION_FILES)){
  const bytes=execFileSync('git',['show',pins.commit+':'+file],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
  if(createHash('sha256').update(bytes).digest('hex')!==digest)refuse('champion source digest mismatch: '+key);
  raw[key]=JSON.parse(bytes.toString('utf8'));
 }
 return reconcileChampions(raw,pins.season,readOwnership(cwd,pins.season));
}

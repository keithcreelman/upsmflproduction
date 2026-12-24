// The league's own saved 2026 season forecasts (the published simulation), for League › Standings › Forecast history in the private build.
// Copied as they were saved, each with the week it covers and the moment it was made. Nothing is run, blended or worked out again here, and a week
// without a saved forecast stays missing. The internal comparison model in the same files is never read. Method: docs/wire/dynamic_forecast_model.md on main.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
export const FORECAST_SOURCES=Object.freeze({season:2026,preseason:'4bf3b4e60544cf6e4611ac5d40d8cde258d62593',replay:'8f606c839581fc9020ccf90ef4e38c711a27949e',
 weeks:Object.freeze({1:'939dcb30bb989c2c2697b19651a10df9da5b17b8',2:'66651e8532a09001a3c9310df7dcaa904d80a31c',5:'d948411f230d3345f984ebe760ab5c1ccc652e40',6:'3fcf3615a290ed3e5c45099bab937b3a1fab5ddb',7:'90e0fe00aaf761658a9b0cf5e44fc51624b8a115',8:'4a64d4f9dcab9e1cec4519ffefed2ad64ce547f4',9:'2457befc1d0a2d1e8ebcee1899e2e8d9d3ab03c7',10:'5d05c4d7c68d8ccfd4838be133f2d169bd85e7c6',11:'e05d8701900079c60ca7c422bc1cd5c1c9577ea7'})});
/** The first-round pick that goes with each finish, 1st to 12th (league rule: docs/league_context_v1.md, draft order). */
export const FINISH_SLOT=Object.freeze([12,11,10,9,7,8,1,2,3,4,5,6]);
const refuse=why=>{throw Error('Forecast refused: '+why);};
const chance=v=>typeof v==='number'&&v>=0&&v<=1?v:refuse('a chance outside 0 to 1');
const total=(rows,key,n)=>Math.abs(rows.reduce((s,r)=>s+r[key],0)-n)<.02||refuse(key+' does not add up');
/** raw: {preseason, weeks:{n: file}, replay} -> {season, saved:[{through, madeAt, runs, rows}], replay} oldest first */
export function forecastsFrom(raw,season){
 const one=(file,through)=>{
  if(file.season!==season||through>0&&file.throughWeek!==through||!Number.isFinite(Date.parse(file.generatedAtUtc))||!(file.runs>0)||file.teams?.length!==12||new Set(file.teams.map(t=>t.franchiseId)).size!==12)refuse('format of week '+through);
  const rows=file.teams.map(t=>{
   // Two different things in the file: "place" is the playoff seed (1 to 6, then H1 to H6). "slot" is the draft pick a FINAL finish sets, so slot 12 is the title.
   const more=file.standingsForecast?.teams?.[t.franchiseId]??{},twelve=list=>{if(list&&(list.length!==12||Math.abs(list.reduce((a,b)=>a+b,0)-1)>.01))refuse('places of '+t.franchiseId);return list?list.map(chance):null;},seeds=twelve(more.place),slot=twelve(more.slot);
   const [playoffs,division,bye,title,ending]=through?[t.currentPlayoffOdds,t.currentDivisionOdds,t.currentByeOdds,t.currentTitleOdds,t.projectedEndingApPct]:[t.pPlayoffs,t.pDivision,t.pBye,t.pTitle,t.expAllPlayPct];
   return {franchiseId:t.franchiseId,playoffs:chance(playoffs),division:chance(division),bye:chance(bye),title:chance(title),ending:chance(ending),low:chance(t.apP10),high:chance(t.apP90),now:through?chance(t.currentApPct):null,seeds,finishes:slot?FINISH_SLOT.map(n=>slot[n-1]):null};
  }).sort((a,b)=>a.franchiseId<b.franchiseId?-1:1);
  if(rows.some(r=>r.finishes&&Math.abs(r.finishes[0]-r.title)>1e-9))refuse('first place and the title disagree after week '+through);
  for(const [key,n] of [['playoffs',6],['division',4],['bye',2],['title',1]])total(rows,key,n);
  return {through,madeAt:file.generatedAtUtc,runs:file.runs,rows};
 };
 const s=raw.replay?.summary;if(!(s?.team_seasons>0))refuse('replay');
 return {season,saved:[one(raw.preseason,0),...Object.keys(raw.weeks).map(Number).sort((a,b)=>a-b).map(w=>one(raw.weeks[w],w))],
  replay:{from:2021,to:2025,madeAt:raw.replay.generatedAtUtc,teamSeasons:s.team_seasons,inRange:s.inside_80pct_band,miss:s.rmse_allplay_pts_k07,missEven:s.rmse_everyone_500_pts}};
}
const blob=(cwd,id)=>{const b=execFileSync('git',['cat-file','blob',id],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==id)refuse('source digest');return JSON.parse(b.toString('utf8'));};
export const readForecastSources=(cwd,F=FORECAST_SOURCES)=>({preseason:blob(cwd,F.preseason),replay:blob(cwd,F.replay),weeks:Object.fromEntries(Object.entries(F.weeks).map(([w,id])=>[w,blob(cwd,id)]))});
export const readForecasts=cwd=>forecastsFrom(readForecastSources(cwd),FORECAST_SOURCES.season);

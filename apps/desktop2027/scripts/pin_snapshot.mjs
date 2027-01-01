#!/usr/bin/env node
// Points Desktop 2.0 at one of the daily MFL snapshots already committed to origin/main.
//   node apps/desktop2027/scripts/pin_snapshot.mjs 2026-12-22
// Reads local Git objects only: no fetch, MFL request, D1, worker or upload. Writes scripts/lib/source_pins.mjs, then runs every
// reconciler against the new pins and restores the previous file if any of them refuses. Review the diff, test and commit as usual.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {CALENDAR_SOURCES} from './lib/league_calendar_snapshot.mjs';
import {CENTER_SOURCE} from './lib/center_snapshot.mjs';
import {articlePath,ISSUE_ID} from './lib/center_articles.mjs';
import {CAPTURE_PATH} from './lib/everyone_snapshot.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),FILE=path.join(HERE,'lib/source_pins.mjs');
const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:HERE,encoding:'utf8'}).trim();
const git=(...a)=>execFileSync('git',a,{cwd:root,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
const line=(...a)=>git(...a).toString('utf8').trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const refuse=m=>{throw Error(m);};
const NAMES=['leagueStandings','schedule','weeklyResults','rosters','freeAgents','draftResults','salaries','league','injuries','transactions'];
const ASSETS='site/rookies/franchise_assets_2026.json',PROSPECTS='site/rookies/rookie_prospects_2026.json',HISTORY='site/rookies/rookie_draft_history.json',OLDER='site/rookies/rookie_future_picks.json';
const DIRECTORY='docs/wire/2026-wk07/build/players.json';
export function measure(date){
 if(!/^\d{4}-\d\d-\d\d$/.test(date||''))refuse('give one snapshot date, YYYY-MM-DD');
 const folder='data/mfl-snapshots/'+date,digests={},raw={},commits=new Set();
 for(const n of [...NAMES,'_snapshot_meta']){
  const p=folder+'/'+n+'.json';
  commits.add(line('log','origin/main','-1','--format=%H','--',':(top)'+p)||refuse('snapshot file not on origin/main: '+p));
  const b=git('show','origin/main:'+p);raw[n]=JSON.parse(b);if(n!=='_snapshot_meta')digests[n]=sha(b);
 }
 if(commits.size!==1)refuse('snapshot files come from different commits');
 const meta=raw._snapshot_meta;
 if(meta.snapshot_date_utc!==date||meta.league_id!=='74598')refuse('snapshot metadata');
 const commit=[...commits][0],franchises=raw.rosters.rosters.franchise,weeks=new Set(franchises.map(f=>f.week));
 if(weeks.size!==1)refuse('rosters span different weeks');
 // The franchise asset file from the same date whose membership matches this snapshot (rosters_snapshot.mjs re-checks every player).
 const want=JSON.stringify(franchises.flatMap(f=>f.player.map(p=>[p.id,f.id,p.status].join())).sort());
 let assets=null;
 for(const c of line('log','origin/main','-20','--format=%H','--',':(top)'+ASSETS).split('\n')){
  const b=git('show',c+':'+ASSETS),a=JSON.parse(b);
  if(!a.meta.generated_at_utc.startsWith(date))continue;
  if(JSON.stringify(Object.entries(a.by_fid).flatMap(([f,v])=>v.players.map(p=>[p.player_id,f,p.roster_status].join())).sort())===want){assets={commit:c,path:ASSETS,sha256:sha(b),generatedAt:a.meta.generated_at_utc,raw:a};break;}
 }
 if(!assets)refuse('no franchise asset file from '+date+' matches these rosters');
 const throughWeek=14,played=new Map();
 for(const w of raw.weeklyResults.allWeeklyResults.weeklyResults)if(Number(w.week)<=throughWeek)for(const m of w.matchup)for(const f of m.franchise)for(const p of f.player)played.set(w.week+'|'+p.id,Object.hasOwn(p,'score'));
 const ids=franchises.flatMap(f=>f.player.map(p=>p.id)),scored=ids.map(id=>Array.from({length:throughWeek},(_,i)=>played.get(i+1+'|'+id)===true).filter(Boolean).length);
 const status=s=>franchises.flatMap(f=>f.player).filter(p=>p.status===s).length,free=raw.freeAgents.freeAgents.leagueUnit.player;
 const blob=p=>line('rev-parse',commit+':'+p),history=JSON.parse(git('show',commit+':'+HISTORY)),older=JSON.parse(git('show',commit+':'+OLDER));
 const olderBy=new Map(older.picks.map(p=>[p.round+'|'+p.original_owner_fid,p.current_owner_fid]));
 const dir=git('show',commit+':'+DIRECTORY),directory=JSON.parse(dir).players;
 return {snapshotDate:date,season:Number(meta.season_year),throughWeek,rosterWeek:Number([...weeks][0]),commit,
  commitUtc:new Date(Number(line('show','-s','--format=%ct',commit))*1000).toISOString().replace('.000Z','Z'),folder,digests,
  assets:{commit:assets.commit,path:ASSETS,sha256:assets.sha256,generatedAt:assets.generatedAt},
  prospects:{path:PROSPECTS,blob:blob(PROSPECTS)},history:{path:HISTORY,blob:blob(HISTORY)},older:{path:OLDER,blob:blob(OLDER),generatedAt:older.meta.generated_at_utc},
  league:Object.fromEntries(Object.entries({...CALENDAR_SOURCES,center:CENTER_SOURCE}).map(([k,p])=>[k,sha(git('show',commit+':'+p))])),
  // Issues published for this season, each pinned to its exact file.
  articles:Object.fromEntries(JSON.parse(git('show',commit+':'+CENTER_SOURCE)).articles.filter(a=>a.status==='live'&&a.season===Number(meta.season_year)&&ISSUE_ID.test(a.id)).map(a=>a.id).sort().map(id=>[id,sha(git('show',commit+':'+articlePath(id)))])),
  directory:{path:DIRECTORY,sha256:sha(dir),asOf:new Date(Number(directory.timestamp)*1000).toISOString().slice(0,10)},
  totals:{rostered:ids.length,active:status('ROSTER'),ir:status('INJURED_RESERVE'),taxi:status('TAXI_SQUAD'),free:free.length,locked:free.filter(p=>p.status==='locked').length,
   playerWeeks:played.size,rosterScored:scored.filter(Boolean).length,rosterScoredWeeks:scored.reduce((a,b)=>a+b,0),
   history:history.picks.length,historyUnmapped:history.picks.filter(p=>p.franchise_id===null).length,
   olderDiffers:Object.entries(assets.raw.by_fid).flatMap(([f,v])=>v.future_picks.filter(p=>olderBy.get(p.round+'|'+p.original_fid)!==f)).length}};
}
export const render=p=>'// GENERATED by scripts/pin_snapshot.mjs. Do not edit by hand. One committed daily MFL snapshot: source revisions, hashes and expected totals.\n'+
 'const deep=o=>{for(const v of Object.values(o))if(v&&typeof v===\'object\')deep(v);return Object.freeze(o);};\nexport const PINS=deep('+JSON.stringify(p,null,1)+');\n';
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 // --exports <folder>: player answers read the same day (capture_player_exports.mjs). When MFL has corrected a score, neither file agrees with the
 // other's old copy, so both are replaced together, checked together, and put back together if anything refuses.
 const [date,flag,answers,...more]=process.argv.slice(2),both=flag==='--exports'&&answers&&!more.length;
 const kept=[FILE,...(both?[path.join(HERE,'lib/capture_pin.mjs'),path.join(HERE,'..',CAPTURE_PATH)]:[])].map(p=>[p,fs.existsSync(p)?fs.readFileSync(p):null]);
 try{
  if(flag&&!both)refuse('use only a date, or a date with --exports <folder>');
  const pins=measure(date);fs.writeFileSync(FILE,render(pins));
  if(both)console.log(execFileSync(process.execPath,[path.join(HERE,'capture_player_exports.mjs'),answers],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim());
  const out=execFileSync(process.execPath,['--input-type=module','-e',
   'const {readPinnedProjection,readPinnedArticles}=await import('+JSON.stringify(pathToFileURL(path.join(HERE,'lib/hosted_snapshot.mjs')).href)+');const s=readPinnedProjection('+JSON.stringify(path.join(HERE,'..'))+');console.log(JSON.stringify({players:s.rosters.rows.length,free:s.market.rows.length,named:s.market.identified,injuries:s.injuries.rows.length,completedPostseason:s.postseason.completed.length,currentWeek:s.postseason.currentWeek,pairings:s.postseason.upcoming.length,calendarDates:s.calendar.rows.filter(r=>r.start).length,issues:s.center.issues.length,fullIssues:readPinnedArticles('+JSON.stringify(path.join(HERE,'..'))+',s).issues.length}))'],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  console.log('Pinned '+pins.snapshotDate+' at '+pins.commit.slice(0,8)+'. Every reconciler passed.\n'+out.trim()+'\nReview the diff, run the tests and commit. Nothing was uploaded.');
 }catch(e){
  for(const [p,b] of kept)if(b)fs.writeFileSync(p,b);
  const why=String(e.stderr||'').split('\n').find(l=>/^(\w*Error|\[?cause\]?|Not captured[^:]*): /.test(l.trim()))||e.message.split('\n')[0];
  console.error('Not pinned; the previous snapshot is unchanged: '+why.trim());process.exitCode=1;
 }
}

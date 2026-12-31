#!/usr/bin/env node
// Local-only A4-T1-01/02/03/04 preview. Actual rows exist in memory only, not dist or source.
// No upload workflow, external request or credential access.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeCoreFiles } from './lib/core_files.mjs';
import { walkFiles } from './lib/finalize.mjs';
import { stageReview } from './lib/identity_review.mjs';
import { HEADERS,NO_STORE } from './lib/dist_config.mjs';
import { digestOf,sha256 } from './lib/dist_manifest.mjs';
import { ROOMS_PATH,roomsModule,readRooms } from './lib/live_rooms_snapshot.mjs';
import { HISTORY_PATH,historyModule,readPlayoffHistory } from './lib/playoffs_history_snapshot.mjs';
import { BOOK_PATH,bookModule,readDraftBook } from './lib/draft_book_snapshot.mjs';
import { STATISTICS_PATH,statisticsModule,readStatistics } from './lib/statistics_snapshot.mjs';
import {EXPECTED_POINTS_PATH,expectedPointsModule,readExpectedPoints} from './lib/expected_points_snapshot.mjs';
import { PRIME_REPLAY_PATH,primeReplayModule,readPrimeReplay } from './lib/prime_replay_snapshot.mjs';
import { LEAGUE_HISTORY_PATH,leagueHistoryModule,readLeagueHistory } from './lib/league_history_snapshot.mjs';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};

let rooms=null;   // the 2026 auctions and draft, read once
export function createLocalPreview(snapshot,{commit='unknown',reviewZip=null,observedLeague=null,articles=null,statistics=null}={}){
  // Build public/simulated source into a private temporary folder; never write
  // actual standings there. Only the memory-backed module differs.
  const temp=mkdtempSync(join(tmpdir(),'ups-t1-core-'));
  const files=new Map();
  try {
    writeCoreFiles(ROOT,temp);
    if(reviewZip)stageReview(temp,reviewZip);
    for(const f of walkFiles(temp))files.set('/'+relative(temp,f).split(sep).join('/'),readFileSync(f));
  } finally {rmSync(temp,{recursive:true,force:true});}
  const module='/js/data/standings_local.js';
  if(!files.has(module))throw Error('Missing local standings source stub');
  const data=observedLeague?{...snapshot,observedLeague}:snapshot;
  files.set(module,Buffer.from('export const LOCAL_STANDINGS = '+JSON.stringify(data)+';\n'));
  files.set('/'+HISTORY_PATH,Buffer.from(historyModule(readPlayoffHistory(ROOT))));
  files.set('/'+BOOK_PATH,Buffer.from(bookModule(readDraftBook(ROOT))));
  files.set('/'+PRIME_REPLAY_PATH,Buffer.from(primeReplayModule(readPrimeReplay())));
  files.set('/'+LEAGUE_HISTORY_PATH,Buffer.from(leagueHistoryModule(readLeagueHistory(ROOT))));
  files.set('/'+ROOMS_PATH,rooms??=Buffer.from(roomsModule(readRooms(ROOT))));
  if(process.env.UPS_EXPECTED_POINTS)files.set('/'+EXPECTED_POINTS_PATH,Buffer.from(expectedPointsModule(readExpectedPoints(process.env.UPS_EXPECTED_POINTS))));
  if(articles)files.set('/js/data/center_articles.js',Buffer.from('export const CENTER_ARTICLES = '+JSON.stringify(articles)+';\n'));
  if(statistics)files.set('/'+STATISTICS_PATH,Buffer.from(statisticsModule(statistics)));
  const digest=digestOf([...files].map(([path,b])=>({path:path.slice(1),sha256:sha256(b)})));
  const builtAt=new Date().toISOString();
  const stamp={buildId:(observedLeague?'local-t2-':'local-t1-')+commit.slice(0,8)+'-'+digest.slice(0,8),commit,builtAt,builtDate:builtAt.slice(0,10),digest,
    tier:observedLeague?'local-observed-league':'local-only-mixed',dirty:true,artwork:reviewZip?'review':'none',network:'none'};
  files.set('/build-info.js',Buffer.from('window.__UPS_BUILD__ = Object.freeze('+JSON.stringify(stamp)+');\n'));
  files.set('/build.json',Buffer.from(JSON.stringify(stamp)+'\n'));
  // There is no release artifact, manifest, or deployment entry point.
  return createServer((req,res)=>{
    const send=(status,body,type)=>{res.writeHead(status,{...HEADERS,...NO_STORE,'Content-Type':type||'text/plain; charset=utf-8'});res.end(req.method==='HEAD'?undefined:body);};
    if(!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host||''))return send(403,'Loopback host required');
    if(!['GET','HEAD'].includes(req.method))return send(405,'Read only');
    let pathname;
    try{pathname=new URL(req.url,'http://127.0.0.1').pathname;}catch{return send(400,'Invalid path');}
    if(pathname==='/')pathname='/index.html';
    const b=files.get(pathname);
    if(!b)return send(404,'Not found');
    return send(200,b,MIME[extname(pathname)]||'application/octet-stream');
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{
    const {readPinnedProjection,readPinnedArticles}=await import('./lib/hosted_snapshot.mjs');
    const snapshot=readPinnedProjection(ROOT);
    const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
    const server=createLocalPreview(snapshot,{commit,articles:readPinnedArticles(ROOT,snapshot),statistics:readStatistics(ROOT),reviewZip:process.env.UPS_IDENTITY_REVIEW_ZIP||null});
    server.on('error',e=>{console.error('Local preview:',e.message);process.exitCode=1;});
    server.listen(8831,'127.0.0.1',()=>console.log('Snapshot '+snapshot.snapshotDate+': '+snapshot.rosters.rows.length+' roster players and contracts, '+snapshot.market.rows.length+' free agents ('+snapshot.market.identified+' named), '+snapshot.matchups.length+' regular-season and '+snapshot.postseason.completed.length+' postseason results reconciled. Local only: http://127.0.0.1:8831/#/league (Ctrl-C to stop).'));
  }catch(e){console.error('Local standings preview refused:',e.message.split('\n')[0]);console.error('Check the pinned snapshot exists locally; no data was deployed.');process.exitCode=1;}
}

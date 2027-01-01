// A4-T1: candidate only. No upload, live API, credential read or publication path.
import {REQUIRED_LABELS} from './test_suites.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {writeCoreFiles} from './core_files.mjs';
import {stageReview,reviewMatches,reviewFiles} from './identity_review.mjs';
import {headersFileText,ROBOTS_TXT,NO_STORE,CSP,HOSTED_CSP,HOSTED_HEADERS} from './dist_config.mjs';
import {sha256,digestOf,isAllowed} from './dist_manifest.mjs';
import {readTrackedSnapshot,SOURCE} from './standings_snapshot.mjs';
import {readTrackedRosters} from './rosters_snapshot.mjs';
import {readTrackedPlayerScores} from './player_scores_snapshot.mjs';
import {readTrackedContracts} from './contracts_snapshot.mjs';
import {readTrackedMarket} from './market_snapshot.mjs';
import {readTrackedDraft} from './draft_snapshot.mjs';
import {readTrackedPostseason,readTrackedPostseasonLineups,readTrackedChampions} from './postseason_snapshot.mjs';
import {readTrackedInjuries} from './injuries_snapshot.mjs';
import {readTrackedSeeds,readTrackedSeedDetail} from './seeds_snapshot.mjs';
import {readTrackedCalendar,CALENDAR_KEYS} from './league_calendar_snapshot.mjs';
import {readTrackedCenter,allowedSection} from './center_snapshot.mjs';
import {readTrackedTransactions,MOVE_KINDS,REF} from './transactions_snapshot.mjs';
import {readPinnedEveryone} from './everyone_snapshot.mjs';
import {readTrackedArticles,validateArticles} from './center_articles.mjs';
import {BOOK_PATH,bookModule} from './draft_book_snapshot.mjs';
import {CALLUPS_PATH,callupModule} from './taxi_callups.mjs';
import {CONTRACT_HISTORY_PATH,contractHistoryModule,historyFit,withReview,reviewMarks} from './contract_history_snapshot.mjs';
import {EXPECTED_POINTS_PATH,expectedPointsModule} from './expected_points_snapshot.mjs';
import {withOwnerNames,filesNaming} from './owner_names_snapshot.mjs';
import {STATISTICS_PATH,statisticsModule} from './statistics_snapshot.mjs';
import {PRIME_REPLAY_PATH,primeReplayModule} from './prime_replay_snapshot.mjs';
import {ROOMS_PATH,roomsModule} from './live_rooms_snapshot.mjs';
import {HISTORY_PATH,historyModule} from './playoffs_history_snapshot.mjs';   // past playoffs name owners too: same rules as the issues
import {LEAGUE_HISTORY_PATH,leagueHistoryModule} from './league_history_snapshot.mjs';   // and so do past seasons
import {PINS} from './source_pins.mjs';
import {SECRET_PATTERNS,NETWORK_CODE_PATTERNS} from '../deploy_private.mjs';

export const TIER='hosted-snapshot-candidate';
// The live connection: the relay is the only code that runs on the host, and only for /live/. Everything else stays a static file.
export const RELAY_SOURCE='hosted-live/read_relay.js',SIGN_IN_SOURCE='hosted-live/sign_in_server.js',RELAY_PATH='_worker.js',ROUTES_PATH='_routes.json',CONNECT_PATH='js/live/connect.js';
export const ROUTES_TEXT=JSON.stringify({version:1,include:['/live/*'],exclude:[]})+'\n';
// The host takes one server file (--no-bundle), so the sign-in code goes into the relay in place of its one import. Every other character is as reviewed.
const SIGN_IN_IMPORT="import { createSignIn } from './sign_in_server.js';\n",SIGN_IN_EXPORT='export function createSignIn(';
export function relayFile(relay,signIn){
 if(relay.split(SIGN_IN_IMPORT).length!==2||/^\s*import\b/m.test(relay.replace(SIGN_IN_IMPORT,''))||signIn.split(SIGN_IN_EXPORT).length!==2||/^\s*(?:import|export)\b/m.test(signIn.replace(SIGN_IN_EXPORT,'')))refuse('the site’s server files can’t be joined');
 return relay.replace(SIGN_IN_IMPORT,()=>signIn.replace('export function','function'));
}
export const isHostedAllowed=p=>isAllowed(p,'full')||p===RELAY_PATH||p===ROUTES_PATH;
export const DATA_PATH='js/data/standings_local.js';
// The published issues name owners. This is the only file that may; the pages show its words to a signed-in league member only.
export const ARTICLES_PATH='js/data/center_articles.js';
/** The only file a page loads that may name an owner. */
export const NAMES_OWNERS=Object.freeze([ARTICLES_PATH]);
const refuse=message=>{throw Error('Hosted snapshot candidate refused: '+message);};
const keys=s=>s.split(' ');
const obj=(v,fields,label)=>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||fields.some(k=>!Object.hasOwn(v,k)))refuse('unexpected or missing field in '+label);
};
const list=(v,n,fields,label)=>{
 if(!Array.isArray(v)||(n!==null&&v.length!==n))refuse('unexpected row count in '+label);
 for(const row of v)obj(row,fields,label);
};
// Every player's weekly scores and the current week's projections: exact fields, one row a player, only finite numbers, and the one week they are for.
const AT=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
function validateEveryone(s){
 const unique=(rows,label)=>{if(new Set(rows.map(r=>r.playerId)).size!==rows.length||rows.some(r=>!/^\d{1,10}$/.test(r.playerId)))refuse(label);};
 obj(s.everyone,keys('readAt throughWeek checkedScores changed rows'),'all player scores');
 list(s.everyone.changed,null,keys('week playerId was now'),'scores MFL has changed');
 list(s.everyone.rows,null,keys('playerId weeks'),'all player score rows');unique(s.everyone.rows,'all player score rows');
 const through=s.everyone.throughWeek;
 if(!AT.test(s.everyone.readAt)||!Number.isInteger(through)||through<s.throughWeek||through>=s.postseason.currentWeek||s.everyone.changed.some(c=>!Number.isInteger(c.week)||c.week<1||c.week>through||!/^\d{1,10}$/.test(c.playerId)||c.was===c.now||[c.was,c.now].some(v=>v!==null&&!Number.isFinite(v)))||s.everyone.rows.some(r=>!Array.isArray(r.weeks)||r.weeks.length!==through||r.weeks.some(v=>v!==null&&!Number.isFinite(v))||r.weeks.every(v=>v===null)))refuse('all player scores');
 obj(s.projections,keys('week readAt rows'),'projections');
 list(s.projections.rows,null,keys('playerId points'),'projection rows');unique(s.projections.rows,'projection rows');
 if(!AT.test(s.projections.readAt)||s.projections.week!==through+1||s.projections.rows.some(r=>!Number.isFinite(r.points)))refuse('projections');
}
// Exact keys at EVERY object level. Provenance, values and counts are in addition
// independently reconstructed by the existing pinned Git blob readers below.
export function validateProjection(s){
 const T=PINS.totals;
 obj(s,keys('snapshotDate season throughWeek sourceCommit sourceCommitUtc rows matchups rosters playerScores contracts market draft postseason injuries seeds calendar center transactions seedDetail postseasonLineups champions everyone projections'),'root');
 if(s.snapshotDate!==SOURCE.snapshotDate||s.season!==SOURCE.season||s.throughWeek!==SOURCE.throughWeek||s.sourceCommit!==SOURCE.commit||s.sourceCommitUtc!==SOURCE.commitUtc)refuse('snapshot provenance');
 list(s.rows,12,keys('franchiseId wins losses ties pointsFor pointsAgainst'),'standings');
 list(s.matchups,222,keys('week franchiseA franchiseB pointsA pointsB resultA resultB'),'matchups');
 obj(s.rosters,keys('snapshotDate season week rosterCommit assetsCommit assetsAt rows'),'rosters');
 list(s.rosters.rows,T.rostered,keys('franchiseId playerId name position nflTeam rosterStatus'),'roster rows');
 obj(s.playerScores,keys('sourceCommit snapshotDate season throughWeek uniquePlayerWeeks teamWeeks lineups rows'),'player scores');
 list(s.playerScores.rows,T.rostered,keys('playerId weeks scoredWeeks points ppg'),'player rows');
 list(s.playerScores.lineups,168,keys('week franchiseId points players'),'lineups');
 for(const row of s.playerScores.rows)if(!Array.isArray(row.weeks)||row.weeks.length!==14||row.weeks.some(x=>x!==null&&!Number.isFinite(x)))refuse('weekly score array');
 for(const row of s.playerScores.lineups)list(row.players,null,keys('playerId points status'),'lineup players');
 if(s.playerScores.uniquePlayerWeeks!==T.playerWeeks||s.playerScores.teamWeeks!==168)refuse('player coverage');
 obj(s.contracts,keys('season snapshotDate sourceCommit irPercent rows summaries'),'contracts');
 list(s.contracts.rows,T.rostered,keys('playerId franchiseId rosterStatus currentSalary remainingYears term contractStatus tcv aavSegments recordedGuarantee guaranteeAmbiguous explicitSchedule salarySchedule endSeason'),'contract rows');
 list(s.contracts.summaries,12,keys('franchiseId reportedSalary capSetting reportedDifference subtotals gross operativeRoom'),'cap summaries');
 for(const row of s.contracts.rows)for(const k of ['aavSegments','salarySchedule'])if(!Array.isArray(row[k])||row[k].some(x=>x!==null&&!Number.isFinite(x)))refuse('contract numeric array');
 for(const row of s.contracts.summaries){
  list(row.subtotals,3,keys('status amounts'),'cap subtotals');
  if(row.operativeRoom!==null||![row.gross,...row.subtotals.map(x=>x.amounts)].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)))refuse('cap values');
 }
 obj(s.market,keys('snapshotDate sourceCommit throughWeek directoryAsOf teamsAt rows identified'),'market');
 list(s.market.rows,T.free,keys('playerId name position nflTeam nameSource locked scoredWeeks ppg recentWeeks recentPPG'),'market rows');
 if(s.market.rows.some(r=>r.nflTeam!==null&&!/^[A-Z]{2,3}$/.test(r.nflTeam)))refuse('NFL team');
 validateEveryone(s);
 obj(s.draft,keys('inventory history snapshotDate inventoryAt olderAt historyAt sourceCommit assetsCommit verifiedSelections olderMismatches'),'draft');
 list(s.draft.inventory,60,keys('year round originalFranchiseId holderFranchiseId olderRecordDiffers'),'draft picks');
 list(s.draft.history,T.history,keys('year round slot franchiseId teamName todaysTeamId playerId name position'),'draft history');
 if(s.draft.history.some(p=>(p.franchiseId===null)!==(p.teamName===null)||p.franchiseId===null&&p.todaysTeamId!==null))refuse('draft history teams');
 if(s.draft.verifiedSelections!==72||s.draft.olderMismatches!==T.olderDiffers)refuse('draft coverage');
 obj(s.postseason,keys('currentWeek completed upcoming'),'postseason');
 list(s.postseason.completed,null,keys('week franchiseA franchiseB pointsA pointsB resultA resultB'),'postseason results');
 list(s.postseason.upcoming,null,keys('week franchiseA franchiseB'),'postseason pairings');
 obj(s.seeds,keys('throughWeek pairingWeeksChecked rows'),'seeds');
 list(s.seeds.rows,12,keys('franchiseId seed order allPlayWins allPlayLosses allPlayTies'),'seed rows');
 obj(s.seedDetail,keys('rows'),'seed detail');
 list(s.seedDetail.rows,12,keys('franchiseId division divisionRank place divisionWins divisionLosses divisionTies belowBecause'),'seed detail rows');
 obj(s.postseasonLineups,keys('rows'),'postseason lineups');
 list(s.postseasonLineups.rows,null,keys('week franchiseId points players'),'postseason lineup rows');
 for(const row of s.postseasonLineups.rows)list(row.players,null,keys('playerId points status'),'postseason lineup players');
 obj(s.champions,keys('rows'),'champions');
 list(s.champions.rows,null,keys('year franchiseId teamName sources'),'champion rows');
 obj(s.injuries,keys('snapshotDate sourceCommit rows'),'injuries');
 list(s.injuries.rows,null,keys('playerId status detail expectedReturn'),'injury rows');
 obj(s.calendar,keys('snapshotDate rows'),'calendar');
 list(s.calendar.rows,null,keys('season key basis start end time'),'calendar rows');
 if(s.calendar.rows.some(r=>!CALENDAR_KEYS.includes(r.key)||!['recorded','set','rule','unset'].includes(r.basis)||(r.basis==='unset')!==(r.start===null)||[r.start,r.end].some(d=>d!==null&&!/^\d{4}-\d\d-\d\d$/.test(d))||(r.time!==null&&!/^\d\d:\d\d$/.test(r.time))))refuse('calendar values');
 obj(s.center,keys('snapshotDate issues'),'UPS Center');
 list(s.center.issues,null,keys('id kind week playoffPreviewWeek franchiseId publishedOn updatedOn readMinutes sections sectionsWithheld'),'UPS Center issues');
 if(s.center.issues.some(i=>!Array.isArray(i.sections)||!i.sections.every(allowedSection)))refuse('UPS Center section titles');
 obj(s.transactions,keys('snapshotDate sourceCommit players rows bidsNotListed otherAuctionWins otherAuctionFrom otherAuctionTo'),'transactions');
 list(s.transactions.players,null,keys('playerId name position'),'transaction players');
 list(s.transactions.rows,null,keys('at kind franchiseId partnerId added removed amount byCommissioner'),'transaction rows');
 const known=new Set(s.transactions.players.map(p=>'p'+p.playerId));
 if(!s.transactions.rows.length||s.transactions.rows.some(r=>!MOVE_KINDS.includes(r.kind)||!Number.isInteger(r.at)||(r.partnerId!==null)!==(r.kind==='trade')||typeof r.byCommissioner!=='boolean'||
  [r.added,r.removed].some(a=>!Array.isArray(a)||a.some(x=>typeof x!=='string'||!REF.test(x)||(x[0]==='p'&&!known.has(x))))))refuse('transaction values');
 // No objects are permitted in scalar slots, even inside arrays. Reject email,
 // URL, control characters or markup in string values; never print the values.
 const scalar=(v)=>{
  if(v===null||typeof v==='boolean'||Number.isFinite(v))return;
  if(typeof v==='string'&&v.length<=160&&!/[@<>\\/\x00-\x1f\x7f]/.test(v))return;
  refuse('unsafe scalar value');
 };
 // The schema above covers all deliberately nested objects. Reject object/array
 // substitution into every ordinary scalar field by checking allowed paths.
 const nested=new Set(['rows','matchups','rosters','playerScores','contracts','market','draft','lineups','players','weeks','summaries','subtotals','gross','amounts','aavSegments','salarySchedule','inventory','history','postseason','completed','upcoming','injuries','seeds','calendar','center','issues','sections','transactions','added','removed','seedDetail','postseasonLineups','champions','everyone','changed','projections']);
 const check=(v)=>{
  if(Array.isArray(v)){for(const x of v)check(x);return;}
  if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v)){if(x!==null&&typeof x==='object'&&!nested.has(k))refuse('nested scalar field');check(x);}return;}
  scalar(v);
 };
 check(s);
 return s;
}
/** The daily snapshot's own parts, before the separately captured player exports are put beside them. */
export function readPinnedBase(root){
 const s={...readTrackedSnapshot(root),rosters:readTrackedRosters(root)};
 s.playerScores=readTrackedPlayerScores(root,s);
 s.contracts=readTrackedContracts(root,s);
 s.market=readTrackedMarket(root,s);
 s.draft=readTrackedDraft(root);
 s.postseason=readTrackedPostseason(root);
 s.injuries=readTrackedInjuries(root,s);
 s.seeds=readTrackedSeeds(root,s);
 s.seedDetail=readTrackedSeedDetail(root,s);
 s.postseasonLineups=readTrackedPostseasonLineups(root,s.postseason);
 s.champions=readTrackedChampions(root);
 s.calendar=readTrackedCalendar(root);
 s.center=readTrackedCenter(root);
 s.transactions=readTrackedTransactions(root,s);
 return s;
}
export function readPinnedProjection(root){
 const s=readPinnedBase(root);
 return validateProjection({...s,...readPinnedEveryone(root,s)});
}
export const readPinnedArticles=(root,s)=>readTrackedArticles(root,s.center);
export function candidateHeaders(){
 const base=headersFileText().split('\n\n')[0].replace(/^# .*\n/,'# Generated by scripts/build_hosted_snapshot.mjs. Same-origin files and same-origin reads only, no search indexing.\n').replace(CSP,HOSTED_CSP); // all response security headers
 if(!base.includes(HOSTED_CSP))refuse('content policy');
 return base+'\n  ! Cache-Control\n  Cache-Control: no-store\n';
}
function filesAt(dir){
 const files=new Map();
 function visit(d){
  for(const e of fs.readdirSync(d,{withFileTypes:true})){
   const p=path.join(d,e.name);
   if(e.isDirectory())visit(p);
   else if(e.isFile()&&fs.lstatSync(p).nlink===1)files.set(path.relative(dir,p).split(path.sep).join('/'),fs.readFileSync(p));
   else refuse('not a regular private file');
  }
 }
 visit(dir);return files;
}
const hashes=files=>[...files.entries()].map(([path,b])=>({path,sha256:sha256(b)})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const manifest=files=>hashes(files).map(f=>f.sha256+'  '+f.path).join('\n')+'\n';
const write=(dir,rel,bytes)=>{const p=path.join(dir,rel);fs.mkdirSync(path.dirname(p),{recursive:true,mode:0o700});fs.writeFileSync(p,bytes,{mode:0o600});};
function secureModes(dir){
 fs.chmodSync(dir,0o700);
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,e.name);
  if(e.isDirectory())secureModes(p);else fs.chmodSync(p,0o600);
 }
}
/** Every known failure is in the record by name, as many as the parts counted. A record that doesn't say is refused: nobody could tell what it left out. */
const knownNamed=r=>Array.isArray(r.known)&&r.known.every(k=>typeof k?.name==='string'&&k.name.length>0)&&Array.isArray(r.rows)&&r.rows.reduce((n,x)=>n+(x.known??0),0)===r.known.length;
export function validTestRecord(record,commit,artwork){
 return record?.commit===commit&&record.artwork===artwork&&record.browser===true&&record.fail===0&&record.skipped===0&&Number.isInteger(record.pass)&&record.pass>0&&Number.isFinite(Date.parse(record.at))&&knownNamed(record)&&
 Array.isArray(record.rows)&&REQUIRED_LABELS.every(label=>record.rows.some(r=>r.label===label&&r.pass>0&&r.fail===0&&r.skipped===0));
}
/** The text of that season's contract log, or null when there isn't one. */
const logOf=(root,season)=>{const f=path.join(root,'src/data/contract_log_'+season+'.js');return fs.existsSync(f)?fs.readFileSync(f,'utf8'):null;};
export function buildCandidate(root,dir,snapshot,{commit,tests,reviewZip=null,articles=null,history=null,draftBook=null,statistics=null,primeReplay=null,leagueHistory=null,rooms=null,callups=null,contractHistory=null,ownerNames=null,expectedPoints=null}){
 const artwork=reviewZip?'review':'none';
 if(!/^[0-9a-f]{40}$/.test(commit)||!validTestRecord(tests,commit,artwork))refuse('passing complete Mac test record for exact commit and artwork required');
 validateProjection(snapshot);if(articles)validateArticles(articles);
 if(fs.readdirSync(dir).length)refuse('candidate folder not empty');
 writeCoreFiles(root,dir);
 if(reviewZip)stageReview(dir,reviewZip);
 write(dir,DATA_PATH,'export const LOCAL_STANDINGS = '+JSON.stringify(snapshot)+';\n');
 if(articles)write(dir,ARTICLES_PATH,'export const CENTER_ARTICLES = '+JSON.stringify(articles)+';\n');
 if(history)write(dir,HISTORY_PATH,historyModule(history));
 if(draftBook)write(dir,BOOK_PATH,bookModule(draftBook));
 if(statistics)write(dir,STATISTICS_PATH,statisticsModule(statistics));
 if(primeReplay)write(dir,PRIME_REPLAY_PATH,primeReplayModule(primeReplay));
 if(leagueHistory)write(dir,LEAGUE_HISTORY_PATH,leagueHistoryModule(leagueHistory));
 if(rooms)write(dir,ROOMS_PATH,roomsModule(rooms));
 if(callups)write(dir,CALLUPS_PATH,callupModule(callups));
 // a history that claims the season being played is refused; a finished season nobody has reviewed yet only marks the page as incomplete
 const fit=contractHistory?historyFit(contractHistory.book,snapshot.season,fs.readFileSync(path.join(root,'src/data/contract_facts.js'),'utf8'),logOf(root,snapshot.season)):null;if(fit?.refuse)refuse(fit.refuse);for(const n of fit?.notes??[])console.warn('Contract history: '+n);
 if(contractHistory)write(dir,CONTRACT_HISTORY_PATH,contractHistoryModule(contractHistory));
 if(expectedPoints)write(dir,EXPECTED_POINTS_PATH,expectedPointsModule(expectedPoints));
 const server=relayFile(...[RELAY_SOURCE,SIGN_IN_SOURCE].map(p=>fs.readFileSync(path.join(root,p),'utf8')));const reviewed=contractHistory?withReview(server,contractHistory):server;write(dir,RELAY_PATH,ownerNames?withOwnerNames(reviewed,ownerNames):reviewed);write(dir,ROUTES_PATH,ROUTES_TEXT);
 write(dir,'_headers',candidateHeaders());write(dir,'robots.txt',ROBOTS_TXT);
 const core=filesAt(dir),read=p=>core.get(p);
 if(reviewZip&&!reviewMatches([...core.keys()],read))refuse('identity exports do not match');
 if([...core.keys()].some(p=>!isHostedAllowed(p)&&!(reviewZip&&reviewFiles.includes(p))))refuse('file allowlist');
 for(const [p,b] of core){
  if(!/\.(js|html|css|json|txt)$/.test(p))continue;
  const t=b.toString('utf8');
  if(SECRET_PATTERNS.some(([,re])=>re.test(t)))refuse('secret pattern in '+p);
  if(p.endsWith('.js')&&p!==RELAY_PATH&&NETWORK_CODE_PATTERNS.some(([,re])=>re.test(t.replace(/^\s*\/\/.*$/gm,''))))refuse('network pattern in '+p);
 }
 // what only the commissioner may read is in the server file; a file a page can load that holds any of it stops the build
 if(contractHistory){const marks=reviewMarks(contractHistory);for(const [p,b] of core)if(p!==RELAY_PATH&&/\.(js|html|css|json|txt|svg)$/.test(p)){const t=b.toString('utf8');if(marks.some(m=>t.includes(m)))refuse('commissioner review in '+p);}}
 // owners' names are for signed-in league members, so they too are in the server file alone. The published issues do name owners: the same words are on the league's public site.
 if(ownerNames){if(leagueHistory)refuse('owner names are for the server file, not the past seasons file');const named=filesNaming([...core].filter(([p])=>p!==RELAY_PATH&&!NAMES_OWNERS.includes(p)&&/\.(js|html|css|json|txt|svg)$/.test(p)),ownerNames.marks);if(named.length)refuse('an owner’s name in '+named.join(', '));}
 const digest=digestOf(hashes(core));
 const stamp={kind:'snapshot-candidate',tier:TIER,buildId:'t1c-'+commit.slice(0,8)+'-'+digest.slice(0,8),commit,digest,
  builtAt:tests.at,builtDate:tests.at.slice(0,10),validatedAt:tests.at,sourceDate:SOURCE.snapshotDate,network:'read-only',artwork,
  snapshotSha256:sha256(read(DATA_PATH)),articlesSha256:articles?sha256(read(ARTICLES_PATH)):null,historySha256:history?sha256(read(HISTORY_PATH)):null,draftBookSha256:draftBook?sha256(read(BOOK_PATH)):null,statisticsSha256:statistics?sha256(read(STATISTICS_PATH)):null,leagueHistorySha256:leagueHistory?sha256(read(LEAGUE_HISTORY_PATH)):null,roomsSha256:rooms?sha256(read(ROOMS_PATH)):null,...(primeReplay?{primeReplaySha256:sha256(read(PRIME_REPLAY_PATH))}:{}),...(callups?{callupsSha256:sha256(read(CALLUPS_PATH))}:{}),...(contractHistory?{contractHistorySha256:sha256(read(CONTRACT_HISTORY_PATH))}:{}),...(expectedPoints?{expectedPointsSha256:sha256(read(EXPECTED_POINTS_PATH))}:{}),files:core.size,tests:{pass:tests.pass,fail:0,skipped:0,known:tests.known.map(k=>k.name),browser:true}};
 write(dir,'build.json',JSON.stringify(stamp,null,2)+'\n');
 write(dir,'build-info.js','window.__UPS_BUILD__ = Object.freeze('+JSON.stringify(stamp)+');\n');
 write(dir,'MANIFEST.sha256',manifest(filesAt(dir)));
 secureModes(dir);
 return {stamp,manifestSha256:sha256(fs.readFileSync(path.join(dir,'MANIFEST.sha256')))};
}
// Rebuild from the exact sources and compare EVERY byte including stamps and
// manifest. This is candidate review, not deployment permission.
export function verifyCandidate(root,dir,snapshot,options){
 const temp=fs.mkdtempSync(path.join(tmpdir(),'ups-t1-verify-'));
 try{
  const result=buildCandidate(root,temp,snapshot,options);
  const expected=filesAt(temp),actual=filesAt(dir);
  if(expected.size!==actual.size||[...expected].some(([p,b])=>!actual.has(p)||!b.equals(actual.get(p))))refuse('candidate bytes differ from reconstruction');
  return result;
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
export function checkedInputs(root,env=process.env){
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const commit=git('rev-parse','HEAD'),repo=fs.realpathSync(git('rev-parse','--show-toplevel'));
 if(git('status','--porcelain')!=='')refuse('dirty working tree');
 if(!git('branch','-r','--contains',commit).split('\n').some(x=>x.trim().startsWith('origin/claude/desktop2')))refuse('not on approved pushed draft branch');
 const reviewZip=env.UPS_IDENTITY_REVIEW_ZIP||null;
 if(!reviewZip)refuse('exact private identity ZIP required; use UPS_IDENTITY_REVIEW_ZIP');
 const tests=JSON.parse(fs.readFileSync(path.join(root,'.test_result.json'),'utf8'));
 if(!validTestRecord(tests,commit,'review'))refuse('run full Mac tests with the exact artwork ZIP first');
 return {repo,commit,tests,reviewZip};
}
export function privateTemp(repo){
 const base=fs.realpathSync(tmpdir());
 if(base===repo||base.startsWith(repo+path.sep))refuse('temporary root inside repository');
 return fs.mkdtempSync(path.join(base,'ups-desktop2-t1-candidate-'));
}
export function assertPrivateCandidate(dir,repo){
 const real=fs.realpathSync(dir),base=fs.realpathSync(tmpdir());
 if(real===repo||real.startsWith(repo+path.sep)||path.dirname(real)!==base||!path.basename(real).startsWith('ups-desktop2-t1-candidate-')||fs.lstatSync(dir).isSymbolicLink()||(fs.statSync(real).mode&0o077)!==0)refuse('candidate must be the private generated temporary directory');
 return real;
}

// Serve the exact candidate bytes after reconstruction; never listen on a LAN.
export function candidateServer(dir){
 const files=filesAt(dir);
 const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
 return createServer((req,res)=>{
  const send=(status,b,type='text/plain; charset=utf-8')=>{res.writeHead(status,{...HOSTED_HEADERS,...NO_STORE,'Content-Type':type});res.end(req.method==='HEAD'?undefined:b);};
  if(!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host||''))return send(403,'Loopback host required');
  if(!['GET','HEAD'].includes(req.method))return send(405,'Read only');
  let p;try{p=new URL(req.url,'http://127.0.0.1').pathname.slice(1);}catch{return send(400,'Invalid path');}
  if(!p)p='index.html';
  if(p==='_headers'||p===RELAY_PATH||p===ROUTES_PATH||!files.has(p))return send(404,'Not found');
  return send(200,files.get(p),mime[path.extname(p)]);
 });
}

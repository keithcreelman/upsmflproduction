import {readRooms,roomsModule} from '../scripts/lib/live_rooms_snapshot.mjs';
import {madeUpBook} from './fixtures/expected_points_made_up.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {APP} from './lib/files.mjs';
import {PINS} from '../scripts/lib/source_pins.mjs';
import {historyFit} from '../scripts/lib/contract_history_snapshot.mjs';
import {SOURCE} from '../scripts/lib/standings_snapshot.mjs';
import {REQUIRED_LABELS} from '../scripts/lib/test_suites.mjs';
import {madeUpHistory,MADE_UP_REVIEW} from './fixtures/contract_history_made_up.mjs';
import {buildCandidate,verifyCandidate,validateProjection,candidateHeaders,DATA_PATH,validTestRecord,TIER,candidateServer} from '../scripts/lib/hosted_snapshot.mjs';
import {ARTICLES_PATH,relayFile} from '../scripts/lib/hosted_snapshot.mjs';
import {evaluate} from '../scripts/deploy_private.mjs';
import {makeWorld} from './lib/fake_world.mjs';

const fid='0001',pid='1',sourceCommit=SOURCE.commit,snapshotDate=SOURCE.snapshotDate,season=2026,throughWeek=14;
const repeat=(n,x)=>Array.from({length:n},()=>structuredClone(x));
const sample=()=>({
 snapshotDate,season,throughWeek,sourceCommit,sourceCommitUtc:SOURCE.commitUtc,
 rows:repeat(12,{franchiseId:fid,wins:1,losses:0,ties:0,pointsFor:10,pointsAgainst:8}),
 matchups:repeat(222,{week:14,franchiseA:fid,franchiseB:'0002',pointsA:10,pointsB:8,resultA:'W',resultB:'L'}),
 rosters:{snapshotDate,season,week:15,rosterCommit:sourceCommit,assetsCommit:sourceCommit,assetsAt:SOURCE.commitUtc,rows:repeat(PINS.totals.rostered,{franchiseId:fid,playerId:pid,name:'Sample Player',position:'QB',nflTeam:'NEP',rosterStatus:'ROSTER'})},
 playerScores:{snapshotDate,season,throughWeek,sourceCommit,uniquePlayerWeeks:PINS.totals.playerWeeks,teamWeeks:168,rows:repeat(PINS.totals.rostered,{playerId:pid,weeks:Array(14).fill(null),scoredWeeks:0,points:null,ppg:null}),lineups:repeat(168,{week:14,franchiseId:fid,points:10,players:[{playerId:pid,points:10,status:'starter'}]})},
 contracts:{snapshotDate,season,sourceCommit,irPercent:50,rows:repeat(PINS.totals.rostered,{playerId:pid,franchiseId:fid,rosterStatus:'ROSTER',currentSalary:5000,remainingYears:1,term:1,contractStatus:'Vet-WW',tcv:5000,aavSegments:[5000],recordedGuarantee:null,guaranteeAmbiguous:false,explicitSchedule:false,salarySchedule:[5000,null,null],endSeason:2026}),summaries:repeat(12,{franchiseId:fid,reportedSalary:5000,capSetting:300000,reportedDifference:295000,subtotals:repeat(3,{status:'ROSTER',amounts:[5000,0,0]}),gross:[5000,0,0],operativeRoom:null})},
 market:{snapshotDate,sourceCommit,throughWeek,directoryAsOf:'2026-10-27',teamsAt:'2026-12-23T16:00:00Z',identified:0,rows:repeat(PINS.totals.free,{playerId:pid,name:null,position:null,nflTeam:null,nameSource:null,locked:false,scoredWeeks:0,ppg:null,recentWeeks:0,recentPPG:null})},
 draft:{inventory:repeat(60,{year:2027,round:1,originalFranchiseId:fid,holderFranchiseId:fid,olderRecordDiffers:false}),history:repeat(PINS.totals.history,{year:2026,round:1,slot:1,franchiseId:fid,teamName:'Sample Team',todaysTeamId:fid,playerId:pid,name:'Sample Player',position:'QB'}),snapshotDate,inventoryAt:SOURCE.commitUtc,olderAt:SOURCE.commitUtc,historyAt:SOURCE.commitUtc,sourceCommit,assetsCommit:sourceCommit,verifiedSelections:72,olderMismatches:PINS.totals.olderDiffers},
 postseason:{currentWeek:16,completed:repeat(4,{week:15,franchiseA:fid,franchiseB:'0002',pointsA:10,pointsB:8,resultA:'W',resultB:'L'}),upcoming:repeat(6,{week:16,franchiseA:fid,franchiseB:'0002'})},
 injuries:{snapshotDate,sourceCommit,rows:[{playerId:pid,status:'IR',detail:'Knee',expectedReturn:null}]},
 seeds:{throughWeek,pairingWeeksChecked:2,rows:repeat(12,{franchiseId:fid,seed:'H1',order:7,allPlayWins:1,allPlayLosses:0,allPlayTies:0})},
 calendar:{snapshotDate,rows:[{season,key:'finals',basis:'set',start:'2026-12-31',end:null,time:null},{season:2027,key:'freeAgentAuction',basis:'unset',start:null,end:null,time:null}]},
 center:{snapshotDate,issues:[{id:'2026-wk14-ups-center',kind:'weekly',week:14,playoffPreviewWeek:15,franchiseId:null,publishedOn:'2026-12-15',updatedOn:null,readMinutes:28,sections:['The Big Story'],sectionsWithheld:0}]},
 seedDetail:{rows:repeat(12,{franchiseId:fid,division:'A',divisionRank:1,place:'bye',divisionWins:1,divisionLosses:0,divisionTies:0,belowBecause:null})},
 postseasonLineups:{rows:[{week:15,franchiseId:fid,points:1,players:[{playerId:pid,points:1,status:'starter'}]}]},
 champions:{rows:[{year:2025,franchiseId:fid,teamName:'Sample Team',sources:1}]},
 everyone:{readAt:'2026-12-23T16:00:00Z',throughWeek:15,checkedScores:1,changed:[{week:15,playerId:pid,was:1.5,now:2}],rows:[{playerId:pid,weeks:[1.5,...Array(14).fill(null)]}]},
 projections:{week:16,readAt:'2026-12-23T16:00:00Z',rows:[{playerId:pid,points:9.4}]},
 transactions:{snapshotDate,sourceCommit,players:[{playerId:pid,name:'Sample Player',position:'QB'}],bidsNotListed:3,otherAuctionWins:0,otherAuctionFrom:null,otherAuctionTo:null,rows:[
  {at:1797775200,kind:'trade',franchiseId:fid,partnerId:'0002',added:['p1','m2000'],removed:['f2027-4-0001','d2026-1-04'],amount:null,byCommissioner:false},
  {at:1797775100,kind:'blindBid',franchiseId:fid,partnerId:null,added:['p1'],removed:[],amount:1000,byCommissioner:false}]}
});
const commit='a'.repeat(40),tests={commit,artwork:'none',at:'2026-12-21T15:00:00Z',pass:384,fail:0,skipped:0,known:[{name:'a made-up known failure'}],browser:true,rows:REQUIRED_LABELS.map(label=>({label,pass:1,fail:0,skipped:0,known:label==='offline tests'?1:0}))};
const options={commit,tests};
function inTemp(fn){const dir=fs.mkdtempSync(path.join(tmpdir(),'ups-t1-test-'));try{return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}

test('hosted candidate rejects extra nested fields, unsafe scalar, missing coverage and unverified cap room',()=>{
 assert.ok(validateProjection(sample()));
 for(const mutate of [s=>delete s.everyone,s=>s.everyone.rows[0].weeks.pop(),s=>s.everyone.rows[0].weeks[0]='1.5',s=>s.everyone.rows[0].weeks.fill(null),s=>s.everyone.rows[0].name='x',s=>s.everyone.rows.push({...s.everyone.rows[0]}),s=>s.projections.week=15,s=>s.projections.rows[0].points=null,s=>s.projections.readAt='today',s=>s.market.rows[0].nflTeam='Buffalo',
  s=>s.rosters.rows[0].email='sample@example.invalid',s=>s.playerScores.lineups[0].players[0].owner='sample',s=>s.draft.history[0].name='sample@example.invalid',s=>s.market.rows[0].name={name:'sample'},s=>s.contracts.summaries[0].operativeRoom=10,s=>s.market.rows.pop(),s=>s.injuries.rows[0].note='x',s=>s.seeds.rows.pop(),s=>s.calendar.rows[1].start='2027-07-31',s=>s.calendar.rows[0].note='x',s=>s.calendar.rows[0].key='other',s=>s.center.issues[0].sections.push('A section nobody reviewed'),s=>s.center.issues[0].dek='x',s=>s.postseason.upcoming[0].pointsA=1,s=>delete s.injuries,s=>s.transactions.rows[0].note='x',s=>s.transactions.rows[0].added.push('p2'),s=>s.transactions.rows[0].added.push('a private message'),s=>s.transactions.rows[1].partnerId='0002',s=>s.transactions.rows[1].kind='losingBid',s=>s.transactions.rows=[]]){
  const s=sample();mutate(s);assert.throws(()=>validateProjection(s),/refused/);
 }
});
test('exact commit, artwork and full test groups required',()=>{
 assert.ok(validTestRecord(tests,commit,'none'));
 for(const t of [{...tests,skipped:1},{...tests,known:undefined},{...tests,known:[]},{...tests,known:[{}]},{...tests,known:[...tests.known,{name:'one no part counted'}]},{...tests,browser:false},{...tests,artwork:'review'},...tests.rows.map((_,i)=>({...tests,rows:tests.rows.filter((_,j)=>j!==i)})),{...tests,rows:tests.rows.map((r,i)=>i===3?{...r,fail:1}:r)}])assert.equal(validTestRecord(t,commit,'none'),false);
});
test('candidate no-store headers cover all paths, the page may ask its own address only, and no immutable cache exception',()=>{
 const h=candidateHeaders();assert.match(h,/\/\*\n/);assert.match(h,/! Cache-Control\n  Cache-Control: no-store/);assert.match(h,/connect-src 'self';/);assert.match(h,/img-src 'self' data: https:\/\/a\.espncdn\.com https:\/\/www48\.myfantasyleague\.com;/);assert.doesNotMatch(h.replace(/img-src[^;]*;/,''),/https?:|\*;|unsafe/);assert.doesNotMatch(h,/immutable|max-age/);
});
test('candidate contains pinned module, deterministic manifest and distinct tier; normal source stub stays unchanged',()=>inTemp(dir=>{
 const snapshot=sample(),r=buildCandidate(APP,dir,snapshot,options);
 assert.equal(r.stamp.tier,TIER);assert.match(r.stamp.buildId,/^t1c-/);
 assert.match(fs.readFileSync(path.join(dir,DATA_PATH),'utf8'),/export const LOCAL_STANDINGS = \{/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/standings_local.js'),'utf8'),/LOCAL_STANDINGS = null/);
 assert.equal(r.stamp.network,'read-only');assert.equal(fs.readFileSync(path.join(dir,'_routes.json'),'utf8'),'{"version":1,"include":["/live/*"],"exclude":[]}\n');
 assert.equal(fs.readFileSync(path.join(dir,'_worker.js'),'utf8'),relayFile(...['read_relay','sign_in_server'].map(f=>fs.readFileSync(path.join(APP,`hosted-live/${f}.js`),'utf8'))));
 assert.deepEqual(verifyCandidate(APP,dir,snapshot,options),r);
 assert.equal(fs.statSync(dir).mode&0o077,0);
 assert.equal(fs.statSync(path.join(dir,DATA_PATH)).mode&0o077,0);
 fs.appendFileSync(path.join(dir,DATA_PATH),'// tampered');
 assert.throws(()=>verifyCandidate(APP,dir,snapshot,options),/bytes differ/);
}));
test('UPS Center issues: owner names reach one file only, the stamp pins it, and a bad issue refuses the build',()=>inTemp(dir=>{
 const articles={snapshotDate,issues:[{id:'2026-wk14-ups-center',headline:null,kicker:'Week 14',desk:'At the desk',dek:'Sample Owner wins',facts:[],sections:[{title:'The Sample Owner Slide',note:null,body:[['p',0,'Sample Owner scored 10.0.']]}],left:{links:0,pictures:0,notes:0}}]};
 const r=buildCandidate(APP,dir,sample(),{...options,articles});
 assert.match(r.stamp.articlesSha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Sample Owner')).map(f=>path.relative(dir,f)),[ARTICLES_PATH]);
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,articles}),r);
 assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/center_articles.js'),'utf8'),/CENTER_ARTICLES = null/);
 const bad=structuredClone(articles);bad.issues[0].sections[0].body=[['script',0,'x']];
 inTemp(d=>assert.throws(()=>buildCandidate(APP,d,sample(),{...options,articles:bad}),/refused/));
}));
test('past playoffs: they reach one file only, and the stamp pins it',()=>inTemp(dir=>{
 const history={through:2025,season:2026,teams:{},seasons:[{season:2010,champion:{franchiseId:'0008',titles:[2010]},made:'Sample Bracket'}]},r=buildCandidate(APP,dir,sample(),{...options,history});
 assert.match(r.stamp.historySha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Sample Bracket')).map(f=>path.relative(dir,f)),['js/data/playoffs_history.js']);
 assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/playoffs_history.js'),'utf8'),/PLAYOFF_HISTORY = null/);
}));
test('past drafts: they reach one file only, the stamp pins it, and the source copy stays empty',()=>inTemp(dir=>{
 const draftBook={season:2026,through:2025,picks:[],former:{},teams:{2026:{'0001':['Only In The Draft Book','0001']}},days:{},rookies:{year:2026,asOf:snapshotDate,rows:[]},trades:{through:0,players:{},rows:[]}},r=buildCandidate(APP,dir,sample(),{...options,draftBook});
 assert.match(r.stamp.draftBookSha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Only In The Draft Book')).map(f=>path.relative(dir,f)),['js/data/draft_book.js']);
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,draftBook}),r);assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/draft_book.js'),'utf8'),/DRAFT_BOOK = null/);
}));
test('last season’s call-ups: one file, pinned by the stamp, nothing from an odd record, and no trace of them when there are none',()=>inTemp(dir=>{
 const callups={2026:{17120:[1,2]}},r=buildCandidate(APP,dir,sample(),{...options,callups}),at=path.join(dir,'js/data/callup_history.js');
 assert.equal(fs.readFileSync(at,'utf8'),'export const CALLUP_HISTORY = {"2026":{"17120":[1,2]}};\n');assert.match(r.stamp.callupsSha256,/^[0-9a-f]{64}$/);
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,callups}),r);assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 inTemp(d=>{const plain=buildCandidate(APP,d,sample(),options);assert.ok(!('callupsSha256' in plain.stamp));assert.match(fs.readFileSync(path.join(d,'js/data/callup_history.js'),'utf8'),/CALLUP_HISTORY = null;\s*$/);});
}));
test('the contract history is a file of its own, and what only the commissioner may read is in the server file and nowhere else',()=>inTemp(dir=>{
 const contractHistory={book:madeUpHistory(),review:JSON.stringify(MADE_UP_REVIEW)},r=buildCandidate(APP,dir,sample(),{...options,contractHistory}),files=fs.readdirSync(dir,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(dir,f)).isFile());
 assert.match(r.stamp.contractHistorySha256,/^[0-9a-f]{64}$/);assert.match(fs.readFileSync(path.join(dir,'js/data/contract_history_book.js'),'utf8'),/501\|/);
 const holding=mark=>files.filter(f=>fs.readFileSync(path.join(dir,f)).includes(mark));for(const mark of ['OI-901','EE-901','TN-901','CRR-901','stays beside it as evidence'])assert.deepEqual(holding(mark),['_worker.js'],mark);
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,contractHistory}),r);assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 // any of it in a file the page can load stops the build
 inTemp(d=>assert.throws(()=>buildCandidate(APP,d,sample(),{...options,contractHistory:{...contractHistory,book:madeUpHistory()+'\n9|Nine, He|RB|[{"x":"OI-901"}]'}}),/commissioner review in js\/data\/contract_history_book\.js/));
 // a finished season nobody has reviewed yet doesn't hold up the site: it builds, and says what is missing. A history that claims the season being played is refused
 inTemp(d=>{const said=[],warn=console.warn;console.warn=m=>said.push(m);try{assert.ok(buildCandidate(APP,d,sample(),{...options,contractHistory:{...contractHistory,book:madeUpHistory().replace('"last":2025','"last":2024')}}).stamp);}finally{console.warn=warn;}assert.match(said.join(),/2025 season hasn’t been reviewed/);});
 inTemp(d=>assert.throws(()=>buildCandidate(APP,d,sample(),{...options,contractHistory:{...contractHistory,book:madeUpHistory().replace('"last":2025','"last":2026')}}),/still being played/));
 const facts=fs.readFileSync(path.join(APP,'src/data/contract_facts.js'),'utf8'),next=madeUpHistory().replace('"last":2025','"last":2026'),log=fs.readFileSync(path.join(APP,'src/data/contract_log_2026.js'),'utf8'),log27=log.replace('season:2026','season:2027'),facts27=facts.replace('contract_log_2026','contract_log_2027'),fit=(...a)=>{const r=historyFit(...a);assert.equal(r.refuse,null);return r.notes;};
 assert.deepEqual(fit(madeUpHistory(),2026,facts,log),[]);assert.deepEqual(fit(next,2027,facts27,log27),[]);assert.match(fit(madeUpHistory(),2027,facts27,log27).join(),/^The 2026 season hasn’t/);assert.match(fit(madeUpHistory(),2028,facts,log).join(),/^The 2026 to 2027 seasons haven’t/);
 for(const [f,l] of [[facts,log27],[facts27,log],[facts27,null]])assert.match(fit(next,2027,f,l).join(),/2027 contract log yet/);assert.match(historyFit(next,2026,facts,log).refuse,/claims the 2026 season/);
 inTemp(d=>{const plain=buildCandidate(APP,d,sample(),options);assert.ok(!('contractHistorySha256' in plain.stamp));assert.match(fs.readFileSync(path.join(d,'js/data/contract_history_book.js'),'utf8'),/CONTRACT_HISTORY_TEXT = null;\s*$/);assert.match(fs.readFileSync(path.join(d,'_worker.js'),'utf8'),/CONTRACT_REVIEW = null;/);});
}));
test('expected points: they reach one file only, the stamp pins them, and a copy without them says null',()=>inTemp(dir=>{
 const expectedPoints=madeUpBook({2026:{through:14,players:[['987654321','RB',[[1,10,9]]]]}}),r=buildCandidate(APP,dir,sample(),{...options,expectedPoints}),files=fs.readdirSync(dir,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(dir,f)).isFile());
 assert.match(r.stamp.expectedPointsSha256,/^[0-9a-f]{64}$/);assert.deepEqual(files.filter(f=>fs.readFileSync(path.join(dir,f)).includes('987654321')),['js/data/expected_points_book.js']);
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,expectedPoints}),r);assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 inTemp(d=>{const plain=buildCandidate(APP,d,sample(),options);assert.ok(!('expectedPointsSha256' in plain.stamp));assert.match(fs.readFileSync(path.join(d,'js/data/expected_points_book.js'),'utf8'),/EXPECTED_POINTS_TEXT = null;\s*$/);});
}));
test('the Prime Time replay: the saved week reaches one file only, and the stamp pins it',()=>inTemp(dir=>{
 const primeReplay={schema:1,week:16,games:{'AAA-BBB':{plays:[]}},people:{1:['Sample Runner','RB','AAA','0001',1]}},r=buildCandidate(APP,dir,sample(),{...options,primeReplay});assert.match(r.stamp.primeReplaySha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Sample Runner')).map(f=>path.relative(dir,f)),['js/data/prime_replay.js']);
}));
test('statistics: the saved copy reaches one file only, and the stamp pins it',()=>inTemp(dir=>{
 const statistics={schema:1,season:2026,teams:{2026:{'0001':['Sample Team','Sample Owner']}}},r=buildCandidate(APP,dir,sample(),{...options,statistics});
 assert.match(r.stamp.statisticsSha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Sample Owner')).map(f=>path.relative(dir,f)),['js/data/statistics_book.js']);
 assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/statistics_book.js'),'utf8'),/STATISTICS_TEXT = null/);
}));
test('past seasons: owner names reach one file only, and the stamp pins it',()=>inTemp(dir=>{
 const leagueHistory={through:2025,season:2026,owners:[{id:'o01',name:'Sample Owner',now:null}],seasons:[],forecasts:null},r=buildCandidate(APP,dir,sample(),{...options,leagueHistory});
 assert.match(r.stamp.leagueHistorySha256,/^[0-9a-f]{64}$/);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 assert.deepEqual(walk(dir).filter(f=>fs.readFileSync(f).includes('Sample Owner')).map(f=>path.relative(dir,f)),['js/data/league_history.js']);
 assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/league_history.js'),'utf8'),/LEAGUE_HISTORY = null/);
}));
test('the 2026 replay is in the private build only, holds no message an owner typed, and any other bytes are refused',()=>inTemp(dir=>{
 const rooms=readRooms(APP),r=buildCandidate(APP,dir,sample(),{...options,rooms}),at=path.join(dir,'js/data/live_rooms_replay.js');
 assert.equal(fs.readFileSync(at,'utf8'),roomsModule(rooms));assert.match(fs.readFileSync(path.join(APP,'src/data/live_rooms_replay.js'),'utf8'),/ROOMS_REPLAY = null/);
 for(const e of Object.values(rooms.events))for(const row of e.rows)assert.ok(row.length===6&&/^[NBW]$/.test(row[1])&&/^\d{4}$/.test(row[2])&&/^\d+$/.test(row[3])&&(row[5]===null||/^\d{4}$/.test(row[5])),'only times, teams, players and prices');
 assert.deepEqual(verifyCandidate(APP,dir,sample(),{...options,rooms}),r);assert.throws(()=>verifyCandidate(APP,dir,sample(),options),/differ/);
}));
test('existing A2 deploy refuses candidate even with execute flag; unknown extra files fail reconstruction',()=>inTemp(dir=>{
 const snapshot=sample();buildCandidate(APP,dir,snapshot,options);
 const w=makeWorld();
 try{
  const r=evaluate(['--execute'],{...w.ctx,distDir:dir,env:{...w.env,UPS_DESKTOP2_DEPLOY_APPROVED:'1'}});
  assert.equal(r.ready,false);assert.equal(r.ok,false);assert.equal(w.calls.length,0);
 }finally{w.cleanup();}
 fs.writeFileSync(path.join(dir,'extra.txt'),'unexpected');
 assert.throws(()=>verifyCandidate(APP,dir,snapshot,options),/bytes differ/);
}));

test('exact candidate loopback serves private module with no-store; refuses writes and non-loopback Host',async()=>{
 const dir=fs.mkdtempSync(path.join(tmpdir(),'ups-t1-test-'));
 let server;
 try{
  buildCandidate(APP,dir,sample(),options);
  server=candidateServer(dir);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const get=(method,host,at='/'+DATA_PATH)=>new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:at,method,headers:{Host:host}},res=>{
    let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
   });req.on('error',reject);req.end();
  });
  const r=await get('GET','127.0.0.1');
  assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');
  assert.equal(r.body,fs.readFileSync(path.join(dir,DATA_PATH),'utf8'));
  assert.equal((await get('POST','127.0.0.1')).status,405);
  assert.equal((await get('GET','example.invalid')).status,403);
  for(const at of ['/_worker.js','/_routes.json','/_headers'])assert.equal((await get('GET','127.0.0.1',at)).status,404,'the server’s own files are never served: '+at);
 }finally{if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('past seasons: the hosted build leaves out the file that names owners until the commissioner approves it there',()=>{
 const script=fs.readFileSync(path.join(APP,'scripts/build_hosted_snapshot.mjs'),'utf8');
 assert.match(script,/LEAGUE_HISTORY_NAMES_APPROVED=false;/);assert.equal(script.match(/readLeagueHistory\(ROOT\)/g).length,1);assert.match(script,/if\(LEAGUE_HISTORY_NAMES_APPROVED\)options\.leagueHistory=readLeagueHistory\(ROOT\);/);
});
test('[rooms] a hosted build can’t reach the room server: its connection is empty, no file in it names a room route, and every send is off',()=>inTemp(dir=>{
 buildCandidate(APP,dir,sample(),{...options,rooms:readRooms(APP)});const files=fs.readdirSync(dir,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(dir,f)).isFile()),read=f=>fs.readFileSync(path.join(dir,f),'utf8');
 assert.equal(read('js/live_rooms/connection.js').replace(/^\s*\/\/.*$/gm,'').trim(),'export const ROOMS_SERVER = null;');assert.match(read('js/live/actions.js'),/export const SENDS_ENABLED = false;/);
 assert.ok(files.length>100);assert.deepEqual(files.filter(f=>/api\/rooms/.test(read(f))),[]);assert.deepEqual(files.filter(f=>/rehearsal|made_up_mfl/.test(f)),['js/components/draft_night/rehearsal.js'],'Draft Night’s own practice show, made up in the browser; none of the room server’s test files');
 // only the two rooms ask for the connection, and nothing gives it a value
 assert.deepEqual(files.filter(f=>f.endsWith('.js')&&/ROOMS_SERVER/.test(read(f))).sort(),['js/live_rooms/auction_room.js','js/live_rooms/connection.js','js/live_rooms/draft_room.js']);
}));

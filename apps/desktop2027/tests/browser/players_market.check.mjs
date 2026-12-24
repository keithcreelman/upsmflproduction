// Players, Market, the shared player profile and the header search with league data. Sample rows only; the page server is this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {PICTURE_HOSTS} from '../../scripts/lib/dist_config.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {seasonReplay} from '../../src/data/sim_league.js';
import {simLeague,simSite,SIGN_IN,NOW,ME,OTHER} from './sim_league.mjs';
const tools=loadTools();
function sampleData(){
 const teams=seasonReplay().rows.map(r=>r.id).sort(),date='2026-12-20',commit='f'.repeat(40),through=14,at=1797775200;
 const STATUS=['ROSTER','ROSTER','INJURED_RESERVE','TAXI_SQUAD'],POS=['RB','WR','QB','LB'];
 const people=teams.flatMap((franchiseId,i)=>STATUS.map((rosterStatus,j)=>({franchiseId,playerId:String(i*4+j+1),name:'Sample '+'ABCDEFGHIJKL'[i]+' Player '+(j+1),position:POS[j],nflTeam:'SEA',rosterStatus})));
 const weeks=(p,i)=>p.rosterStatus==='ROSTER'?Array.from({length:through},(_,w)=>w===10?null:i+w):Array(through).fill(null);
 return {season:2026,throughWeek:through,snapshotDate:date,sourceCommit:commit,sourceCommitUtc:date+'T15:11:12Z',
  rows:seasonReplay().rows.map(r=>({franchiseId:r.id,wins:r.w,losses:r.l,ties:r.t,pointsFor:r.pf,pointsAgainst:r.avgOpp})),
  matchups:seasonReplay().games.map(g=>({week:g.week,franchiseA:g.a,franchiseB:g.b,pointsA:g.x,pointsB:g.y,resultA:g.x>g.y?'W':g.x<g.y?'L':'T',resultB:g.y>g.x?'W':g.y<g.x?'L':'T'})),
  rosters:{season:2026,week:15,snapshotDate:date,rosterCommit:commit,assetsCommit:commit,assetsAt:date+'T15:26:28Z',rows:people},
  playerScores:{season:2026,throughWeek:through,snapshotDate:date,sourceCommit:commit,uniquePlayerWeeks:1,teamWeeks:168,
   rows:people.map((p,i)=>{const w=weeks(p,i),s=w.filter(v=>v!==null),points=s.reduce((a,b)=>a+b,0);return {playerId:p.playerId,weeks:w,scoredWeeks:s.length,points:s.length?points:null,ppg:s.length?points/s.length:null};}),
   lineups:[{week:13,franchiseId:teams[1],points:9.5,players:[{playerId:'1000',points:9.5,status:'starter'},{playerId:'1001',points:0,status:'nonstarter'}]}]},
  market:{snapshotDate:date,sourceCommit:commit,throughWeek:through,identified:2,rows:Array.from({length:60},(_,i)=>({playerId:String(1000+i),name:i===0?'Sample Free Agent':i===1?'Zero Backer':null,position:i===0?'TE':i===1?'LB':null,nflTeam:i===0?'BUF':i===1?'FA':null,nameSource:null,locked:true,scoredWeeks:i<2?1:0,ppg:i===0?9.5:i===1?0:null,recentWeeks:i<2?1:0,recentPPG:i===0?9.5:i===1?0:null}))},
  everyone:{readAt:date+'T16:00:00Z',throughWeek:through,checkedScores:2,rows:[{playerId:'1000',weeks:[4,...Array(11).fill(null),9.5,null]},{playerId:'1001',weeks:[...Array(12).fill(null),0,null]}]},
  projections:{week:15,readAt:date+'T16:00:00Z',rows:[{playerId:'1',points:14.2},{playerId:'1000',points:6.5}]},
  contracts:{season:2026,snapshotDate:date,sourceCommit:commit,irPercent:50,rows:people.map(p=>({...p,currentSalary:5000,remainingYears:2,term:2,contractStatus:'Vet-Ext2-BL',tcv:12000,aavSegments:[6000],recordedGuarantee:null,guaranteeAmbiguous:false,explicitSchedule:true,salarySchedule:[5000,7000,null],endSeason:2027})),
   summaries:teams.map(franchiseId=>({franchiseId,capSetting:300000,reportedSalary:14500,reportedDifference:285500,operativeRoom:null,gross:[20000,28000,0],subtotals:[]}))},
  injuries:{snapshotDate:date,sourceCommit:commit,rows:[{playerId:'1',status:'Questionable',detail:'Knee',expectedReturn:'Dec 27, 2026'},{playerId:'6',status:'Out',detail:null,expectedReturn:null}]},
  calendar:{snapshotDate:date,rows:[{season:2026,key:'tradeDeadline',basis:'set',start:'2026-11-25',end:null,time:'20:00'}]},
  transactions:{snapshotDate:date,sourceCommit:commit,bidsNotListed:0,otherAuctionWins:0,otherAuctionFrom:null,otherAuctionTo:null,players:[{playerId:'1',name:people[0].name,position:'RB'},{playerId:'1000',name:'Sample Free Agent',position:'TE'}],
   rows:[{at,kind:'blindBid',franchiseId:teams[0],partnerId:null,added:['p1'],removed:['p1000'],amount:4000,byCommissioner:false}]}};
}
async function open(browser,base,route,{theme='dark',width=1280}={}){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
 await page.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
 await page.goto(base+'/#/'+route);await page.waitForFunction(()=>window.__upsReady===true);
 return {page,done:async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();}};
}
test('Players and Market with league data: filters, profile, compare, search, addresses and no way to send',{skip:!tools},async()=>{
 const server=createLocalPreview(sampleData(),{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch();
  for(const theme of THEMES){
   const {page,done}=await open(browser,base,'players',{theme}),clean=async()=>assert.deepEqual(await runAxe(page,tools.axeSource),[]);
   const region=page.locator('#players-region'),rows=region.locator('tbody tr'),quick=page.locator('.pp-panel'),tab=async t=>{await quick.getByRole('tab',{name:t,exact:true}).click();assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-selected')),'true');},arrive=(area,slug)=>page.waitForFunction(([a,x])=>location.hash==='#/'+a+'/'+x&&document.querySelector('#'+a+'-heading')?.textContent.toLowerCase().replaceAll(' ','-')===x,[area,slug]),section=name=>page.locator('.kit-tabs').getByRole('link',{name,exact:true}).click();
   assert.equal(await rows.count(),50);assert.ok(!(await region.innerText()).includes('Not available'),'no column of missing values');await clean();
   await region.getByRole('button',{name:'Show 50 more'}).click();assert.equal(await rows.count(),100);
   await region.getByRole('group',{name:'Position'}).getByRole('button',{name:'WR',exact:true}).click();assert.equal(await rows.count(),12);
   await region.getByRole('button',{name:'Pts rk'}).click();assert.equal(await region.locator('th[data-column="pointsRank"]').getAttribute('aria-sort'),'ascending');assert.equal(await rows.first().locator('[data-column="pointsRank"]').innerText(),'1');
   await region.getByRole('button',{name:'Reset',exact:true}).click();await region.getByRole('combobox',{name:'UPS franchise'}).selectOption('0008');assert.equal(await rows.count(),4);
   await region.getByRole('searchbox',{name:'Player search'}).fill('nobody here');assert.equal(await rows.count(),0);await region.getByRole('button',{name:'Reset',exact:true}).click();
   await region.getByRole('searchbox',{name:'Player search'}).fill('sample a player');assert.equal(await rows.count(),4);
   const name=region.getByRole('button',{name:'Sample A Player 1',exact:true});await name.click();
   assert.match(await quick.innerText(),/Questionable · Knee/);assert.match(await quick.innerText(),/2 yrs · Extension · back-loaded, through 2027/);assert.match(await quick.innerText(),/need the league connection/,'what isn’t loaded says so');await clean();
   for(const item of ['Watch','Add to Compare']){if(!await quick.locator('.pp-pop').count())await quick.getByRole('button',{name:'Actions',exact:true}).click();await clean();await quick.getByRole('group',{name:/^Actions for/}).getByRole('button',{name:new RegExp('^'+item)}).click();}
   await page.keyboard.press('Escape');assert.equal(await quick.locator('.pp-pop').count(),0);assert.equal(await quick.count(),1,'Escape closes the menu first');
   await tab('Game log');assert.equal(await quick.locator('.pp-log tbody tr').count(),14);assert.ok(await quick.locator('.pp-log').getByText('Bye',{exact:true}).isVisible());await clean();
   await tab('Contract');assert.match(await quick.innerText(),/\$5,000\s+2026\s+\$7,000\s+2027/);assert.doesNotMatch(await quick.innerText(),/Vet-Ext/,'no contract codes');await clean();
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Sample A Player 1','focus returns to the name');
   await region.locator('[data-pick]').nth(0).check();await region.getByRole('button',{name:'Open Compare'}).click();await arrive('players','compare');
   assert.equal(await region.locator('.pp-cmp thead th').count(),2);await clean();
   await section('Watchlist');await arrive('players','watchlist');assert.equal(await rows.count(),1);await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.equal(await rows.count(),1,'the address and the saved star survive a reload');
   await section('Injuries');await arrive('players','injuries');await region.getByRole('combobox',{name:'UPS franchise'}).selectOption('all');assert.equal(await rows.count(),2);await clean();
   await page.keyboard.press('/');await page.locator('#srch-q').fill('sample b');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
   assert.match(await quick.locator('h2').innerText(),/^Sample B Player/);assert.equal(await quick.getByRole('tab',{selected:true}).innerText(),'Contract','the section stays the one last chosen');await page.keyboard.press('Escape');assert.equal(await quick.count(),0);
   await page.goto(base+'/#/market');const panel=page.locator('#market-panel'),market=panel.locator('tbody tr');await panel.waitFor();
   assert.match(await page.locator('.market-summary').innerText(),/\$285,500[\s\S]*2 of 30/);assert.equal(await market.count(),2,'only players with a score in the last four weeks');
   assert.match(await market.first().innerText(),/TE · BUF · bye 7[\s\S]*6\.5\s+1 · 9\.5\s+2 · 6\.8\s+TE1\b/,'team, bye, projection, every week he scored and his rank among all players');assert.match(await panel.innerText(),/No NFL team/);assert.match(await panel.innerText(),/Recent is Weeks 11–14\. Regular season is Weeks 1–14\./,'both ranges are named');assert.match(await panel.innerText(),/Projected points are MFL’s estimates for Week 15, read/);
   assert.match(await panel.innerText(),/1 · 0\.0/,'a scored zero is a score');assert.doesNotMatch(await panel.innerText(),/ID \d|not verified/i);
   for(const b of await panel.getByRole('button',{name:/^Bid on/}).all())assert.ok(await b.isDisabled());await clean();
   await panel.getByRole('button',{name:'Recently released (1)'}).click();assert.equal(await market.count(),1);
   await panel.getByRole('button',{name:'Every free agent'}).click();assert.equal(await market.count(),50);await panel.getByRole('button',{name:'Show 10 more'}).click();assert.equal(await market.count(),60);
   await section('My bids');await arrive('market','my-bids');assert.match(await panel.innerText(),/isn’t connected to the league/);assert.doesNotMatch(await panel.innerText(),/sample/i);await clean();
   await section('Trade war room');await arrive('market','trade-war-room');await panel.locator('#trade-mine').selectOption({index:1});assert.equal(await panel.locator('.market-trade-table tbody tr').count(),1);assert.match(await panel.innerText(),/deadline was Nov 25, 2026/);
   assert.match(await page.locator('.market-summary').innerText(),/trade deadline[\s\S]*Nov 25, 2026[\s\S]*Passed/);assert.doesNotMatch(await page.locator('.market-summary').innerText(),/bids/i,'no bidding facts on Trades');assert.ok(await panel.locator('#trade-mine-pick').isDisabled(),'picks aren’t in this copy');
   assert.ok(await panel.getByRole('button',{name:'Review offer'}).isDisabled());await clean();
   await section('Results');await arrive('market','results');assert.equal(await market.count(),1);assert.match(await market.first().innerText(),/\$4,000/);await clean();
   await page.goBack();await arrive('market','trade-war-room');assert.equal(await page.locator('#market-heading').innerText(),'Trade war room');
   await done();
  }
  for(const route of ['players','market','market/results']){const {done}=await open(browser,base,route,{width:375});await done();}
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

test('What each figure covers is said beside it: periods, group totals, a missing position, no NFL team and no injury list',{skip:!tools},async()=>{
 const s=sampleData(),[odd]=s.rosters.rows,mine=odd.franchiseId,out=process.env.UPS_SCREENSHOT_DIR;odd.position='XX';odd.nflTeam='FA';delete s.injuries;s.contracts.rows.forEach(c=>{const p=s.rosters.rows.find(r=>r.playerId===c.playerId);Object.assign(c,{position:p.position,nflTeam:p.nflTeam});});
 const [loose,rookie,kicker]=s.rosters.rows.slice(4),over=(p,position,contractStatus)=>{p.position=position;Object.assign(s.contracts.rows.find(c=>c.playerId===p.playerId),{position,contractStatus,remainingYears:1,salarySchedule:[5000,null,null],endSeason:2026});};over(loose,'XX','Vet-FAA');over(rookie,'WR','Rookie-Draft');over(kicker,'PK','Vet-FAA');
 const server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await tools.pw.chromium.launch();
 try{
  for(const [theme,width] of [['light',1280],['dark',375]]){
   const {page,done}=await open(browser,base,'players',{theme,width}),region=page.locator('#players-region'),quick=page.locator('.pp-panel'),shot=async name=>{if(out)await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});};
   assert.match(await region.locator('th[data-column="lastFour"]').innerText(),/Last 4 G\s+scored games/);assert.match(await page.locator('.kit-head').innerText(),/Rosters Dec 20, 2026 · scores through Week 14 · read Dec 20, 2026/);
   await region.getByRole('button',{name:/^Last 4 G/}).press('Enter');assert.match(await region.textContent(),/Sorted by Last 4 G \(/,'the sort is said in words');await shot('players');
   await region.getByRole('searchbox',{name:'Player search'}).fill('sample a player 1');const name=region.getByRole('button',{name:'Sample A Player 1',exact:true});assert.match(await region.locator('tbody tr').first().innerText(),/Position not listed · No NFL team/);await name.click();
   const said=await quick.innerText();assert.match(said,/Position not listed · No NFL team/);assert.match(said,/MFL’s injury list isn’t available/);assert.match(said,/2026 season\s*Weeks 1–14/);assert.doesNotMatch(said,/\bXX\b|\bFA\b/);await shot('profile');
   await quick.getByRole('tab',{name:'Performance',exact:true}).click();assert.match(await quick.innerText(),/2026 is Weeks 1–14/);assert.match(await quick.locator('table').first().innerText(),/2026\s+13\s+81\.0\s+—\s+6\.2/,'games, points, rank and points a game');await shot('performance');assert.deepEqual(await runAxe(page,tools.axeSource),[]);await page.keyboard.press('Escape');
   await page.goto(base+'/#/market');assert.match(await page.locator('.market-ledger th[data-column="recentPPG"]').innerText(),/Recent, Weeks 11–14\s+games · PPG/);await shot('market');
   await page.evaluate(id=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(id)),mine);await page.goto(base+'/#/front-office/roster-and-contracts');await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
   const roster=page.locator('.fo-contracts'),group=text=>roster.locator('.dt-group').filter({hasText:text});await group('Position not listed').waitFor();
   assert.match(await group('Quarterbacks').innerText(),/\$2,500[\s\S]*\$7K/);assert.match(await page.locator('main').innerText(),/Totals by position leave out taxi and count injured reserve at half in 2026\./);assert.match(await group('Receivers').innerText(),/\$5K/);
   assert.match(await page.locator('main').innerText(),/Points and ranks: Weeks 1–14\./);assert.doesNotMatch(await page.locator('main').innerText(),/\bXX\b/);await shot('roster');
   await page.evaluate(id=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(id)),loose.franchiseId);await page.goto(base+'/#/front-office/contract-actions/tags');await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
   const tag=p=>page.locator('main tbody tr').filter({hasText:p.name});await tag(rookie).waitFor();assert.match(await tag(rookie).innerText(),/WR 11[\s\S]*No estimate/,'no estimate, but his rank is his rank');assert.match(await tag(kicker).innerText(),/Not used/);
   assert.match(await page.locator('main').innerText(),new RegExp('MFL lists no position for '+loose.name+', so no tag price'));await shot('tags');await done();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

/** The made-up league that answers (sim_league.mjs), with offers waiting. `refuse` answers those paths the way this site's door does: not offered. */
export async function connectedMarket(browser,{theme='dark',width=1440,window='fcfs',signedIn=true,refuse=[],offers=true}={}){
 const L=simLeague();L.window=window;const mine=L.teams[ME].map(p=>p.id),theirs=L.teams[OTHER].map(p=>p.id);
 if(offers){L.offers.incoming.push({trade_id:'3',from_franchise_id:OTHER,to_franchise_id:ME,will_give_up:theirs[0]+',FP_'+OTHER+'_2027_2,BB_2000',will_receive:'502,DP_0_3',created_at:'2026-12-22T18:30:00Z',message:'private words'});
  L.offers.outgoing.push({trade_id:'4',from_franchise_id:ME,to_franchise_id:OTHER,will_give_up:'503',will_receive:theirs[1],created_at:'2026-12-21T18:30:00Z'});}
 const answer=L.answer;L.answer=(method,u,body)=>refuse.includes(u.pathname)?Promise.resolve([403,{ok:false}]):answer(method,u,body);
 const server=simSite(L).unref();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({viewport:{width,height:1000}}),errors=[],outside=[];page.setDefaultTimeout(6000);await page.clock.setSystemTime(NOW);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base)&&!(r.resourceType()==='image'&&PICTURE_HOSTS.some(x=>r.url().startsWith(x+'/'))))outside.push(r.url());});await page.route(u=>PICTURE_HOSTS.includes(u.origin),r=>r.abort());   // no picture is really fetched in a test
 await page.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
 await page.goto(base+'/'+(signedIn?'#MFL_USER_ID='+encodeURIComponent(SIGN_IN):''));await page.waitForFunction(()=>/updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
 return {L,page,mine,theirs,panel:page.locator('#market-panel'),box:page.locator('.udlg'),to:r=>page.evaluate(x=>{location.hash='#/'+x;},r),
  clean:async()=>{assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');},
  done:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();await new Promise(r=>{server.close(r);server.closeAllConnections();});}};
}
const TRADES='market/trade-war-room',changed=L=>L.posts.map(p=>p.path).filter(p=>p!=='/api/trades/compliance-preview');   // that one is the league's own check, asked at review
test('Trades, first-come adds and profile actions with a league that answers',{skip:!tools},async()=>{
 const browser=await tools.pw.chromium.launch();
 try{
  for(const [theme,width] of [['light',1440],['dark',375]]){
   const {L,page,mine,theirs,panel,box,to,clean,done}=await connectedMarket(browser,{theme,width}),press=(name,from=panel)=>from.getByRole('button',{name,exact:true}).click();
   // the offers, both ways, with the note written on an offer this owner is part of
   await to(TRADES+'/offers');await panel.getByRole('heading',{name:'Offers to you (1)'}).waitFor();const words=await panel.innerText();
   assert.match(words,/Offers you made \(1\)/);assert.match(words,/2027 Round 2 pick/);assert.match(words,/\$2,000 in traded salary/);assert.match(words,/2026 pick 1\.04/);assert.match(words,/Note: private words/);
   assert.equal(await panel.getByRole('button',{name:/^(Accept|Counter|Decline) offer from /}).count(),3);assert.equal(await panel.getByRole('button',{name:/^Cancel offer to /}).count(),1);await clean();
   // a counter starts as their offer
   await panel.getByRole('button',{name:/^Counter offer from/}).click();await panel.getByRole('heading',{name:/^Your counter to/}).waitFor();assert.match(await panel.innerText(),/1 part of their offer couldn’t be put in here/);
   assert.equal(await panel.locator('#trade-theirs-salary').inputValue(),'2000');assert.ok(await panel.locator('#trade-partner').isDisabled());await clean();await press('Stop this counter');
   // the builder: a player, a pick and salary each way, and what it does to both teams
   await panel.locator('#trade-partner').selectOption(OTHER);await panel.locator('#trade-mine').selectOption(mine[0]);await panel.locator('#trade-theirs').selectOption(theirs[0]);await panel.locator('#trade-theirs-pick').selectOption({index:1});
   assert.equal(await panel.locator('.market-trade-table tbody tr').count(),3);assert.equal(await panel.locator('#trade-mine optgroup').count()>3,true,'players are grouped by position');
   await panel.locator('#trade-mine-salary').fill('9000');await press('Review offer');assert.match(await panel.locator('#trade-error').innerText(),/most traded salary you can send is \$2,000/);assert.equal(await page.evaluate(()=>document.activeElement.id),'trade-mine-salary');
   await panel.locator('#trade-mine-salary').fill('2000');const sums=panel.locator('.market-trade-sums');assert.equal(await sums.count(),2);assert.match(await panel.innerText(),/Active roster: 29 now, 29 after, limit 30/);assert.match(await panel.innerText(),/Everyone can see this note if the trade is accepted/);
   const room=async label=>Number((await sums.first().getByRole('row',{name:label}).locator('td').first().innerText()).replace(/[^\d]/g,''));assert.equal(await room('Cap room now')-await room('Cap room after'),2000,'the salary sent stays on this cap');await clean();
   await panel.locator('#trade-note').fill('A made-up note');await press('Review offer');await box.getByText('You send:').waitFor();assert.match(await box.innerText(),/You get:/);await clean();await press('Cancel',box);
   await to('market/results');await panel.locator('table').waitFor();await to(TRADES);assert.equal(await panel.locator('#trade-note').inputValue(),'A made-up note','the draft is kept for this visit');await press('Clear trade');assert.equal(await panel.locator('.market-trade-table').count(),0);
   assert.deepEqual(changed(L),[]);
   // first-come: the league says he can be added now
   await to('market/free-agents');const add=panel.getByRole('button',{name:'Add Sample Free Agent 1'});await add.waitFor();assert.match(await panel.innerText(),/First-come adds are open/);await add.click();await box.locator('#add-drop').waitFor();
   assert.match(await box.innerText(),/\$1,000, through this season/);assert.match(await box.locator('option').nth(1).innerText(),/\$5,000 · (no cut penalty|\$[\d,]+ cut penalty)/);await clean();
   await press('Review add',box);await box.getByText('No one is dropped.').waitFor();await clean();await press('Cancel',box);
   // the profile: what fits a free agent, my player and another team's
   await press('Sample Free Agent 1');const quick=page.locator('.pp-panel'),menu=async()=>{await quick.getByRole('button',{name:'Actions',exact:true}).click();};await menu();await quick.getByRole('button',{name:'Add Sample Free Agent 1'}).waitFor();await clean();await page.keyboard.press('Escape');await page.keyboard.press('Escape');assert.equal(await quick.count(),0);
   await to('players');const find=async name=>{await page.locator('#players-region').getByRole('searchbox').fill(name);await page.locator('#players-region').getByRole('button',{name,exact:true}).click();await quick.waitFor();await menu();};
   await find('Sample Extra 502');const own=quick.getByRole('group',{name:'Actions for Sample Extra 502'});assert.deepEqual((await own.locator('button.pp-mi b').allInnerTexts()).slice(0,4),['Mid-year deal, 2 years','Mid-year deal, 3 years','Cut','Offer in a trade']);await clean();
   await own.getByRole('button',{name:/^Cut/}).click();await page.getByText('Cap charge:').waitFor();await clean();await box.last().getByRole('button',{name:'Cancel'}).click();await page.keyboard.press('Escape');
   const other=L.snapshot.rosters.rows.find(p=>p.playerId===theirs[2]);await find(other.name);await quick.getByRole('button',{name:/^Offer a trade/}).click();await panel.locator('.market-trade-table').waitFor();
   assert.equal(new URL(page.url()).hash,'#/'+TRADES+'/'+OTHER+'/'+theirs[2]);assert.equal(await panel.locator('#trade-partner').inputValue(),OTHER);assert.match(await panel.locator('.market-trade-table').innerText(),new RegExp(other.name));
   assert.deepEqual(changed(L),[],'reviewing sends nothing');await done();
  }
  // as this site is today: neither read is offered, so the page says so and still gives a way on
  for(const [theme,width] of [['dark',1440],['light',375]]){
   const {page,panel,to,clean,done}=await connectedMarket(browser,{theme,width,refuse:['/api/read/trade-offers','/api/read/waivers','/api/trades/proposals','/api/waivers/state','/api/waivers/availability']});
   await to(TRADES+'/offers');await panel.getByText('Your offers can’t be listed here yet').waitFor();assert.equal(await panel.getByRole('link',{name:/^Open MFL/}).count(),1);assert.equal(await panel.getByRole('button',{name:/Accept|Decline/}).count(),0);await clean();
   await to('market/free-agents');await panel.getByText('can’t be checked here yet').waitFor();assert.ok(await panel.getByRole('button',{name:'Bid on Sample Free Agent 1'}).isEnabled());assert.equal(await panel.getByRole('button',{name:/^Add /}).count(),0);await clean();await done();
  }
  const out=await connectedMarket(browser,{signedIn:false});await out.to(TRADES+'/offers');await out.panel.getByText('Sign in to see your offers').waitFor();await out.clean();await out.done();
 }finally{await browser.close();}
});

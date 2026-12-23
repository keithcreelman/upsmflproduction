// Players, Market, the shared player profile and the header search with league data. Sample rows only; the page server is this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {seasonReplay} from '../../src/data/sim_league.js';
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
  market:{snapshotDate:date,sourceCommit:commit,throughWeek:through,identified:2,rows:Array.from({length:60},(_,i)=>({playerId:String(1000+i),name:i===0?'Sample Free Agent':i===1?'Zero Backer':null,position:i===0?'TE':i===1?'LB':null,nameSource:null,locked:true,scoredWeeks:i<2?1:0,ppg:i===0?9.5:i===1?0:null,recentWeeks:i<2?1:0,recentPPG:i===0?9.5:i===1?0:null}))},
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
   const region=page.locator('#players-region'),rows=region.locator('tbody tr'),dialog=page.getByRole('dialog'),arrive=(area,slug)=>page.waitForFunction(([a,x])=>location.hash==='#/'+a+'/'+x&&document.querySelector('#'+a+'-heading')?.textContent.toLowerCase().replaceAll(' ','-')===x,[area,slug]),section=name=>page.locator('.kit-tabs').getByRole('link',{name,exact:true}).click();
   assert.equal(await rows.count(),50);assert.ok(!(await region.innerText()).includes('Not available'),'no column of missing values');await clean();
   await region.getByRole('button',{name:'Show 50 more'}).click();assert.equal(await rows.count(),100);
   await region.getByRole('group',{name:'Position'}).getByRole('button',{name:'WR',exact:true}).click();assert.equal(await rows.count(),12);
   await region.getByRole('button',{name:'Pts rk'}).click();assert.equal(await region.locator('th[data-column="pointsRank"]').getAttribute('aria-sort'),'ascending');assert.equal(await rows.first().locator('[data-column="pointsRank"]').innerText(),'1');
   await region.getByRole('button',{name:'Reset',exact:true}).click();await region.getByRole('combobox',{name:'UPS franchise'}).selectOption('0008');assert.equal(await rows.count(),4);
   await region.getByRole('searchbox',{name:'Player search'}).fill('nobody here');assert.equal(await rows.count(),0);await region.getByRole('button',{name:'Reset',exact:true}).click();
   await region.getByRole('searchbox',{name:'Player search'}).fill('sample a player');assert.equal(await rows.count(),4);
   const name=region.getByRole('button',{name:'Sample A Player 1',exact:true});await name.click();
   assert.match(await dialog.innerText(),/Questionable · Knee/);assert.match(await dialog.innerText(),/2 yrs · Extension · back-loaded · through 2027/);await clean();
   await dialog.getByRole('button',{name:'☆ Watch',exact:true}).click();await dialog.getByRole('button',{name:'+ Compare',exact:true}).click();
   await dialog.getByRole('button',{name:'Game log',exact:true}).click();assert.equal(await dialog.locator('tbody tr').count(),14);assert.ok(await dialog.getByText('Bye',{exact:true}).isVisible());await clean();
   await dialog.getByRole('button',{name:'Contract',exact:true}).click();assert.match(await dialog.innerText(),/2027\s+\$7,000[\s\S]*2028\s+No contract/);assert.doesNotMatch(await dialog.innerText(),/Vet-Ext/,'no contract codes');
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Sample A Player 1','focus returns to the name');
   await region.locator('[data-pick]').nth(0).check();await region.getByRole('button',{name:'Open Compare'}).click();await arrive('players','compare');
   assert.equal(await region.locator('thead th').count(),3);await clean();
   await section('Watchlist');await arrive('players','watchlist');assert.equal(await rows.count(),1);await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.equal(await rows.count(),1,'the address and the saved star survive a reload');
   await section('Injuries');await arrive('players','injuries');await region.getByRole('combobox',{name:'UPS franchise'}).selectOption('all');assert.equal(await rows.count(),2);await clean();
   await page.keyboard.press('/');await page.locator('#srch-q').fill('sample b');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
   assert.match(await dialog.locator('h2').innerText(),/^Sample B Player/);await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);
   await page.goto(base+'/#/market');const panel=page.locator('#market-panel'),market=panel.locator('tbody tr');await panel.waitFor();
   assert.match(await page.locator('.market-summary').innerText(),/\$285,500[\s\S]*2 of 30/);assert.equal(await market.count(),2,'only players with a score in the last four weeks');
   assert.match(await panel.innerText(),/1 · 0\.0/,'a scored zero is a score');assert.doesNotMatch(await panel.innerText(),/ID \d|not verified/i);
   for(const b of await panel.getByRole('button',{name:/^Bid on/}).all())assert.ok(await b.isDisabled());await clean();
   await panel.getByRole('button',{name:'Recently released (1)'}).click();assert.equal(await market.count(),1);
   await panel.getByRole('button',{name:'Every free agent'}).click();assert.equal(await market.count(),50);await panel.getByRole('button',{name:'Show 10 more'}).click();assert.equal(await market.count(),60);
   await section('My bids');await arrive('market','my-bids');assert.match(await panel.innerText(),/isn’t connected to the league/);assert.doesNotMatch(await panel.innerText(),/sample/i);await clean();
   await section('Trade war room');await arrive('market','trade-war-room');await panel.locator('#trade-mine').selectOption({index:1});assert.equal(await market.count(),1);assert.match(await panel.innerText(),/deadline was Nov 25, 2026/);
   assert.ok(await panel.getByRole('button',{name:'Review offer'}).isDisabled());await clean();
   await section('Results');await arrive('market','results');assert.equal(await market.count(),1);assert.match(await market.first().innerText(),/\$4,000/);await clean();
   await page.goBack();await arrive('market','trade-war-room');assert.equal(await page.locator('#market-heading').innerText(),'Trade war room');
   await done();
  }
  for(const route of ['players','market','market/results']){const {done}=await open(browser,base,route,{width:375});await done();}
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

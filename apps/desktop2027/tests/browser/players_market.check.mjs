// Players, Market, the shared player profile and the header search with league data. Sample rows only; the page server is this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {everyFreeAgent, loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {seasonReplay} from '../../src/data/sim_league.js';
import {connectedMarket} from './connected_market.mjs';
import {OTHER} from './sim_league.mjs';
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
   const region=page.locator('#players-region'),rows=region.locator('tbody tr:not(.dt-more)'),quick=page.locator('.pp-panel'),tab=async t=>{await quick.getByRole('tab',{name:t,exact:true}).click();assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-selected')),'true');},arrive=(area,slug)=>page.waitForFunction(([a,x])=>location.hash==='#/'+a+'/'+x&&document.querySelector('#'+a+'-heading')?.textContent.toLowerCase().replaceAll(' ','-')===x,[area,slug]),section=name=>page.locator('.kit-tabs').getByRole('link',{name,exact:true}).click();
   assert.equal(await rows.count(),50);assert.ok(!(await region.innerText()).includes('Not available'),'no column of missing values');await clean();
   await region.getByRole('button',{name:'Show 50 more'}).click();assert.equal(await rows.count(),100);
   await region.getByRole('group',{name:'Position'}).getByRole('button',{name:'WR',exact:true}).click();assert.equal(await rows.count(),12);
   await region.getByRole('button',{name:'Pts rk'}).click();assert.equal(await region.locator('th[data-column="pointsRank"]').getAttribute('aria-sort'),'ascending');assert.equal(await rows.first().locator('[data-column="pointsRank"]').innerText(),'1');
   await region.getByRole('button',{name:'Reset',exact:true}).click();
   // the approved toolbar has no franchise menu, so it is under Filters with the other rules; a chip names it and takes it off
   await region.getByRole('button',{name:'Filters',exact:true}).click();await region.getByRole('combobox',{name:'UPS franchise'}).selectOption('0008');assert.equal(await rows.count(),4);await clean();await region.getByRole('button',{name:/^Remove filter: UPS franchise/}).click();assert.equal(await rows.count(),50);await region.getByRole('button',{name:'Done'}).click();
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
   await section('Buy low');await arrive('players','buy-low');assert.match(await region.innerText(),/Already on other UPS teams, not free agents/);assert.equal(await region.getByRole('button',{name:/bid|add|trade/i}).count(),0,'research only');await clean();
   await section('Injuries');await arrive('players','injuries');// six groups instead of a franchise menu; a free agent's listing counts under All players
   const show=async name=>{await region.getByRole('button',{name:/^Show /}).click();await region.getByRole('group',{name:'Show'}).getByRole('button',{name:new RegExp('^'+name)}).click();};assert.match(await region.getByRole('button',{name:/^Show /}).innerText(),/UPS rostered/);
   await show('All players');assert.equal(await rows.count(),2);assert.match(await region.innerText(),/Return dates are MFL’s and aren’t confirmed/);await show('Recently changed');assert.match(await region.innerText(),/no earlier read of the list to compare with/);await show('All players');await clean();
   await page.keyboard.press('/');await page.locator('#srch-q').fill('sample b');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
   assert.match(await quick.locator('h2').innerText(),/^Sample B Player/);assert.equal(await quick.getByRole('tab',{selected:true}).innerText(),'Contract','the section stays the one last chosen');await page.keyboard.press('Escape');assert.equal(await quick.count(),0);
   await page.goto(base+'/#/market');const panel=page.locator('#market-panel'),market=panel.locator('tbody tr');await panel.waitFor();
   // the approved view starts at two games in the last four weeks and offense only; the made-up league has one-game players, and projections are now a column to turn on
   assert.equal(await market.count(),0);await panel.locator('.mk-more > summary').click();await panel.locator('#market-recent').selectOption('1');await page.keyboard.press('Escape');for(const p of ['DL','LB','DB','PK','PN'])await panel.getByRole('button',{name:p,exact:true}).click();
   await panel.getByText('Columns',{exact:false}).first().click();await panel.getByRole('checkbox',{name:'Projected'}).check();await panel.getByText('Columns',{exact:false}).first().click();
   assert.match(await page.locator('.sx-band').innerText(),/Cap room 2026\s+\$285,500\s+confirmed[\s\S]*2 of 30/);assert.ok(await page.locator('.market-summary').isHidden(),'the detail is one press away');await page.getByRole('button',{name:'Cap and bid details'}).click();assert.match(await page.locator('.market-summary').innerText(),/\$285,500[\s\S]*2 of 30/);assert.equal(await market.count(),2,'only players with a score in the last four weeks');
   assert.match(await market.first().innerText(),/TE · BUF\s+1 · 9\.5\s+2 · 6\.8\s+TE1\b[\s\S]*Not available/,'team, every week he scored and his rank among all players. This copy has no schedule, so no week can be named for a pickup');assert.match(await panel.innerText(),/No NFL team/);await panel.getByText('About these columns').click();assert.match(await panel.innerText(),/Recent = NFL weeks 11–14\.[\s\S]*Season is Weeks 1–14, the regular season\./,'both ranges are named');assert.doesNotMatch(await market.first().innerText(),/6\.5/,'the week under way isn’t used in its place');assert.match(await panel.innerText(),/Snap counts aren’t available/);assert.match(await panel.innerText(),/first week a pickup could play in[\s\S]*says so instead of borrowing another week/);
   assert.match(await panel.innerText(),/1 · 0\.0/,'a scored zero is a score');assert.doesNotMatch(await panel.innerText(),/ID \d/i);assert.doesNotMatch(await panel.locator('.market-ledger').innerText(),/not verified/i,'only the key below the list names that state');
   for(const b of await panel.getByRole('button',{name:/^Bid on/}).all())assert.ok(await b.isDisabled());await clean();
   await panel.locator('#market-view').selectOption({label:'Recently released (1)'});assert.equal(await market.count(),1);
   await everyFreeAgent(page);assert.equal(await market.count(),50);await panel.getByRole('button',{name:'Show 10 more'}).click();assert.equal(await market.count(),60);
   await section('My bids');await arrive('market','my-bids');assert.match(await panel.innerText(),/isn’t connected to the league/);assert.match(await panel.innerText(),/Sample\s*Example plan from real free agents and .+’s real roster\. Bid plans are private, so this isn’t .+’s plan\./);assert.equal(await panel.getByRole('button',{name:/^(Submit group|Review changes|Cancel group)/}).count(),0,'an example is never sent');await clean();
   await section('Trade war room');await arrive('market','trade-war-room');await panel.locator('#trade-mine-roster [data-add]').first().click();assert.equal(await panel.locator('.market-trade-table > li').count(),1);assert.match(await panel.innerText(),/Trades closed Wednesday, November 25, 8:00 PM ET/);
   assert.match(await panel.innerText(),/Trading is closed \(deadline passed Nov 25, 2026, 8:00 PM ET\)/);assert.equal(await page.locator('.market-summary').count(),0,'the approved Trade war room has no strip');assert.doesNotMatch(await panel.innerText(),/\bbids?\b/i,'no bidding facts on Trades');assert.ok(await panel.locator('#trade-mine-pick').isDisabled(),'picks aren’t in this copy');
   assert.ok(await panel.getByRole('button',{name:'Review offer'}).isDisabled());await clean();
   await section('Results');await arrive('market','results');await panel.getByText('Other teams’ losing bids are never shown.').waitFor();assert.match(await panel.innerText(),/Nothing is stored in this browser, so this reads\s*Not verified/);await clean();await panel.getByRole('button',{name:'League results'}).click();assert.equal(await market.count(),1);assert.match(await market.first().innerText(),/\$4,000/);await clean();
   await page.goBack();await arrive('market','trade-war-room');assert.equal(await page.locator('#market-heading').innerText(),'Trade war room');
   await done();
  }
  for(const route of ['players','market','market/results']){const {done}=await open(browser,base,route,{width:375});await done();}
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

test('Free agents: positions, recent games, saved views, columns, comparing and a file, with every missing figure said',{skip:!tools},async()=>{
 const server=createLocalPreview(sampleData(),{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch();
  const {page,done}=await open(browser,base,'market',{theme:'dark'}),panel=page.locator('#market-panel'),menu=panel.locator('#market-view'),inMenu=async n=>(await menu.locator('option').allTextContents()).includes(n),press=async n=>await inMenu(n)?menu.selectOption({label:n}):panel.getByRole('button',{name:n,exact:true}).click(),on=async n=>await inMenu(n)?String(await menu.locator('option:checked').textContent()===n):panel.getByRole('button',{name:n,exact:true}).getAttribute('aria-pressed'),rows=panel.locator('.market-ledger tbody tr'),clean=async()=>assert.deepEqual(await runAxe(page,tools.axeSource),[]);
  // the approved start: offensive players with two or more recent games
  assert.deepEqual([await on('QB'),await on('TE'),await on('PK'),await on('LB')],['true','true','false','false']);assert.equal(await panel.locator('#market-recent').inputValue(),'2');assert.match(await panel.locator('.mk-count').innerText(),/offensive players with an MFL score in 2\+ of the last four NFL weeks/);
  await press('Every free agent');assert.equal(await on('LB'),'true');const all=await rows.count();assert.ok(all>1);const heads=await panel.locator('.market-ledger thead').innerText();for(const x of ['Recent','Season','Rank','Opportunities/G','Target share','Action'])assert.match(heads,new RegExp(x.replace('/','.'),'i'));assert.match(await rows.first().innerText(),/Not available/,'no usage in this copy is said, never a 0');
  await press('LB');assert.equal(await on('Every free agent'),'false','a changed view is no longer the preset');assert.ok(await rows.count()<=all);
  // keep it, change away, come back; it survives a reload
  await press('+ Save this view');const box=page.locator('.udlg');await box.getByRole('button',{name:'Save view'}).click();assert.match(await box.innerText(),/Give the view a name/);await box.locator('#market-view-name').fill('No linebackers');await box.getByRole('button',{name:'Save view'}).click();await box.waitFor({state:'detached'});assert.equal(await on('No linebackers'),'true');
  await press('Kickers and punters');assert.deepEqual([await on('QB'),await on('PK')],['false','true']);await page.reload();await press('No linebackers');assert.deepEqual([await on('LB'),await on('QB')],['false','true']);await clean();
  await press('Remove the view No linebackers');assert.equal(await inMenu('No linebackers'),false);
  // columns, order, comparing, file
  await press('Every free agent');await panel.locator('.mk-chips summary',{hasText:'Columns'}).click();await panel.getByRole('checkbox',{name:'Target share',exact:true}).uncheck();assert.equal(await panel.locator('.market-ledger th[data-column="share"]').count(),0);await page.keyboard.press('Escape');await panel.locator('.mk-chips summary',{hasText:'Columns'}).evaluate(x=>{x.parentElement.open=false;});
  await panel.getByRole('button',{name:/^Player/}).click();const names=await rows.locator('.fo-player').allInnerTexts();assert.deepEqual(names.slice(0,2),['Sample Free Agent','Zero Backer']);assert.ok(names.slice(2).every(n=>/^MFL player \d+$/.test(n)),'a player with no name in this copy comes last');
  await press('Compare');for(const i of [0,1])await panel.locator('.mk-pick').nth(i).check();assert.match(await panel.locator('.mk-beside').innerText(),/2 players\s+facts side by side, no winner picked/i);await clean();
  const [file]=await Promise.all([page.waitForEvent('download'),press('Export')]);assert.match(file.suggestedFilename(),/^ups-market-every-.*\.csv$/);const text=(await import('node:fs')).readFileSync(await file.path(),'utf8');assert.match(text,/Opportunities per game, recent/);assert.doesNotMatch(text,/Target share/,'the file holds the columns on screen');assert.ok(text.includes(names[0]));
  // every ready-made list opens, says what it keeps, and can be read by everybody; each keeps its own columns, and the order is changed at the heading
  for(const name of ['Help my lineup','Growing role','Next man up','Starting defenders','Young and playing','Low-cost MYM','Performance','Efficiency','Highest recent PPG','Linebackers']){await press(name);assert.equal(await on(name),'true');assert.doesNotMatch(await panel.innerText(),/undefined|NaN|\[object/,name);await clean();}
  assert.equal(await panel.locator('.mk-title + .ulab').isVisible(),false);await press('Growing role');assert.equal(await panel.locator('.mk-title + .ulab').innerText(),'Proposed');assert.match(await panel.innerText(),/needs NFL box scores/,'no usage in this copy is said, not shown as nobody');
  await press('Every free agent');assert.equal(await panel.locator('.market-ledger th[data-column="share"]').count(),0,'the column taken off that list stays off');await panel.getByRole('button',{name:/^Season/}).click();assert.equal(await panel.locator('.market-ledger th[data-column="ppg"]').getAttribute('aria-sort'),'descending');await panel.getByRole('button',{name:/^Season/}).click();assert.equal(await panel.locator('.market-ledger th[data-column="ppg"]').getAttribute('aria-sort'),'ascending');
  await press('Low-cost MYM');const tryOut=panel.locator('.mk-mym');assert.match(await tryOut.innerText(),/2 years \$2,000, free to cut before the 2027 auction[\s\S]*3 years \$3,000, \$1,000 to cut/);await tryOut.locator('#mk-mym-bid').selectOption('3000');assert.match(await tryOut.innerText(),/2 years \$6,000, \$1,500 to cut before the 2027 auction/);assert.doesNotMatch(await tryOut.innerText(),/Guaranteed/,'the summary is all that shows until it is opened');assert.ok((await tryOut.boundingBox()).height<90,'and it stays short');await tryOut.locator('summary').first().click();assert.match(await tryOut.innerText(),/Guaranteed\s+Nothing\s+\$4,500\s+\$6,750/);assert.match(await tryOut.innerText(),/A what-if[\s\S]*Winning him[\s\S]*Giving him an MYM[\s\S]*Only once the league records the MYM/);await clean();
  await done?.();
  const small=await open(browser,base,'market',{theme:'light',width:375}),pick=small.page.locator('#market-view');assert.equal(await small.page.locator('.mk-asks').count(),0,'a phone has one list to choose from, not two rows of buttons');
  for(const v of ['now','mym','eff','every']){await pick.selectOption(v);assert.equal(await pick.inputValue(),v);assert.ok(await small.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),v+' stays inside the screen');assert.deepEqual(await runAxe(small.page,tools.axeSource),[]);}
  // the list starts near the top, and everything that narrows it is one press away and still works
  const phoneRow=small.page.locator('.market-results > .fo-results'),top=async()=>Math.round((await phoneRow.boundingBox()).y+await small.page.evaluate(()=>scrollY)),find=small.page.locator('#market-search'),count=small.page.locator('.mk-count');
  for(const v of ['now','mym','eff','every']){await pick.selectOption(v);const y=await top();assert.ok(y<=520,v+' starts at '+y);}
  assert.equal(await find.isVisible(),false);const before=await small.page.locator('.market-ledger tbody tr').count();await small.page.locator('#market-filters').click();assert.equal(await small.page.locator('#market-filters').getAttribute('aria-expanded'),'true');assert.ok(await find.isVisible());
  await find.fill('Zero');assert.equal(await small.page.locator('.market-ledger tbody tr').count(),1);assert.ok(before>1);await find.fill('');await pick.selectOption('now');assert.match(await count.innerText(),/at QB, RB, WR, TE/,'the positions are said while their buttons are put away');await small.page.locator('.mk-pos').getByRole('button',{name:'QB',exact:true}).click();assert.match(await count.innerText(),/at RB, WR, TE/);await pick.selectOption('every');
  {const star=small.page.locator('.market-ledger tbody .research-star').first(),was=await star.getAttribute('aria-pressed');await star.click({timeout:3000});assert.notEqual(await star.getAttribute('aria-pressed'),was,'a tap on the star reaches it on a phone');await star.click({timeout:3000});
   const lie=await star.evaluate(b=>{const td=b.closest('td,th'),name=b.closest('tr').querySelector('[data-phone="name"]'),w=document.createTreeWalker(name,NodeFilter.SHOW_TEXT),r=document.createRange();let t;while((t=w.nextNode())&&!t.data.trim());r.selectNodeContents(t);return {star:td.getBoundingClientRect().right,name:r.getBoundingClientRect().left,back:getComputedStyle(td).backgroundColor,under:td.closest('tr').matches(':hover')};});assert.ok(lie.under&&lie.star<=lie.name&&lie.back==='rgba(0, 0, 0, 0)',`the star never covers the name, with the row under the pointer too: ${JSON.stringify(lie)}`);}
  await small.page.setViewportSize({width:320,height:800});assert.equal(await small.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'the open filters fit the narrowest phone');await small.page.setViewportSize({width:375,height:900});
  assert.deepEqual(await runAxe(small.page,tools.axeSource),[]);for(const n of ['Compare','Export'])assert.ok(await small.page.getByRole('button',{name:n,exact:true}).isVisible(),n);await small.done();
 }finally{await browser?.close();server.close();server.closeAllConnections();}
});
test('What each figure covers is said beside it: periods, group totals, a missing position, no NFL team and no injury list',{skip:!tools},async()=>{
 const s=sampleData(),[odd]=s.rosters.rows,mine=odd.franchiseId,out=process.env.UPS_SCREENSHOT_DIR;odd.position='XX';odd.nflTeam='FA';delete s.injuries;s.contracts.rows.forEach(c=>{const p=s.rosters.rows.find(r=>r.playerId===c.playerId);Object.assign(c,{position:p.position,nflTeam:p.nflTeam});});
 const [loose,rookie,kicker]=s.rosters.rows.slice(4),over=(p,position,contractStatus)=>{p.position=position;Object.assign(s.contracts.rows.find(c=>c.playerId===p.playerId),{position,contractStatus,remainingYears:1,salarySchedule:[5000,null,null],endSeason:2026});};over(loose,'XX','Vet-FAA');over(rookie,'WR','Rookie-Draft');over(kicker,'PK','Vet-FAA');
 const server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await tools.pw.chromium.launch();
 try{
  for(const [theme,width] of [['light',1280],['dark',375]]){
   const {page,done}=await open(browser,base,'players',{theme,width}),region=page.locator('#players-region'),quick=page.locator('.pp-panel'),shot=async name=>{if(out)await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});};
   assert.match(await region.locator('th[data-column="lastFour"]').innerText(),/Last 4 G\s*scored games/);assert.match(await page.locator('.kit-head').innerText(),/Rosters Dec 20, 2026 · scores through Week 14 · read Dec 20, 2026/);
   if(width<600)await region.getByRole('combobox',{name:'Sort by'}).selectOption('lastFour');else await region.getByRole('button',{name:/^Last 4 G/}).press('Enter');assert.match(await region.textContent(),/Sorted by Last 4 G \(/,'the sort is said in words');await shot('players');
   await region.getByRole('searchbox',{name:'Player search'}).fill('sample a player 1');const name=region.getByRole('button',{name:'Sample A Player 1',exact:true});assert.match(await region.locator('tbody tr').first().innerText(),/Position not listed · No NFL team/);await name.click();
   const said=await quick.innerText();assert.match(said,/Position not listed · No NFL team/);assert.match(said,/MFL’s injury list isn’t available/);assert.match(said,/2026 season\s*Weeks 1–14/);assert.doesNotMatch(said,/\bXX\b|\bFA\b/);await shot('profile');
   await quick.getByRole('tab',{name:'Performance',exact:true}).click();assert.match(await quick.innerText(),/2026 is Weeks 1–14/);assert.match(await quick.locator('table').first().innerText(),/2026\s+13\s+81\.0\s+—\s+6\.2/,'games, points, rank and points a game');await shot('performance');assert.deepEqual(await runAxe(page,tools.axeSource),[]);await page.keyboard.press('Escape');
   await page.goto(base+'/#/market');await page.locator('#market-filters').click();await page.locator('#market-recent').selectOption('1');await page.keyboard.press('Escape');await everyFreeAgent(page);assert.match(await page.locator('.market-ledger th[data-column="recentPPG"]').innerText(),/Recent\s*Wk 11–14 · games · PPG/);assert.match(await page.locator('#market-panel .mk-foot').innerText(),/Recent = NFL weeks 11–14/);await shot('market');
   await page.evaluate(id=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(id)),mine);await page.goto(base+'/#/front-office/roster');await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
   const roster=page.locator('.fo-contracts'),group=text=>roster.locator('.dt-group').filter({hasText:text});await group('Position not listed').waitFor();
   // the quarterback is on injured reserve, so he stands in that group, at half his salary this season
   assert.match(await group('Injured reserve').innerText(),/Half of each salary counts in 2026, all of it in 2027\.[\s\S]*\$2\.5K[\s\S]*\$7K/);assert.match(await group('Taxi squad').innerText(),/Off the cap until called up\.[\s\S]*\$0[\s\S]*\$0/);assert.match(await group('Receivers').innerText(),/\$5K/);
   assert.match(await page.locator('main').innerText(),width<600?/Points and ranks: Weeks 1–14\./:/Wk 1–14/,'the weeks the points are from');assert.doesNotMatch(await page.locator('main').innerText(),/\bXX\b/);await shot('roster');
   await page.evaluate(id=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(id)),loose.franchiseId);await page.goto(base+'/#/front-office/decisions-and-cap-plan/tags');await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
   const why=async p=>{const row=page.locator('.pb-p').filter({hasText:p.name});const said=await row.innerText();await row.locator('[data-fk$="-tag"]').first().click();const card=page.locator('.dc-window');await card.waitFor();const text=said+await card.innerText()+(await card.locator('details').allTextContents()).join(' ');await page.keyboard.press('Escape');await card.waitFor({state:'detached'});return text;};
   assert.match(await why(rookie),/Not known[\s\S]*His rookie contract is ending[\s\S]*no tag price is estimated/);assert.match(await why(kicker),/\$1,000 est\.[\s\S]*The lowest price/);
   assert.match(await why(loose),/Not known[\s\S]*His position isn’t known/);await shot('tags');await done();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

const TRADES='market/trade-war-room',changed=L=>L.posts.map(p=>p.path).filter(p=>p!=='/api/trades/compliance-preview');   // that one is the league's own check, asked at review
test('Trades, first-come adds and profile actions with a league that answers',{skip:!tools},async()=>{
 const browser=await tools.pw.chromium.launch();
 try{
  for(const [theme,width] of [['light',1440],['dark',375]]){
   const {L,page,mine,theirs,panel,box,to,clean,done,show}=await connectedMarket(browser,{theme,width}),press=async(name,from=panel)=>{const b=from.getByRole('button',{name,exact:true});if(from===panel)await show(b);await b.click();};
   // the offers, both ways, with the note written on an offer this owner is part of
   await to(TRADES+'/offers');await panel.getByRole('heading',{name:'Offers to you (1)'}).waitFor();const words=await panel.innerText();
   assert.match(words,/Offers you made \(1\)/);assert.match(words,/2027 Round 2 pick/);assert.match(words,/\$2,000 in traded salary/);assert.match(words,/2026 pick 1\.04/);assert.match(words,/Note: private words/);
   assert.equal(await panel.getByRole('button',{name:/^(Accept|Counter|Reject) offer from /}).count(),3);assert.equal(await panel.getByRole('button',{name:/^Cancel offer to /}).count(),1);await clean();
   // a counter starts as their offer
   await panel.getByRole('button',{name:/^Counter offer from/}).click();await panel.getByRole('heading',{name:/^Your counter to/}).waitFor();assert.match(await panel.innerText(),/1 part of their offer couldn’t be put in here/);
   assert.equal(await panel.locator('#trade-theirs-salary').inputValue(),'$2,000');assert.ok(await panel.locator('#trade-partner').isDisabled());await clean();await press('Stop this counter');
   // the builder: a player, a pick and salary each way, and what it does to both teams
   await (await show(panel.locator('#trade-partner'))).selectOption(OTHER);for(const [slot,id] of [['mine',mine[0]],['theirs',theirs[0]]]){await (await show(panel.locator('#trade-'+slot))).click();await panel.locator('#trade-'+slot+'-roster [data-add="'+id+'"]').click();}await (await show(panel.locator('#trade-theirs-pick'))).selectOption({index:1});
   assert.equal(await panel.locator('.market-trade-table > li').count(),3);await (await show(panel.locator('#trade-mine-pos'))).selectOption('WR');const spots=await panel.locator('#trade-mine-roster li').allInnerTexts();assert.ok(spots.length&&spots.every(t=>/\bWR\b/.test(t)),'players can be narrowed to one position');
   await (await show(panel.locator('#trade-mine-cash'))).click();await panel.locator('#trade-mine-salary').fill('9000');await press('Review offer');assert.match(await panel.locator('#trade-error').innerText(),/most traded salary you can send is \$2,000/);assert.equal(await page.evaluate(()=>document.activeElement.id),'trade-mine-salary');
   await panel.locator('#trade-mine-salary').fill('2000');await (await show(panel.locator('.mk-lines > summary'))).click();const sums=panel.locator('.market-trade-sums');assert.equal(await sums.count(),2);assert.match(await panel.innerText(),/Active roster: 29 now, 29 after, limit 30/);assert.match(await panel.innerText(),/Everyone can see this note if the trade is accepted/);
   const room=async label=>Number((await sums.first().getByRole('row',{name:label}).locator('td').first().innerText()).replace(/[^\d]/g,''));assert.equal(await room('Cap room now')-await room('Cap room after'),2000,'the salary sent stays on this cap');await clean();
   await (await show(panel.locator('#trade-note'))).fill('A made-up note');await press('Review offer');await box.getByText('You send:').waitFor();assert.match(await box.innerText(),/You get:/);await clean();await press('Cancel',box);
   await to('market/results');await panel.getByRole('heading',{name:/^Your winning bids/}).waitFor();await to(TRADES);assert.equal(await panel.locator('#trade-note').inputValue(),'A made-up note','the draft is kept for this visit');await press('Clear trade');assert.equal(await panel.locator('.market-trade-table').count(),0);
   assert.deepEqual(changed(L),[]);
   // first-come: the league says he can be added now
   await to('market/free-agents');await everyFreeAgent(page);const add=panel.getByRole('button',{name:'Add Sample Free Agent 1'});await add.waitFor();assert.match(await panel.innerText(),/First-come adds are open/);await add.click();await box.locator('#add-drop').waitFor();
   assert.match(await box.innerText(),/\$1,000 · one year · Vet-WW \(2026 only\)/);assert.match(await box.locator('option').nth(1).innerText(),/\$5,000 · (no cut penalty|\$[\d,]+ cut penalty)/);await clean();
   await press(/^Review add/,box);await box.getByText('No one is dropped.').waitFor();await clean();await press('Cancel',box);
   // the profile: what fits a free agent, my player and another team's
   await press('Sample Free Agent 1');const quick=page.locator('.pp-panel'),menu=async()=>{await quick.getByRole('button',{name:'Actions',exact:true}).click();};await menu();await quick.getByRole('button',{name:'Add Sample Free Agent 1'}).waitFor();await clean();await page.keyboard.press('Escape');await page.keyboard.press('Escape');assert.equal(await quick.count(),0);
   await to('players');const find=async name=>{await page.locator('#players-region').getByRole('searchbox').fill(name);await page.locator('#players-region').getByRole('button',{name,exact:true}).click();await quick.waitFor();await menu();};
   await find('Sample Extra 502');const own=quick.getByRole('group',{name:'Actions for Sample Extra 502'});assert.deepEqual((await own.locator('button.pp-mi b').allInnerTexts()).slice(0,4),['MYM, 2 years','MYM, 3 years','Cut','Offer in a trade']);await clean();
   await own.getByRole('button',{name:/^Cut/}).click();await page.getByText('Cap charge:').waitFor();await clean();await box.last().getByRole('button',{name:'Cancel'}).click();await page.keyboard.press('Escape');
   const other=L.snapshot.rosters.rows.find(p=>p.playerId===theirs[2]);await find(other.name);await quick.getByRole('button',{name:/^Offer a trade/}).click();await (await show(panel.locator('.market-trade-table'))).waitFor();
   assert.equal(new URL(page.url()).hash,'#/'+TRADES+'/'+OTHER+'/'+theirs[2]);assert.equal(await panel.locator('#trade-partner').inputValue(),OTHER);assert.match(await panel.locator('.market-trade-table').innerText(),new RegExp(other.name));
   assert.deepEqual(changed(L),[],'reviewing sends nothing');await done();
  }
  // as this site is today: neither read is offered, so the page says so and still gives a way on
  for(const [theme,width] of [['dark',1440],['light',375]]){
   const {page,panel,to,clean,done}=await connectedMarket(browser,{theme,width,refuse:['/api/read/trade-offers','/api/read/waivers','/api/trades/proposals','/api/waivers/state','/api/waivers/availability']});
   await to(TRADES+'/offers');await panel.getByText('Your offers can’t be listed here yet').waitFor();assert.equal(await panel.getByRole('link',{name:/^Open MFL/}).count(),1);assert.equal(await panel.getByRole('button',{name:/Accept|Reject/}).count(),0);await clean();
   await to('market/free-agents');await panel.getByText('can’t be checked here yet').waitFor();await everyFreeAgent(page);assert.ok(await panel.getByRole('button',{name:'Bid on Sample Free Agent 1'}).isEnabled());assert.equal(await panel.getByRole('button',{name:/^Add /}).count(),0);await clean();await done();
  }
  const out=await connectedMarket(browser,{signedIn:false});await out.to(TRADES+'/offers');await out.panel.getByText('Sign in to see your offers').waitFor();await out.clean();await out.done();
 }finally{await browser.close();}
});

test('Watchlist: tags, notes, order, a file out and back, and nothing of it while another team is on screen',{skip:!tools},async()=>{
 const server=createLocalPreview(sampleData(),{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch();
  for(const [theme,width] of [['light',1440],['dark',1024],['hc',1440],['dark',375],['light',320]]){
   const {page,done}=await open(browser,base,'players/browse',{theme,width}),region=page.locator('#players-region'),box=page.getByRole('dialog'),clean=async()=>assert.deepEqual(await runAxe(page,tools.axeSource),[]),press=(name,from=region)=>from.getByRole('button',{name,exact:true}).click();
   const names=()=>region.locator('.watch-ledger tbody tr:not(.dt-more) .fo-player').allInnerTexts(),kept=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>/watchlist/.test(k))));
   for(const n of [0,1,2])await region.locator('.research-star').nth(n).click();const first=await region.locator('.players-ledger tbody .fo-player').allInnerTexts();
   await page.locator('.kit-tabs').getByRole('link',{name:'Watchlist',exact:true}).click();await region.locator('.watch-ledger').waitFor();assert.deepEqual(await names(),first.slice(0,3),'in the order they were starred');await clean();
   // tags and a note, written under his row
   const editor=region.locator('.pl-edit'),more=async item=>{await press('More');await region.getByRole('button',{name:new RegExp('^'+item)}).click();};await region.getByRole('button',{name:/, tags for /}).first().click();await press('Monitor',editor);await press('Trade target',editor);await editor.getByLabel('Private note').fill('=SUM(1) my words');await clean();await press('Done',editor);
   assert.equal(await editor.count(),0);assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),/^Monitor Trade target, tags for /,'focus returns to where it was opened');assert.match(await region.locator('.watch-ledger').innerText(),/=SUM\(1\) my words/);
   await more('New custom tag');await region.getByLabel('New tag').fill('monitor');await press('Add tag');assert.match(await region.locator('.pl-form-why').first().innerText(),/already a tag/);await region.getByLabel('New tag').fill('Bye cover');await press('Add tag');await region.getByRole('button',{name:/^Bye cover 0$/}).waitFor();
   await region.getByRole('button',{name:/^Monitor 1$/}).click();assert.equal((await names()).length,1);await region.getByRole('button',{name:/^All 3$/}).click();
   // the order: arrow keys, a number, and dragging
   await region.getByRole('button',{name:/^Move /}).nth(2).focus();await page.keyboard.press('ArrowUp');assert.deepEqual(await names(),[first[0],first[2],first[1]]);assert.match(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),/Priority 2/);assert.match(await region.locator('.pl-watch > [role=status]').first().textContent(),/priority 2 of 3/);
   await region.getByRole('button',{name:/^Move /}).nth(0).click();await editor.getByLabel('Priority').fill('9');await press('Set',editor);assert.match(await editor.innerText(),/from 1 to 3/);await editor.getByLabel('Priority').fill('3');await press('Set',editor);assert.deepEqual(await names(),[first[2],first[1],first[0]]);
   if(width>1000){await region.locator('.pl-handle').nth(2).dragTo(region.locator('.watch-ledger tbody tr').nth(0));assert.deepEqual(await names(),[first[0],first[2],first[1]]);}else{await region.locator('.pl-handle').nth(2).click();await editor.getByLabel('Priority').fill('1');await press('Set',editor);}
   const order=await names();await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.deepEqual(await names(),order,'kept in this browser');
   // taken off and put back, with everything about him
   await region.getByRole('button',{name:/, tags for /}).first().click();await press('Take off the list',editor);assert.equal((await names()).length,2);await press('Undo');assert.deepEqual(await names(),order);assert.match(await region.locator('.watch-ledger').innerText(),/my words/);
   // both files, then the JSON back in with a clash, a row that isn’t a player and a formula
   const file=async kind=>{await press('More');const wait=page.waitForEvent('download');await region.getByRole('button',{name:new RegExp('^'+kind)}).click();const d=await wait;assert.equal(d.suggestedFilename(),'ups-watchlist-v1.'+kind.toLowerCase());const s=await d.createReadStream();let t='';for await(const c of s)t+=c;return t;};
   assert.match(await file('CSV'),/'=SUM\(1\) my words/);const json=JSON.parse(await file('JSON'));assert.deepEqual(json.players.map(p=>p.priority),[1,2,3]);assert.doesNotMatch(JSON.stringify(json),/franchise|0008/);
   const bring=async(text,name='ups-watchlist-v1.json')=>{await region.locator('input[type=file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});await box.first().waitFor();};
   const was=await kept();await bring('not a list','x.json');assert.match(await box.innerText(),/can’t be imported[\s\S]*Nothing on your list was changed/);await press('Close',box);
   json.players[0].note='Another note';json.players.push({id:'99999',priority:4,tags:[],note:''});await bring(JSON.stringify(json));assert.match(await box.innerText(),/4 records[\s\S]*Conflict\s+1[\s\S]*Row 4: player ID 99999 isn’t in MFL’s player list/);await clean();await press('Cancel',box);assert.deepEqual(await kept(),was,'nothing changes until it is confirmed');
   await bring(JSON.stringify(json));await box.getByLabel('Keep both').check();await press('Import 3 records',box);await box.waitFor({state:'detached'});assert.match(Object.values(await kept()).join(),/my words\\nAnother note/);
   // replacing asks again, and so does deleting it all
   json.players=json.players.slice(1,2);await bring(JSON.stringify(json));await box.getByRole('radio',{name:/^Replace my list/}).check();await press('Import 1 record',box);const ask=page.getByRole('dialog',{name:'Replace your watchlist?'});await ask.waitFor();assert.equal((await names()).length,3);await press('Replace my list',ask);await box.first().waitFor({state:'detached'});assert.equal((await names()).length,1);
   await more('Where the list is kept');await clean();await press('Delete all watchlist data in this browser',box);await press('Delete it all',page.getByRole('dialog',{name:/^Delete all/}));await region.getByText('No players saved yet.').waitFor();await page.waitForTimeout(100);assert.deepEqual(await kept(),{});assert.equal(await box.count(),0);
   await page.locator('.utoast').first().waitFor({state:'attached'}).catch(()=>{});await done();
  }
  // signed in, with another team on screen: their own list is untouched, and no star works
  const {page,to}=await connectedMarket(browser,{theme:'light',width:1440}),see=id=>page.evaluate(async t=>(await import('/js/core/app_state.js')).setFranchise(t),id),region=page.locator('#players-region');
  await to('players/browse');await region.locator('.research-star').first().click();const saved=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).filter(([k])=>/watchlist/.test(k))));assert.match(saved,/watchlist\.0008/);
  await see(OTHER);await page.waitForTimeout(150);assert.ok(await region.locator('.research-star').first().isDisabled());assert.equal(await region.locator('.research-star[aria-pressed=true]').count(),0);
  await to('players/watchlist');assert.match(await region.innerText(),/Watchlists are private to each owner\. Not shown while acting as another franchise\.[\s\S]*stays with .+, unchanged/);assert.equal(await region.locator('.watch-ledger').count(),0);assert.deepEqual(await runAxe(page,tools.axeSource),[]);
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).filter(([k])=>/watchlist/.test(k)))),saved);await see('0008');await region.locator('.watch-ledger').waitFor();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('Player research on a phone and a desktop: injuries read without sliding, and stars, picks and counts stay right across the pages',{skip:!tools},async()=>{
 const s=sampleData();s.injuries.rows.push({playerId:'5',status:'IR',detail:'Achilles',expectedReturn:'Feb 15, 2027'},{playerId:'9',status:'Doubtful',detail:'Ankle',expectedReturn:'Dec 12, 2026'});
 const server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch();
  await Promise.all([['dark',375],['light',320],['hc',375],['dark',820],['light',1440]].map(async([theme,width])=>{
   const {page,done}=await open(browser,base,'players/injuries',{theme,width}),region=page.locator('#players-region'),clean=async()=>assert.deepEqual(await runAxe(page,tools.axeSource),[]),rows=region.locator('.injury-ledger tbody tr');
   // his designation, what is hurt and when he is expected are inside the screen in every row, and none lies over another
   assert.equal(await rows.count(),4);const boxes=await rows.evaluateAll(l=>l.map(tr=>['name','status','detail','return','franchiseId'].map(k=>{const n=tr.querySelector('[data-column="'+k+'"]'),walk=document.createTreeWalker(n,4),all=[];while(walk.nextNode()){if(walk.currentNode.parentElement.closest('.sr-only'))continue;const g=document.createRange();g.selectNodeContents(walk.currentNode);all.push(g.getBoundingClientRect());}return {k,left:Math.min(...all.map(r=>r.left)),right:Math.max(...all.map(r=>r.right)),top:Math.min(...all.map(r=>r.top)),bottom:Math.max(...all.map(r=>r.bottom)),seen:all.some(r=>r.width>0)};})));
   for(const row of boxes)for(const a of row){assert.ok(a.seen&&a.left>=0&&a.right<=width+1,JSON.stringify(a));for(const b of row)if(a.k<b.k)assert.ok(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1,width+' '+a.k+' lies over '+b.k);}
   assert.equal(await region.locator('.dt-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true,'no sliding');
   const said=await region.innerText();assert.match(said,/Date passed/);assert.match(said,/Season end\s+MFL estimate/);assert.match(said,/No date given|MFL gives no injury|—/);assert.equal((said.match(/confirmed/g)??[]).length,1,'the caution is said once, not in every row');assert.doesNotMatch(said,/healthy(?![\s\S]*How to read)/i);await clean();
   await region.getByRole('button',{name:/^IR 1$/}).click();assert.equal(await rows.count(),1);await region.getByRole('button',{name:/^All 4$/}).click();
   // starred here, open in the profile, taken into Compare there: the row, the tabs and the Watchlist all know
   const tabs=page.locator('.kit-tabs'),count=name=>tabs.getByRole('link',{name,exact:true}).getAttribute('data-count'),quick=page.locator('.pp-panel'),star=rows.first().locator('[data-star]'),who=await rows.first().locator('.fo-player').innerText();
   await star.click();assert.equal(await count('Watchlist'),'1');await rows.first().locator('.fo-player').click();await quick.waitFor();const own=quick.getByRole('button',{name:'Watch: '+who,exact:true});assert.equal(await own.getAttribute('aria-pressed'),'true');
   await quick.getByRole('button',{name:'Compare: '+who,exact:true}).click();assert.equal(await count('Compare'),'1');await own.click();assert.equal(await star.getAttribute('aria-pressed'),'false','the row behind it follows');assert.equal(await count('Watchlist'),null);await quick.getByRole('button',{name:'Watch: '+who,exact:true}).click();
   await page.keyboard.press('Escape');assert.match(await region.locator('.research-tray').innerText(),/Compare \(1 of 4\)/);await clean();
   await tabs.getByRole('link',{name:'Watchlist',exact:true}).click();await region.locator('.watch-ledger').waitFor();const first=region.locator('.watch-ledger tbody tr').first();assert.equal(await first.locator('.fo-player').innerText(),who);const from=await first.evaluate(n=>Math.round(n.getBoundingClientRect().top+scrollY));assert.ok(from<450,`${width}: his row starts at ${from}, in the top half of the screen`);assert.equal(await region.locator('.dt-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
   // added by name, taken off by his star, and put back
   await region.getByLabel('Add a player').fill('Sample C Player 2');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');assert.equal(await region.locator('.watch-ledger tbody tr').count(),2);assert.equal(await count('Watchlist'),'2');await region.getByRole('button',{name:/^Take Sample C Player 2 off/}).click();assert.equal(await count('Watchlist'),'1');await region.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await count('Watchlist'),'2');await clean();
   await tabs.getByRole('link',{name:'Compare',exact:true}).click();await region.locator('.pp-cmp').waitFor();await region.getByRole('group',{name:'From your watchlist'}).getByRole('button',{name:'+ Sample C Player 2'}).click();assert.equal(await region.locator('.pp-cmp thead th').count(),2);await done();
  }));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

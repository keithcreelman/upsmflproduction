// Dedicated local-only UI regression; synthetic rows only. Never downloads a league snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {seasonReplay} from '../../src/data/sim_league.js';
import {franchiseById} from '../../src/data/sim_franchises.js';
import {PAST_SEASONS} from '../../src/data/past_seasons.js';

const tools=loadTools();
const SIX=[['0001','0003'],['0002','0004'],['0005','0006'],['0007','0008'],['0009','0010'],['0011','0012']];
function sampleSnapshot(){
  const snapshot={season:2026,throughWeek:14,snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),sourceCommitUtc:'2026-12-20T15:11:12Z',
    rows:seasonReplay().rows.map(r=>({franchiseId:r.id,wins:r.w,losses:r.l,ties:r.t,pointsFor:r.pf,pointsAgainst:r.avgOpp})),
    matchups:seasonReplay().games.map(g=>({week:g.week,franchiseA:g.a,franchiseB:g.b,pointsA:g.x,pointsB:g.y,resultA:g.x>g.y?'W':g.x<g.y?'L':'T',resultB:g.y>g.x?'W':g.y<g.x?'L':'T'})),
    rosters:{season:2026,week:15,snapshotDate:'2026-12-20',rosterCommit:'f'.repeat(40),assetsCommit:'e'.repeat(40),assetsAt:'2026-12-20T15:26:28Z',rows:seasonReplay().rows.flatMap((r,i)=>['ROSTER','INJURED_RESERVE','TAXI_SQUAD'].map((status,j)=>({franchiseId:r.id,playerId:String(i*3+j+1),name:'Sample Player '+i+' '+j,position:'QB',nflTeam:'NEP',rosterStatus:status})))}};
  snapshot.playerScores={season:2026,throughWeek:14,snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),uniquePlayerWeeks:5010,teamWeeks:168,rows:snapshot.rosters.rows.map((p,i)=>({playerId:p.playerId,weeks:[i,0,...Array(12).fill(null)],scoredWeeks:2,points:i,ppg:i/2}))};
  snapshot.playerScores.lineups=Array.from({length:14},(_,i)=>snapshot.rows.map(r=>{
    const week=i+1,g=snapshot.matchups.find(g=>g.week===week&&(g.franchiseA===r.franchiseId||g.franchiseB===r.franchiseId));
    const points=g.franchiseA===r.franchiseId?g.pointsA:g.pointsB;
    const own=snapshot.rosters.rows.filter(p=>p.franchiseId===r.franchiseId);
    return {week,franchiseId:r.franchiseId,points,players:[{playerId:own[0].playerId,points,status:'starter'},{playerId:'99999',points:null,status:'nonstarter'}]};
  })).flat();
  snapshot.market={snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),throughWeek:14,identified:1,
    rows:Array.from({length:60},(_,i)=>({playerId:String(1000+i),name:i===0?'Sample Free Agent':null,position:i===0?'QB':null,nameSource:i===0?'Historical rookie draft':null,locked:i===0,scoredWeeks:i===0?1:0,ppg:i===0?7:null,recentWeeks:i===0?1:0,recentPPG:i===0?7:null}))};
  snapshot.draft={snapshotDate:'2026-12-20',assetsCommit:'f'.repeat(40),sourceCommit:'f'.repeat(40),inventoryAt:'2026-12-20T15:26:28Z',olderAt:'2026-04-20T21:10:07Z',historyAt:'2026-06-02T13:19:44Z',verifiedSelections:72,olderMismatches:34,
    inventory:snapshot.rows.flatMap(r=>Array.from({length:5},(_,i)=>({year:2027,round:i+1,originalFranchiseId:r.franchiseId,holderFranchiseId:r.franchiseId,olderRecordDiffers:false}))),
    history:[2026,2025].flatMap(year=>Array.from({length:72},(_,i)=>({year,round:Math.floor(i/12)+1,slot:i%12+1,franchiseId:snapshot.rows[i%12].franchiseId,teamName:year===2025&&i%12===1?'An Earlier Team':franchiseById(snapshot.rows[i%12].franchiseId).name,todaysTeamId:year===2025&&i%12===1?null:snapshot.rows[i%12].franchiseId,playerId:String(i+1),name:'Sample Draftee '+i,position:'QB'})))};
  snapshot.contracts={season:2026,snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),irPercent:50,
    rows:snapshot.rosters.rows.map(p=>({...p,currentSalary:5000,remainingYears:1,term:1,contractStatus:'Vet-WW',tcv:5000,aavSegments:[5000],recordedGuarantee:null,salarySchedule:[5000,null,null],endSeason:2026})),
    summaries:snapshot.rows.map(r=>({franchiseId:r.franchiseId,capSetting:300000,reportedSalary:12000,reportedDifference:288000,operativeRoom:null,gross:[15000,0,0],subtotals:['ROSTER','INJURED_RESERVE','TAXI_SQUAD'].map(status=>({status,amounts:[5000,0,0]}))}))};
  const ids=snapshot.rows.map(r=>r.franchiseId);
  snapshot.seeds={throughWeek:14,pairingWeeksChecked:2,rows:[...ids].reverse().map((franchiseId,i)=>({franchiseId,seed:i<6?String(i+1):'H'+(i-5),order:i+1,allPlayWins:154-i,allPlayLosses:i,allPlayTies:0}))};
  snapshot.postseason={currentWeek:16,completed:[{week:15,franchiseA:'0001',franchiseB:'0002',pointsA:101.5,pointsB:99.5,resultA:'W',resultB:'L'},{week:15,franchiseA:'0003',franchiseB:'0004',pointsA:88,pointsB:90,resultA:'L',resultB:'W'}],
    upcoming:SIX.map(([franchiseA,franchiseB])=>({week:16,franchiseA,franchiseB}))};
  const playerOf=id=>snapshot.rosters.rows.find(p=>p.franchiseId===id).playerId;
  snapshot.injuries={snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),rows:[{playerId:playerOf('0001'),status:'Questionable',detail:'Knee',expectedReturn:'Dec 27, 2026'},{playerId:playerOf('0008'),status:'IR',detail:null,expectedReturn:null}]};
  const row=(season,key,basis,start=null,end=null,time=null)=>({season,key,basis,start,end,time});
  snapshot.calendar={snapshotDate:'2026-12-20',rows:[row(2026,'expiredRookieAuction','recorded','2026-05-25','2026-05-29'),row(2026,'tradeDeadline','set','2026-11-25',null,'20:00'),row(2026,'playoffs2','set','2026-12-24'),row(2027,'rookieDraft','rule','2027-05-30'),row(2027,'freeAgentAuction','unset')]};
  const issue=(week,rest={})=>({id:'2026-wk'+String(week).padStart(2,'0')+'-ups-center',kind:'weekly',week,playoffPreviewWeek:null,franchiseId:null,publishedOn:'2026-12-15',updatedOn:null,readMinutes:20,sections:['The Big Story','Elias'],sectionsWithheld:0,...rest});
  snapshot.center={snapshotDate:'2026-12-20',issues:[issue(14,{playoffPreviewWeek:15}),issue(12,{sections:['Heat Check'],sectionsWithheld:1}),{...issue(1),id:'2026-season-forecast',kind:'forecast',week:null},{...issue(1),id:'2026-team-0001',kind:'team',week:null,franchiseId:'0001'},{...issue(1),id:'2026-team-0002',kind:'team',week:null,franchiseId:'0002'}]};
  const move=(at,kind,franchiseId,added,removed=[],rest={})=>({at,kind,franchiseId,partnerId:null,added,removed,amount:null,byCommissioner:false,...rest});
  snapshot.transactions={snapshotDate:'2026-12-20',sourceCommit:'f'.repeat(40),bidsNotListed:5,otherAuctionWins:2,otherAuctionFrom:'2026-07-15',otherAuctionTo:'2026-07-17',
    players:[{playerId:'1',name:'Sample Player With A Long Name',position:'QB'},{playerId:'2',name:'Sample Release',position:'XX'},{playerId:'3',name:null,position:null}],
    rows:[move(1797775200,'blindBid','0001',['p1'],['p2'],{amount:4000}),move(1795654686,'trade','0002',['p1','m6000'],['f2027-4-0002'],{partnerId:'0001'}),move(1794654686,'trade','0002',['p3'],[],{partnerId:'0003',byCommissioner:true}),
      ...Array.from({length:55},(_,i)=>move(1790000000-i*1000,'freeAgent','0004',['p2'])),move(1779700000,'commissioner','0001',['p1'],[],{byCommissioner:true}),move(1779663725,'draft','0003',['p3'],['d2026-1-04']),move(1779663000,'trade','0008',['p1'],['d2026-1-04'],{partnerId:'0003'})]};
  Object.assign(snapshot.draft.inventory.find(p=>p.originalFranchiseId==='0002'&&p.round===4),{holderFranchiseId:'0001'});
  return snapshot;
}
// Players, Market, Game Day and League have their own tests; pages_real.check.mjs opens every page in every theme.
test('Home and Front Office with league data: facts, filters, the shared profile and draft picks, all themes, no outside requests',{skip:!tools},async()=>{
  const server=createLocalPreview(sampleSnapshot(),{reviewZip:process.env.UPS_IDENTITY_REVIEW_ZIP||null});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await tools.pw.chromium.launch();
    await Promise.all(THEMES.map(async theme=>{
      const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],outside=[];page.setDefaultTimeout(8000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
      await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
      const clean=async()=>assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      // nobody can sign in to a dated copy, and signed out Home is the league's own page (board f08), so a team is chosen first
      await page.addInitScript(()=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify('0001')));
      await page.goto(base+'/#/home');
      await page.waitForFunction(()=>window.__upsReady===true);
      assert.match(await page.locator('main').innerText(),/Cap room 2026\s+\$288,000\s+confirmed/);await page.getByText('Exact cap figures').click();assert.match(await page.locator('#home-snapshot').innerText(),/Cap 2026\s+\$12,000 counted · \$288,000 room/);
      assert.ok(await page.getByText('Semifinals and 5th-place games · Week 16 begins · Thu, Dec 24, 2026',{exact:false}).first().isVisible());
      for(const name of ['UPS Center','Week 14 · Week 15 Playoff Preview'])assert.ok(await page.locator('#home-center').getByRole('heading',{name,exact:true}).isVisible(),name);   // the masthead and the headline are two headings now (board f08)
      assert.equal(await page.locator('#sim-scn').count(),0);
      await clean();
      // The recorded copy never starts the simulation's delayed alert check: look after its normal window, not only at startup.
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(async()=>(await import('/js/core/app_state.js')).state.alertsReady),false);
      await page.goto(base+'/#/front-office');
      const office=page.locator('.fo-real'),names=office.locator('.fo-contracts tbody .player-name button');
      await office.waitFor();
      assert.match(await page.locator('.fo-head').evaluate(e=>e.textContent),/\$288,000[\s\S]*Active roster\s*1 of 30[\s\S]*Injured reserve\s*1 of 15[\s\S]*Taxi squad\s*1 of 10/);
      await page.locator('[data-fk="fo-fig-0"]').click();   // a figure opens how it adds up
      assert.match(await page.locator('#fo-reconciliation').innerText(),/Active salaries\s+\$5,000[\s\S]*Injured reserve\s+\$2,500[\s\S]*Taxi squad\s+\$0[\s\S]*Adjustments and penalties\s+\$4,500\s+Not known here[\s\S]*Counted\s+\$12,000\s+At least \$0[\s\S]*Effective cap room\s+\$288,000\s+At most \$300,000[\s\S]*those columns hold only if it stays/);
      await page.locator('[data-fk="fo-fig-0"]').click();
      assert.equal(await names.count(),3);
      await clean();
      await names.first().click();
      assert.equal(await page.locator('.pp-dock').getByRole('tab',{selected:true}).innerText(),'Contract','Front Office opens the contract first');
      await page.keyboard.press('Escape');
      const section=async name=>{await page.getByRole('navigation',{name:'Front Office sections'}).getByRole('link',{name,exact:true}).click();await page.waitForFunction(n=>document.querySelector('#fo-panel-title')?.textContent===n,name);};
      await section('Decisions & Cap Plan');
      await office.locator('.pb .pb-way').first().click();{const card=page.locator('.dc-window .dc-card').first();await card.waitFor();for(const b of await page.locator('.dc-window').getByRole('button',{name:/^Execute/}).all())assert.ok(await b.isDisabled());assert.match(await page.locator('.dc-window').innerText(),/isn’t connected to the league/);await page.keyboard.press('Escape');}
      for(const b of await office.getByRole('button',{name:/^Execute/}).all())assert.ok(await b.isDisabled());
      for(const view of ['mym','extend','tags','restructure','rookie-options','cut','']){await office.locator('#pb-decide').selectOption(view);for(const b of await office.getByRole('button',{name:/^Execute/}).all())assert.ok(await b.isDisabled(),view);}
      await clean();
      await page.evaluate(()=>{location.hash='#/rookie-draft/all-picks';});await page.locator('.dr-board').waitFor();
      await page.getByText('What each franchise holds',{exact:true}).click();const held=page.getByRole('table',{name:/^What each franchise holds/});assert.equal(await held.locator('tbody tr').count(),12);{const all=await held.innerText();assert.equal(all.match(/Round \d, from /g).length,1,'one pick has a new holder');const rows=await held.locator('tbody tr').allInnerTexts(),of=(n)=>rows.find((t)=>t.includes(n+'\n\t'));assert.match(of('L.A. Looks'),/Round 4, from CBP/,'the traded one is with its new team');assert.doesNotMatch(of('CBP'),/Round 4/,'and gone from its old one');}
      await clean();
      await page.goBack();
      await page.waitForFunction(()=>document.querySelector('#fo-panel-title')?.textContent==='Decisions & Cap Plan');
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
      await page.close();
    }));
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

test('T2 observed views use separate league rows, preserve T1 sources elsewhere and remain loopback only',{skip:!tools},async()=>{
 const snapshot=sampleSnapshot();
 const rows=structuredClone(snapshot.rows),matchups=structuredClone(snapshot.matchups);
 rows[0].pointsFor+=500;
 const game=matchups.find(g=>g.week===14);game.pointsA+=500;
 const observedLeague={season:snapshot.season,throughWeek:snapshot.throughWeek,rows,matchups,observedFromUtc:'2026-12-21T17:33:00Z',observedAtUtc:'2026-12-21T17:33:03Z',sourceUpdatedUtc:null};
 const server=createLocalPreview(snapshot,{observedLeague});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await tools.pw.chromium.launch();
  for(const theme of THEMES){
   const page=await browser.newPage({viewport:{width:1280,height:900}}),outside=[],errors=[];page.setDefaultTimeout(8000);
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
   await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
   await page.goto(base+'/#/league');await page.waitForFunction(()=>window.__upsReady===true);
   const panel=page.locator('section[aria-labelledby="verified-standings-title"]');
   assert.ok(await panel.getByText(/observed from MFL.*source update time unknown/).isVisible());
   assert.equal(await panel.locator('tbody tr').count(),12);
   const pts=rows[0].pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:2});
   assert.equal(await panel.locator('tbody').getByText(pts,{exact:true}).count(),1);
   assert.deepEqual(await runAxe(page,tools.axeSource),[]);
   await page.getByRole('link',{name:'Scores & Schedule',exact:true}).click();
   const scores=page.locator('section[aria-labelledby="verified-scores-title"]');
   await scores.getByText(/observed from MFL.*source update time unknown/).waitFor();
   assert.ok(await scores.locator('tbody tr').filter({hasText:game.pointsA.toFixed(1)}).count()>0);
   assert.deepEqual(await runAxe(page,tools.axeSource),[]);
   await page.getByRole('link',{name:'Franchises',exact:true}).click();
   await page.waitForFunction(()=>location.hash==='#/league/franchises'&&!document.querySelector('section[aria-labelledby="verified-scores-title"]'));
   const roster=page.locator('#ups-main');
   assert.equal(await roster.getByText(/observed from MFL/).count(),0);
   await page.evaluate(async()=>(await import('/js/core/app_state.js')).setFranchise('0001'));await page.goto(base+'/#/home');await page.locator('#spotlight').waitFor();   // a team is chosen: signed out, Home has no team's spotlight
   const source=await page.evaluate(async()=> (await import('/js/data/standings_local.js')).LOCAL_STANDINGS);
   assert.equal(source.rows[0].pointsFor,snapshot.rows[0].pointsFor);assert.equal(source.observedLeague.rows[0].pointsFor,rows[0].pointsFor);
   assert.equal(await page.locator('#spotlight').getByText(/observed from MFL/).count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

test('A published UPS Center issue opens in the app, at desktop and phone width, all themes',{skip:!tools},async()=>{
  const issue=(week,body)=>({id:'2026-wk'+week+'-ups-center',headline:null,kicker:'After Week '+week,desk:'At the desk: Stuart',dek:'Sample Owner wins it',facts:[],sections:[{title:'The Sample Owner Slide',note:'updated',body},{title:'Second part',note:null,body:[['p',0,'<b>Not markup</b>']]}],left:{links:2,pictures:1,notes:1}});
  const preview=(id,headline)=>({...issue(14,[['p',0,'Sample Owner stood still.'],['blockquote','quote',['p',0,'Torn apart.'],['p','cap','— Sample Owner']],['h4',0,'Moves'],['div','stack',['table',0,['thead',0,['tr',0,['th',0,'Date'],['th',0,'Move'],['th',0,'Detail'],['th',0,'Grade']]],['tbody',0,['tr',0,['td',0,'2026-05-24'],['td',0,'Trade'],['td','long','A long description of the sample trade, both sides of it'],['td',0]]]]]]),id,headline,kicker:'Sample preview',desk:null,facts:[['Power rank','11th of 12'],['Cap room','$5,000']],left:{links:0,pictures:0,notes:1}});
  const body=[['div','line',['div','who','Stuart'],['p',0,'Sample Owner scored ',['b',0,'10.0'],'.']],['h4',0,'Bars'],['div','bar',['graph',[[0,41.1,'down']],[60]]],['div','strip',...Array.from({length:12},()=>['span','cell','35.2'])],
    ['table',0,['thead',0,['tr',0,['th',0,' '],['th','num','Points']]],['tbody',0,['tr',0,['th','rowhead',['crest','0003'],'Sample Owner'],['td','num','10.0']]]],['table',0,['tbody',0,['tr',0,['td','long','Second table in the section'],['td','num','1']]]]];
  const server=createLocalPreview(sampleSnapshot(),{articles:{snapshotDate:'2026-12-20',issues:[issue(14,body),issue(12,body),preview('2026-season-forecast','Sample Owner Asked for a Forecast'),preview('2026-team-0001','Sample Owner Stood Still All Summer and Then Bought a Quarterback'),preview('2026-team-0002','Sample Owner Waited')]}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;let browser;
  try{
    browser=await tools.pw.chromium.launch();
    for(const theme of THEMES)for(const width of [1440,375,320]){
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];page.setDefaultTimeout(8000);
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('.rd-cell')].some(c=>c.scrollWidth>c.clientWidth+1));
      await page.goto(base+'/#/home');await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      assert.ok(await page.getByRole('link',{name:'Read the issue'}).isVisible());
      assert.match(await page.locator('body').innerText(),/The Sample Owner Slide/,'Home tells what is in the issue; signed out it names nobody (tests/center_live.check.mjs)');
      await page.getByRole('link',{name:'Read the issue'}).click();await page.locator('.rd').waitFor();
      assert.ok(await page.getByRole('heading',{name:'UPS Center: Week 14 · Week 15 Playoff Preview'}).isVisible());
      assert.ok(await page.getByText('<b>Not markup</b>',{exact:true}).isVisible());
      assert.ok(await page.getByText('Not included here: 2 outside links, 1 picture and the notes on sources and method.',{exact:false}).isVisible());
      assert.equal(await page.locator('.rd-graph line').count(),2);assert.equal(await page.locator('.rd-table th .u-ident').count(),1);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('button',{name:'Second part'}).click();
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Second part');assert.ok(page.url().endsWith('/week-14'));
      await page.getByRole('link',{name:'Earlier: Week 12'}).first().click();await page.waitForURL(/week-12$/);
      await page.getByText('After Week 12',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>scrollY),0,'a new issue starts at the top');
      await page.goBack();await page.getByText('After Week 14',{exact:true}).waitFor();
      await page.goto(base+'/#/ups-center/archive');await page.getByRole('link',{name:'Read Week 12'}).waitFor();assert.equal(await wide(),false);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.goto(base+'/#/ups-center/previews');const story=page.getByRole('link',{name:'Sample Owner Stood Still All Summer and Then Bought a Quarterback'});await story.waitFor();
      assert.equal(await wide(),false);assert.ok(await story.evaluate(e=>e.getBoundingClientRect().right<=document.documentElement.clientWidth&&e.scrollWidth<=e.clientWidth),'the story title is not cut off');
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);await story.click();await page.waitForURL(/team-1$/);await page.locator('.rd-facts').waitFor();
      assert.ok(await page.getByText('11th of 12',{exact:true}).isVisible());assert.ok(await page.getByText('Rosters, ranks and odds are from the day this was published, not today.',{exact:true}).isVisible());
      assert.equal(await page.locator('.rd-stack thead').isVisible(),width===1440);assert.equal(await page.locator('.rd-stack td').first().getAttribute('data-label'),'Date');
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('link',{name:'Previous: Season forecast'}).first().click();await page.waitForURL(/forecast$/);await page.getByRole('heading',{name:'Sample Owner Asked for a Forecast'}).waitFor();
      assert.equal(await page.getByRole('link',{name:/^Previous/}).count(),0);
      await page.goto(base+'/#/ups-center/team-9');await page.getByRole('link',{name:'Read the issue'}).waitFor();
      await page.goto(base+'/#/ups-center/week-3');await page.getByRole('link',{name:'Read the issue'}).waitFor();
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
    }
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

test('Calendar and UPS Center show recorded dates and issues, at desktop and phone width, all themes',{skip:!tools},async()=>{
  const server=createLocalPreview(sampleSnapshot());
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;let browser;
  try{
    browser=await tools.pw.chromium.launch();
    for(const theme of THEMES)for(const width of [1440,375]){
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];page.setDefaultTimeout(8000);
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      const go=async route=>{await page.goto(base+'/#/'+route);await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);};
      // True when the page scrolls sideways or any table text runs past its own cell into the next one.
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('table.dt-text')].some(t=>t.getBoundingClientRect().right>document.documentElement.clientWidth)||[...document.querySelectorAll('table.dt th, table.dt td')].some(c=>{const r=document.createRange();r.selectNodeContents(c);return r.getBoundingClientRect().right>c.getBoundingClientRect().right+1;}));
      await go('calendar');
      const text=(await page.locator('#ups-main').innerText()).replace(/\s+/g,' ');
      assert.match(text,/Coming up Mon, Dec 21, 2026 Week 15 ends Official Last NFL kickoff 8:15 PM ET, from MFL’s NFL schedule Thu, Dec 24, 2026 Semifinals and 5th-place games \(Week 16\) Official/);
      assert.match(text,/Sun, May 30, 2027 Rookie Draft Provisional By league rule; the commissioner hasn’t confirmed it/);
      assert.match(text,/Not set 2027 Free Agent Auction Not configured/);
      await page.getByText('Already happened this season').click();
      assert.ok(await page.getByText('Wed, Nov 25, 2026 · 8:00 PM ET',{exact:false}).first().isVisible());
      assert.equal(await page.getByText('No verified event dates',{exact:false}).count(),0);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await go('ups-center');
      assert.ok(await page.getByRole('heading',{name:'UPS Center: Week 14 · Week 15 Playoff Preview'}).isVisible());
      assert.equal(await page.getByText('Sample editorial',{exact:false}).count(),0);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('link',{name:'Archive',exact:true}).click();await page.getByText('No published issue for Week 13.',{exact:true}).waitFor();
      assert.ok(await page.getByText('No published issue for Week 13.',{exact:true}).isVisible());
      await page.getByRole('button',{name:'Show sections for Week 12'}).click();
      assert.equal(await page.getByRole('button',{name:'Show sections for Week 12'}).getAttribute('aria-pressed'),'true');
      assert.ok(await page.getByText(/^1 more (?:section|in the issue)/).isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('link',{name:'UPS Wire coverage',exact:true}).click();await page.getByRole('table',{name:'Published preseason previews'}).waitFor();
      assert.equal(await wide(),false);assert.ok(await page.getByRole('table',{name:'Published preseason previews'}).locator('.fname').first().isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
    }
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

test('League transactions: real moves, filters, both sides of a trade and traded picks, at desktop and phone width, all themes',{skip:!tools},async()=>{
  const server=createLocalPreview(sampleSnapshot());
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;let browser;
  try{
    browser=await tools.pw.chromium.launch();
    const run=async(theme,width)=>{
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];page.setDefaultTimeout(8000);
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
      await page.goto(base+'/#/league');await page.waitForFunction(()=>window.__upsReady===true);
      const clean=async()=>{assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('.dt-scroll')].some(e=>e.scrollWidth>e.clientWidth)),false);};
      const pick=(id,v)=>page.locator('#'+id).selectOption(v),count=page.locator('.mv-shown [role=status]'),moves=page.locator('.mv-t tbody tr'),rows=page.locator('.tx-table tbody tr'),only=async label=>{await page.locator('#fo-activity-type').click();while(await page.locator('.mv-types input:checked').count())await page.locator('.mv-types input:checked').first().click();if(label)await page.locator('.mv-types label').filter({hasText:label}).click();await page.locator('#fo-activity-type').click();};
      await page.getByRole('link',{name:'Transactions',exact:true}).click();
      await page.getByRole('heading',{name:'2026 moves',exact:true}).waitFor();
      assert.equal(await page.getByText('Sample league',{exact:false}).count(),0);
      // the commissioner entry is counted apart, never mixed in silently
      const said=await count.innerText();assert.match(said,/^\d+ entries, newest first$/);assert.equal(await moves.count(),50);await page.getByText('1 league office entry left out').waitFor();await clean();
      await page.getByRole('button',{name:/^Show \d+ more$/}).click();assert.equal(await moves.count(),parseInt(said,10));
      await only('League office');assert.equal(await moves.count(),1);
      await only('Trades');assert.equal(await moves.count(),3);
      assert.match(await moves.nth(1).innerText(),/nothing recorded/);assert.ok(await moves.nth(1).getByText('Entered by the commissioner',{exact:true}).isVisible());
      await pick('fo-activity-team','0001');assert.equal(await moves.count(),1);
      // Read from the other side: this franchise sent the player and the salary, and received the pick.
      assert.match((await moves.first().innerText()).replace(/\s+/g,' '),/With .* Got 2027 Round 4 pick \(.*\) Sent Sample Player 0 0, \$6,000 in traded salary/);await clean();
      await moves.first().getByRole('button',{name:/^Details/}).click();const box=page.locator('.udlg');await box.waitFor();assert.match(await box.innerText(),/\$6,000 in traded salary[\s\S]*An ordinary part of a trade, not a penalty/);await clean();await page.keyboard.press('Escape');await box.waitFor({state:'detached'});
      // The same team by its owner this season: the same list, read from the same side.
      const byTeam=await moves.first().innerText(),owner=await page.locator('#fo-activity-team optgroup option').evaluateAll(list=>list.map(o=>[o.value,o.textContent]));assert.equal(owner.length,12);
      const mine='o:'+PAST_SEASONS.owners.find(o=>o.now==='0001').id;assert.ok(owner.some(([id])=>id===mine));
      await pick('fo-activity-team',mine);assert.equal(await moves.count(),1);assert.equal(await moves.first().innerText(),byTeam);await clean();
      await pick('fo-activity-team','');await only('');if(width<700)await page.getByRole('button',{name:'More filters'}).click();await page.locator('#fo-activity-search').fill('sample player 0 0');const found=await moves.allInnerTexts();assert.ok(found.length>1&&found.every(t=>/Sample Player 0 0/.test(t)));
      await page.locator('#fo-activity-search').fill('nobody at all');assert.equal(await count.innerText(),'No entries match these filters');
      await page.getByRole('button',{name:'Traded picks',exact:true}).click();
      assert.equal(await rows.count(),1);assert.match(await rows.first().innerText(),/Round 4/);await clean();
      await pick('verified-pick-year','2026');assert.match(await rows.first().innerText(),/Pick 1\.04/);assert.match(await rows.first().innerText(),/Not recorded/);await clean();
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
    };
    await Promise.all(THEMES.flatMap(theme=>[1440,375,320].map(w=>run(theme,w))));
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

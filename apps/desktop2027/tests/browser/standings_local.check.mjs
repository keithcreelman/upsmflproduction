// Dedicated local-only UI regression; synthetic rows only. Never downloads a league snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {seasonReplay} from '../../src/data/sim_league.js';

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
    history:[2026,2025].flatMap(year=>Array.from({length:72},(_,i)=>({year,round:Math.floor(i/12)+1,slot:i%12+1,franchiseId:snapshot.rows[i%12].franchiseId,playerId:String(i+1),name:'Sample Draftee '+i,position:'QB'})))};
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
test('Local standings, scores, rosters and player research: verified views, all themes, sorting and no outside requests',{skip:!tools},async()=>{
  const snapshot=sampleSnapshot();
  const server=createLocalPreview(snapshot,{reviewZip:process.env.UPS_IDENTITY_REVIEW_ZIP||null});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await tools.pw.chromium.launch();
    for(const theme of THEMES){
      const page=await browser.newPage({viewport:{width:1280,height:900}});
      const errors=[],outside=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
      await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
      await page.goto(base+'/#/league');
      await page.waitForFunction(()=>window.__upsReady===true);
      // The snapshot must not start the simulation's delayed alert check.
      // Observe the state after its normal 350ms settlement window, not just at startup.
      const panel=page.locator('[data-tier="verified"]');
      assert.equal(await panel.locator('tbody tr').count(),12);
      assert.deepEqual(await panel.locator('tbody tr td:first-child').allInnerTexts(),['1','2','3','4','5','6','H1','H2','H3','H4','H5','H6']);
      assert.ok(await page.locator('.utier').evaluate(el=>el.innerText.length)<170,'the test banner stays one short line');
      assert.ok(await panel.getByRole('heading',{name:'Overall standings · Verified read-only'}).isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await panel.getByRole('button',{name:'Points scored · season total'}).click();
      assert.equal(await panel.locator('th[data-column="pointsFor"]').getAttribute('aria-sort'),'descending');
      await page.getByRole('button',{name:'Divisions',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.getByRole('button',{name:'Overall',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),12);
      await page.getByRole('button',{name:'Scores & Schedule',exact:true}).click();
      assert.ok(await panel.getByRole('heading',{name:'Scores & Schedule · Verified read-only'}).isVisible());
      const select=panel.getByRole('combobox',{name:'Week'});
      assert.equal(await select.locator('option').count(),16);
      assert.equal(await panel.locator('tbody tr').count(),snapshot.matchups.filter(g=>g.week===14).length);
      await select.selectOption('16');
      assert.equal(await panel.locator('tbody tr').count(),6);
      assert.equal(await panel.locator('tbody').getByText('Tie').count(),0,'an unplayed game is never a tie');
      assert.equal(await panel.locator('tbody').getByText('Not played').count(),24);
      await select.selectOption('15');
      assert.equal(await panel.locator('tbody tr').count(),2);
      await select.selectOption('1');
      assert.equal(await panel.locator('tbody tr').count(),snapshot.matchups.filter(g=>g.week===1).length);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Franchises',exact:true}).click();
      assert.ok(await panel.getByRole('heading',{name:'Franchise rosters · Verified read-only'}).isVisible());
      assert.equal(await panel.locator('tbody tr').count(),3);
      const franchise=panel.getByRole('combobox',{name:'Franchise'});
      assert.equal(await franchise.locator('option').count(),12);
      await franchise.selectOption('0008');
      assert.equal(await panel.locator('tbody tr').count(),3);
      await panel.getByRole('combobox',{name:'Roster status'}).selectOption('TAXI_SQUAD');
      assert.equal(await panel.locator('tbody tr').count(),1);
      // A deferred global render used to reset both controls to their defaults.
      // Keep this assertion after the alert timer window to catch that regression.
      await page.waitForTimeout(450);
      assert.equal(await panel.getByRole('combobox',{name:'Franchise'}).inputValue(),'0008');
      assert.equal(await panel.getByRole('combobox',{name:'Roster status'}).inputValue(),'TAXI_SQUAD');
      assert.equal(await panel.locator('tbody tr').count(),1);
      assert.equal(await page.evaluate(async()=> (await import('/js/core/app_state.js')).state.alertsReady),false,'snapshot never runs simulated alert startup');
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Compare teams',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/players');
      await panel.getByRole('heading',{name:'Player research · Verified read-only'}).waitFor();
      assert.ok(await panel.getByRole('heading',{name:'Player research · Verified read-only'}).isVisible());
      assert.equal(await panel.locator('tbody tr').count(),36);
      await panel.getByRole('combobox',{name:'UPS franchise'}).selectOption('0008');
      assert.equal(await panel.locator('tbody tr').count(),3);
      await panel.getByRole('searchbox',{name:'Player search'}).fill('No such player');
      assert.equal(await panel.locator('tbody tr').count(),0);
      await panel.getByRole('searchbox',{name:'Player search'}).fill('');
      assert.equal(await panel.locator('tbody tr').count(),3);
      await panel.locator('tbody tr button').first().click();
      assert.equal(await page.getByRole('dialog').locator('tbody tr').count(),14);
      await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).last().click();
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Injuries',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),1);
      await panel.getByRole('combobox',{name:'UPS franchise'}).selectOption('all');
      assert.equal(await panel.locator('tbody tr').count(),2);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Watchlist',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/statistics');
      await panel.getByRole('heading',{name:'Player research · Verified read-only'}).waitFor();
      assert.ok(await panel.getByRole('heading',{name:'Player research · Verified read-only'}).isVisible());
      assert.ok(await panel.getByRole('columnheader',{name:'xFP PPG'}).isVisible());
      await page.getByRole('button',{name:'Methods',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/front-office');
      await panel.getByRole('heading',{name:'Roster & Contracts · Verified read-only'}).waitFor();
      assert.equal(await panel.locator('tbody tr').count(),3);
      await panel.getByRole('combobox',{name:'Roster status'}).selectOption('TAXI_SQUAD');
      assert.equal(await panel.locator('tbody tr').count(),1);
      await panel.locator('tbody tr button').first().click();
      assert.ok(await page.getByRole('dialog').getByText('Recorded total contract value').isVisible());
      await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).last().click();
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Cap Plan',exact:true}).click();
      assert.ok(await panel.getByText('Operative cap room').isVisible());
      assert.ok(await panel.getByText('Not verified',{exact:true}).isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Contract Actions',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/game-day');
      await panel.getByRole('heading',{name:'My Matchups · Verified read-only'}).waitFor();
      assert.equal(await panel.getByRole('combobox',{name:'Week'}).locator('option').count(),14);
      await panel.getByRole('combobox',{name:'Week'}).selectOption('2');
      assert.ok(await panel.getByRole('combobox',{name:'Compare lineups against'}).locator('option').count()>=1);
      assert.ok(await panel.getByText('Not recorded',{exact:true}).first().isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Scoreboard',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),12);
      await page.getByRole('button',{name:'Lineup',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),2);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Lineup rehearsal',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/market');
      await panel.getByRole('heading',{name:'Free agents · Verified read-only'}).waitFor();
      assert.equal(await panel.locator('tbody tr').count(),50);
      assert.equal(await page.locator('.market-summary').isVisible(),false);
      await panel.getByRole('button',{name:'Next page'}).click();
      assert.equal(await panel.locator('tbody tr').count(),10);
      await panel.getByRole('combobox',{name:'Player scope'}).selectOption('locked');
      assert.equal(await panel.locator('tbody tr').count(),1);
      assert.ok(await panel.getByText('Sample Free Agent',{exact:true}).isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await panel.getByRole('searchbox',{name:'Search player or MFL ID'}).fill('1000');
      assert.equal(await panel.locator('tbody tr').count(),1);
      await page.getByRole('button',{name:'Acquisition rehearsal',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/front-office');
      await page.getByRole('button',{name:'Draft Picks',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),6); // its own five and the one it received in the sample trade
      await panel.getByRole('combobox',{name:'Recorded holder'}).selectOption('all');
      assert.equal(await panel.locator('tbody tr').count(),60);
      await panel.getByRole('combobox',{name:'Round',exact:true}).selectOption('1');
      assert.equal(await panel.locator('tbody tr').count(),12);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.goto(base+'/#/rookie-draft');
      await page.getByRole('button',{name:'Prepare',exact:true}).click();
      await page.getByRole('button',{name:'My picks',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),6);
      await page.getByRole('button',{name:'Results',exact:true}).click();
      assert.equal(await panel.locator('tbody tr').count(),72);
      await page.getByRole('button',{name:'History',exact:true}).click();
      await panel.getByRole('combobox',{name:'Draft season'}).selectOption('2026');
      assert.equal(await panel.locator('tbody tr').count(),72);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      await page.getByRole('button',{name:'Mock results',exact:true}).click();
      assert.equal(await panel.count(),0);
      await page.goto(base+'/#/home');
      await page.getByRole('heading',{name:'My matchup · Week 16'}).waitFor();
      assert.ok(await page.locator('#home-alerts').getByText('Live alerts not checked',{exact:true}).isVisible());
      assert.ok(await page.locator('#home-snapshot').getByText('Operative cap room',{exact:true}).isVisible());
      assert.ok(await page.locator('#home-snapshot').getByText('Not verified',{exact:true}).isVisible());
      assert.ok(await page.locator('#home-snapshot').getByText('Recorded gross salary',{exact:true}).isVisible());
      assert.equal(await page.locator('#spotlight .hmatch-opponent').count(),1);
      assert.ok(await page.locator('#spotlight').getByText('Week 15: Win, 101.5 to 99.5',{exact:false}).isVisible());
      if(process.env.UPS_IDENTITY_REVIEW_ZIP){
        const own=page.locator('#spotlight .u-ident-home-spotlight.is-art');
        assert.equal(await own.count(),1);
        assert.ok(await own.evaluate(el=>el.getBoundingClientRect().width>=90));
        assert.ok(await own.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
      }
      assert.equal(await page.locator('#sim-scn').count(),0);
      assert.ok(await page.locator('#home-center').getByRole('heading',{name:'UPS Center: Week 14 · Week 15 Playoff Preview'}).isVisible());
      assert.ok(await page.locator('.hcalendar').getByText('Next: Playoffs, round 2 · Week 16 begins · Thu, Dec 24, 2026',{exact:true}).isVisible());
      await page.getByRole('button',{name:'Alerts, live checks not run'}).click();
      assert.ok(await page.getByRole('dialog',{name:'Alerts'}).getByText('Live alerts not checked',{exact:true}).isVisible());
      await page.getByRole('dialog',{name:'Alerts'}).getByRole('button',{name:'Close'}).click();
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
      await page.close();
    }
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
   const page=await browser.newPage({viewport:{width:1280,height:900}}),outside=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
   await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
   await page.goto(base+'/#/league');await page.waitForFunction(()=>window.__upsReady===true);
   const panel=page.locator('section[aria-labelledby="verified-standings-title"]');
   assert.ok(await panel.getByText(/observed from MFL.*source update time unknown/).isVisible());
   assert.equal(await panel.locator('tbody tr').count(),12);
   const pts=rows[0].pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:2});
   assert.ok(await panel.locator('tbody tr').first().getByText(pts,{exact:true}).isVisible());
   assert.deepEqual(await runAxe(page,tools.axeSource),[]);
   await page.getByRole('button',{name:'Scores & Schedule',exact:true}).click();
   const scores=page.locator('section[aria-labelledby="verified-scores-title"]');
   assert.ok(await scores.getByText(/observed from MFL.*source update time unknown/).isVisible());
   assert.ok(await scores.locator('tbody tr').filter({hasText:game.pointsA.toFixed(1)}).count()>0);
   assert.deepEqual(await runAxe(page,tools.axeSource),[]);
   await page.getByRole('button',{name:'Franchises',exact:true}).click();
   const roster=page.locator('[data-tier="verified"]');
   assert.equal(await roster.getByText(/observed from MFL/).count(),0);
   await page.goto(base+'/#/home');await page.getByRole('heading',{name:'My matchup · Week 16'}).waitFor();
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
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('.rd-cell')].some(c=>c.scrollWidth>c.clientWidth+1));
      await page.goto(base+'/#/home');await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      assert.ok(await page.getByRole('link',{name:'Read the issue'}).isVisible());
      assert.equal((await page.locator('body').innerText()).includes('Sample Owner'),false,'Home names no owner');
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
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      const go=async route=>{await page.goto(base+'/#/'+route);await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);};
      // True when the page scrolls sideways or any table text runs past its own cell into the next one.
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('table.dt-text')].some(t=>t.getBoundingClientRect().right>document.documentElement.clientWidth)||[...document.querySelectorAll('table.dt th, table.dt td')].some(c=>{const r=document.createRange();r.selectNodeContents(c);return r.getBoundingClientRect().right>c.getBoundingClientRect().right+1;}));
      await go('calendar');
      const table=name=>page.getByRole('table',{name});
      assert.ok(await table('Coming up').getByText('Thu, Dec 24, 2026',{exact:true}).isVisible());
      assert.ok(await table('Coming up').getByText('Expected by league rule',{exact:true}).isVisible());
      assert.ok(await table('Not set yet').getByText('Free Agent Auction 2027',{exact:true}).isVisible());
      assert.ok(await table('Already happened').getByText('Wed, Nov 25, 2026 · 8:00 PM ET',{exact:true}).isVisible());
      assert.equal(await page.getByText('No verified event dates',{exact:false}).count(),0);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await go('ups-center');
      assert.ok(await page.getByRole('heading',{name:'UPS Center: Week 14 · Week 15 Playoff Preview'}).isVisible());
      assert.equal(await page.getByText('Sample editorial',{exact:false}).count(),0);
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('button',{name:'Weekly issues',exact:true}).click();
      assert.ok(await page.getByText('No published issue for Week 13.',{exact:true}).isVisible());
      await page.getByRole('button',{name:'Show sections for Week 12'}).click();
      assert.equal(await page.getByRole('button',{name:'Show sections for Week 12'}).getAttribute('aria-pressed'),'true');
      assert.ok(await page.getByText('1 more, title withheld',{exact:true}).isVisible());
      assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await wide(),false);
      await page.getByRole('button',{name:'Preseason previews',exact:true}).click();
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
      const page=await browser.newPage({viewport:{width,height:900}}),errors=[],outside=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url());});
      await page.addInitScript(theme=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
      await page.goto(base+'/#/league');await page.waitForFunction(()=>window.__upsReady===true);
      const clean=async()=>{assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth||[...document.querySelectorAll('.dt-scroll')].some(e=>e.scrollWidth>e.clientWidth)),false);};
      const pick=(id,v)=>page.locator('#'+id).selectOption(v),count=page.locator('.fo-panel [role=status]'),rows=page.locator('.tx-table tbody tr');
      await page.getByRole('button',{name:'Transactions',exact:true}).click();
      assert.ok(await page.getByRole('heading',{name:'2026 moves · Verified read-only'}).isVisible());
      assert.equal(await page.getByText('Sample league',{exact:false}).count(),0);
      // 60 moves: the commissioner entry is counted apart, never mixed in silently.
      assert.equal(await count.innerText(),'60 moves · 1–50 shown, newest first');assert.equal(await rows.count(),50);await clean();
      await page.getByRole('button',{name:'Older moves'}).click();assert.equal(await count.innerText(),'60 moves · 51–60 shown, newest first');
      await pick('verified-move-category','commissioner');assert.equal(await rows.count(),1);
      await pick('verified-move-category','trade');assert.equal(await rows.count(),3);
      assert.ok(await rows.nth(1).getByText('Nothing recorded',{exact:true}).isVisible());assert.ok(await rows.nth(1).getByText('Entered by the commissioner',{exact:true}).isVisible());assert.ok(await rows.nth(1).getByText('MFL player 3',{exact:true}).isVisible());
      await pick('verified-move-team','0001');assert.equal(await rows.count(),1);
      // Read from the other side: this franchise sent the player and the salary, and received the pick.
      assert.match((await rows.first().innerText()).replace(/\s+/g,' '),/Trade with .* Received 2027 Round 4 pick \(.*\) Sent QB Sample Player With A Long Name \$6,000 in traded salary/);await clean();
      await pick('verified-move-team','all');await pick('verified-move-category','all');await page.locator('#verified-move-search').fill('long name');assert.equal(await rows.count(),3);
      await page.locator('#verified-move-search').fill('nobody at all');assert.equal(await count.innerText(),'No moves match these filters.');
      await page.getByRole('button',{name:'Traded picks',exact:true}).click();
      assert.equal(await rows.count(),1);assert.match(await rows.first().innerText(),/Round 4/);await clean();
      await pick('verified-pick-year','2026');assert.match(await rows.first().innerText(),/Pick 1\.04/);assert.match(await rows.first().innerText(),/Not recorded/);await clean();
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
    };
    for(const theme of THEMES)await Promise.all([1440,375,320].map(w=>run(theme,w)));
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

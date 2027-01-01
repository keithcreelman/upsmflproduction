// Game Day and League on recorded data, in a real browser. Synthetic rows only; never reads a league snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from './sample_league.mjs';
import { simLeague, simSite, SIGN_IN, ME, signInAs } from './sim_league.mjs';
const tools=loadTools(),commit='f'.repeat(40);
const PAGES=['#/game-day','#/game-day/my-matchup','#/game-day/scoreboard','#/game-day/playoffs','#/league/standings','#/league/standings/divisions','#/league/standings/all-play','#/league/standings/weekly','#/league/standings/playoff-picture','#/league/scores-and-schedule','#/league/franchises','#/league/history','#/league/calendar'];
test('Game Day and League: every section in every theme has no accessibility finding, page overflow, build word or outside request',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const theme of THEMES){
   const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],outside=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
   await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,ids[2]]);
   for(const hash of PAGES){
    await page.goto(base+'/'+hash);await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
    const at=theme+' '+hash,main=await page.evaluate(()=>{const label=[...document.querySelectorAll('.lk.is-simulated')];for(const e of label)e.style.display='none';const text=document.querySelector('main').innerText;for(const e of label)e.style.display='';return text.replace('UPS season simulation','').replace(/\bnot (yet )?verified\b/gi,'');});   // "Not verified" is the approved wording for a figure nobody has checked; "Simulated" is the league's approved label for a forecast; the word anywhere else is still refused
    assert.doesNotMatch(main,/verified|snapshot|\btier\b|simulat|undefined|NaN/i,at);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,at);
    assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],at);
   }
   for(const width of [375,320]){await page.setViewportSize({width,height:900});for(const hash of PAGES){await page.goto(base+'/'+hash);await page.waitForFunction(()=>window.__upsReady===true);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+hash+' is wider than the screen');}}
   assert.deepEqual([errors,outside],[[],[]]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('Game Day and League: current week, section addresses, slots, brackets, standings and the calendar work by mouse and keyboard',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  const page=await browser.newPage({viewport:{width:1440,height:900}});await page.addInitScript(who=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who)),ids[2]);
  await page.goto(base+'/#/game-day');await page.waitForFunction(()=>window.__upsReady===true);
  assert.equal(await page.locator('#gd-week').inputValue(),'16');assert.equal(await page.locator('.gd-slots').count(),0,'no lineup is shown for a week that has none');
  await page.selectOption('#gd-week','14');assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-week');
  const games=s.matchups.filter(g=>g.week===14&&[g.franchiseA,g.franchiseB].includes(ids[2]));
  assert.equal(await page.locator('#gd-band .gd-card').count(),games.length);
  assert.equal(await page.locator('.gd-slots tbody tr').filter({has:page.locator('.gd-player')}).count(),18);
  await page.locator('.gd-slots').getByRole('button',{name:/^Sample QB 2 0/}).click();await page.locator('.pp-dock').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('.pp-dock').count(),0);
  await page.getByRole('link',{name:'Playoffs',exact:true}).press('Enter');await page.locator('.po').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Playoffs');
  await page.locator('.po-yours').waitFor();assert.equal(await page.locator('.po-switch button').count(),2,'both brackets');assert.ok(await page.getByRole('heading',{name:/stakes/i}).first().isVisible());
  await page.goBack();await page.locator('#gd-week').waitFor();assert.equal(await page.locator('.kit-tabs [aria-current="page"]').innerText(),'Matchup');assert.equal(await page.locator('#gd-week').inputValue(),'14','the chosen week is kept');
  await page.goto(base+'/#/league/standings');await page.locator('.lg-overall').waitFor();const seeds=page.locator('.lg-overall td[data-column="order"]');
  assert.deepEqual((await seeds.allInnerTexts()).map(x=>x.trim()),['1','2','3','4','5','6','H1','H2','H3','H4','H5','H6']);
  await page.goto(base+'/#/league/history');await page.locator('.ch-pennants').waitFor();assert.equal(await page.locator('.ch-pennants li').count(),16);await page.getByRole('button',{name:/Dynasty era/}).click();assert.equal(await page.locator('.ch-pennants li').count(),15);
  await page.goto(base+'/#/league/franchises');await page.locator('.fr-open').first().click();assert.equal(await page.locator('.fr-name').innerText(),await page.locator('#lg-verified-franchise option:checked').innerText());
  await page.goto(base+'/#/league/calendar');await page.locator('#cal-month').waitFor();assert.equal(await page.locator('#cal-month').innerText(),'December 2026');await page.getByRole('button',{name:'Next month'}).press('Enter');assert.equal(await page.locator('#cal-month').innerText(),'January 2027');
  assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),'Next month');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
/** Stands in for a connected copy: made-up rosters, lineups, game times and scores, handed to the page's own modules. Nothing is requested. */
export async function connect(page,{mine,fid=mine,games=true,projected=false}={}){
 await page.evaluate(async({mine,fid,games,projected})=>{
  const act=await import('/js/components/kit/act.js'),now=await import('/js/data/league_now.js'),L=now.BUILT_LEAGUE,shape=['QB','RB','RB','WR','WR','TE','RB','WR','QB','PK','PN','DT','DE','LB','LB','CB','S','DB'];
  const ids=L.rows.map(r=>r.franchiseId),teams=ids.map((id,t)=>({id,name:'Sample',players:[...shape,'RB','WR','LB','RB'].map((position,i)=>({id:String(9000+t*50+i),name:'Test '+position+' '+i,position,nflTeam:i%2?'BBB':'AAA',status:i===21?'taxi':'active',bye:null})),starters:shape.map((_,i)=>String(9000+t*50+i))}));
  const at=Math.floor(Date.now()/1000),data={rosters:{week:16,teams},games:{week:16,teams:{AAA:{opp:'BBB',isHome:true,kickoff:4102444800,status:'scheduled'},BBB:{opp:'AAA',isHome:false,kickoff:4102444800,status:'scheduled'}}}};
  window.asked=[];
  act.setLive({connected:true,session:{current:()=>({state:'signed_in',signedIn:true,fid}),check:async()=>({signedIn:true,fid})},
   reads:{load:async n=>n==='games'&&!games?{state:'failed',data:null}:{state:'ready',data:data[n],readAt:at*1000}},
   actions:{sending:()=>false,prepare:async(id,args)=>{window.asked.push([id,args]);return {ok:true,title:'Week 16 lineup',confirm:'Submit lineup',lines:['In: Test RB 18']};},send:async()=>({outcome:'sending_off'})}});
  // projected: the same rosters in the league data, the starters MFL has, and a projection for everyone but one starter
  const rows=teams.flatMap(t=>t.players.map(p=>({franchiseId:t.id,playerId:p.id,name:p.name,position:p.position,nflTeam:'SEA',rosterStatus:p.status==='taxi'?'TAXI_SQUAD':'ROSTER'})));
  const extra=projected?{live:{injuries:at*1000},rosters:{...L.rosters,rows},liveLineups:{week:16,rows:teams.map(t=>({franchiseId:t.id,starters:t.starters}))},projections:{week:16,readAt:'2026-12-23T16:00:00Z',rows:rows.filter((r,i)=>i%22!==9).map((r,i)=>({playerId:r.playerId,points:r.name==='Test RB 18'?20:5}))}}:{};
  now.setLeague({...L,...extra,liveWeek:{week:16,readAt:at*1000,teams:ids.map((franchiseId,i)=>({franchiseId,started:i%2===0,points:i%2===0?40+i:null,playing:i%2===0?3:0,toPlay:i%2===0?9:18}))}});
 },{mine,fid,games,projected});
}
test('Game Day connected: live scores, both lineups, and a lineup change that is staged, checked and stopped before sending',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const theme of THEMES){
   const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,ids[2]]);
   const clean=async at=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,theme+' '+at);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],theme+' '+at);assert.doesNotMatch(await page.locator('main').innerText(),/undefined|NaN/,at);};
   await page.goto(base+'/#/help');await page.waitForFunction(()=>window.__upsReady===true);await connect(page,{mine:ids[2]});
   await page.evaluate(()=>{location.hash='#/game-day';});await page.locator('.gd-now').waitFor();
   assert.match(await page.locator('main').innerText(),/42\.0/);assert.match(await page.locator('main').innerText(),/Not started/);assert.equal(await page.locator('.gd-now tbody tr').filter({has:page.locator('.gd-player')}).count(),18);await clean('matchup');
   await page.getByRole('link',{name:'Scoreboard',exact:true}).click();await page.locator('[data-fk="gd-board:All teams"]').waitFor();assert.match(await page.locator('.gd-head').innerText(),/Scores as of|Scores last read/);await clean('scoreboard');
   await page.locator('[data-fk="gd-board:By game"]').click();await clean('by game');assert.equal(await page.locator('.gd-game-pair').getByRole('link',{name:'My Matchup'}).count()>0,true,'your own games lead back to your matchup');await page.getByLabel('Game Day sections').getByRole('link',{name:'My Matchup',exact:true}).click();
   await page.locator('.gd-edit').waitFor();assert.equal(await page.locator('#gd-review').count(),0,'nothing to review before a change');await clean('lineup');
   const pick=page.getByRole('button',{name:/: change .*Test RB/}).first(),id=await pick.getAttribute('id');await pick.click();const choices=page.getByRole('dialog');await choices.locator('.gd-opts').first().waitFor();
   assert.doesNotMatch(await choices.innerText(),/RB 21/,'a taxi player is never offered');assert.deepEqual(await runAxe(page,tools.axeSource,'.udlg'),[],theme+' choices');await choices.getByRole('radio',{name:/Test RB 18/}).check();await choices.getByRole('button',{name:'Apply to my draft'}).click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),id,'focus stays on the slot');assert.match(await page.locator('.gd-staged').innerText(),/Test RB 18/);await clean('staged');
   await page.click('#gd-review');await page.getByRole('button',{name:/^Continue/}).click();await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();
   const [[action,args]]=await page.evaluate(()=>window.asked);assert.equal(action,'lineup');assert.equal(new Set(args.starters).size,18);assert.ok(args.starters.includes('9118'));
   await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).last().click();await page.click('#gd-undo');assert.equal(await page.locator('.gd-staged').count(),0,'back to no changes');
   await connect(page,{mine:ids[2],games:false});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await page.getByText(/Game times didn’t load/).waitFor();assert.equal(await page.locator('.gd-pick').count(),0,'no change without game times');
   await connect(page,{mine:ids[2],fid:ids[0]});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await page.getByText(/looking at another team/).waitFor();assert.equal(await page.locator('.gd-pick').count(),0);
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
/** The live update for a league whose Week 16 has just finished: the page's own overlay on the made-up copy. Seeds 1 and 2 win on both sides. */
const finishWeek16=page=>page.evaluate(async()=>{
 const {overlay}=await import('/js/live/overlay.js'),now=await import('/js/data/league_now.js'),s=now.BUILT_LEAGUE,ready=data=>({state:'ready',data,readAt:Date.now()});
 const order=s.seeds.rows.map(r=>r.franchiseId),squad=id=>s.rosters.rows.filter(p=>p.franchiseId===id&&p.rosterStatus==='ROSTER');
 const side=(id,win)=>{const score=win?123.4:88.8;return {id,score,result:win===null?null:win?'W':'L',starters:null,players:squad(id).map((p,j)=>({id:p.playerId,score:j?0:score,status:'starter'}))};};
 const games=s.postseason.upcoming.map(g=>[g.franchiseA,g.franchiseB]).map(([a,b])=>order.indexOf(a)<order.indexOf(b)?[side(a,true),side(b,false)]:[side(b,true),side(a,false)]);
 const next=(a,b)=>[a,b].map(i=>({id:order[i],score:null,players:null})),weekly=s.matchups.flatMap(g=>[{w:g.week,fid:g.franchiseA,ts:g.pointsA,opp:g.franchiseB,os:g.pointsB,po:0},{w:g.week,fid:g.franchiseB,ts:g.pointsB,opp:g.franchiseA,os:g.pointsA,po:0}]);
 const out=overlay(s,{games:ready({week:16,teams:{},lastCompleteWeek:16}),weeks:{16:ready({week:16,games,withoutOpponent:[]}),17:ready({week:17,games:[next(0,1),next(2,3),next(6,7),next(8,9)],withoutOpponent:[]})},
  standings:ready({weekly,rows:order.map((franchise_id,i)=>({franchise_id,playoff_seed:i<6?i+1:null}))})});
 now.setLeague(out);return out.notUpdated;
});
test('Projections: beside the score and never in its place, a dash where MFL has none, and a suggested lineup that only fills in the draft',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const theme of THEMES){
   const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,ids[2]]);
   const clean=async at=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0,theme+' '+at);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],theme+' '+at);assert.doesNotMatch(await page.locator('main').innerText(),/undefined|NaN/,at);};
   await page.goto(base+'/#/help');await page.waitForFunction(()=>window.__upsReady===true);await connect(page,{mine:ids[2],projected:true});
   await page.evaluate(()=>{location.hash='#/game-day';});await page.locator('.gd-now').waitFor();const main=page.locator('main');
   const band=page.locator('#gd-band');assert.deepEqual(await band.locator('.gd-projected').allInnerTexts(),['127.0','85.0'],'42.0 scored and 17 starters at 5.0; the other team has 17 at 5.0 and no score');assert.match(await band.innerText(),/1 starter has no projection/);assert.match(await main.innerText(),/42\.0/,'the real score is still there');
   assert.match(await page.locator('#gd-about').evaluate(e=>e.textContent),/Projected points are MFL’s estimates for Week 16, read .* ET\. They are not scores\./);assert.doesNotMatch(await main.innerText(),/chance|win probability/i);await clean('matchup');
   await page.locator('.gd-edit').waitFor();assert.match(await page.locator('.gd-tools').innerText(),/Projected 127\.0/);assert.match(await page.locator('#gd-about').evaluate(e=>e.textContent),/Average is the regular season, Weeks 1–14\. Last 4 weeks is his average over Weeks 12 to 15, playoffs included\./);
   assert.equal(await page.locator('.gd-staged').count(),0,'nothing is chosen for him');await page.click('#gd-optimal');const dialog=page.getByRole('dialog');
   assert.match(await dialog.innerText(),/Test RB 18 for Test [\s\S]*\+15\.0 projected with 1 of 1 change[\s\S]*127\.0 now 142\.0[\s\S]*MFL has no projection for Test PK 9, so nobody is suggested in his place/);assert.equal(await page.locator('.gd-staged').count(),0,'opening it changes nothing');await clean('suggestion');assert.deepEqual(await runAxe(page,tools.axeSource,'.udlg'),[],theme+' suggestion dialog');
   await dialog.getByRole('button',{name:'Add 1 change to my draft'}).click();assert.match(await page.locator('.gd-staged').innerText(),/In: Test RB 18/);assert.match(await page.locator('.gd-tools').innerText(),/142\.0/);
   await page.click('#gd-optimal');assert.match(await dialog.innerText(),/No change to suggest among the players MFL has a projection for\./);await page.keyboard.press('Escape');assert.equal((await page.evaluate(()=>window.asked)).length,0,'nothing was sent or checked');await clean('taken');
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('A finished week arrives live: brackets and scores move on, the standings stay final, and Statistics can show any weeks',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const [theme,width] of [...THEMES.map(t=>[t,1280]),['light',375]]){
   const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,ids[2]]);
   const main=page.locator('main'),clean=async(at,part='main')=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),theme+' '+width+' '+at+' sideways');assert.deepEqual(await runAxe(page,tools.axeSource,part),[],theme+' '+width+' '+at);assert.doesNotMatch(await main.innerText(),/undefined|NaN/,at);},to=async(route,sel)=>{await page.evaluate(r=>{location.hash='#/'+r;},route);await page.locator(sel).first().waitFor();};
   await page.goto(base+'/#/help');await page.waitForFunction(()=>window.__upsReady===true);
   const kept=await finishWeek16(page);assert.deepEqual([kept.weeks,kept.pairings,kept.standings],[undefined,undefined,undefined]);
   await to('league/standings','.lg-overall');assert.match(await main.innerText(),/Regular season final, Weeks 1 to 14 · checked against MFL \d+:\d\d [AP]M ET/);await clean('standings');
   await to('league/standings/playoff-picture','.bk-side');assert.match(await main.innerText(),/Week 16 · final/i);assert.match(await main.innerText(),/Results through Week 16 as of \d+:\d\d [AP]M ET · Weeks 1–15 read .*; Week 16 read /);assert.equal(await page.getByText(/^Winner of game/).count(),0);await clean('brackets');
   await to('league/scores-and-schedule','#lg-verified-week');assert.equal(await page.locator('#lg-verified-week').inputValue(),'17');await page.selectOption('#lg-verified-week','16');assert.match(await main.innerText(),/123\.4/);assert.doesNotMatch(await page.locator('.lg-scoretable').innerText(),/Not played yet/);await clean('scores');

   await to('game-day/scoreboard','#gd-week');assert.match(await page.locator('.kit-head').innerText(),/Results through Week 16 as of .* · Weeks 1–15 read .*; Week 16 read /);
   await to('statistics','.st-ledger');const period=page.locator('#stats-period'),cell=(name,key)=>page.locator('.st-ledger tbody tr').filter({hasText:name}).locator('[data-column="'+key+'"]').innerText();
   // The approved Period menu replaced the drop-down list (Statistics f03); the same five choices and the same weeks.
   const weeks=async kind=>{await period.click();await page.locator('.st-periods [data-value="'+kind+'"]').click();if(await page.locator('.st-periods').evaluate(n=>n.open))await page.keyboard.press('Escape');};
   assert.match(await period.innerText(),/Weeks 1–14/);await period.click();for(const words of [/Weeks 1–14/,/Weeks 13–16|13–16/,/Weeks 15–17 · Week 16 in so far|Weeks 15–16/])assert.match(await page.locator('.st-periods').innerText(),words);await page.keyboard.press('Escape');
   assert.match(await page.locator('.kit-head').innerText(),/Scores through Week 16 as of \d+:\d\d [AP]M ET · Weeks 1–15 read .*; Week 16 read /);
   await page.getByRole('group',{name:'Position'}).getByRole('button',{name:'QB',exact:true}).click();await page.fill('#stats-search','Sample QB 2 0');assert.deepEqual([await cell('Sample QB 2 0','games'),await cell('Sample QB 2 0','points')],['14','14.0'],'the season stays the regular season');await clean('player stats');
   await weeks('playoffs');assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-period');assert.deepEqual([await cell('Sample QB 2 0','games'),await cell('Sample QB 2 0','points')],['2','188.8'],'Week 15 and Week 16 only');
   await period.click();await page.selectOption('#stats-from','16');await page.selectOption('#stats-to','16');await page.keyboard.press('Escape');assert.equal(await cell('Sample QB 2 0','points'),'88.8');assert.equal(await page.locator('#stats-to').inputValue(),'16');
   await weeks('last4');await page.fill('#stats-search','');await page.getByRole('group',{name:'Position'}).getByRole('button',{name:'Flex·IDP',exact:true}).click();
   assert.doesNotMatch(await page.locator('.st-ledger tbody').innerText(),/\b(QB|RB|WR|TE|PK|PN)\b/);
   // columns come and go by group in the approved menu (Statistics f02)
   await page.locator('#stats-columns').click();const range=page.locator('.st-columns').getByRole('checkbox',{name:/^High and low week/});await range.check();assert.equal(await page.locator('.st-ledger th[data-column="low"]').count(),1);await clean('columns open','.st-menu[open]');await range.uncheck();assert.equal(await page.locator('.st-ledger th[data-column="low"]').count(),0);await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-columns');
   await page.locator('#stats-views').click();await page.fill('#stats-view-name','Defense lately');await page.keyboard.press('Enter');await page.getByText('Defense lately saved.').waitFor();// The table under it was checked closed, above. Open, this menu lies half over a column heading, which counts as a small target behind it.
   await clean('views open','.st-menu[open]');
   await page.keyboard.press('Escape');await page.locator('.st-right > summary').click();const [file]=await Promise.all([page.waitForEvent('download'),page.click('#stats-export')]);assert.equal(file.suggestedFilename(),'ups-statistics-player-stats-weeks-13-16.csv');
   const lines=(await (await import('node:fs/promises')).readFile(await file.path(),'utf8')).split('\r\n');assert.match(lines[0],/Player stats · 2026 · Last 4 weeks · Weeks 13–16 · Flex-IDP/);assert.match(lines[1],/^"?Scores through Week 16 as of \d+:\d\d [AP]M ET/);assert.match(lines[4],/^Pts rk,PPG rk,Player,Pos,NFL team,UPS team,G,Pts,PPG/);
   assert.equal(lines.length-6,Number(/ of (\d+) shown/.exec(await page.locator('.st-page [role="status"][tabindex="-1"]').innerText())[1]),'every matching player is exported');
   // the view comes back after a reload, from another section
   await page.goto(base+'/#/statistics/trends');await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await page.locator('#stats-views').click();await page.getByRole('button',{name:'Defense lately',exact:true}).click();await page.locator('#stats-period').waitFor();
   assert.match(await page.locator('#stats-period').innerText(),/Last 4 NFL weeks/);assert.equal(await page.locator('.st-ledger th[data-column="low"]').count(),0);assert.equal(await page.getByRole('button',{name:'Flex·IDP',exact:true}).getAttribute('aria-pressed'),'true');
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
test('A game being played reads the same on Game Day, League scores and the brackets',{skip:!tools},async()=>{
 const {s,ids}=season(),server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const [theme,width] of [['light',1280],['dark',375]]){
   const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));const main=page.locator('main');
   await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,ids[2]]);
   const clean=async at=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),at);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],theme+' '+at);assert.doesNotMatch(await main.innerText(),/undefined|NaN|\[object/,at);},to=async(route,sel)=>{await page.evaluate(r=>{location.hash='#/'+r;},route);await page.locator(sel).first().waitFor();};
   await page.goto(base+'/#/help');await page.waitForFunction(()=>window.__upsReady===true);
   // seed 3 plays seed 2: 175.0 to 167.5. Seed 5 has started and seed 6 hasn't. Nobody else has.
   await page.evaluate(async({ids})=>{const now=await import('/js/data/league_now.js'),at=Date.now(),score={[ids[2]]:175,[ids[1]]:167.5,[ids[4]]:20};
    now.setLeague({...now.BUILT_LEAGUE,live:{teams:at,week:at},notUpdated:{},liveWeek:{week:16,readAt:at,teams:ids.map(franchiseId=>({franchiseId,started:franchiseId in score,points:score[franchiseId]??null,playing:1,toPlay:3}))}});},{ids});
   await to('game-day','.gd-band');const band=await page.locator('.gd-band').innerText();assert.match(band,/175\.0/);assert.match(band,/167\.5/);assert.match(band,/\d+ playing/);assert.match(await page.locator('.gd-head').innerText(),/Live/);
   {await to('game-day/playoffs','.po-band');const text=await main.innerText();assert.match(text,/Live\s+as of \w{3} \d+:\d\d [AP]M ET/);assert.doesNotMatch(await page.locator(".gd-head").innerText(),/\bfinal\b/i);assert.doesNotMatch(text,/Winner of game 3/);
    const game=async id=>(await page.locator('[data-game="'+id+'"]').first().innerText()).replace(/\s+/g,' '),mine=await game('championship-g3');assert.match(mine,/Semifinal Live/);assert.match(mine,/175\.0/);assert.match(mine,/167\.5/);assert.match(await page.locator('.po-yours').innerText(),/175\.0–167\.5\s+Leads .* by 7\.5/);
    assert.match(await game('championship-final'),/Set after Week 16/);assert.equal(await page.locator('.po-side .po-won').count(),4,'only Round 1 has winners');assert.match(await game('championship-g4'),/Not started.*Not started/);await clean('game-day/playoffs');}
   for(const route of ['league/standings/playoff-picture']){await to(route,'.bk-side');const mine=await page.locator('.bk-mine').filter({hasText:'Game 3'}).first().innerText();assert.match(mine,/175\.0/,route);assert.match(mine,/167\.5/,route);
    const text=await main.innerText();assert.match(text,/Week 16 · in progress/i);assert.doesNotMatch(text,/Week 16 · (?:this week|final)/i);assert.match(text,/175\.0 to 167\.5 so far/);assert.equal(await page.locator('.bk-side .bk-won').count(),4,'only Round 1 has winners');await clean(route);}
   await to('league/scores-and-schedule','.lg-scoretable');const row=id=>page.locator('.lg-scoretable tbody tr').filter({hasText:id});
   const names=await page.evaluate(async ids=>{const {franchiseById}=await import('/js/data/sim_franchises.js');return ids.map(i=>franchiseById(i).name);},ids);
   assert.match(await row(names[2]).innerText(),/175\.0/);assert.match(await row(names[2]).innerText(),/167\.5/);assert.match(await row(names[2]).innerText(),/In progress/);
   assert.match(await row(names[4]).innerText(),/20\.0/);assert.match(await row(names[4]).innerText(),/Not started/);assert.match(await row(names[0]).innerText(),/Not started[\s\S]*Not started/);assert.doesNotMatch(await row(names[0]).innerText(),/In progress|0\.0|Not played yet/);
   assert.match(await page.locator('.lg-season tbody tr').last().innerText(),/In progress[\s\S]*175\.0 to 167\.5/);await clean('scores');
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
/** The made-up league in the middle of its regular season: `through` weeks finished, the rest of the pairings saved, some games of this week on. */
function regularLeague(through){
 const L=simLeague(),s=L.snapshot,week=through+1,later=s.matchups.filter(g=>g.week>through),sorted=g=>[g.franchiseA,g.franchiseB].sort();
 s.throughWeek=through;s.schedule={lastRegularWeek:14,games:later.map(g=>({week:g.week,franchiseA:sorted(g)[0],franchiseB:sorted(g)[1]}))};s.matchups=s.matchups.filter(g=>g.week<=through);
 for(const k of ['seeds','seedDetail','postseason','postseasonLineups'])delete s[k];
 for(const r of s.rows){const own=s.matchups.filter(g=>[g.franchiseA,g.franchiseB].includes(r.franchiseId)),n=x=>own.filter(g=>(g.franchiseA===r.franchiseId?g.resultA:g.resultB)===x).length,pts=new Map(own.map(g=>[g.week,g.franchiseA===r.franchiseId?g.pointsA:g.pointsB]));Object.assign(r,{wins:n('W'),losses:n('L'),ties:n('T'),pointsFor:[...pts.values()].reduce((a,b)=>a+b,0),pointsAgainst:through?100:null});}
 Object.assign(s.playerScores,{throughWeek:through,lineups:s.playerScores.lineups.filter(l=>l.week<=through)});for(const r of s.playerScores.rows)Object.assign(r,{weeks:r.weeks.slice(0,through),scoredWeeks:through,points:through||null,ppg:through?1:null});
 s.rosters.week=week;Object.assign(s.market,{throughWeek:through,rows:[],identified:0});s.calendar.rows=s.calendar.rows.filter(r=>r.key!=='playoffs2');
 const games=()=>s.schedule.games.filter(g=>g.week===week).map(g=>[g.franchiseA,g.franchiseB]),answer=L.answer;L.points=41.5;L.live=0;
 L.answer=(method,u,body)=>{const type=u.searchParams.get('TYPE'),w=u.searchParams.get('W');if(method!=='GET'||w!==null&&w!==String(week))return answer(method,u,body);
  if(u.pathname==='/api/current-lineup-week')return [200,{ok:true,week,source:'live_scoring',now_unix:Math.floor(L.now/1000)}];
  if(u.pathname==='/api/lineup-matchups')return [200,{ok:true,week,season:{latestFinalWeek:through,lastCompleteWeek:through},matchups:{NEP:{opp:'SEA',isHome:true,kickoff:Math.floor(L.now/1000)+3*86400,status:'scheduled'}}}];
  if(type==='liveScoring'){L.live++;return [200,{liveScoring:{week:String(week),matchup:games().map(pair=>({franchise:pair.map(id=>({id,score:id===ME?String(L.points):'0',gameSecondsRemaining:'9000',playersCurrentlyPlaying:id===ME?'2':'0',playersYetToPlay:'9',players:{player:id===ME?[{id:L.starters[0],status:'starter',score:String(L.points),gameSecondsRemaining:'1800'}]:[]}}))}))}}];}
  if(type==='weeklyResults')return [200,{weeklyResults:{week:String(week),matchup:games().map(pair=>({franchise:pair.map(id=>({id,score:'0',starters:id===ME?L.starters.join(','):'',player:[]}))}))}}];
  return answer(method,u,body);};
 return {L,week};
}
test('Regular season connected: this week’s scores on every page that has them, never a playoff round, and a staged lineup that outlives a score update',{skip:!tools},async()=>{
 const browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
 try{for(const [through,theme] of [[4,'dark'],[0,'light']]){
  const {L,week}=regularLeague(through),server=simSite(L);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  try{
   const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);await page.clock.install({time:L.now});
   await page.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
   await signInAs(page,base,SIGN_IN);await page.waitForFunction(()=>/updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
   const to=async hash=>{await page.evaluate(x=>{location.hash=x;},hash);await page.waitForFunction(()=>window.__upsReady===true);return page.locator('main').innerText();};
   for(const hash of ['#/home',...PAGES,'#/statistics','#/players','#/front-office','#/help']){const text=await to(hash);assert.doesNotMatch(text,/(?<!rookie draft, )Round 1|undefined|NaN|Week 0|Weeks 1–0|Weeks 1 to 0/,week+' '+hash);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],week+' '+hash);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),week+' '+hash);}
   const home=await to('#/home');assert.match(home,new RegExp('Week '+week));assert.match(home,/41\.5/);assert.match(home,/Live · as of/);assert.match(await to('#/game-day'),/41\.5/);assert.equal(await page.locator('#gd-week').inputValue(),String(week));
   // a starter changed but not sent, then half a minute goes by and the score moves
   await to('#/game-day/my-matchup');const pick=page.locator('.gd-pick').first();await pick.waitFor();const slot=await pick.getAttribute('id');await pick.click();await page.locator('.gd-opt').first().click();await page.getByRole('button',{name:'Apply to my draft'}).click();await page.locator('#gd-review').waitFor();const staged=await page.locator('.gd-staged').innerText();assert.match(staged,/In: /);
   await page.evaluate(()=>document.activeElement?.blur());const before=L.live;L.points=55.5;await page.clock.runFor(31000);await page.waitForFunction(async()=>(await import('/js/data/league_now.js')).LEAGUE.liveWeek.teams.some(t=>t.points===55.5));assert.equal(L.live,before+1);
   await page.locator('#'+slot).waitFor();assert.equal(await page.locator('.gd-staged').innerText(),staged,'the change is still staged');assert.match(await to('#/game-day'),/55\.5/);assert.match(await to('#/game-day/my-matchup'),/In: /);assert.deepEqual(L.posts,[]);
   assert.deepEqual(errors,[]);await page.close();
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
 }}finally{await browser.close();}
});
test('A finished week shows above or below only against a projection kept from before kickoff, and says when none was kept',{skip:!tools},async()=>{
 let browser;const look=async(kept,width,check)=>{const {s,ids}=season(),line=s.playerScores.lineups.find(l=>l.week===14&&l.franchiseId===ids[2]),p=line.players.find(p=>p.status==='starter'&&p.points!==null),kickoff=Date.parse('2026-12-13T18:00:00Z');
  if(kept)s.pregameProjections=[{week:14,rows:[{playerId:p.playerId,points:Math.round((p.points+3.5)*10)/10,readAt:kickoff-60000,kickoff}]}];
  const server=createLocalPreview(s,{commit});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{const page=await browser.newPage({viewport:{width,height:900}});await page.addInitScript(who=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who)),ids[2]);await page.goto('http://127.0.0.1:'+server.address().port+'/#/game-day');await page.waitForFunction(()=>window.__upsReady===true);await page.selectOption('#gd-week','14');
   await check(page);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);await page.close();
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}};
 try{browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  for(const width of [1280,375]){
   await look(false,width,async page=>{assert.equal(await page.locator('.gd-beat').count(),0);assert.match(await page.locator('main').innerText(),/Above or below projection: Not available\./);});
   await look(true,width,async page=>{assert.deepEqual(await page.locator('.gd-beat').allInnerTexts(),['3.5 below projection']);assert.doesNotMatch(await page.locator('main').innerText(),/Above or below projection: Not available/);});
  }
 }finally{await browser?.close();}
});

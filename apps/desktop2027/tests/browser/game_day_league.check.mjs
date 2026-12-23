// Game Day and League on recorded data, in a real browser. Synthetic rows only; never reads a league snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from './sample_league.mjs';
const tools=loadTools(),commit='f'.repeat(40);
const PAGES=['#/game-day','#/game-day/lineup','#/game-day/scoreboard','#/game-day/playoffs','#/league/standings','#/league/standings/divisions','#/league/standings/all-play','#/league/standings/weekly','#/league/standings/playoff-picture','#/league/scores-and-schedule','#/league/franchises','#/league/history','#/league/calendar'];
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
    const at=theme+' '+hash,main=await page.locator('main').innerText();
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
  assert.equal(await page.getByText(/^Game \d of \d$/).count(),games.length);
  assert.equal(await page.locator('.gd-slots tbody tr').filter({has:page.locator('.gd-player')}).count(),18);
  await page.locator('.gd-slots').getByRole('button',{name:/^Sample QB 2 0/}).click();await page.locator('[role="dialog"]').waitFor();await page.keyboard.press('Escape');
  await page.getByRole('link',{name:'Playoffs',exact:true}).press('Enter');await page.locator('.bk-side').first().waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Playoffs');
  assert.equal(await page.locator('.bk-side').count(),2);assert.equal(await page.locator('.bk-mine').count(),2);assert.ok(await page.getByText('Winner of game 3',{exact:true}).first().isVisible());
  await page.goBack();await page.locator('#gd-week').waitFor();assert.equal(await page.locator('.kit-tabs [aria-current="page"]').innerText(),'My Matchups');assert.equal(await page.locator('#gd-week').inputValue(),'14','the chosen week is kept');
  await page.goto(base+'/#/league/standings');await page.locator('.lg-overall').waitFor();const seeds=page.locator('.lg-overall td[data-column="order"]');
  assert.deepEqual((await seeds.allInnerTexts()).map(x=>x.trim()),['1','2','3','4','5','6','H1','H2','H3','H4','H5','H6']);
  await page.goto(base+'/#/league/history');await page.locator('.ch-pennants').waitFor();assert.equal(await page.locator('.ch-pennants li').count(),16);await page.getByRole('button',{name:/Dynasty era/}).click();assert.equal(await page.locator('.ch-pennants li').count(),15);
  await page.goto(base+'/#/league/franchises');await page.locator('.fr-open').first().click();assert.equal(await page.locator('.fr-name').innerText(),await page.locator('#lg-verified-franchise option:checked').innerText());
  await page.goto(base+'/#/league/calendar');await page.locator('#cal-month').waitFor();assert.equal(await page.locator('#cal-month').innerText(),'December 2026');await page.getByRole('button',{name:'Next month'}).press('Enter');assert.equal(await page.locator('#cal-month').innerText(),'January 2027');
  assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),'Next month');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
/** Stands in for a connected copy: made-up rosters, lineups, game times and scores, handed to the page's own modules. Nothing is requested. */
export async function connect(page,{mine,fid=mine,games=true}={}){
 await page.evaluate(async({mine,fid,games})=>{
  const act=await import('/js/components/kit/act.js'),now=await import('/js/data/league_now.js'),L=now.BUILT_LEAGUE,shape=['QB','RB','RB','WR','WR','TE','RB','WR','QB','PK','PN','DT','DE','LB','LB','CB','S','DB'];
  const ids=L.rows.map(r=>r.franchiseId),teams=ids.map((id,t)=>({id,name:'Sample',players:[...shape,'RB','WR','LB','RB'].map((position,i)=>({id:String(9000+t*50+i),name:'Test '+position+' '+i,position,nflTeam:i%2?'BBB':'AAA',status:i===21?'taxi':'active',bye:null})),starters:shape.map((_,i)=>String(9000+t*50+i))}));
  const at=1797984000,data={rosters:{week:16,teams},games:{week:16,teams:{AAA:{opp:'BBB',isHome:true,kickoff:4102444800,status:'scheduled'},BBB:{opp:'AAA',isHome:false,kickoff:4102444800,status:'scheduled'}}}};
  window.asked=[];
  act.setLive({connected:true,session:{current:()=>({state:'signed_in',signedIn:true,fid}),check:async()=>({signedIn:true,fid})},
   reads:{load:async n=>n==='games'&&!games?{state:'failed',data:null}:{state:'ready',data:data[n],readAt:at*1000}},
   actions:{sending:()=>false,prepare:async(id,args)=>{window.asked.push([id,args]);return {ok:true,title:'Week 16 lineup',confirm:'Submit lineup',lines:['In: Test RB 18']};},send:async()=>({outcome:'sending_off'})}});
  now.setLeague({...L,liveWeek:{week:16,readAt:at*1000,teams:ids.map((franchiseId,i)=>({franchiseId,started:i%2===0,points:i%2===0?40+i:null,playing:i%2===0?3:0,toPlay:i%2===0?9:18}))}});
 },{mine,fid,games});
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
   await page.getByRole('link',{name:'Scoreboard',exact:true}).click();await page.locator('#gd-view-0').waitFor();assert.match(await page.locator('main').innerText(),/scores read at/);await clean('scoreboard');
   await page.click('#gd-view-1');await clean('by game');
   await page.getByRole('link',{name:'Lineup',exact:true}).click();await page.locator('.gd-edit').waitFor();assert.equal(await page.locator('#gd-review').count(),0,'nothing to review before a change');await clean('lineup');
   const pick=page.getByRole('combobox',{name:/^Change RB/}).first();assert.doesNotMatch((await pick.innerText()),/RB 21/,'a taxi player is never offered');
   const id=await pick.getAttribute('id');await pick.selectOption({label:(await pick.locator('option').allInnerTexts()).find(t=>/RB 18/.test(t))});
   assert.equal(await page.evaluate(()=>document.activeElement.id),id,'focus stays on the slot');assert.match(await page.locator('.gd-staged').innerText(),/Test RB 18/);await clean('staged');
   await page.click('#gd-review');await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();
   const [[action,args]]=await page.evaluate(()=>window.asked);assert.equal(action,'lineup');assert.equal(new Set(args.starters).size,18);assert.ok(args.starters.includes('9118'));
   await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).last().click();await page.getByRole('button',{name:'Undo changes'}).click();assert.match(await page.locator('.gd-staged').innerText(),/No changes yet/);
   await connect(page,{mine:ids[2],games:false});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/lineup';});await page.getByText(/Game times didn’t load/).waitFor();assert.equal(await page.locator('.gd-edit select').count(),0,'no change without game times');
   await connect(page,{mine:ids[2],fid:ids[0]});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/lineup';});await page.getByText(/looking at another team/).waitFor();assert.equal(await page.locator('.gd-edit select').count(),0);
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

// Prime Time in a real browser: the Week 16 demonstration played from the saved plays, and this week from MFL's scores alone. Nothing is asked of any other site and nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {readPinnedProjection} from '../../scripts/lib/hosted_snapshot.mjs';
import {readPrimeReplay} from '../../scripts/lib/prime_replay_snapshot.mjs';
import {gameDayWeek,open,update} from './game_day_week.mjs';
import {APP} from '../lib/files.mjs';
const tools=loadTools(),skip=!tools,DESK=[1440,900],PHONE=[375,812],SMALL=[320,700],book=readPrimeReplay();
const launch=()=>tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
async function on(browser,[width,height],theme,start,run,opts={}){
 const w=opts.week??null,server=createLocalPreview(w?w.s:readPinnedProjection(APP),{commit:'f'.repeat(40)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,page=await browser.newPage({viewport:{width,height},reducedMotion:opts.still?'reduce':'no-preference'}),errors=[],outside=[];
 page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))outside.push(r.url());});
 const clean=async what=>{await page.waitForTimeout(950);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+what+' is wider than the screen');assert.deepEqual(await runAxe(page,tools.axeSource),[],width+' '+theme+' '+what);assert.doesNotMatch(await page.locator('body').innerText(),/undefined|NaN|\[object|null/,what);
  if(width<600)assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.pt-replay button:not(.pt-name),.pt-page button:not(.pt-name),.pt-page select')].filter(b=>b.offsetParent).filter(b=>b.getBoundingClientRect().height<43.5).map(b=>b.className+' '+b.textContent)),[],what+': a button under 44 px');};
 try{if(w)await open(page,base,w,{theme,hash:start});else{await page.emulateMedia({colorScheme:theme});await page.goto(base+'/'+start);}await page.locator('.pt-stage').waitFor();await run({page,clean,w});assert.deepEqual([errors,outside],[[],[]]);}
 finally{await page.close();await new Promise(r=>{server.closeAllConnections();server.close(r);});}
}
const REPLAY='#/game-day/prime-time/replay',jump=async(page,words)=>{const v=await page.locator('#pt-jump option').filter({hasText:words}).first().getAttribute('value');await page.locator('#pt-jump').selectOption(v);};
for(const [size,theme] of [[DESK,'light'],[DESK,'dark'],[PHONE,'light'],[SMALL,'dark']])test('the demonstration at '+size[0]+' px, '+theme+': the big spot, its field, the lists and a correction',{skip,timeout:90000},async()=>{
 const browser=await launch();try{await on(browser,size,theme,REPLAY,async({page,clean})=>{
  const stage=page.locator('.pt-stage'),phone=size[0]<700;assert.match(await page.locator('.pt-demo').innerText(),/Demonstration.*already final/);assert.match(await stage.innerText(),/takes the lead/);assert.equal(await stage.locator('svg.pt-field').count(),1);assert.ok((await stage.locator('figcaption').innerText()).length>20);await clean('opened');
  await jump(page,'Changed on review');const said=(await stage.innerText()).replace(/\s+/g,' ');assert.match(said,/Changed on review.*Jahmyr Gibbs.*First scored \+0\.7 Now −1\.5 Change −2\.2/);
  await page.getByRole('button',{name:'Scoring details'}).click();const box=page.getByRole('dialog');assert.match(await box.innerText(),/Fumble lost/);await clean('details');await box.getByRole('button',{name:'Close'}).click();assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Scoring details');
  if(phone){for(const [tab,sel] of [['Matchups','.pt-p-strip'],['All-Play','.pt-p-race'],['NFL games','.pt-p-games'],['Plays','.pt-main']]){await page.getByRole('radio',{name:tab,exact:true}).click();for(const s of ['.pt-p-strip','.pt-p-race','.pt-p-games','.pt-main'])assert.equal(await page.locator(s).isVisible(),s===sel,tab+' '+s);await clean(tab);}}
  else assert.equal(await page.locator('.pt-p-strip .pt-match').count(),6);
 });}finally{await browser.close();}
});
test('every score on the page is the sum of its starters, and at the end they are MFL’s finals',{skip,timeout:90000},async()=>{
 const browser=await launch();try{await on(browser,DESK,'light',REPLAY,async({page})=>{
  await page.locator('#pt-range').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});const finals=Object.assign({},...Object.values(book.games).map(g=>g.finals)),want={};for(const [id,[, , ,team,starts]] of Object.entries(book.people))if(starts&&finals[id]!==undefined)want[team]=(want[team]??0)+Math.round(finals[id]*10);
  const got=await page.locator('.pt-p-race tbody tr td:nth-child(3) b').allInnerTexts();assert.deepEqual(got.map(Number),Object.values(want).map(n=>n/10).sort((a,b)=>b-a));assert.match(await page.locator('.pt-p-games').innerText(),/Final/);assert.equal(await page.locator('.pt-gamelist > li').count(),16);assert.equal(await page.locator('.pt-checks').count(),0,'the commissioner’s list isn’t shown to owners');
  await page.getByRole('radio',{name:'Season'}).click();const season=await page.locator('.pt-p-race tbody tr').first().innerText();assert.match(season,/\d+–\d+/);assert.match(await page.locator('.pt-p-race thead').innerText(),/Weeks 1–15[\s\S]*With this week/);
 });}finally{await browser.close();}
});
test('filters, one matchup, one NFL game, the bench and a player’s points down to the play',{skip,timeout:90000},async()=>{
 const browser=await launch();try{await on(browser,DESK,'light',REPLAY,async({page,clean})=>{
  const list=page.locator('.pt-list > li'),marks=()=>page.locator('.pt-list .pt-when small:nth-child(2)').allInnerTexts();
  await page.locator('#pt-game').selectOption('CLE-BAL');assert.ok((await marks()).every(t=>t==='CLE–BAL'));await page.locator('.pt-gamelist .pt-game[aria-pressed="true"]').click();assert.equal(await page.locator('#pt-game').inputValue(),'');
  await page.locator('#pt-big').check();assert.equal(await list.count(),await page.locator('.pt-list > .is-big').count());await page.locator('#pt-big').uncheck();
  assert.equal(await page.locator('.pt-list .is-bench').count(),0);await page.locator('#pt-bench').check();assert.ok(await page.locator('.pt-list .is-bench').count()>0);await page.locator('#pt-bench').uncheck();
  await page.getByRole('radio',{name:'My franchise'}).click();assert.equal(await list.count(),await page.locator('.pt-list > .is-mine').count());
  await page.locator('.pt-p-strip .pt-match').nth(2).click();assert.equal(await page.locator('.pt-pair section').count(),2);assert.equal(await page.locator('.pt-pair li').count(),36);await clean('one matchup');await page.getByRole('button',{name:'Show everyone'}).click();assert.equal(await page.locator('.pt-pair').count(),0);
  const button=page.locator('.pt-starters .pe-open').first(),points=await button.innerText();await button.click();const box=page.getByRole('dialog');await box.locator('.pe-kinds').waitFor();assert.equal(await box.locator('.pe-sum b').innerText(),points);await box.locator('.pe-kinds summary').first().click();assert.ok(await box.locator('.pe-kinds li').count()>0);await clean('points');
 });}finally{await browser.close();}
});
test('playing: new plays never move what is being read, Catch Up brings them, and leaving stops the clock',{skip,timeout:90000},async()=>{
 const browser=await launch();try{await on(browser,DESK,'light',REPLAY,async({page})=>{
  await page.locator('#pt-speed').selectOption('120');await page.locator('.pt-p-feed').evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY+300));const first=await page.locator('.pt-list > li').first().getAttribute('data-key');
  await page.evaluate(()=>document.getElementById('pt-play').click());await page.locator('.pt-catch').waitFor();assert.equal(await page.locator('.pt-list > li').first().getAttribute('data-key'),first);assert.match(await page.locator('.pt-catch').innerText(),/^Catch Up: \d+ new$/);
  await page.evaluate(()=>document.getElementById('pt-play').click());await page.locator('.pt-catch').click();assert.equal(await page.locator('.pt-catch').count(),0);assert.notEqual(await page.locator('.pt-list > li').first().getAttribute('data-key'),first);
  const at=await page.locator('.pt-now').innerText();await page.waitForTimeout(1300);assert.equal(await page.locator('.pt-now').innerText(),at,'paused');
 });
 await on(browser,DESK,'light',REPLAY,async({page})=>{await page.getByRole('button',{name:'Next big moment'}).click();assert.equal(await page.locator('.pt-kick').evaluate(e=>getComputedStyle(e).animationName),'none','less motion is respected');},{still:true});
 }finally{await browser.close();}
});
test('this week: MFL’s score changes become moments with no play named, and My matchup is still here',{skip,timeout:90000},async()=>{
 const browser=await launch();try{for(const size of [DESK,PHONE])await on(browser,size,'light','#/game-day/prime-time',async({page,clean,w})=>{
  assert.match(await page.locator('.pt-stage').innerText(),/Watching MFL’s scores/);assert.equal(await page.locator('.pt-entry').count(),0);await clean('watching');
  let who;{const t=w.liveRead.data.games.flat()[0],p=t.players.find(p=>p.starter&&p.points!==null);who=w.reads.rosters.teams.flatMap(x=>x.players).find(x=>x.id===p.id).name;p.points=Math.round((p.points+6.1)*10)/10;t.score=Math.round((t.score+6.1)*10)/10;w.liveRead.readAt+=10000;}await update(page,w);
  await page.locator('.pt-entry').first().waitFor();const words=(await page.locator('.pt-entry').first().innerText()).replace(/\s+/g,' ');assert.ok(words.includes(who));assert.match(words,/Up to \d+\.\d.*\+6\.1/);assert.doesNotMatch(words,/catch|run|pass|tackle|touchdown/i);assert.equal(await page.locator('.pt-field').count(),0);
  await page.locator('.pt-more').first().click();assert.match(await page.locator('.pt-detail').innerText(),/MFL gives points, not the play behind them/);await clean('a change');
  await page.getByRole('radio',{name:'My matchup',exact:true}).first().click();await page.locator('.gd-prime-view').waitFor();await clean('my matchup');
 },{week:gameDayWeek({stage:'live',opponents:1})});}finally{await browser.close();}
});

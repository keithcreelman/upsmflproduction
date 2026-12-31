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
  const stage=page.locator('.pt-stage'),phone=size[0]<700;assert.match(await page.locator('.pt-demo').innerText(),/Demonstration.*These scores are (?:final|unofficial)/);assert.match(await stage.innerText(),/takes the lead/);assert.equal(await stage.locator('svg.pt-field').isVisible(),!phone,'a phone keeps the drawing for the details');await clean('opened');
  await jump(page,'Changed on review');const said=(await stage.innerText()).replace(/\s+/g,' ');assert.match(said,/Changed on review.*Jahmyr Gibbs.*First scored \+0\.7 Now −1\.5 Change −2\.2/);
  await page.getByRole('button',{name:'Play and scoring'}).click();const box=page.getByRole('dialog');assert.match(await box.innerText(),/Fumble lost/);assert.equal(await box.locator('svg.pt-field').isVisible(),true);assert.ok((await box.locator('figcaption').innerText()).length>20);await clean('details');await box.getByRole('button',{name:'Close'}).click();assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Play and scoring');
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

// ---------- found by the independent review of December 30, 2026 ----------
const bump=(w,n,skip=0)=>{const list=w.liveRead.data.games.flat().flatMap(t=>t.players.filter(p=>p.starter&&p.points!==null).map(p=>[t,p])).slice(skip,skip+n);for(const [t,p] of list){p.points=Math.round((p.points+3.1)*10)/10;t.score=Math.round((t.score+3.1)*10)/10;}w.liveRead.readAt+=10000;};
test('this week: a new score never moves the reader or rebuilds a menu, and a player who leaves every roster keeps his moments',{skip,timeout:90000},async()=>{
 const browser=await launch();try{for(const size of [DESK,PHONE])await on(browser,size,'light','#/game-day/prime-time',async({page,w,clean})=>{
  for(let i=0;i<4;i++){bump(w,40,i*3);await update(page,w);}await page.locator('.pt-entry').nth(12).evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-150));
  const at=()=>page.evaluate(()=>{const e=window.on??=[...document.querySelectorAll('.pt-entry')].find(e=>e.getBoundingClientRect().top>=0).dataset.key;return Math.round(document.querySelector('.pt-entry[data-key="'+e+'"]').getBoundingClientRect().top);}),was=await at();await page.evaluate(()=>{window.menu=document.getElementById('pt-game');});
  bump(w,40,5);await update(page,w);await page.locator('.pt-catch').waitFor();assert.ok(Math.abs(await at()-was)<=1,'the entry being read stayed where it was');assert.equal(await page.evaluate(()=>window.menu===document.getElementById('pt-game')&&window.menu.isConnected),true);
  // a button that floats over a list always covers part of whatever is under it, until the next scroll; nothing else may be wrong, and it is itself full size
  await page.waitForTimeout(950);const under=(await runAxe(page,tools.axeSource)).flatMap(x=>x.nodes.map(n=>x.id+' '+n));assert.ok(under.every(n=>/^target-size .*\.pt-name/.test(n)&&/partially obscured/.test(n)),under.join('\n'));assert.ok(await page.locator('.pt-catch').evaluate(e=>e.getBoundingClientRect().height)>=(size===PHONE?43.5:24));
  await page.locator('.pt-catch-row').evaluate(e=>{e.style.visibility='hidden';});await clean('reading');
  await page.evaluate(()=>window.scrollTo(0,0));bump(w,5);await update(page,w);assert.equal(await page.locator('.pt-catch').count(),0,'at the top the newest shows by itself');
  const gone=w.liveRead.data.games.flat()[0].players.find(p=>p.starter&&p.points!==null).id;for(const t of w.reads.rosters.teams){t.players=t.players.filter(p=>p.id!==gone);t.starters=t.starters.filter(x=>x!==gone);}for(const t of w.liveRead.data.games.flat())t.players=t.players.filter(p=>p.id!==gone);w.liveRead.readAt+=10000;await update(page,w);assert.ok(await page.locator('.pt-entry').count()>0);await clean('after he left');
 },{week:gameDayWeek({stage:'live',opponents:1})});}finally{await browser.close();}
});
test('this week: scores that can’t be read are not shown as 0, and a team with no opponent has its own',{skip,timeout:90000},async()=>{
 const browser=await launch();try{
  await on(browser,DESK,'light','#/game-day/prime-time',async({page})=>{await page.getByRole('radio',{name:'The league',exact:true}).click().catch(()=>{});assert.match(await page.locator('.pt-stage').innerText(),/can’t be read right now/);const race=await page.locator('.pt-p-race tbody').innerText();assert.doesNotMatch(race,/\d+\.\d|High/);assert.match(race,/not known/);assert.doesNotMatch(await page.locator('.pt-p-strip').innerText(),/0\.0|Level/);},{week:gameDayWeek({feed:'down'})});
  const w=gameDayWeek({stage:'live',opponents:1}),d=w.liveRead.data,g=d.games.find(g=>g.some(t=>t.id===w.me)),score=g.find(t=>t.id===w.me).score;d.games=d.games.filter(x=>x!==g);d.withoutOpponent=[...g];w.s.postseason.upcoming=w.s.postseason.upcoming.filter(x=>![x.franchiseA,x.franchiseB].includes(w.me));
  await on(browser,PHONE,'light','#/game-day/prime-time',async({page,clean})=>{assert.ok((await page.locator('.pt-p-mine').innerText()).includes(score.toFixed(1)));await clean('no opponent');await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await page.locator('.gd-phone').waitFor();assert.ok((await page.locator('#gd-band').innerText()).includes(score.toFixed(1)));assert.doesNotMatch(await page.locator('#gd-body').innerText(),/have no live score/);},{week:w});
 }finally{await browser.close();}
});
test('a correction to a play that changes only the bench opens like any other',{skip,timeout:60000},async()=>{
 const browser=await launch();try{await on(browser,DESK,'light',REPLAY,async({page})=>{const said=await page.evaluate(async()=>{
  const {createWorld}=await import('/js/plays/world.js'),{PrimePage,freshUi}=await import('/js/components/game_day/prime/page.js'),now=await import('/js/data/league_now.js');
  const w=createWorld({week:16,teams:['0001','0003'],pairs:[],people:{2:{name:'Runner',pos:'RB',team:'SF',franchise:'0003',starter:true},5:{name:'Bench',pos:'LB',team:'KC',franchise:'0001',starter:false}},games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0}],rules:[{pos:['LB'],ev:'TK',lo:0,hi:99,pts:'*1.3',th:0},{pos:['LB'],ev:'AS',lo:0,hi:99,pts:'*0.8',th:0},{pos:['RB'],ev:'RS',lo:0,hi:99,pts:'6',th:0}]});
  const ui={...freshUi(),bench:true},page=PrimePage({ui,id:'0001',snapshot:now.LEAGUE,onPoints(){},quiet:()=>'',empty:()=>''}),at=x=>({id:'td',game:'SF-KC',seq:1,at:10,q:2,clock:'2:00',kind:'run',off:'SF',away:'SF',home:'KC',td:true,...x});document.body.append(page.node);
  w.play(at({credits:[['2','RS',5],['5','AS',1]]}),50);page.show(w);w.play(at({review:true,credits:[['2','RS',5],['5','TK',1]]}),700);ui.stage={key:w.items().at(-1).key,since:performance.now(),asked:true};page.show(w);const t=page.node.querySelector('.pt-stage').innerText;page.node.remove();return t;});assert.match(said,/Bench/);});}finally{await browser.close();}
});

// ---------- the direction of December 30, 2026, after the Phase 3 review ----------
test('the scoreboard stands beside the moment, a moment can be held and stepped through, and the page never moves on by itself while it is',{skip,timeout:90000},async()=>{
 const browser=await launch();try{for(const [size,theme] of [[DESK,'light'],[SMALL,'dark']])await on(browser,size,theme,REPLAY,async({page,clean})=>{
  const stage=page.locator('.pt-stage'),key=()=>stage.getAttribute('data-key'),press=name=>page.getByRole('button',{name,exact:true}).click();
  if(size===DESK){const [a,b]=await Promise.all([stage.boundingBox(),page.locator('.pt-board').boundingBox()]);assert.ok(b.x>=a.x+a.width&&Math.abs(b.y-a.y)<60&&b.y+b.height<900,'the moment, its field and all six games are in the first screen');assert.equal(await stage.locator('svg.pt-field').isVisible(),true);}
  await press('Hold');const held=await key();assert.match(await page.locator('.pt-stage-tools').innerText(),/Held\. Nothing newer yet/);await clean('held');
  await page.locator('#pt-speed').selectOption('120');await page.locator('#pt-play').click();await page.waitForFunction(()=>/Held\. [1-9]/.test(document.querySelector('.pt-stage-tools').innerText),null,{timeout:30000});await page.locator('#pt-play').click();assert.equal(await key(),held);assert.match(await page.locator('.pt-stage-tools').innerText(),/Held\. [1-9]\d* newer big moment/);
  await press('Later ›');const later=await key();assert.notEqual(later,held);await press('‹ Earlier');assert.equal(await key(),held);assert.equal(await page.evaluate(()=>document.activeElement.textContent),'‹ Earlier','the reader’s place on the control is kept');
  await press('Back to the latest');assert.notEqual(await key(),held);assert.equal(await page.locator('.pt-stage-tools [role="status"]').count(),0);
 });}finally{await browser.close();}
});
test('back after a while: what changed, the biggest moments, and where the list was left',{skip,timeout:90000},async()=>{
 const browser=await launch();try{for(const [size,theme] of [[DESK,'dark'],[PHONE,'light']])await on(browser,size,theme,REPLAY,async({page,clean})=>{
  await page.getByRole('button',{name:'Skip an hour'}).click();const away=page.locator('.pt-away');await away.waitFor();const said=(await away.innerText()).replace(/\s+/g,' ');assert.match(said,/^Since \w+ \d+:\d\d [AP]M/);assert.match(said,/Your matchup/);assert.match(said,/scoring plays since then/);assert.ok(await away.locator('li').count()<=4);
  assert.equal(await page.locator('.pt-left-off').count()<=1,true);await clean('away');await away.locator('li button').first().click();await page.getByRole('dialog').waitFor();await page.getByRole('dialog').getByRole('button',{name:'Close'}).click();
  await away.getByRole('button',{name:'Done'}).click();assert.equal(await away.count(),0);
 });}finally{await browser.close();}
});
const leap=(w,by)=>{const t=w.liveRead.data.games.flat().find(t=>t.id!==w.me&&t.players.some(p=>p.starter&&p.points!==null)),p=t.players.find(p=>p.starter&&p.points!==null);p.points=Math.round((p.points+by)*10)/10;t.score=Math.round((t.score+by)*10)/10;w.liveRead.readAt+=10000;return w.reads.rosters.teams.flatMap(x=>x.players).find(x=>x.id===p.id).name;};
test('an alert on My Matchup opens Prime Time at that moment, an ordinary score raises none, and the four pages keep the week and the matchup between them',{skip,timeout:90000},async()=>{
 const browser=await launch();try{for(const size of [DESK,PHONE])await on(browser,size,'light','#/game-day/prime-time',async({page,w,clean})=>{
  const go=async(h,sel)=>{await page.evaluate(x=>{location.hash=x;},h);await page.locator(sel).first().waitFor();};
  leap(w,0.2);await update(page,w);await go('#/game-day/my-matchup','#gd-band');assert.equal(await page.locator('.gd-alert').count(),0,'0.2 points interrupt nobody');
  const who=leap(w,33);await update(page,w);const line=page.locator('.gd-alert');await line.waitFor();assert.match(await line.innerText(),/\+33\.0|takes the lead|high score/);await clean('an alert');
  await line.getByRole('link',{name:'See it in Prime Time'}).click();await page.locator('.pt-stage').waitFor();assert.ok((await page.locator('.pt-stage').innerText()).includes(who));assert.match(await page.locator('.pt-stage-tools').innerText(),/Back to the latest/);
  await go('#/game-day/scoreboard/week-'+w.week+'/all-play','.gd-allplay,.gd-allplay-list');const all=(await page.locator('#gd-body').innerText()).replace(/\s+/g,' ');assert.match(all,/This week so far: \d+–\d+\. Projected this week: \d+–\d+/);assert.match(all,/Playoff weeks count in the season All-Play record\. The seeds are set by the regular season only/);assert.match(all,/the record is final once MFL closes the week/);assert.match(all,/weekly high score is open to all 12 teams/);assert.equal(await page.locator('.gd-allplay tbody tr,.gd-allplay-list > li').count(),12);await clean('all-play');
  const g=w.s.postseason.upcoming.find(x=>![x.franchiseA,x.franchiseB].includes(w.me));await go('#/game-day/prime-time/week-'+w.week+'/game-'+g.franchiseA+'-'+g.franchiseB,'.pt-pair section');assert.equal(await page.locator('.pt-pair section').count(),2);await clean('one matchup');
  await page.locator('.pt-pair').getByRole('link',{name:'Scoreboard'}).click();await page.waitForFunction(k=>location.hash.startsWith('#/game-day/scoreboard/week-'+k),w.week);
 },{week:gameDayWeek({stage:'live',opponents:1})});}finally{await browser.close();}
});

test('any alert can be opened and stepped from, a milestone names the player who reached it, and the summary counts what the list shows',{skip,timeout:90000},async()=>{
 const browser=await launch();try{await on(browser,DESK,'light',REPLAY,async({page})=>{
  const got=await page.evaluate(async()=>{
   const [{replayBook,createReplay},{PrimePage,freshUi},{alertOf,milestones},{LEAGUE},{summary,look},{shown},{AlertLine}]=await Promise.all(['plays/replay','components/game_day/prime/page','plays/moments','data/league_now','components/game_day/prime/away','components/game_day/prime/feed','components/game_day/prime/alert_line'].map(f=>import('/js/'+f+'.js')));
   const book=await replayBook(),r=createReplay(book),items=[...r.go(r.to).items()],id='0008',nth=x=>items.findIndex(i=>i.key===x.key),out={steps:[],names:[],counts:[]};
   for(const i of items.filter(i=>alertOf(i,id)&&!i.significant).slice(0,4)){const w=r.go(i.at+3600),bigs=w.items().filter(x=>x.significant&&!x.changed),p=PrimePage({ui:{...freshUi(),hold:i.key},id,snapshot:LEAGUE,onPoints(){},quiet:()=>'',empty:()=>''});document.body.append(p.node);p.show(w);
    out.steps.push([p.node.querySelector('[data-fk="pt-step-on"]').disabled,!bigs.some(x=>nth(x)>nth(i)),p.node.querySelector('[data-fk="pt-step-back"]').disabled,!bigs.some(x=>nth(x)<nth(i))]);p.node.remove();}
   for(const i of items.filter(i=>alertOf(i,id)==='milestone')){const w=r.go(i.at),line=AlertLine({world:w,id,href:'#',onOpen(){}}),m=milestones(i)[0];if(m.player)out.names.push([line.textContent,w.people[m.player].name]);}
   for(const k of [200,600,1100]){const at=items[k].at,from=look(r.go(at)),w=r.go(at+3600);out.counts.push([summary(w,id,from)?.count,shown(w,freshUi(),id).filter(i=>i.at>at).length]);}
   const w=r.go(items[600].at),same=look(w);out.quiet=summary(w,id,same);return out;});
  assert.ok(got.steps.length>1);for(const [on,noNewer,back,noOlder] of got.steps){assert.equal(on,noNewer);assert.equal(back,noOlder);}
  assert.ok(got.names.length>3);for(const [text,name] of got.names)assert.ok(text.includes(name),text+' should name '+name);for(const [said,listed] of got.counts)assert.equal(said,listed);assert.equal(got.quiet,null,'only “Still ahead” is no summary');
 });}finally{await browser.close();}
});

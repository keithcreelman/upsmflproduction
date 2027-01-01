// The approved Game Day screens on one made-up week, in a real browser: before kickoff, live, final, no scores, old scores; one, two and three opponents;
// the shared lineup draft from first change to the last step before sending. Nothing is requested outside this machine and nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {gameDayWeek,open,update} from './game_day_week.mjs';
const tools=loadTools(),skip=!tools,DESK=[1440,900],PHONE=[375,812];
const launch=()=>tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
/** One page on one made-up week. */
async function withPage(browser,spec,opts,run){
 const w=gameDayWeek(spec);opts.change?.(w);const server=createLocalPreview(w.s,{commit:'f'.repeat(40)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,[width,height]=opts.size??DESK;
 const page=await browser.newPage({viewport:{width,height}}),errors=[],outside=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))outside.push(r.url());});
 const main=page.locator('main'),k=key=>page.locator('[data-fk="'+key+'"]'),at=JSON.stringify(spec)+' '+width+' '+(opts.theme??'light')+' '+(opts.hash??'');
 const clean=async(what,sel=undefined)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),at+' '+what+' is wider than the screen');assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('table.gd-compare')].filter(t=>{const box=t.parentElement;return t.getBoundingClientRect().right>Math.min(innerWidth,box.getBoundingClientRect().right)+1;}).map(t=>t.caption?.textContent)),[],at+' '+what+': a comparison is cut off');assert.deepEqual(await runAxe(page,tools.axeSource,sel),[],at+' '+what);assert.doesNotMatch(await main.innerText(),/undefined|NaN|\[object|win chance|win probability/i,at+' '+what);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#gd-body *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.getBoundingClientRect().width>2&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className+' '+e.textContent.slice(0,20))),[],at+' '+what+': text under 12 px');};
 try{await open(page,base,w,opts);await run({page,w,main,k,clean,at,base});assert.deepEqual([errors,outside],[[],[]],at);assert.equal(await page.evaluate(()=>window.sends),opts.pressed??0,at+': the send step is reached only by the owner’s own press');}
 finally{await page.close();await new Promise(r=>{server.closeAllConnections();server.close(r);});}
}
const text=l=>l.innerText().then(t=>t.replace(/\s+/g,' '));
const optimal=async page=>{await page.click('#gd-optimal');await page.getByRole('dialog').getByRole('button',{name:/^Add \d changes? to my draft$/}).click();};

test('Every Game Day view in every state of a week, at five widths, in light and dark: no accessibility finding, no overflow, nothing under 12 px',{skip,timeout:600000},async()=>{
 const browser=await launch();
 try{
  const states=[{stage:'before'},{stage:'live',opponents:2},{stage:'live',opponents:3},{stage:'live'},{feed:'down'},{feed:'stale'},{stage:'final'},{stage:'live',opponents:1,playoffs:false}],sizes=[DESK,[1280,900],[1024,800],PHONE,[320,700]];
  // every state at 1440, at one narrower desktop width and at one phone width; every width and both themes meet at least four states
  const runs=states.flatMap((spec,i)=>[[spec,sizes[0],i%2],[spec,sizes[1+i%2],(i+1+(i>>2))%2],[spec,sizes[3+(i>>1)%2],(i>>2)%2]]),visit=([spec,size,dark])=>{
   const theme=dark?'dark':'light',phone=size[0]<700;
   return withPage(browser,spec,{size,theme},async({page,k,clean})=>{
    await clean('My Matchup');if(phone){await k('gd-show:mine').click();await clean('only mine');}
    await page.getByRole('link',{name:'Prime Time',exact:true}).click();await page.getByRole('radio',{name:'My matchup',exact:true}).first().click();await page.locator('.gd-prime-view').waitFor();await clean('Prime Time');await page.getByRole('link',{name:'My Matchup',exact:true}).click();
    await page.locator('#gd-h-lineup').waitFor();await clean('Lineup');if(spec.stage!=='final'){await k('gd-tab:ahead').click();await clean('Weeks Ahead');await k('gd-tab:week').click();}
    await page.getByRole('link',{name:'Scoreboard',exact:true}).click();await k('gd-board:By game').waitFor();await clean('Scoreboard');await page.locator('.gd-board-list button,.gd-open-team').first().click();await clean('a team open');
    for(const v of ['By game','By division']){await k('gd-board:'+v).click();await clean(v);}
   });
  };
  for(let i=0;i<runs.length;i+=4)await Promise.all(runs.slice(i,i+4).map(visit));
 }finally{await browser.close();}
});

test('A team without a game this week sets its lineup like any other, from nobody submitted or from eighteen',{skip},async()=>{
 const browser=await launch(),shots=process.env.UPS_SHOTS;
 try{for(const empty of [true,false])for(const size of [DESK,PHONE,[320,700]]){
  // this owner’s game is taken off the schedule; MFL then lists the two teams beside the games
  const change=w=>{const d=w.liveRead.data,g=d.games.find(g=>g.some(t=>t.id===w.me));d.games=d.games.filter(x=>x!==g);d.withoutOpponent=[...g];w.s.postseason.upcoming=w.s.postseason.upcoming.filter(x=>![x.franchiseA,x.franchiseB].includes(w.me));if(empty)w.reads.rosters.teams.find(t=>t.id===w.me).starters=[];};
  await withPage(browser,{stage:'before'},{size,hash:'#/game-day/my-matchup',change},async({page,main,clean,at})=>{
   await page.locator('#gd-h-lineup').waitFor();assert.doesNotMatch(await text(main),/isn’t available right now|couldn’t be matched/,at);await clean('no game, Lineup');if(shots)await page.screenshot({path:shots+'/nogame_'+(empty?'empty':'set')+'_'+size[0]+'.png'});
   await page.click('#gd-optimal');const add=page.getByRole('dialog').getByRole('button',{name:/^Add \d+ changes? to my draft$/});if(empty)assert.match(await add.innerText(),/18/,at);await add.click();
   assert.match(await text(main),empty?/18 changes not saved/:/changes? not saved/,at);await page.locator('#gd-optimal').evaluate(e=>e.scrollIntoView({block:'center'}));await clean('no game, a draft');if(shots)await page.screenshot({path:shots+'/nogame_'+(empty?'empty':'set')+'_draft_'+size[0]+'.png'});
   await page.click('#gd-review');await page.getByRole('dialog').getByRole('heading',{name:/^Review Week 16 lineup$/}).waitFor();if(shots)await page.screenshot({path:shots+'/nogame_'+(empty?'empty':'set')+'_review_'+size[0]+'.png'});
  });
 }
 // some games are on: whoever has kicked off is locked, and everyone else can still be put in
 await withPage(browser,{stage:'live'},{hash:'#/game-day/my-matchup',change:w=>{const d=w.liveRead.data,g=d.games.find(g=>g.some(t=>t.id===w.me));d.games=d.games.filter(x=>x!==g);d.withoutOpponent=[...g];w.s.postseason.upcoming=w.s.postseason.upcoming.filter(x=>![x.franchiseA,x.franchiseB].includes(w.me));w.reads.rosters.teams.find(t=>t.id===w.me).starters=[];}},async({page,main})=>{
  await page.locator('#gd-h-lineup').waitFor();assert.match(await text(main),/0 of 18 set/);assert.ok(await main.getByRole('button',{name:/^(Choose|Start)/}).count()>0);if(shots)await page.screenshot({path:shots+'/nogame_live.png'});
 });
 }finally{await browser.close();}
});

test('Closing a player’s panel puts focus back on his name, though the page is drawn again as it widens',{skip},async()=>{
 const browser=await launch();
 try{await Promise.all([DESK,[1280,900],[1024,800],PHONE].map(size=>withPage(browser,{},{size},async({page,at})=>{
  const name=page.locator('main button[data-player]').nth(2),who=await name.innerText();await name.click();await page.locator('.pp-nm').first().waitFor();await page.waitForTimeout(300);await page.keyboard.press('Escape');
  await page.locator('.pp-nm').first().waitFor({state:'detached'});await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>document.activeElement.innerText),who,at);
 })));}finally{await browser.close();}
});

test('My Matchups shows your score once, every opponent beside it, and each kind of number by its own name',{skip},async()=>{
 const browser=await launch();
 try{
  for(const opponents of [1,2,3])await withPage(browser,{opponents,playoffs:false},{},async({page,w,main})=>{
   const all=w.liveRead.data.games,mine=all.flat().find(t=>t.id===w.me),foes=all.filter(g=>g.some(t=>t.id===w.me)).map(g=>g.find(t=>t.id!==w.me)),band=page.locator('#gd-band');
   assert.equal(await band.getByText(mine.score.toFixed(1),{exact:true}).count(),1,'your score is there once');for(const f of foes)assert.equal(await band.getByText(f.score.toFixed(1),{exact:true}).count(),1);
   assert.equal(await band.locator('.gd-card').count(),opponents);assert.match(await text(band),/Projected final \d+\.\d/);assert.match(await text(band),/\d+ playing · \d+ to play/);
   if(opponents>1){await band.locator('.gd-card').nth(1).click();assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-pressed')),'true','focus stays on the opponent picked');
    assert.equal(await band.locator('.gd-card').nth(1).getAttribute('aria-pressed'),'true');}
   const heads=await page.locator('.gd-slots thead').innerText();assert.match(heads,/Points/);assert.match(heads,/Projected finish/);assert.doesNotMatch(heads,/Projected remaining/,'off until turned on');
   await page.check('#gd-remaining');assert.match(await page.locator('.gd-slots thead').innerText(),/Projected remaining/);assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-remaining');assert.equal(await page.evaluate(()=>localStorage.getItem('ups2.f0.gameday.remaining')),'true','kept in this browser');
   assert.ok(await page.locator('.gd-slots .pp-face').count()>0,'headshots stand in the lineup');await page.uncheck('#gd-headshots');assert.equal(await page.locator('.gd-slots img,.gd-slots .pp-face').count(),0,'and can be hidden');assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-headshots');await page.check('#gd-headshots');assert.match(await page.locator('#gd-about').evaluate(n=>n.textContent),/MFL can leave an injury listing up after the game it was for/);assert.match(await page.locator('.gd-slots .pp-code[title]').first().getAttribute('title'),/MFL can leave a listing up/);assert.match(await text(main),/Live Scores as of/);
  });
  await withPage(browser,{stage:'before'},{},async({page})=>{const band=await text(page.locator('#gd-band'));assert.match(band,/Not started/);assert.doesNotMatch(band,/(^| )0\.0( |$)/,'not started isn’t 0.0');});
  await withPage(browser,{feed:'down'},{},async({page,main})=>{assert.match(await text(main),/Live scores aren’t available right now\./);const band=await text(page.locator('#gd-band'));assert.match(band,/Not available/);assert.doesNotMatch(await text(main),/(^| )0\.0( |$)/,'a failed read is never 0');assert.doesNotMatch(band,/Not started|Final/,'a failed read says nothing about the games');});
  await withPage(browser,{feed:'stale'},{},async({page,w,main})=>{const mine=w.liveRead.data.games.flat().find(t=>t.id===w.me);assert.match(await text(main),/Scores are out of date\. These are from 2:31 PM ET\./);const band=await text(page.locator('#gd-band'));assert.ok(band.includes(mine.score.toFixed(1)),'the last good score stays');assert.match(band,/From 2:31 PM ET/);assert.doesNotMatch(await text(page.locator('.kit-head')),/\bLive\b/);});
  // a finished week: scores, benches and hindsight, and nothing about a projection or an edit
  await withPage(browser,{stage:'live'},{},async({page,main})=>{await page.selectOption('#gd-week','15');await page.locator('#gd-h-hindsight').waitFor();const t=await text(main);assert.match(t,/Best lineup, in hindsight/);assert.match(t,/Nobody could know this before kickoff/);assert.doesNotMatch(await text(page.locator('.gd-slots')),/Projected/);assert.equal(await page.locator('#gd-optimal,.gd-pick').count(),0);});
 }finally{await browser.close();}
});

test('the scores and the lineup buttons stay in view while the page scrolls',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{opponents:3},{},async({page,w})=>{
  const pin=page.locator('.gd-pin-in');assert.equal(await pin.isVisible(),false);await optimal(page);await page.evaluate(()=>scrollTo(0,900));await page.locator('.gd-pin-in').waitFor();
  for(const t of w.liveRead.data.games.filter(g=>g.some(t=>t.id===w.me)).flat())assert.ok((await text(pin)).includes(t.score.toFixed(1)));assert.match(await text(pin),/2 changes not saved/);
  for(const sel of ['#gd-optimal','#gd-clear','#gd-review'])assert.ok(await page.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top>=0&&r.bottom<=innerHeight&&e.contains(hit);}),sel+' can be pressed');
 });}finally{await browser.close();}
});

test('nothing on the page draws over the pinned scores, wherever it is scrolled',{skip},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,[320,700]])await withPage(browser,{opponents:3},{size},async({page,at})=>{
  const from=await page.evaluate(()=>{const b=document.querySelector('#gd-band').getBoundingClientRect();return Math.ceil(b.bottom+scrollY)+40;});await page.evaluate(y=>scrollTo(0,y),from);await page.locator('.gd-pin-in').waitFor();
  const over=await page.evaluate(async from=>{const bar=document.querySelector('.gd-pin-in'),found=new Set();
   for(let y=from;y<document.documentElement.scrollHeight-innerHeight;y+=20){scrollTo(0,y);await new Promise(requestAnimationFrame);const r=bar.getBoundingClientRect();if(r.bottom<=0||r.height===0)continue;
    for(const x of [r.left+12,r.left+r.width*.3,r.left+r.width/2,r.right-12])for(const py of [r.top+4,r.top+r.height/2,r.bottom-4]){const e=document.elementFromPoint(x,py);if(e&&!bar.contains(e))found.add(e.tagName+'.'+e.className+' '+e.textContent.slice(0,20));}}
   return [...found];},from);assert.deepEqual(over,[],at);
 });}finally{await browser.close();}
});

test('one draft: it survives tabs, sections, weeks and live updates; Undo and Discard work; the review stops before sending',{skip},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,PHONE])await withPage(browser,{opponents:2},{size,hash:'#/game-day/my-matchup',pressed:1},async({page,w,main,clean})=>{
  const staged=page.locator('.gd-staged'),go=async hash=>{await page.evaluate(h=>{location.hash=h;},hash);await page.waitForFunction(()=>window.__upsReady===true);};
  await page.click('#gd-optimal');const dialog=page.getByRole('dialog');assert.equal(await staged.count(),0,'opening Optimal Lineup changes nothing');await clean('Optimal Lineup');
  const boxes=dialog.getByRole('checkbox');assert.equal(await boxes.count(),2);const full=await text(dialog.locator('.gd-sum'));await boxes.nth(1).uncheck();assert.notEqual(await text(dialog.locator('.gd-sum')),full,'the total is worked out again');assert.match(await text(dialog.locator('.gd-sum')),/with 1 of 2 changes/);
  await dialog.getByRole('button',{name:'Add 1 change to my draft'}).click();const one=await text(staged);assert.match(one,/^1 change not saved In: .* Out: /);
  await page.getByRole('link',{name:'My Matchup',exact:true}).click();await page.locator('#gd-band').waitFor();assert.equal(await text(staged),one,'the same draft in My Matchups');
  await go('#/home');await go('#/game-day');await page.locator('#gd-review').waitFor();assert.equal(await text(staged),one,'and after another section');
  await page.selectOption('#gd-week','10');assert.equal(await staged.count(),0);await page.selectOption('#gd-week','11');assert.equal(await text(staged),one,'and after another week');
  await update(page,w);await page.locator('#gd-review').waitFor();assert.equal(await text(staged),one,'and after a live update');
  await page.click('#gd-clear');assert.match(await text(staged),/^\d+ changes not saved/);assert.match(await text(main),/spots are empty\./);await page.click('#gd-undo');assert.equal(await text(staged),one);assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-undo');
  await page.click('#gd-discard');assert.match(await text(dialog),/Undo your change\?/);await dialog.getByRole('button',{name:'Keep my changes'}).click();assert.equal(await text(staged),one,'the warning comes first');
  assert.equal(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented;}),true,'closing the site with changes waiting asks first');
  await page.click('#gd-review');const review=dialog.filter({hasText:'Nothing has been sent.'});await review.waitFor();await clean('review');assert.match(await text(review),/\(\w+\) for .*\(\w+\) Undo/);await review.getByRole('button',{name:'Continue'}).click();
  await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();const asked=await page.evaluate(()=>window.asked);assert.equal(asked.length,1);assert.equal(asked[0][0],'lineup');assert.equal(new Set(asked[0][1].starters).size,18);
  await dialog.getByRole('button',{name:'Close',exact:true}).last().click();assert.equal(await text(staged),one,'the draft is still here');
  await page.click('#gd-discard');await dialog.getByRole('button',{name:/^Undo (it|all)$/}).click();assert.equal(await staged.count(),0);
  assert.equal(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented;}),false);
 });}finally{await browser.close();}
});

test('Optimal Lineup counts a doubtful or questionable player in full, and his listing sits beside his name',{skip},async()=>{
 const browser=await launch(),listed=(w,rows)=>{w.s.injuries.rows=[...w.s.injuries.rows.filter(r=>r.playerId===w.out.id),...rows];},rows=page=>page.getByRole('dialog').locator('.gd-suggest li').evaluateAll(l=>l.map(li=>({in:li.querySelector('b').textContent.replace(/\s+/g,' ').trim(),codes:li.querySelectorAll('.pp-code').length,line:li.innerText.replace(/\s+/g,' '),gain:li.querySelector('.gd-num').textContent})));
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']]){
  let plain;const other=w=>w.all.find(p=>p.i>=18&&p.i<26&&p.name===plain.map(r=>r.in).find(n=>n!==w.all[19].name));await withPage(browser,{opponents:2},{size,theme,hash:'#/game-day/my-matchup',change:w=>listed(w,[])},async({page})=>{await page.click('#gd-optimal');plain=await rows(page);assert.equal(plain.length,2);});
  await withPage(browser,{opponents:2},{size,theme,hash:'#/game-day/my-matchup',change:w=>listed(w,[{playerId:w.all[19].id,status:'Doubtful',detail:'Knee',expectedReturn:null},{playerId:other(w).id,status:'Questionable',detail:'Hip',expectedReturn:null}])},async({page,w,clean})=>{
   await page.click('#gd-optimal');const got=await rows(page),dialog=await text(page.getByRole('dialog'));
   assert.deepEqual(got.map(r=>r.gain).sort(),plain.map(r=>r.gain).sort(),'the listing changes no gain');const row=name=>got.find(r=>r.in.startsWith(name));
   assert.match(row(w.all[19].name).in,/Doubtful$/);assert.match(row(w.all[19].name).line,/is listed doubtful\. If he doesn’t play, it’s a lineup violation/);assert.match(row(other(w).name).in,/Questionable$/);
   const replaced=got.find(r=>/Replaces a starter listed out/.test(r.line));assert.ok(replaced.codes>=1,'the starter who comes out shows his listing too');assert.match(dialog,/An injury listing is shown and never lowers a projection/);await clean('Optimal Lineup with listings');
  });
 }}finally{await browser.close();}
});

test('Optimal Lineup: a starter MFL has no projection for keeps his spot; a real reason to replace him is shown in place of a gain',{skip},async()=>{
 const browser=await launch(),drop=(w,id)=>{w.s.projections.rows=w.s.projections.rows.filter(r=>r.playerId!==id);};
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']]){
  // nobody else is wrong with him: he stays, by name, though a 15.8-point back sits on the bench
  await withPage(browser,{stage:'before'},{size,theme,hash:'#/game-day/my-matchup',change:w=>drop(w,w.all[1].id)},async({page,w,clean})=>{
   await page.click('#gd-optimal');const dialog=page.getByRole('dialog'),t=await text(dialog),who=w.all[1].name;assert.match(t,new RegExp('MFL has no projection for '+who+', so nobody is suggested in his place'));
   for(const li of await dialog.locator('.gd-suggest li').allInnerTexts())assert.ok(!li.includes(who),li);await clean('kept','.udlg');
  });
  // listed out: replaced, and what that adds isn't known
  await withPage(browser,{stage:'before'},{size,theme,hash:'#/game-day/my-matchup',change:w=>drop(w,w.out.id)},async({page,w,clean})=>{
   await page.click('#gd-optimal');const dialog=page.getByRole('dialog'),row=dialog.locator('.gd-suggest li',{hasText:'No projection for '+w.out.name+', so no gain is shown'});assert.match(await text(row),/Replaces a starter listed out/);assert.equal(await row.locator('.gd-num').innerText(),'');
   assert.match(await text(dialog),new RegExp('can’t be worked out: MFL has no projection for '+w.out.name));assert.doesNotMatch(await text(dialog),/Projected finish [\d.]+ now/);await clean('reason, no gain','.udlg');
  });
 }}finally{await browser.close();}
});

test('Without MFL’s injury list Optimal Lineup is off, says why and can be tried again, this week and later weeks',{skip},async()=>{
 const browser=await launch();
 try{for(const [size,theme,hash] of [[DESK,'light','#/game-day/my-matchup'],[PHONE,'dark','#/game-day/my-matchup'],[[320,700],'light',AHEAD]])await withPage(browser,{stage:'before',opponents:2},{size,theme,hash,fail:['injuries']},async({page,w,main,k,clean})=>{
  if(hash===AHEAD)await ahead(page,k,w.week+1);const button=page.locator('#gd-optimal');await page.locator('#gd-injuries').waitFor();assert.equal(await button.isDisabled(),true);assert.match(await text(main),/Injuries not checked\. MFL’s injury list couldn’t be read.*Optimal Lineup is off until it is\./);assert.ok(size===DESK||(await page.locator('#gd-injuries').boundingBox()).height>=43.5,'a finger can press Try again');await clean('held');
  await page.click('#gd-injuries');await page.waitForFunction(()=>window.readAgain===1);assert.equal(await page.locator('#gd-injuries').isDisabled(),false,'it can be pressed again');
  await update(page,w);if(hash===AHEAD)await ahead(page,k,w.week+1);assert.equal(await page.locator('#gd-injuries').count(),0);assert.equal(await page.locator('#gd-optimal').isDisabled(),false,'the list came back');
 });}finally{await browser.close();}
});

test('A starter listed out whom nobody can replace is called a lineup violation, on the page and in Optimal Lineup',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{stage:'before',opponents:2},{size:PHONE,hash:'#/game-day/my-matchup',change:w=>{w.punter=w.starters.find(p=>p.position==='PN');w.s.injuries.rows.push({playerId:w.punter.id,status:'Out',detail:'Hip',expectedReturn:null});}},async({page,w,main})=>{
  assert.match(await text(main),new RegExp(w.punter.name+' is listed out\\. Starting him is a lineup violation'));await page.click('#gd-optimal');assert.match(await text(page.getByRole('dialog')),new RegExp(w.punter.name+' stays, listed out\\. Starting him is a lineup violation'));
 });}finally{await browser.close();}
});

test('Injured reserve is called a lineup violation; a holdout counts, with his status shown and never as listed out',{skip},async()=>{
 const browser=await launch(),list=(w,id,status)=>w.s.injuries.rows.push({playerId:id,status,detail:null,expectedReturn:null});
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']])await withPage(browser,{stage:'before'},{size,theme,hash:'#/game-day/my-matchup',change:w=>{w.punter=w.starters.find(p=>p.position==='PN');w.hold=w.starters[1];list(w,w.punter.id,'IR-R');list(w,w.hold.id,'Holdout');}},async({page,w,main,clean})=>{
  const bad=await text(page.locator('.gd-callout.is-bad'));assert.match(bad,new RegExp(w.punter.name+' is listed on injured reserve\\. Starting him is a lineup violation'));assert.ok(!bad.includes(w.hold.name),bad);assert.match(await text(main),new RegExp('Watch .*'+w.hold.name+' is listed as a holdout'));await clean('listings');
  await page.click('#gd-optimal');const t=await text(page.getByRole('dialog'));assert.match(t,new RegExp(w.punter.name+' stays, listed on injured reserve\\. Starting him is a lineup violation'));assert.match(t,new RegExp(w.hold.name+'.{0,20} listed as a holdout'));assert.doesNotMatch(t,/holding out at nothing/);await page.keyboard.press('Escape');
  await page.evaluate(()=>{location.hash='#/game-day';});const who=main.locator('[data-player="'+w.hold.id+'"]').first();await page.locator('#gd-band').waitFor();await who.waitFor();const own=(await who.evaluate(e=>e.closest('tr,li').innerText)).replace(/\s+/g,' ');assert.ok(own.includes(w.hold.projected.toFixed(1)),own);assert.doesNotMatch(own,/Listed out/);assert.match(await page.locator('#gd-about').evaluate(e=>e.textContent),/A holdout’s counts in full/);
 });}finally{await browser.close();}
});

test('After a player’s notice deadline the page says it depends on when he was listed, with the deadline’s day and time',{skip},async()=>{
 const browser=await launch();   // Sunday afternoon: 4:25 PM games had a Saturday 4:25 PM deadline, Sunday and Monday night games Saturday 8 PM
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']])await withPage(browser,{stage:'live'},{size,theme,hash:'#/game-day/my-matchup'},async({page,w,clean})=>{
  const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(w.reads.games.teams[w.out.nflTeam].kickoff*1000)),by=hour===16?'4:25':'8:00',bad=await text(page.locator('.gd-callout.is-bad'));
  assert.match(bad,new RegExp('^Fix before kickoff '+w.out.name+' is listed out\\. It’s a lineup violation if he was listed out or doubtful by Sat '+by+' PM ET; later news isn’t\\.'));assert.doesNotMatch(bad,/Starting him is/);await clean('after the deadline');
  await page.click('#gd-optimal');assert.match(await text(page.getByRole('dialog')),/Replaces a starter listed out/,'replacing him is still advised');
  if(process.env.NOTICE_SHOTS){await page.keyboard.press('Escape');await page.screenshot({path:process.env.NOTICE_SHOTS+'/notice_'+size[0]+'.png'});}
 });}finally{await browser.close();}
});

test('Optimal Lineup left open past a kickoff adds nothing and says whose game started',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{stage:'before'},{size:PHONE,hash:'#/game-day/my-matchup'},async({page})=>{
  await page.click('#gd-optimal');const dialog=page.getByRole('dialog');await page.evaluate(()=>{const was=Date.now;window.__was=was;Date.now=()=>was()+9*86400000;});
  await dialog.getByRole('button',{name:/^Add \d changes? to my draft$/}).click();assert.match(await text(dialog),/Nothing was added\. A game has started since you opened this: .+\. Close it and open Optimal Lineup again\./);assert.equal(await page.locator('.gd-staged').count(),0);
  await page.evaluate(()=>{Date.now=window.__was;});await dialog.getByRole('button',{name:/^Add \d changes? to my draft$/}).click();assert.equal(await page.locator('.gd-staged').count(),1,'nothing had started: it is added');
 });}finally{await browser.close();}
});

test('MFL’s lineup changes during a draft: the changes are kept, the page says so, and they move onto the new lineup',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{stage:'before'},{hash:'#/game-day/my-matchup'},async({page,w,main,clean})=>{
  const staged=page.locator('.gd-staged');await page.click('#gd-optimal');const dialog=page.getByRole('dialog'),boxes=dialog.getByRole('checkbox');for(let i=1;i<await boxes.count();i++)await boxes.nth(i).uncheck();await dialog.getByRole('button',{name:'Add 1 change to my draft'}).click();const before=await text(staged),added=/In: (.*?)\. Out: (.*?)\./.exec(before);
  // somewhere else the owner swaps a different starter for a bench player of the same position
  const out=w.starters.find(p=>p.position==='TE'),inn=w.all.find(p=>p.position==='TE'&&p.i>=18&&p.status==='active');assert.ok(!added.slice(1).join().includes(out.name));
  const team=w.reads.rosters.teams.find(t=>t.id===w.me);team.starters=team.starters.map(x=>x===out.id?inn.id:x);await update(page,w);
  await page.getByText('MFL’s lineup changed since you started.').waitFor();assert.ok((await text(staged)).includes(added[1]),'the change is still here');await clean('changed on MFL');
  await page.click('#gd-review');const review=dialog.filter({hasText:'Nothing has been sent.'});await review.waitFor();assert.match(await text(review),/Check these first .*MFL’s lineup changed after you started\. Sending this replaces it\./,'the review says it too');const listed=await text(review);assert.ok(listed.includes(inn.name)&&listed.includes(out.name),'and lists what it would undo');assert.doesNotMatch(await text(staged),/\(\+/,'no gain is claimed against a lineup the changes weren’t made on');await page.keyboard.press('Escape');
  await page.click('#gd-rebase');assert.equal(await page.getByText('MFL’s lineup changed since you started.').count(),0);const after=await text(staged);assert.match(after,/^1 change not saved/);assert.ok(after.includes('In: '+added[1]+'. Out: '+added[2]+'.'),after);
  assert.ok((await text(page.locator('.gd-edit'))).includes(inn.name),'on the lineup MFL has now');assert.doesNotMatch(await text(main),/can’t be shown/);
  // the lineup stops loading: the draft is kept and the page says it can't be checked
  await update(page,w,{fail:['rosters']});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await page.getByText('1 unsaved change kept.').waitFor();
  await update(page,w);await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await staged.waitFor();assert.equal(await text(staged),after);
 });}finally{await browser.close();}
});

test('a player can’t be moved once his game starts, has no kickoff time, or isn’t on the active roster',{skip},async()=>{
 const browser=await launch();
 try{
  await withPage(browser,{stage:'live'},{hash:'#/game-day/my-matchup'},async({page,w})=>{
   const begun=w.starters.filter(p=>w.reads.games.teams[p.nflTeam].kickoff*1000<=w.now).length;assert.equal(await page.locator('.gd-slots .gd-locked').count(),begun);assert.equal(await page.locator('.gd-pick').count(),18-begun);
   await page.locator('.gd-pick').first().click();for(const p of w.all.filter(p=>p.status!=='active'))assert.equal(await page.getByRole('dialog').getByRole('radio',{name:new RegExp(p.name)}).count(),0,p.name);await page.keyboard.press('Escape');
   await page.locator('#gd-fold-taxi summary').click();assert.equal(await page.locator('#gd-fold-ir').evaluate(d=>d.open),false,'taxi and injured reserve fold on their own');assert.equal(await page.getByRole('button',{name:/^Promote /}).count(),2);
  });
  const w0=gameDayWeek({stage:'before'}),club=w0.starters[3].nflTeam;
  await withPage(browser,{stage:'before'},{hash:'#/game-day/my-matchup'},async({page,w})=>{
   for(const c of [club,w.reads.games.teams[club].opp])w.reads.games.teams[c].kickoff=0;await update(page,w);await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await page.locator('.gd-edit').waitFor();
   const row=page.locator('.gd-slots tbody tr').filter({hasText:w.starters[3].name}).first();assert.match(await text(row),/time not set/);assert.match(await row.locator('.gd-locked').getAttribute('title'),/Can’t confirm|not known|not set|no kickoff/i);assert.equal(await row.locator('.gd-pick').count(),0);
  });
 }finally{await browser.close();}
});

test('a taxi call-up opens over the lineup, says what it would do, keeps unsaved lineup changes, and starts nobody',{skip},async()=>{
 const browser=await launch();
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']])await withPage(browser,{stage:'before',opponents:2},{size,theme,hash:'#/game-day/my-matchup',pressed:1},async({page,w,clean})=>{
  await optimal(page);const staged=page.locator('.gd-staged'),draft=await text(staged),dialog=page.getByRole('dialog'),man=w.all.find(p=>p.status==='taxi');
  await page.locator('#gd-fold-taxi summary').click();const open=page.getByRole('button',{name:'Promote '+man.name,exact:true});await open.click();
  const said=await text(dialog);for(const label of ['This call-up','Call-ups left','Active roster','Cap room','Week '+w.week])assert.ok(said.includes(label),label+': '+said);
  assert.match(said,/A promotion never starts him\./);assert.match(said,/Your \d+ unsaved lineup changes? stays? as (it is|they are)\. Discarding lineup changes later does not undo this promotion\./);assert.match(said,new RegExp('To start in Week '+w.week+' he has to be promoted before his game'));
  assert.match(await page.evaluate(()=>location.hash),/^#\/game-day\/my-matchup/,'still on Game Day');await clean('Promote');
  await dialog.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Promote '+man.name,'focus goes back');assert.equal(await text(staged),draft);
  await open.click();await dialog.getByRole('button',{name:'Promote',exact:true}).click();await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();   // the made-up league names every last step this way
  assert.deepEqual((await page.evaluate(()=>window.asked)).at(-1),['roster_move',{playerId:man.id,move:'from_taxi'}]);await dialog.getByRole('button',{name:'Close',exact:true}).last().click();
  assert.equal(await text(staged),draft,'the lineup draft is as it was');assert.equal(await page.locator('#gd-h-lineup').locator('xpath=ancestor::section[1]').locator('[data-player="'+man.id+'"]').count(),0,'he isn’t in the lineup');
 });}finally{await browser.close();}
});

test('an alert opens the lineup at the spot that needs fixing, and Weeks Ahead has its own address',{skip},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,PHONE])await withPage(browser,{stage:'before',opponents:2},{size,hash:'#/game-day/my-matchup/fix'},async({page,w})=>{
  await page.waitForFunction(()=>document.activeElement.id.startsWith('gd-slot-'));const label=await page.evaluate(()=>document.activeElement.getAttribute('aria-label'));assert.ok(label.includes(w.out.name),label+' should be '+w.out.name);
  assert.ok(await page.evaluate(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'it is on screen');
  await page.evaluate(()=>{location.hash='#/game-day/my-matchup/ahead';});await page.locator('#gd-h-ahead').waitFor();
 });
 await withPage(browser,{stage:'before'},{hash:'#/game-day/my-matchup/fix',change:w=>{const t=w.reads.rosters.teams.find(t=>t.id===w.me);t.starters=t.starters.filter(x=>x!==w.starters[0].id);}},async({page})=>{
  await page.waitForFunction(()=>document.activeElement.id.startsWith('gd-slot-'));assert.ok(await page.evaluate(()=>document.activeElement.classList.contains('is-open')),'an empty spot comes first');
 });}finally{await browser.close();}
});

test('the Lineup tab keeps the scores, each with its team’s name, and the next kickoff in view',{skip},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,[1024,800],PHONE])await withPage(browser,{opponents:2},{size,hash:'#/game-day/my-matchup'},async({page,w,clean})=>{
  const pin=page.locator('.gd-pin-in');assert.equal(await pin.isVisible(),false);await page.evaluate(()=>scrollTo(0,900));await pin.waitFor();
  const said=await text(pin),mine=w.liveRead.data.games.flat().find(t=>t.id===w.me);assert.ok(said.includes(mine.score.toFixed(1)),said);assert.match(said,/Next kickoff|All starters locked/);assert.equal(await pin.getByRole('img').count()>=3,true);await clean('the strip on Lineup');
 });}finally{await browser.close();}
});

test('Scoreboard: 12 teams in order, the week’s All-Play, each team’s starters with locks, games and divisions; and by keyboard',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{opponents:2},{hash:'#/game-day/scoreboard'},async({page,w,k})=>{
  const teams=w.liveRead.data.games.flat().filter((t,i,a)=>a.findIndex(x=>x.id===t.id)===i).sort((a,b)=>b.score-a.score);assert.equal(teams.length,12);
  const shown=()=>page.locator('.gd-board tbody .gd-pts').allInnerTexts();const first=(await shown()).map(Number);assert.deepEqual(first,teams.map(t=>t.score));
  const mine=teams.find(t=>t.id===w.me),above=teams.filter(t=>t.score>mine.score).length;assert.match(await text(page.locator('main')),new RegExp((above+1)+'(st|nd|rd|th) of 12, '+teams.filter(t=>t.score<mine.score).length+'–'+above+' against everyone'));
  const team=page.locator('.gd-open-team').first();await team.focus();await page.keyboard.press('Enter');assert.match(await text(page.locator('main')),/\d+ of 18 starters locked/);assert.equal(await page.locator('.gd-open-team').first().getAttribute('aria-expanded'),'true');await page.keyboard.press('Enter');assert.equal(await page.locator('.gd-open-team').first().getAttribute('aria-expanded'),'false','focus stayed on the team');
  await k('gd-order:finish').click();const by=(await page.locator('.gd-board tbody td[data-column="finish"]').allInnerTexts()).map(Number);assert.deepEqual(by,by.toSorted((a,b)=>b-a),'now in order of projected finish');
  await k('gd-board:By division').click();assert.equal(await page.getByText(/^Division [A-D]$/).count(),4);
 });}finally{await browser.close();}
});

test('Prime Time and Weeks Ahead: who is on the field, both teams’ units, a confirmed shortage apart from an uncertain one',{skip},async()=>{
 const browser=await launch();
 try{
  await withPage(browser,{opponents:3},{},async({page,w,k})=>{
   await page.getByRole('link',{name:'Prime Time',exact:true}).focus();await page.keyboard.press('Enter');await page.getByRole('radio',{name:'My matchup',exact:true}).first().click();const view=page.locator('.gd-prime-view');await view.waitFor();const line=new Map(w.liveRead.data.games.flat().flatMap(t=>t.players.map(p=>[p.id,p])));
   const on=w.starters.filter(p=>{const s=line.get(p.id).secondsLeft;return s>0&&s<3600;});assert.ok(on.length);const said=await text(view);for(const p of on)assert.ok(said.includes(p.name),p.name+' is on the field');assert.match(said,/Still to play/);assert.match(said,/Points by unit/);
   await view.locator('.pp-nm').first().click();await page.locator('.pp-dock .gd-line').waitFor();assert.match(await text(page.locator('.pp-dock .gd-line')),/^Week 11 .* points .* min left Projected finish .* Scores read at /);await page.keyboard.press('Escape');assert.equal(await page.locator('.pp-dock').count(),0);
  });
  await withPage(browser,{opponents:2},{hash:'#/game-day/my-matchup'},async({page,main,k})=>{
   await k('gd-tab:ahead').click();const weeks=await page.locator('.gd-weeks button').allInnerTexts();assert.equal(weeks.length,3);assert.match(weeks[0],/Short 1 PK/);assert.match(weeks[1],/Not certain/);assert.match(weeks[2],/Covered/);
   assert.match(await text(main),/Confirmed short: 1 PK spot\./);await k('gd-ahead:13').click();const t=await text(main);assert.doesNotMatch(t,/Confirmed short/);assert.match(t,/Not certain\. Without a change or a return you are short 1 LB spot\./);assert.match(t,/listed as injured with no return date/);assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'gd-ahead:13');
  });
 }finally{await browser.close();}
});

// ---- a later week's lineup ----
const AHEAD='#/game-day/my-matchup',ahead=async(page,k,week=null)=>{await k('gd-tab:ahead').click();if(week)await k('gd-ahead:'+week).click();await page.click('#gd-set-week');await page.locator('#gd-h-later').waitFor();};
const chosen=page=>page.locator('.gd-edit .fo-player');
test('a later week starts empty when MFL has no lineup for it, and this week’s is copied only by the button',{skip},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,PHONE,[320,700]])await withPage(browser,{opponents:2},{size,hash:AHEAD,pressed:1},async({page,w,main,k,clean})=>{
  const week=w.week+1,staged=page.locator('.gd-staged'),dialog=page.getByRole('dialog'),off=w.starters.filter(p=>p.bye===week);assert.ok(off.length,'the case has starters on a bye');
  await ahead(page,k,week);assert.equal(await chosen(page).count(),0,'nobody is in it');assert.equal(await staged.count(),0);assert.match(await text(main),new RegExp('MFL shows no Week '+week+' lineup from you, so it starts empty'));assert.doesNotMatch(await text(main),/opens one lineup week at a time/);await clean('later week');
  await page.getByRole('button',{name:'Copy my Week '+w.week+' lineup'}).click();
  assert.equal(await chosen(page).count(),18-off.length);const names=await chosen(page).allInnerTexts();for(const p of w.starters)assert.equal(names.filter(n=>n===p.name).length,w.starters.filter(q=>q.name===p.name&&q.bye!==week).length,p.name);
  const out=page.locator('.gd-callout').filter({hasText:'Left out of the copy'});for(const p of off)assert.ok((await text(out)).includes(p.name+': on a bye that week'),p.name);assert.match(await text(staged),new RegExp('^Week '+week+': '+(18-off.length)+' changes not saved'));
  // the bars that stay in view are laid flat for this check: whatever row is under one at the moment would be measured as too small to press
  const lay=v=>page.evaluate(v=>{for(const e of document.querySelectorAll('.gd-unsaved,.gd-tools'))e.style.position=v;},v);await lay('static');await clean('copied');await lay('');
  // Undo takes the copy back, and its note with it
  await page.click('#gd-undo');assert.equal(await chosen(page).count(),0);assert.equal(await out.count(),0);await page.click('#gd-copy');
  // the review reads everything again, and its last step is given this week's number
  await page.click('#gd-review');const review=dialog.filter({hasText:'Nothing has been sent.'});await review.waitFor();assert.match(await text(review),new RegExp('Review Week '+week+' lineup'));await clean('review');await review.getByRole('button',{name:/^Continue with \d empty spots?$/}).click();
  await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();const asked=await page.evaluate(()=>window.asked);assert.equal(asked.length,1);assert.deepEqual([asked[0][0],asked[0][1].week],['lineup',week]);assert.deepEqual(asked[0][1].starters.toSorted(),w.starters.filter(p=>p.bye!==week).map(p=>p.id).toSorted());
 });}finally{await browser.close();}
});
test('each week has its own draft: this week’s and a later week’s never mix, and each says the other is waiting',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{opponents:2},{hash:AHEAD},async({page,w,main,k})=>{
  const staged=page.locator('.gd-staged'),week=w.week+1;await optimal(page);const now=await text(staged);assert.match(now,/^2 changes not saved/);
  await ahead(page,k,week);assert.equal(await staged.count(),0,'nothing is waiting for the later week');assert.match(await text(main),new RegExp('Not saved yet: Week '+w.week+', 2 changes\\.'));
  await page.click('#gd-copy');const copied=await chosen(page).allInnerTexts();assert.ok(!copied.includes(w.strong.name),'the copy is MFL’s lineup, not the unsaved changes');const later=await text(staged);await k('gd-tab:ahead').click();assert.match(await text(k('gd-ahead:'+week)),/changes not saved/);
  await ahead(page,k,week+1);assert.equal(await chosen(page).count(),0,'and another later week is still empty');await k('gd-open-week:'+w.week).click();assert.equal(await text(staged),now,'this week’s changes are as they were');
  assert.match(await text(main),new RegExp('Not saved yet: Week '+week+', \\d+ changes'));await k('gd-open-week:'+week).click();assert.equal(await text(staged),later);
  await page.click('#gd-discard');await page.getByRole('dialog').getByRole('button',{name:/^Undo (it|all)$/}).click();assert.equal(await staged.count(),0);await page.selectOption('#gd-week',String(w.week));assert.equal(await text(staged),now,'discarding one keeps the other');
 });}finally{await browser.close();}
});
test('a later week MFL already has a lineup for starts from that one; Optimal uses that week’s projections, or says there are none',{skip},async()=>{
 const browser=await launch();
 try{
  const has=w=>{const week=w.week+1,ids=[w.all[18],w.all[13],w.all[23]].map(p=>p.id);w.byWeek.laterLineups[week].teams[w.me]=ids;return ids;};
  await withPage(browser,{opponents:2},{hash:AHEAD,change:has},async({page,w,main,k,clean})=>{
   const week=w.week+1,mine=w.byWeek.laterLineups[week].teams[w.me];await ahead(page,k,week);assert.deepEqual((await chosen(page).allInnerTexts()).toSorted(),w.all.filter(p=>mine.includes(p.id)).map(p=>p.name).toSorted());assert.equal(await page.locator('.gd-staged').count(),0,'MFL’s own lineup isn’t a change');
   // the most points for a DL spot by that week's numbers: the page has to use them, and they run the other way from this week's
   await page.click('#gd-optimal');await page.getByRole('dialog').getByRole('button',{name:/^Add \d+ changes? to my draft$/}).click();const kept=new Set(await page.locator('.gd-edit [data-player]').evaluateAll(l=>l.map(e=>e.dataset.player))),proj=w.byWeek.projections[week].players;
   const qbs=w.all.filter(p=>p.position==='QB'&&p.status==='active'&&p.bye!==week).sort((a,b)=>proj[b.id]-proj[a.id]);assert.ok(kept.has(qbs[0].id));const shown=await text(main);for(const id of kept)if(proj[id]!=null)assert.ok(shown.includes(proj[id].toFixed(1)));await clean('optimal');
   await ahead(page,k,week+1);assert.match(await text(main),new RegExp('Week '+(week+1)+' projections aren’t available, so Optimal Lineup is off'));assert.ok(await page.locator('#gd-optimal').isDisabled());await page.click('#gd-copy');assert.doesNotMatch(await text(page.locator('.gd-edit')),/\d\d\.\d\D*Change/,'no number from another week');
  });
 }finally{await browser.close();}
});
test('changes are off, with the reason, while MFL’s later lineup isn’t known, when the league can’t take one, and for anyone but the owner',{skip},async()=>{
 const browser=await launch();
 try{
  const none=async(page,at)=>{assert.equal(await page.locator('.gd-pick,#gd-copy,#gd-optimal:not([disabled]),#gd-clear:not([disabled])').count(),0,at);};
  await withPage(browser,{opponents:2},{hash:AHEAD,fail:['laterLineups']},async({page,main,k,clean})=>{await ahead(page,k);await page.getByText('Changes are off until it can be read.').waitFor();await none(page,'failed');assert.doesNotMatch(await text(main),/starts empty/);assert.ok(await main.getByRole('button',{name:'Try again'}).count());await clean('failed');});
  await withPage(browser,{opponents:2,takesLater:false},{hash:AHEAD},async({page,main,k,clean})=>{await ahead(page,k);await page.getByText('Later weeks can’t be set here right now.').waitFor();await none(page,'not taken');assert.doesNotMatch(await text(main),/starts empty/);await clean('not taken');});
  await withPage(browser,{opponents:2},{hash:AHEAD,change:w=>{w.byWeek.laterLineups[w.week+1].teams[w.me]=[w.starters[0].id,'99999'];}},async({page,main,k})=>{await ahead(page,k);assert.match(await text(main),/This week can’t be set here\. .*MFL player 99999, who isn’t on your roster anymore\. Set it on MFL\./);await none(page,'a player who is gone');});
  await withPage(browser,{opponents:2},{hash:AHEAD,fid:'0001'},async({page,main,k})=>{await ahead(page,k);assert.match(await text(main),/Only your own team’s lineup can be set ahead\./);await none(page,'another team');});
  // it stops loading after changes were made: they are kept and nothing can be changed or sent
  await withPage(browser,{opponents:2},{hash:AHEAD},async({page,w,k})=>{
   await ahead(page,k,w.week+1);await page.click('#gd-copy');await page.evaluate(()=>{window.down=['laterLineups'];});await page.click('#gd-review');const dialog=page.getByRole('dialog').filter({hasText:'couldn’t be read again'});await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:/^Continue/}).count(),0);await page.keyboard.press('Escape');
   await update(page,w);await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await ahead(page,k,w.week+1);await page.getByText(/\d+ unsaved changes kept\./).waitFor();await none(page,'kept');
  });
  // only an earlier copy is left: it is shown, the draft stays, and nothing can be changed until it is read again
  await withPage(browser,{opponents:2},{hash:AHEAD},async({page,w,main,k})=>{
   await ahead(page,k,w.week+1);await page.click('#gd-copy');const staged=await text(page.locator('.gd-staged'));await page.evaluate(()=>{window.old=['laterLineups'];location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/my-matchup';});await ahead(page,k,w.week+1);
   await page.getByText('lineup couldn’t be read again, so changes are off.').waitFor();await none(page,'an earlier copy');assert.equal(await text(page.locator('.gd-staged')),staged);await page.evaluate(()=>{window.old=[];});await main.locator('#gd-later-again').click();await page.locator('#gd-copy').waitFor();assert.ok(await page.locator('.gd-pick').count());
  });
  // MFL moves on to that week while a draft waits: the review stops it
  await withPage(browser,{opponents:2},{hash:AHEAD},async({page,w,k})=>{
   const next=w.week+1;await ahead(page,k,next);await page.click('#gd-copy');const review=async (instead,why)=>{await page.evaluate(x=>{window.instead={rosters:x};},{...w.reads.rosters,...instead});await page.click('#gd-review');const said=page.getByRole('dialog').filter({hasText:why});await said.waitFor();assert.equal(await said.getByRole('button',{name:/^Continue/}).count(),0,why);await page.keyboard.press('Escape');};
   await review({week:next},'MFL is on Week '+next+' now');await review({laterWeeks:false},'Later weeks can’t be set here right now.');
  });
 }finally{await browser.close();}
});
test('a lineup that doesn’t load says so with a way to try again, not a spinner that never ends',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{stage:'before',feed:'down'},{hash:AHEAD,fail:['rosters']},async({page,main})=>{await main.locator('#gd-again,button:has-text("Try again")').first().waitFor();assert.doesNotMatch(await text(main),/Loading this week’s lineups/);});}finally{await browser.close();}
});
test('hindsight: a player who changed NFL teams midseason counts by the team he was on that week, and one who can’t be settled is named',{skip},async()=>{
 const browser=await launch();
 try{
  // Week 10: a DB started at -5.0. The only other DB has no score. He was in Buffalo then and is in Denver today
  const spare=w=>w.all[24],listed=(box,w)=>box.locator('[data-player="'+spare(w).id+'"]').count(),setUp=(off,weeks,score)=>w=>{
   const row=w.s.playerScores.lineups.find(l=>l.week===10&&l.franchiseId===w.me),p=row.players.find(p=>p.playerId===w.starters[15].id);p.points=-5;if(!score)w.s.playerScores.rows.find(r=>r.playerId===spare(w).id).weeks[9]=null;
   w.reads.nflGames={byTeam:Object.fromEntries(['BUF','DEN'].map(t=>[t,Array.from({length:18},(_,i)=>({week:i+1,opponent:'NYJ',home:true,kickoff:1,us:1,them:0,final:true})).filter(g=>!(t===off&&g.week===10))]))};
   for(const l of [w.reads.rosters.teams.flatMap(t=>t.players),w.s.rosters.rows])for(const x of l)if((x.id??x.playerId)===spare(w).id)x.nflTeam='DEN';
   if(weeks)w.byPlayer={playerBox:{[spare(w).id]:{through:14,weeks:weeks.map(([week,team])=>({week,box:{team}}))}}};
  },look=(off,weeks,run,score=false)=>withPage(browser,{},{hash:'#/game-day/my-matchup',change:setUp(off,weeks,score)},async p=>{await p.page.selectOption('#gd-week','10');const box=p.page.locator('.gd-sec').filter({has:p.page.locator('#gd-h-hindsight')});await box.waitFor();await run({...p,box});});
  const moved=[[8,'BUF'],[9,'BUF'],[11,'BUF'],[13,'DEN']];
  await look('BUF',moved,async({box,w,clean})=>{await box.getByText('Best possible').waitFor();const t=await text(box);assert.equal(await listed(box,w),0,'Buffalo was off, so he couldn’t have started, though Denver played');assert.doesNotMatch(t,/couldn’t be settled/);await clean('hindsight');});
  await look('DEN',moved,async({box,w})=>{await box.getByText('Best possible').waitFor();const t=await text(box);assert.equal(await listed(box,w),1,'Buffalo played, so he could have started for 0 points in place of -5.0, though Denver was off');assert.match(t,/\(no score\)/);});
  await look('BUF',[[8,'BUF'],[11,'DEN']],async({box,w,clean})=>{await box.getByText(/couldn’t be settled/).waitFor();assert.ok((await text(box)).includes('It couldn’t be settled whether '+spare(w).name+' had a game that week'));assert.doesNotMatch(await text(box),/Best possible/);await clean('unsettled');});
  // the league recorded a score for him that week: he played, whatever the byes say
  await look('BUF',null,async({box,w})=>{await box.getByText('Best possible').waitFor();assert.equal(await listed(box,w),1);},true);
  await look('BUF',null,async({box})=>{await box.getByText(/couldn’t be settled/).waitFor();assert.doesNotMatch(await text(box),/Best possible/);});
 }finally{await browser.close();}
});

test('the picker: who fits a spot, trades of place, what the pick does to both spots before it is applied, who can’t go in, and each change taken back alone',{skip},async()=>{
 const browser=await launch();
 try{for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[[320,700],'light']])await withPage(browser,{stage:'before',opponents:2},{size,theme,hash:'#/game-day/my-matchup'},async({page,w,clean})=>{
  const dialog=page.getByRole('dialog'),apply=dialog.getByRole('button',{name:'Apply to my draft'}),label=()=>page.evaluate(()=>document.activeElement.id);
  const flex=page.locator('.gd-pick').filter({hasText:/^(Flex|FLEX)/}).first(),slot=await flex.getAttribute('id');await flex.click();await dialog.locator('.gd-opt').first().waitFor();
  assert.equal(await apply.isDisabled(),true,'nothing is chosen yet');await clean('the picker');assert.deepEqual(await runAxe(page,tools.axeSource,'.udlg'),[],size[0]+' picker');
  const said=await text(dialog);for(const x of ['Proj','PPG'])assert.ok(said.toLowerCase().includes(x.toLowerCase()),x);assert.ok(await dialog.locator('.gd-held li').count()>0);for(const li of await dialog.locator('.gd-held li').all())assert.ok((await li.evaluate(n=>n.textContent)).length>14,'every one has a reason');
  await dialog.locator('.gd-opt').first().click();const effect=await text(dialog.locator('.gd-effect'));assert.ok(effect.length>20,effect);assert.equal(await page.locator('.gd-staged').count(),0,'choosing changes nothing yet');await apply.click();
  assert.match(await text(page.locator('.gd-staged')),/In: /);assert.equal(await label(),slot,'focus is back on the spot');
  // a second change, then only that one is taken back
  const db=page.locator('.gd-pick').filter({hasText:/^DB/}).first();await db.click();await dialog.locator('.gd-opt').first().click();await apply.click();const n=async()=>{await page.click('#gd-review');const rows=dialog.locator('.gd-changes li');await rows.first().waitFor();return rows.count();};
  const before=await n();assert.ok(before>=1);for(const li of await dialog.locator('.gd-changes li').all())assert.match(await text(li),/\(\w+\)/,'a player and his position');
  if(before>1){await dialog.locator('.gd-changes li').last().getByRole('button',{name:/^Undo/}).click();await page.waitForTimeout(50);if(!await dialog.isVisible())await page.click('#gd-review');assert.equal(await dialog.locator('.gd-changes li').count(),before-1);}
  assert.equal(await page.evaluate(()=>window.sends),0);
 });
 // a locked spot opens a window that says why, never a list
 await withPage(browser,{stage:'live',opponents:2},{hash:'#/game-day/my-matchup'},async({page})=>{
  await page.locator('.gd-locked').first().click();const box=page.getByRole('dialog');await box.waitFor();assert.match(await text(box),/started|kicked off|Final|over/i);assert.equal(await box.locator('.gd-opt').count(),0);assert.deepEqual(await runAxe(page,tools.axeSource,'.udlg'),[]);
 });
 }finally{await browser.close();}
});

// ---------- found by the independent review of December 30, 2026 ----------
test('a lineup sent and not confirmed stays in view after Undo and after more changes, until MFL shows it',{skip},async()=>{
 const browser=await launch();try{for(const size of [DESK,PHONE])await withPage(browser,{stage:'before',opponents:1},{size,hash:'#/game-day/my-matchup'},async({page,main,w,clean})=>{
  await page.locator('#gd-h-lineup').waitFor();await optimal(page);
  const ids=await page.evaluate(async([me,week])=>{const d=await import('/js/components/game_day/draft.js'),n=await import('/js/components/kit/outcome_news.js'),ids=Object.values(d.unsavedDrafts()[0].slots).filter(Boolean);d.sendingLineup(me,week,ids);n.tellOutcome({title:'Week '+week+' lineup',outcome:'not_confirmed',at:Date.now()});return ids;},[w.me,w.week]);await update(page,w);
  assert.match(await text(page.locator('.gd-state')),/^Sent at .*, not confirmed by MFL$/);await page.click('#gd-undo');assert.match(await text(main),/sent at .* isn’t confirmed by MFL/i,'after Undo');await clean('undone after a send');
  w.reads.rosters.teams.find(t=>t.id===w.me).starters=ids;await update(page,w);assert.doesNotMatch(await text(main),/isn’t confirmed|not confirmed/,'MFL shows it');
 });}finally{await browser.close();}
});
test('an earlier copy of MFL’s lineup says when it was read, and never that MFL has it now',{skip},async()=>{
 const browser=await launch();try{for(const size of [DESK,PHONE])await withPage(browser,{stage:'before',opponents:1},{size,hash:'#/game-day/my-matchup'},async({page,w,clean})=>{
  await page.locator('#gd-h-lineup').waitFor();assert.equal(await text(page.locator('.gd-state')),'This is the lineup MFL has');await page.evaluate(()=>{window.old=['rosters'];});await update(page,w);assert.match(await text(page.locator('.gd-state')),/^The lineup MFL had at \d+:\d\d [AP]M ET\. MFL couldn’t be read again$/);await clean('an earlier copy');
 });}finally{await browser.close();}
});
test('emptying a spot after his game starts changes nothing and says why, like any other pick',{skip},async()=>{
 const browser=await launch();try{await withPage(browser,{stage:'before'},{hash:'#/game-day/my-matchup'},async({page})=>{
  await page.locator('#gd-h-lineup').waitFor();await page.locator('.gd-spot-btn.gd-pick:not(.is-open)').first().click();const d=page.getByRole('dialog');await page.evaluate(()=>{const was=Date.now;Date.now=()=>was()+9*86400000;});await d.getByRole('button',{name:'Leave this spot empty'}).click();
  assert.match(await text(d),/Nothing was changed\. A game has started since you opened this/);assert.equal(await page.locator('.gd-unsaved').count(),0);
 });}finally{await browser.close();}
});
test('on a phone during games, a projection beside real points is labeled',{skip},async()=>{
 const browser=await launch();try{await withPage(browser,{stage:'live'},{size:PHONE,hash:'#/game-day/my-matchup'},async({page})=>{
  await page.locator('.gd-phone').waitFor();const said=await page.locator('.gd-phone .gd-foe').evaluateAll(l=>l.filter(e=>e.querySelector('.gd-proj')).map(e=>e.innerText));assert.ok(said.length>0);assert.ok(said.every(t=>/Proj/.test(t)),said.join('|'));
 });}finally{await browser.close();}
});

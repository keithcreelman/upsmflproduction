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
 const w=gameDayWeek(spec),server=createLocalPreview(w.s,{commit:'f'.repeat(40)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,[width,height]=opts.size??DESK;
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
    await clean('My Matchups');if(phone){await k('gd-show:both').click();await clean('both teams');}
    await k('gd-mode:prime').click();await page.locator('.gd-prime-view').waitFor();await clean('Prime Time');await k('gd-mode:lineups').click();
    await page.getByRole('link',{name:'Lineup',exact:true}).click();await page.locator('#gd-h-lineup').waitFor();await clean('Lineup');if(spec.stage!=='final'){await k('gd-tab:ahead').click();await clean('Weeks Ahead');await k('gd-tab:week').click();}
    await page.getByRole('link',{name:'Scoreboard',exact:true}).click();await k('gd-board:By game').waitFor();await clean('Scoreboard');await page.locator('.gd-board-list button,.gd-open-team').first().click();await clean('a team open');
    for(const v of ['By game','By division']){await k('gd-board:'+v).click();await clean(v);}
   });
  };
  for(let i=0;i<runs.length;i+=4)await Promise.all(runs.slice(i,i+4).map(visit));
 }finally{await browser.close();}
});

test('My Matchups shows your score once, every opponent beside it, and each kind of number by its own name',{skip},async()=>{
 const browser=await launch();
 try{
  for(const opponents of [1,2,3])await withPage(browser,{opponents,playoffs:false},{},async({page,w,main})=>{
   const all=w.liveRead.data.games,mine=all.flat().find(t=>t.id===w.me),foes=all.filter(g=>g.some(t=>t.id===w.me)).map(g=>g.find(t=>t.id!==w.me)),band=page.locator('#gd-band');
   assert.equal(await band.getByText(mine.score.toFixed(1),{exact:true}).count(),1,'your score is there once');for(const f of foes)assert.equal(await band.getByText(f.score.toFixed(1),{exact:true}).count(),1);
   assert.equal(await band.locator('.gd-card').count(),opponents);assert.match(await text(band),/Projected finish \d+\.\d/);assert.match(await text(band),/\d+ min left/);
   if(opponents>1){await band.locator('.gd-card').nth(1).click();assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-pressed')),'true','focus stays on the opponent picked');
    assert.equal(await band.locator('.gd-card').nth(1).getAttribute('aria-pressed'),'true');}
   const heads=await page.locator('.gd-slots thead').innerText();assert.match(heads,/Points/);assert.match(heads,/Projected finish/);assert.doesNotMatch(heads,/Projected remaining/,'off until turned on');
   await page.check('#gd-remaining');assert.match(await page.locator('.gd-slots thead').innerText(),/Projected remaining/);assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-remaining');assert.equal(await page.evaluate(()=>localStorage.getItem('ups2.f0.gameday.remaining')),'true','kept in this browser');
   assert.equal(await page.locator('.gd-slots img,.gd-slots .pp-face').count(),0,'photos are off in tables');assert.match(await text(main),/Live · as of/);
  });
  await withPage(browser,{stage:'before'},{},async({page})=>{const band=await text(page.locator('#gd-band'));assert.match(band,/Not started/);assert.doesNotMatch(band,/(^| )0\.0( |$)/,'not started isn’t 0.0');});
  await withPage(browser,{feed:'down'},{},async({page,main})=>{assert.match(await text(main),/Live scores aren’t available right now\./);const band=await text(page.locator('#gd-band'));assert.match(band,/Not available/);assert.doesNotMatch(await text(main),/(^| )0\.0( |$)/,'a failed read is never 0');assert.match(band,/in progress/);});
  await withPage(browser,{feed:'stale'},{},async({page,w,main})=>{const mine=w.liveRead.data.games.flat().find(t=>t.id===w.me);assert.match(await text(main),/Scores are out of date\. These are from 2:31 PM ET\./);const band=await text(page.locator('#gd-band'));assert.ok(band.includes(mine.score.toFixed(1)),'the last good score stays');assert.match(band,/From 2:31 PM ET/);assert.doesNotMatch(await text(page.locator('.kit-head')),/^.*Live · as of/);});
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
 try{for(const size of [DESK,PHONE])await withPage(browser,{opponents:2},{size,hash:'#/game-day/lineup',pressed:1},async({page,w,main,clean})=>{
  const staged=page.locator('.gd-staged'),go=async hash=>{await page.evaluate(h=>{location.hash=h;},hash);await page.waitForFunction(()=>window.__upsReady===true);};
  await page.click('#gd-optimal');const dialog=page.getByRole('dialog');assert.equal(await staged.count(),0,'opening Optimal Lineup changes nothing');await clean('Optimal Lineup');
  const boxes=dialog.getByRole('checkbox');assert.equal(await boxes.count(),2);const full=await text(dialog.locator('.gd-sum'));await boxes.nth(1).uncheck();assert.notEqual(await text(dialog.locator('.gd-sum')),full,'the total is worked out again');assert.match(await text(dialog.locator('.gd-sum')),/with 1 of 2 changes/);
  await dialog.getByRole('button',{name:'Add 1 change to my draft'}).click();const one=await text(staged);assert.match(one,/^1 change not saved In: .* Out: /);
  await page.getByRole('link',{name:'My Matchups',exact:true}).click();await page.locator('#gd-band').waitFor();assert.equal(await text(staged),one,'the same draft in My Matchups');
  await go('#/home');await go('#/game-day');await page.locator('#gd-review').waitFor();assert.equal(await text(staged),one,'and after another section');
  await page.selectOption('#gd-week','10');assert.equal(await staged.count(),0);await page.selectOption('#gd-week','11');assert.equal(await text(staged),one,'and after another week');
  await update(page,w);await page.locator('#gd-review').waitFor();assert.equal(await text(staged),one,'and after a live update');
  await page.click('#gd-clear');assert.match(await text(staged),/^\d+ changes not saved/);assert.match(await text(main),/spots are empty\./);await page.click('#gd-undo');assert.equal(await text(staged),one);assert.equal(await page.evaluate(()=>document.activeElement.id),'gd-undo');
  await page.click('#gd-discard');assert.match(await text(dialog),/Discard 1 change\?/);await dialog.getByRole('button',{name:'Keep my changes'}).click();assert.equal(await text(staged),one,'the warning comes first');
  assert.equal(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented;}),true,'closing the site with changes waiting asks first');
  await page.click('#gd-review');const review=dialog.filter({hasText:'Nothing has been sent.'});await review.waitFor();await clean('review');assert.match(await text(review),/Starting: .* To the bench: /);await review.getByRole('button',{name:'Continue'}).click();
  await page.getByRole('button',{name:'Submit lineup'}).click();await page.getByText('Sending is turned off in this version. Nothing was sent.').first().waitFor();const asked=await page.evaluate(()=>window.asked);assert.equal(asked.length,1);assert.equal(asked[0][0],'lineup');assert.equal(new Set(asked[0][1].starters).size,18);
  await dialog.getByRole('button',{name:'Close',exact:true}).last().click();assert.equal(await text(staged),one,'the draft is still here');
  await page.click('#gd-discard');await dialog.getByRole('button',{name:'Discard',exact:true}).click();assert.equal(await staged.count(),0);
  assert.equal(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented;}),false);
 });}finally{await browser.close();}
});

test('MFL’s lineup changes during a draft: the changes are kept, the page says so, and they move onto the new lineup',{skip},async()=>{
 const browser=await launch();
 try{await withPage(browser,{stage:'before'},{hash:'#/game-day/lineup'},async({page,w,main,clean})=>{
  const staged=page.locator('.gd-staged');await page.click('#gd-optimal');const dialog=page.getByRole('dialog'),boxes=dialog.getByRole('checkbox');for(let i=1;i<await boxes.count();i++)await boxes.nth(i).uncheck();await dialog.getByRole('button',{name:'Add 1 change to my draft'}).click();const before=await text(staged),added=/In: (.*?)\. Out: (.*?)\./.exec(before);
  // somewhere else the owner swaps a different starter for a bench player of the same position
  const out=w.starters.find(p=>p.position==='TE'),inn=w.all.find(p=>p.position==='TE'&&p.i>=18&&p.status==='active');assert.ok(!added.slice(1).join().includes(out.name));
  const team=w.reads.rosters.teams.find(t=>t.id===w.me);team.starters=team.starters.map(x=>x===out.id?inn.id:x);await update(page,w);
  await page.getByText('MFL’s lineup changed since you started.').waitFor();assert.ok((await text(staged)).includes(added[1]),'the change is still here');await clean('changed on MFL');
  await page.click('#gd-review');const review=dialog.filter({hasText:'Nothing has been sent.'});await review.waitFor();assert.match(await text(review),/Check these first MFL’s lineup changed after you started\. Sending this replaces it\./,'the review says it too');const listed=await text(review);assert.ok(listed.includes(inn.name)&&listed.includes(out.name),'and lists what it would undo');assert.doesNotMatch(await text(staged),/\(\+/,'no gain is claimed against a lineup the changes weren’t made on');await page.keyboard.press('Escape');
  await page.click('#gd-rebase');assert.equal(await page.getByText('MFL’s lineup changed since you started.').count(),0);const after=await text(staged);assert.match(after,/^1 change not saved/);assert.ok(after.includes('In: '+added[1]+'. Out: '+added[2]+'.'),after);
  assert.ok((await text(page.locator('.gd-edit'))).includes(inn.name),'on the lineup MFL has now');assert.doesNotMatch(await text(main),/can’t be shown/);
  // the lineup stops loading: the draft is kept and the page says it can't be checked
  await update(page,w,{fail:['rosters']});await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/lineup';});await page.getByText('1 unsaved change kept.').waitFor();
  await update(page,w);await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/lineup';});await staged.waitFor();assert.equal(await text(staged),after);
 });}finally{await browser.close();}
});

test('a player can’t be moved once his game starts, has no kickoff time, or isn’t on the active roster',{skip},async()=>{
 const browser=await launch();
 try{
  await withPage(browser,{stage:'live'},{hash:'#/game-day/lineup'},async({page,w})=>{
   const begun=w.starters.filter(p=>w.reads.games.teams[p.nflTeam].kickoff*1000<=w.now).length;assert.equal(await page.locator('.gd-slots .gd-lock').filter({hasText:'Locked'}).count(),begun);assert.equal(await page.locator('.gd-pick').count(),18-begun);
   await page.locator('.gd-pick').first().click();const offered=await text(page.getByRole('dialog'));for(const p of w.all.filter(p=>p.status!=='active'))assert.ok(!offered.includes('Start '+p.name),p.name);await page.keyboard.press('Escape');
   await page.locator('#gd-fold-away summary').click();const promote=page.getByRole('link',{name:/^Promote .* in Front Office$/});assert.equal(await promote.count(),2);assert.match(await promote.first().getAttribute('href'),/^#\/front-office/);
  });
  const w0=gameDayWeek({stage:'before'}),club=w0.starters[3].nflTeam;
  await withPage(browser,{stage:'before'},{hash:'#/game-day/lineup'},async({page,w})=>{
   for(const c of [club,w.reads.games.teams[club].opp])w.reads.games.teams[c].kickoff=0;await update(page,w);await page.evaluate(()=>{location.hash='#/help';});await page.locator('#gd-body').waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/game-day/lineup';});await page.locator('.gd-edit').waitFor();
   const row=page.locator('.gd-slots tbody tr').filter({hasText:w.starters[3].name}).first();assert.match(await text(row),/time not set/);assert.match(await text(row),/Can’t confirm/);assert.equal(await row.locator('.gd-pick').count(),0);
  });
 }finally{await browser.close();}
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
   await k('gd-mode:prime').focus();await page.keyboard.press('Enter');const view=page.locator('.gd-prime-view');await view.waitFor();const line=new Map(w.liveRead.data.games.flat().flatMap(t=>t.players.map(p=>[p.id,p])));
   const on=w.starters.filter(p=>{const s=line.get(p.id).secondsLeft;return s>0&&s<3600;});assert.ok(on.length);const said=await text(view);for(const p of on)assert.ok(said.includes(p.name),p.name+' is on the field');assert.match(said,/Still to play/);assert.match(said,/Points by unit/);
   await view.locator('.pp-nm').first().click();await page.locator('.pp-dock .gd-line').waitFor();assert.match(await text(page.locator('.pp-dock .gd-line')),/^Week 11 .* points .* min left Projected finish .* Scores read at /);await page.keyboard.press('Escape');assert.equal(await page.locator('.pp-dock').count(),0);
  });
  await withPage(browser,{opponents:2},{hash:'#/game-day/lineup'},async({page,main,k})=>{
   await k('gd-tab:ahead').click();const weeks=await page.locator('.gd-weeks button').allInnerTexts();assert.equal(weeks.length,3);assert.match(weeks[0],/Short 1 PK/);assert.match(weeks[1],/Not certain/);assert.match(weeks[2],/Covered/);
   assert.match(await text(main),/Confirmed short: 1 PK spot\./);await k('gd-ahead:13').click();const t=await text(main);assert.doesNotMatch(t,/Confirmed short/);assert.match(t,/Not certain\. Without a change or a return you are short 1 LB spot\./);assert.match(t,/listed as injured with no return date/);assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'gd-ahead:13');
  });
 }finally{await browser.close();}
});

// The auction and draft rooms in a real browser, on the 2026 replay: every view at three widths, no sideways scroll, controls big enough on a phone, text never
// under 12 px, no accessibility finding; a bid stops at "not sent"; practice shows each way a bid can end; nothing leaves the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,signInAsShown} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from './sample_league.mjs';
const tools=loadTools();
test('The auction and draft rooms: usable at every width, nothing is sent, and every outcome is told apart',{skip:!tools,timeout:110000},async()=>{
 const {s}=season(),server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,found=[];let browser;
 const open=async(w,hash,theme='light')=>{
  const p=await browser.newPage({viewport:{width:w,height:900}}),say=t=>found.push(hash+' '+w+' '+theme+': '+t);p.say=say;
  p.on('pageerror',e=>say(e.message));p.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET'||/api\/rooms/.test(r.url()))say('asked '+r.method()+' '+r.url());});
  await p.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
  await p.goto(base+'/#/'+hash);await p.waitForFunction(()=>window.__upsReady===true&&document.querySelector('.lr-replay'));await signInAsShown(p);return p;
 };
 const look=async(p,where)=>{
  const m=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,over:[...document.querySelectorAll('.lr-room dl > div')].filter(d=>{const at=n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()];},[k,...v]=[...d.children];return k&&v.some(x=>at(k).some(a=>at(x).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)));}).map(d=>d.innerText.replace(/\s+/g,' ').slice(0,60)),small:[...document.querySelectorAll('.lr-room *')].filter(n=>n.childNodes.length&&[...n.childNodes].some(c=>c.nodeType===3&&c.data.trim())&&n.getClientRects().length&&!n.closest('.sr-only,.u-init,[aria-hidden=true]')&&parseFloat(getComputedStyle(n).fontSize)<12).length,
   low:innerWidth<700?[...document.querySelectorAll(':is(.lr-room,.lr-top) :is(button,select,input:not([type=checkbox]))')].filter(n=>n.getClientRects().length&&!n.closest('.dr-player')&&n.getBoundingClientRect().height<44).map(n=>n.getAttribute('aria-label')??n.textContent.slice(0,30)):[],text:document.querySelector('.lr-room').innerText}));
  if(m.wide>0)p.say(where+' '+m.wide+'px sideways');if(m.over.length)p.say(where+' label and value overlap: '+m.over[0]);if(m.small)p.say(where+' '+m.small+' texts under 12px');if(m.low.length)p.say(where+' small buttons: '+[...new Set(m.low)].slice(0,4));if(/undefined|\bNaN\b|\[object|\b[Ll]ots?\b/.test(m.text))p.say(where+' says something odd');
  if(!/Replay of 2026/.test(m.text))p.say(where+' has no replay label');for(const v of await runAxe(p,tools.axeSource))p.say(where+' '+v.id+' '+v.nodes[0]);
 };
 const box=p=>p.locator('dialog,[role=dialog]').last();
 /** The Draft Room is one screen. A phone shows it one part at a time, so there the part's own button is pressed first; every pick and trade opens under Just picked. */
 const part=async(p,v)=>{const press=async k=>{const b=p.locator('[data-fk="'+k+'"]');if(await b.isVisible())await b.click();};await press('lr-dview:'+(v==='activity'?'board':v));if(v==='activity'&&!await p.locator('.lr-feed').count())await p.click('[data-fk="lr-dview:activity"]');};
 /** On a phone the replay's speed, day and practice switch are behind one button. */
 const settings=async p=>{const b=p.locator('[data-fk="lr-settings"]');if(await b.isVisible()&&await b.getAttribute('aria-expanded')==='false')await b.click();};
 /** The wait after a send, without waiting. The page measures it on the browser's own forward-only clock. */
 const later=p=>p.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+121000;});
 /** Too soon after a send: Check MFL says why, and the money or the pick stays held. Then the wait is over and the same button settles it. */
 const checkTwice=async p=>{await p.locator('[data-fk^="check:"]').click();await p.waitForFunction(()=>/MFL may already have it.*stays held/.test(document.querySelector('.lr-notices').innerText));assert.equal(await p.locator('.lr-waiting').count(),1);await later(p);await p.locator('[data-fk^="check:"]').click();await p.waitForFunction(()=>/never reached MFL/.test(document.querySelector('.lr-notices p').innerText));};
 try{
  browser=await tools.pw.chromium.launch();
  await Promise.all([[1440,'light'],[375,'dark'],[320,'light']].map(async([w,theme])=>{
   const p=await open(w,'auctions/room',theme);await p.selectOption('#lr-day',{index:3});for(const v of ['open','results','activity']){await p.click('[data-fk="lr-view:'+v+'"]');await look(p,v);}
   // Aug 2, 2026, 8 AM: MFL showed four salaries wrongly that morning, so three teams' own room is a range. Nothing here says so about another team
   const late=await p.locator('#lr-day option').evaluateAll(l=>l.find(o=>Number(o.value)===Date.UTC(2026,7,2,12))?.value);assert.ok(late);await p.selectOption('#lr-day',late);await p.click('[data-fk="lr-view:open"]');await look(p,'late in the auction');
   // No team's money but its own (AV1-Q2): the league-wide table has only what everyone can see. A team over the cap reads it in its own maximum, below.
   const teams=await p.locator('.ar-track').innerText();assert.doesNotMatch(teams,/300,000|Room left|over the cap|salary/i);assert.doesNotMatch(teams,/Not valid/i,'the 2026 record never calls a real team’s auction not valid');
   await p.click('[data-fk="lr-event:era"]');await p.selectOption('#lr-day',{index:2});await look(p,'expired rookies');await p.close();
   const d=await open(w,'rookie-draft/draft-room',theme);await settings(d);await d.selectOption('#lr-day',{index:3});for(const v of ['board','players','list','activity']){await part(d,v);await look(d,v);}
   await part(d,'board');for(const v of w>=1024?['grid','round','team']:['round','team']){await d.click('[data-fk="lr-layout:'+v+'"]');await look(d,'board '+v);}await d.close();
  }));
  // Who may be available: the same checks for its own controls on a phone.
  const c=await open(375,'auctions/room');await c.evaluate(()=>{location.hash='#/auctions/prepare';});await c.waitForSelector('.lr-coming');assert.deepEqual(await c.evaluate(()=>[...document.querySelectorAll('.lr-coming :is(button,select,input)')].filter(n=>n.getClientRects().length&&!n.closest('.dr-player')&&n.getBoundingClientRect().height<44).map(n=>n.textContent.slice(0,30))),[]);await c.close();
  // The bid panel is one step, as approved: the amount, what it does and the exact words are all on the panel the button is on.
  // Opening it also selects him on the board, so he is selected first and the board has nothing else to change.
  // A bid without practice ends at "nothing was sent", and the board doesn't change.
  const p=await open(1440,'auctions/room');await p.selectOption('#lr-day',{index:3});await p.click('[aria-label="Show my maximum for Ryan Eckley"]');const before=await p.locator('.lr-main').innerText();
  const bid=async(name,amount,press)=>{await p.click('[aria-label="Bid on '+name+'"]');await p.fill('#lr-amount',String(amount));await box(p).getByRole('button',{name:press}).click();await p.waitForTimeout(150);const t=await box(p).innerText();await p.keyboard.press('Escape');await p.waitForTimeout(100);return t;};
  assert.match(await bid('Ryan Eckley',4000,'Submit bid'),/Nothing was sent/);assert.equal(await p.locator('.lr-main').innerText(),before);
  // Too much is refused before the last step, with the most he can bid.
  await p.click('[aria-label="Bid on Ryan Eckley"]');await p.fill('#lr-amount','290000');assert.match(await p.locator('#lr-amount-why').innerText(),/more than you can bid.*The most is/);assert.equal(await box(p).getByRole('button',{name:'Submit bid'}).isDisabled(),true);await p.keyboard.press('Escape');
  // Practice: each answer reads differently, an unsettled one takes the money figure away and gives it back when checked.
  await p.check('#lr-practice');assert.match(await bid('Ryan Eckley',4000,'Submit practice bid'),/Practice: Leading/);
  await p.selectOption('#lr-answer','refused');assert.match(await bid('Alex Wright',3000,'Submit practice bid'),/not changed/);
  await p.selectOption('#lr-answer','lost');assert.match(await bid('Derwin James',4000,'Submit practice bid'),/not confirmed/);assert.match(await p.locator('.lr-pin').innerText(),/Not verified/);assert.match(await p.locator('.lr-board tr',{hasText:'Derwin James'}).innerText(),/Practice[\s\S]*Not confirmed/);
  // It never arrived, but it holds money and a spot: the bar, the money panel and the team row all say Practice.
  assert.match(await p.locator('.lr-pin').innerText(),/Practice numbers, not 2026/);assert.match(await p.locator('.ar-maximum').innerText(),/Practice/);await p.click('[data-fk="lr-view:open"]');assert.match(await p.locator('.ar-track tr',{hasText:'L.A. Looks'}).innerText(),/Practice/);await p.click('[data-fk="lr-view:open"]');
  await checkTwice(p);assert.doesNotMatch(await p.locator('.lr-pin').innerText(),/Not verified/);
  // A bid stuck on the way: checking MFL doesn't free its money, stopping it does.
  await p.selectOption('#lr-answer','stuck');await p.click('[aria-label="Bid on Derwin James"]');await p.fill('#lr-amount','4000');await box(p).getByRole('button',{name:'Submit practice bid'}).click();await p.waitForFunction(()=>/not confirmed/i.test([...document.querySelectorAll('dialog,[role=dialog]')].at(-1)?.innerText??''));await p.keyboard.press('Escape');
  await p.locator('[data-fk^="check:"]').click();await p.waitForFunction(()=>/may still arrive/.test(document.querySelector('.lr-notices').innerText));assert.match(await p.locator('.lr-pin').innerText(),/Not verified/);
  await p.getByRole('button',{name:'Stop it and check MFL'}).click();await p.waitForFunction(()=>/MFL may still take it/.test(document.querySelector('.lr-notices p').innerText));
  // stopping ends only this side: the money stays held, in words, until MFL's list is read again after the wait
  assert.match(await p.locator('.lr-waiting').innerText(),/stays held until MFL’s list is checked again, 2 minutes after the stop/);assert.match(await p.locator('.lr-pin').innerText(),/Not verified/);assert.equal(await p.getByRole('button',{name:'Stop it and check MFL'}).count(),0);
  await later(p);assert.equal(await p.locator('.lr-waiting').count(),1);await p.getByRole('button',{name:'Check MFL'}).click();await p.waitForFunction(()=>/never reached MFL/.test(document.querySelector('.lr-notices p').innerText));assert.doesNotMatch(await p.locator('.lr-pin').innerText(),/Not verified/);assert.equal(await p.locator('.lr-waiting').count(),0);
  // A lost connection freezes the board, says how old it is and pauses bids; reconnecting catches up.
  const pinned=await p.locator('.lr-main').innerText();await p.click('[data-fk="lr-connection"]');for(let i=0;i<4;i++)await p.click('[data-fk="replay-next"]');assert.equal(await p.locator('.lr-main').innerText(),pinned);assert.match(await p.locator('.lr-notices').innerText(),/Reconnecting.*last read Mon Jul 27.*ago/);
  await p.locator('.lr-board [data-fk^="bid:"]').first().click();assert.match(await box(p).innerText(),/isn’t up to date/);await p.keyboard.press('Escape');await p.click('[data-fk="lr-connection"]');assert.notEqual(await p.locator('.lr-main').innerText(),pinned);assert.doesNotMatch(await p.locator('.lr-notices').innerText().catch(()=>''),/Reconnecting/);
  // Whatever practice made says Practice, in words: the badge, the notice, the win, the activity and every team it moved. What 2026 recorded doesn't.
  const said=async(page,sel)=>page.locator(sel).innerText();
  assert.match(await said(p,'.lr-badge'),/^Practice, not the 2026 results$/);await p.selectOption('#lr-answer','normal');await p.selectOption('#lr-day',{index:4});await p.waitForTimeout(150);
  await p.click('[data-fk="lr-view:results"]');const won=await p.locator('.lr-main table:not(.ar-track) tbody tr').evaluateAll(rows=>rows.map(r=>r.innerText)),eckley=won.filter(t=>/Ryan Eckley/.test(t));assert.equal(eckley.length,1);assert.match(eckley[0],/Practice/);assert.ok(won.length>10);assert.deepEqual(won.filter(t=>/Practice/.test(t)),eckley);assert.match(await said(p,'.lr-work [role=status]'),/1 from practice, not 2026/);
  assert.match(await said(p,'.lr-notices'),/Practice: (You won Ryan Eckley|Ryan Eckley went to|You were outbid on Ryan Eckley)/);assert.match(await said(p,'.lr-pin'),/Practice numbers, not 2026/);
  await p.click('[data-fk="lr-view:activity"]');const feed=await p.locator('.lr-feed li').evaluateAll(rows=>rows.map(r=>r.innerText));assert.ok(feed.some(t=>/Ryan Eckley/.test(t)));for(const t of feed)assert.equal(/Practice/.test(t),/Ryan Eckley/.test(t),t);
  await p.click('[data-fk="lr-view:open"]');assert.match(await p.locator('.ar-track tr',{hasText:'L.A. Looks'}).innerText(),/Practice/);
  // Off: nothing of it is left, in any view. The only word left is the switch itself.
  await p.uncheck('#lr-practice');assert.equal(await said(p,'.lr-badge'),'Replay of 2026');
  for(const v of ['open','results','activity']){await p.click('[data-fk="lr-view:'+v+'"]');const t=await said(p,'.lr-room');assert.deepEqual(t.match(/practice[^\n]*/gi),['Practice bids'],v);}
  await p.close();
  // The draft stops for this team in practice; only an eligible, untaken player can be picked; the board shows the pick once it is confirmed.
  const d=await open(1440,'rookie-draft/draft-room');await d.check('#lr-practice');await d.selectOption('#lr-day',{index:3});await d.selectOption('#lr-speed','2m');await d.click('[data-fk="replay-play"]');await d.waitForFunction(()=>document.querySelector('.lr-pin-draft.is-turn')&&/on the clock at 3\.08/.test(document.querySelector('.lr-notices').innerText),null,{timeout:60000});
  // A pick that never arrives: its slot and the bar say Practice until MFL is checked, then nothing does.
  const find=async who=>{await d.fill('#lr-search',who);await d.locator('.dm-players').getByRole('button',{name:'Select '+who}).click();};
  await d.selectOption('#lr-answer','lost');await find('Aiden Fisher');await box(d).getByRole('button',{name:'Submit practice pick'}).click();await d.waitForTimeout(200);assert.match(await box(d).innerText(),/not confirmed/);await d.keyboard.press('Escape');
  assert.match(await d.locator('.lr-slot',{hasText:'3.08'}).innerText(),/Selection pending\s+L\.A\. Looks\s+Practice/);assert.match(await d.locator('.lr-pin').innerText(),/Practice draft, not 2026/);await checkTwice(d);assert.doesNotMatch(await d.locator('.lr-slot',{hasText:'3.08'}).innerText(),/Practice/);assert.doesNotMatch(await d.locator('.lr-pin').innerText(),/Practice/);await d.selectOption('#lr-answer','normal');
  const who='Aiden Fisher';await find(who);await box(d).getByRole('button',{name:'Submit practice pick'}).click();await d.waitForTimeout(200);assert.match(await box(d).innerText(),/Practice: Selected/);await d.keyboard.press('Escape');
  assert.match(await d.locator('.lr-grid').innerText(),new RegExp('3\\.08\\s+'+who+'\\s+\\w+ · L\\.A\\. Looks\\s+Practice'));
  assert.equal(await d.locator('.lr-badge').innerText(),'Practice, not the 2026 results');assert.match(await d.locator('.lr-pin').innerText(),/Practice draft, not 2026/);assert.match(await d.locator('.lr-mine li',{hasText:who}).innerText(),/Practice/);
  await part(d,'activity');const picks=await d.locator('.lr-feed li').evaluateAll(rows=>rows.map(r=>r.innerText));for(const t of picks.filter(t=>/ picked /.test(t)))assert.equal(/Practice/.test(t),/^.*3\.08 /s.test(t),t);
  await d.uncheck('#lr-practice');assert.equal(await d.locator('.lr-badge').innerText(),'Replay of 2026');for(const v of ['board','players','list','activity']){await part(d,v);assert.deepEqual((await d.locator('.lr-room').innerText()).match(/practice[^\n]*/gi),['Practice picks'],v);}await d.close();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
 assert.deepEqual([...new Set(found)],[]);
});

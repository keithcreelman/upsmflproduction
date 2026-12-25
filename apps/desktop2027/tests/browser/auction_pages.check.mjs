// The Auctions pages around the room: an address for each auction, and history that stays open all year.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from './sample_league.mjs';
const tools=loadTools();
test('Auctions: each auction has its own address, and History is open with no auction running',{skip:!tools,timeout:110000},async()=>{
 const {s}=season(),server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,found=[];let browser;
 const open=async(hash,{width=1280,theme='dark'}={})=>{const p=await browser.newPage({viewport:{width,height:900}});p.on('pageerror',e=>found.push(hash+' '+e.message));p.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET')found.push(hash+' asked '+r.url());});
  await p.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);await p.goto(base+'/#/'+hash);await p.waitForFunction(()=>window.__upsReady===true&&document.querySelector('.ar-page'));return p;};
 const where=p=>p.evaluate(()=>location.hash),title=p=>p.locator('.ar-title h1').innerText(),look=async(p,name)=>{const m=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,odd:/undefined|\bNaN\b|\[object|\b[Ll]ots?\b/.exec(document.querySelector('.ar-page').innerText)?.[0]}));if(m.wide>0)found.push(name+' '+m.wide+'px sideways');if(m.odd)found.push(name+' says '+m.odd);for(const v of await runAxe(p,tools.axeSource))found.push(name+' '+v.id+' '+v.nodes[0]);};
 try{
  browser=await tools.pw.chromium.launch();
  // One link opens one auction, wherever it is opened, and the address follows the switch without adding a step to Back.
  let p=await open('auctions/room/expired-rookie-auction');assert.match(await title(p),/^Expired Rookie Auction/);const steps=await p.evaluate(()=>history.length);
  await p.click('[data-fk="lr-event:faa"]');assert.equal(await where(p),'#/auctions/room/free-agent-auction');assert.equal(await p.evaluate(()=>history.length),steps);
  await p.click('[data-fk="lr-event:era"]');for(const [tab,hash] of [['tab:prepare','prepare'],['tab:results','my-results'],['tab:history','history'],['tab:room','room']]){await p.click('.ar-tabs [data-fk="'+tab+'"]');await p.waitForFunction(h=>location.hash===h,'#/auctions/'+hash+'/expired-rookie-auction');assert.match(await title(p),/^Expired Rookie Auction/,tab);}
  // A plain address stays as it was given. Coming back to one while the other auction is in view names it, so the address never says less than the page.
  await p.evaluate(()=>{location.hash='#/auctions/room';});await p.waitForFunction(()=>location.hash==='#/auctions/room/expired-rookie-auction');const q=await open('auctions/prepare');assert.match(await title(q),/^Free Agent Auction/);assert.equal(await where(q),'#/auctions/prepare');await q.close();
  // An address with a moment opens the replay at that moment, then keeps only the auction.
  const at=Date.parse('2026-07-30T00:00:00Z');await p.close();p=await open('auctions/room/free-agent-auction/'+at);assert.match(await p.locator('.ar-phase').innerText(),/day 5/);assert.match(await p.locator('.ar-band').innerText(),/In this replay, bids stop at this time\./);assert.equal(await where(p),'#/auctions/room/free-agent-auction');await p.close();
  for(const [width,theme] of [[1280,'dark'],[375,'light'],[320,'dark']]){
   const h=await open('auctions/history',{width,theme});const text=await h.locator('.ar-panel').innerText();assert.match(text,/No auction is running/);assert.match(text,/2012–2020 Not available in this view\. This doesn’t mean there were no auctions\./);assert.match(text,/none in May/);await look(h,'history '+width);
   await h.click('[data-fk="hist:era"]');assert.equal(await h.locator('.ar-panel tbody tr').count(),6);assert.doesNotMatch(await h.locator('.ar-panel table').innerText(),/FAA/);await h.selectOption('#auction-seasons','2024');assert.match(await h.locator('.ar-panel tbody').innerText(),/2024[\s\S]*14[\s\S]*\$259,000/);await h.close();
  }
  assert.deepEqual(found,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
/** The season these pages are about, from the pinned league files, so the figures are the real ones. */
const {pinned}=await import('../lib/pinned.mjs'),{APP}=await import('../lib/files.mjs');
test('Prepare, Franchise research and Results at every width: the plan stays in the browser, results sort, search and save, and the bid is never the contract',{skip:!tools,timeout:170000},async()=>{
 const {league}=await pinned(APP,{league:true}),server=createLocalPreview(league,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,found=[];let browser;
 const open=async(hash,{width=1280,theme='dark',team='0008'}={})=>{const p=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});p.on('pageerror',e=>found.push(hash+' '+e.message));p.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('blob:')||r.method()!=='GET'||r.postData())found.push(hash+' asked '+r.method()+' '+r.url());if(/4321|quiet/i.test(r.url()))found.push('the plan left the page');});
  await p.addInitScript(([t,f])=>{if(!localStorage.getItem('ups2.f0.prefs'))localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(f));},[theme,team]);await p.goto(base+'/#/'+hash);await p.waitForFunction(()=>window.__upsReady===true&&document.querySelector('.ar-page .ar-block'));return p;};
 const look=async(p,name,width)=>{const m=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,text:document.querySelector('.ar-page').innerText,low:innerWidth<700?[...document.querySelectorAll('.ar-panel :is(button,select,input)')].filter(n=>n.getClientRects().length&&!n.closest('.dr-player')&&n.getBoundingClientRect().height<32).map(n=>n.getAttribute('aria-label')??n.textContent.slice(0,30)):[]}));
  if(m.wide>0)found.push(name+' '+width+' '+m.wide+'px sideways');if(/undefined|\bNaN\b|\[object|\b[Ll]ots?\b|recommend(ed)? bid|\bgrade\b/i.test(m.text))found.push(name+' says '+/undefined|\bNaN\b|\[object|\b[Ll]ots?\b|recommend(ed)? bid|\bgrade\b/i.exec(m.text)[0]);if(m.low.length)found.push(name+' '+width+' small: '+[...new Set(m.low)].slice(0,3));for(const v of await runAxe(p,tools.axeSource))found.push(name+' '+width+' '+v.id+' '+v.nodes[0]);};
 try{
  browser=await tools.pw.chromium.launch();
  for(const [width,theme] of [[1280,'light'],[375,'dark'],[320,'light']])for(const page of ['prepare/free-agent-auction','prepare/expired-rookie-auction','my-targets','franchise-research','my-results/free-agent-auction','my-results/expired-rookie-auction','league-results/free-agent-auction','league-results/expired-rookie-auction','auction-summary/free-agent-auction','auction-summary/expired-rookie-auction']){const p=await open('auctions/'+page,{width,theme});await look(p,page,width);await p.close();}
  // Prepare: real dates from the calendar, the ruling with no reset, and a plan only this browser has.
  let p=await open('auctions/prepare/free-agent-auction');const text=await p.locator('.ar-prep').innerText();
  assert.match(text,/Cutdown deadline[\s\S]*Jul 29, 2027 · 12:00 PM ET[\s\S]*48 hours before the opening[\s\S]*Final nomination day[\s\S]*Aug 10, 2027[\s\S]*12 days is the planning window, not a cutoff/);assert.match(text,/there is no reset before the auction/);assert.match(text,/Your 2027 offseason cuts: not available yet/);assert.match(text,/A missed day costs \$3,000 .*then \$7,000, then \$15,000/);assert.match(text,/No actions required/);
  await p.locator('.lr-coming .research-star').first().click();const target=p.locator('[data-fk^="plan:target:"]').first(),note=p.locator('[data-fk^="plan:note:"]').first();await target.fill('4321');await target.press('Tab');assert.match(await p.locator('.ar-prep').innerText(),/Not saved: use steps of \$1,000/);
  await target.fill('6000');await target.press('Tab');await note.fill('quiet one');await note.press('Tab');await p.reload();await p.waitForSelector('[data-fk^="plan:target:"]');assert.equal(await target.inputValue(),'6000');assert.equal(await note.inputValue(),'quiet one');
  await p.evaluate(()=>localStorage.setItem('ups2.f0.viewingAs',JSON.stringify('0001')));await p.close();
  // The same research page for two owners, word for word.
  const words=async team=>{const q=await open('auctions/franchise-research',{team}),t=await q.locator('.ar-panel').innerText();await q.close();return t;};const research=await words('0008');assert.equal(research,await words('0001'));assert.match(research,/the current owner’s seasons only/);assert.doesNotMatch(research,/6000|quiet one/);
  // My results: the bid, the first contract, the later choice and the salaries are four columns.
  p=await open('auctions/results');assert.equal(await p.locator('.ar-subtabs [aria-current=page]').innerText().then(t=>t.split(/\s{2,}|\n/)[0]),'My results');const row=n=>p.locator('.ar-panel tbody tr',{hasText:n}).first();
  assert.deepEqual((await row('Chigoziem Okonkwo').locator('td').allInnerTexts()).map(t=>t.trim()),['Jul 30','$7,000','1-year Auction','2-year · front-loaded (MYAC)','$11,000 · $3,000','$14,000']);assert.match(await p.locator('.ar-head').first().innerText(),/Real Deal Creel · 19 players won · \$189,000 in winning bids/);
  await p.click('[data-fk="mine:here"]');assert.equal(await p.locator('.ar-panel tbody tr').count(),8);await p.fill('#mine-find','okonkwo');assert.equal(await p.locator('.ar-panel tbody tr').count(),1);
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('[data-fk="mine:csv"]')]);assert.equal(file.suggestedFilename(),'ups-2026-free-agent-auction-0008.csv');const csv=(await import('node:fs')).readFileSync(await file.path(),'utf8').trim().split(/\r?\n/);assert.equal(csv.length,2);assert.match(csv[1],/Okonkwo.*7000.*1-year Auction.*11000 \/ 3000.*14000/);await p.close();
  // League results: a chart, a comparison that opens each franchise, every win searchable, and a name that opens the player.
  p=await open('auctions/league-results/free-agent-auction');assert.equal(await p.locator('.ar-bars li').count(),12);assert.equal((await p.locator('.ar-bars li').first().innerText()).replace(/\s+/g,' '),'Real Deal Creel $189,000');assert.match(await p.locator('.ar-half table a').first().getAttribute('href'),/#\/league\/franchises\/0008$/);
  await p.click('.ar-half .sortbtn[data-k="average"]');assert.match(await p.locator('.ar-half tbody tr').first().innerText(),/\$10,750/);await p.fill('#auction-search','hawks');assert.match(await p.locator('.ar-note[role=status]').innerText(),/^11 players$/);await p.fill('#auction-search','josh allen');await p.locator('.ar-half + .ar-block .fo-player').first().click();await p.waitForFunction(()=>/Josh Allen/.test(document.querySelector('.pp-nm')?.innerText??''));await p.close();
  p=await open('auctions/league-results/expired-rookie-auction');assert.match(await p.locator('.ar-side').innerText(),/Pool\s+26[\s\S]*14 · by 6 franchises[\s\S]*original franchise\s+3[\s\S]*Fri May 29, 10:45 AM ET/);await p.click('[data-fk="all:back"]');assert.equal(await p.locator('.ar-split tbody tr').count(),3);await p.close();
  p=await open('auctions/auction-summary/free-agent-auction');assert.deepEqual(await p.locator('.ar-tiles dd').allInnerTexts(),['184','182','$1,315,000','98 of 182']);assert.match(await p.locator('.ar-panel').innerText(),/2 nominations have no recorded win in MFL’s log/);await p.close();
  assert.deepEqual(found,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

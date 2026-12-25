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
  // An address with a moment opens the replay at that moment, then keeps only the auction.
  const at=Date.parse('2026-07-30T00:00:00Z');await p.close();p=await open('auctions/room/free-agent-auction/'+at);assert.match(await p.locator('.ar-phase').innerText(),/day 5/);assert.match(await p.locator('.ar-band').innerText(),/In this replay, bids stop at this time\./);assert.equal(await where(p),'#/auctions/room/free-agent-auction');await p.close();
  for(const [width,theme] of [[1280,'dark'],[375,'light'],[320,'dark']]){
   const h=await open('auctions/history',{width,theme});const text=await h.locator('.ar-panel').innerText();assert.match(text,/No auction is running/);assert.match(text,/2012–2020 Not available in this view\. This doesn’t mean there were no auctions\./);assert.match(text,/none in May/);await look(h,'history '+width);
   await h.click('[data-fk="hist:era"]');assert.equal(await h.locator('.ar-panel tbody tr').count(),6);assert.doesNotMatch(await h.locator('.ar-panel table').innerText(),/FAA/);await h.selectOption('#auction-seasons','2024');assert.match(await h.locator('.ar-panel tbody').innerText(),/2024[\s\S]*14[\s\S]*\$259,000/);await h.close();
  }
  assert.deepEqual(found,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

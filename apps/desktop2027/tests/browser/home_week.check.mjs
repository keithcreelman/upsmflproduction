// Home during a made-up week, beside Game Day on the same week: the two pages give the same scores, players left and finish figures, Home lists this week's
// starters, and on a phone a player's name inside a sentence keeps its touch height without spreading the lines apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {gameDayWeek,open} from './game_day_week.mjs';
const tools=loadTools(),flat=l=>l.innerText().then(t=>t.replace(/\s+/g,' '));
async function home(browser,spec,[width,height],theme,run){
 const w=gameDayWeek(spec),server=createLocalPreview(w.s,{commit:'f'.repeat(40)});w.s.liveLineups={week:w.week,readAt:w.now,rows:w.reads.rosters.teams.map(t=>({franchiseId:t.id,starters:t.starters}))};
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const page=await browser.newPage({viewport:{width,height}}),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 try{await open(page,'http://127.0.0.1:'+server.address().port,w,{theme});const band=await flat(page.locator('#gd-band'));await page.evaluate(()=>{location.hash='#/home';});await page.locator('#home-starters').waitFor();await run({page,w,band});assert.deepEqual(errors,[]);}
 finally{await page.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
test('Home and Game Day agree on every score, players left and projected finish, and Home shows this week’s starters',{skip:!tools,timeout:90000},async()=>{
 const browser=await tools.pw.chromium.launch();
 try{for(const stage of ['live','before'])await home(browser,{stage,opponents:3},[1100,900],'light',async({page,w,band})=>{
  const mine=await flat(page.locator('#spotlight')),finishes=[...band.matchAll(/Projected (?:final )?(\d+\.\d)/g)].map(m=>m[1]);
  assert.equal(finishes.length,4,band);for(const [i,f] of finishes.entries())assert.ok(mine.includes((i?'proj ':stage==='live'?'projected final ':'projected ')+f),stage+' '+f+': '+mine);
  assert.deepEqual([...mine.matchAll(/(\d+) to play/g)].map(m=>m[1]).sort(),[...band.matchAll(/(\d+) to play/g)].map(m=>m[1]).sort());
  const box=page.locator('#home-starters');assert.match(await flat(box),new RegExp((stage==='live'?'My starters so far':'My starters')+' · Week '+w.week));assert.equal(await box.locator('li').count(),18);
  if(stage==='live')for(const n of [...band.matchAll(/(?<!−|\+|leads by |Projected |final |\d)(\d+\.\d)(?! ·)/g)].map(m=>m[1]).slice(0,1))assert.ok(mine.includes(n));
  else assert.equal(await box.locator('b.num').count(),0,'no score before kickoff, and none made up');
 });}finally{await browser.close();}
});
test('On a phone, a linked name in the injury update and My team news keeps its touch height without stretching the sentence',{skip:!tools,timeout:90000},async()=>{
 const browser=await tools.pw.chromium.launch();
 try{for(const [size,theme] of [[[375,812],'light'],[[320,700],'dark']])await home(browser,{stage:'live',opponents:3},size,theme,async({page})=>{
  const seen=await page.evaluate(()=>[...document.querySelectorAll('#home-alerts p .hplayer,.hnews p .hplayer')].map(b=>{const p=b.closest('p'),r=document.createRange();r.selectNodeContents(p);
   const lines=[...new Set([...r.getClientRects()].filter(x=>x.width>2&&x.height<30).map(x=>Math.round((x.top+x.bottom)/2/6)))].length;return {touch:b.getBoundingClientRect().height,p:p.getBoundingClientRect().height,lines};}));
  assert.ok(seen.length>=2,'the made-up week has names in both places');
  for(const x of seen){assert.ok(x.touch>=43.5,JSON.stringify(x));assert.ok(x.p<=x.lines*26,size[0]+': '+JSON.stringify(x));}
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);
 });}finally{await browser.close();}
});

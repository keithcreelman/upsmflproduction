// The approved auction room in a real browser: the band that stays in view, one maximum for the selected player, the bid panel's states, and the nomination page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from './sample_league.mjs';
const tools=loadTools();
test('The auction room: clock and maximum stay in reach, and every state of the bid panel is told apart',{skip:!tools,timeout:110000},async()=>{
 const {s}=season(),server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,found=[];let browser;
 const open=async(w,team,theme,when,h=812)=>{
  const p=await browser.newPage({viewport:{width:w,height:h}});p.asked=[];p.on('pageerror',e=>found.push(w+' '+e.message));p.on('request',r=>p.asked.push(r.method()+' '+r.url()+' '+(r.postData()??'')));
  await p.addInitScript(([t,f])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(f));},[theme,team]);
  await p.goto(base+'/#/auctions/room');await p.waitForFunction(()=>window.__upsReady===true&&document.querySelector('.lr-replay'));await go(p,when);return p;
 };
 /** Moves the replay to one moment, the way "Go to" does. */
 const go=(p,when)=>p.evaluate(at=>{const s=document.querySelector('#lr-day'),o=new Option('test',String(at));s.append(o);s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));},Date.parse(when));
 const sheet=p=>p.locator('.ar-sheet-layer'),axe=async(p,where)=>{for(const v of await runAxe(p,tools.axeSource))found.push(where+' '+v.id+' '+v.nodes[0]);};
 try{
  browser=await tools.pw.chromium.launch();
  // At a phone's width, far down the page: the clock, the maximum and the bid button are on screen, and the button opens the bid.
  for(const [w,theme] of [[375,'light'],[320,'dark']]){
   const p=await open(w,'0008',theme,'2026-07-30T00:00:00Z');assert.equal(await p.locator('.ar-bar.is-on').count(),0,'not while the band itself shows');await p.evaluate(()=>scrollTo(0,2500));await p.waitForSelector('.ar-bar.is-on .ar-bar-in');
   const bar=await p.locator('.ar-bar').innerText();assert.match(bar,/58m\s+closes next, estimate · Mac Jones/);assert.match(bar,/At most\s+\$\d+,000/);assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.ar-bar-in > div:not(.is-wide) > span')].every(n=>n.scrollWidth<=n.clientWidth+1)),'the whole name shows');const at=await p.locator('.ar-bar-bid').boundingBox();assert.ok(at.y>=0&&at.y+at.height<812&&at.x+at.width<=w&&at.height>=44);
   await p.locator('.ar-bar-bid').click();await sheet(p).waitFor();assert.ok(await p.locator('#lr-amount').isVisible());const go2=await sheet(p).locator('.udlg-f .pri').boundingBox();assert.ok(go2.y+go2.height<=812,'the submit button is on screen');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);assert.deepEqual(await sheet(p).evaluate(n=>{for(const d of n.querySelectorAll('details'))d.open=true;return [...n.querySelectorAll('button,input,summary')].map(x=>[x.id||x.textContent,x.getBoundingClientRect()]).filter(([,b])=>b.height<44||b.width<44).map(([t])=>t);}),[],'everything to press or fill is at least 44 px');await axe(p,'bid panel '+w);await p.close();
  }
  // A team over the cap reads it in its own maximum, and whose figures those are. Nobody else's page says so.
  const o=await open(1280,'0009','light','2026-08-02T12:00:00Z');await o.locator('.lr-board [data-pick]').first().click();assert.match(await o.locator('.ar-maximum').innerText(),/None now[\s\S]*over the cap by \$24,000\..*That’s by that morning’s salary copy, not checked against MFL/);assert.equal(await o.locator('.lr-rail h2').allInnerTexts().then(t=>t.join()),(await o.locator('.lr-rail h2').allInnerTexts()).filter(t=>/^(Maximum bid|Outbid)/.test(t)).join(),'one money figure beside the board');await o.close();
  // The board, the band and the maximum's parts agree on the selected player.
  const p=await open(1280,'0008','dark','2026-07-30T00:00:00Z');const band=await p.locator('.ar-band').innerText();for(const t of [/Bidding closes next/,/Mac Jones/,/Active auctions\s+35\s+Leading 5 · Outbid 5/,/Players won so far\s+81/,/Nominations today\s+2 of 2/])assert.match(band,t);
  await p.locator('.lr-board tr',{hasText:'Devin Bush'}).locator('[data-pick]').click();const shown=[await p.locator('.ar-band > div').last().innerText(),await p.locator('.ar-card').innerText()].map(t=>t.match(/At most\s+\$([\d,]+)/)[1]);assert.equal(shown[0],shown[1]);assert.match(await p.locator('.ar-card').innerText(),/Devin Bush · LB[\s\S]*upper bound/);
  assert.match(await p.locator('.ar-alerts').innerText(),/No actions required: today’s nominations made, 2 of 2[\s\S]*LB 2 · DB 2 still open[\s\S]*information, not an action/);
  await p.getByRole('button',{name:'Bid on Devin Bush'}).first().click();const text=await sheet(p).innerText();for(const t of [/private · never shown/,/Submitting is not winning/,/Affordability: Not verified/,/Exactly what you’re submitting/,/You bid on Devin Bush/,/Submit bid · \$2,000/])assert.match(text,t);
  await p.fill('#lr-amount','5000');assert.match(await sheet(p).innerText(),/Your maximum: \$5,000[\s\S]*Submit bid · \$5,000/);await p.fill('#lr-amount','5500');assert.match(await p.locator('#lr-amount-why').innerText(),/whole thousands/);assert.equal(await sheet(p).locator('.udlg-f .pri').isDisabled(),true);await axe(p,'bid panel 1280');
  // A larger roster is the owner's own what-if, inside the details: it says so, keeps more back, and moves neither the maximum nor the button.
  // He makes 25 players. The rule keeps $3,000 for three open lineup spots (more than the two to 27); 30 players keeps $5,000 for five spots, so $2,000 less.
  await sheet(p).evaluate(n=>{for(const d of n.querySelectorAll('details'))d.open=true;});await p.fill('#lr-amount','5000');const total=()=>sheet(p).locator('.is-total').innerText(),before=await total(),idea=sheet(p).locator('.ar-whatif');assert.match(await idea.innerText(),/27 players at the close is the rule, and it sets your maximum/);await idea.locator('select').selectOption('30');
  const said=await idea.locator('[role=status]').innerText(),rule=Number(before.match(/\$([\d,]+)/)[1].replace(/,/g,''));assert.match(said,/^For 30 players, \$5,000 would be kept back[\s\S]*Only a what-if: your maximum stays as above/);assert.equal(rule-Number(said.match(/at most \$([\d,]+)/i)[1].replace(/,/g,'')),2000);assert.equal(await total(),before);assert.equal(await sheet(p).locator('.udlg-f .pri').innerText(),'Submit bid · $5,000');await idea.locator('select').selectOption('');await p.keyboard.press('Escape');
  // The strip of players just won can be stopped, and the tracker says no team missed anything.
  await p.click('[data-fk="ticker"]');assert.equal(await p.locator('[data-fk="ticker"]').innerText(),'Play');assert.doesNotMatch(await p.locator('.ar-tracker').innerText(),/missed|violation/i);
  // The nomination page: a page, not a window. Target, note and view stay in this browser.
  await p.click('[data-fk="lr-nominate"]');assert.equal(await p.locator('[role=dialog]').count(),0);assert.match(await p.locator('.ar-pool').innerText(),/Nominations: 2 of 2 made today[\s\S]*midnight ET/);assert.equal(await p.locator('.ar-pool-table tbody tr').count(),16);assert.equal(await p.locator('[data-fk="nom-chosen"]').isDisabled(),true);
  p.asked.length=0;await p.fill('#lr-plan-target','7000');await p.fill('#lr-plan-note','quiet plan');await p.locator('#lr-plan-note').blur();await p.waitForTimeout(100);await p.click('[data-fk="pool:fills"]');assert.ok((await p.locator('.ar-pool-table td[data-column="opens"]').allInnerTexts()).every(t=>/open/.test(t)));
  await p.click('[data-fk="pool:views"]');await p.fill('#lr-view-name','Needs');await p.click('[data-fk="pool:save"]');assert.match(await p.locator('[data-fk="pool:views"]').innerText(),/Needs/);await p.click('[data-fk="pool:all"]');await axe(p,'nomination page');
  assert.match(await p.locator('.ar-pool-table').innerText(),/\$7,000/);assert.deepEqual(p.asked.filter(x=>/7000|quiet|Needs/.test(x)||!x.startsWith('GET')),[],'nothing private was asked or sent');assert.ok(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('auctionplan.0008.views'))));
  await p.click('[data-fk="pool:back"]');assert.equal(await p.locator('.lr-board').count(),1);
  // The eight approved statuses, each with its meaning.
  await p.click('[data-fk="lr-view:activity"]');assert.deepEqual((await p.locator('.ar-key li > :first-child').allInnerTexts()).map(t=>t.trim()),['Nominated','Bid placed','Leading','Outbid','Won','Not won','Not confirmed','Not changed']);await p.close();
  // A team that would be past 35 can't raise: the reason is on the row, before anything is pressed, and the button is off.
  const f=await open(1280,'0006','light','2026-07-31T17:00:00Z');await f.click('[data-fk="lr-filter:leading"]');const row=f.locator('.lr-board tr',{hasText:'Raise max'}).first();assert.match(await row.innerText(),/can’t raise now[\s\S]*36 players, and the most is 35/);assert.equal(await row.getByRole('button',{name:/^Raise max/}).isDisabled(),true);
  // A player this team released whose contract isn't on record: his own state, and nothing can be submitted.
  await f.click('[data-fk="lr-filter:all"]');await f.fill('#lr-search','McCaffrey');await f.getByRole('button',{name:'Bid on Luke McCaffrey'}).first().click();assert.match(await sheet(f).locator('.ar-checks .is-ask').innerText(),/Ask the commissioner first[\s\S]*isn’t on record/);assert.equal(await sheet(f).locator('.udlg-f .pri').isDisabled(),true);assert.equal(f.asked.some(x=>!x.startsWith('GET')),false);await axe(f,'ask the commissioner');await f.close();
  // The commissioner's way in: there for nobody else, and it keeps the auction and the moment being watched. It goes when the sign-in does.
  const m=await open(1280,'0008','light','2026-07-30T00:00:00Z');assert.equal(await m.locator('.ar-commish').count(),0);const proven=async(p,yes)=>{await p.evaluate(async on=>{(await import('/js/components/commissioner/access.js')).useCommissioner(on?{proven:()=>true,subscribe(){}}:null);location.hash='#/auctions/history';},yes);await p.waitForFunction(()=>!document.querySelector('.lr-replay'));await p.evaluate(()=>{location.hash='#/auctions/room';});await p.waitForSelector('.lr-replay');await go(p,'2026-07-30T00:00:00Z');};
  await proven(m,true);assert.equal(await m.locator('.ar-commish').getAttribute('href'),'#/commissioner/seasonal-events/free-agent-auction/'+Date.parse('2026-07-30T00:00:00Z'));await proven(m,false);assert.equal(await m.locator('.ar-commish').count(),0);await m.close();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
 assert.deepEqual([...new Set(found)],[]);
});

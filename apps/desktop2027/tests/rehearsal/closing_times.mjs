// Whose closing time an owner sees, with the room server's own code and the real pages: MFL's time replaces the estimate for a signed-in owner and nobody else,
// a bid is still taken after the estimate runs out, and nothing old is kept when MFL's page can't be read.
//   UPS_ROOMS_SERVER=<copy of the room server's branch, 278b0c40e or later> UPS_PLAYWRIGHT_DIR=<...> node tests/rehearsal/closing_times.mjs
import assert from 'node:assert/strict';
import {setStage,ET} from './stage.mjs';
const HOUR=3600000,SHOTS=process.env.UPS_ROOMS_SHOTS??null,st=await setStage({event:'faa',seed:3,startAt:ET('2027-08-02T12:00')}),{mfl,clock}=st,wait=ms=>new Promise(r=>setTimeout(r,ms));
let done=0;const say=t=>{done++;console.log('  ✓ '+t);};
try{
 const free=mfl.league.pool.faa,[a,b,x]=free,put=(id,kind,team,player,amount)=>mfl.send({id,kind,team,player,amount});
 await put('made-up-0001','nominate','0002',a,1000);await put('made-up-0002','nominate','0003',b,1000);await put('made-up-0003','nominate','0004',x,1000);
 // MFL's own clock disagrees with the rule the estimate uses: three hours more for the first, three hours less for the second
 mfl.truth.lots.get(a).since+=3*HOUR;mfl.truth.lots.get(b).since-=3*HOUR;
 const on=await st.api('0008','POST','switch',{actions:'on'});assert.equal(on.status,200,JSON.stringify(on.body));   // the commissioner's own switch, in this made-up league only
 const mine=await st.open('0001'),guest=await st.open(null,{viewing:'0001'});
 const look=async()=>{clock.jump(60000);for(const d of [mine,guest])await d.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await wait(900);};
 const rows=d=>d.page.locator('.lr-board tbody tr').evaluateAll(l=>Object.fromEntries(l.map(r=>[/Player (\d{5})/.exec(r.innerText)?.[1],{left:r.querySelector('.ar-left')?.innerText.replace(/\s+/g,' ').trim(),bid:!!r.querySelector('[data-fk^="bid:"]:not([disabled])')}]).filter(([id])=>id))),head=d=>d.page.locator('.lr-board thead').innerText(),hours=t=>{const m=/(?:(\d+)d )?(?:(\d+)h )?(\d+)m/.exec(t);return m?Number(m[1]||'0')*24+Number(m[2]||'0')+Number(m[3])/60:null;},near=(t,h)=>Math.abs(hours(t)-h)<.2;
 await look();await look();let m=await rows(mine),g=await rows(guest);const sent=st.log.filter(e=>/^faa\/mine/.test(e.path)&&e.status===200).at(-1);
 assert.deepEqual(Object.keys(sent.answer.closesAt).sort(),[a,b,x].sort(),'the server sends a time for all three');say('the room server sends MFL’s closing times with the owner’s own view');
 assert.ok(near(m[a].left,27)&&near(m[b].left,21)&&near(m[x].left,24),JSON.stringify(m));assert.match(await head(mine),/MFL’s time/);assert.match(await mine.page.locator('.ar-band').innerText(),/MFL’s time[\s\S]*Bids are still taken after this time, until MFL records the win\./);say('signed in: the page shows MFL’s own times, 27, 21 and 24 hours');
 assert.ok([a,b,x].every(id=>near(g[id].left,24)),JSON.stringify(g));assert.match(await head(guest),/estimate/);assert.match(await guest.page.locator('.ar-band').innerText(),/estimate/);say('not signed in: the same three are the league’s estimate, 24 hours, and say so');
 if(SHOTS)for(const [n,d] of [['mfl_times',mine],['estimates',guest]])await d.page.screenshot({path:SHOTS+'/closing_'+n+'.png'});
 // two hours past the estimate, MFL still has an hour on the first player
 clock.jump(26*HOUR-3*60000);mfl.tick();await look();await look();m=await rows(mine);assert.ok(near(m[a].left,1)&&m[a].bid,JSON.stringify(m[a]));say('past the estimate he’s still open on MFL’s time');
 g=await rows(guest);assert.match(g[a].left,/Closing now/);say('without MFL’s time the same player reads “Closing now”, never closed or won');
 await mine.page.locator('[data-fk="bid:'+a+'"]').first().click();await mine.page.waitForSelector('#lr-amount');await mine.page.fill('#lr-amount','5000');await mine.page.locator('.udlg-f .ubtn.pri').click();
 for(let i=0;i<40&&mfl.truth.lots.get(a).leader!=='0001';i++)await wait(250);assert.equal(mfl.truth.lots.get(a).leader,'0001');assert.equal(st.sends.filter(s=>s.player===a&&s.team==='0001').length,1);say('a bid after the estimate ran out reached MFL, once');
 await wait(400);await mine.page.keyboard.press('Escape');await look();await look();m=await rows(mine);assert.ok(near(m[a].left,24),JSON.stringify(m[a]));say('the new leader’s clock is MFL’s own');
 // the connection drops: the page says so, the open bid panel turns its button off and gives the reason, and no new one opens until the board is current again
 const before=st.asked.length,p=mine.page,notices=()=>p.locator('.lr-notices').innerText().catch(()=>'');await p.locator('[data-fk="bid:'+x+'"],[data-fk="bid:'+a+'"]').first().click();await p.waitForSelector('#lr-amount');
 await mine.context.setOffline(true);for(let i=0;i<60&&!/Reconnecting/.test(await notices());i++){await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await wait(250);}
 assert.match(await notices(),/Reconnecting\. The board was last read/);await p.fill('#lr-amount','9000');assert.match(await p.locator('#lr-amount-why').innerText(),/The board isn’t up to date/);assert.equal(await p.locator('.udlg-f .ubtn.pri').isDisabled(),true);await p.keyboard.press('Escape');
 await p.locator('.lr-board [data-fk^="bid:"]').first().click();await wait(300);assert.match(await p.locator('.udlg-layer').last().innerText(),/isn’t up to date/);assert.equal(await p.locator('#lr-amount').count(),0);await p.keyboard.press('Escape');assert.equal(st.asked.length,before);
 await mine.context.setOffline(false);for(let i=0;i<60&&/Reconnecting/.test(await notices());i++){await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await wait(250);}
 assert.doesNotMatch(await notices(),/Reconnecting/);await p.locator('.lr-board [data-fk^="bid:"]').first().click();await p.waitForSelector('#lr-amount');await p.keyboard.press('Escape');say('a dropped connection is said, bids are refused until the board is current, and then they work again');
 assert.deepEqual([st.odd,st.outside],[[],[]],'nothing odd on the pages and nothing asked for outside');say('nothing outside this Mac was asked for');
 console.log('PASS '+done+' of '+done);
}catch(e){process.exitCode=1;console.log('FAIL after '+done+': '+e.stack);}finally{await st.close();}

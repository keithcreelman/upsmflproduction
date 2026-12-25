// The Market pages of the made-up league, opened in a browser and signed in: what the Market browser tests start from.
import assert from 'node:assert/strict';
import {loadTools,runAxe} from './harness.mjs';
import {PICTURE_HOSTS} from '../../scripts/lib/dist_config.mjs';
import { simLeague, simSite, SIGN_IN, NOW, ME, OTHER, signInAs } from './sim_league.mjs';
const tools=loadTools();

/** The made-up league that answers (sim_league.mjs), with offers waiting. `refuse` answers those paths the way this site's door does: not offered. */
export async function connectedMarket(browser,{theme='dark',width=1440,window='fcfs',signedIn=true,refuse=[],offers=true,before=null}={}){
 const L=simLeague();L.window=window;before?.(L);   // before: what the league data itself says, which is fixed once the site is open
 const mine=L.teams[ME].map(p=>p.id),theirs=L.teams[OTHER].map(p=>p.id);
 if(offers){L.offers.incoming.push({trade_id:'3',from_franchise_id:OTHER,to_franchise_id:ME,will_give_up:theirs[0]+',FP_'+OTHER+'_2027_2,BB_2000',will_receive:'502,DP_0_3',created_at:'2026-12-22T18:30:00Z',message:'private words'});
  L.offers.outgoing.push({trade_id:'4',from_franchise_id:ME,to_franchise_id:OTHER,will_give_up:'503',will_receive:theirs[1],created_at:'2026-12-21T18:30:00Z'});}
 const answer=L.answer;L.answer=(method,u,body)=>refuse.includes(u.pathname)?Promise.resolve([403,{ok:false}]):answer(method,u,body);
 const server=simSite(L).unref();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({viewport:{width,height:1000}}),errors=[],outside=[];page.setDefaultTimeout(6000);await page.clock.setSystemTime(L.now);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base)&&!(r.resourceType()==='image'&&PICTURE_HOSTS.some(x=>r.url().startsWith(x+'/'))))outside.push(r.url());});await page.route(u=>PICTURE_HOSTS.includes(u.origin),r=>r.abort());   // no picture is really fetched in a test
 await page.addInitScript(t=>localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'})),theme);
 if(signedIn)await signInAs(page,base,SIGN_IN);else await page.goto(base+'/');await page.waitForFunction(()=>/updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
 return {L,page,mine,theirs,panel:page.locator('#market-panel'),box:page.locator('.udlg'),to:r=>page.evaluate(x=>{location.hash='#/'+x;},r),
  clean:async()=>{assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');},
  done:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();await new Promise(r=>{server.close(r);server.closeAllConnections();});}};
}

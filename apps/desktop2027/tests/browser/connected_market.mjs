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
 // the first answer about tag limits draws the page once more, so a test starts after it: the last page load's own answer, then the draw it leads to
 let limits=0;page.on('framenavigated',f=>{if(f===page.mainFrame()&&!f.url().includes('#'))limits=0;});page.on('response',r=>{if(new URL(r.url()).pathname.endsWith('/api/tag-locks'))limits++;});
 if(signedIn)await signInAs(page,base,SIGN_IN);else await page.goto(base+'/');await page.waitForFunction(()=>/updated \d/.test(document.querySelector('#ups-ribbon')?.textContent));
 for(const end=Date.now()+6000;!limits;await page.waitForTimeout(20))assert.ok(Date.now()<end,'the tag limits are read');await page.waitForTimeout(250);
 // on a phone the trade builder is one step at a time (You send, You get, Review): a control in another step is reached the way an owner would, by its step
 const panel=page.locator('#market-panel'),steps=panel.locator('.mk-stages button'),stepped=async()=>await steps.count()>0&&await steps.first().isVisible();
 const show=async loc=>{for(const end=Date.now()+6000;Date.now()<end;await page.waitForTimeout(40)){if(await loc.first().isVisible())return loc;if(await stepped())for(let i=0;i<await steps.count();i++){await steps.nth(i).click();if(await loc.first().isVisible())return loc;}}return loc;};
 const text=async()=>{if(!await stepped())return panel.innerText();const was=await steps.evaluateAll(l=>l.findIndex(b=>b.getAttribute('aria-pressed')==='true')),all=[];for(let i=0;i<await steps.count();i++){await steps.nth(i).click();all.push(await panel.innerText());}await steps.nth(was).click();return all.join('\n');};
 return {L,page,mine,theirs,panel,show,text,box:page.locator('.udlg'),to:r=>page.evaluate(x=>{location.hash='#/'+x;},r),
  clean:async()=>{assert.deepEqual(await runAxe(page,tools.axeSource),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');},
  done:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();await new Promise(r=>{server.close(r);server.closeAllConnections();});}};
}

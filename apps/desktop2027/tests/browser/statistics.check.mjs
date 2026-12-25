// The Statistics section in a real browser with its saved copy: every view, the choices that change it, the player's page and back, and phone widths.
// Team initials are left out of the text-size check: they stand in for a team's mark, which is a picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {readPinnedProjection} from '../../scripts/lib/hosted_snapshot.mjs';
import {readStatistics} from '../../scripts/lib/statistics_snapshot.mjs';
import {STATS_SECTIONS,MORE_SECTIONS} from '../../src/screens/statistics.js';
import {APP} from '../lib/files.mjs';
const tools=loadTools(),snapshot=readPinnedProjection(APP),slug=s=>s.toLowerCase().replaceAll(' ','-');
async function site(run,statistics=readStatistics(APP)){
 const server=createLocalPreview(snapshot,{commit:'0'.repeat(40),statistics});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));
  await run(async(section,{width=1440,theme='light'}={})=>{
   const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))errors.push('outside '+r.url());});
   await page.addInitScript(theme=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify('0008'));},theme);
   await page.goto(base+'/#/statistics/'+slug(section));await page.waitForFunction(()=>window.__upsReady===true);await page.locator('.st-page').waitFor();
   const main=page.locator('main'),press=(group,name)=>page.getByRole('group',{name:group,exact:true}).getByRole('button',{name,exact:true}).click(),row=name=>page.locator('.st-page tbody tr').filter({hasText:name}).first(),cell=(name,key)=>row(name).locator('[data-column="'+key+'"]').innerText();
   return {page,main,press,row,cell,errors,done:async()=>{assert.deepEqual(errors,[],section);await page.close();}};
  });
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
test('Statistics: every view fits, passes the accessibility check and shows no broken value',{skip:!tools},()=>site(async open=>{
 for(const [width,theme] of [[1440,'dark'],[375,'light'],[320,'hc']])for(const section of [...STATS_SECTIONS,...MORE_SECTIONS]){
  const {page,main,done}=await open(section,{width,theme}),at=section+' '+width+' '+theme;
  assert.doesNotMatch(await main.innerText(),/undefined|NaN|\[object|Infinity|win chance|favorable|tough\b/i,at);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),at+' sideways');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.st-page *')].filter(n=>n.checkVisibility()&&!n.closest('.u-ident')&&[...n.childNodes].some(c=>c.nodeType===3&&c.data.trim())&&parseFloat(getComputedStyle(n).fontSize)<12).map(n=>n.className+' '+n.textContent.slice(0,20)).slice(0,3)),[],at+' small text');
  if(width<500)assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.st-page :is(button,summary,select,input:not([type=checkbox]))')].filter(n=>n.checkVisibility()&&!n.closest('table')&&n.getBoundingClientRect().height<44).map(n=>n.textContent.slice(0,20))),[],at+' touch height');
  if(MORE_SECTIONS.includes(section))assert.equal(await page.locator('.st-more > summary').innerText(),'More views: '+section);
  assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],at);await done();
 }
}));
test('Statistics: football stats, per game, a past season, the player’s page and back, saved views and the file',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,cell,done}=await open('Player stats');
 assert.match(await main.innerText(),/Pick a position to see its football stats/);
 await press('Position','WR');await press('Stats','Receiving');
 assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^152\s+rank\s+#1$/);assert.equal(await cell('CeeDee Lamb','nfl'),'13');
 await press('Show as','Per NFL game');assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^11\.7\b/,'152 over 13');
 // filters stay, and so does the table, after a look at a player
 await row('CeeDee Lamb').getByRole('button').first().click();await page.locator('.pp-dock').waitFor();await page.keyboard.press('Escape');await page.locator('.pp-dock').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>document.activeElement.textContent),'CeeDee Lamb');
 assert.equal(await page.getByRole('group',{name:'Show as'}).getByRole('button',{name:'Per NFL game'}).getAttribute('aria-pressed'),'true');
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#stats-export')]),lines=(await readFile(await file.path(),'utf8')).split('\r\n');
 assert.match(lines[2],/per NFL game.*A blank is no score, no stat or no rank/);assert.match(lines[4],/NFL G,.*Receiving: Targets,Receiving: Targets rank/);
 await page.locator('#stats-views').click();await page.fill('#stats-view-name','Targets');await page.keyboard.press('Enter');await page.getByText('Targets saved.').waitFor();
 await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await page.locator('#stats-views').click();await page.getByRole('button',{name:'Targets',exact:true}).click();
 assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^11\.7\b/,'the view brings its columns back');
 await page.selectOption('#stats-season','2019');assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-season');
 assert.match(await main.innerText(),/2019 used that season’s scoring rules/);assert.match(await page.locator('.st-ledger thead').innerText(),/UPS now/);
 await page.fill('#stats-search','Julio Jones');assert.match(await cell('Julio Jones','team'),/^(–|Free agent)$/);await page.fill('#stats-search','');
 await page.selectOption('#stats-period','playoffs');assert.match(await main.innerText(),/cover its whole regular season only/);assert.equal(await page.locator('.st-ledger [data-column^="s:"]').count(),0,'no stand-in figures');
 await done();
}));
test('Statistics: trends, value, records and the team views answer their choices',{skip:!tools},()=>site(async open=>{
 let v=await open('Trends');await v.press('Compare','Opportunities');assert.match(await v.page.locator('.st-ledger thead').innerText(),/Weeks 8–11[\s\S]*Weeks 12–15/);
 await v.press('Position','LB');assert.match(await v.main.innerText(),/No players match/);assert.match(await v.main.innerText(),/theirs would need snap counts/);await v.done();
 v=await open('Records');await v.press('Records','Since 2011');assert.match(await v.row('Tyreek Hill').innerText(),/65\.5[\s\S]*2020, Week 12[\s\S]*started/);assert.doesNotMatch(await v.row('Tyreek Hill').innerText(),/No NFL team/);await v.done();
 v=await open('Points against');assert.match(await v.cell('DAL','QB'),/^25\.9\s+rank\s+#2$/);await v.press('Position','QB');assert.match(await v.cell('DAL','total'),/336\.5/);await v.page.getByRole('button',{name:'DAL, game by game'}).click();assert.equal(await v.page.evaluate(()=>document.activeElement.id),'stats-games');assert.equal(await v.page.locator('.st-gamelist tbody tr').count(),13);assert.deepEqual(await runAxe(v.page,tools.axeSource,'main'),[]);
 await v.page.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await v.page.evaluate(()=>document.activeElement.id),'stats-team-DAL');await v.page.selectOption('#stats-season','2015');assert.match(await v.main.innerText(),/Each season uses its own scoring rules/);await v.done();
 v=await open('Schedule');assert.match(await v.main.innerText(),/Games left: Weeks 16–17/);assert.match(await v.main.innerText(),/not a forecast/);await v.done();
 v=await open('Draft prices');await v.page.fill('#stats-draft-search','CeeDee');assert.equal(await v.page.locator('.st-draft tbody tr').count(),1);await v.page.selectOption('#stats-draft-season','2020');assert.match(await v.page.locator('.st-draft thead').innerText(),/Finished/);await v.done();
 v=await open('Betting lines');assert.match(await v.main.innerText(),/aren’t shown here yet/);assert.equal(await v.page.locator('.st-page table').count(),0);await v.done();
}));
test('Value: names on the players that matter, every dot readable by mouse, touch and keyboard, one money measure, the highest lists and the table',{skip:!tools},()=>site(async open=>{
 // The old chart drew dots without names and a reading beside it. The approved one names them and opens the reading at the dot, so the checks follow it there.
 const {page,main,press,done}=await open('Value',{width:1280}),tip=page.locator('.st-tip'),active=()=>page.evaluate(()=>document.activeElement.getAttribute('aria-label')??document.activeElement.textContent),names=await page.locator('.st-chart .name').allTextContents(),said=await main.innerText();
 for(const name of ['Puka Nacua','CeeDee Lamb','Jaxon Smith-Njigba','Justin Jefferson','Median salary $5,000','Median 9.8 PPG'])assert.ok(names.includes(name),name+' is named on the chart');
 assert.match(said,/Population: 97 receivers on a UPS roster with 7\+ MFL score weeks/);assert.match(said,/Free agents have no salary, so they are left out/);
 for(const title of ['Highest PPG in this population','Highest 2026 salary in this population'])assert.equal(await page.getByRole('region',{name:title}).locator('tbody tr').count(),6,title);
 assert.deepEqual(await page.locator('.st-facts .state').allInnerTexts(),['Not available','Not available','Not available'],'nothing that isn’t approved has a figure');
 // mouse: point at a dot, then leave it
 await page.locator('.st-dot[aria-label^="Puka Nacua"] .spot').hover();assert.match(await tip.innerText(),/Puka Nacua · WR\s+UPS team: [^\n]+\s+2026 salary \$22,000 · 27\.1 PPG\s+7 MFL score weeks · UPS roster status: Injured reserve/);
 await page.mouse.move(5,5);assert.equal(await tip.count(),0);
 // keyboard: one stop, arrows between dots, Enter for the list or the profile, Escape back to the dot
 assert.equal(await page.locator('.st-dot[tabindex="0"]').count(),1);await page.locator('.st-dot.many').first().focus();const group=await active();await page.keyboard.press('Enter');
 assert.equal(await tip.locator('li').count(),Number(group.split(' ')[0]));assert.equal(await page.evaluate(()=>Boolean(document.activeElement.closest('.st-tip'))),true);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);
 await page.keyboard.press('Escape');assert.equal(await active(),group);await page.keyboard.press('ArrowRight');assert.notEqual(await active(),group);
 await page.locator('.st-dot[aria-label^="CeeDee Lamb"]').focus();await page.keyboard.press('Enter');await page.locator('.pp-dock').waitFor();await page.keyboard.press('Escape');await page.locator('.pp-dock').waitFor({state:'detached'});assert.match(await active(),/^CeeDee Lamb/,'back to the same dot');
 // one money measure at a time, named on the axis
 await page.selectOption('#stats-value-money','counted');assert.match(await page.locator('.st-chart .title').first().innerHTML(),/2026 salary counted on the cap/);assert.match(await page.locator('.st-dot[aria-label^="Puka Nacua"]').getAttribute('aria-label'),/\$11,000/,'half on injured reserve');
 await page.selectOption('#stats-value-money','salary');await press('View','Table');assert.equal(await page.locator('.st-value-table tbody tr').count(),97);assert.match(await page.locator('.st-value-table thead').innerText(),/Pts per \$1K/);assert.equal(await page.locator('.st-value-table tbody tr.mine').first().locator('.fo-player').innerText(),'Puka Nacua');await done();
 const phone=await open('Value',{width:375});await phone.page.locator('.st-dot[aria-label^="CeeDee Lamb"] .spot').click();assert.match(await phone.page.locator('.st-reading').innerText(),/CeeDee Lamb · WR[\s\S]*\$64,000/);assert.deepEqual(await runAxe(phone.page,tools.axeSource,'main'),[]);await phone.done();
}));
test('Statistics on a phone: the position chosen stays in sight',{skip:!tools},()=>site(async open=>{
 const {page,press,done}=await open('Player stats',{width:320});await press('Position','DB');await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>{const n=document.querySelector('[aria-label="Position"]'),b=n.querySelector('[aria-pressed="true"]').getBoundingClientRect(),r=n.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}),true);await done();
}));
test('Statistics without the saved copy: the rest still works and each missing part says so',{skip:!tools},()=>site(async open=>{
 for(const section of ['Points against','Schedule','Pace','Draft prices']){const v=await open(section);assert.match(await v.main.innerText(),/in this copy/);await v.done();}
 const v=await open('Player stats');assert.equal(await v.page.locator('#stats-season').count(),0);assert.ok(await v.page.locator('.st-ledger tbody tr').count()>0);await v.press('Position','WR');assert.equal(await v.page.getByRole('group',{name:'Stats',exact:true}).count(),0);await v.done();
 const t=await open('Trends');assert.equal(await t.page.getByRole('button',{name:'Opportunities',exact:true}).count(),0);await t.done();
},null));

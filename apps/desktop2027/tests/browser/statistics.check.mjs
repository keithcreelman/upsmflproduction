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
import {playerIndex} from '../../src/data/player_index.js';
import {allTeams} from '../../src/data/cap_team.js';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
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
 for(const [width,theme] of [[1440,'dark'],[1280,'hc'],[375,'light'],[320,'hc']])for(const section of [...STATS_SECTIONS,...MORE_SECTIONS,'Compare','Stat corrections','By week','Consistency']){
  const {page,main,done}=await open(section,{width,theme}),at=section+' '+width+' '+theme;
  assert.doesNotMatch(await main.innerText(),/undefined|NaN|\[object|Infinity|win chance|favorable|tough\b/i,at);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),at+' sideways');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.st-page *')].filter(n=>n.checkVisibility()&&!n.closest('.u-ident')&&[...n.childNodes].some(c=>c.nodeType===3&&c.data.trim())&&parseFloat(getComputedStyle(n).fontSize)<12).map(n=>n.className+' '+n.textContent.slice(0,20)).slice(0,3)),[],at+' small text');
  if(width<500)assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.st-page :is(button,summary,select,input:not([type=checkbox]))')].filter(n=>n.checkVisibility()&&!n.closest('table')&&n.getBoundingClientRect().height<44).map(n=>n.textContent.slice(0,20))),[],at+' touch height');
  if(MORE_SECTIONS.includes(section))assert.equal(await page.locator('.st-more > summary').innerText(),'More views: '+section);
  assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],at);await done();
 }
}));
/** The saved statistics with one week of one player's taken out, so there is always a game with a score and no statistics to look at. */
const without=(name,week)=>{const book=structuredClone(readStatistics(APP)),id=Number(playerIndex(snapshot).players.find(p=>p.name===name).id),his=book.seasons[snapshot.season].players.find(p=>p[0]===id),n=his[1].length;his[1]=his[1].filter(w=>w[0]!==week);assert.equal(his[1].length,n-1);return book;};
/** Opens a Trends lens and waits for it. */
const lens=async(v,name)=>{await v.press('Lens',name);};
test('Player stats: a share is over every game he played, a figure some of his games aren’t in has a dot that says so when tapped',{skip:!tools},()=>site(async open=>{
 const {page,press,row,cell,done}=await open('Player stats',{width:375});await press('Position','WR');await page.fill('#stats-search','Virgil');assert.match(await cell('Reggie Virgil','u:share'),/^5\.4%$/);
 await press('Position','TE');await page.fill('#stats-search','Klare');assert.equal(await cell('Max Klare','u:share'),'0.9%','weeks without a statistic count, now that the weekly rosters say which team he was on');
 await press('Position','DB');await page.fill('#stats-search','Brandon Stephens');assert.equal(await row('Brandon Stephens').locator('.kit-cover:visible').count(),1,'one dot, not one on each figure');const dot=row('Brandon Stephens').locator('.kit-cover').first(),size=await dot.boundingBox();assert.ok(size.width>=24&&size.height>=24,JSON.stringify(size));await dot.scrollIntoViewIfNeeded();await dot.click();await page.getByText('From 12 of his 13 games. Statistics for the other one are missing.').first().waitFor();assert.match(page.url(),/player-stats$/,'the tap doesn’t open his page');
 assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);await done();
},without('Brandon Stephens',3)));
test('Player stats: qualified, not qualified and all, with a minimum an owner can change, and nobody is left out of every view',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,cell,done}=await open('Player stats',{width:375}),least=page.locator('#stats-least'),words=()=>main.innerText(),show=n=>page.getByRole('group',{name:'Show'}).getByRole('button',{name:new RegExp('^'+n)}).click();
 assert.equal(await least.inputValue(),'7');assert.match(await words(),/Qualified \(109\)[\s\S]*Not qualified \(49\)[\s\S]*All \(158\)/);
 await show('Not qualified');assert.match(await words(),/Rows 1–25 of 49 shown[\s\S]*109 at or above the 7-week minimum hidden/);assert.match(await cell('Brian Robinson','ppgRank'),/Not ranked|—/);
 await show('All');await page.locator('.sortbtn[data-k="ppg"]').click();const games=await page.locator('.st-page tbody [data-column="games"]').allInnerTexts();assert.ok(games.every(g=>Number(g)>=7),'by PPG, everyone with a rank comes first: '+games);
 await least.selectOption('6');assert.match(await words(),/Your minimum of 6 games decides the PPG ranks on this page only\. The usual one is half the weeks: 7\./);assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-least');await page.fill('#stats-search','Brian Robinson');assert.match(await cell('Brian Robinson','ppgRank'),/\d/);
 assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);await least.selectOption('7');assert.doesNotMatch(await words(),/Your minimum/);assert.match(await cell('Brian Robinson','ppgRank'),/Not ranked|—/);await done();
}));
test('Player stats: the approved columns are there without a button, ranks and counts are named, my team is marked, and the column menu changes the table',{skip:!tools},()=>site(async open=>{
 // Before, football figures waited behind a position and a "Stats" button. The approved table opens with them, so the checks read them at once.
 const {page,main,press,row,cell,done}=await open('Player stats',{width:1280,theme:'dark'}),head=()=>page.locator('.st-research thead').innerText();
 assert.equal(await page.getByRole('group',{name:'Position'}).getByRole('button',{name:'RB',exact:true}).getAttribute('aria-pressed'),'true');
 for(const words of [/UPS scoring · MFL score weeks/i,/Usage · NFL box score · per week with an MFL score/i,/Weekly finish/i,/G\s+MFL wks/,/Stat wks\s+NFL box score/,/Rush att\/G/,/Targets\/G/])assert.match(await head(),words);
 assert.match(await main.innerText(),/158 running backs with an MFL score · 109 meet the minimum of 7 MFL score weeks/);assert.match(await main.innerText(),/Rows 1–25 of 109 shown[\s\S]*49 below the 7-week minimum hidden/);
 assert.deepEqual([await cell('Jahmyr Gibbs','pointsRank'),await cell('Jahmyr Gibbs','points'),await cell('Jahmyr Gibbs','ppg'),await cell('Jahmyr Gibbs','u:car'),await cell('Jahmyr Gibbs','u:tgt'),await cell('Jahmyr Gibbs','u:yds')],['1','375.5','31.3','21.7','5.7','1,879']);
 assert.equal(await row('Bijan Robinson').evaluate(n=>n.classList.contains('mine')),true);assert.equal(await row('Jahmyr Gibbs').evaluate(n=>n.classList.contains('mine')),false);
 assert.doesNotMatch(await head(),/Snap %|xFP/,'xFP is a choice in the column menu, and this copy has none');
 // names and ranks stay while the rest slides
 const at=n=>row('Jahmyr Gibbs').locator('[data-column="'+n+'"]').evaluate(x=>Math.round(x.getBoundingClientRect().left)),was=[await at('name'),await at('pointsRank')];await page.locator('.dt-scroll').first().evaluate(n=>{n.scrollLeft=400;});assert.deepEqual([await at('name'),await at('pointsRank')],was);await page.locator('.dt-scroll').first().evaluate(n=>{n.scrollLeft=0;});
 // hiding rows never changes a rank
 const kept=await cell('Bijan Robinson','ppgRank');await page.selectOption('#stats-team','0008');assert.equal(await cell('Bijan Robinson','ppgRank'),kept);await page.selectOption('#stats-team','all');
 // nobody left says so, and every position at once says where the football figures are
 await page.fill('#stats-search','zzzz');assert.match(await main.innerText(),/No players match/);assert.equal(await page.locator('.st-research tbody tr').count(),0);await page.fill('#stats-search','');
 await press('Position','All');await page.locator('#stats-columns').click();assert.match(await page.locator('.st-columns .fo-menu-box').innerText(),/Pick a position to see its football stats/);await page.keyboard.press('Escape');
 // the column menu, on the defensive line
 await press('Position','DL');await page.locator('#stats-columns').click();const menu=page.locator('.st-columns .fo-menu-box');assert.match(await menu.innerText(),/Pressures, missed tackles[\s\S]*Held[\s\S]*Not stored/);assert.equal(await menu.locator('input:disabled').count()>0,true);
 assert.deepEqual(await page.evaluate(()=>{const b=document.querySelector('.st-columns .fo-menu-box').getBoundingClientRect();return [...document.querySelectorAll('.st-columns .fo-menu-box .state')].filter(n=>n.getBoundingClientRect().right>b.right).length;}),0,'every word fits inside the menu');
 await menu.getByRole('checkbox',{name:/^Weekly finish/}).check();assert.match(await head(),/Weekly finish/i);assert.equal(await page.locator('.st-columns').evaluate(n=>n.open),true,'the menu stays open');assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);await done();
}));
test('Player stats: football stats, per game, a past season, the player’s page and back, saved views and the file',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,cell,done}=await open('Player stats'),columns=async run=>{await page.locator('#stats-columns').click();await run(page.locator('.st-columns .fo-menu-box'));await page.keyboard.press('Escape');};
 await press('Position','WR');await columns(m=>m.getByRole('checkbox',{name:/^Receiving/}).check());
 assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^152\s+rank\s+#1$/);assert.equal(await cell('CeeDee Lamb','nfl'),'13');
 await columns(m=>m.getByRole('group',{name:'Show those as'}).getByRole('button',{name:'Per NFL game'}).click());assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^11\.7\b/,'152 over 13');
 // filters stay, and so does the table, after a look at a player
 await row('CeeDee Lamb').getByRole('button').first().click();await page.locator('.pp-dock').waitFor();await page.keyboard.press('Escape');await page.locator('.pp-dock').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>document.activeElement.textContent),'CeeDee Lamb');
 assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^11\.7\b/);
 const save=async()=>{await page.locator('.st-right > summary').click();const [file]=await Promise.all([page.waitForEvent('download'),page.click('#stats-export')]);return {name:file.suggestedFilename(),lines:(await readFile(await file.path(),'utf8')).split('\r\n')};},{lines}=await save();
 assert.match(lines[2],/per week with an MFL score.*A blank is no score, no stat or no rank/);assert.match(lines[4],/Weeks with an NFL statistic,.*Receiving: Targets,Receiving: Targets rank/);assert.doesNotMatch(lines[4],/snap|xFP/i,'nothing that isn’t cleared is in the file');
 assert.equal(lines.length-6,Number(/of (\d+) shown/.exec(await main.innerText())[1]),'every matching player is exported');
 await page.locator('#stats-views').click();await page.fill('#stats-view-name','Targets');await page.keyboard.press('Enter');await page.getByText('Targets saved.').waitFor();
 await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await page.locator('#stats-views').click();await page.getByRole('button',{name:'Targets',exact:true}).click();
 assert.match(await cell('CeeDee Lamb','s:Receiving:Targets'),/^11\.7\b/,'the view brings its columns back');
 // another season, from the Period menu
 await page.locator('#stats-period').click();await page.selectOption('#stats-season','2019');assert.match(await page.locator('#stats-period').innerText(),/2019/);
 assert.match(await main.innerText(),/2019 used that season’s scoring rules|own scoring rules/);assert.match(await page.locator('.st-research thead').innerText(),/UPS now/);
 await page.keyboard.press('Escape');await page.fill('#stats-search','Julio Jones');assert.match(await cell('Julio Jones','team'),/^(–|none|Free agent)/);await page.fill('#stats-search','');
 await page.locator('#stats-period').click();await press('Weeks',/^UPS playoffs/);assert.match(await page.locator('.st-periods').innerText(),/never totaled as complete/);assert.equal(await page.locator('.st-research tbody [data-column^="s:"]').filter({hasText:/\d/}).count(),0,'no stand-in figures');
 await done();
}));
test('Player stats, rates: the least is offered only beside a rate, a gray one says how many he had and comes after the ranked ones, and a saved view keeps the choice',{skip:!tools},()=>site(async open=>{
 const {page,press,cell,done}=await open('Player stats'),need=page.locator('#stats-rate-least'),key='s:Rushing:Yards per carry',rows=()=>page.locator('.st-research tbody [data-column="'+key+'"]').allInnerTexts();
 await press('Position','RB');assert.equal(await need.count(),0,'no rate, no control');await page.locator('#stats-columns').click();await page.locator('.st-columns .fo-menu-box').getByRole('checkbox',{name:/^Rushing/}).check();await page.keyboard.press('Escape');
 assert.deepEqual(await need.locator('option').allInnerTexts(),['98 rushes','74 rushes','49 rushes','25 rushes','Any number']);await page.fill('#stats-search','Etienne');assert.match(await cell('Travis Etienne',key),/^4\.3\s+94 of 98$/);await page.fill('#stats-search','');
 await press('Show',/^All/);await page.locator('.st-research thead').getByRole('button',{name:/yds\/rush/i}).click();await page.getByRole('button',{name:/^Show \d+ more/}).click();
 const order=(await rows()).map(x=>/#/.test(x)?'r':/of 98/.test(x)?'g':'n').join('');assert.match(order,/^r{39}g+$/,'ranked, then gray');/* a row half under the headings that stay on top isn't a small target */ await page.locator('.dt-scroll').first().evaluate(n=>{n.scrollTop=0;});assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);
 await need.selectOption('0.5');assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-rate-least','the choice keeps the keyboard');await page.fill('#stats-search','Etienne');assert.match(await cell('Travis Etienne',key),/#\d+$/);await page.fill('#stats-search','');assert.match(await page.locator('.st-research thead').innerText(),/Yds\/rush/i);
 await page.locator('#stats-views').click();await page.fill('#stats-view-name','Half');await page.keyboard.press('Enter');await page.getByText('Half saved.').waitFor();await page.reload();await page.waitForFunction(()=>window.__upsReady===true);
 await page.locator('#stats-views').click();await page.getByRole('button',{name:'Half',exact:true}).click();assert.equal(await need.inputValue(),'0.5');await done();
}));
test('Player stats, red-zone rushing: off until it is asked for, offered to quarterbacks and running backs, and one figure is never shown twice',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,cell,errors,done}=await open('Player stats'),menu=page.locator('.st-columns .fo-menu-box'),columns=async run=>{await page.locator('#stats-columns').click();await run(menu);await page.keyboard.press('Escape');},head=()=>page.locator('.st-research thead').innerText();
 assert.equal(await page.locator('[data-column="r:in20"]').count(),0,'not one of the columns it opens with');await columns(m=>m.getByRole('checkbox',{name:/^Red-zone rushing/}).check());
 const zone=async name=>Promise.all(['r:in20','r:in10','r:in5','r:td','r:share'].map(async k=>(await cell(name,k)).replace(/\s+/g,' ').trim()));
 assert.deepEqual(await zone('Jahmyr Gibbs'),['63','34','23','14','88% 63 of 72']);for(const words of [/Rush in 20/,/Rush in 5/,/Rush TD in 20/,/Share in 20/,/kneel-downs left out/i])assert.match(await head(),words);assert.match(await main.innerText(),/Kneel-downs are left out here/);
 await page.locator('.st-research thead').getByRole('button',{name:/^Rush in 5/}).click();assert.match(await page.locator('.st-research tbody tr').first().innerText(),/Javonte Williams[\s\S]*\t28\t/,'the columns sort, highest first');
 // the box-score group has the same two counts; with both on, each is there once
 await columns(m=>m.getByRole('checkbox',{name:/^Near the goal line/}).check());assert.equal((await head()).match(/Rush in 20/g).length,1);assert.equal((await head()).match(/Rush in 5\b/g).length,1);assert.match(await head(),/Targets in 20/);
 await press('Position','QB');await columns(m=>m.getByRole('checkbox',{name:/^Red-zone rushing/}).check());assert.deepEqual(await zone('Josh Allen'),['28','18','16','11','30% 28 of 93']);assert.match(await head(),/INT thrown/);
 await press('Position','WR');assert.equal(await page.locator('[data-column^="r:"]').count(),0);await page.locator('#stats-columns').click();assert.equal(await menu.getByRole('checkbox',{name:/^Red-zone rushing/}).count(),0,'no such choice for a receiver');await page.keyboard.press('Escape');
 // an earlier season has its own; its UPS playoffs have none on record, which is never a zero
 await press('Position','RB');await page.locator('#stats-period').click();await page.selectOption('#stats-season','2020');await page.keyboard.press('Escape');assert.match(await cell('Derrick Henry','r:in20'),/^\d+$/);await page.locator('#stats-period').click();await press('Weeks',/^UPS playoffs/);await page.keyboard.press('Escape');assert.equal(await page.locator('.st-research tbody [data-column^="r:"]').filter({hasText:/\d/}).count(),0,'no stand-in figures');assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);await done();
}));
test('By week: every box says its meaning in words, and a missing week is never a zero',{skip:!tools},()=>site(async open=>{
 const {page,main,press,done}=await open('By week',{width:1280}),box=(name,i)=>page.locator('.hm-table tbody tr').filter({hasText:name}).locator('td.hm').nth(i-1);await press('Position','WR');
 assert.match(await box('Jaxon Smith-Njigba',2).innerText(),/48\.1\s+1 · T12/);assert.match(await box('Jaxon Smith-Njigba',11).innerText(),/BYE/);assert.match(await box('Zay Flowers',8).innerText(),/0\.0\s+played/);assert.match(await box('Zay Flowers',2).innerText(),/^—/);assert.match(await box('Zay Flowers',2).innerText(),/no MFL score/i);
 assert.match(await main.innerText(),/never counted as a game, a zero or a bye[\s\S]*Did-not-play reasons[^\n]*not available/);
 await page.selectOption('#stats-cell','points');assert.doesNotMatch(await box('Jaxon Smith-Njigba',2).locator('[aria-hidden]').innerText(),/1 ·/);
 await page.getByRole('button',{name:'View as a table'}).click();await page.locator('.st-research').waitFor();assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-period');await done();
}));
test('Compare: the picks come from the table, a dot marks a fact, contracts are never marked, and nothing withheld has a figure',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,done}=await open('Player stats',{width:1280,theme:'dark'});await press('Position','WR');for(const name of ['Jaxon Smith-Njigba','CeeDee Lamb','Puka Nacua'])await row(name).getByRole('checkbox').check();
 await page.getByRole('link',{name:'Compare (3)'}).click();await page.locator('.cp-table').waitFor();const line=async name=>(await page.locator('.cp-table tr').filter({has:page.getByRole('rowheader',{name,exact:true})}).locator('td').allInnerTexts()).map(t=>t.split(/\s|,(?= )/)[0]);
 assert.deepEqual(await line('Points'),['380.9','323.1','190.0']);assert.deepEqual(await line('Games: weeks with an MFL score'),['13','13','7']);assert.deepEqual(await line('Targets per game'),['9.9','11.7','13.3']);assert.deepEqual(await line('2026 salary'),['$1,000','$64,000','$22,000']);
 assert.deepEqual(await line('Rec yds'),['1,548','1,341','715'],'receivers are compared on receiving yards');assert.deepEqual(await line('Guarantee (75% of total value)'),['$52,500','$129,000','$33,000']);
 assert.equal(await page.locator('.cp-table tr').filter({hasText:'Points per game'}).locator('.is-top').count(),1);assert.equal(await page.locator('.cp-table tr').filter({hasText:/salary|Guarantee|Total contract|Average annual/}).locator('.is-top').count(),0);
 assert.match(await main.innerText(),/Snap share[\s\S]*Source review[\s\S]*withheld/);assert.match(await main.innerText(),/Through season end · MFL estimate · MFL date Feb 15, 2027/);
 await page.getByRole('button',{name:'Reorder'}).click();await page.getByRole('button',{name:'Move CeeDee Lamb left'}).click();assert.deepEqual(await line('Points'),['323.1','380.9','190.0']);
 await page.getByRole('button',{name:'Two-player focus'}).click();assert.equal((await line('Points')).length,2);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);
 await page.getByRole('button',{name:'Clear',exact:true}).click();assert.match(await main.innerText(),/Nobody picked yet/);await done();
}));
test('Trends: the approved lenses, their windows and minimums, facts and never causes',{skip:!tools},()=>site(async open=>{
 const v=await open('Trends',{width:1280}),{page,main,press,cell}=v,head=()=>page.locator('.st-research thead').first().innerText();
 assert.match(await head(),/Opportunities per MFL score week[\s\S]*Wks 1–10[\s\S]*Wks 11–14/i);assert.deepEqual([(await cell('Blake Corum','useBefore')).split(' ')[0],(await cell('Blake Corum','useRecent')).split(' ')[0],await cell('Blake Corum','use'),await cell('Blake Corum','driver')],['12.4','22.7','+10.3','Mostly usage']);
 // compared = a score in both stretches; everyone compared is shown or counted under a reason
 const words=await main.innerText(),n=re=>Number(re.exec(words)?.[1]);assert.deepEqual([n(/(\d+) running backs compared/),n(/(\d+) below the week minimums hidden/)],[121,7]);
 // every running back with UPS points has his box score since December 31, 2026, so the page has no line for one without; were one missing again, the sum would be short
 assert.doesNotMatch(words,/with no box score to count from/);assert.deepEqual([n(/of (\d+) shown/),n(/(\d+) under the 6-opportunity floor hidden/)],[63,51]);assert.equal(63+7+51,121,'the counts add up');assert.deepEqual([await cell('Blake Corum','ppg'),await cell('Blake Corum','useShare')],['+7.4','+83%'],'the two figures as shown, 19.6 less 12.2, and the share from the exact ones');
 assert.match(await cell('Travis Etienne','use'),/^\+2\.5 small sample/);
 await page.getByRole('button',{name:'(show)',exact:true}).click();assert.equal(Number(/of (\d+) shown/.exec(await main.innerText())[1]),n(/of (\d+) shown/)+7,'asking adds the ones it counted');await page.getByRole('button',{name:'(hide)',exact:true}).click();
assert.equal(await page.getByRole('button',{name:/^Role change/}).isDisabled(),true);
 await page.selectOption('#stats-recent','latest');assert.match(await head(),/Wks 13–16/);await page.selectOption('#stats-recent','4');
 await press('Position','LB');assert.match(await main.innerText(),/opportunity is defensive snaps[\s\S]*withheld together/);assert.equal(await page.locator('.st-research').count(),0);
 // a lens of one's own is saved under a name and comes back
 await page.getByRole('button',{name:'+ Save as my lens'}).click();assert.equal(await page.evaluate(()=>document.activeElement.id),'stats-view-name');await page.keyboard.type('My risers');await page.keyboard.press('Enter');await page.getByText('My risers saved.').waitFor();await page.keyboard.press('Escape');await lens(v,'Points');await page.locator('#stats-views').click();await page.getByRole('button',{name:'My risers',exact:true}).click();assert.equal(await page.getByRole('group',{name:'Lens'}).getByRole('button',{name:'Opportunity',exact:true}).getAttribute('aria-pressed'),'true');
 await lens(v,'Waiver candidates');assert.match(await main.innerText(),/rising players not on a UPS roster[\s\S]*Not verified[\s\S]*Open in Market[\s\S]*DL, LB and DB withheld/);assert.doesNotMatch(await main.innerText(),/\b(add him|pick him up|must add|available to add)\b/i);
 await lens(v,'Contract escalation');assert.deepEqual([await cell('Ja\'Marr Chase','now'),await cell('Ja\'Marr Chase','next'),await cell('Ja\'Marr Chase','change'),await cell('Ja\'Marr Chase','share')],['$26,000','$103,000','+$77,000','+296%']);assert.match(await cell('Jaxon Smith-Njigba','share'),/^—/,'no percent from a small salary');
 await lens(v,'Final year and auction path');for(const words of [/Expiring contract/,/Retention options available/,/Tag eligibility/,/Rookie extension eligibility/,/Potential auction entry/,/Confirmed auction eligibility/,/Contract circumstances/])assert.match(await head(),words);
 assert.equal((await cell('Josh Allen','pool')).trim(),'Not verified');assert.match(await main.innerText(),/never “goes to the auction”/);
 // these answers are Front Office's own, state and dates included, not a second calculation: every row drawn is compared
 const office=new Map(allTeams(snapshot,SIM_FRANCHISES.map(f=>f.id)).flatMap(x=>x.rows).map(x=>[x.name,x.actions])),STATES={now:'Open now',later:'Later',closed:'Not open now'},said=a=>(a.label+' · '+(a.state==='closed'&&a.say||STATES[a.state])+' '+(a.when??'')).trim();
 await page.locator('.st-box').first().getByRole('button',{name:/^Show \d+ more/}).click();const drawn=await page.locator('.st-path tbody tr').evaluateAll(l=>l.map(x=>[x,x.querySelector('[data-column="tag"]'),x.querySelector('[data-column="keep"]')].map(n=>n.innerText.replace(/\s+/g,' ').trim())));let tags=0,extensions=0;assert.ok(drawn.length>10);
 for(const [line,tag,keep] of drawn){const name=[...office.keys()].filter(x=>line.startsWith(x+' ')).sort((a,b)=>b.length-a.length)[0],find=(...keys)=>office.get(name).filter(x=>keys.includes(x.key));assert.ok(name,line);
  if(tag==='Tagged (recorded type)')assert.deepEqual(find('tag'),[],name);else{assert.equal(tag,find('tag').map(said)[0]??'Not listed',name);tags++;}
  const kept=['extend','extendLater','mym','option'].flatMap(k=>find(k));assert.equal(keep,kept.map(said).join(' ')||'None listed',name);extensions+=kept.length;}
 assert.ok(tags>5&&extensions>2,'both kinds of answer were really compared: '+tags+' and '+extensions);
 const count=async()=>Number(/of (\d+) shown/.exec(await page.locator('.st-box').first().innerText())[1]),before=await count();for(const [id,value] of [['#stats-deal-type','Tag'],['#stats-deal-salary','25000'],['#stats-deal-ppg','10']])await page.selectOption(id,value);assert.ok(await count()<before);await page.selectOption('#stats-deal-type','all');await page.selectOption('#stats-deal-team','0008');assert.equal(await page.locator('.st-path tbody tr:not(.mine)').count(),0);
 await v.done();
}));
test('Records, Methods and Stat corrections: credit goes to that season’s team, no owner is named, and one record of changed scores',{skip:!tools},()=>site(async open=>{
 let v=await open('Records',{width:1280});assert.match(await v.row('Tyreek Hill').innerText(),/65\.5[\s\S]*2020 · Wk 12[\s\S]*Started[\s\S]*An owner no longer in UPS/);assert.doesNotMatch(await v.row('Tyreek Hill').innerText(),/No NFL team/);
 assert.match(await v.main.innerText(),/While rostered[\s\S]*While started/i);assert.match(await v.main.innerText(),/not all-time records/);assert.match(await v.main.innerText(),/Name not shown/);
 await v.page.selectOption('#stats-record-record','careers');assert.match(await v.main.innerText(),/3,976\.6\s+Aaron Rodgers[\s\S]*nothing here is adjusted for that/);await v.page.selectOption('#stats-record-record','both');await v.page.selectOption('#stats-record-seasons','season');assert.match(await v.main.innerText(),/Each team’s best week from a player/);assert.match(await v.page.getByRole('region',{name:/Highest totals/}).innerText(),/385\.4\s+Joe Burrow[\s\S]*?2026\s+13\s+385\.4 14 weeks\s+385\.4 13 starts/);await v.page.selectOption('#stats-record-seasons','since');await v.page.selectOption('#stats-record-pos','PK');assert.doesNotMatch(await v.main.innerText(),/Tyreek Hill/);await v.done();
 v=await open('Methods');for(const words of [/Coverage by position/,/Withheld because they come from snaps/,/Game counts/,/Sources and update times/,/Score change types/])assert.match(await v.main.innerText(),words);await v.page.getByRole('link',{name:/^Stat corrections/}).first().click();await v.page.locator('.st-changes').waitFor();
 assert.match(await v.main.innerText(),/24 changes found since the Dec 15 read: 17 MFL score updated and 7 MFL score added[\s\S]*4 touched a UPS starter \(3 franchises\) · 0 matchup results changed/);
 assert.match(await v.row('Dane Belton').innerText(),/7\.4[\s\S]*6\.6[\s\S]*MFL score updated[\s\S]*PPG 9\.26 → 9\.20[\s\S]*247\.3 → 247\.0[\s\S]*W\/L unchanged[\s\S]*no playoff seed moved/);assert.doesNotMatch(await v.row('Dane Belton').innerText(),/Not verified|not independently checked/);
 assert.equal(await v.page.locator('.st-changes .st-unchecked').count(),11);assert.match(await v.row('Reed Blankenship').innerText(),/13\.8[\s\S]*Original not independently checked/);
 await v.page.selectOption('#stats-change-type','MFL score added');assert.equal(await v.page.locator('.st-changes tbody tr').count(),7);await v.page.selectOption('#stats-change-type','Official scoring correction');assert.equal(await v.page.locator('.st-changes tbody tr').count(),0);await v.done();
}));
test('Statistics: the names in earlier links still open the same content',{skip:!tools},()=>site(async open=>{
 for(const [was,selector,tab] of [['Week by week','.hm-table','Player stats'],['Consistency','.st-research [data-column="median"]','Player stats'],['How it works','.st-cover','Methods'],['Season highs','#stats-record-record','Records']]){const v=await open(was);await v.page.locator(selector).first().waitFor();assert.equal(await v.page.locator('.kit-tabs [aria-current="page"]').first().innerText(),tab);await v.done();}
}));
test('Statistics: the team views answer their choices',{skip:!tools},()=>site(async open=>{
 let v=await open('Points against');assert.match(await v.cell('DAL','QB'),/^25\.9\s+rank\s+#2$/);await v.press('Position','QB');assert.match(await v.cell('DAL','total'),/336\.5/);await v.page.getByRole('button',{name:'DAL, game by game'}).click();assert.equal(await v.page.evaluate(()=>document.activeElement.id),'stats-games');assert.equal(await v.page.locator('.st-gamelist tbody tr').count(),13);assert.deepEqual(await runAxe(v.page,tools.axeSource,'main'),[]);
 await v.page.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await v.page.evaluate(()=>document.activeElement.id),'stats-team-DAL');await v.page.selectOption('#stats-season','2015');assert.match(await v.main.innerText(),/Each season uses its own scoring rules/);await v.done();
 v=await open('Schedule');assert.match(await v.main.innerText(),/Games left: Week 17/);assert.match(await v.main.innerText(),/not a forecast/);await v.done();
 v=await open('Draft prices');await v.page.fill('#stats-draft-search','CeeDee');assert.equal(await v.page.locator('.st-draft tbody tr').count(),1);await v.page.selectOption('#stats-draft-season','2020');assert.match(await v.page.locator('.st-draft thead').innerText(),/Finished/);await v.done();
 v=await open('Betting lines');assert.match(await v.main.innerText(),/aren’t shown here yet/);assert.equal(await v.page.locator('.st-page table').count(),0);await v.done();
}));
test('Value: names on the players that matter, every dot readable by mouse, touch and keyboard, one money measure, the highest lists and the table',{skip:!tools},()=>site(async open=>{
 // The old chart drew dots without names and a reading beside it. The approved one names them and opens the reading at the dot, so the checks follow it there.
 const {page,main,press,done}=await open('Value',{width:1280}),tip=page.locator('.st-tip'),active=()=>page.evaluate(()=>document.activeElement.getAttribute('aria-label')??document.activeElement.textContent),names=await page.locator('.st-chart .name').allTextContents(),said=await main.innerText();
 for(const name of ['Puka Nacua','CeeDee Lamb','Jaxon Smith-Njigba','Justin Jefferson','Median salary $5,000','Median 9.8 PPG'])assert.ok(names.includes(name),name+' is named on the chart');
 assert.match(said,/Population: 98 receivers on a UPS roster with 7\+ MFL score weeks/);assert.match(said,/Free agents have no salary, so they are left out/);
 for(const title of ['Highest PPG in this population','Highest 2026 salary in this population'])assert.equal(await page.getByRole('region',{name:title}).locator('tbody tr').count(),6,title);
 assert.deepEqual(await page.locator('.st-facts .state').allInnerTexts(),['Not available','Not available'],'nothing that isn’t approved has a figure');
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
 await page.selectOption('#stats-value-money','salary');await press('View','Table');assert.equal(await page.locator('.st-value-table tbody tr').count(),98);assert.match(await page.locator('.st-value-table thead').innerText(),/Pts per \$1K/);assert.equal(await page.locator('.st-value-table tbody tr.mine').first().locator('.fo-player').innerText(),'Puka Nacua');await done();
 const phone=await open('Value',{width:375});await phone.page.locator('.st-dot[aria-label^="CeeDee Lamb"] .spot').click();assert.match(await phone.page.locator('.st-reading').innerText(),/CeeDee Lamb · WR[\s\S]*\$64,000/);assert.deepEqual(await runAxe(phone.page,tools.axeSource,'main'),[]);await phone.done();
}));
test('Value: what auction purchases produced and what traded players did afterward are listed as facts, sorted by price and date',{skip:!tools},()=>site(async open=>{
 const {page,main,press,done}=await open('Value',{width:1280}),part=name=>page.locator('.st-box').filter({has:page.getByRole('heading',{name,exact:true})}),bought=part('What auction purchases produced'),moved=part('What traded players did afterward');
 // no single score exists, and points for money is never the headline or the sort a list opens with
 assert.match(await main.innerText(),/Composite value score\s+None: no single score is approved/);assert.equal(await page.locator('.st-sorted').locator('xpath=ancestor::th').filter({hasText:/Pts per/}).count(),0);
 assert.match(await bought.locator('thead [aria-sort="descending"]').innerText(),/Winning bid/);assert.match(await bought.locator('tbody tr').first().innerText(),/George Pickens[\s\S]*\$48,000[\s\S]*204\.4/);
 assert.match(await moved.locator('tbody tr').filter({hasText:'CeeDee Lamb'}).innerText(),/Nov 10, 2026[\s\S]*24\.6 9 wks[\s\S]*25\.3 4 wks[\s\S]*Still there/);
 for(const box of [bought,moved])assert.doesNotMatch(await box.innerText(),/\b(won the trade|lost the trade|grade|bargain|steal|bust|best value|overpaid)\b/i);
 await press('Position','PK');assert.match(await bought.innerText(),/of \d+ shown/);await press('View','Table');await bought.waitFor();
 await page.locator('.st-ledger.st-value-table').waitFor();assert.match(await page.locator('.st-value-table [aria-sort="descending"]').innerText(),/PPG/);await done();
}));
test('Positions by era: every season has one place, the rule changes are written down, and no replacement figure is shown',{skip:!tools},()=>site(async open=>{
 const {page,main,press,done}=await open('Positions by era'),row=name=>page.locator('.st-eras tbody tr').filter({hasText:name}).innerText();
 assert.match(await row('Tight ends'),/12\.8 −0\.6\s+15\.8 \+3\.0/);assert.match(await main.innerText(),/A tight end’s catch scores 1\.5[\s\S]*Points above a replacement player\s+Not available/);
 await press('Columns','Every season');assert.equal(await page.locator('.st-eras thead th').count(),17);await page.selectOption('#stats-era-measure','24');assert.match(await main.innerText(),/Points per game of the 24th player/);await done();
}));
test('Player stats: percentile marks, a second sorting column, and another measure on the by-week map',{skip:!tools},()=>site(async open=>{
 const v=await open('Player stats'),{page}=v,cell=(row,k)=>page.locator('.st-research tbody tr').nth(row).locator('[data-column="'+k+'"]');
 await page.locator('#stats-columns').click();await page.locator('[data-group="percentile"] input').check();assert.equal((await cell(0,'pct:points').innerText()).trim(),'100','first in points at the position');
 await page.locator('#stats-then').selectOption('top12');await page.keyboard.press('Escape');assert.match(await page.locator('.st-foot').first().innerText(),/sorted by Pts, then Top 12/);
 await page.locator('.sortbtn[data-k="games"]').click();assert.match(await page.locator('.st-foot').first().innerText(),/sorted by G, then Top 12/,'the second column stays when the first changes');
 const rows=await page.locator('.st-research tbody tr').evaluateAll(list=>list.map(r=>['games','top12'].map(k=>Number(r.querySelector('[data-column="'+k+'"]').textContent))));
 for(let i=1;i<rows.length;i++)assert.ok(rows[i-1][0]>rows[i][0]||rows[i-1][0]===rows[i][0]&&rows[i-1][1]>=rows[i][1],'row '+i);
 await v.done();
 const w=await open('By week');await w.page.locator('#stats-cell').selectOption('u:tgt');const words=await w.page.locator('.hm-table .hm .sr-only').allTextContents();
 assert.ok(words.some(t=>/^Week \d+: \d+ targets, \d+ of \d+ RB$/.test(t)));assert.ok(words.some(t=>/^Week \d+: no figure$/.test(t)),'no game that week');assert.ok(words.some(t=>/^Week \d+: 0 targets/.test(t)),'a game with none is a 0');assert.ok(!words.some(t=>/ points/.test(t)));await w.done();
}));
test('One definition of a game on every page: the same targets a game in the table, the comparison and the roster',{skip:!tools},()=>site(async open=>{
 // Virgil has 16 targets, a statistic in four weeks and an MFL score in nine; Mumpfield 43 in 12 and 13. Dividing by the weeks with a statistic gave 4.0 and 3.6.
 const names=['Reggie Virgil','Konata Mumpfield'],{page,press,row,cell,done}=await open('Player stats',{width:1440}),seen={};await press('Position','WR');await page.locator('#stats-search, input[type=search]').first().fill('Virgil');
 seen.table=[await cell(names[0],'u:tgt')];assert.equal(await cell(names[0],'nfl'),'4');assert.equal(await cell(names[0],'games'),'9');await row(names[0]).getByRole('checkbox').check();await page.locator('input[type=search]').first().fill('Mumpfield');seen.table.push(await cell(names[1],'u:tgt'));await row(names[1]).getByRole('checkbox').check();
 await page.getByRole('link',{name:'Compare (2)'}).click();await page.locator('.cp-table').waitFor();seen.comparison=(await page.locator('.cp-table tr').filter({has:page.getByRole('rowheader',{name:'Targets per game',exact:true})}).locator('td').allInnerTexts()).map(t=>t.split(/\s/)[0]);
 await page.evaluate(()=>{location.hash='#/front-office/roster';});await page.locator('#fo-view').click();await page.locator('.fo-view .pl-menu-list').getByRole('button',{name:'Performance',exact:true}).click();
 await page.locator('[data-fk="rp-pos-WR"]').click();await page.locator('.rp-view-seg').getByText('Opportunity',{exact:true}).click();
 seen.roster=(await Promise.all(names.map(n=>page.locator('.rp-results tbody tr').filter({hasText:n}).first().locator('[data-column="tgt"]').innerText()))).map(t=>t.trim().split(/\s/)[0]);
 for(const [where,got] of Object.entries(seen))assert.deepEqual(got.map(t=>t.trim()),['1.8','3.3'],where);await done();
}));
test('Player stats: DL and DB can be narrowed to the spot MFL lists, which hides rows and never ranks anyone again',{skip:!tools},()=>site(async open=>{
 const v=await open('Player stats'),{page}=v,rank=()=>page.locator('.st-research tbody tr').evaluateAll(list=>Object.fromEntries(list.map(r=>[r.querySelector('.fo-player')?.textContent,r.querySelector('[data-column="pointsRank"]').textContent])));
 assert.equal(await page.locator('#stats-listed').count(),0,'running backs have one listing');await v.press('Position','DL');const all=await rank();
 await page.locator('#stats-listed').selectOption('DT');const only=await rank(),both=Object.keys(only).filter(n=>n in all);assert.ok(both.length>0&&Object.keys(only).some(n=>!(n in all)));for(const n of both)assert.equal(only[n],all[n],n);
 assert.match(await page.locator('.st-foot').first().innerText(),/that MFL lists as DT/);assert.match(await v.main.innerText(),/MFL lists each player today as an end/);
 await v.press('Position','DB');assert.equal(await page.locator('#stats-listed').inputValue(),'all');await v.done();
}));
test('Consistency stays Consistency when the position changes, and columns someone changed for a position stay theirs',{skip:!tools},()=>site(async open=>{
 const v=await open('Consistency',{width:1280}),{page,press}=v,median=()=>page.locator('.st-research [data-column="median"]').count(),columns=()=>page.locator('#stats-columns').innerText();
 assert.ok(await median()>0);await press('Position','WR');assert.ok(await median()>0,'receivers open on the same columns');assert.match(await columns(),/Consistency/);await press('Position','DL');assert.ok(await median()>0);
 await page.locator('#stats-columns').click();await page.getByRole('group',{name:'Start from'}).getByRole('button',{name:'Standard'}).click();await page.keyboard.press('Escape');assert.equal(await median(),0);await press('Position','WR');assert.equal(await median(),0,'and Standard stays Standard');
 await page.locator('#stats-columns').click();await page.getByRole('checkbox',{name:/High and low week/}).check();await page.keyboard.press('Escape');const low=()=>page.locator('.st-research [data-column="low"]').count();assert.ok(await low()>0);await press('Position','DL');assert.equal(await low(),0);await press('Position','WR');assert.ok(await low()>0,'a changed table is kept for its position');
 await v.done();
}));
test('Consistency: a share is ranked at half the weeks shown and follows them, a total has no rank, a low bust share comes first, and a small sample is said once',{skip:!tools},()=>site(async open=>{
 const {page,press,cell,done}=await open('Consistency',{width:1440}),flat=t=>t.replace(/\s+/g,' ').trim(),head=async()=>flat(await page.locator('.st-ledger thead').innerText()),column=k=>page.locator('.st-ledger tbody [data-column="'+k+'"]').allInnerTexts(),range=async(from,to)=>{await page.locator('#stats-period').click();await page.selectOption('#stats-to',String(to));await page.selectOption('#stats-from',String(from));await page.keyboard.press('Escape');};
 await press('Position','QB');assert.match(await head(),/Boom to bust · Weeks 1–14, 7 games to be ranked /);assert.doesNotMatch(await head(),/Small sample/);assert.match(flat(await cell('Josh Allen','cat:top')),/^92% tied for rank T-\d+ 12 of 13$/);assert.equal(flat(await cell('Josh Allen','n:top')),'12');for(const n of ['Josh Allen','Joe Burrow','Bryce Young'])assert.equal(flat(await cell(n,'cat:t12')),'69% tied for rank T-2 9 of 13',n);assert.match(flat(await cell('Jared Goff','cat:t12')),/^62% tied for rank T-5 8 of 13$/);assert.equal(flat(await cell('Josh Allen','n:t12')),'9');
 await page.locator('.sortbtn[data-k="cat:bust"]').click();const bust=(await column('cat:bust')).map(t=>Number(flat(t).match(/^(\d+)%/)[1]));assert.equal(await page.locator('.st-ledger th[aria-sort]').getAttribute('aria-sort'),'ascending');assert.deepEqual(bust,bust.toSorted((a,b)=>a-b));
 const inOrder=async k=>{const rows=await page.locator('.st-ledger tbody tr').evaluateAll((l,k)=>l.map(r=>[k,'n:boom','n:bust'].map(c=>r.querySelector('[data-column="'+c+'"]').innerText)),k),of=rows.map(([a,b,c])=>{const [,top,games]=a.replace(/\s+/g,' ').match(/(\d+) of (\d+)/).map(Number);return [top/games,games,Number(b),-Number(c)];});for(let i=1;i<of.length;i++){const at=of[i].findIndex((v,j)=>v!==of[i-1][j]);assert.ok(at<0||of[i][at]<of[i-1][at],'row '+i+': '+of[i-1]+' then '+of[i]);}};
 await press('Position','WR');await page.locator('.sortbtn[data-k="cat:top"]').click();await inOrder('cat:top');await page.locator('.st-ledger ~ * button, .player-more button').filter({hasText:/^Show \d+ more/}).first().click();await inOrder('cat:top');
 // each one's last four games: a playoff game counts for PPG and not here, so nobody with a PPG rank is left without a place
 await page.locator('#stats-period').click();await press('Weeks',/^Recent games/);await page.keyboard.press('Escape');const last=await page.locator('.st-ledger tbody tr').evaluateAll(l=>l.map(r=>r.querySelector('[data-column="cat:top"]').innerText));assert.ok(last.length&&last.every(t=>/#|T-\d|regular season/i.test(t)||!/\d/.test(t)),last.join(' | '));
 await page.locator('#stats-period').click();await press('Weeks',/^Regular season/);await page.keyboard.press('Escape');await press('Position','QB');
 await range(1,6);assert.equal((await head()).match(/Small sample\. This is what happened, not a pattern yet\./g).length,1);assert.match(flat(await cell('Josh Allen','cat:top')),/^100% (tied for rank T-1|rank #1) 6 of 6$/);assert.ok((await column('cat:top')).every(t=>!/small/.test(t)),'said once, not on every row');
 await page.getByRole('group',{name:'Show'}).getByRole('button',{name:/^Not qualified/}).click();const under=(await column('cat:top')).map(flat);assert.ok(under.length&&under.every(t=>!/#|T-\d/.test(t)),'no place under the minimum: '+under);
 await done();
}));
test('On a narrow phone nothing is cut at the edge of the page or of an open menu, in high contrast too',{skip:!tools},()=>site(async open=>{
 // A page that hides its overflow never scrolls sideways, so every text is measured against the box that would cut it. Tables that scroll are left out.
 const cut=page=>page.evaluate(()=>{const out=[],inner=n=>{const r=n.getBoundingClientRect();return r.right-parseFloat(getComputedStyle(n).paddingRight);},side=inner(document.querySelector('.st-page'));
  for(const n of document.querySelectorAll('.st-page *')){if(!n.checkVisibility()||n.closest('.sr-only')||![...n.childNodes].some(c=>c.nodeType===3&&c.data.trim()))continue;const right=n.getBoundingClientRect().right;let edge=side,scrolls=false;
   for(let a=n.parentElement;a&&!a.matches('.st-page');a=a.parentElement){const o=getComputedStyle(a).overflowX;if(['auto','scroll'].includes(o)&&!a.matches('.fo-menu-box')){scrolls=true;break;}if(o!=='visible')edge=Math.min(edge,a.getBoundingClientRect().right);}
   if(!scrolls&&n.getBoundingClientRect().width>1&&right>edge+1)out.push(n.textContent.trim().slice(0,40)+' '+Math.round(right)+' > '+Math.round(edge));}return out;});
 for(const [width,theme] of [[320,'hc'],[375,'light']]){for(const section of [...STATS_SECTIONS,...MORE_SECTIONS,'Compare','Stat corrections','By week','Consistency']){const v=await open(section,{width,theme});assert.deepEqual(await cut(v.page),[],section+' '+width);await v.done();}
  const v=await open('Player stats',{width,theme}),{page}=v;await v.press('Position','DL');for(const id of ['#stats-columns','#stats-period']){await page.locator(id).click();assert.deepEqual(await cut(page),[],id+' '+width);await page.keyboard.press('Escape');}
  for(const box of await page.locator('[data-pick]').all().then(l=>l.slice(0,2)))await box.check();await page.locator('.st-go').click();await page.locator('.cp-table').waitFor();assert.deepEqual(await cut(page),[],'Compare with players '+width);await v.done();}
}));
test('Player stats: sorted by PPG, an exact tie is named and explained, and a figure that only looks equal is not a tie',{skip:!tools},()=>site(async open=>{
 const v=await open('Player stats',{width:1280}),{page,main,cell}=v;await v.press('Position','DL');await page.locator('.sortbtn[data-k="ppg"]').first().click();
 assert.match(await main.innerText(),/sorted by PPG[\s\S]*Exact ties share a rank \(T-17[^)]*\); equal-looking values don’t/);assert.match(await main.innerText(),/\(T-17, T-29/,'the ties of the whole list, not only the rows on screen');
 assert.deepEqual([await cell('Byron Young','ppgRank'),await cell('Zach Allen','ppgRank'),await cell('Austin Booker','ppgRank'),await cell('Josh Hines-Allen','ppgRank')],['T-17','T-17','19','20'],'7.50 and 7.46 both read 7.5 and are not tied');
 const tip=v.row('Byron Young').locator('.st-exact-tip');assert.equal(await tip.isVisible(),false);await v.row('Byron Young').locator('.st-exact').focus();await tip.waitFor();assert.match(await tip.innerText(),/98\.5 points ÷ 13 MFL score weeks = 7\.5769\. Exactly equal to Zach Allen, so both are T-17\. The next rank is 19\./);await v.done();
}));
test('Statistics opens on the player or the group of figures another page asked for, once',{skip:!tools},()=>site(async open=>{
 const v=await open('Trends'),{page}=v,go=ask=>page.evaluate(async a=>{(await import('/js/data/statistics_ask.js')).askStatistics(a);location.hash='#/statistics';},ask);
 await go({pos:'WR',query:'chase',set:'every'});await page.locator('#stats-search').waitFor();assert.equal(await page.locator('#stats-search').inputValue(),'chase');assert.equal(await page.getByRole('group',{name:'Position'}).getByRole('button',{name:'WR',exact:true}).getAttribute('aria-pressed'),'true');
 const heads=await page.locator('.st-research thead').innerText();for(const g of ['Receiving','the team'])assert.ok(heads.includes(g),g);
 await page.evaluate(()=>{location.hash='#/statistics/trends';});await page.getByRole('group',{name:'Lens'}).waitFor();await go({pos:'RB',set:'Rushing'});await page.locator('#stats-search').waitFor();
 assert.equal(await page.locator('#stats-search').inputValue(),'');const rushing=await page.locator('.st-research thead').innerText();assert.ok(rushing.includes('Rushing')&&!rushing.includes('Receiving ·'));await v.done();
}));
test('Stat corrections: the Week 14 team scores League and UPS Center mark are all here, with what they were and are',{skip:!tools},()=>site(async open=>{
 const v=await open('Stat corrections');const text=(await v.main.innerText()).replace(/\s+/g,' ');
 for(const part of ['CTC 247.3 → 247.0','GRI 230.2 → 230.7','LAL 225.5 → 225.7'])assert.ok(text.includes(part),part);assert.match(text,/4 touched a UPS starter \(3 franchises\) · 0 matchup results changed/);await v.done();
}));
test('Every view with a table can save what is on the page',{skip:!tools},()=>site(async open=>{
 for(const section of ['Value','Records','Points against','Schedule','Pace','Draft prices','Positions by era']){
  const v=await open(section),shown=await v.page.locator('.st-page table tbody th, .st-page table tbody td').first().innerText();
  await v.page.locator('.st-right > summary').click();const [file]=await Promise.all([v.page.waitForEvent('download'),v.page.click('#stats-export')]);
  const text=(await import('node:fs')).readFileSync(await file.path(),'utf8');assert.ok(text.includes(section),section);assert.ok(text.includes(shown.split('\n')[0].trim()),section+' has its first row');assert.doesNotMatch(text,/undefined|NaN|\[object/);await v.done();
 }
}));
test('Statistics on a phone: the position chosen stays in sight',{skip:!tools},()=>site(async open=>{
 const {page,press,done}=await open('Player stats',{width:320});await press('Position','DB');await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>{const n=document.querySelector('[aria-label="Position"]'),b=n.querySelector('[aria-pressed="true"]').getBoundingClientRect(),r=n.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}),true);await done();
}));
test('Statistics without the saved copy: the rest still works and each missing part says so',{skip:!tools},()=>site(async open=>{
 for(const section of ['Points against','Schedule','Pace','Draft prices']){const v=await open(section);assert.match(await v.main.innerText(),/aren’t available here/);await v.done();}
 const v=await open('Player stats');await v.page.locator('#stats-period').click();assert.equal(await v.page.locator('#stats-season').count(),0);await v.page.keyboard.press('Escape');assert.ok(await v.page.locator('.st-ledger tbody tr').count()>0);await v.page.locator('.st-right > summary').click();const [file]=await Promise.all([v.page.waitForEvent('download'),v.page.click('#stats-export')]);assert.ok(file.suggestedFilename());await v.press('Position','WR');assert.equal(await v.page.locator('.st-research tbody [data-column^="u:"]').filter({hasText:/\d/}).count(),0,'no football figures without the saved copy');await v.done();
 const t=await open('Trends');assert.equal(await t.page.getByRole('button',{name:'Opportunity',exact:true}).isDisabled(),true);await t.done();
},null));
test('By week on a phone: a player’s name and NFL team stay clear of the first week',{skip:!tools},()=>site(async open=>{
 for(const width of [375,320]){const {page,press,done}=await open('By week',{width});for(const pos of ['RB','WR','TE']){await press('Position',pos);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.hm-table tbody tr')].filter(r=>[...r.cells[0].querySelectorAll('b,span')].some(n=>n.getBoundingClientRect().right>r.cells[1].getBoundingClientRect().left)).map(r=>r.cells[0].textContent)),[],pos+' at '+width);}
  await done();}
}));
test('Same weeks: two seasons side by side with the board’s figures, the shared Compare picks, and a file without the tick boxes',{skip:!tools},()=>site(async open=>{
 const {page,main,press,row,cell,done}=await open('Player stats',{width:1280,theme:'hc'});await press('Position','WR');await page.locator('#stats-period').click();await page.locator('#stats-same').click();await page.keyboard.press('Escape');await page.locator('.st-same').waitFor();
 const line=async name=>Promise.all(['games','points','ppg','oldGames','oldPoints','oldPpg','oldRank','change'].map(k=>cell(name,k)));
 assert.deepEqual(await line('CeeDee Lamb'),['13','323.1','24.9','10','180.1','18.0','17','+6.8']);assert.deepEqual(await line('Drake London'),['13','232.8','17.9','9','197.8','22.0','8','−4.1']);
 assert.deepEqual((await line('Carnell Tate')).slice(3),['0','no rows','—','—','—\nNo 2025 score to compare'],'a missing season is never a zero');assert.match(await main.innerText(),/Same scoring rules/);assert.match(await main.innerText(),/Puka Nacua: 7 MFL score weeks in 2026[^\n]*on injured reserve, MFL injury report, [A-Z][a-z]{2} \d+, 2026\)[\s\S]*2025 “no rows”: MFL has no score/);
 for(const name of ['CeeDee Lamb','Drake London'])await row(name).locator('[data-pick]').check();assert.equal(await page.locator('.st-go').innerText(),'Compare (2)');
 await page.locator('.st-same .sortbtn[data-k="change"]').click();assert.equal(await row('CeeDee Lamb').locator('[data-pick]').isChecked(),true,'sorting keeps the picks');
 assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[]);
 await page.locator('.st-right > summary').click();const [file]=await Promise.all([page.waitForEvent('download'),page.click('#stats-export')]),text=await readFile(await file.path(),'utf8');assert.match(text,/Player,Pos,/);assert.doesNotMatch(text,/Compare|\[object/);
 await page.locator('.st-go').click();await page.locator('.cp-table').waitFor();assert.equal(await page.locator('.cp-table thead th').count(),2);await done();
}));

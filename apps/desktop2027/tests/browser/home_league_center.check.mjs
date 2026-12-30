// Home, League history, UPS Center and the utility pages in a real browser, on the private build's own recorded data: every view in every theme and at
// phone widths, then the things a person does there. Owner names come from the page while the test runs; none is written here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {readPinnedProjection,readPinnedArticles} from '../../scripts/lib/hosted_snapshot.mjs';
import {APP} from '../lib/files.mjs';
import {RULEBOOK} from '../../src/data/rulebook.js';
const tools=loadTools(),VIEWS=['home','calendar',...['standings/playoff-picture','transactions','standings/final-standings','standings/forecast-history','franchises/league-trackers','calendar','calendar/my-calendar','calendar/year-overview','history/champions','history/owner-careers','history/records','history/rivalries','history/division-cycles','history/season-archive','history/season-archive/2010','history/season-archive/2019','history/reports-library'].map(x=>'league/'+x),
 ...['','/archive','/coverage','/previews','/search','/about','/week-14'].map(x=>'ups-center'+x),...['proposals-and-changes','how-to-guides','where-did-everything-go','messages-and-polls','classic-mfl','glossary',...RULEBOOK.topics.map(t=>t.id),'all-rules','recent-changes'].map(x=>'rules-help/'+x),'settings','settings-privacy','reports','build'];
const WORDS=/\b(?:issue #?\d|PR \d|Gate \d|snapshot|simulated|sample scenario|illustrative|TODO|undefined|NaN|\[object)\b/i;
async function site(run){
 const s=readPinnedProjection(APP),server=createLocalPreview(s,{articles:readPinnedArticles(APP,s),reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'}));await run({browser,base});}finally{await browser?.close();await new Promise(r=>server.close(r));}
}
async function open({browser,base},{theme='light',width=1280,found}){
 const page=await browser.newPage({viewport:{width,height:900}});page.on('pageerror',e=>found.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/'))found.push('asked '+r.url());});
 await page.addInitScript(t=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme:t,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify('0008'));},theme);
 await page.goto(base+'/');await page.waitForFunction(()=>window.__upsReady===true);
 page.to=async v=>{await page.evaluate(r=>{location.hash='#/'+r;},v);await page.waitForFunction(r=>location.hash==='#/'+r&&document.querySelector('#ups-h1'),v);};return page;
}
test('Home, League, UPS Center and utilities: every view in every theme and at phone width',{skip:!tools,timeout:300000},()=>site(async ctx=>{
 // “Simulated” is the approved label on a saved forecast; anywhere else the word would mean made-up data, so the label is set aside while the words are read
 // .u-init is the pair of letters standing in for a team mark: this run has no artwork, and it is a picture, not text. .pos is the site's one position chip.
 // “the deadline snapshot” is the published rulebook's own wording for tag prices.
 const found=[];
 await Promise.all([...THEMES.map(t=>[t,1440]),['light',375],['dark',320]].map(async([theme,width])=>{
  const page=await open(ctx,{theme,width,found});
  for(const v of VIEWS){
   await page.to(v);const at=[v,theme,width].join(' '),seen=await page.evaluate(()=>{const label=[...document.querySelectorAll('.lk.is-simulated')];for(const e of label)e.style.display='none';const text=document.querySelector('#ups-main').innerText;for(const e of label)e.style.display='';return {wide:document.documentElement.scrollWidth-innerWidth,text,
    small:[...document.querySelectorAll('#ups-main *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim().length>1)&&parseFloat(getComputedStyle(e).fontSize)<12&&e.getClientRects().length&&!e.closest('.u-init,.pos')).map(e=>e.className||e.tagName),
    low:innerWidth<600?[...document.querySelectorAll('#ups-main :is(button,select,a.ubtn,input:not([type=checkbox]))')].filter(e=>{const r=e.getBoundingClientRect();return r.height&&r.height<43.5&&!e.closest('table');}).map(e=>e.className||e.tagName):[]};});
   if(seen.wide>0)found.push(at+': '+seen.wide+'px sideways');if(/didn’t open/.test(seen.text))found.push(at+': did not open');if(seen.small.length)found.push(at+': small text '+seen.small[0]);if(seen.low.length)found.push(at+': low button '+seen.low[0]);
   const w=WORDS.exec(seen.text.replace(/My snapshot|the (?:contract-)?deadline snapshot/g,''));if(w)found.push(at+': says '+w[0]);
   for(const x of await runAxe(page,tools.axeSource))found.push(at+': '+x.id+' '+x.nodes[0]);
  }
  await page.close();
 }));
 assert.deepEqual([...new Set(found)],[]);
}));
test('League history by hand: era, season address, owner search, report search and Back',{skip:!tools,timeout:60000},()=>site(async ctx=>{
 const found=[],page=await open(ctx,{found});
 await page.to('league/history/champions');assert.equal(await page.locator('.ch-pennants li').count(),16);await page.getByRole('button',{name:/Dynasty era/}).click();assert.equal(await page.locator('.ch-pennants li').count(),15);
 await page.to('league/history/season-archive/2019');assert.equal(await page.locator('#hs-season').inputValue(),'2019');await page.selectOption('#hs-season','2015');await page.waitForFunction(()=>location.hash.endsWith('/2015'));
 assert.equal(await page.evaluate(()=>document.activeElement.id),'hs-season');assert.equal(await page.locator('#ups-main table').first().locator('tbody tr').count(),12);
 await page.to('league/history/owner-careers');const other=page.locator('#ups-main .hs-career');const before=await other.first().innerText();await page.fill('#hs-find','hawks');await page.locator('.hs-hits button').first().press('Enter');assert.notEqual(await page.locator('.hs-career').first().innerText(),before);
 await page.fill('#hs-find','zzzz');assert.equal(await page.locator('.hs-hits button').count(),0);
 await page.to('league/history/reports-library');const all=await page.locator('#ups-main tbody tr').count();await page.fill('#hs-report','draft');const some=await page.locator('#ups-main tbody tr').count();assert.ok(some>0&&some<all);
 assert.deepEqual(found,[]);
}));
test('UPS Center, drafts and choices by hand: a week opens, a missing week says so, search finds the words, and nothing is sent',{skip:!tools,timeout:60000},()=>site(async ctx=>{
 const found=[],page=await open(ctx,{found});
 await page.to('ups-center');assert.match(await page.locator('.cf-weeks').innerText(),/Week 11\s+No issue/);assert.equal(await page.locator('.cf-weeks a').count(),16,'14 published weeks, the previews and the forecast');await page.locator('.cf-weeks').getByRole('link',{name:/^Week 12 /}).click();await page.locator('.rd-section').first().waitFor();assert.equal(await page.evaluate(()=>location.hash),'#/ups-center/week-12');assert.ok(await page.locator('.rd-section').count()>1);
 await page.goBack();await page.locator('.cf-weeks').waitFor();await page.getByRole('link',{name:'Search the archive'}).click();assert.equal(await page.evaluate(()=>location.hash),'#/ups-center/search');await page.fill('#cf-find','hall of shame');assert.ok(await page.locator('.cf-hits mark').count());await page.fill('#cf-find','zzqx');assert.ok(await page.getByText('Nothing published has those words').isVisible());
 await page.to('rules-help/proposals-and-changes');const copy=page.getByRole('button',{name:'Copy proposal'});assert.equal(await copy.isDisabled(),true);await page.fill('#prop-title','A test title');await page.fill('#prop-change','A test change');assert.equal(await copy.isDisabled(),false);
 await page.to('settings/privacy-and-data');assert.ok(await page.getByText('A rule change you’re writing').isVisible());const choice=(n)=>page.getByRole('switch',{name:n+' on this site'}),on=(n)=>choice(n).getAttribute('aria-checked');await page.to('settings/notifications');await choice('Player news').click();await page.to('home');await page.to('settings/notifications');assert.equal(await on('Player news'),'false');assert.equal(await on('Transactions'),'true');
 await page.to('rules-help/proposals-and-changes');assert.equal(await page.inputValue('#prop-title'),'A test title');await page.getByRole('button',{name:'Clear'}).click();assert.equal(await page.inputValue('#prop-title'),'');
 await page.to('game-day/my-matchup');assert.match(await page.locator('.ufoot-links').innerText(),/Submit lineup on MFL/);
 await page.to('home');await page.locator('.h-unset').getByRole('link',{name:/^and 1 more/}).click();await page.locator('.cal-list li').filter({hasText:'Not set'}).first().waitFor();const unset=(await page.locator('.cal-list li').filter({hasText:'Not set'}).allInnerTexts()).join(' ').replace('2027 trade','2027 Trade');for(const n of ['Preseason MYM deadline','Preseason extension deadline','Trade deadline'])assert.ok(unset.includes(n),'what Home counts, the Calendar names: '+n);
 await page.to('home');const folded=page.locator('details:has(.h-players) > summary');if(await folded.count())await folded.first().click();await page.locator('.h-players .hplayer').first().click();await page.locator('.pp-dock').waitFor();await page.keyboard.press('Escape');
 await page.setViewportSize({width:1334,height:900});
 for(const [route,name] of [['ups-center','UPS Center'],['rules-help','Rules & Help'],['calendar','Calendar']]){await page.to(route);const on=page.locator('header.ush [aria-current="page"]');assert.equal(await on.count(),1,route);assert.equal(await on.innerText(),name);assert.ok(await on.isVisible(),name+' stays in the header while it is the page');}
 assert.deepEqual(found,[]);
}));

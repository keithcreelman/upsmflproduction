// Rookie Draft with league data in a real browser: every page in every theme and width, the practice draft from start to finish, an owner's own list and
// board, and the reveal’s rehearsal. The league is the saved copy of the real one; two made-up leagues cover the start and the end of the playoffs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,signInAsShown,THEMES} from './harness.mjs';
import {APP} from '../lib/files.mjs';
import {league} from '../lib/playoffs_league.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {readPinnedProjection} from '../../scripts/lib/hosted_snapshot.mjs';
import {readDraftBook} from '../../scripts/lib/draft_book_snapshot.mjs';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
const tools=loadTools(),checked=(name,fn)=>test(name,{skip:!tools,timeout:240000},fn);
const PAGES=['my-picks','all-picks','prospects','prospects/17502','my-board','mock-draft','draft-room','results','drafts','drafts/2018','drafts/every','owner-tendencies','pick-trades','round-6-order','how-picks-turned-out'];
const bits={championship:[0,1,0,0,1,0,0],hawktuah:[1,0,0,1,0,0,1]},servers={};let browser;
const NOW={real:'2026-12-24T15:00:00Z',before:'2026-12-10T15:00:00Z',over:'2027-01-12T15:00:00Z'};
test.before(async()=>{if(!tools)return;
 const made={real:readPinnedProjection(APP),before:league({through:14,bits,change:s=>{s.postseason=null;s.seeds=null;s.seedDetail=null;}}).s,over:league({through:17,bits}).s};
 for(const [name,s] of Object.entries(made)){const server=createLocalPreview(s,{reviewZip:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));servers[name]={server,base:'http://127.0.0.1:'+server.address().port};}
 browser=await tools.pw.chromium.launch();});
test.after(async()=>{await browser?.close();for(const {server} of Object.values(servers))await new Promise(r=>server.close(()=>r()));});
async function open(part,{state='real',width=1440,theme='light',me='0008',font=true}={}){
 const {base}=servers[state],ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage(),errors=[],outside=[],sent=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());if(r.method()!=='GET')sent.push(r.method()+' '+r.url());});
 await page.clock.setFixedTime(new Date(NOW[state]));
 await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,me]);
 const go=async p=>{await page.evaluate(h=>{location.hash=h;},'#/rookie-draft/'+p);await page.waitForFunction(h=>location.hash===h&&document.querySelector('.dr-page')&&document.querySelector('[aria-current][href="'+(h.endsWith('/all-picks')?'#/rookie-draft/my-picks':h.split('/').slice(0,3).join('/'))+'"]'),'#/rookie-draft/'+p).catch(()=>assert.fail(p+' never opened'));};
 if(!font)await page.route(u=>u.pathname.endsWith('.css'),async r=>{const a=await r.fetch();await r.fulfill({response:a,body:(await a.text()).replace(/@font-face\s*\{[^}]*\}/g,'')});});
 await page.goto(base+'/#/rookie-draft/'+part);await page.waitForFunction(()=>window.__upsReady===true);await page.locator('.dr-page').waitFor();if(part==='draft-room')await signInAsShown(page);
 return {page,go,close:async()=>{assert.deepEqual([errors,outside,sent],[[],[],[]],state+' '+part);await ctx.close();}};
}
// The letters inside a team's stand-in picture (no artwork in a test build) are part of the picture, so their size isn't text size.
const faults=page=>page.evaluate(()=>{const phone=innerWidth<700,shown=e=>e.getClientRects().length>0,out=[];
 if(document.documentElement.scrollWidth>innerWidth)out.push('the page scrolls sideways');
 for(const e of document.querySelectorAll('.dr-page .dt-scroll'))if(e.scrollWidth>e.clientWidth+1)out.push('a table scrolls sideways: '+e.innerText.slice(0,40));
 for(const e of document.querySelectorAll('.dr-page *'))if(shown(e)&&!e.closest('[class*=u-ident]')&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&parseFloat(getComputedStyle(e).fontSize)<12)out.push('small text: '+e.textContent.slice(0,30));
 if(phone)for(const e of document.querySelectorAll('.dr-page :is(button,select,input,summary,a)')){const target=e.type==='checkbox'&&e.closest('label')||e;if(shown(e)&&target.getBoundingClientRect().height<43.5)out.push('short button: '+target.textContent.slice(0,30));}   // a checkbox is pressed through its label
 const said=document.querySelector('.dr-page').innerText.replace(/\bHit rates\s+In development\. Shown once their definitions are approved\./,'');   // the approved page names them only to say they aren't ready
 const word=/\bsnapshot\b|\bundefined\b|\bNaN\b|\bnull\b|Infinity|\[object|\bhit rate\b|\bodds\b|#\d{3,}/i.exec(said);if(word)out.push('says '+word[0]);
 return [...new Set(out)];});
checked('every page, three moments of the playoffs, every theme and width: opens, fits, reads, and has no accessibility finding',async()=>{
 const found=[];
 await Promise.all(['real','before','over'].map(async state=>{for(const theme of THEMES)for(const width of theme==='hc'?[1440]:[1440,375,320]){
  if(state!=='real'&&(theme!=='light'||width===375))continue;
  const {page,go,close}=await open(PAGES[0],{state,theme,width});
  for(const p of PAGES){await go(p);const at=[state,p,theme,width].join(' ');for(const f of await faults(page))found.push(at+': '+f);if(width!==375)for(const v of await runAxe(page,tools.axeSource,'main'))found.push(at+': '+v.id+' '+v.nodes[0]);}
  await close();}}));
 assert.deepEqual(found,[]);
});
checked('my picks: a projection until the games decide it, one place after, and none before the playoff teams are set; the slot is never called official',async()=>{
 const real=await open('my-picks');assert.match(await real.page.locator('.dr-rail').innerText(),/before rookies\s+\S[\s\S]*Counts on the 2027 cap[\s\S]*after rookies\s+\S[\s\S]*How this is worked out/,'the three figures first');await real.page.locator('.dr-rail summary').click();const said=await real.page.locator('.dr-page').innerText();assert.match(said,/It isn’t official until MFL lists it/);assert.match(said,/Official order: not set/);assert.match(said,/Not set\s+Projected 1\.03 or 1\.04, not official/);
 for(const h of ['This team’s 2027 picks','This team’s own 2027 picks, traded','Mock draft','Draft notifications','Other events'])assert.ok(await real.page.getByRole('heading',{name:h,exact:true}).count(),h);
 for(const f of ['Draft date','Round 6 Order Reveal','Draft order','Draft room'])assert.ok((await real.page.locator('.dr-facts dt').allInnerTexts()).includes(f),f);
 // what is already won, what is still to come, and what the taxi squad would leave out are three different figures
 assert.match(said,/Contracts already won\s+None: the 2027 draft hasn’t happened/);assert.match(said,/Cost of picks still to make\s+\$13,000 to \$14,000/);assert.match(said,/not counted while on the taxi squad\s+\$1,000/);assert.match(said,/Counts on the 2027 cap\s+\$12,000 to \$14,000 Projected/,'the Cap Plan’s own sum: the Round 6 pick may be on the taxi squad');
 assert.match(said,/Not tradeable\s+League rule: Round 6 picks can’t be traded/);assert.match(said,/Server check\s*Not verified/);assert.match(said,/MFL future picks, read Dec 30, 2026/);await real.close();
 const before=await open('my-picks',{state:'before',me:'0001'});assert.match(await before.page.locator('.dr-page').innerText(),/Not known yet/);assert.doesNotMatch(await before.page.locator('.dr-page').innerText(),/\b1\.\d\d to\b/);await before.close();
 const over=await open('all-picks',{state:'over'});const all=await over.page.locator('.dr-page').innerText();assert.match(all,/The playoffs are over\. The order isn’t official until MFL lists it\./);assert.deepEqual(all.replace(/An extra pick after.*/,'').match(/.*\d\.\d\d (?:to|or) \d\.\d\d.*/g),null);await over.close();
});
checked('every franchise’s picks: who had each first and who holds it, one pick’s whole record beside the board, and Round 6 never tradeable',async()=>{
 const {page,go,close}=await open('my-picks'),side=page.locator('.dr-pick-detail');await page.click('[data-fk="whose:All franchises"]');await page.locator('.dr-board').waitFor();
 assert.equal(await page.locator('.dr-board tbody tr').count(),12);assert.equal(await page.locator('.dr-board tbody td').count(),72);assert.match(await page.locator('.dr-foot').innerText(),/34 of 60 tradeable 2027 picks are held by another franchise/);
 assert.match(await side.innerText(),/Gride’s 2027 round 1 pick[\s\S]*Current franchise\s+Real Deal Creel[\s\S]*Not set · official from MFL[\s\S]*Gride → Blake Bombers[\s\S]*Pure Greatness → Real Deal Creel[\s\S]*Forfeited or owed\s+Not verified/);
 assert.equal(await side.getByRole('link',{name:'Trade this pick'}).getAttribute('href'),'#/market/trade-war-room');
 await page.locator('[data-fk="pick:00066"]').click();assert.match(await side.innerText(),/The Long Haulers’s 2027 round 6 pick|The Long Haulers’ 2027 round 6 pick/);assert.match(await side.innerText(),/Not tradeable/);assert.equal(await side.getByRole('link',{name:/Trade this pick|Look for a trade/}).count(),0);
 assert.ok(await page.evaluate(()=>document.activeElement?.dataset.fk==='pick:00066'),'the keyboard stays on the pick');await go('my-picks');await close();
});
checked('Results: MFL’s confirmation and the contract are separate, with who entered each pick, and a player off every roster isn’t called verified',async()=>{
 const {page,close}=await open('results'),facts=await page.locator('.dr-facts').innerText();
 assert.match(facts,/Selections confirmed by MFL\s+72 of 72[\s\S]*Entered by the commissioner\s+53 of 72[\s\S]*Contracts verified\s+71 of 72[\s\S]*Contracts needing attention\s+0\s+5\.12 Jam Miller: no longer on a UPS roster/);
 const row=async n=>(await page.locator('.dr-results tbody tr').nth(n).innerText()).replace(/\s+/g,' ');assert.equal(await page.locator('.dr-results tbody tr').count(),12);
 assert.match(await row(3),/^1\.04 Gride via Real Deal Creel Jadarian Price RB · SEA Commissioner · 7:02 PM ✓ Confirmed by MFL \$12,000 × 3 \$12,000 Gride ✓ Contract verified Eligible decide by Sept 2028/);
 await page.getByRole('button',{name:'Round 5'}).click();assert.match(await row(11),/^5\.12 .*Jam Miller.*✓ Confirmed by MFL.*Not on a UPS roster Contract: not verified/);assert.doesNotMatch(await row(11),/✓ Contract verified/);
 await page.click('[data-fk=mine]');assert.deepEqual(await page.locator('.dr-results tbody th').allInnerTexts(),['1.07','1.09','2.06','3.06','6.08']);
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-fk=export]')]);assert.match(file.suggestedFilename(),/2026-rookie-draft\.csv$/);await close();
});
checked('old addresses still open: History opens Drafts, and so does the name it had before',async()=>{const {page,close}=await open('my-picks');for(const h of ['history','past-drafts']){await page.evaluate(h=>{location.hash='#/rookie-draft/'+h;},h);await page.waitForFunction(()=>document.querySelector('.dr-sub-link[aria-current]')?.textContent==='Drafts');assert.equal(await page.locator('.dr-seasons tbody tr').count(),15,h);}await close();});
checked('mock draft: says it is one, simulates the others by NFL draft position, runs to your pick, keeps after a reload, takes back, holds Round 6 to its positions, and sends nothing',async()=>{
 const {page,close}=await open('mock-draft',{me:'0002'}),fk=k=>page.locator('[data-fk="'+k+'"]'),band=async()=>assert.match((await page.locator('.dr-mockband').innerText()).replace(/\s+/g,' '),/Mock draft Private and hypothetical · nothing is sent to MFL, Discord or the league · only you can see it Not a prediction/);
 await band();await fk('start').click();await band();
 assert.ok(await page.evaluate(()=>document.activeElement?.closest('.dr-clock')),'focus is on who is up');
 if(await fk('next').count())await fk('next').click();
 assert.equal(await page.locator('.dr-clock h2').innerText(),'Your pick');assert.match(await page.locator('.dr-tag').first().innerText(),/^Mock pick \d\.\d\d$/);
 const taken=await page.locator('.dr-slot.is-sim b').allInnerTexts();assert.deepEqual(taken,['Fernando Mendoza','David Bailey','Jeremiyah Love','Carnell Tate','Arvell Reese','Mansoor Delane','Sonny Styles','Jordyn Tyson','Caleb Downs','Ty Simpson','Rueben Bain Jr.','Kenyon Sadiq'].slice(0,taken.length),'the order the NFL took them');
 assert.deepEqual([await runAxe(page,tools.axeSource,'main'),await faults(page)],[[],[]]);
 const first=page.locator('.dr-pool button.pri').first(),name=(await first.getAttribute('aria-label')).replace('Pick ','');await first.click();
 assert.ok((await page.locator('.dr-mypicks').innerText()).includes(name));assert.equal(await page.locator('.dr-slot.is-now').count(),1);
 assert.match((await page.locator('.dr-lines').allInnerTexts()).join(' '),/Contracts won so far\s+\$[\d,]+[\s\S]*Picks still to come\s+\$[\d,]+[\s\S]*Counted if Rounds 2 to 6 go on the taxi squad\s+\$[\d,]+/);
 const made=await page.locator('.dr-slot.is-made').count();await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.equal(await page.locator('.dr-slot.is-made').count(),made,'kept in this browser');
 await fk('undo').click();assert.equal(await page.locator('.dr-slot.is-made').count(),made-1);
 for(let i=0;i<20&&await page.locator('.dr-clock .dr-acts button').count()>1&&!/^Mock pick 6/.test(await page.locator('.dr-tag').first().innerText());i++)await (await fk('next').count()?fk('next'):fk('forme')).click();
 if(/pick 6/.test(await page.locator('.dr-tag').first().innerText())){assert.match(await page.locator('.dr-clock').innerText(),/DL, LB, DB, PK, PN only/);await page.locator('.dr-page').getByRole('button',{name:'WR',exact:true}).click();assert.equal(await page.locator('.dr-pool [data-fk^="pick:"]').count(),0,'no WR can be picked in Round 6');assert.match(await page.locator('.dr-pool').innerText(),/Restricted/);}else assert.fail('never reached Round 6');
 for(let i=0;i<10&&await page.locator('.dr-slot.is-now').count();i++)await (await fk('next').count()?fk('next'):fk('forme')).click();
 assert.equal(await page.locator('.dr-slot.is-made').count(),72);assert.equal(await page.locator('.dr-clock h2').innerText(),'The mock draft is over');assert.deepEqual([await runAxe(page,tools.axeSource,'main'),await faults(page)],[[],[]]);
 await fk('save').click();await page.getByRole('button',{name:'Save',exact:true}).click();await fk('over').click();assert.match(await page.locator('.dr-page').innerText(),/Past mocks \(1\)/);await close();
});
checked('my own list and board: bring a list, rank, undo, queue, note, keep after a reload; the real class is never changed by it',async()=>{
 const {page,go,close}=await open('my-board'),fk=k=>page.locator('[data-fk="'+k+'"]'),dialog=page.locator('dialog,[role=dialog]');
 await fk('import').click();await page.getByRole('button',{name:'Use this list'}).click();assert.match(await dialog.innerText(),/There are no players to use yet/);
 await page.fill('#dl-text','name,position,note\nTest One,WR,first\nTest Two,LB,\n,QB,\n');assert.match(await dialog.innerText(),/2 players ready[\s\S]*Row 4: no name/);await page.getByRole('button',{name:'Use this list'}).click();
 assert.match(await page.locator('.dr-lede').innerText(),/Your own list for 2027/);
 const names=()=>page.locator('.dr-prospects .fo-player').allInnerTexts(),original=()=>page.locator('.dp-board td[data-column=was] .dr-val').allInnerTexts();assert.deepEqual(await names(),['Test One','Test Two']);
 await fk('edit').click();await page.getByRole('button',{name:'Move Test Two up'}).click();assert.deepEqual(await names(),['Test Two','Test One']);assert.deepEqual(await original(),['2','1'],'the original ranking is kept');await fk('undo').click();assert.deepEqual(await names(),['Test One','Test Two']);
 await page.getByRole('button',{name:'Queue Test Two'}).click();await fk('edit').click();
 await page.locator('.dp-board').getByRole('link',{name:'Test One',exact:true}).click();await page.locator('#dp-name').waitFor();assert.match(await page.locator('.dp-profile').innerText(),/“first”/);
 await fk('dp-edit').click();assert.equal(await page.inputValue('#pc-note'),'first');await page.fill('#pc-tier','2');await page.fill('#pc-rank','2');await page.getByRole('button',{name:'Save',exact:true}).click();assert.match(await page.locator('.dp-profile').innerText(),/My rank\s+2 · private[\s\S]*Tier 2 · “first”[\s\S]*Original rank 1/);
 await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await go('my-board');assert.deepEqual(await names(),['Test Two','Test One']);assert.match(await page.locator('.dp-queue').innerText(),/Test Two/);assert.doesNotMatch(await page.locator('.dp-queue').innerText(),/Test One/);
 // the file that comes back out has both rankings
 const [file]=await Promise.all([page.waitForEvent('download'),fk('export').click()]),rows=(await import('node:fs')).readFileSync(await file.path(),'utf8').trim().split(/\r?\n/).map(r=>r.split(','));const at=rows[0].map(x=>x.replace(/"/g,'')).indexOf('original_rank');assert.ok(at>0);assert.deepEqual(rows.slice(1).map(r=>[r[0],r[at]].map(x=>x.replace(/"/g,''))),[['Test Two','2'],['Test One','1']]);
 await go('prospects');await fk('remove-list').click();assert.match(await page.locator('.dr-stamp').innerText(),/Prospect file: May 11, 2026/);assert.deepEqual([(await names())[0],await page.locator('.dr-lede').count()],['Fernando Mendoza',0]);
 await page.selectOption('#dr-list','sample');assert.match(await page.locator('.dr-practice').innerText(),/Nobody here is real/i);assert.ok((await names()).every(n=>n.startsWith('Sample Prospect')));await close();
});
checked('Prospects: the NFL draft position is a fact beside a private rank, the six draft statuses are used and explained, and no outside ranking is shown',async()=>{
 const {page,close}=await open('prospects'),fk=k=>page.locator('[data-fk="'+k+'"]'),said=await page.locator('main').innerText();
 const heads=await page.locator('.dp-list thead th').allInnerTexts();assert.deepEqual(heads.slice(0,7).map(t=>t.replace(/\s+/g,' ')),['My rank private','Prospect','Pos','NFL team','NFL draft position a fact','College','Draft status']);
 for(const w of ['Available can be selected now','Selected confirmed by MFL','Selection pending a submission is waiting for MFL','On a UPS roster already on a franchise','Restricted not allowed for this pick','Not verified MFL record incomplete'])assert.ok(said.replace(/\s+/g,' ').includes(w),w);
 assert.match(said,/External rankings: hidden until their sources are cleared/);assert.doesNotMatch(said,/\bADP\b|average draft|consensus|best available/i);
 const made=readPinnedProjection(APP).draft.history.filter(p=>p.year===2026),love=made.find(p=>p.playerName==='Love, Jeremiyah')??made.find(p=>p.round===1&&p.slot===1);assert.match(await page.locator('.dp-list tbody tr',{hasText:'Jeremiyah Love'}).innerText(),new RegExp('Selected · '+love.round+'\\.0'+love.slot));
 await page.selectOption('#dp-show','open');const left=await page.locator('.dp-list tbody td[data-column=status]').allInnerTexts();assert.ok(left.length>10&&left.every(t=>/Available/.test(t)&&!/Selected/.test(t)));
 // a rank given here is on My board, last; a taken player offers neither
 const id=(await page.locator('[data-fk^="rank:"]').first().getAttribute('data-fk')).slice(5);await fk('rank:'+id).click();await page.selectOption('#dp-show','board');assert.equal(await page.locator('.dp-list tbody tr').count(),1);await page.selectOption('#dp-show','all');assert.equal(await page.locator('.dp-list tr.is-gone [data-fk^="rank:"]').count(),0);await close();
});
checked('Prospect profile: the approved six blocks, honest about what has no source, with the shared player sections and Compare',async()=>{
 const {page,close}=await open('prospects/17502'),said=(await page.locator('.dp-profile').innerText());
 assert.deepEqual(await page.locator('.dp-block h3').allInnerTexts(),['Draft status','College production','Combine and pro day','Injury','Drafted at 1.09','My notes','Comparisons']);
 assert.match(said,/NFL draft 2026: round 1, pick 30 · Indiana/);assert.match(said,/Final college season by position: Not available/);assert.match(said,/40-yard, vertical, broad, 3-cone: Not available/);assert.match(said,/Round 6\s+Restricted\s+offense/);assert.match(said,/\$7,000 a year, 2026–2028/);assert.match(said,/2029 at \$12,000 · decide by the September 2028 contract deadline/);
 assert.deepEqual(await page.locator('.dp-tabs [role=tab]').allInnerTexts(),['Prospect','Performance','Game log','Contract','Schedule','History']);
 for(const t of ['performance','game-log','contract','schedule','history']){await page.click('#dp-t-'+t);assert.ok((await page.locator('#dp-panel').innerText()).trim().length>10,t);assert.ok(page.url().endsWith('/17502/'+t));}
 await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.equal(await page.locator('#dp-t-history').getAttribute('aria-selected'),'true','the section is part of the address');
 await page.click('[data-fk="dp-compare"]');await page.waitForFunction(()=>location.hash.startsWith('#/players/compare'));assert.match(await page.locator('main').innerText(),/Omar Cooper Jr\./);await close();
});
checked('[privacy] My board and a prospect’s notes: another team’s private work is never shown, copied or changed',async()=>{
 const {page,close}=await open('my-board',{me:'0001'});
 await page.addInitScript(()=>{localStorage.setItem('ups2.f0.draftboard.0008.2026',JSON.stringify({v:1,order:['17502'],queue:['17502'],info:{'17502':{t:3,n:'Hands after the catch'}}}));});
 const kept=()=>page.evaluate(()=>localStorage.getItem('ups2.f0.draftboard.0008.2026'));
 for(const p of ['my-board','prospects','prospects/17502']){await page.goto(page.url().split('#')[0]+'#/rookie-draft/'+p);await page.reload();await page.waitForFunction(()=>window.__upsReady===true);const was=await kept();assert.doesNotMatch(await page.locator('main').innerHTML(),/Hands after the catch|Tier 3/,p);assert.equal(await kept(),was,p);}
 await close();
});
checked('Round 6: not drawn, no date made up, and the reveal can be rehearsed from 6.12 to 6.01 without giving a spot away',async()=>{
 for(const width of [1440,1024,375,320]){
  const {page,go,close}=await open('round-6-order',{width});assert.match(await page.locator('.dr-facts').innerText(),/Not drawn yet[\s\S]*No date is set/);await page.getByRole('button',{name:'Rehearse the reveal'}).click();const stage=page.locator('.rv-stage'),said=()=>stage.innerText();
  assert.match(await said(),/Rehearsal[\s\S]*A pretend draw\. It isn’t the 2027 order, and nothing is recorded or published\./);const left=()=>page.locator('.rv-left li').allInnerTexts();assert.equal((await left()).length,12);
  for(let pick=12;pick>=1;pick--){const label='6.'+String(pick).padStart(2,'0'),before=await left();assert.match(await page.locator('.rv-spots .is-next').innerText(),RegExp('^'+label.replace('.','\\.')+'\\s+Revealing…$'));assert.equal(await page.locator('.rv-spots .is-later').filter({hasNotText:'To come'}).count(),0);
   await stage.getByRole('button',{name:'Reveal '+label,exact:true}).click();const name=(await page.locator('.rv-spots .is-new > span:last-child').innerText()).trim(),after=await left();assert.ok(before.includes(name));assert.deepEqual(after,before.filter(t=>t!==name),'one team is placed and the others keep their order');}
  await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));assert.match(await said(),/All 12 revealed/);assert.equal(new Set(await page.locator('.rv-spots li > span:last-child').allInnerTexts()).size,12);assert.deepEqual(await faults(page),[],String(width));if(width!==1024)assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],String(width));
  await page.click('[data-fk=rv-again]');await page.click('[data-fk=rv-next]');assert.deepEqual(await faults(page),[],String(width));assert.equal(await page.locator('.rv-spots .is-shown').count(),1);await page.click('[data-fk=rv-rest]');assert.equal(await page.locator('.rv-spots .is-shown').count(),12);
  await page.click('[data-fk=rv-close]');assert.equal(await stage.count(),0);assert.match(await page.locator('.dr-facts').innerText(),/Not drawn yet/);assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'draw');await close();}
});
checked('past drafts: every 2018 pick shows that season’s team name and says when its owner has left or has another name now; unfinished seasons say so',async()=>{
 const {page,go,close}=await open('drafts'),book=readDraftBook(APP),season=page.locator('#draft-history-year');
 await season.selectOption('2025');assert.match(await page.locator('.dr-page').innerText(),/Not finished yet/);
 await season.selectOption('2018');const rows=await page.locator('.dr-page table.dt').first().locator('tbody tr').allInnerTexts(),made=book.picks.filter(p=>p.year===2018);assert.equal(rows.length,made.length);
 let gone=0;for(const p of made){const row=rows.find(r=>r.trimStart().startsWith(p.round+'.'+String(p.slot).padStart(2,'0'))),was=book.teams[2018][p.franchiseId][0];assert.ok(row.includes(was),p.round+'.'+p.slot+' '+was);
  assert.equal(/owner no longer in UPS/.test(row),p.owner[0]==='x',p.round+'.'+p.slot);if(p.owner[0]==='x')gone++;else if(book.teams[2026][p.owner][0]!==was)assert.ok(row.includes('now '+book.teams[2026][p.owner][0]),p.round+'.'+p.slot);}
 assert.ok(gone>0);await go('pick-trades');assert.match(await page.locator('.dr-trades').innerText(),/Pick 1\.04/);await close();
});
checked('who earned a pick shows under that season’s name, a gap in the trades is said, and a trade shows the owner on that day',async()=>{
 const {page,go,close}=await open('drafts',{me:'0006'}),season=page.locator('#draft-history-year'),row=async label=>(await page.locator('.dr-page table.dt').first().locator('tbody tr').allInnerTexts()).find(r=>r.trimStart().startsWith(label));
 await season.selectOption('2025');assert.match(await row('1.06'),/The Main Event Mafia/);
 await season.selectOption('2019');assert.match(await row('1.05'),/how it moved isn’t recorded/);assert.doesNotMatch(await row('1.01'),/isn’t recorded/);
 await season.selectOption('2018');assert.match(await row('4.05'),/Crystal Blue Persuasion/,'4.05 was the 2017 season’s 0002 pick');assert.match(await page.locator('.dr-page').innerText(),/Round 4 has 11 picks on record/);
 await go('pick-trades');await page.getByRole('button',{name:'All year'}).click();await page.selectOption('#pt-year','2025');await page.selectOption('#pt-owner','0006');
 const more=page.getByRole('button',{name:'Show more'});while(await more.count())await more.click();
 const said=await page.locator('.dr-trades > li').allInnerTexts(),autumn=said.filter(t=>/(Sep|Oct|Nov)\w* \d+, 2024/.test(t));assert.ok(autumn.length>0);assert.ok(autumn.every(t=>t.includes('The Long Haulers')&&!/^The Main Event Mafia$/m.test(t)));
 await page.selectOption('#pt-owner','all');await page.selectOption('#pt-year','2017');while(await more.count())await more.click();assert.match(await page.locator('.dr-trades').innerText(),/There Can Be Only One or Gride/);await close();
});
checked('Front Office’s old Draft Picks address opens My picks: 2028 picks with their cost, and none can be traded yet',async()=>{
 const {page,close}=await open('prospects');await page.evaluate(()=>{location.hash='#/front-office/draft-picks';});await page.waitForFunction(()=>location.hash==='#/rookie-draft/my-picks');await page.getByText(/2028 picks can’t be traded until the 2027 season opens/).waitFor();const said=await page.locator('main').innerText();
 assert.match(said,/own pick in all 6 rounds/);assert.match(said,/Round 1 will cost \$5,000 to \$15,000 a season, Round 2 \$5,000/);await close();
});
// ---------- the Draft Room, against the approved board ----------
const names=Object.fromEntries(SIM_FRANCHISES.map(f=>[f.id,f.name]));
const nextUntil=async(page,re)=>{for(let i=0;i<120&&!re.test(await page.locator('.dm-band').innerText());i++)await page.click('[data-fk="replay-next"]');assert.match(await page.locator('.dm-band').innerText(),re);};
const shows=(page,fk)=>page.locator('[data-fk="'+fk+'"]').isVisible();
checked('mock draft: no word is broken in the middle in the board, at 1024 and 1334',async()=>{
 for(const width of [1024,1334]){const {page,close}=await open('mock-draft',{width});await page.click('[data-fk=start]');await page.evaluate(()=>document.fonts.ready);await page.selectOption('#mk-rounds','all');
  const broken=await page.evaluate(()=>{const out=[];for(const e of document.querySelectorAll('.dr-rounds .dr-slot')){const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);for(let n;n=w.nextNode();)for(const m of n.data.matchAll(/\S+/g)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);if(new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size>1&&!m[0].includes('-'))out.push(m[0]);}}return out;});
  assert.deepEqual(broken,[],String(width));await close();}
});
checked('Draft Room: rounds run down and picks across, all six in view, the pick on the clock in lime, and the switch works at every size',async()=>{
 for(const [width,first] of [[1440,'grid'],[1280,'grid'],[1024,'round'],[768,'round'],[375,'round'],[320,'round']]){
  const {page,close}=await open('draft-room',{width}),at='at '+width+': ',phone=width<700;await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);
  if(phone)await page.click('[data-fk="lr-dview:board"]');
  // board f19: twelve across needs 1024 px, so a smaller screen has the other two layouts only
  for(const l of ['round','team'])assert.ok(await shows(page,'lr-layout:'+l),at+l+' is offered');assert.equal(await page.locator('[data-fk="lr-layout:grid"]').count(),width>=1024?1:0,at+'grid');
  assert.equal(await page.locator('[data-fk="lr-layout:'+first+'"]').getAttribute('aria-pressed'),'true',at+'opens '+first);
  if(width>=1024){await page.click('[data-fk="lr-layout:grid"]');
  const g=await page.evaluate(()=>{const rows=[...document.querySelectorAll('.dm-grid tbody tr')],now=document.querySelector('.dm-grid .is-now'),box=n=>n.getBoundingClientRect(),lime=document.createElement('i');lime.style.background='var(--ups-color-accent-brand)';document.body.append(lime);const want=getComputedStyle(lime).backgroundColor;lime.remove();
   return {heads:rows.map(r=>r.querySelector('th').firstChild.data),labels:rows.map(r=>[...r.querySelectorAll('td')].map(c=>c.querySelector('.dm-no').textContent)),across:rows.every(r=>{const c=[...r.querySelectorAll('td')].map(box);return c.every((b,i)=>!i||b.left>c[i-1].left&&Math.abs(b.top-c[0].top)<1);}),down:rows.every((r,i)=>!i||box(r).top>box(rows[i-1]).top),tall:box(document.querySelector('.dm-grid')).height,now:now.innerText,lime:getComputedStyle(now).backgroundColor===want,mine:[...document.querySelectorAll('.dm-grid .is-mine .dm-no')].map(n=>n.textContent)};});
  assert.deepEqual(g.heads,['Round 1','Round 2','Round 3','Round 4','Round 5','Round 6'],at);assert.deepEqual(g.labels,[1,2,3,4,5,6].map(r=>Array.from({length:12},(_,i)=>r+'.'+String(i+1).padStart(2,'0'))),at);
  assert.ok(g.across&&g.down&&g.lime,at+JSON.stringify(g));assert.match(g.now,/1\.09[\s\S]*On the clock[\s\S]*Real Deal Creel/);assert.deepEqual(g.mine,['1.07','1.09','2.09','3.09','3.12','6.08'],at);if(width>=1200)assert.ok(g.tall<440,at+'all six rounds fit on a screen, '+g.tall);
  // “via” is the team the league recorded as earning the pick, not whoever held it that morning; a drawn Round 6 pick has none
  const via=new Map(await page.locator('.dm-grid td').evaluateAll(l=>l.map(c=>[c.querySelector('.dm-no').textContent,c.querySelector('.dm-via')?.textContent??null])));let shown=0;
  for(const p of readDraftBook(APP).picks.filter(p=>p.year===2026)){const at_=p.round+'.'+String(p.slot).padStart(2,'0'),cell=await page.locator('.dm-grid td',{has:page.locator('.dm-no',{hasText:at_})}).locator('.dm-who,.dm-team').innerText(),first=p.earnedBy&&names[p.earnedBy];
   assert.equal(via.get(at_),first&&!cell.endsWith(first)?'via '+first:null,at+at_);if(via.get(at_))shown++;}
  assert.ok(shown>30,at+shown+' traded picks say where they came from');assert.equal(via.get('1.07'),'via Blake Bombers');
  if(width===1440){await page.setViewportSize({width:900,height:900});await page.locator('.dm-rounds').waitFor();assert.equal(await page.locator('.dm-grid').count(),0,'a grid already open gives way when the window gets small');await page.setViewportSize({width,height:900});await page.locator('.dm-grid').waitFor();}}
  await page.click('[data-fk="lr-layout:round"]');assert.equal(await page.locator('.dm-rounds section').count(),width>=900?2:1,at);assert.match(await page.locator('.dm-rounds section').first().innerText(),/8 of 12 made/);assert.equal(await page.locator('.dm-lines .is-now').count(),1);
  await page.click('[data-fk="lr-layout:team"]');assert.equal(await page.locator('.dm-card').count(),12,at);assert.match(await page.locator('.dm-card.is-now').innerText(),/Real Deal Creel[\s\S]*On the clock/);await page.click('[data-fk="card:0008"]');assert.equal(await page.locator('.dm-card.is-now ul li').count(),6);
  await close();
 }
});
checked('Draft Room: who is on the clock stays in view, on a first look and while scrolling, and there is never a countdown',async()=>{
 for(const [width,height] of [[1440,900],[1024,768],[768,1024],[375,667],[320,568]]){
  const {page,close}=await open('draft-room',{width});await page.setViewportSize({width,height});await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);await page.evaluate(()=>scrollTo(0,0));
  const see=()=>page.evaluate(()=>{const b=document.querySelector('.dm-big').getBoundingClientRect(),e=document.querySelector('.dm-time .dm-elapsed').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&e.top>=0&&e.bottom<=innerHeight;});
  assert.ok(await see(),width+': on the first screen');await page.evaluate(()=>scrollTo(0,Math.min(1400,document.querySelector('.dm-room').getBoundingClientRect().bottom+scrollY-innerHeight)));await page.waitForTimeout(60);assert.ok(await page.evaluate(()=>scrollY>200),width+': scrolled');assert.ok(await see(),width+': after scrolling');
  const band=await page.locator('.dm-band').innerText();assert.match(band,/1\.10 Blake Bombers/);assert.match(band,/1\.09 · 2\.09 · 3\.09 · 3\.12 · 6\.08/);assert.doesNotMatch(band,/remaining|time left/i);if(width>=700)assert.match(band,/Draft clock: proposed, not enforced/);
  await close();
 }
});
checked('Draft Room: the players, the private rank, sorting and the queue are on the same screen, and nothing private is on the board',async()=>{
 const {page,close}=await open('draft-room',{width:1280});
 await page.evaluate(()=>localStorage.setItem('ups2.f0.draftboard.0008.2026',JSON.stringify({v:1,order:['17499','17502','17557'],queue:['17502','17499'],info:{'17499':{n:'Hands after the catch'}}})));await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await signInAsShown(page);await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);
 const heads=await page.locator('.dm-players thead th').allInnerTexts();for(const w of ['My rank','Prospect','Pos','NFL','NFL draft position','Draft status'])assert.ok(heads.some(t=>t.startsWith(w)),w);
 const first=()=>page.locator('.dm-players tbody tr').first().innerText();assert.match(await first(),/David Bailey[\s\S]*Round 1, pick 2[\s\S]*Available/);
 await page.selectOption('#lr-sort','mine');assert.match(await first(),/^1\s[\s\S]*Omar Cooper Jr\./);await page.selectOption('#lr-sort','nfl');
 await page.click('[data-fk="lr-pos:kick"]');assert.deepEqual([...new Set(await page.locator('.dm-players tbody td[data-column=pos]').allInnerTexts())].sort(),['PK','PN']);await page.click('[data-fk="lr-pos:all"]');
 await page.click('[data-fk="lr-only:all"]');await page.fill('#lr-search','Makai Lemon');assert.match(await first(),/Hands after the catch[\s\S]*Selected[\s\S]*1\.06 Hawks/);assert.equal(await page.locator('[data-fk="pick:17499"]').isDisabled(),true);await page.fill('#lr-search','');
 const rail=await page.locator('.dm-rail').innerText();assert.match(rail,/My queue private[\s\S]*Omar Cooper Jr\. WR[\s\S]*my rank 1 · NFL draft round 1, pick 30/);assert.match(rail,/Just picked[\s\S]*1\.08[\s\S]*Kenyon Sadiq TE\s+CBP · .*entered by the commissioner/);
 for(const l of ['grid','round','team']){await page.click('[data-fk="lr-layout:'+l+'"]');assert.doesNotMatch(await page.locator('.dm-boardpart').innerHTML()+await page.locator('.dm-band').innerHTML(),/my rank|Hands after|queue/i,l);}
 await page.evaluate(()=>localStorage.setItem('ups2.f0.viewingAs','"0001"'));await page.addInitScript(()=>localStorage.setItem('ups2.f0.viewingAs','"0001"'));await page.reload();await page.waitForFunction(()=>window.__upsReady===true);await signInAsShown(page);await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel(?! · you)/);
 assert.doesNotMatch(await page.locator('.dm-room').innerHTML(),/Hands after|my rank \d/);assert.ok(await page.locator('.dm-select').evaluateAll(l=>l.length>0&&l.every(b=>b.disabled)),'Select is off for a team that isn’t on the clock');
 // Nobody signed in, looking at the team on the clock: the public board, at every width, with nothing of its owner's and no way to pick for it
 await page.evaluate(async()=>{(await import('/js/core/whose.js')).setWhose(()=>'');(await import('/js/core/app_state.js')).setFranchise('0008');});await page.locator('.lr-public').waitFor();
 for(const width of [1280,375,320]){await page.setViewportSize({width,height:900});await page.waitForTimeout(150);const text=await page.locator('.dm-room').innerText();assert.match(text,/This is the public draft board/);assert.doesNotMatch(text.replace(/This is the public draft board[^\n]*/,''),/\byour?\b|\bmy\b|practice/i,String(width));
  assert.equal(await page.locator('.dm-select,.research-star,.lr-queue,.dm-foot,#lr-practice').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,String(width));assert.deepEqual(await runAxe(page,tools.axeSource),[]);}
 await close();
});
checked('Draft Room: the last look before a pick shows five checks and the rookie contract, keeps the choice, and sends nothing',async()=>{
 for(const width of [1280,375]){
  const {page,close}=await open('draft-room',{width});await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);await page.fill('#lr-search','Omar Cooper');await page.click('[data-fk="pick:17502"]');const box=page.locator('[role=dialog]').last(),said=await box.innerText();
  assert.match(said,width<700?/Omar Cooper Jr\. at 1\.09/:/Select Omar Cooper Jr\. with pick 1\.09/);
  if(width<700){const at=await box.boundingBox(),strip=await page.locator('.utier').boundingBox();if(process.env.UPS_REVIEW_SHOT)await page.screenshot({path:process.env.UPS_REVIEW_SHOT});assert.deepEqual([at.x,at.width,at.y],[0,width,Math.ceil(Math.max(0,strip.y+strip.height))],'the review fills the phone below what shows of the test strip and opens at its top');assert.match(said,/^On the clock\s+Elapsed\s+1\.09 Real Deal Creel · you/);for(const n of ['Submit pick 1.09','Back to Available']){const b=await box.getByRole('button',{name:n}).boundingBox();assert.ok(b.y+b.height<=page.viewportSize().height&&b.y>0,n+' is in reach');}}
  assert.match(said,/WR · NYJ · Indiana · NFL draft position: round 1, pick 30/,'the prospect line, at '+width);
  for(const w of ['Player eligibility','Pick ownership now','Round restriction','Previously confirmed selections','Duplicate submission'])assert.ok(said.includes(w),w);
  assert.match(said,/3 years · \$7,000 each · \$21,000 total/);assert.match(said,/2026 \$7,000 · 2027 \$7,000 · 2028 \$7,000/);assert.match(said,/Eligible · 2029 \$12,000 · decide by the September 2028 contract deadline/);assert.match(said,/Not eligible \(Round 1\)/);assert.match(said,/cap room after\s+Not available/);assert.match(said,/Not sent yet/);
  assert.deepEqual(await runAxe(page,tools.axeSource,'[role=dialog]'),[]);
  await box.getByRole('button',{name:width<700?'Back to Available':'Cancel'}).click();assert.match(await page.locator('.dm-wait').innerText(),/Not sent yet\s+Omar Cooper Jr\. at 1\.09/);
  await page.click('[data-fk="unsent"]');await box.getByRole('button',{name:'Submit pick'}).click();await page.waitForFunction(()=>/Nothing was sent|switched off/i.test([...document.querySelectorAll('[role=dialog]')].at(-1)?.innerText??''));await page.keyboard.press('Escape');
  await close();
 }
});
/** The Grid, which 1024 offers but doesn't open first. */
const wholeGrid=async page=>{await page.getByRole('button',{name:'Grid',exact:true}).click();assert.equal(await page.locator('.dm-grid td').count(),72);};
// Words are measured by their own letters, so a word that runs over its neighbor is found even when its box doesn't.
const outOfCell=page=>page.evaluate(()=>[...document.querySelectorAll('.dm-grid td')].filter(c=>{const b=c.getBoundingClientRect(),over=r=>r.width>0&&(r.right>b.right+1||r.left<b.left-1||r.bottom>b.bottom+1);
 if([...c.querySelectorAll('*')].some(n=>over(n.getBoundingClientRect())))return true;const walk=document.createTreeWalker(c,NodeFilter.SHOW_TEXT);for(let n;n=walk.nextNode();){const r=document.createRange();r.selectNodeContents(n);if([...r.getClientRects()].some(over))return true;}return false;}).map(c=>c.innerText));
checked('Draft Room: nothing in a grid cell runs past the cell, with every pick made, at 1024, 1334 and 1440',async()=>{
 const {page,close}=await open('draft-room');await page.selectOption('#lr-day',{label:'The end'});await page.waitForFunction(()=>/72 of 72/.test(document.querySelector('.dm-legend')?.innerText??''));
 for(const width of [1024,1334,1440]){await page.setViewportSize({width,height:900});await wholeGrid(page);assert.deepEqual(await outOfCell(page),[],String(width));}
 await page.setViewportSize({width:1440,height:900});await close();
});
checked('Draft Room: the Selection pending tag stays in its cell at 1334 dark, with the site’s font loaded and without it',async()=>{
 for(const font of [true,false]){
  const {page,close}=await open('draft-room',{width:1334,theme:'dark',font});
  await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);await page.check('#lr-practice');await page.selectOption('#lr-answer','silent');await page.fill('#lr-search','Omar Cooper');await page.click('[data-fk="pick:17502"]');
  await page.locator('[role=dialog]').last().getByRole('button',{name:/^Submit practice pick/}).click();await page.locator('.dm-grid td.is-pending').waitFor();await page.keyboard.press('Escape');await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>[...document.fonts].some(f=>f.status==='loaded')),font,'the font is '+(font?'loaded':'missing'));assert.match(await page.locator('.dm-grid td.is-pending').innerText(),/1\.09[\s\S]*Selection pending[\s\S]*Practice/);
  assert.deepEqual(await outOfCell(page),[],font?'with the font':'without the font');await close();
 }
});
checked('Draft Room: a pick MFL hasn’t confirmed holds the whole page at that pick: no answer, a late yes, a no, and MFL going on by itself',async()=>{
 for(const width of [1440,375]){
  const {page,close}=await open('draft-room',{width}),phone=width<700,text=sel=>page.locator(sel).first().innerText(),box=page.locator('[role=dialog]').last();
  const see=async()=>{const views=phone?['players','list','board']:[null],o={};for(const v of views){if(v)await page.click('[data-fk="lr-dview:'+v+'"]');if(v!=='players'&&v!=='list'){o.made=(await text('.dm-legend')).match(/\d+ of 72 picks made/)[0];o.cell=await page.locator('.is-pending,.is-now').first().innerText();o.mine=await text('.dm-mypicks');}if(!v||v==='players')o.count=await text('.dm-head [role=status]');}if(phone)await page.click('[data-fk="lr-dview:players"]');o.band=await text('.dm-band');return o;};
  const send=async how=>{if(phone&&!await page.locator('#lr-answer').isVisible())await page.click('[data-fk="lr-settings"]');await page.selectOption('#lr-answer',how);await page.fill('#lr-search','Omar Cooper');await page.click('[data-fk="pick:17502"]');await box.getByRole('button',{name:/^Submit practice pick/}).click();await page.waitForFunction(()=>!/Sending/.test([...document.querySelectorAll('[role=dialog]')].at(-1)?.innerText??'Sending'));const said=await box.innerText();await page.keyboard.press('Escape');await page.fill('#lr-search','');return said;};
  const settled=async re=>page.waitForFunction(([a,b])=>RegExp(a,b).test(document.querySelector('.lr-notices').innerText),[re.source,re.flags]);
  await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);if(phone)await page.click('[data-fk="lr-settings"]');await page.check('#lr-practice');const before=await see(),total=t=>t.mine.match(/so far: (\$[\d,]+) a year/)[1];
  // a no from MFL: still this team's pick, and the page says it was refused and why, not that it wasn't sent
  const no=await send('refused');assert.match(no,/Practice: MFL refused it[\s\S]*MFL didn’t accept it/);assert.doesNotMatch(no,/not changed/i);let wait=await text('.dm-wait');assert.match(wait,/MFL refused it\s+MFL didn’t accept it\.[\s\S]*Omar Cooper Jr\. at 1\.09[\s\S]*Review again/);assert.doesNotMatch(wait,/not sent yet/i);assert.match(await text('.dm-band'),/On the clock\s+1\.09/);
  // MFL took it but never answered: nothing on the page counts it
  assert.match(await send('silent'),/not confirmed/i);const held=await see();
  assert.match(held.cell,/Selection pending/);
  if(!phone)for(const w of [1024,1334,1440]){await page.setViewportSize({width:w,height:900});await wholeGrid(page);assert.deepEqual(await outOfCell(page),[],'nothing runs past its cell at '+w);}
  await page.setViewportSize({width,height:900});assert.match(held.band,/Selection pending\s+1\.09\s+Real Deal Creel · you/);assert.match(held.band,/1\.10 Blake Bombers/);assert.match(held.band,/1\.09 · 2\.09 · 3\.09 · 3\.12 · 6\.08/);
  assert.equal(held.made,before.made);assert.equal(held.count,before.count);assert.equal(total(held),total(before),'his salary isn’t in the total yet');assert.match(held.mine,/1\.09\s+Selection pending/);
  assert.match(held.mine,/Picks still to come: \$[\d,]+ a year/,'what is won and what is still to come are apart');
  assert.match(await page.locator('.lr-prospects').getByText(/Your selection at 1\.09/).first().innerText(),/Your selection at 1\.09/);assert.ok(await page.locator('.dm-select').evaluateAll(l=>l.every(b=>b.disabled)),'no second pick while the first has no answer');
  // the late yes
  await page.locator('[data-fk^="check:"]').click();await settled(/1\.09: confirmed/i);const after=await see();assert.match(after.band,/On the clock\s+1\.10\s+Blake Bombers/);assert.doesNotMatch(after.band,/1\.09 · 2\.09/);assert.notEqual(total(after),total(before));assert.equal(await page.locator('.lr-waiting').count(),0);
  // MFL goes on by itself: once its list shows a later pick, the pick stands without anyone pressing Check
  await page.click('[data-fk="lr-clear"]');await send('silent');assert.match(await text('.dm-band'),/Selection pending\s+1\.09/);for(let i=0;i<12&&!/1\.11/.test(await text('.dm-band .dm-big'));i++)await page.click('[data-fk="replay-next"]');
  await settled(/1\.09: confirmed/i);const on=await see();assert.match(on.band,/On the clock\s+1\.11/);assert.match(on.made,/^10 of 72/);assert.equal(await page.locator('.lr-waiting').count(),0);
  // it never arrived, and MFL used the pick for someone else: the board shows MFL's list, and what was sent stays not confirmed
  await page.click('[data-fk="lr-clear"]');await page.selectOption('#lr-day',{index:1});await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);await send('lost');assert.match(await text('.dm-band'),/Selection pending\s+1\.09/);for(let i=0;i<12&&!/1\.1\d/.test(await text('.dm-band .dm-big'));i++)await page.click('[data-fk="replay-next"]');
  assert.match(await text('.dm-wait'),/not confirmed[\s\S]*Your selection at 1\.09\. MFL’s list now shows .+ there\./);
  await close();
 }
});
checked('Draft Room: on a small phone nothing covers the button that opens a review',async()=>{
 for(const [width,height] of [[320,568],[375,667]]){
  const {page,close}=await open('draft-room',{width});await page.setViewportSize({width,height});await nextUntil(page,/^On the clock\s+1\.09\s+Real Deal Creel · you/);
  for(const v of ['players','list','board'])for(const y of [0,120,400,900]){await page.click('[data-fk="lr-dview:'+v+'"]');await page.evaluate(y=>{document.activeElement?.blur();scrollTo(0,y);},y);await page.waitForTimeout(40);
   const r=await page.evaluate(()=>{const b=document.querySelector('[data-fk="lr-make"]'),q=b.getBoundingClientRect(),n=document.querySelector('.dm-band').getBoundingClientRect(),hit=[.1,.5,.9].map(f=>document.elementFromPoint(q.left+q.width/2,q.top+q.height*f));return {inside:q.top>=0&&q.bottom<=innerHeight,clear:hit.every(e=>e===b||b.contains(e)||e?.contains(b)),band:n.bottom<=q.top};});
   assert.deepEqual(r,{inside:true,clear:true,band:true},width+' '+v+' at '+y);}
  await close();
 }
});
checked('no rookie list, or no draft record at all: every part of the site still opens, and the draft pages say Not available',async()=>{
 const without={'no rookie list':"export const DRAFT_BOOK={season:2026,through:2025,teams:{},picks:[],days:{},changes:[],players:{},trades:{through:0,rows:[],players:{}},former:{},rookies:null};",'no draft record':'export const DRAFT_BOOK=null;'},{base}=servers.real;
 const SITE=['home','front-office','game-day','players','market','auctions','statistics','league','calendar','settings','rookie-draft/prospects/17502',...PAGES.map(p=>'rookie-draft/'+p)];
 await Promise.all(Object.entries(without).map(async([name,body])=>{
  const ctx=await browser.newContext({viewport:{width:1280,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(page.url().split('#')[1]+': '+e.message));
  await page.route('**/js/data/draft_book.js',r=>r.fulfill({contentType:'text/javascript',body}));
  for(const part of SITE){await page.goto(base+'/#/'+part);await page.reload();await page.waitForFunction(()=>window.__upsReady===true,null,{timeout:15000}).catch(()=>assert.fail(name+': '+part+' never opened. '+errors.join('; ')));
   const said=await page.locator('main').innerText();assert.ok(said.trim().length>40,name+': '+part+' is empty');assert.doesNotMatch(said,/\bundefined\b|\bNaN\b|[Ss]omething went wrong/,name+': '+part);
   if(part==='rookie-draft/draft-room'){const row=await page.locator('.dm-players tbody tr').first().innerText();assert.match(row,/Not available/,name);await page.locator('.dm-players tbody .fo-player').first().click();}
   if(part==='rookie-draft/prospects')assert.match(said,/The latest rookie class: Not available/,name);}
  assert.deepEqual(errors,[],name);await ctx.close();}));
});

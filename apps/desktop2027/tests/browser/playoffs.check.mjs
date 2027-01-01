// The Playoffs tab in a real browser, with the switch-on lines applied. This season is a made-up league; past seasons are read from the league's saved
// records at test time and never written down here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTools,runAxe,THEMES} from './harness.mjs';
import {playoffsServer} from '../lib/playoffs_server.mjs';
import {league,liveWeek} from '../lib/playoffs_league.mjs';
import {readPlayoffHistory} from '../../scripts/lib/playoffs_history_snapshot.mjs';
import {APP} from '../lib/files.mjs';
const tools=loadTools(),history=readPlayoffHistory(APP),T=Date.parse;
const bits={championship:[0,1,0,0,1,0,0],hawktuah:[1,0,0,1,0,0,1]},{ids}=league();
const own=(s,change)=>{change?.(s);return {snapshot:s,history};};
const read=(week,at)=>({week,readAt:T(at)});
const copies={
 before:own(league({through:14,bits}).s,s=>{s.postseason=null;s.seeds=null;s.seedDetail=null;}),
 wide:own(league({through:14,bits}).s,s=>{s.postseason=null;s.seeds=null;s.seedDetail=null;s.rows=s.rows.map((r,i)=>({...r,allPlayWins:114-i,allPlayLosses:101+i,pointsFor:3332.7-i}));}),
 live:own(league({through:14,bits}).s,s=>{s.liveWeek={...liveWeek(ids,15,{[ids[2]]:100.4,[ids[5]]:90.2,[ids[3]]:80.1,[ids[4]]:70.3,[ids[8]]:60.5}),readAt:T('2026-12-20T20:10:00Z')};}),
 round2:own(league({through:15,bits}).s,s=>{s.resultReads=[read(15,'2026-12-22T15:00:00Z')];}),
 over:own(league({through:17,bits}).s,s=>{s.resultReads=[read(15,'2027-01-09T15:00:00Z'),read(16,'2027-01-09T15:00:00Z'),read(17,'2027-01-05T15:00:00Z')];}),
 tied:own(league({through:17,bits,scores:(week,seed,won,g)=>g==='final'?111.1:won?120+seed:90+seed}).s,s=>{s.resultReads=[15,16,17].map(w=>read(w,'2027-01-09T15:00:00Z'));}),
 nohistory:{snapshot:league({through:15,bits}).s,history:null}};
const NOW={before:'2026-12-10T15:00:00Z',wide:'2026-12-10T15:00:00Z',late:'2027-01-10T16:00:00Z',live:'2026-12-20T20:12:00Z',round2:'2026-12-23T15:00:00Z',missing:'2026-12-27T20:00:00Z',over:'2027-01-05T16:00:00Z',tied:'2027-01-10T16:00:00Z',nohistory:'2026-12-23T15:00:00Z'};
const env=playoffsServer(copies);
let browser,base;
async function open(state,{part='',width=1440,height=900,theme='light',me=ids[2]}={}){
 env.use({missing:'round2',late:'over'}[state]??state);const ctx=await browser.newContext({viewport:{width,height}}),page=await ctx.newPage(),errors=[],outside=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('request',r=>{if(!r.url().startsWith(base+'/'))outside.push(r.url());});
 await page.clock.setFixedTime(new Date(NOW[state]));
 await page.addInitScript(([theme,who])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));},[theme,me]);
 await page.goto(base+'/#/game-day/playoffs'+part);await page.waitForFunction(()=>window.__upsReady===true);await page.locator('.po').waitFor();
 return {page,close:async()=>{assert.deepEqual([errors,outside],[[],[]],state+part);await ctx.close();}};
}
const checked=(name,fn)=>test(name,{skip:!tools},fn);
test.before(async()=>{if(!tools)return;await new Promise(r=>env.server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+env.server.address().port;browser=await tools.pw.chromium.launch();});
test.after(async()=>{await browser?.close();await new Promise(r=>env.server.close(()=>r()));});
const STATES=[['before'],['live'],['round2'],['missing'],['over'],['tied'],['nohistory'],['round2','/2025'],['round2','/2010'],['round2','/2012']];
const small=page=>page.evaluate(()=>[...document.querySelectorAll('.po *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className+': '+e.textContent.slice(0,30)));

checked('every state in every theme: no accessibility finding, no sideways page scroll, no text under 12 px, no build word',async()=>{
 for(const [state,part=''] of STATES)for(const theme of THEMES)for(const width of theme==='hc'?[1280]:[1440,768,375,320]){
  const {page,close}=await open(state,{part,theme,width}),at=[state+part,theme,width].join(' '),text=await page.locator('.po').innerText();
  assert.doesNotMatch(text,/\bverified\b|\bsnapshot\b|\bundefined\b|\bNaN\b|\bnull\b|Infinity|\[object|\bodds\b|\bchances?\b|#\d{3,}/i,at);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),at+' scrolls sideways');
  assert.deepEqual(await small(page),[],at);
  assert.doesNotMatch(await page.locator('.po').innerText(),/hawktuah/,at+' the bowl is a name');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po-row,.po .dt td')].filter(e=>e.scrollHeight>e.clientHeight+1&&e.clientHeight).map(e=>e.textContent.slice(0,40))),[],at+' cuts text off');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po .dt-scroll')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText.slice(0,40))),[],at+' hides part of a table');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po-name,.po-stands b')].filter(e=>e.getClientRects().length).flatMap(e=>{const t=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),out=[];for(let n;(n=t.nextNode());)for(const m of n.data.matchAll(/(?<!\S)\S{1,14}(?!\S)/g)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);if(new Set([...r.getClientRects()].map(q=>Math.round(q.top))).size>1)out.push(m[0]);}return out;})),[],at+' breaks a word');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po-stands b')].filter(e=>e.getClientRects().length>1).map(e=>e.textContent)),[],at+' wraps a place');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po td.num,.po-step b,.po-holder small')].filter(e=>e.getClientRects().length&&/\d–\d|\$|By trade|Own pick/.test(e.textContent)).flatMap(e=>e.children.length?[...e.children]:[e]).filter(e=>{const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].filter(q=>q.width>1).map(q=>Math.round(q.bottom/6))).size>1;}).map(e=>e.textContent)),[],at+' splits a number or label');
  if(state==='before')assert.ok(await page.locator('.po-allplay thead').evaluate(e=>e.getBoundingClientRect().height>10),at+' hides the All-Play headings');
  if(width===1440||width===320)assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],at);
  await close();
 }
});
checked('every All-Play column fits a small phone with full-size records and points, whoever is looking',async()=>{
 for(const me of ids){const {page,close}=await open('wide',{width:320,me});
  assert.equal(await page.locator('.po-allplay').evaluate(e=>{const box=e.closest('.dt-scroll');return box.scrollWidth-box.clientWidth;}),0,me);await close();}
});
checked('provisional and official are different words and different borders; nothing live is called won',async()=>{
 const {page,close}=await open('over'),card=id=>page.locator('[data-game="championship-'+id+'"]');
 assert.match(await card('g1').innerText(),/Official/);assert.match(await card('final').innerText(),/Unofficial/);assert.doesNotMatch(await card('final').innerText(),/Champion\n|Official/);
 const border=l=>l.evaluate(e=>getComputedStyle(e).borderBottomStyle);assert.equal(await border(card('g2')),'solid');assert.equal(await border(card('final')),'dashed');
 assert.match(await page.locator('#po-championship').innerText(),/Unofficial winner/);assert.match(await page.locator('#po-championship').innerText(),/Week 17 is unofficial: scores read Tue Jan 5, and scoring corrections close the morning of Thu Jan 7\./);await close();
 // Later, with the same old read, it stays provisional: the clock never makes it official, and the sentence no longer says corrections are still to come.
 const late=await open('late'),said=await late.page.locator('#po-championship').innerText();assert.match(said,/Week 17 is unofficial: scores read Tue Jan 5, before scoring corrections closed Thu Jan 7\./);assert.match(said,/Unofficial winner/);await late.close();
 const live=await open('live');assert.equal(await live.page.locator('.po-won').count(),0);{const top=await live.page.locator('.gd-head').innerText();assert.match(top,/Live\s+as of Sun 3:10 PM ET/);assert.doesNotMatch(top,/final/i);}assert.match(await live.page.locator('.po-band').innerText(),/(?:Leading|Trailing) in Round 1/);
 assert.match(await live.page.locator('[data-game="hawktuah-g1"]').innerText(),/Not started/);await live.close();
});
checked('a past season puts the champion beside your season when there is room, and above it when there isn’t',async()=>{
 for(const [width,beside] of [[1440,true],[1280,true],[768,false],[375,false]]){const {page,close}=await open('round2',{part:'/2012',width});
  const [champion,yours]=await page.locator('.po-band.is-past').evaluate(e=>[...e.children].map(c=>{const r=c.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
  assert.equal(beside?yours.left>=champion.right:yours.top>=champion.bottom,true,width+' wide');await close();}
});
checked('a tied title game has no champion and names no rule the league doesn’t have',async()=>{
 const {page,close}=await open('tied');assert.match(await page.locator('[data-game="championship-final"]').innerText(),/Tied[\s\S]*no rule yet/);
 assert.equal(await page.locator('[data-game="championship-final"] .is-won').count(),0);assert.match(await page.locator('#po-payouts').innerText(),/UPS champion[\s\S]*?Tied\. The league has no rule for that yet/);await close();
});
checked('missing scores show as not available, never as zero, and no line or winner follows',async()=>{
 const {page,close}=await open('missing'),semi=page.locator('[data-game="championship-g4"]');assert.match(await semi.innerText(),/In progress[\s\S]*Not available[\s\S]*Not available/);assert.match(await page.locator('.gd-head').innerText(),/Live scores not available/);assert.equal(await semi.locator('.po-score').count(),0);
 assert.match(await page.locator('.po').innerText(),/Live scores aren’t loading\.[\s\S]*No score, lead or result is shown until the feed is back/);assert.match(await page.locator('[data-game="championship-final"]').innerText(),/Semifinal winner/);await close();
});
checked('lines join each winner’s row to the next game, and yours is the heavier one',async()=>{
 const {page,close}=await open('over'),lines=await page.evaluate(()=>{const box=document.querySelector('#po-championship .po-rounds'),B=box.getBoundingClientRect();return {all:[...box.querySelectorAll('.po-line')].map(p=>{const a=p.getPointAtLength(0),b=p.getPointAtLength(p.getTotalLength());return [a,b].map(q=>({x:q.x+B.left,y:q.y+B.top}));}),mine:box.querySelectorAll('.po-line.is-mine').length,rows:[...box.querySelectorAll('[data-team]')].map(r=>{const q=r.getBoundingClientRect();return {team:r.dataset.team,top:q.top,bottom:q.bottom,left:q.left,right:q.right};})};});
 assert.equal(lines.all.length,6);assert.ok(lines.mine>0);
 for(const [a,b] of lines.all){const from=lines.rows.find(r=>a.y>r.top&&a.y<r.bottom&&Math.abs(a.x-r.right)<8),to=lines.rows.find(r=>b.y>r.top&&b.y<r.bottom&&Math.abs(b.x-r.left)<8);assert.ok(from&&to,'a line starts or ends away from a team');assert.equal(from.team,to.team);}
 await close();
});
checked('My Stakes covers games left, places, picks, other games and money; who earned a pick and who holds it are separate',async()=>{
 const {page,close}=await open('round2'),text=await page.locator('#po-stakes').innerText();
 for(const word of ['Games left','Where it can finish','Prize money','rookie picks','Other games that matter to this team','This team earns (its own first)','This team holds (Round 1)'])assert.ok(text.includes(word),word);
 const heads=await page.locator('#po-draft th').allInnerTexts();assert.ok(heads.some(t=>t.trim()==='Earned by')&&heads.some(t=>t.trim()==='Held by'));await close();
});
checked('on a phone a game’s window keeps its title under the ribbon and its button in view, and what’s between them scrolls',async()=>{
 for(const [width,height] of [[375,812],[320,640]]){const {page,close}=await open('round2',{width,height});await page.locator('[data-game="championship-g4"]').click();const box=page.getByRole('dialog');await box.waitFor();
  const at=()=>page.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),d=r('.gd-window');return {ribbon:r('.utier').bottom,head:r('.gd-window .udlg-h').top,foot:r('.gd-window .udlg-f').bottom,left:d.left,wide:d.width};});
  const one=await at();assert.ok(one.head>=one.ribbon,JSON.stringify(one));assert.ok(one.foot<=height+1&&one.foot>height-2,JSON.stringify(one));assert.deepEqual([one.left,one.wide],[0,width]);
  await page.locator('.gd-window .udlg-b').evaluate(n=>{n.scrollTop=n.scrollHeight;});assert.deepEqual(await at(),one,'only the middle moves');assert.ok(await page.locator('.gd-window .udlg-b').evaluate(n=>n.scrollTop>0));assert.deepEqual(await runAxe(page,tools.axeSource),[]);await close();}
});
checked('a game opens its details, the keyboard can close it, and focus comes back to the game',async()=>{
 const {page,close}=await open('round2'),card=page.locator('[data-game="championship-g4"]');await card.focus();await page.keyboard.press('Enter');
 const box=page.getByRole('dialog');await box.waitFor();assert.match(await box.innerText(),/Winner goes to[\s\S]*Loser goes to[\s\S]*If it’s tied/);assert.match(await box.innerText(),/How the teams compare[\s\S]*Record rank[\s\S]*All-Play[\s\S]*Earlier meetings this season/);assert.ok(await box.locator('.gd-compare').evaluate(t=>t.getBoundingClientRect().right<=t.closest('.udlg').getBoundingClientRect().right),'the comparison fits its window');assert.deepEqual(await runAxe(page,tools.axeSource),[]);
 await page.keyboard.press('Escape');await box.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>document.activeElement.dataset.game),'championship-g4');await close();
});
checked('past seasons open from the list and the address, keep their place, and show that season’s champion',async()=>{
 const {page,close}=await open('round2');await page.locator('[data-fk="po:season"]').selectOption('2010');assert.match(page.url(),/#\/game-day\/playoffs\/2010$/);
 const first=history.seasons[0];let hero=await page.locator('.po-hero').innerText();assert.ok(/That season’s owner:/.test(hero)&&hero.includes(first.teams[first.champion.franchiseId].name));
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'po:season');
 await page.reload();await page.waitForFunction(()=>window.__upsReady===true);assert.equal(await page.locator('[data-fk="po:season"]').inputValue(),'2010');
 assert.equal(await page.locator('#po-champions tbody tr').count(),16);
 for(const s of history.seasons){await page.locator('[data-fk="po:season"]').selectOption(String(s.season));hero=await page.locator('.po-hero').innerText();assert.ok(/That season’s owner:/.test(hero)&&hero.includes(s.teams[s.champion.franchiseId].name),String(s.season));}
 await page.locator('[data-fk="po:season"]').selectOption('2026');assert.match(page.url(),/#\/game-day\/playoffs$/);await close();
});
checked('without the past seasons file the tab says so and still shows this season',async()=>{
 const {page,close}=await open('nohistory');assert.match(await page.locator('#po-champions').innerText(),/Past seasons aren’t available here/);assert.equal(await page.locator('[data-fk="po:season"] option').count(),1);assert.equal(await page.locator('.po-side').count(),2);await close();
});
checked('the holder list changes with the point in time picked, and an unproven holder reads as not saved',async()=>{
 const {page,close}=await open('round2',{part:'/2025'}),held=()=>page.locator('#po-draft [data-column="holder"]').allInnerTexts(),end=await held();
 await page.locator('[data-fk="po:moment"]').selectOption({label:'When the pick was made'});const made=await held();assert.notDeepEqual(made,end);
 await page.locator('[data-fk="po:season"]').selectOption('2012');assert.ok((await held()).some(t=>/Not in the saved records/.test(t)));await close();
});
checked('a player opens the shared Player Profile from a game and from a past draft, and focus comes back',async()=>{
 const {s}=league({through:15,bits}),week=s.postseasonLineups.rows.find(r=>r.week===15&&r.franchiseId===ids[2]),other=s.postseasonLineups.rows.find(r=>r.week===15&&r.franchiseId===ids[5]);
 for(const r of [week,other])r.players=s.rosters.rows.filter(p=>p.franchiseId===r.franchiseId).slice(0,4).map((p,i)=>({playerId:p.playerId,points:r.points/(i+2),status:'starter'}));
 const drafted=history.seasons.at(-1).draft.rows[0].player,row=s.rosters.rows.find(p=>p.franchiseId===ids[9]);s.rosters.rows.push({...row,playerId:drafted.id,name:'Sample Rookie'});
 copies.round2.snapshot=s;
 const {page,close}=await open('round2'),profile=page.locator('.pp-nm').first();
 await page.locator('[data-game="championship-g1"]').click();const player=page.getByRole('dialog').locator('[data-player]').first();const name=await player.innerText();await player.click();await profile.waitFor();assert.ok((await profile.innerText()).includes(name.split(' ').at(-1)));
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.getByRole('dialog').first().waitFor({state:'detached'});
 await page.locator('[data-fk="po:season"]').selectOption('2025');const pick=page.locator('#po-draft [data-player]').first();await pick.click();await profile.waitFor();await page.keyboard.press('Escape');
 // the panel closes a moment after Escape; focus must then be back on the same player, and stay there
 await profile.waitFor({state:'detached'});await page.waitForFunction(id=>document.activeElement.dataset.player===id,drafted.id,{timeout:3000});await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>document.activeElement.dataset.player),drafted.id);await close();
});
checked('on a phone one bracket shows at a time, yours first, and the buttons are 44 px or taller',async()=>{
 const {page,close}=await open('round2',{width:375,me:ids[8]}),seen=()=>page.evaluate(()=>[...document.querySelectorAll('.po-side')].filter(e=>e.getClientRects().length).map(e=>e.id));
 assert.deepEqual(await seen(),['po-hawktuah']);await page.getByRole('button',{name:'UPS Championship',exact:true}).click();assert.deepEqual(await seen(),['po-championship']);
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.po button,.po select,.po summary')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent.slice(0,30))),[]);await close();
});
checked('before the seeds are set: both sides if the season ended today, what is certain in words, projected games marked, and no money or score',async()=>{
 // a made-up standing with one week to play, from the same league the other tests use
 const {s}=league({through:14,bits}),last=s.matchups.filter(g=>g.week===14).map(({week,franchiseA:a,franchiseB:b})=>({week,franchiseA:a<b?a:b,franchiseB:a<b?b:a}));
 s.postseason=null;s.seeds=null;s.throughWeek=13;s.matchups=s.matchups.filter(g=>g.week<14);s.schedule={lastRegularWeek:14,games:last};s.playerScores={...s.playerScores,throughWeek:13,lineups:s.playerScores.lineups.filter(l=>l.week<14),rows:s.playerScores.rows.map(r=>({...r,weeks:r.weeks.slice(0,13)}))};
 copies.today={snapshot:s,history};NOW.today='2026-12-10T15:00:00Z';
 for(const width of [1440,375,320])for(const theme of ['light','dark']){
  const {page,close}=await open('today',{width,theme}),tables=page.locator('#po-seeds table');assert.equal(await tables.count(),2);assert.deepEqual(await Promise.all([0,1].map(i=>tables.nth(i).locator('tbody tr').count())),[6,6]);
  assert.match(await page.locator('#po-seeds').innerText(),/If the season ended today[\s\S]*One week left/);assert.match(await page.locator('.gd-head').innerText(),/Through Week 13 · seeds set after Week 14/);assert.match(await page.locator('.po-band').innerText(),/would be seed/);
  const game=page.locator('.po-side:not(.po-away) .po-g-proj').first();assert.match(await game.innerText(),/If it ended today/);assert.equal(await page.locator('.po-score,.po-won').count(),0);assert.equal(await page.locator('#po-stakes').count(),0);
  assert.match(await page.locator('#po-payouts').innerText(),/Not decided/);
  await game.click();const box=page.getByRole('dialog');await box.waitFor();assert.equal(await box.getByRole('button',{name:'Open the matchup'}).count(),0);await page.keyboard.press('Escape');await box.waitFor({state:'detached'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));assert.deepEqual(await small(page),[]);assert.deepEqual(await runAxe(page,tools.axeSource,'main'),[],width+theme);await close();
 }
});
checked('My Matchups says where every team stands in every playoff week: its game, a bye, or how the season ended',async()=>{
 const said=async(state,me,week,width=1440)=>{const {page,close}=await open(state,{me,width});await page.goto(base+'/#/game-day');await page.locator('#gd-week').waitFor();if(await page.locator('#gd-week').inputValue()!==String(week))await page.selectOption('#gd-week',String(week));
  const strip=page.locator('.gd-stake'),text=await strip.count()?(await strip.innerText()).replace(/\s+/g,' '):null,options=await page.locator('#gd-week option').allInnerTexts();
  if(width<700)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));if(text)assert.equal(await strip.getByRole('link',{name:'This team’s path'}).getAttribute('href'),'#/game-day/playoffs');await close();return {text,options};};
 const bye=await said('live',ids[0],15);assert.match(bye.text,/A bye: seeds 1 and 2 skip Round 1\. Next is a semifinal in Week 16\. The \$30 weekly high score is still open to all 12 teams\./);
 assert.match(bye.options[13],/^Week 14 · final$/);assert.doesNotMatch(bye.options[14],/final|progress|played/,'the week on screen is described beside the picker');assert.match((await said('live',ids[0],14)).options[14],/^Week 15 · Round 1 \(this week\) · in progress$/);assert.match((await said('round2',ids[0],15)).options[15],/^Week 16 · .* · not played yet$/);
 assert.match((await said('live',ids[2],15,375)).text,/What’s at stake Winner goes to the semifinals/);
 const last=[];for(const id of ids)last.push((await said('over',id,17)).text);assert.equal(last.filter(t=>/^What’s at stake/.test(t)).length,8,'the finals and the 3rd-place games');
 const done=last.filter(t=>/No bracket game this week/.test(t));assert.equal(done.length,4);assert.equal(done.filter(t=>/Finished 5th/.test(t)).length,1);assert.equal(done.filter(t=>/Finished 6th/.test(t)).length,1);assert.ok(done.every(t=>!/weekly high score/.test(t)),'that prize is settled');
 assert.equal((await said('live',ids[2],14)).text,null,'the regular season has no such line');
});

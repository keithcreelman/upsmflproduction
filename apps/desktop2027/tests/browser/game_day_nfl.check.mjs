// How points were earned, the NFL games with their box scores, and what byes cost, on one made-up Game Day week in a real browser. Answers have the server's real shape
// and go through the site's own readers. Nothing is requested outside this machine and nothing is sent. No real player here; NFL team codes only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadTools,runAxe} from './harness.mjs';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {gameDayWeek,open,update} from './game_day_week.mjs';
import {pointsFrom,rulesFrom} from '../../src/data/points_earned.js';
import {boardFrom,boxFrom} from '../../src/data/nfl_board.js';
import {nflTeam} from '../../src/format/index.js';
const tools=loadTools(),skip=!tools,DESK=[1440,900],PHONE=[375,812],SMALL=[320,700],saved=JSON.parse(readFileSync(new URL('../fixtures/nfl_answers.json',import.meta.url),'utf8'));
const launch=()=>tools.pw.chromium.launch().catch(()=>tools.pw.chromium.launch({channel:'chrome'})),text=l=>l.innerText().then(t=>t.replace(/\s+/g,' '));
/** ESPN's board for the made-up week: live games in the third quarter, the home team with the ball, read `age` seconds ago. */
function withBoard(w,{age=20,scores=true}={}){
 const at=ms=>new Date(ms).toISOString(),seen=new Set(),games=[];let n=400000000;
 for(const [club,g] of Object.entries(w.reads.games.teams)){if(!g.isHome||seen.has(club))continue;seen.add(club);const state=g.status==='final'?'post':g.status==='live'?'in':'pre',side=(code,home)=>({code:nflTeam(code),home,score:state==='pre'?null:home?20:17,record:home?'8-2':'3-7',possession:state==='in'&&home});
  games.push({id:String(++n),state,completed:state==='post',kickoff:g.kickoff,period:state==='pre'?0:state==='in'?3:4,clock:state==='in'?'5:32':'0:00',detail:state==='in'?'5:32 - 3rd Quarter':state==='post'?'Final':'Scheduled',network:'CBS',teams:[side(club,true),side(g.opp,false)]});}
 w.reads.nflBoard=boardFrom({ok:true,season:2026,week:w.week,fetched_at:at(w.now-age*1000),games},{season:2026,week:w.week});assert.equal(w.reads.nflBoard.games.length,games.length);
 const live=games.find(g=>g.state!=='pre'&&w.starters.some(p=>g.teams.some(t=>t.code===nflTeam(p.nflTeam))));if(!live)return null;
 const people=w.reads.rosters.teams.flatMap(t=>t.players).filter(p=>live.teams.some(t=>t.code===nflTeam(p.nflTeam)));
 w.reads.nflGame=boxFrom({ok:true,season:2026,event:live.id,fetched_at:at(w.now-20000),state:live.state,completed:live.completed,detail:live.detail,teams:live.teams.map(t=>({...t,stats:[{key:'yards',label:'Total yards',value:t.home?'310':'255'}],groups:[{group:'rushing',labels:['CAR','YDS','AVG','TD','LONG'],rows:people.filter(p=>nflTeam(p.nflTeam)===t.code).map(p=>({mfl:p.id,name:p.name,stats:['9','44','4.9','1','18']})).concat({mfl:null,name:'Made Up Nobody',stats:['1','2','2.0','0','2']})}]}))},{season:2026,event:live.id});
 return {...live,people};
}
const report=(id,week,lines)=>pointsFrom({ok:true,found:true,year:'2026',player_id:id,week:String(week),player:{game:'at Eagles'},lines,subtotal:Math.round(lines.reduce((n,l)=>n+l.points*100,0))/100},{playerId:id,week,season:2026});
async function withPage(browser,spec,opts,run){
 const w=gameDayWeek(spec),game=withBoard(w,opts.board);opts.change?.(w,game);const server=createLocalPreview(w.s,{commit:'f'.repeat(40)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,[width,height]=opts.size??DESK;
 const page=await browser.newPage({viewport:{width,height}}),errors=[],outside=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))outside.push(r.url());});
 const at=JSON.stringify(spec)+' '+width+' '+(opts.theme??'light')+' ',clean=async(what,sel)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),at+what+' is wider than the screen');assert.deepEqual(await runAxe(page,tools.axeSource,sel),[],at+what);assert.doesNotMatch(await page.locator('body').innerText(),/undefined|NaN|\[object|win chance|Favorable|Tough\b/i,at+what);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.gd-verified *,.udlg *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.getBoundingClientRect().width>2&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className+' '+e.textContent.slice(0,20))),[],at+what+': text under 12 px');
  if(width<600)assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.udlg button,.gd-nfl button,.pe-open')].filter(b=>b.offsetParent).filter(b=>b.getBoundingClientRect().height<43.5).map(b=>b.textContent)),[],at+what+': a button under 44 px');};
 try{await open(page,base,w,opts);await run({page,w,game,clean,main:page.locator('main'),dialog:page.getByRole('dialog').last()});assert.deepEqual([errors,outside],[[],[]],at);assert.equal(await page.evaluate(()=>window.sends),0);}
 finally{await page.close();await new Promise(r=>{server.closeAllConnections();server.close(r);});}
}
const livePoints=(w,id)=>w.liveRead.data.games.flat().flatMap(t=>t.players).find(p=>p.id===id);

test('How points were earned: the lines when they add up, plain words when they don’t, and a failed read is never zero points',{skip,timeout:120000},async()=>{
 const browser=await launch();
 try{
  for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[SMALL,'light']])await withPage(browser,{stage:'final',opponents:2},{size,theme,change:w=>{
   const s=w.s.playerScores.lineups.find(l=>l.week===w.week-1&&l.franchiseId===w.me).players.filter(p=>p.status==='starter'&&p.points>5);w.good=s[0];w.bad=s[1];w.none=s[2];
   w.byPlayer={pointsEarned:{[w.good.playerId]:report(w.good.playerId,w.week-1,[{stat:'50 Rushing Yards',points:5},{stat:'1 Fumbles Lost (to Opponent)',points:-2},{stat:'9 yd Rushing TD',points:Math.round((w.good.points-3)*10)/10}]),[w.bad.playerId]:report(w.bad.playerId,w.week-1,[{stat:'10 Rushing Yards',points:1}])}};w.reads.scoringRules=rulesFrom(saved.rules,2026);
  }},async({page,w,dialog,clean})=>{
   await page.selectOption('#gd-week',String(w.week-1));const press=async id=>{await page.locator('[data-fk="pe:'+id+':'+(w.week-1)+'"]').first().click();await page.waitForFunction(()=>{const e=[...document.querySelectorAll('.pe')].at(-1);return e&&!/Reading MFL/.test(e.textContent);});};
   await press(w.good.playerId);let t=await text(dialog);assert.match(t,new RegExp('add up to MFL’s '+w.good.points.toFixed(1)+' points for Week '+(w.week-1)));assert.match(t,/50 rushing yards 5\.0/);assert.match(t,/1 fumble lost −2\.0/);assert.match(t,new RegExp('Total '+w.good.points.toFixed(1)));await clean('breakdown','.udlg');
   await dialog.getByRole('button',{name:'Scoring rules'}).click();await page.locator('.is-rules').waitFor();assert.equal(await page.getByRole('dialog').count(),2);await page.locator('[data-fk="pe-pos:QB"]').click();assert.match(await text(page.locator('.is-rules')),/Passing/i);assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'pe-pos:QB');await clean('rules','.udlg');
   await page.keyboard.press('Escape');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'pe:'+w.good.playerId+':'+(w.week-1),'focus returns to his points');
   await press(w.bad.playerId);t=await text(dialog);assert.match(t,new RegExp('adds up to 1\\.0, but his official points are '+w.bad.points.toFixed(1)));assert.equal(await dialog.locator('.pe-lines').count(),0,'lines that don’t add up aren’t shown');await page.keyboard.press('Escape');
   await press(w.none.playerId);t=await text(dialog);assert.match(t,/Couldn’t load the breakdown/);assert.doesNotMatch(t.replace(w.none.points.toFixed(1),''),/\b0(\.0)?\b/);await dialog.getByRole('button',{name:'Try again'}).waitFor();await clean('failed','.udlg');await page.keyboard.press('Escape');
  });
  // the scoring rules also open from About these numbers, and closing them goes back there
  await withPage(browser,{stage:'final',opponents:2},{size:SMALL,change:w=>{w.reads.scoringRules=rulesFrom(saved.rules,2026);}},async({page,dialog,clean})=>{
   const rules=page.locator('[data-fk="gd-rules"]');await page.locator('#gd-about summary').click();await rules.click();await page.locator('.is-rules').waitFor();assert.match(await text(dialog),/UPS scoring rules/);await clean('rules from About','.udlg');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.activeElement.dataset.fk),'gd-rules');
  });
  // while his game is on, a report read a moment later isn't called wrong
  await withPage(browser,{stage:'live',opponents:2},{change:w=>{w.on=w.starters.find(p=>{const l=livePoints(w,p.id);return l.points>2&&l.secondsLeft>0&&l.secondsLeft<3600;});w.byPlayer={pointsEarned:{[w.on.id]:report(w.on.id,w.week,[{stat:'5 Rushing Yards',points:.5}])}};}},async({page,w,dialog})=>{
   await page.locator('[data-fk="pe:'+w.on.id+':'+w.week+'"]').first().click();await dialog.locator('.pe-say').waitFor();const t=await text(dialog);assert.match(t,/points so far/);assert.match(t,/read at different moments/);assert.equal(await dialog.locator('.pe-lines').count(),0);await dialog.getByRole('button',{name:'Read it again'}).waitFor();
  });
 }finally{await browser.close();}
});

test('NFL games: scores, records, clocks, who has the ball, your starters, and a box score with UPS points and teams',{skip,timeout:120000},async()=>{
 const browser=await launch();let tagged=0;
 try{
  for(const [size,theme] of [[DESK,'light'],[DESK,'dark'],[PHONE,'light'],[SMALL,'dark']])await withPage(browser,{stage:'live',opponents:2},{size,theme},async({page,w,game,dialog,clean})=>{
   const card=page.locator('.gd-nfl [data-game="'+game.id+'"]');await card.waitFor();let t=await text(card);assert.match(t,/8-2/);assert.match(t,/3-7/);assert.match(t,game.state==='in'?/Q3 5:32/:/Final/);const mine=w.starters.filter(p=>game.teams.some(x=>x.code===nflTeam(p.nflTeam)));for(const p of mine)assert.ok(t.includes(p.name),p.name);
   if(game.state==='in')assert.match(t,/has ball/);
   // his own row: the quarter, and "defending" only for a defender whose opponent has it
   if(size===DESK)for(const p of w.starters){const g=w.reads.games.teams[p.nflTeam];if(g?.status!=='live')continue;const own=await text(page.locator('.gd-slots tbody tr',{has:page.locator('[data-column="a"] [data-player="'+p.id+'"]')}).locator('[data-column="ag"]')),defense=['DT','DE','LB','CB','S'].includes(p.position);tagged++;
    assert.match(own,/Q3 5:32/);assert.equal(/has ball/.test(own),!defense&&g.isHome,p.position+' '+own);assert.equal(/defending/.test(own),defense&&!g.isHome,p.position+' '+own);}
   await page.locator('[data-fk="gd-nfl-all"]').click();assert.equal(await page.locator('.gd-nfl > li').count(),w.reads.nflBoard.games.length);await clean('all games');
   await page.locator('[data-fk="gd-box:'+game.id+'"]').click();await dialog.locator('.gd-box-table').first().waitFor();t=await text(dialog);assert.match(t,/UPS players in this game/);assert.match(t,/Total yards 255 310/);assert.match(t,/Made Up Nobody/);
   const p=mine[0],row=await text(dialog.locator('.gd-box-table').first().locator('tr.is-mine',{hasText:p.name}).first()),pts=livePoints(w,p.id).points;assert.ok(row.includes(pts===null?'–':pts.toFixed(1)),row+' has '+pts);assert.match(row,/Starting/);await clean('box score','.udlg');await page.keyboard.press('Escape');
  });
  assert.ok(tagged>4);
  // an old read never says who has the ball or where a running clock stands
  await withPage(browser,{stage:'live',opponents:2},{board:{age:600}},async({page})=>{await page.locator('.gd-nfl [data-game]').first().waitFor();const t=await text(page.locator('#gd-body'));assert.doesNotMatch(t,/has ball|defending/);assert.doesNotMatch(await text(page.locator('.gd-slots').first()),/Q3 5:32/);assert.match(await text(page.locator('.gd-slots').first()),/\d+ min left/);await page.locator('[data-fk="gd-nfl-all"]').click();const on=page.locator('.gd-nfl .gd-game.is-on');assert.ok(await on.count()>0);for(const card of await on.allInnerTexts())assert.match(card,/as of .*\d+:\d\d [AP]M ET/,'an old score says when it was read');});
  // without ESPN: today's view, said plainly, and no box score to open
  await withPage(browser,{stage:'live',opponents:2},{change:w=>{delete w.reads.nflBoard;}},async({page,main})=>{assert.match(await text(main),/ESPN’s scores and box scores aren’t available right now\./);assert.equal(await page.locator('[data-fk^="gd-box:"]').count(),0);assert.ok(await page.locator('.gd-nfl > li').count()>0);});
  await withPage(browser,{stage:'live',opponents:2},{change:w=>{delete w.reads.nflGame;}},async({page,game,dialog})=>{await page.locator('[data-fk="gd-box:'+game.id+'"]').click();await dialog.getByText('Couldn’t load the box score').waitFor();});
 }finally{await browser.close();}
});

test('Weeks Ahead: what a bye costs on season averages, and free agents as facts',{skip,timeout:60000},async()=>{
 const browser=await launch();
 try{
  for(const [size,theme] of [[DESK,'light'],[PHONE,'dark'],[SMALL,'light']])await withPage(browser,{opponents:2},{size,theme,hash:'#/game-day/my-matchup',change:w=>{   // one made-up free-agent kicker, and everyone's scores so he can be ranked
   const weeks=Array(w.week-1).fill(9);w.s.market.rows.push({playerId:'19001',name:'Free Kickerone',position:'PK',nflTeam:'PHI'});w.s.everyone={throughWeek:w.week-1,rows:[...w.s.playerScores.rows.map(r=>({playerId:r.playerId,weeks:r.weeks})),{playerId:'19001',weeks}]};
  }},async({page,w,main,clean})=>{
   await page.locator('[data-fk="gd-tab:ahead"]').click();const week=page.locator('[data-fk="gd-ahead:'+(w.week+1)+'"]');assert.match(await text(week),/on bye ?\. Byes cost \d+\.\d/);await week.click();const box=page.locator('section[aria-labelledby="gd-h-ahead-byes"]');await box.waitFor();const t=await text(box);
   assert.match(t,/Season averages, not projections/);assert.match(t,/your best lineup averages \d+\.\d with everyone and \d+\.\d without/);assert.match(t,/spot would be empty/,'the only kicker is off');assert.match(t,/Free Kickerone PK · PHI 9\.0 PPG Fills an empty spot, adds 9\.0/);assert.doesNotMatch(t,/recommend|should|best option|pick up/i);const n=t.match(/([\d.]+) points: your best lineup averages ([\d.]+) with everyone and ([\d.]+) without/);assert.ok(Math.abs(Number(n[2])-Number(n[3])-Number(n[1]))<.06,t);await clean('byes');
  });
 }finally{await browser.close();}
});

test('Weeks Ahead: a bye MFL doesn’t give is not known, by name, and never nothing',{skip,timeout:60000},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,SMALL])await withPage(browser,{opponents:2},{size,hash:'#/game-day/my-matchup',change:w=>{w.lost=w.starters.find(p=>p.position==='WR');w.reads.rosters.teams.flatMap(t=>t.players).find(p=>p.id===w.lost.id).bye=null;}},async({page,w,main,clean})=>{
  await page.locator('[data-fk="gd-tab:ahead"]').click();const week=page.locator('[data-fk="gd-ahead:'+(w.week+1)+'"]');assert.match(await text(week),/Bye not known for 1 player ?\. Byes cost: not known/);await week.click();
  const box=page.locator('section[aria-labelledby="gd-h-ahead-byes"]');await box.waitFor();assert.match(await text(box),new RegExp('Not known\\..*'+w.lost.name));assert.doesNotMatch(await text(main),/Byes cost \d|No byes|Nothing/);if(size===DESK)assert.match(await text(main),/\(1 not known\)/);await clean('bye not known');
 });}finally{await browser.close();}
});

test('Home: depth charts that can’t be read say so, and Try again reads them',{skip,timeout:60000},async()=>{
 const browser=await launch();
 try{for(const size of [DESK,SMALL])await withPage(browser,{opponents:2},{size,change:w=>{w.reads.nflDepthAll={ok:true,at:w.now-3600000,teams:{AAA:[{rows:[{slot:'QB'},{slot:'RB',players:[{name:'Made Up',mfl:''},{name:w.all[1].name,mfl:w.all[1].id}]}]}]}};}},async({page,w,main,clean})=>{
  await page.evaluate(()=>{window.down=['nflDepthAll'];location.hash='#/home';});const again=page.locator('#h-depth-again');await again.waitFor();assert.match(await text(main),/Depth charts couldn’t be read/);assert.doesNotMatch(await text(main),/Depth charts don’t reach this site/);assert.ok(size===DESK||(await again.boundingBox()).height>=43.5);await clean('depth charts failed');
  const asked=()=>page.evaluate(()=>window.asks.filter(n=>n==='nflDepthAll').length),first=await asked();for(let i=0;i<3;i++){await page.evaluate(()=>{location.hash='#/settings';});await again.waitFor({state:'detached'});await page.evaluate(()=>{location.hash='#/home';});await again.waitFor();}assert.equal(await asked(),first,'a read that just failed isn’t asked for again on its own');
  await page.evaluate(()=>{window.down=[];});await again.click();const behind=page.getByText('Behind others on the depth chart');await behind.waitFor();await behind.click();assert.match(await text(main),new RegExp(w.all[1].name+' \\(RB 2\\).*ESPN, as of .*ET'));
 });}finally{await browser.close();}
});

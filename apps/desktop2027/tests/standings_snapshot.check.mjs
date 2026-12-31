import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay} from '../src/data/sim_league.js';
import {reconcileSnapshot,checkedSnapshot} from '../scripts/lib/standings_snapshot.mjs';
import {LOCAL_STANDINGS} from '../src/data/standings_local.js';
import {createLocalPreview} from '../scripts/preview_standings.mjs';
import {request} from 'node:http';

function fixture(){
  const {rows,games}=seasonReplay();
  const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:games.filter(g=>g.week===i+1).map(g=>({regularSeason:'1',franchise:[
    {id:g.a,score:g.x.toFixed(1),result:g.x>g.y?'W':g.x<g.y?'L':'T',ownerName:'EXCLUDED'},
    {id:g.b,score:g.y.toFixed(1),result:g.y>g.x?'W':g.y<g.x?'L':'T'}
  ]}))}));
  return {schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},
    leagueStandings:{leagueStandings:{franchise:rows.map(r=>({id:r.id,h2hw:String(r.w),h2hl:String(r.l),h2ht:String(r.t),pf:r.pf.toFixed(1),salary:'EXCLUDED'}))}}};
}
// A completed postseason week: two teams meet, ten are listed beside the matchup, and MFL's season points include all twelve.
function withWeek15(raw){
  const ids=raw.leagueStandings.leagueStandings.franchise.map(f=>f.id).sort();
  const pair=[{id:ids[0],score:'999.0',result:'W'},{id:ids[1],score:'0.0',result:'L'}],idle=ids.slice(2).map((id,i)=>({id,score:(100+i).toFixed(1)}));
  raw.schedule.schedule.weeklySchedule.push({week:'15',matchup:[{franchise:pair}]});
  raw.weeklyResults.allWeeklyResults.weeklyResults.push({week:'15',matchup:[{regularSeason:'0',franchise:pair}],franchise:idle});
  for(const f of raw.leagueStandings.leagueStandings.franchise)f.pf=(Number(f.pf)+Number([...pair,...idle].find(p=>p.id===f.id).score)).toFixed(1);
  return raw;
}
test('season points include a completed postseason week exactly; a missing, repeated or mis-scored team refuses',()=>{
  const plain=reconcileSnapshot(fixture()),later=reconcileSnapshot(withWeek15(fixture()));
  assert.deepEqual(later.rows,plain.rows,'regular-season points never absorb postseason points');
  const week=r=>r.weeklyResults.allWeeklyResults.weeklyResults.at(-1);
  for(const mutate of [r=>week(r).franchise.pop(),r=>week(r).franchise[0]=week(r).franchise[1],r=>week(r).franchise[0].score='100.1',r=>delete week(r).franchise[0].score]){
    const r=withWeek15(fixture());mutate(r);assert.throws(()=>reconcileSnapshot(r),/refused/);
  }
});
test('MFL’s own points total may hold the postseason or leave it out, the same way for all twelve teams; a mix or one wrong tenth refuses',()=>{
  const only=()=>{const r=withWeek15(fixture());r.leagueStandings.leagueStandings.franchise=fixture().leagueStandings.leagueStandings.franchise;return r;};
  assert.deepEqual(reconcileSnapshot(only()).rows,reconcileSnapshot(fixture()).rows,'the regular season alone, as MFL has listed it since December 29, 2026');
  const mixed=only();mixed.leagueStandings.leagueStandings.franchise[0]=withWeek15(fixture()).leagueStandings.leagueStandings.franchise[0];assert.throws(()=>reconcileSnapshot(mixed),/refused/);
  const off=only(),f=off.leagueStandings.leagueStandings.franchise[3];f.pf=(Number(f.pf)+0.1).toFixed(1);assert.throws(()=>reconcileSnapshot(off),/refused/);
});
test('snapshot reconciliation: 12 teams, totals and average, only allowed keys, standard build empty',()=>{
  const result=reconcileSnapshot(fixture());
  assert.equal(result.rows.length,12);
  for(const r of result.rows){
    assert.equal(r.wins+r.losses+r.ties,37);
    assert.deepEqual(Object.keys(r),['franchiseId','wins','losses','ties','pointsFor','pointsAgainst']);
    const expected=seasonReplay().rows.find(v=>v.id===r.franchiseId);
    assert.equal(r.pointsFor,Number(expected.pf.toFixed(1)));
    assert.equal(r.pointsAgainst,Number(expected.avgOpp.toFixed(2)));
  }
  assert.doesNotMatch(JSON.stringify(result),/EXCLUDED|salary|ownerName/);
  assert.equal(LOCAL_STANDINGS,null);
});
test('score results: 222 complete, normalized matchups; no playoff, source-only or owner fields',()=>{
  const raw=withWeek15(fixture());
  const snapshot=reconcileSnapshot(raw);
  assert.equal(snapshot.matchups.length,222);
  assert.ok(Object.isFrozen(snapshot.matchups));
  const expected=seasonReplay().games;
  for(let week=1;week<=14;week++){
    const rows=snapshot.matchups.filter(g=>g.week===week);
    assert.equal(rows.length,expected.filter(g=>g.week===week).length);
    for(const g of rows){
      assert.deepEqual(Object.keys(g),['week','franchiseA','franchiseB','pointsA','pointsB','resultA','resultB']);
      assert.ok(Object.isFrozen(g));
      const match=expected.find(e=>e.week===week&&((e.a===g.franchiseA&&e.b===g.franchiseB)||(e.b===g.franchiseA&&e.a===g.franchiseB)));
      assert.ok(match);
      assert.equal(g.pointsA,match.a===g.franchiseA?match.x:match.y);
      assert.equal(g.pointsB,match.b===g.franchiseB?match.y:match.x);
      assert.equal(g.resultA,g.pointsA>g.pointsB?'W':g.pointsA<g.pointsB?'L':'T');
      assert.equal(g.resultB,g.pointsB>g.pointsA?'W':g.pointsB<g.pointsA?'L':'T');
    }
  }
  assert.doesNotMatch(JSON.stringify(snapshot.matchups),/EXCLUDED|ownerName|salary|999/);
});
test('snapshot reconciliation fails closed for altered matchup, incomplete week, wrong flag and standings mismatch',()=>{
  for(const mutate of [
    r=>r.schedule.schedule.weeklySchedule[0].matchup.pop(),
    r=>r.weeklyResults.allWeeklyResults.weeklyResults[0].matchup[0].regularSeason='0',
    r=>r.leagueStandings.leagueStandings.franchise[0].pf='9999',
    r=>r.weeklyResults.allWeeklyResults.weeklyResults[0].matchup.push(r.weeklyResults.allWeeklyResults.weeklyResults[0].matchup[0]),
    r=>r.schedule.schedule.weeklySchedule[0].matchup[0].franchise[0].result='T'
  ]){const r=fixture();mutate(r);assert.throws(()=>reconcileSnapshot(r),/refused/);}
  assert.throws(()=>checkedSnapshot(()=>Buffer.from('{}')),/source digest mismatch/);
});
test('local preview refuses non-loopback hosts and writes, uses no-store CSP, exposes no publish artifact',async()=>{
  const server=createLocalPreview(reconcileSnapshot(fixture()));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const ask=(path,method='GET',host='127.0.0.1')=>new Promise((resolve,reject)=>{
    const req=request({host:'127.0.0.1',port:server.address().port,path,method,headers:{Host:host}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({body,status:res.statusCode,headers:res.headers}));
    });req.on('error',reject);req.end();
  });
  try {
    const r=await ask('/js/data/standings_local.js');
    assert.equal(r.status,200);assert.match(r.body,/LOCAL_STANDINGS = \{/);assert.match(r.body,/"matchups":\[/);assert.match(r.headers['content-security-policy'],/connect-src 'none'/);assert.equal(r.headers['cache-control'],'no-store');
    assert.equal((await ask('/js/data/standings_local.js','GET','untrusted.invalid')).status,403);
    assert.equal((await ask('/','POST')).status,405);
    assert.equal((await ask('/MANIFEST.sha256')).status,404);
    const stamp=JSON.parse((await ask('/build.json')).body);assert.equal(stamp.dirty,true);assert.equal(stamp.tier,'local-only-mixed');
  }finally{await new Promise(resolve=>server.close(resolve));}
});

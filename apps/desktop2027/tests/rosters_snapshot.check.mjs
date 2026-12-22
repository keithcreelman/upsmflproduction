import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {reconcileRosters,checkedRosters} from '../scripts/lib/rosters_snapshot.mjs';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
import {createLocalPreview} from '../scripts/preview_standings.mjs';
import {request} from 'node:http';

function fixture(){
  const a={rosters:{franchise:[]}},b={meta:{year:'2026',league_id:'74598',n_franchises:12,generated_at_utc:'2026-12-20T15:26:28.959982+00:00'},by_fid:{}};
  let index=0;
  for(let i=0;i<SIM_FRANCHISES.length;i++){
    const id=SIM_FRANCHISES[i].id,franchise={id,week:'15',player:[]},assets={players:[],future_picks:[{ownerName:'EXCLUDED'}]};
    a.rosters.franchise.push(franchise);b.by_fid[id]=assets;
    for(let j=0;j<(i<2?41:40);j++){
      const playerId=String(++index),status=index<=356?'ROSTER':index<=396?'INJURED_RESERVE':'TAXI_SQUAD';
      franchise.player.push({id:playerId,status,salary:'EXCLUDED',contractInfo:'EXCLUDED'});
      assets.players.push({player_id:playerId,display:'Sample Player '+playerId,position:'QB',nfl_team:'NEP',roster_status:status,salary:'EXCLUDED'});
    }
  }
  return [a,b];
}
test('roster parity: 482 players and statuses; only sanitized fields; source metadata separate',()=>{
  const result=reconcileRosters(...fixture(),P);
  assert.equal(result.rows.length,482);
  assert.equal(new Set(result.rows.map(p=>p.franchiseId)).size,12);
  assert.deepEqual(Object.keys(result.rows[0]),['franchiseId','playerId','name','position','nflTeam','rosterStatus']);
  assert.ok(Object.isFrozen(result.rows)&&Object.isFrozen(result.rows[0]));
  assert.doesNotMatch(JSON.stringify(result),/EXCLUDED|salary|ownerName|contractInfo|future_picks/);
  assert.equal(result.rows.filter(p=>p.rosterStatus==='ROSTER').length,356);
  assert.equal(result.rows.filter(p=>p.rosterStatus==='INJURED_RESERVE').length,40);
  assert.equal(result.rows.filter(p=>p.rosterStatus==='TAXI_SQUAD').length,86);
});
test('roster mismatch, duplicate, missing record, unknown status, wrong week and bad digest refuse',()=>{
  for(const mutate of [
    (a,b)=>b.by_fid['0001'].players.pop(),
    (a,b)=>b.by_fid['0001'].players.push(b.by_fid['0001'].players[0]),
    (a,b)=>b.by_fid['0001'].players[0].roster_status='TAXI_SQUAD',
    (a,b)=>{const p=b.by_fid['0001'].players.shift();b.by_fid['0002'].players.push(p);},
    (a,b)=>a.rosters.franchise[0].player[0].status='OTHER',
    (a,b)=>a.rosters.franchise[0].week='16',
    (a,b)=>b.by_fid['0001'].players[0].display=''
  ]){const [a,b]=fixture();mutate(a,b);assert.throws(()=>reconcileRosters(a,b,P),/refused/);}
  assert.throws(()=>checkedRosters(()=>Buffer.from('{}')),/source digest mismatch/);
});
test('local roster module only includes the reconciled projection, no deploy artifact',async()=>{
  const server=createLocalPreview({rosters:reconcileRosters(...fixture(),P)});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const get=path=>new Promise((resolve,reject)=>{
    const req=request({host:'127.0.0.1',port:server.address().port,path},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({body,status:res.statusCode,headers:res.headers}));
    });req.on('error',reject);req.end();
  });
  try{
    const result=await get('/js/data/standings_local.js');
    assert.equal(result.status,200);assert.match(result.body,/Sample Player/);
    assert.doesNotMatch(result.body,/EXCLUDED|salary|ownerName|contractInfo|future_picks/);
    assert.equal(result.headers['cache-control'],'no-store');
    assert.equal((await get('/MANIFEST.sha256')).status,404);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

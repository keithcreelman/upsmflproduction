import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {reconcileMarket,checkedMarket} from '../scripts/lib/market_snapshot.mjs';
function fixture(){
 const free=Array.from({length:1839},(_,i)=>({id:String(i+1),...(i<10?{status:'locked'}:{})}));
 const roster=Array.from({length:482},(_,i)=>({playerId:String(2000+i)}));
 const lines=Array.from({length:168},(_,i)=>({week:Math.floor(i/12)+1,players:[]}));
 lines[0].players=[{playerId:'1',points:0},{playerId:'2',points:null}];
 lines[156].players=[{playerId:'1',points:12.5}];
 return [{free:{freeAgents:{leagueUnit:{unit:'LEAGUE',player:free}}},directory:{players:{timestamp:'1793114492',player:[{id:'3',name:"Example, D'Andre",position:'WR',team:'FA'},{id:'2000',name:'Rostered, Sample',position:'QB',team:'BUF'}]}},prospects:{prospects:[{player_id:'1',name:'Sample Player',position:'QB',owner_name:'excluded'}]},history:{picks:[{player_id:'2',player_name:'Sample Two',position:'RB'},{player_id:'2',player_name:'Different Name',position:'RB'}]}},{throughWeek:14,rosters:{rows:roster},playerScores:{lineups:lines}}];
}
test('market: recorded free agent statuses, disjoint roster, missing score and name conflicts',()=>{
 const out=reconcileMarket(...fixture(),P);
 assert.equal(out.rows.length,1839);assert.equal(out.identified,2);
 assert.equal(out.rows.filter(p=>p.locked).length,10);
 assert.equal(out.rows[0].ppg,6.25);assert.equal(out.rows[0].recentPPG,12.5);
 assert.equal(out.rows[1].ppg,null);assert.equal(out.rows[1].name,null);
 assert.equal(out.rows[3].name,null);
 assert.deepEqual([out.rows[2].name,out.rows[2].position,out.rows[2].nameSource],["D'Andre Example",'WR','MFL player directory']);
 assert.equal(out.directoryAsOf,'2026-10-27');
 assert.ok(!JSON.stringify(out).includes('owner_name'));
});
test('market: MFL directory outranks rookie records, and a directory that contradicts a roster position refuses',()=>{
 const [raw,snapshot]=fixture();raw.directory.players.player.push({id:'1',name:'Official, Name',position:'RB',team:'FA'});
 const out=reconcileMarket(raw,snapshot,P);assert.deepEqual([out.rows[0].name,out.rows[0].position],['Name Official','RB']);
 snapshot.rosters.rows[0].position='TE';assert.throws(()=>reconcileMarket(raw,snapshot,P),/directory disagrees/);
 const [dup,s]=fixture();dup.directory.players.player.push({...dup.directory.players.player[0]});assert.throws(()=>reconcileMarket(dup,s,P),/duplicate directory/);
});
test('market refuses overlap, duplicates, unknown status, conflicting weekly score and digest mismatch',()=>{
 for(const mutation of [(r,s)=>r.free.freeAgents.leagueUnit.player[0].id=s.rosters.rows[0].playerId,r=>r.free.freeAgents.leagueUnit.player[0].id='2',r=>r.free.freeAgents.leagueUnit.player[0].status='available',(_r,s)=>s.playerScores.lineups[1].players=[{playerId:'1',points:2}]]){
  const [raw,snapshot]=fixture();mutation(raw,snapshot);assert.throws(()=>reconcileMarket(raw,snapshot,P),/refused/);
 }
 assert.throws(()=>checkedMarket(()=>Buffer.from('{}'),{}),/source digest mismatch/);
});

test('rostered Market scoring preserves missing coverage, explicit zero, and a scored zero week',async()=>{
 const {recordedMarketRosterRow}=await import('../src/components/standings/market_verified.js');
 const p={playerId:'2000',name:'Sample Roster Player'};
 const missing=recordedMarketRosterRow(p,undefined);
 assert.equal(missing.scoredWeeks,null);assert.equal(missing.recentWeeks,null);
 assert.equal(missing.ppg,null);assert.equal(missing.recentPPG,null);
 const empty=recordedMarketRosterRow(p,{scoredWeeks:0,ppg:null,weeks:[null,null,null,null]});
 assert.equal(empty.scoredWeeks,0);assert.equal(empty.recentWeeks,0);
 assert.equal(empty.recentPPG,null);
 const zero=recordedMarketRosterRow(p,{scoredWeeks:1,ppg:0,weeks:[null,null,null,0]});
 assert.equal(zero.recentWeeks,1);assert.equal(zero.recentPPG,0);
});

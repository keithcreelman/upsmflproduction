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

test('Market views: score views need a recent score, a name search reaches everyone, and releases come from the move log',async()=>{
 const {freeAgentView,recentReleases,marketResults}=await import('../src/components/standings/market_verified.js'),{playerIndex}=await import('../src/data/player_index.js');
 const at=1797775200,day=86400,free=(playerId,name,position)=>({playerId,name,position,locked:true});
 const line=(week,players)=>({week,franchiseId:'0001',points:0,players});
 const snapshot={season:2026,throughWeek:14,snapshotDate:'2026-12-20',rosters:{rows:[{franchiseId:'0001',playerId:'1',name:'Rostered Player',position:'QB',nflTeam:'NEP',rosterStatus:'ROSTER'}]},
  market:{rows:[free('2','Zero Kicker','PK'),free('3','Recent Backer','LB'),free('4','Early Receiver','WR'),free('5',null,null)]},
  playerScores:{throughWeek:14,rows:[{playerId:'1',weeks:Array(14).fill(5)}],lineups:[line(2,[{playerId:'4',points:20,status:'starter'}]),line(13,[{playerId:'2',points:0,status:'starter'},{playerId:'3',points:8.5,status:'nonstarter'}])]},
  transactions:{players:[],rows:[{at,kind:'freeAgent',franchiseId:'0002',partnerId:null,added:['p1'],removed:['p3'],amount:null,byCommissioner:false},{at:at-15*day,kind:'freeAgent',franchiseId:'0002',partnerId:null,added:[],removed:['p4'],amount:null,byCommissioner:false},
   {at:at-16*day,kind:'blindBid',franchiseId:'0002',partnerId:null,added:['p4'],removed:[],amount:1000,byCommissioner:false},{at:at-17*day,kind:'trade',franchiseId:'0002',partnerId:'0001',added:['p1'],removed:[],amount:null,byCommissioner:false}]}};
 const index=playerIndex(snapshot),ids=list=>list.map(p=>p.id);
 assert.deepEqual(ids(freeAgentView(index,'recent')),['3','2'],'a scored zero stays in the list; a missing score does not');
 assert.equal(index.byId.get('2').recentPPG,0);assert.equal(index.byId.get('5').recentPPG,null);assert.equal(index.byId.get('5').points,null);
 assert.deepEqual(ids(freeAgentView(index,'linebackers')),['3']);assert.deepEqual(ids(freeAgentView(index,'kickers')),['2']);
 assert.deepEqual(ids(freeAgentView(index,'every',{query:'early rec'})),['4']);assert.equal(freeAgentView(index,'every').length,4,'rostered players never appear');
 assert.deepEqual(ids(freeAgentView(index,'watch',{watched:new Set(['5','1'])})),['5']);
 const gone=recentReleases(index,snapshot.transactions);assert.deepEqual(gone.map(x=>x.player.id),['3'],'only the last 14 days');
 assert.deepEqual(recentReleases(index,undefined),[]);
 assert.deepEqual(marketResults(snapshot.transactions).map(r=>r.kind),['freeAgent','blindBid'],'trades and plain releases are not bid results');
});

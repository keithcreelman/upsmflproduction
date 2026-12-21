import test from 'node:test';
import assert from 'node:assert/strict';
import {recordedHomeModel} from '../src/components/standings/home_verified.js';
const modelFixture=()=>({season:2026,throughWeek:14,rows:[{franchiseId:'0001',wins:8,losses:5,ties:1,pointsFor:1800.5}],
 matchups:[{week:13,franchiseA:'0001',franchiseB:'0002',pointsA:90,pointsB:80,resultA:'W',resultB:'L'},
 {week:14,franchiseA:'0001',franchiseB:'0002',pointsA:100,pointsB:110,resultA:'L',resultB:'W'},
 {week:14,franchiseA:'0003',franchiseB:'0001',pointsA:70,pointsB:100,resultA:'L',resultB:'W'},
 {week:14,franchiseA:'0004',franchiseB:'0005',pointsA:120,pointsB:120,resultA:'T',resultB:'T'}],
 rosters:{rows:[{franchiseId:'0001',rosterStatus:'ROSTER'},{franchiseId:'0001',rosterStatus:'INJURED_RESERVE'},{franchiseId:'0001',rosterStatus:'TAXI_SQUAD'},{franchiseId:'0002',rosterStatus:'ROSTER'}]},
 contracts:{rows:[{franchiseId:'0001',endSeason:2026},{franchiseId:'0001',endSeason:2027},{franchiseId:'0002',endSeason:2026}],summaries:[{franchiseId:'0001',gross:[21000],reportedSalary:18000,operativeRoom:null}]},
 playerScores:{lineups:[{franchiseId:'0001',week:14,players:[{status:'starter'},{status:'nonstarter'}]}]},
 draft:{inventory:[{holderFranchiseId:'0001',year:2027,olderRecordDiffers:true},{holderFranchiseId:'0001',year:2027,olderRecordDiffers:false},{holderFranchiseId:'0002',year:2027,olderRecordDiffers:false}]},
 market:{rows:[{locked:true},{locked:false}]}});
test('Home uses latest completed week, both opponent orientations, and franchise-scoped recorded values',()=>{
 const m=recordedHomeModel(modelFixture(),'0001');
 assert.deepEqual(m.mine.map(g=>[g.opponentId,g.ownPoints,g.opponentPoints,g.result]),[['0002',100,110,'L'],['0003',100,70,'W']]);
 assert.equal(m.otherGames.length,1);assert.equal(m.standing.pointsFor,1800.5);
 assert.deepEqual(m.roster,{active:1,ir:1,taxi:1,total:3});
 assert.equal(m.expiring,1);assert.equal(m.grossSalary,21000);assert.equal(m.reportedSalary,18000);
 assert.equal(m.capRoom,null);assert.equal(m.starters,1);assert.deepEqual(m.picks,{total:2,year:2027,olderDiffers:1});
 assert.deepEqual([m.freeAgents,m.locked],[2,1]);
});
test('Home with unavailable sources never turns unknown into zero or assumes an obligation',()=>{
 const s=modelFixture();delete s.rosters;delete s.contracts;delete s.draft;delete s.playerScores;delete s.market;
 const m=recordedHomeModel(s,'0001');
 for(const k of ['roster','expiring','grossSalary','reportedSalary','capRoom','starters','picks','freeAgents','locked'])assert.equal(m[k],null,k);
 assert.equal(recordedHomeModel(modelFixture(),'0002').picks.total,1);
 const empty=modelFixture();empty.market.rows=[];assert.equal(recordedHomeModel(empty,'0001').freeAgents,0);
});

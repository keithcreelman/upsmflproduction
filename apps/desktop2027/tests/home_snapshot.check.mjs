// Home on league data: facts are the franchise's own, unknown never becomes zero or "none", and the bracket path is the recorded one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {homeFacts} from '../src/components/home/home_league.js';
const ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const game=(week,a,b,pa,pb)=>({week,franchiseA:a,franchiseB:b,pointsA:pa??null,pointsB:pb??null,resultA:pa==null?null:pa>pb?'W':'L',resultB:pa==null?null:pa>pb?'L':'W'});
const fixture=()=>({season:2026,throughWeek:14,snapshotDate:'2026-12-22',rows:ids.map(franchiseId=>({franchiseId,wins:8,losses:5,ties:1,pointsFor:1800.5})),
 matchups:[game(14,'0001','0002',100,110)],seeds:{rows:ids.map((franchiseId,i)=>({franchiseId,seed:i<6?String(i+1):'H'+(i-5),order:i+1}))},
 postseason:{currentWeek:16,completed:[game(15,'0003','0006',120,90),game(15,'0004','0005',80,95)],upcoming:[game(16,'0002','0003'),game(16,'0001','0005'),game(16,'0004','0006')]},
 rosters:{rows:[{playerId:'1',franchiseId:'0003',rosterStatus:'ROSTER',name:'Player One',position:'QB',nflTeam:'BUF'},{playerId:'2',franchiseId:'0003',rosterStatus:'TAXI_SQUAD',name:'Player Two',position:'RB',nflTeam:'BUF'}]},
 injuries:{snapshotDate:'2026-12-22',rows:[{playerId:'1',status:'Questionable',detail:'Knee'},{playerId:'2',status:'Out',detail:'Ankle'}]},
 playerScores:{throughWeek:14,rows:[],lineups:[{franchiseId:'0003',week:14,players:[{playerId:'1',status:'starter',points:20},{playerId:'2',status:'nonstarter',points:1}]}]}});
test('Home shows the franchise’s own week, path and newest recorded lineup',()=>{
 const f=homeFacts(fixture(),'0003');
 assert.equal(f.week,16);assert.equal(f.game.id,'g3');assert.deepEqual(f.path.games.map(g=>g.week),[15,16]);
 assert.equal(f.game.status,'open');assert.ok(f.game.slots.every(x=>x.points===null&&x.result===null));
 assert.equal(homeFacts(fixture(),'0001').path.games.length,1);   // a bye team's first game is the semifinal
 assert.equal(f.starterWeek,14);assert.deepEqual(f.hurtStarters.map(p=>p.id),['1']);assert.equal(f.hurt.length,2);assert.equal(f.active,1);
});
test('Home with missing sources says unknown, never zero, clear or none',()=>{
 const s=fixture();for(const k of ['rosters','injuries','seeds','postseason'])delete s[k];
 const f=homeFacts(s,'0003');
 for(const k of ['path','hurt','hurtStarters','active','expiring','moves','holder','owned'])assert.equal(f[k]??null,null,k);
 assert.equal(f.cap.room,null);assert.ok(f.cap.missing.length);assert.equal(f.week,14);
});

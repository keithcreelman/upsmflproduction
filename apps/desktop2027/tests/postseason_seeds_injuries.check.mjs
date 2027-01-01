// Postseason, seeds, injuries and the views that show them. Synthetic data only.
import {hawktuahOrder} from '../scripts/lib/hawktuah_order.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS} from './lib/pins_fixture.mjs';
import {reconcilePostseason} from '../scripts/lib/postseason_snapshot.mjs';
import {reconcileInjuries} from '../scripts/lib/injuries_snapshot.mjs';
import {reconcileSeeds,reconcileSeedDetail,expectedPairs} from '../scripts/lib/seeds_snapshot.mjs';
import {standingsRows} from '../src/components/standings/standings_verified.js';
import {snapshotDateLabel} from '../src/format/index.js';
import {PINS} from '../scripts/lib/source_pins.mjs';
import {render} from '../scripts/pin_snapshot.mjs';
import fs from 'node:fs';
const P={...FIXTURE_PINS,rosterWeek:16};
const ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const played=(a,x,b,y)=>({franchise:[{id:a,score:x.toFixed(1),result:x>y?'W':'L'},{id:b,score:y.toFixed(1),result:y>x?'W':'L'}]});
const open=(a,b)=>({franchise:[{id:a,result:'T',spread:'1'},{id:b,result:'T',spread:'-1'}]});
function posts(){
 const w15=[played('0003',90,'0006',80),played('0004',70,'0005',75),played('0009',60,'0012',50),played('0010',40,'0011',30)];
 const w16=[open('0001','0005'),open('0002','0003'),open('0004','0006'),open('0007','0010'),open('0008','0009'),open('0011','0012')];
 const weeks=[{week:'15',matchup:w15},{week:'16',matchup:w16},{week:'17'}];
 return {schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:structuredClone(weeks).map(w=>({...w,...(w.matchup?{matchup:w.matchup.map(m=>({...m,regularSeason:'0'}))}:{})}))}}};
}
test('postseason: finals carry scores; the open week carries pairings only, never a tie or a zero',()=>{
 const p=reconcilePostseason(posts(),P);
 assert.equal(p.completed.length,4);assert.equal(p.upcoming.length,6);assert.equal(p.currentWeek,16);
 assert.ok(p.upcoming.every(g=>Object.keys(g).join()==='week,franchiseA,franchiseB'));
 assert.deepEqual(p.completed[0],{week:15,franchiseA:'0003',franchiseB:'0006',pointsA:90,pointsB:80,resultA:'W',resultB:'L'});
 for(const mutate of [r=>r.schedule.schedule.weeklySchedule[0].matchup.pop(),r=>r.schedule.schedule.weeklySchedule[0].matchup[0].franchise[0].score='91.0',
  r=>r.weeklyResults.allWeeklyResults.weeklyResults[0].matchup[0].regularSeason='1',r=>{for(const w of [r.schedule.schedule.weeklySchedule,r.weeklyResults.allWeeklyResults.weeklyResults])w[0].matchup[0].franchise[0].result='T';},
  r=>{for(const w of [r.schedule.schedule.weeklySchedule,r.weeklyResults.allWeeklyResults.weeklyResults])w[1].matchup[1].franchise[0].id='0001';}]){
  const r=posts();mutate(r);assert.throws(()=>reconcilePostseason(r,P),/refused/);
 }
});
// Franchise 0001 outscores 0002, and so on, every week, so All-Play order is the ID order. Each division is won by its lowest ID.
function season(){
 const matchups=[];
 for(let week=1;week<=14;week++)for(let i=0;i<6;i++)matchups.push({week,franchiseA:ids[i],franchiseB:ids[i+6],pointsA:200-i,pointsB:194-i,resultA:'W',resultB:'L'});
 const division=['00','01','02','03','00','01','02','03','00','01','02','03'];
 return [{league:{league:{standingsSort:'PCT,DIVPCT,H2H,PTS,ALL_PLAY_PCT,PWR,',divisions:{count:'4'},franchises:{franchise:ids.map((id,i)=>({id,division:division[i]}))}}}},
  {season:2026,throughWeek:14,matchups,postseason:reconcilePostseason(posts(),P)}];
}
test('seeds: 1-6 then H1-H6 by the league rules, and they must reproduce both weeks of published pairings',()=>{
 const s=reconcileSeeds(...season(),P);
 assert.deepEqual(s.rows.map(r=>r.franchiseId),ids);assert.deepEqual(s.rows.map(r=>r.seed),['1','2','3','4','5','6','H1','H2','H3','H4','H5','H6']);
 assert.equal(s.pairingWeeksChecked,2);assert.deepEqual([s.rows[0].allPlayWins,s.rows[0].allPlayLosses,s.rows[11].allPlayWins],[154,0,0]);
 for(const mutate of [(r,s)=>{const g=s.postseason.completed;[g[0].franchiseB,g[1].franchiseB]=[g[1].franchiseB,g[0].franchiseB];},(r,s)=>{const g=s.postseason.upcoming;[g[0].franchiseB,g[1].franchiseB]=[g[1].franchiseB,g[0].franchiseB];},
  r=>r.league.league.franchises.franchise[0].division='01',(r,s)=>s.matchups.pop()]){
  const [r,snap]=season(),copy=structuredClone(snap);mutate(r,copy);assert.throws(()=>reconcileSeeds(r,copy,P),/refused/);
 }
});
test('seed detail: two byes, two more division winners, two wild cards, and the step that placed each team',()=>{
 const {rows}=reconcileSeedDetail(...season());
 assert.deepEqual(rows.map(r=>r.franchiseId),ids);assert.deepEqual(rows.slice(0,4).map(r=>[r.division,r.divisionRank,r.place]),[['A',1,'bye'],['B',1,'bye'],['C',1,'divisionWinner'],['D',1,'divisionWinner']]);
 assert.deepEqual(rows.slice(4,7).map(r=>r.place),['wildCard','wildCard','outside']);assert.equal(rows[0].belowBecause,null);assert.ok(rows.slice(1).every(r=>r.belowBecause==='all_play'));
});
test('H1 to H6 go by All-Play %, then points scored, never by overall record; level on both is refused',()=>{
 const six=['a','b','c','d','e','f'],week=(w,xs)=>six.map((id,i)=>[w+'|'+id,{team_score:xs[i]}]);
 // a and b split the two weeks, so they are level on All-Play; b scored more, so b is first whatever their records are.
 const level=new Map([...week(1,[100,90,50,40,30,20]),...week(2,[90,110,50,40,30,20])]),r=hawktuahOrder(six,level,2);
 assert.deepEqual(r.order,['b','a','c','d','e','f']);assert.equal(r.steps.get('a'),'points_for');assert.equal(r.steps.get('c'),'all_play');
 assert.throws(()=>hawktuahOrder(six,new Map([...week(1,[100,90,50,40,30,20]),...week(2,[90,100,50,40,30,20])]),2),/refused/);
});
test('seeds refuse to settle a tie the league rules leave open',()=>{
 const [r,s]=season(),copy=structuredClone(s);
 // Seeds 1 and 2 (both division winners) level on All-Play: each outscores the other in seven weeks.
 for(const g of copy.matchups)if(g.week%2){if(g.franchiseA==='0001')g.pointsA=199;if(g.franchiseA==='0002')g.pointsA=200;}
 assert.throws(()=>reconcileSeeds(r,copy,P),/not settled/);
});
test('bracket shape: 3v6 and 4v5 first; then seed 1 meets the lowest seed left',()=>{
 const side=['a','b','c','d','e','f'],W=new Map([['c','L'],['f','W'],['d','W'],['e','L']]);
 assert.deepEqual(expectedPairs(side).one,['c|f','d|e']);assert.deepEqual(expectedPairs(side,W).two,['a|f','b|d','c|e']);
});
test('injuries: players on UPS rosters and UPS free agents only, exact fields, unknown status or duplicate refuses',()=>{
 const snap={rosters:{rows:[{playerId:'1'},{playerId:'2'}]}},raw=()=>({injuries:{injury:Array.from({length:120},(_,i)=>({id:String(i+1),status:'Questionable',details:'Knee',exp_return:'Dec 27, 2026'}))}});
 const out=reconcileInjuries(raw(),snap,P);
 assert.deepEqual(out.rows,[{playerId:'1',status:'Questionable',detail:'Knee',expectedReturn:'Dec 27, 2026'},{playerId:'2',status:'Questionable',detail:'Knee',expectedReturn:'Dec 27, 2026'}]);
 assert.deepEqual(reconcileInjuries(raw(),{...snap,market:{rows:[{playerId:'7'},{playerId:'900'}]}},P).rows.map(r=>r.playerId),['1','2','7'],'a free agent’s listing is kept; one who isn’t listed gets none');
 for(const mutate of [r=>r.injuries.injury[0].status='Fine',r=>r.injuries.injury[5].id='1',r=>r.injuries.injury[0].details='<b>',r=>r.injuries.injury.length=50]){const r=raw();mutate(r);assert.throws(()=>reconcileInjuries(r,snap,P),/refused/);}
});
test('standings view: seed order when seeds exist, franchise order and no ranking claim without them',()=>{
 const rows=[{franchiseId:'0001',wins:1},{franchiseId:'0002',wins:2}];
 assert.deepEqual(standingsRows({rows}).map(r=>r.franchiseId),['0001','0002']);
 assert.deepEqual(standingsRows({rows,seeds:{rows:[{franchiseId:'0002',seed:'1'},{franchiseId:'0001',seed:'2'}]}}).map(r=>[r.seed,r.franchiseId,r.wins]),[['1','0002',2],['2','0001',1]]);
});
test('snapshot date label; the pins file is exactly what the generator writes',()=>{
 assert.equal(snapshotDateLabel('2026-12-02'),'Dec 2, 2026');for(const v of [null,'','2026-13-02','Dec 2'])assert.equal(snapshotDateLabel(v),'Not available');
 assert.equal(fs.readFileSync(new URL('../scripts/lib/source_pins.mjs',import.meta.url),'utf8'),render(JSON.parse(JSON.stringify(PINS))));assert.ok(Object.isFrozen(PINS.totals));
});

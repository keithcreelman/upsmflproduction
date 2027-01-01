// How points were earned, from MFL's own report. The answers are real ones, read once on December 24, 2026 and saved (tests/fixtures/nfl_answers.json);
// "official" beside each is the score MFL's weekly export has for the same player and week. Expected words and sums are worked out by hand from the league's scoring rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pointsFrom,checkPoints,statWords,rulesFrom} from '../src/data/points_earned.js';
const real=JSON.parse(readFileSync(new URL('./fixtures/nfl_answers.json',import.meta.url),'utf8')),find=(id,week)=>real.earned.find(e=>e.answer.player_id===id&&Number(e.answer.week)===week);
const read=(id,week)=>pointsFrom(find(id,week).answer,{playerId:id,week,season:2026});
test('every saved report reads, and its lines add up to what MFL says they do',()=>{
 for(const e of real.earned){const week=Number(e.answer.week),r=pointsFrom(e.answer,{playerId:e.answer.player_id,week,season:2026});assert.ok(r,e.answer.player_id);assert.equal(Math.round(r.lines.reduce((n,l)=>n+l.points*100,0)),Math.round(e.answer.subtotal*100));}
});
test('a quarterback’s week, line by line, by the league’s rules',()=>{
 const r=read('15698',15);
 // 327 yards at a tenth for every 2.5 is 13.0 or 13.1 (MFL rounds up), plus 1 for reaching 300; 14 sack yards cost 1.4; three touchdowns are 6, 6 and 7 (50 yards or more); 15 first downs at 0.2
 assert.deepEqual(r.lines.map(l=>[l.words,l.points]),[['1 interception thrown',-2],['14 yards lost on sacks',-1.4],['327 passing yards',13.1],['Bonus for 327 passing yards',1],['15 rushing yards',1.5],['1 fumble lost',-2],['6-yard passing touchdown',6],['6-yard passing touchdown',6],['50-yard passing touchdown',7],['15 first downs',3]]);
 assert.equal(r.total,32.2);assert.equal(checkPoints(r,find('15698',15).official),'same');
});
test('a pass caught from the other team and one thrown to it are never confused; kickers, punters and defenders read plainly',()=>{
 const words=(id,w)=>read(id,w).lines.map(l=>l.words);
 assert.ok(words('15835',15).includes('1 interception caught'));assert.ok(words('16582',12).includes('2 interceptions thrown'));assert.equal(statWords('2 Interceptions',8),'2 interceptions caught');
 assert.deepEqual(words('8851',9),['2 extra points','31-yard field goal','38-yard missed field goal']);assert.ok(words('12860',2).includes('58-yard missed field goal'),'a miss that costs nothing is still something that happened');
 assert.deepEqual(words('13791',15),['4 punts inside the 20','50.4 yards a punt']);assert.deepEqual(words('13214',15),['3 tackles for a loss','4 tackles','3 sacks','4 quarterback hits','1 pass defended']);
 assert.ok(!words('13130',15).some(x=>/^0 /.test(x)),'"0 fumbles lost" is not a line');assert.equal(statWords('1 Something New'),'1 Something New','MFL’s own words when there are none here');
});
test('the lines are the whole answer only when they add up to MFL’s score',()=>{
 for(const e of real.earned){const week=Number(e.answer.week);if(e.official===null)continue;const r=pointsFrom(e.answer,{playerId:e.answer.player_id,week,season:2026});
  // one real case differs: MFL's score is 13.5 and its report adds up to 13
  assert.equal(checkPoints(r,e.official),e.answer.player_id==='16664'?'differs':'same',e.answer.player_id);}
 const r=read('16664',15);assert.deepEqual([r.total,find('16664',15).official],[13,13.5]);assert.equal(checkPoints(r,13.5,{live:true}),'moving');assert.equal(checkPoints(r,null),'unchecked');
});
test('no game, no play yet and no answer are three things, and none is zero points',()=>{
 const bye=read('15698',8),ahead=read('15698',16);assert.deepEqual([bye.bye,bye.lines.length],[true,0]);assert.equal(ahead.bye,false);
 assert.equal(checkPoints(bye,null),'bye');assert.equal(checkPoints(ahead,null),'none');assert.equal(checkPoints(null,12),'none');assert.equal(checkPoints(ahead,6.2),'differs','MFL has points and the report has none');assert.equal(checkPoints(ahead,6.2,{live:true}),'moving');
 assert.equal(checkPoints(ahead,0),'none');
});
test('an answer for someone else, another week or season, or one that doesn’t add up, is refused',()=>{
 const a=find('15698',15).answer,ask={playerId:'15698',week:15,season:2026},no=over=>assert.equal(pointsFrom({...a,...over},ask),null,JSON.stringify(over).slice(0,60));
 for(const over of [{ok:false},{found:false},{player_id:'1'},{week:'14'},{year:'2025'},{lines:null},{lines:[{points:'x',stat:'1 Tackles'}]},{subtotal:null},{subtotal:31},{lines:a.lines.slice(1)}])no(over);assert.equal(pointsFrom(null,ask),null);
});
test('the league’s scoring settings by position, every rule kept',()=>{
 const r=rulesFrom(real.rules,2026),of=(pos,code)=>r.byPosition[pos].filter(x=>x.code===code).map(x=>[x.when,x.worth]);
 assert.deepEqual([of('WR','CC'),of('RB','CC'),of('TE','CC')],[[[null,'1 point each']],[[null,'0.8 points each']],[[null,'1.5 points each']]]);
 assert.deepEqual(of('QB','PY'),[[null,'0.1 points for every 2.5'],['300–374','1 point'],['375–424','2 points'],['425+','3 points']]);assert.deepEqual(of('QB','IN').map(x=>x[1]),['−2 points each']);assert.deepEqual(of('QB','TSY').map(x=>x[1]),['−0.1 points each']);
 assert.deepEqual([of('DL','TK')[0][1],of('LB','TK')[0][1],of('DB','TK')[0][1]],['1.5 points each','1 point each','1.3 points each']);
 assert.deepEqual(of('PK','MG').map(x=>x[1]),['−0.1 for each yard under 45','0 points'],'a 38-yard miss cost 0.7 in the saved report');
 const kept=new Set(Object.values(r.byPosition).flat().map(x=>x.code));assert.deepEqual([...new Set(real.rules.rules.map(x=>x.code))].filter(c=>!kept.has(c)),[]);
 for(const bad of [{ok:false},{rules:[]},{year:'2025'}])assert.equal(rulesFrom({...real.rules,...bad},2026),null);
});

// Clinching and elimination: held against how the seasons really ended, against thousands of other endings, and against MFL's own seeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {APP} from './lib/files.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {clinchModule,CLINCH_FILE,CLINCH_SOURCE} from '../scripts/lib/clinch_copy.mjs';
import {analyze} from '../src/components/standings/clinch_core.js';
import {clinching,clinchingByWeek,seasonFor,Clinching} from '../src/components/standings/clinching.js';
import {PAST_SEASONS} from '../src/data/past_seasons.js';
const S=readPinnedProjection(APP),draw=fn=>onPage(()=>{document.documentElement={classList:{contains:n=>n==='ups-theme-dark'},dataset:{}};return read(fn());});
/** Six finished seasons with every pairing and score, four divisions and MFL's own seeds. */
const SEASONS=PAST_SEASONS.seasons.filter(s=>s.season>=2020).map(s=>[s,{teams:s.rows.map(r=>({id:r.id,division:r.division})),scores:new Map(s.rows.map(r=>[r.id,r.scores])),pairings:s.pairings,last:s.weeks}]);
/** The same season seen after some weeks: no later score is there to look at. */
const seenAfter=(x,k)=>({...x,scores:new Map([...x.scores].map(([id,v])=>[id,v.slice(0,k)]))});
test('the copy is the league’s own calculation, unchanged',()=>{
 assert.equal(fs.readFileSync(CLINCH_FILE,'utf8'),clinchModule(fs.readFileSync(CLINCH_SOURCE,'utf8')));
 const own=createRequire(import.meta.url)(CLINCH_SOURCE).analyze,team=(fid,division,w,ap)=>({fid,division,h2h:{w,l:20-w,t:0},ap:{w:ap,l:110-ap,t:0}}),input={teams:Array.from({length:12},(_,i)=>team('000'+i,String(i%4),(i*7)%19,(i*37)%101)),h2hGames:Object.fromEntries(Array.from({length:12},(_,i)=>['000'+i,23])),apGamesLeft:22};
 assert.deepEqual(analyze(input),own(input));
});
test('six past seasons, every week: nothing called clinched or eliminated was contradicted by how the season ended',()=>{
 assert.deepEqual(SEASONS.map(([s])=>s.season),[2020,2021,2022,2023,2024,2025]);let early=0;
 for(const [s,x] of SEASONS){
  const seed=new Map(s.rows.map(r=>[r.id,r.seed])),field=id=>/^[1-6]$/.test(seed.get(id)),bye=id=>/^[12]$/.test(seed.get(id));
  for(let k=1;k<=s.weeks;k++){
   const now=clinching(seenAfter(x,k),k);assert.ok(now,s.season+' Week '+k);
   for(const [id,c] of now){const at=s.season+' Week '+k+' '+id;
    if(c.spot==='in')assert.ok(field(id),at);if(c.spot==='out')assert.ok(!field(id),at);if(c.bye==='in')assert.ok(bye(id),at);if(c.bye==='out')assert.ok(!bye(id),at);
    if(c.division==='in'&&k<s.weeks)early++;if(c.bye==='in')assert.equal(c.division,'in',at);
   }
  }
  // the finished season: MFL's own field and byes, with nothing left open and nothing tied
  const end=clinching(x,s.weeks);
  assert.deepEqual([...end].filter(([,c])=>c.spot==='in').map(([id])=>id).sort(),s.rows.filter(r=>field(r.id)).map(r=>r.id).sort(),String(s.season));
  assert.deepEqual([...end].filter(([,c])=>c.bye==='in').map(([id])=>id).sort(),s.rows.filter(r=>bye(r.id)).map(r=>r.id).sort(),String(s.season));
  const won=[...end].filter(([,c])=>c.division==='in').map(([id])=>s.rows.find(r=>r.id===id).division);assert.equal(new Set(won).size,4);assert.equal(won.length,4);
  assert.ok([...end.values()].every(c=>![c.spot,c.division,c.bye].some(v=>v==='open'||v==='tied')&&!c.with.length));
 }
 assert.ok(early>10,'some titles were won before the last week');
});
test('once a place is settled it stays settled, and a few weeks are pinned',()=>{
 const pinned={};
 for(const [s,x] of SEASONS){const before=new Map();
  for(let k=1;k<=s.weeks;k++)for(const [id,c] of clinching(seenAfter(x,k),k))for(const kind of ['spot','division','bye']){const was=before.get(id+kind);if(was)assert.equal(c[kind],was,s.season+' '+id+' '+kind+' Week '+k);if(['in','out'].includes(c[kind]))before.set(id+kind,c[kind]);}
  const w=clinchingByWeek(x,s.weeks).weeks;pinned[s.season]=[Math.min(...[...w].filter(([id])=>/^[1-6]$/.test(s.rows.find(r=>r.id===id).seed)).map(([,v])=>v.spot)),Math.min(...[...w].filter(([id])=>/^H/.test(s.rows.find(r=>r.id===id).seed)).map(([,v])=>v.spot))];
 }
 assert.deepEqual(pinned,{2020:[9,11],2021:[11,12],2022:[11,11],2023:[12,11],2024:[13,10],2025:[12,12]});   // [first spot clinched, first team out]
});
test('no ending of the weeks left can break a claim: tried with thousands of made-up endings',()=>{
 let a=20261225;const rnd=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};let claims=0;
 for(const [s,x] of SEASONS)for(const left of [1,2,3]){const k=s.weeks-left,now=clinching(seenAfter(x,k),k);
  for(let n=0;n<60;n++){
   // endings that push hard: a few teams run away with every week, the others collapse, and some weeks are level
   const hot=new Set(x.teams.filter(()=>rnd()<.4).map(t=>t.id)),flat=rnd()<.15,scores=new Map([...x.scores].map(([id,v])=>[id,[...v.slice(0,k),...Array.from({length:left},()=>flat?200:Math.round((hot.has(id)?300:100)+rnd()*90))]]));
   for(const [id,c] of clinching({...x,scores},s.weeks))for(const kind of ['spot','division','bye']){const was=now.get(id)[kind];if(was==='open')continue;claims++;assert.equal(c[kind],was,s.season+' '+id+' '+kind+', '+left+' left');}
  }}
 assert.ok(claims>5000,String(claims));
});
test('a tie no step settles is said, and a tie the rules do settle is settled',()=>{
 // Twelve teams, one week, everyone level: no division, wild card or bye can be named.
 const teams=Array.from({length:12},(_,i)=>({id:'T'+i,division:'D'+i%4})),pairings=[[1,'T0','T4'],[1,'T8','T1'],[1,'T5','T9'],[1,'T2','T6'],[1,'T10','T3'],[1,'T7','T11']],flat={teams,pairings,last:1,scores:new Map(teams.map(t=>[t.id,[100]]))};
 const level=clinching(flat,1);for(const c of level.values()){assert.equal(c.division,'tied');assert.equal(c.spot,'tied');assert.ok(c.with.length>=2);}
 // Two teams level for the last wild card on All-Play and points, who never met: tied. After one beat the other, that one is in.
 const x={teams:[['W0','A'],['L0','A'],['M0','A'],['W1','B'],['L1','B'],['M1','B'],['W2','C'],['L2','C'],['M2','C'],['W3','D'],['L3','D'],['M3','D']].map(([id,division])=>({id,division})),last:2,scores:new Map(Object.entries({W0:[200,200],W1:[190,190],W2:[180,180],W3:[170,170],L0:[160,160],L1:[150,140],L2:[140,150],L3:[90,90],M0:[80,80],M1:[70,70],M2:[60,60],M3:[50,50]}))};
 const base=['0','1','2','3'].flatMap(d=>[1,2].flatMap(w=>[[w,'W'+d,'M'+d],[w,'L'+d,'M'+d]]));   // every W and L beats its own M; the W has more points
 const apart=clinching({...x,pairings:base},2);
 assert.deepEqual([apart.get('L1').spot,apart.get('L2').spot,apart.get('L1').with],['tied','tied',['L2']]);assert.equal(apart.get('L0').spot,'in');assert.equal(apart.get('L3').spot,'out');
 const met=clinching({...x,pairings:[...base,[1,'L1','L2']]},2);
 assert.deepEqual([met.get('L1').spot,met.get('L2').spot],['in','out']);
});
test('two division winners level on All-Play for the last bye: points scored decide, and level points stay the commissioner’s',()=>{
 // Each week L beats M in its division and W beats both. W1 and W2 trade places for second and third, so their All-Play is the same.
 const teams=['A','B','C','D'].flatMap((d,i)=>['W','L','M'].map(k=>({id:k+i,division:d}))),pairings=[0,1,2,3].flatMap(d=>[1,2].flatMap(w=>[[w,'W'+d,'M'+d],[w,'L'+d,'M'+d]]));
 const low=Object.fromEntries([0,1,2,3].flatMap(i=>[['L'+i,[90-i,90-i]],['M'+i,[50-i,50-i]]])),end=(w1,w2)=>clinching({teams,pairings,last:2,scores:new Map(Object.entries({W0:[200,200],W1:w1,W2:w2,W3:[100,100],...low}))},2);
 const parted=end([180,170],[175,176]);assert.deepEqual(['W0','W1','W2','W3'].map(id=>parted.get(id).bye),['in','out','in','out']);
 const level=end([180,170],[170,180]);assert.deepEqual([level.get('W1').bye,level.get('W2').bye,level.get('W1').with],['tied','tied',['W2']]);assert.equal(level.get('W0').bye,'in');
});
test('this season by week, a season under way, and what isn’t known',()=>{
 const {season,through}=seasonFor(S),found=clinchingByWeek(season,through);assert.equal(through,14);
 const seed=new Map(S.seeds.rows.map(r=>[r.franchiseId,r]));for(const [id,c] of found.now){assert.equal(c.spot,seed.get(id).order<=6?'in':'out',id);assert.equal(c.bye,seed.get(id).order<=2?'in':'out',id);assert.equal(c.division,S.seedDetail.rows.find(r=>r.franchiseId===id).divisionRank===1?'in':'out',id);}
 const page=draw(()=>Clinching(S,'0008'));assert.match(page,/The regular season is over/);assert.match(page,/after Week\s14/);assert.doesNotMatch(page,/Still open|Tied/);
 // the same season as it stood after Week 11, with its schedule: some places settled, others open, no seeds yet
 const cut=11,schedule={lastRegularWeek:14,games:S.matchups.filter(g=>g.week>cut).map(({week,franchiseA,franchiseB})=>franchiseA<franchiseB?{week,franchiseA,franchiseB}:{week,franchiseA:franchiseB,franchiseB:franchiseA})};
 const then={...S,throughWeek:cut,matchups:S.matchups.filter(g=>g.week<=cut),seeds:null,seedDetail:null,postseason:null,schedule},league={teams:S.seedDetail.rows.map(r=>({id:r.franchiseId,division:r.division}))};
 const during=draw(()=>Clinching(then,'0008',{league}));assert.match(during,/Through Week 11, with 3 weeks of the regular season left/);assert.match(during,/Still open/);
 assert.match(draw(()=>Clinching(then,'0008')),/Not available here\. It needs the divisions/);
 assert.match(draw(()=>Clinching({...then,schedule:{...schedule,games:schedule.games.filter(g=>g.week<14)}},'0008',{league})),/Not available here/);
});

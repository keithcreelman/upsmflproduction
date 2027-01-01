// "If the season ended today": the order by the league's rules, and what is called certain before the last regular week is final.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import {league} from './lib/playoffs_league.mjs';
import {APP} from './lib/files.mjs';
import * as M from '../src/components/game_day/playoffs/model.js';
import {ifToday,placesToday,standsToday} from '../src/components/game_day/playoffs/if_today.js';
const {ids}=league();
// the released site's own rules, run as they are
const released=(()=>{const box={module:{exports:{}}};vm.runInNewContext(readFileSync(join(APP,'../../site/shared/standings_clinch.js'),'utf8'),box);return box.module.exports.analyze;})();
const divisionsOf=Object.fromEntries(ids.map((id,i)=>[id,'ABCD'[i%4]]));
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
/** A made-up regular season: every team plays one game a week, and scores come from its own strength. weeks: how many of the 14 are final. */
function season(weeks,{level=null}={}){
 const power=new Map(ids.map(id=>[id,150+random()*60])),matchups=[],games=[];
 for(let week=1;week<=14;week++){
  const order=[...ids].sort(()=>random()-.5),pts=new Map(ids.map(id=>[id,level??Math.round((power.get(id)+random()*70)*10)/10]));
  for(let i=0;i<12;i+=2){const [a,b]=[order[i],order[i+1]].sort(),x=pts.get(a),y=pts.get(b),r=(x,y)=>x>y?'W':x<y?'L':'T';
   if(week<=weeks)matchups.push({week,franchiseA:a,franchiseB:b,pointsA:x,pointsB:y,resultA:r(x,y),resultB:r(y,x)});else games.push({week,franchiseA:a,franchiseB:b});}
 }
 const rows=ids.map(franchiseId=>{const own=matchups.filter(g=>[g.franchiseA,g.franchiseB].includes(franchiseId)),n=v=>own.filter(g=>(g.franchiseA===franchiseId?g.resultA:g.resultB)===v).length;
  return {franchiseId,wins:n('W'),losses:n('L'),ties:n('T'),pointsFor:Math.round(own.reduce((s,g)=>s+(g.franchiseA===franchiseId?g.pointsA:g.pointsB),0)*10)/10,pointsAgainst:0};});
 return {season:2026,snapshotDate:'2026-12-08',sourceCommitUtc:'2026-12-08T12:00:00Z',throughWeek:weeks,rows,matchups,schedule:{lastRegularWeek:14,games},transactions:{rows:[]},draft:{inventory:[]}};
}
/** Finish a season with new scores for the weeks left. */
function finish(s){
 const out=structuredClone(s);for(const g of s.schedule.games){const x=Math.round((130+random()*120)*10)/10,y=Math.round((130+random()*120)*10)/10;out.matchups.push({...g,pointsA:x,pointsB:y,resultA:x>y?'W':x<y?'L':'T',resultB:y>x?'W':y<x?'L':'T'});
  for(const [id,p,w] of [[g.franchiseA,x,x>y],[g.franchiseB,y,y>x]]){const r=out.rows.find(r=>r.franchiseId===id);r.pointsFor=Math.round((r.pointsFor+p)*10)/10;if(x===y)r.ties++;else r[w?'wins':'losses']++;}}
 out.throughWeek=13;   // the order is read the same way whatever week it is
 return out;
}
const record=(s,id,all)=>{const r={w:0,l:0,t:0};if(!all){const x=s.rows.find(r=>r.franchiseId===id);return {w:x.wins,l:x.losses,t:x.ties};}
 for(let week=1;week<=s.throughWeek;week++){const pts=new Map(s.matchups.filter(g=>g.week===week).flatMap(g=>[[g.franchiseA,g.pointsA],[g.franchiseB,g.pointsB]]));for(const [o,p] of pts)if(o!==id){const own=pts.get(id);r[own>p?'w':own<p?'l':'t']++;}}return r;};

test('what is called certain agrees with the released site’s clinching rules: never more than they allow, and all of it one week out',()=>{
 let seen={x:0,z:0,e:0,y:0};
 for(let n=0;n<160;n++){const weeks=[9,11,12,13][n%4],s=season(weeks),t=ifToday(s,divisionsOf);assert.ok(t);
  const r=released({teams:ids.map(id=>({fid:id,division:divisionsOf[id],h2h:record(s,id),ap:record(s,id,true)})),h2hGames:Object.fromEntries(ids.map(id=>[id,14])),apGamesLeft:11*(14-weeks)});assert.equal(r.status,'ok',r.reason);
  for(const id of ids){const mine=t.sure.get(id),theirs=r.byFid[id];
   for(const k of ['x','y','z','e']){if(mine[k]){seen[k]++;assert.ok(theirs[k],`${k} for ${id} with ${weeks} weeks final`);}if(weeks===13&&theirs[k])assert.ok(mine[k],`${k} missed for ${id}`);}
   if(mine.reach)assert.ok(!theirs.e);}
 }
 for(const k of ['x','y','z','e'])assert.ok(seen[k]>20,k);
});
test('a certain place still holds after the season is played out, over and over',()=>{
 for(let n=0;n<60;n++){const s=season(13),t=ifToday(s,divisionsOf);
  for(let k=0;k<25;k++){const end=ifToday(finish(s),divisionsOf);if(end.open.length)continue;
   for(const id of ids){const c=t.sure.get(id),up=end.seeds.championship,low=end.seeds.hawktuah,places=placesToday(t,id);
    if(c.x)assert.ok(up.includes(id));if(c.z)assert.ok(up.indexOf(id)<2&&up.includes(id));if(c.e)assert.ok(low.includes(id));if(c.low)assert.ok(low.indexOf(id)<2&&low.includes(id));
    if(places)assert.equal(up.includes(id)?7:1,places[0]>=7?7:1);}}}
});
test('the order: four division winners, the best two by All-Play on a bye, then All-Play and Points For; H1 to H6 the same way',()=>{
 for(let n=0;n<40;n++){const s=season(12),t=ifToday(s,divisionsOf),ap=id=>{const r=record(s,id,true);return r.w+r.t/2;},pf=id=>s.rows.find(r=>r.franchiseId===id).pointsFor;if(t.open.length)continue;
  assert.deepEqual([...t.seeds.championship,...t.seeds.hawktuah].sort(),[...ids].sort());
  for(const list of [t.seeds.championship.slice(0,2),t.seeds.championship.slice(2),t.seeds.hawktuah])for(let i=1;i<list.length;i++)assert.ok(ap(list[i-1])>ap(list[i])||ap(list[i-1])===ap(list[i])&&pf(list[i-1])>=pf(list[i]));
  for(const d of 'ABCD'){const own=ids.filter(id=>divisionsOf[id]===d),best=Math.max(...own.map(id=>record(s,id).w));assert.ok(own.some(id=>record(s,id).w===best&&t.seeds.championship.includes(id)));}}
});
test('teams the rules leave level are named, and nothing is certain about them',()=>{
 const t=ifToday(season(13,{level:100}),divisionsOf);assert.ok(t.open.length>0);assert.ok([...t.sure.values()].every(c=>!c.x&&!c.z&&!c.e));
});
test('without divisions, before Week 1 is final, or once the seeds are set, there is no such view',()=>{
 const s=season(13);assert.equal(ifToday(s,null),null);assert.equal(ifToday(s,{...divisionsOf,[ids[0]]:undefined}),null);assert.equal(ifToday({...s,seeds:{rows:[]}},divisionsOf),null);
 assert.equal(ifToday({...s,throughWeek:0,matchups:[],rows:s.rows.map(r=>({...r,wins:0,losses:0,ties:0,pointsFor:0}))},divisionsOf),null);
 assert.equal(M.currentView(s,ids[0],0).ifNow,null);
});
test('without the schedule nothing is said about a division, and the weeks left are still counted',()=>{
 for(let n=0;n<40;n++){const {schedule,...s}=season(12+n%2),t=ifToday(s,divisionsOf);assert.equal(t.weeksLeft,2-n%2);
  const r=released({teams:ids.map(id=>({fid:id,division:divisionsOf[id],h2h:record(s,id),ap:record(s,id,true)})),h2hGames:null,apGamesLeft:11*(2-n%2)});
  for(const id of ids){const mine=t.sure.get(id);assert.equal(mine.y||mine.z,false);for(const k of ['x','e'])if(mine[k])assert.ok(r.byFid[id][k],k);}}
});
test('the page’s view: projected games only, no score, winner, prize or game to watch, and pick places only where they are certain',()=>{
 const s=season(13),v=M.currentView(s,ids[0],0,{divisions:divisionsOf}),places=M.firstRoundPlaces(v);assert.equal(v.sides,null);assert.equal(v.moment,'seeds');
 for(const k of M.KEYS){const side=v.ifNow[k];assert.deepEqual(['g1','g2'].map(g=>side.games[g].status),['proj','proj']);assert.ok(Object.values(side.games).every(g=>g.winner===null&&g.slots.every(x=>x.points==null)));}
 assert.deepEqual(M.gamesToWatch(v,ids[0]),[]);assert.ok(M.payoutRows(v).every(r=>r.team===null));assert.equal(M.draftRows(v).length,12);
 for(const id of ids){const c=v.today.sure.get(id);assert.equal(places.get(id).places===null,!c.x&&!c.e);assert.equal(places.get(id).state,places.get(id).places?'open':'either');assert.ok(standsToday(v.today,id).length>5);}
 const path=M.pathOf(v,ids[0]);assert.equal(path.steps.length,3);
});

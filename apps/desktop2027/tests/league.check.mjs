import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay,sampleBracket,REPORTS,REPORT_CATEGORIES,WEEKS} from '../src/data/sim_league.js';
test('completed sample standings reconcile each opponent and weekly score independently',()=>{
 const {rows,games}=seasonReplay();
 assert.equal(rows.length,12);
 assert.equal(games.length,222);
 for(const r of rows){
  const own=games.filter(g=>g.a===r.id||g.b===r.id);
  const pa=own.reduce((s,g)=>s+(g.a===r.id?g.y:g.x),0);
  assert.equal(r.w+r.l+r.t,own.length);
  assert.equal(own.length,37);
  assert.equal(r.aw+r.al+r.at,WEEKS*11);
  assert.ok(Math.abs(r.pa-pa)<1e-7);
  assert.ok(Math.abs(r.pf-r.weekly.reduce((s,v)=>s+v,0))<1e-7);
  assert.equal(r.avgOpp,r.pa/own.length);
  const ownPoints=own.reduce((s,g)=>s+(g.a===r.id?g.x:g.y),0);
  assert.ok(Math.abs(r.avgDiff-(ownPoints-pa)/own.length)<1e-7);
 }
 assert.equal(rows.reduce((s,r)=>s+r.w,0),rows.reduce((s,r)=>s+r.l,0));
});
test('sample seed, record and All-Play rank are separate; four division winners in championship',()=>{
 const {rows}=seasonReplay();
 for(const key of ['seed','recordRank','allRank'])assert.equal(new Set(rows.map(r=>r[key])).size,12);
 assert.equal(rows.slice(0,6).filter(r=>r.divWinner).length,4);
 assert.ok(rows.slice(0,2).every(r=>r.divWinner));
 assert.equal(sampleBracket(rows)[0].matches.length,2);
 assert.equal(sampleBracket(rows,true)[0].matches[0][0].seed,'H3');
});
test('reports have seven categories and stat corrections in Statistics & Methods',()=>{
 assert.equal(REPORT_CATEGORIES.length,7);
 assert.equal(REPORTS.find(r=>r.name==='Stat Corrections').category,'Statistics & Methods');
 assert.ok(REPORTS.every(r=>r.coverage===null));
});

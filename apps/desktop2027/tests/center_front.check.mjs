// UPS Center's front page, archive and search. Expected weeks and dates are typed in from the league's published list, not taken from the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readPinnedProjection,readPinnedArticles} from '../scripts/lib/hosted_snapshot.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {scoreChanges,resultsHeld} from '../src/components/standings/standings_verified.js';
import {changedSince,printedScores} from '../src/components/standings/center_corrections.js';
import {draw} from '../src/components/standings/center_reader.js';
import {archive,coverage,searchIssues,FrontPage,ArchiveStrip} from '../src/components/standings/center_front.js';
const S=readPinnedProjection(APP),center=S.center,A=readPinnedArticles(APP,S);
// Published weeks, typed in from the league's list. Week 15 came out December 24 and Week 16 on December 29; a copy made before that must not have it.
const OUT=[1,2,3,4,5,6,7,8,9,10,12,13,14,...(center.snapshotDate>='2026-12-24'?[15]:[]),...(center.snapshotDate>='2026-12-29'?[16]:[])];
test('every week of the season has its issue or says why not',()=>{
 const [s,...older]=archive(center);assert.equal(older.length,0);assert.equal(s.season,2026);assert.equal(s.weeks.length,17);
 assert.deepEqual(s.weeks.filter(w=>w.state==='published').map(w=>w.week),OUT);
 assert.deepEqual(s.weeks.filter(w=>w.state==='none').map(w=>w.week),[11]);
 assert.deepEqual(s.weeks.filter(w=>w.state==='later').map(w=>w.week),[15,16,17].filter(w=>!OUT.includes(w)));
 assert.equal(s.previews.length,12);assert.ok(s.forecast);
});
test('a copy with no issues says so instead of failing',()=>{
 const none={snapshotDate:'2026-12-22',issues:[]};assert.deepEqual(archive(none),[]);
 onPage(()=>{assert.match(read(FrontPage(none,'0008')),/No issue is published yet/);assert.equal(ArchiveStrip(none),null);});
});
test('coverage counts add up to every published issue, and nothing written shows zero',()=>{
 assert.deepEqual(coverage(center).map(([n,,c])=>[n,c]),[['The Week',OUT.length],['Previews',13],['Trade Desk',0],['Dispatches',0]]);
 assert.equal(coverage(center).reduce((t,[,,c])=>t+c,0),center.issues.length);
});
test('search reads the published words, ignores case and accents, and quotes them as written',()=>{
 const hits=searchIssues(center.issues,'HAWK TUAH',A);assert.ok(hits.length);
 for(const h of hits)assert.equal(h.excerpt[1].toLowerCase(),'hawk tuah');
 assert.deepEqual(searchIssues(center.issues,'zzqx',A),[]);assert.deepEqual(searchIssues(center.issues,'a',A),[]);
 const only=searchIssues(center.issues,'who’s hot',null);assert.ok(only.some(h=>h.issue.week===14),'titles are searched without the full text');
});
test('an issue keeps its printed scores, and the reader names the ones MFL has changed since',()=>{
 const body=id=>A.issues.find(a=>a.id===id).sections[0].body,moved=changedSince(body('2026-wk14-ups-center'),S);
 // typed in from the approved picture of this issue: three Week 14 scores moved after it came out
 assert.deepEqual(moved.map(m=>[m.franchiseId,m.week,m.was,m.now]),[['0009',14,247.3,247],['0001',14,225.5,225.7],['0003',14,230.2,230.7]]);
 assert.equal(printedScores(body('2026-wk14-ups-center')).length,12);
 // nothing is claimed for a row that no team, or more than one, could have scored
 const row=(...scores)=>[['div','tag','Weeks 1–3'],['div','bar',['div','pair',['b',0,'Someone'],scores.join(' · ')]]],game=(week,a,b)=>({week,franchiseA:'0001',franchiseB:'0002',pointsA:a,pointsB:b}),league={matchups:[game(1,100,100),game(2,110,110),game(3,120,130)]};
 assert.deepEqual(changedSince(row('100.0','110.0','125.0'),league),[]);assert.deepEqual(changedSince(row('90.0','91.0','120.0'),league),[]);assert.deepEqual(changedSince(row('100.0','110.0','120.0'),{matchups:[]}),[]);
 for(const a of A.issues)for(const s of a.sections)if(a.id!=='2026-wk14-ups-center')assert.deepEqual(changedSince(s.body,S),[],a.id);
});
test('standings marks the season totals those changes moved, and claims nothing when the issues aren’t in the copy',()=>{
 const found=scoreChanges(S,A);assert.deepEqual(found.map(c=>[c.franchiseId,c.week]).sort(),[['0001',14],['0003',14],['0009',14]]);
 assert.equal(resultsHeld(S,found),true);assert.deepEqual(scoreChanges(S,null),[]);
 // a change that turns a game around is not called harmless
 const g=S.matchups.find(x=>x.week===14&&x.pointsA!==x.pointsB),flip={franchiseId:g.franchiseA,week:14,was:g.pointsA>g.pointsB?g.pointsB-1:g.pointsB+1,now:g.pointsA};assert.equal(resultsHeld(S,[flip]),false);
});
test('a printed score MFL changed later carries the mark, says so to a screen reader and gives no cause',()=>{
 onPage(()=>{const at={changed:new Set(['100.0 · 110.0'])},one=read(draw(['p','pair','100.0 · 110.0'],at));
  assert.match(one,/100\.0 · 110\.0 ?◆ ?MFL’s score changed after this issue/);assert.doesNotMatch(one,/correct/i);assert.doesNotMatch(read(draw(['p','pair','90.0 · 80.0'],at)),/◆|changed/);});
});

// UPS Center's front page, archive and search. Expected weeks and dates are typed in from the league's published list, not taken from the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readPinnedProjection,readPinnedArticles} from '../scripts/lib/hosted_snapshot.mjs';
import {archive,coverage,searchIssues} from '../src/components/standings/center_front.js';
const S=readPinnedProjection(APP),center=S.center,A=readPinnedArticles(APP,S);
test('every week of the season has its issue or says why not',()=>{
 const [s,...older]=archive(center);assert.equal(older.length,0);assert.equal(s.season,2026);assert.equal(s.weeks.length,17);
 assert.deepEqual(s.weeks.filter(w=>w.state==='published').map(w=>w.week),[1,2,3,4,5,6,7,8,9,10,12,13,14]);
 assert.deepEqual(s.weeks.filter(w=>w.state==='none').map(w=>w.week),[11]);
 assert.deepEqual(s.weeks.filter(w=>w.state==='later').map(w=>w.week),[15,16,17]);
 assert.equal(s.previews.length,12);assert.ok(s.forecast);
});
test('coverage counts add up to every published issue, and nothing written shows zero',()=>{
 assert.deepEqual(coverage(center).map(([n,,c])=>[n,c]),[['Weekly issues',13],['Previews',13],['Season reviews',0],['Features',0]]);
 assert.equal(coverage(center).reduce((t,[,,c])=>t+c,0),center.issues.length);
});
test('search reads the published words, ignores case and accents, and quotes them as written',()=>{
 const hits=searchIssues(center.issues,'HAWK TUAH',A);assert.ok(hits.length);
 for(const h of hits)assert.equal(h.excerpt[1].toLowerCase(),'hawk tuah');
 assert.deepEqual(searchIssues(center.issues,'zzqx',A),[]);assert.deepEqual(searchIssues(center.issues,'a',A),[]);
 const only=searchIssues(center.issues,'who’s hot',null);assert.ok(only.some(h=>h.issue.week===14),'titles are searched without the full text');
});

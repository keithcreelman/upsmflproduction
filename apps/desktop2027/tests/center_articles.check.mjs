// The converter that turns a published issue into reader text. Synthetic issues only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileArticle,reconcilePreview,validateArticles,nodeText,parse} from '../scripts/lib/center_articles.mjs';
import {PINS} from '../scripts/lib/source_pins.mjs';
import {readPinnedArticles,readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {APP} from './lib/files.mjs';
const entry={id:'2026-wk01-ups-center',sections:[{id:'one'}]};
const page=(body,{head='The Big Story',id='one'}={})=>'<html><body><div class="wire-page"><div class="uc"><header class="mast"><div class="wire-eyebrow">Week 1</div><h1 class="wire-hl">Title</h1><p class="show">At the desk</p><p class="wire-dek">Sample Owner &amp; co</p></header><section class="wire-sec" id="'+id+'" data-title="x"><h2 class="label">'+head+' <small>a note</small></h2>'+body+'</section></div></div><script data-wire-runtime></script></body></html>';
const body=(b,o)=>reconcileArticle(page(b,o),entry).sections[0].body;
const text=b=>body(b).map(nodeText).join('');
test('words, speaker lines and notes carry over exactly; character codes are decoded',()=>{
 const a=reconcileArticle(page('<div class="lt stuart"><div class="who">Stuart</div><p>It&rsquo;s <b>10.0</b> to 8.0.</p></div>'),entry);
 assert.deepEqual([a.kicker,a.desk,a.dek],['Week 1','At the desk','Sample Owner & co']);
 assert.deepEqual([a.sections[0].title,a.sections[0].note],['The Big Story','a note']);
 assert.deepEqual(a.sections[0].body,[['div','line',['div','who','Stuart'],['p',0,'It’s ',['b',0,'10.0'],' to 8.0.']]]);
 assert.deepEqual(validateArticles({snapshotDate:PINS.snapshotDate,issues:[a]}).issues.length,1);
});
test('a link keeps its words, a link-only button and an outside picture are counted, a franchise logo becomes our own mark',()=>{
 const a=reconcileArticle(page('<p>See <a class="rcpt" href="https://example.com/a">the post</a>.</p><p><a class="clip" href="https://example.com/v">Watch</a><img src="https://i.ytimg.com/vi/x/0.jpg"><img src="https://www48.myfantasyleague.com/fflnetdynamic2026/74598_franchise_icon0003.png"></p>'),entry);
 assert.deepEqual(a.left,{links:1,pictures:1,notes:0});const s=JSON.stringify(a);assert.ok(s.includes('["crest","0003"]')&&s.includes('the post')&&!s.includes('example.com')&&!s.includes('Watch'));
});
test('table numbers line up right with their heading; words and mixed columns stay left',()=>{
 const t=body('<table><thead><tr><th>Owner</th><th>Points</th></tr></thead><tbody><tr><td class="num">Sample Owner</td><td class="num">10.0</td></tr><tr><td class="num">Another Owner</td><td class="num">9</td></tr></tbody></table>')[0];
 assert.deepEqual(t[2][2].slice(2).map(c=>c[1]),[0,'num']);assert.deepEqual(t[3][2].slice(2).map(c=>c[1]),[0,'num']);
});
test('drawn bars keep their published positions and tones',()=>{
 assert.deepEqual(body('<div style="position:relative;height:14px"><span style="width:41.1%;background:#a8473a"></span><span style="left:60%"></span></div>')[0].flat(9).filter(v=>v==='graph'||typeof v==='number'||v==='down'),['graph',0,41.1,'down',60]);
 assert.throws(()=>body('<div style="height:14px"><span style="width:41.1%;background:#123456"></span><span style="left:60%"></span></div>'),/score bar/);
});
test('a drawing: a score chart keeps its numbers as words, a picture is counted, an ornament is neither',()=>{
 const svg=(more,inside='<g><circle cx="1" cy="1" r="1"/><path d="M0 0"/></g>')=>'<svg viewBox="0 0 9 9" '+more+'>'+inside+'</svg>',label='Sample Owner weekly scores, Weeks 1 to 3: 190.3, 281.8, 254.8';
 const a=reconcileArticle(page('<p>Before.</p>'+svg('role="img" aria-label="'+label+'"')+svg('role="img" aria-label="A drawn tree"')+svg('aria-hidden="true"')+'<p>After.</p>'),entry);
 assert.deepEqual(a.sections[0].body,[['p',0,'Before.'],['p','cap',label],['p',0,'After.']]);assert.deepEqual(a.left,{links:0,pictures:1,notes:0});
 assert.throws(()=>body(svg('')),/unlabeled drawing/);
});
test('an estimate bar and a table of positions keep every number, and refuse a label that differs from the drawing',()=>{
 const odds=(l,t='<div><span>Sample 80.3%</span><span>Other 19.7%</span></div>')=>'<div role="img" aria-label="Model estimate: '+l+'">'+t+'</div>';
 const [pair,bar]=body(odds('Sample 80.3%, Other 19.7%'));assert.equal(nodeText(pair),'Sample 80.3%Other 19.7%');assert.deepEqual(bar[2],['graph',[[0,80.3,'flat'],[80.3,19.7,'open']],[]]);
 assert.throws(()=>body(odds('Sample 81.3%, Other 18.7%')),/label differs/);
 const spots='<div role="img" aria-label="Week 16 projection by position, Sample against Other: QB 15.2 to 16.2; WR/TE 85.4 to 56.0"><div><span>15.2</span><b>QB</b><span>16.2</span></div><div><span>85.4</span><b>WR/TE</b><span>56.0</span></div></div>';
 const [t]=body(spots);assert.equal(nodeText(t[2]),'Week 16, projected');assert.deepEqual(t.at(-1).slice(2).map(r=>r.slice(2).map(nodeText)),[['QB','15.2','16.2'],['WR/TE','85.4','56.0']]);
 assert.throws(()=>body(spots.replace('<b>QB</b><span>16.2','<b>QB</b><span>16.3')),/label differs/);
 assert.ok(validateArticles({snapshotDate:PINS.snapshotDate,issues:[reconcileArticle(page(spots+odds('Sample 80.3%, Other 19.7%')),entry)]}));
});
test('anything unrecognized refuses the build instead of being dropped or guessed',()=>{
 for(const b of ['<video></video>','<p>x &bogus; y</p>','<img src="https://example.com/x.png">','<a href="https://example.com/">words</a>','<a class="rcpt" href="javascript:x">words</a>','<div role="img" aria-label="A chart"><p>x</p></div>','<p><b>x</p></b>','<p>5 < 6</p>'])assert.throws(()=>body(b),/refused/,b);
 assert.throws(()=>reconcileArticle(page('<p>x</p>',{id:'other'}),entry),/published index/);
 assert.throws(()=>reconcileArticle(page('<p>x</p>').replace('<section','<p>stray</p><section'),entry),/outside a section/);
 assert.equal(parse('<p>x</p></article>').children.length,1);
});
const teamEntry={id:'2026-team-0003',sections:[{id:'s1'}]};
const preview=(b,{id='s1',hero=''}={})=>'<html><body><div class="wire-page"><div class="wire-wrap wire-article"><div class="wire-topbar">Old menu</div><header class="wire-hero"><div class="wire-eyebrow">Sample Team &middot; Sample Owner</div><h1>Sample Owner Stood Still</h1><p class="wire-dek">Ranked <span class="wire-num" data-fact="f.x">11th</span>.</p>'+hero+'<div class="wire-kpis"><div class="wire-kpi wire-kpi-lead"><span class="wire-kpi-l">Power rank</span><span class="wire-kpi-v">11th <small>of 12</small></span></div></div></header><section class="wire-sec" id="'+id+'"><h2 class="wire-sechead">Early Preseason</h2>'+b+'</section><div class="wire-method"><details><summary>How this was built</summary>internal_file.json</details></div><footer>x</footer></div></div><script>1<2</script></body></html>';
const table=(rows,cap='')=>'<figure class="wire-fig"><div class="wire-fig-title">Moves</div><div class="wire-tablewrap"><table><thead><tr><th>Date</th><th>Move</th><th>Detail</th><th>Points</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td data-label="x">'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+cap+'</figure>';
test('a team preview keeps its headline, headline numbers, quotes and titled tables; production notes are left out and counted',()=>{
 const a=reconcilePreview(preview('<p>It cost <span class="wire-num" data-fact="f.y">$48,000</span>.</p><blockquote>Torn apart.<span>&mdash; Sample Owner</span></blockquote>'+table([['May 1','Trade','x'.repeat(41),'1.0'],['May 2','Cut','','2.0']],'<figcaption>A note.</figcaption>')),teamEntry);
 assert.deepEqual([a.headline,a.kicker,a.desk,a.dek],['Sample Owner Stood Still','Sample Team · Sample Owner',null,'Ranked 11th.']);
 assert.deepEqual(a.facts,[['Power rank','11th of 12']]);assert.deepEqual(a.left,{links:0,pictures:0,notes:1});
 const [p,q,title,wide,cap]=a.sections[0].body;
 assert.equal(nodeText(p),'It cost $48,000.');assert.deepEqual(q,['blockquote','quote',['p',0,'Torn apart.'],['p','cap','— Sample Owner']]);
 assert.deepEqual([title,cap],[['h4',0,'Moves'],['p','cap','A note.']]);assert.deepEqual(wide.slice(0,2),['div','stack']);
 assert.equal(JSON.stringify(a).includes('internal_file'),false);assert.ok(validateArticles({snapshotDate:PINS.snapshotDate,issues:[a]}));
 assert.equal(reconcilePreview(preview(table([['May 1','Trade','short','1.0']])),teamEntry).sections[0].body[1][0],'table','a table of short cells stays a table');
});
test('an unrecognized preview refuses the build',()=>{
 for(const b of ['<p><a href="https://example.com">x</a></p>','<p class="new">x</p>','<img src="x">','<p style="color:red">x</p>','loose words','<blockquote>No name</blockquote>','<figure class="wire-fig"><p>x</p></figure>',table([['only','three','cells']])])assert.throws(()=>reconcilePreview(preview(b),teamEntry),/refused/,b);
 assert.throws(()=>reconcilePreview(preview('<p>x</p>',{id:'other'}),teamEntry),/published index/);
 assert.throws(()=>reconcilePreview(preview('<p>x</p>',{hero:'<p>Extra line</p>'}),teamEntry),/masthead/);
 const a=reconcilePreview(preview('<p>x</p>'),teamEntry);for(const m of [v=>v.headline=null,v=>v.id='2026-team-0013',v=>v.facts=[['x']],v=>v.desk='x']){const v=structuredClone(a);m(v);assert.throws(()=>validateArticles({snapshotDate:PINS.snapshotDate,issues:[v]}),/refused/);}
});
test('the build check refuses unknown tags, styles, addresses, emails and extra fields',()=>{
 const ok=()=>({snapshotDate:PINS.snapshotDate,issues:[reconcileArticle(page('<p>Fine.</p>'),entry)]});assert.ok(validateArticles(ok()));assert.equal(text('<p>Fine.</p>'),'Fine.');
 const put=n=>a=>a.issues[0].sections[0].body.push(n);
 for(const m of [put(['script',0,'x']),put(['p','evil','x']),put(['p',0,'https://example.com']),put(['p',0,'someone@example.com']),put(['crest','0013']),put(['graph',[[0,140,'up']],[]]),put(['graph',[[0,10,'purple']],[]]),a=>a.issues[0].owner='x',a=>a.snapshotDate='2020-01-01',a=>a.issues=[]]){const a=ok();m(a);assert.throws(()=>validateArticles(a),/refused/);}
});
test('every published issue is in the build with its words, an issue in a new layout included',()=>{
 const snapshot=readPinnedProjection(APP),all=readPinnedArticles(APP,snapshot);assert.equal(all.issues.length,snapshot.center.issues.length);
 for(const i of all.issues){assert.ok(i.sections.length>=2,i.id);for(const s of i.sections)assert.ok(s.title&&s.body.map(nodeText).join('').trim().length>20,i.id+' '+s.title);}
 for(const i of snapshot.center.issues.filter(i=>i.kind==='weekly'))assert.equal(all.issues.find(a=>a.id===i.id).sections.length,i.sections.length+(i.sectionsWithheld??0),i.id+': as many sections as the league’s own list says');
});

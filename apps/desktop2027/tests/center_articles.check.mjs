// The converter that turns a published issue into reader text. Synthetic issues only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileArticle,validateArticles,nodeText,parse} from '../scripts/lib/center_articles.mjs';
import {PINS} from '../scripts/lib/source_pins.mjs';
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
 assert.deepEqual(a.left,{links:1,pictures:1});const s=JSON.stringify(a);assert.ok(s.includes('["crest","0003"]')&&s.includes('the post')&&!s.includes('example.com')&&!s.includes('Watch'));
});
test('table numbers line up right with their heading; words and mixed columns stay left',()=>{
 const t=body('<table><thead><tr><th>Owner</th><th>Points</th></tr></thead><tbody><tr><td class="num">Sample Owner</td><td class="num">10.0</td></tr><tr><td class="num">Another Owner</td><td class="num">9</td></tr></tbody></table>')[0];
 assert.deepEqual(t[2][2].slice(2).map(c=>c[1]),[0,'num']);assert.deepEqual(t[3][2].slice(2).map(c=>c[1]),[0,'num']);
});
test('drawn bars keep their published positions and tones',()=>{
 assert.deepEqual(body('<div style="position:relative;height:14px"><span style="width:41.1%;background:#a8473a"></span><span style="left:60%"></span></div>')[0].flat(9).filter(v=>v==='graph'||typeof v==='number'||v==='down'),['graph',0,41.1,'down',60]);
 assert.throws(()=>body('<div style="height:14px"><span style="width:41.1%;background:#123456"></span><span style="left:60%"></span></div>'),/score bar/);
});
test('anything unrecognized refuses the build instead of being dropped or guessed',()=>{
 for(const b of ['<video></video>','<p>x &bogus; y</p>','<img src="https://example.com/x.png">','<a href="https://example.com/">words</a>','<a class="rcpt" href="javascript:x">words</a>','<div role="img" aria-label="A chart"><p>x</p></div>','<p><b>x</p></b>','<p>5 < 6</p>'])assert.throws(()=>body(b),/refused/,b);
 assert.throws(()=>reconcileArticle(page('<p>x</p>',{id:'other'}),entry),/published index/);
 assert.throws(()=>reconcileArticle(page('<p>x</p>').replace('<section','<p>stray</p><section'),entry),/outside a section/);
 assert.equal(parse('<p>x</p></article>').children.length,1);
});
test('the build check refuses unknown tags, styles, addresses, emails and extra fields',()=>{
 const ok=()=>({snapshotDate:PINS.snapshotDate,issues:[reconcileArticle(page('<p>Fine.</p>'),entry)]});assert.ok(validateArticles(ok()));assert.equal(text('<p>Fine.</p>'),'Fine.');
 const put=n=>a=>a.issues[0].sections[0].body.push(n);
 for(const m of [put(['script',0,'x']),put(['p','evil','x']),put(['p',0,'https://example.com']),put(['p',0,'someone@example.com']),put(['crest','0013']),put(['graph',[[0,140,'up']],[]]),put(['graph',[[0,10,'purple']],[]]),a=>a.issues[0].owner='x',a=>a.snapshotDate='2020-01-01',a=>a.issues=[]]){const a=ok();m(a);assert.throws(()=>validateArticles(a),/refused/);}
});

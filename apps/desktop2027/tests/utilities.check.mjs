import test from 'node:test';
import assert from 'node:assert/strict';
import {COMMISSIONER_SECTIONS,ACCESS_REASONS,PROTECTED,publicHelpIndex,commissionerActive,startCommissioner,stopCommissioner,commissionerItems,openFranchiseSample,excuseSample,ownerAccessHistory,commissionerHistory} from '../src/data/sim_utilities.js';
test('commissioner rehearsal has no default authority and access requires reason before data',()=>{
 assert.equal(COMMISSIONER_SECTIONS.length,8);
 assert.equal(openFranchiseSample('0001','0002',ACCESS_REASONS[0]),null);
 assert.equal(startCommissioner('bad'),false);
 assert.equal(startCommissioner('0001'),true);
 assert.equal(openFranchiseSample('0001','0002',''),null);
 assert.equal(openFranchiseSample('0001','0001',ACCESS_REASONS[0]),null);
 const r=openFranchiseSample('0001','0002',ACCESS_REASONS[0]);
 assert.equal(r.entry.target,'0002');assert.equal(r.protected.length,PROTECTED.length);
 assert.ok(r.protected.every(x=>x.status==='Withheld'));
 assert.deepEqual(Object.keys(r),['franchise','entry','protected']);
 assert.equal(ownerAccessHistory('0002').length,1);
 assert.equal(ownerAccessHistory('0003').length,0);
 assert.equal(commissionerHistory('0002').length,0);
 stopCommissioner();assert.equal(commissionerActive('0001'),false);
 assert.equal(commissionerHistory('0001').length,0);
});
test('commissioner queue is deduplicated; sample excuse records reason and never changes live money',()=>{
 startCommissioner('0001');const items=commissionerItems('0001');
 assert.equal(items.length,new Set(items.map(p=>p.id)).size);
 assert.equal(excuseSample('0001',''),null);
 assert.ok(excuseSample('0001','Sample commissioner review'));
 assert.equal(excuseSample('0001','Sample commissioner review'),null);
 assert.equal(commissionerItems('0001').length,items.length-1);
 assert.match(ownerAccessHistory('0006').at(-1).action,/no actual fine changed/);
 stopCommissioner();
});
test('search allowlist contains only public help guidance',()=>{
 assert.ok(publicHelpIndex().every(r=>r.href.startsWith('#/rules-help?topic=')));
 assert.ok(publicHelpIndex().every(r=>!Object.hasOwn(r,'owner')&&!Object.hasOwn(r,'bid')));
});
// ---------- the rulebook ----------
import fs from 'node:fs';
import {RULEBOOK} from '../src/data/rulebook.js';
import {buildRulebook,rulebookModule,american,proposalText,LEAVE_OUT,REWORDED,NOT_FOR_THE_PAGE,RULES_FILE,MODULE_FILE} from '../scripts/lib/rulebook_snapshot.mjs';
import {searchRules,helpPlace,MOVED} from '../src/components/rules/rulebook.js';
import {storedNames,dataSources} from '../src/screens/others.js';
const source=JSON.parse(fs.readFileSync(RULES_FILE,'utf8')),strings=v=>typeof v==='string'?[v]:v&&typeof v==='object'?Object.values(v).flatMap(strings):[];
test('the rulebook is exactly what the league rules file generates',()=>{
 assert.equal(fs.readFileSync(MODULE_FILE,'utf8'),rulebookModule(buildRulebook(source)));
});
test('every rule line shown is in the league rules word for word, in its own part of its own topic, apart from American spelling and the listed lines that follow a later ruling or the calendar',()=>{
 // the parts of a topic: [name in the rules file, its lines there, its lines on the page]. A line there is [the words a listed change may name it by, the line].
 const line=x=>[[x],x],parts=(t,shown)=>[['one_liner',[line(t.one_liner)],shown.summary],...['today','gotchas'].map(b=>[b,(t[b]??[]).map(line),shown[b]]),['era_notes',(t.era_notes??[]).map(line),shown.history],
  ['numbers',(t.numbers??[]).map(n=>[[n.label],[n.label,n.value]]),shown.numbers],['table',t.table?[line(t.table.caption),...t.table.head.map(line),...t.table.rows.map(r=>[[r[0]],r])]:[],shown.table],
  ['timeline',(t.timeline??[]).map(e=>[[e.what,e.detail??''],[e.when,e.what,e.detail]]),shown.timeline],['examples',(t.examples??[]).flatMap(e=>[line(e.title),...e.lines.map(line)]),shown.examples]];
 const used=new Set();let checked=0;
 for(const shown of RULEBOOK.topics)for(const [block,there,here] of parts(source.topics.find(t=>t.key===shown.id),shown)){
  const known=new Set(there.flatMap(([names,item])=>{const mine=REWORDED.filter(([topic,b,start])=>topic===shown.id&&b===block&&names.some(n=>n.startsWith(start)));
   return strings(item).map(x=>american(mine.reduce((v,w)=>{if(!v.includes(w[3]))return v;used.add(w);return v.replace(w[3],()=>w[4]);},x)));}));
  for(const x of strings(here)){checked++;assert.ok(known.has(x),shown.id+' '+block+': '+x);}}
 assert.equal(used.size,REWORDED.length,'every listed change is used in the part it names');assert.ok(checked>300);
});
test('the rulebook names no owner and holds no working notes, and a changed source stops the build',()=>{
 for(const x of strings(RULEBOOK)){assert.doesNotMatch(x,NOT_FOR_THE_PAGE);assert.doesNotMatch(x,/keith|creelman/i);}
 assert.ok(LEAVE_OUT.length>0);
 const gone=structuredClone(source);gone.topics.find(t=>t.key==='acquiring').gotchas=[];gone.topics.find(t=>t.key==='acquiring').today=[];
 assert.throws(()=>buildRulebook(gone));
 const leak=structuredClone(source);leak.topics[0].today.push('Fixed in #1234.');
 assert.throws(()=>buildRulebook(leak));
});
test('rule search needs every word and puts title matches first; proposals keep their words',()=>{
 assert.equal(searchRules('').length,RULEBOOK.topics.length);
 assert.equal(searchRules('taxi squad')[0].topic.id,'taxi');
 assert.equal(searchRules('zebra taxi').length,0);
 assert.deepEqual(proposalText('<blockquote class="x"><b>The change</b><br>One two<br>three.<br>- A &amp; B</blockquote>'),[['h','The change'],['p','One two three.'],['li','A & B']]);
});
test('Rules & Help addresses: topics, tabs, old links and anything unknown',()=>{
 assert.equal(helpPlace('#/rules-help/taxi').topic.id,'taxi');assert.equal(helpPlace('#/rules-help/glossary').tab,'Glossary');
 assert.equal(helpPlace('#/rules-help?topic=trades').topic.id,'trades');assert.deepEqual(helpPlace('#/rules-help/nope'),helpPlace('#/rules-help'));
 assert.ok(MOVED.every(([,,href])=>/^#\/[a-z-]+(\/[a-z-]+)?$/.test(href)));
 assert.ok(RULEBOOK.questions.every(q=>RULEBOOK.topics.some(t=>t.id===q.topic)));
});
test('Settings names what is stored and counts what it can’t name; sources leave out what the build doesn’t have',()=>{
 assert.deepEqual(storedNames(['prefs','watchlist.0001','watchlist.0002','zzz']),['Appearance choices','Watchlist','1 other setting']);
 assert.deepEqual(dataSources({snapshotDate:'2026-12-22',throughWeek:14}).map(r=>r.what),['Regular-season standings and scores','Rules']);
 const past=n=>dataSources({snapshotDate:'2026-12-22',throughWeek:14},{through:2025,forecasts:n===null?null:{season:2026,saved:Array(n).fill({})}}).map(r=>r.what);
 assert.ok(past(10).includes('Saved forecasts'));assert.ok(past(10).includes('Past seasons, owners and records'));for(const n of [0,null])assert.ok(!past(n).includes('Saved forecasts'));
});

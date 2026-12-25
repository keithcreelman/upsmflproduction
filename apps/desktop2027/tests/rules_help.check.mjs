// Rules & Help as approved: the rules' own words are copied exactly, every rule and topic opens the page it's used on, and old page names lead somewhere real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildOfficial,officialModule,clean,OFFICIAL_FILE} from '../scripts/lib/official_rules_snapshot.mjs';
import {RULES_FILE} from '../scripts/lib/rulebook_snapshot.mjs';
import {OFFICIAL} from '../src/data/official_rules.js';
import {RULEBOOK} from '../src/data/rulebook.js';
import {sitePages} from '../src/data/site_pages.js';
import {PLACES,RULE_USED,NO_PAGE,TOPIC_USED,searchOfficial,ruleAt,changedLabel} from '../src/components/rules/official.js';
import {helpPlace,sentence} from '../src/components/rules/rulebook.js';
import {MOVED,findMoved,GLOSSARY} from '../src/components/rules/moved.js';
import {GUIDES,NINE_PLACES} from '../src/components/rules/help_more.js';
const source=JSON.parse(fs.readFileSync(RULES_FILE,'utf8')),main=['home','front-office','game-day','players','market','rookie-draft','auctions','statistics','league','calendar','rules-help','ups-center','settings'].map(x=>({label:x,href:'#/'+x,name:x}));
const pages=new Set(sitePages(main).map(p=>p.href)),TAGS=['tags','extend','restructure','rookie-options'].map(x=>'#/front-office/contract-actions/'+x);   // these four are opened in tests/browser/pages_real.check.mjs

test('the official rules are exactly what the league rules file generates, and a changed rule stops the build',()=>{
 assert.equal(fs.readFileSync(OFFICIAL_FILE,'utf8'),officialModule(buildOfficial(source)));
 const changed=structuredClone(source),rule=changed.sections.find(s=>s.id==='s1').groups.flatMap(g=>g.rules).find(r=>r.anchor==='s1-c8');rule.blocks[0].html+='<p>One more line.</p>';
 assert.throws(()=>buildOfficial(changed),/changed. Read its lines again/);
});
test('every line shown is in the rules file, word for word',()=>{
 const plain=t=>clean(t).replace(/[^a-z0-9$%]+/gi,'').toLowerCase(),html=source.sections.flatMap(s=>s.groups).flatMap(g=>g.rules).flatMap(r=>[r,...(r.children??[])]).map(r=>r.title+' '+r.blocks.map(b=>b.html).join(' ')).join(' ').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'),all=plain(html);
 for(const r of OFFICIAL.rules)for(const l of r.lines??[])for(const t of l.cells??[l.text])assert.ok(all.includes(plain(t)),r.at+': '+t);
});
test('no working notes, names or half sentences in a rule’s words',()=>{
 for(const r of OFFICIAL.rules)for(const l of r.lines??[]){const t=l.text??l.cells.join(' ');assert.doesNotMatch(t,/§|`|https?:|<\/?\w|\bPR #|\bworker\b|_[a-z]+_|\bTBD\b|superseded/i,r.at+': '+t);if(l.text)assert.doesNotMatch(t,/^[a-z]{2,}(?! (?:NFL|MFL))|[;,]$/,r.at+': '+t);}
});
test('every rule opens the page it’s used on, or says there is none',()=>{
 for(const [name,href] of Object.values(PLACES))assert.ok(pages.has(href)||TAGS.includes(href),name);
 for(const r of OFFICIAL.rules)assert.notEqual(r.at in RULE_USED,NO_PAGE.includes(r.at),r.at);
 for(const at of [...Object.keys(RULE_USED),...NO_PAGE])assert.ok(ruleAt(at),at);
 for(const place of Object.values(RULE_USED))assert.ok(PLACES[place],place);
 for(const t of RULEBOOK.topics)assert.ok(PLACES[TOPIC_USED[t.id]],t.id);
});
test('old page names, guides and the nine places all lead to real pages',()=>{
 for(const [old,,href,also=[]] of MOVED)for(const x of [href,...also.map(a=>a[1])])assert.ok(pages.has(x)||x==='#/commissioner/seasonal-events',old+' → '+x);
 for(const [job,,[,href]] of GUIDES)assert.ok(pages.has(href),job);assert.equal(NINE_PLACES.length,9);for(const [name,href] of NINE_PLACES)assert.ok(pages.has(href),name);
 assert.equal(findMoved('pending trades')[0].href,'#/market/trade-war-room');assert.equal(findMoved('').length,MOVED.length+1);assert.equal(findMoved('zebra').length,0);assert.ok(findMoved('lite mode')[0].out);
 assert.match(GLOSSARY.find(([k])=>k==='IDP')[1],/kickers and punters/);
});
test('addresses, dates and search in the rulebook',()=>{
 assert.equal(helpPlace('#/rules-help/all-rules').page,'all');assert.equal(helpPlace('#/rules-help/all-rules/s1-c8').rule.title,'Tags');assert.equal(helpPlace('#/rules-help/all-rules/nope').page,'all');assert.equal(helpPlace('#/rules-help/recent-changes').page,'changes');
 assert.equal(changedLabel(ruleAt('s1-c8')),'Changed May 8, 2026');assert.equal(changedLabel(ruleAt('s2-t3-5')),'Date not recorded');
 assert.equal(searchOfficial('C8')[0].rule.at,'s1-c8');assert.ok(searchOfficial('auto-lock deadline').some(f=>f.rule.at==='s1-c8'&&f.line));assert.equal(searchOfficial('').length,0);
 assert.equal(sentence('Dues & Prize Money'),'Dues & prize money');assert.equal(sentence('Tagging a Player'),'Tagging a player');
});

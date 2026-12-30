// Rules & Help as approved: the rules' own words are copied exactly, every rule and topic opens the page it's used on, and old page names lead somewhere real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildOfficial,officialModule,clean,OFFICIAL_FILE} from '../scripts/lib/official_rules_snapshot.mjs';
import {RULES_FILE,buildRulebook,datesYear} from '../scripts/lib/rulebook_snapshot.mjs';
import {APP} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {OFFICIAL} from '../src/data/official_rules.js';
import {RULEBOOK} from '../src/data/rulebook.js';
import {sitePages} from '../src/data/site_pages.js';
import {PLACES,RULE_USED,NO_PAGE,TOPIC_USED,searchOfficial,ruleAt,changedLabel,sectionLabel} from '../src/components/rules/official.js';
import {helpPlace,sentence,searchRules,datesFor,withDates,inDateOrder} from '../src/components/rules/rulebook.js';
import {MOVED,findMoved,GLOSSARY} from '../src/components/rules/moved.js';
import {GUIDES,NINE_PLACES,OnMfl} from '../src/components/rules/help_more.js';
import {LEAGUE_LINKS} from '../src/data/league_links.js';
import {onPage,read} from './lib/planner_page.mjs';
const source=JSON.parse(fs.readFileSync(RULES_FILE,'utf8')),main=['home','front-office','game-day','players','market','rookie-draft','auctions','statistics','league','calendar','rules-help','ups-center','settings'].map(x=>({label:x,href:'#/'+x,name:x}));
const pages=new Set(sitePages(main).map(p=>p.href)),TAGS=['tags','extend','restructure','rookie-options'].map(x=>'#/front-office/decisions-and-cap-plan/'+x);   // these four are opened in tests/browser/pages_real.check.mjs

test('the official rules are exactly what the league rules file generates, and a changed rule stops the build',()=>{
 assert.equal(fs.readFileSync(OFFICIAL_FILE,'utf8'),officialModule(buildOfficial(source)));
 const changed=structuredClone(source),rule=changed.sections.find(s=>s.id==='s1').groups.flatMap(g=>g.rules).find(r=>r.anchor==='s1-c8');rule.blocks[0].html+='<p>One more line.</p>';
 assert.throws(()=>buildOfficial(changed),/changed. Read its lines again/);
});
test('every line shown is in the rules file, word for word',()=>{
 const plain=t=>clean(t).replace(/[^a-z0-9$%]+/gi,'').toLowerCase(),html=source.sections.flatMap(s=>s.groups).flatMap(g=>g.rules).flatMap(r=>[r,...(r.children??[])]).map(r=>r.title+' '+r.blocks.map(b=>b.html).join(' ')).concat(source.sections.flatMap(s=>s.groups).flatMap(g=>g.intro??[]).map(b=>b.html)).join(' ').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'),all=plain(html);
 for(const r of OFFICIAL.rules)for(const l of r.lines??[])for(const t of (l.cells??[l.text]).flatMap(t=>t.split(' … ')))assert.ok(all.includes(plain(t)),r.at+': '+t);   // … marks words left out
});
test('no working notes, names or half sentences in a rule’s words',()=>{
 for(const r of OFFICIAL.rules)for(const l of r.lines??[]){const t=l.text??l.cells.join(' ');assert.doesNotMatch(t,/§|`|https?:|<\/?\w|\bPR #|\bworker\b|_[a-z]+_|\bTBD\b|superseded/i,r.at+': '+t);if(l.text&&!/^[a-z ]+ = /.test(t))assert.doesNotMatch(t,/^[a-z]{2,}\b(?! (?:NFL|MFL))|[;,]$/,r.at+': '+t);}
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
 assert.equal(findMoved('pending trades')[0].href,'#/market/trade-war-room');assert.equal(findMoved('').length,MOVED.length);assert.equal(findMoved('zebra').length,0);assert.deepEqual(findMoved('lite mode').map(r=>[r.now,r.href]),[['Rules & Help › Classic MFL','#/rules-help/classic-mfl']]);
 assert.match(GLOSSARY.find(([k])=>k==='IDP')[1],/kickers and punters/);
});
test('addresses, dates and search in the rulebook',()=>{
 assert.equal(helpPlace('#/rules-help/all-rules').page,'all');assert.equal(helpPlace('#/rules-help/all-rules/s1-c8').rule.title,'Tags');assert.equal(helpPlace('#/rules-help/all-rules/nope').page,'all');assert.equal(helpPlace('#/rules-help/recent-changes').page,'changes');
 assert.equal(changedLabel(ruleAt('s1-c8')),'Changed Dec 28, 2026');assert.equal(changedLabel(ruleAt('s6-c3')),'Changed May 8, 2026');assert.equal(changedLabel(ruleAt('s6-c4')),'Date not recorded');
 assert.equal(searchOfficial('C8')[0].rule.at,'s1-c8');assert.ok(searchOfficial('auto-lock deadline').some(f=>f.rule.at==='s1-c8'&&f.line));assert.equal(searchOfficial('').length,0);
 assert.equal(sentence('Dues & Prize Money'),'Dues & prize money');assert.equal(sentence('Tagging a Player'),'Tagging a player');
});
const SHOWN=[...OFFICIAL.rules.flatMap(r=>(r.lines??[]).map(l=>r.at+' '+(l.text??l.cells.join(' · ')))),...RULEBOOK.topics.map(({id,...t})=>id+' '+JSON.stringify(t)),JSON.stringify(RULEBOOK.changes),JSON.stringify([GUIDES,GLOSSARY,RULEBOOK.questions,MOVED])];
test('a line a later ruling changed, or that disagrees with the official rule, is left out and counted',()=>{
 for(const wrong of [/hard stop/i,/the trade doesn.t happen/i,/enforces the salary cap at the accept/i,/4th activation/i,/cheaper to cut later/i,/blocks an out-of-window/i,/nothing blocks you in the software/i,/punters are not eligible/i,/PN no longer eligible/i,/Round 6[^.]*IDP only/i,/IDP only/i,/no kickers/i,/All-Play %, then the overall/i,/both teams need to be compliant/i,/system doesn.t enforce/i,/until (?:the )?next (?:year.s |FA )?auction/i,/compliance (?:starts|begins) (?:when|at)/i,/legal the second the auction/i,/switched on from/i,/Applies: FA Auction start/i,/over at auction start/i,/standings sort/i,/lite mode (?:is|turns|will)|turns? (?:on )?lite mode/i])
  for(const text of SHOWN)assert.doesNotMatch(text,wrong,text.slice(0,60));
 const topic=id=>RULEBOOK.topics.find(t=>t.id===id).leftOut,raw=source.topics.find(t=>t.key==='trades').today.some(x=>/hard stop/.test(x));
 assert.ok(raw);assert.equal(topic('trades'),1);assert.equal(topic('cutting'),1);assert.equal(topic('extending-restructuring'),2);assert.equal(topic('deadlines'),3);assert.equal(topic('acquiring'),3);
 for(const [at,least] of [['s1-a6',2],['s1-b2',8],['s1-a1',7],['s2-t1-8',2]])assert.ok(ruleAt(at).left>=least,at+' '+ruleAt(at).left);
 assert.ok(ruleAt('s1-b2').lines.some(l=>/next qualifying active\/IR scoring week after all three/.test(l.text)));   // the part of B2 that is right stays
 assert.equal(ruleAt('s3-5-f-1-4a-the-hawk-tuah-side-h1-h6-not-audited'),null);
 const old=RULEBOOK.changes.find(c=>c.date==='2026-09-25'&&/cap/.test(c.title));assert.equal(old.title,'Trades and the salary cap: changed by a later ruling, September 28, 2026');assert.deepEqual(old.text,[]);
});
test('every numbered rule has its own words, or says why not',()=>{
 const without=OFFICIAL.rules.filter(r=>!r.lines.length);assert.deepEqual(without.map(r=>r.at),['s2-t5-6','s2-t6-1','s6-f2']);for(const r of without)assert.ok(r.why.length>40,r.at);
 assert.equal(ruleAt('s6-b1').lines.some(l=>l.text==='Salary Earned (year\'s actual salary basis) = (completed eligible weeks / total eligible weeks) × year\'s actual salary'),true);
 for(const r of OFFICIAL.rules)for(const l of r.lines)assert.doesNotMatch(l.text??l.cells.join(' '),/\*\*|LOCKED v|calendar month|Oct bucket|10\/1–|Retired monthly|not approved for release|A calculated penalty|Billy|friggin|smart phone/i,r.at);
 const all=source.sections.flatMap(s=>s.groups).flatMap(g=>g.rules);assert.equal(all.length+all.flatMap(r=>r.children??[]).length,source.counts.rules);
});
test('tags and penalties read as Canon does since December 28, 2026: what a kept tag adds, what clears its limits, the rule apart from the software, and the corrected examples',()=>{
 const said=a=>ruleAt(a).lines.map(l=>l.text??l.cells.join(' · ')).join('\n'),tag=said('s1-c8');assert.equal(RULEBOOK.textDate,'2026-12-29');
 for(const a of ['s1-c8','s2-t3-5'])assert.equal(ruleAt(a).changed,'2026-12-28');
 assert.match(tag,/adds a one-year tagged term to the contract he already has; it doesn't create a separate contract/);assert.match(tag,/What clears it: completing the FA Auction, and nothing else\. It doesn't matter whether anyone buys him/);
 assert.match(tag,/The rule, and what the software stops today/);assert.match(tag,/2021–2024 · Position tiers.*Yes\./);assert.match(tag,/2025 on · Position tiers.*No\./);assert.doesNotMatch(JSON.stringify([OFFICIAL,RULEBOOK]),/until they enter FA Auction|normal rules resume|tag nullified|There is no tag-then-extend and no second tag\./);
 for(const [salary,from,through,earned] of [[25000,5,9,9615],[25000,9,12,11111],[50000,1,8,23529]]){const weeks=through-from+1,left=18-from;assert.equal(Math.round(salary*weeks/left),earned);assert.ok(said('s6-c3').includes('$'+(salary*.75-earned).toLocaleString('en-US')),'WW from Week '+from);}
 for(const [total,sunk,salary,weeks,cost] of [[90000,0,30000,5,58676],[20000,0,20000,12,882],[45000,15000,15000,5,14338],[30000,0,30000,5,13676]]){assert.equal(Math.round(total*.75-sunk-salary*weeks/17),cost);assert.ok(said('s6-c4').includes('$'+cost.toLocaleString('en-US')),'example '+cost);}
});
test('the two rules outside the numbered lists are here in their own words: who gets a season when a team changes hands, and changing a vote',()=>{
 const season=ruleAt('s3-5-d-2-mid-season-mid-auction-takeover-ownership-rule'),vote=OFFICIAL.rules.find(r=>r.id==='Appendix'),said=r=>r.lines.map(l=>l.text).join(' ');
 assert.match(said(season),/belongs to whoever drafted the roster and managed it at season kickoff/);assert.match(said(season),/does NOT get credit for the takeover year/);assert.equal(season.left,0);assert.equal(season.lines.length,4);
 assert.match(said(vote),/can still change their vote for 5 minutes after the close timestamp\./);assert.match(said(vote),/may still cast a late vote/);assert.equal(vote.left,2);assert.doesNotMatch(said(vote),/6 hours|discord|\/rules/i);
 assert.equal(sectionLabel(vote),'Appendix · Clarifications');assert.equal(PLACES[RULE_USED[vote.at]][1],'#/rules-help/proposals-and-changes');assert.equal(PLACES[RULE_USED[season.at]][1],'#/league/history/owner-careers');
 assert.ok(searchOfficial('change vote minutes').some(x=>x.rule===vote));assert.ok(searchOfficial('takeover').some(x=>x.rule===season));
});
test('lines that follow a later ruling say it in the agreed words, are counted, and stop the build when the rules file changes',()=>{
 const topic=id=>RULEBOOK.topics.find(t=>t.id===id);
 assert.ok(topic('trades').today.includes("Trades go through immediately and nobody votes on them. Contract limits: both teams must fit right away or within 24 hours. Roster count: the page warns you, but it doesn't stop the trade. Salary cap: during the season, a team over the cap accepts its exact overage. After the season the cap is off. The commissioner only steps in for blatant collusion or a cap violation you could see from space."));
 assert.match(topic('salary-cap').today[0],/simply rejected\. A trade is different: a team over the cap accepts its exact overage\./);
 assert.match(topic('salary-cap').today[1],/^It also switches off when the season ends\..* The league hasn't settled whether the limits return when the Free Agent Auction starts or when it ends\. Plan to be legal when it starts\.$/);
 assert.match(topic('standings').gotchas.join(' '),/settled by record, then division record, head-to-head, points for and All-Play, then power rank and a coin flip/);
 assert.ok(ruleAt('s6-a1').lines.some(l=>/Cap turns OFF at season end … Trades after the fantasy season can be over cap/.test(l.text)));
 assert.deepEqual(RULEBOOK.topics.filter(t=>t.reworded).map(t=>[t.id,t.reworded]),[['salary-cap',4],['trades',1],['deadlines',1],['standings',1]]);
 const changed=structuredClone(source);changed.topics.find(t=>t.key==='trades').today=['Something else.'];assert.throws(()=>buildRulebook(changed),/no longer in the rules file/);
});
test('the deadlines page takes its days from the league calendar: 2027’s, and a day nobody has set says so',()=>{
 const t=RULEBOOK.topics.find(t=>t.id==='deadlines'),cal=readPinnedProjection(APP).calendar;assert.equal(datesFor(cal),2027);
 assert.doesNotMatch(JSON.stringify(t),/\b(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) [A-Z][a-z]+ \d|Sept 6|2026-/);assert.ok(RULEBOOK.topics.every(t=>t.datesYear===null));
 const row=(name,i=1)=>withDates(t.table.rows.find(r=>r[0]===name)[i],cal);
 assert.equal(row('Tag submissions'),'Thu, May 27, 2027, midnight ET');assert.equal(row('Restructures'),'Sun, Sep 5, 2027');assert.equal(row('Preseason MYM'),'Week 3 kickoff · not set for 2027 yet');
 const year=inDateOrder(t.timeline,cal),when=what=>withDates(year.find(e=>e.what===what).when??'{tradeDeadline}',cal);
 assert.equal(when('Rookie Draft'),'Sun, May 30, 2027');assert.equal(when('Expired Rookie Auction opens'),'Mon, May 31, 2027 · 6:00 AM ET');assert.equal(when('FA Auction starts'),'Sat, Jul 31, 2027 · 12:00 PM ET');assert.equal(when('Trade deadline'),'Not set for 2027 yet');assert.equal(when('Restructure window'),'March through Sun, Sep 5, 2027');
 assert.ok(year.findIndex(e=>e.what==='Rookie Draft')<year.findIndex(e=>e.what==='Expired Rookie Auction opens'));assert.equal(year.length,t.timeline.length);
 const keys=new Set(cal.rows.map(r=>r.key));for(const [,key] of JSON.stringify(t).matchAll(/\{(\w+)\}/g))assert.ok(keys.has(key),key);
 assert.equal(withDates('{contractDeadline}',null),'See the league calendar');
 assert.equal(datesFor({snapshotDate:'2027-09-06',rows:cal.rows}),2027);assert.equal(datesFor({snapshotDate:'2026-09-06',rows:cal.rows}),2026);
 assert.equal(datesYear({title:'x',when:'Sun Sept 5'},2026),2027);assert.equal(datesYear({title:'x',when:'by Labor Day'},2026),null);assert.throws(()=>datesYear({title:'x',when:'Sun Sept 6, Sun Sept 7'},2026),/one year/);
 assert.equal(searchRules('contract deadline').find(f=>f.topic.id==='deadlines').topic,t);
});
test('Classic MFL asks for Lite Mode only through the shared link, and says it hasn’t been checked',()=>{
 const text=onPage(()=>read(OnMfl()));
 if(LEAGUE_LINKS.lite)assert.match(text,/asks for Lite Mode\. We haven’t checked that it turns on from here\./);else assert.doesNotMatch(text,/Lite Mode/);
});

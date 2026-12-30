// Rules & Help with league data: the rulebook by topic, rule changes, where old tools went, and the words this site uses.
// Every rule line comes from src/data/rulebook.js, which is copied from the league rules. No rule is written or reworded here.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PageHead,SectionTabs,sectionHref} from '../kit/kit.js';
import {Note} from '../../screens/shared.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {todayOr} from '../../data/today.js';
import {snapshotDateLabel,weekdayDateLabel,plural} from '../../format/index.js';
import {Propose,Guides,Messages,OnMfl} from './help_more.js';
import {Mark} from '../league/parts.js';
import {Moved,Glossary} from './moved.js';
import {RULINGS_TAB,RulingsPage} from '../front_office/rulings.js';
import {movesContext} from '../moves/move_list.js';
import {OFFICIAL} from '../../data/official_rules.js';
import {AllRules,Excerpt,RulePage,TOPIC_USED,PLACES,citedBy,changedLabel,changesHref,ruleAt,ruleHref,rulesHref,searchOfficial} from './official.js';
export {MOVED} from './moved.js';

export const HELP_TABS=Object.freeze(['Rulebook','Proposals and changes',RULINGS_TAB,'How-to guides','Where did everything go?','Messages and polls','Classic MFL','Glossary']);
const AREA='rules-help';
export const topicHref=id=>'#/'+AREA+'/'+id;
/** "Tagging a Player" -> "Tagging a player", as the approved pages write it. */
export const sentence=t=>t.split(' ').map((w,i)=>i&&/^[A-Z][a-z]/.test(w)?w.toLowerCase():w).join(' ');
const words=v=>typeof v==='string'?v:Array.isArray(v)?v.map(words).join(' '):v&&typeof v==='object'?Object.values(v).map(words).join(' '):'';
/** The season whose dates the page gives: the first with a contract deadline still ahead, or the last one the calendar has. */
export function datesFor(calendar){
 if(!calendar)return null;const set=calendar.rows.filter(r=>r.key==='contractDeadline'&&r.start).sort((a,b)=>a.season-b.season),today=todayOr(calendar.snapshotDate);return (set.find(r=>r.start>=today)??set.at(-1))?.season??null;
}
const DATE=/\{(\w+)\}/g,dated=t=>words([t.numbers,t.table,t.timeline]).search(DATE)>=0;
/** Rule text with the league calendar's own day where it names one: "{contractDeadline}" -> "Sun, Sep 5, 2027". A day nobody has set says so. */
export function withDates(text,calendar=LOCAL_STANDINGS?.calendar??null){
 if(typeof text!=='string')return text;
 const season=datesFor(calendar),row=key=>calendar?.rows.find(r=>r.key===key&&r.season===season),alone=/^\{\w+\}$/.test(text);
 return text.replace(DATE,(_,key)=>{const r=row(key);if(!season)return (alone?'See':'see')+' the league calendar';return r?.start?alone&&!r.end?whenLabel(r):weekdayDateLabel(r.start):(alone?'Not':'not')+' set for '+season+' yet';});
}
const topicText=t=>withDates(words([t.title,t.summary,t.today,t.numbers,t.table,t.timeline,t.examples,t.gotchas,t.rules])).toLowerCase();
/** Topics holding every word typed, best title match first, with the line that matched. */
export function searchRules(query,book=RULEBOOK){
 const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
 if(!terms.length)return book.topics.map(topic=>({topic,line:null}));
 const tests=terms.map(w=>w.length>2?t=>t.includes(w):t=>t.startsWith(w)||new RegExp('[^a-z0-9]'+w.replace(/[^a-z0-9]/g,'\\$&')).test(t)),has=text=>{const t=text.toLowerCase();return tests.every(f=>f(t));};   // one or two letters have to start a word
 return book.topics.filter(t=>has(topicText(t))).map(topic=>{
  const lines=[topic.summary,...topic.today,...topic.gotchas,...topic.numbers.map(([k,v])=>k+': '+v),...(topic.table?.rows.map(r=>r.join(' · '))??[]),...topic.timeline.map(e=>[e.what,e.when,e.detail].filter(Boolean).join(' · ')),...topic.examples.map(e=>e.title+': '+e.lines.join('. '))].map(x=>withDates(x));
  return {topic,line:lines.find(has)??null,title:has(topic.title)};
 }).sort((a,b)=>Number(b.title)-Number(a.title));
}
const leagueDate=key=>{const c=LOCAL_STANDINGS?.calendar,r=c?.rows.find(r=>r.key===key&&r.season===LOCAL_STANDINGS.season);return r?.start?whenLabel(r):null;};
/** The year's events. Two whose days are set go in the order those days fall that year; everything else keeps its place. */
export function inDateOrder(events,calendar=LOCAL_STANDINGS?.calendar??null){
 const season=datesFor(calendar),day=e=>{const key=/^\{(\w+)\}$/.exec(e.when??'')?.[1];return key?calendar?.rows.find(r=>r.key===key&&r.season===season)?.start??null:null;},sorted=events.filter(day).sort((a,b)=>day(a)<day(b)?-1:1);
 return events.map(e=>day(e)?sorted.shift():e);
}
const list=lines=>h('ul',{class:'ut-lines'},lines.map(x=>h('li',null,x)));
/** The plain-language part of a topic, in the order the rulebook gives. The numbers go on top, and examples and earlier versions have their own cards. */
const EXPLAIN={
 today:t=>list(t.today),
 table:t=>[h('h4',null,t.table.caption),DataTable({caption:t.table.caption,tableClass:'dt-text ut-table',rows:t.table.rows.map(cells=>({cells})),columns:t.table.head.map((label,i)=>({key:'c'+i,label:label||h('span',{class:'sr-only'},'Item'),id0:i===0,render:r=>withDates(r.cells[i])}))})],
 timeline:t=>[h('h4',null,'The league year'),h('ol',{class:'ut-timeline'},inDateOrder(t.timeline).map(e=>h('li',null,h('b',{class:'ut-when'},withDates(e.when??'{tradeDeadline}')),h('div',null,h('b',null,e.what),e.detail?h('p',null,e.detail):null))))],
 gotchas:t=>[h('h4',null,'Details that matter'),list(t.gotchas)],
};
const Block=(cls,mark,title,note,...body)=>h('section',{class:'ru-card '+cls},h('div',{class:'ru-h'},mark,title?h('h3',null,title):null,note?h('span',{class:'muted'},note):null),body);
const MONTH=/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/;
const decisionsFor=t=>{const names=citedBy(t.id).map(r=>r.title);return RULEBOOK.changes.filter(c=>c.affects.some(a=>names.includes(a)));};
const outcome=c=>h('span',{class:'state '+(c.result==='Rejected'?'error':'confirmed')},c.result+(c.vote?' '+c.vote:''));
function article(t,heading){
 heading.textContent=sentence(t.title);
 const deadline=t.calendarDates?leagueDate('tradeDeadline'):null,decided=decisionsFor(t),group=RULEBOOK.groups.find(g=>g.id===t.group);
 return h('article',{class:'ut-rule ru-page'},h('p',{class:'ru-crumb'},h('span',{class:'muted'},sentence(group.title)),' › ',h('b',null,sentence(t.title))),heading,h('p',{class:'ut-summary'},t.summary),
  t.numbers.length?h('dl',{class:'ut-numbers ru-numbers'},t.numbers.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,withDates(v))))):null,
  dated(t)&&datesFor(LOCAL_STANDINGS?.calendar)?h('p',{class:'ut-date'},h('b',null,'These are '+datesFor(LOCAL_STANDINGS.calendar)+'’s dates'),', from the ',h('a',{class:'ulink',href:'#/calendar'},'league calendar'),'. A day nobody has set yet says so.'):null,
  Excerpt(t.id),
  Block('is-explained',Mark('explanation'),'What this means for you','Plain-language guidance; the official rule governs',
   deadline?h('p',{class:'ut-date'},h('b',null,EVENT_NAMES.tradeDeadline+' this season: '),deadline,' · ',h('a',{class:'ulink',href:'#/calendar'},'League calendar')):null,
   t.order.filter(b=>EXPLAIN[b]&&(b!=='gotchas'||t.gotchas.length)).map(b=>EXPLAIN[b](t)),
   t.leftOut?Note(plural(t.leftOut,'line')+' of this topic '+(t.leftOut===1?'isn’t':'aren’t')+' shown because a later ruling changed '+(t.leftOut===1?'it':'them')+' or the wording needs a fix. Ask the commissioner if you need that part.'):null,
   t.reworded?Note(plural(t.reworded,'line')+' here '+(t.reworded===1?'follows':'follow')+' a later ruling instead of the older wording.'):null),
  t.examples.map(e=>Block('is-explained',Mark('example','Worked example'),e.title,null,list(e.lines))),
  t.history.length?Block('is-earlier',Mark('earlier'),'Earlier versions of this rule',null,h('ul',{class:'ut-lines'},t.history.map(x=>h('li',null,x+'.',MONTH.test(x)?null:h('span',{class:'muted'},' Exact date not recorded.'))))):null,
  decided.length?Block('is-changed',Mark('changed'),'Decisions behind it','From the league’s decision records',h('ul',{class:'ut-lines'},decided.map(c=>h('li',null,h('b',null,snapshotDateLabel(c.date)+': '),h('a',{class:'ulink',href:changesHref},c.title),' ',outcome(c))))):null,
  Block('is-proposed',Mark('proposed'),'Open votes aren’t connected here',null,h('p',{class:'muted'},'Proposals are listed under ',h('a',{class:'ulink',href:sectionHref(AREA,'Proposals and changes')},'Proposals and changes'),' and never shown here as a rule.')));
}
const ASKED={lineups:'Why can’t I start him?',taxi:'Why can’t I move him?',acquiring:'Why can’t I add him?',cutting:'Why can’t I cut him?',trades:'Why can’t I trade him?','extending-restructuring':'Why can’t I extend him?',tags:'Why can’t I tag him?'};
const count=()=>'Rulebook '+RULEBOOK.version+' · '+OFFICIAL.rules.length+' rules and '+RULEBOOK.topics.length+' topics · the same rulebook as the phone app. Dates appear only where the rulebook records them.';
const Questions=()=>h('section',{class:'hp'},h('h3',null,'Common questions'),h('ul',{class:'ut-plain ru-links'},RULEBOOK.questions.map(q=>h('li',null,h('a',{class:'ulink',href:topicHref(q.topic)},q.q)))),h('p',{class:'muted cap'},count()));
function aside(t){
 const cited=citedBy(t.id),place=TOPIC_USED[t.id];
 return h('aside',{class:'ut-context ru-side','aria-label':'About this topic'},
  h('section',{class:'hp'},h('h3',null,'Rules cited'),cited.length?h('ul',{class:'ru-cited'},cited.map(r=>h('li',null,h('b',null,r.id),h('span',null,h('a',{class:'ulink',href:ruleHref(r.at)},r.title),h('small',null,'Section '+r.section)),h('small',null,changedLabel(r))))):h('p',{class:'muted'},'The rulebook cites none for this topic.')),
  h('section',{class:'hp'},h('h3',null,'Where it’s used'),h('p',{class:'muted'},PLACES[place][0]),h('a',{class:'ubtn sm',href:PLACES[place][1]},'Open '+PLACES[place][0].split(' › ').at(-1))),
  ASKED[t.id]?h('section',{class:'hp'},h('h3',null,ASKED[t.id]),h('p',{class:'muted'},'When the league turns a move down, its reason shows beside the move in the league’s own words. Moves aren’t sent from this site yet, so there’s none to show.')):null,
  Questions());
}
let query='',openByLink=false;
/** page: 'all' (every rule), 'rule' (one of them), 'changes' (what was decided), or null for a topic. */
function Rulebook({topic,page,rule}){
 const heading=h('h2',{id:'help-heading',tabindex:'-1'}),rail=h('div',{class:'ut-topics'}),status=h('p',{role:'status',class:'muted cap'}),byLink={click:()=>{openByLink=true;}};
 const link=(text,href,here,line)=>h('a',{class:'ut-topic',href,'aria-current':here?'page':null,on:byLink},h('b',null,text),line?h('small',null,line):null),topicLink=(t,line)=>link(sentence(t.title),topicHref(t.id),!page&&t===topic,line);
 function draw(){
  const found=searchRules(query),searching=Boolean(query.trim()),rules=searching?searchOfficial(query):[];
  status.textContent=searching?found.length||rules.length?[found.length?plural(found.length,'topic'):null,rules.length?plural(rules.length,'rule'):null].filter(Boolean).join(' and ')+' found':'No topic or rule has those words.':'';
  rail.replaceChildren(...(searching?[found.length?h('section',null,h('h2',null,'Topics'),found.map(f=>topicLink(f.topic,f.line))):null,rules.length?h('section',null,h('h2',null,'Rules'),rules.map(f=>link(f.rule.id+' · '+f.rule.title,ruleHref(f.rule.at),f.rule===rule,f.line??'Section '+f.rule.section))):null].filter(Boolean):
   [...RULEBOOK.groups.map(g=>h('section',null,h('h2',null,sentence(g.title)),RULEBOOK.topics.filter(t=>t.group===g.id).map(t=>topicLink(t)))),h('section',null,h('h2',null,'Also'),link('All '+OFFICIAL.rules.length+' rules by section',rulesHref,page==='all'||page==='rule'),link('Recent changes',changesHref,page==='changes'))]));
 }
 const input=h('input',{id:'rules-search',type:'search',class:'field',value:query,on:{input:e=>{query=e.target.value;draw();}}});
 draw();
 if(openByLink){openByLink=false;queueMicrotask(()=>heading.focus({preventScroll:true}));}
 return h('div',{class:'ut-split ut-rule-layout ru-layout'+(page==='all'?' is-wide':'')},h('nav',{class:'ut-rail','aria-label':'Rule topics'},h('label',{class:'fo-field',for:'rules-search'},'Search the rules',input),status,rail),
  page==='all'?AllRules(heading):page==='rule'?RulePage(rule,heading,topicHref,sentence):page==='changes'?h('article',{class:'ut-rule ru-page'},(heading.textContent='Recent changes',heading),h('p',{class:'ut-summary'},'What the league has decided, newest first.'),Decided()):article(topic,heading),
  page==='all'?null:page?h('aside',{class:'ut-context ru-side','aria-label':'About the rulebook'},Questions()):aside(topic));
}
const BODY={h:x=>h('h4',null,x),p:x=>h('p',null,x)};
/** Proposal text, with runs of points gathered into one list. */
function proposal(text){
 const out=[];
 for(const [kind,x] of text){if(kind!=='li'){out.push(BODY[kind](x));continue;}
  if(out.at(-1)?.tagName!=='UL')out.push(h('ul',{class:'ut-lines'}));out.at(-1).append(h('li',null,x));}
 return out;
}
/** The league's decision records. A rejected one stays listed, marked Rejected, and is never a rule. */
const Decided=()=>[h('ol',{class:'ut-change-list'},RULEBOOK.changes.map(c=>h('li',null,
  h('div',{class:'ut-change-when'},h('b',null,snapshotDateLabel(c.date)),outcome(c)),
  h('div',null,h('p',{class:'ru-rec'},Mark('record')),h('h3',null,c.title),c.affects.length?h('p',{class:'muted cap'},'Affects: '+c.affects.join(', ')):null,c.text.length?h('details',null,h('summary',null,'What was proposed'),proposal(c.text)):null)))),
 Note('Changes recorded since '+snapshotDateLabel(RULEBOOK.changes.at(-1).date)+'.')];
const Changes=()=>h('div',{class:'ut-changes'},h('h2',{id:'help-heading',tabindex:'-1'},'Proposals and changes'),Propose(),h('h3',null,'Decided so far'),Decided());
/** Which tab and topic an address means. Old links used ?topic=. */
export function helpPlace(hash){
 const slug=(/^#\/rules-help\/([a-z0-9-]+)/.exec(hash)||[])[1]??new URLSearchParams(hash.split('?')[1]||'').get('topic'),topic=RULEBOOK.topics.find(t=>t.id===slug);
 const [,at]=/^#\/rules-help\/all-rules\/([a-z0-9-]+)/.exec(hash)||[],rule=at?ruleAt(at):null;
 if(slug==='all-rules')return {topic:RULEBOOK.topics[0],tab:HELP_TABS[0],page:rule?'rule':'all',rule};
 if(slug==='recent-changes')return {topic:RULEBOOK.topics[0],tab:HELP_TABS[0],page:'changes'};
 if(slug==='rule-changes')return {topic:RULEBOOK.topics[0],tab:'Proposals and changes'};   // its earlier address
 return {topic:topic??RULEBOOK.topics[0],tab:topic?HELP_TABS[0]:HELP_TABS.find(t=>sectionHref(AREA,t)==='#/'+AREA+'/'+slug)??HELP_TABS[0]};
}
export function LeagueHelp({actions,franchise}){
 const place=helpPlace(location.hash),{tab}=place,tabs=SectionTabs({area:AREA,label:'Rules and help sections',sections:HELP_TABS,active:tab});
 tabs.append(h('a',{class:'ubtn',href:'#/settings-privacy'},'Privacy'));   // its own page, one click away as on the approved row
 return h('div',{class:'pg research-page ut-page ut-help'},PageHead({title:'Rules & Help',stamp:'The UPS rulebook and help',right:h('span',{class:'sub ru-ver'},'Rulebook '+RULEBOOK.version+' · updated '+snapshotDateLabel(RULEBOOK.textDate))}),
  h('div',{class:'ru-tabs'},tabs,h('p',{class:'ru-report'},'Something wrong? ',h('button',{type:'button',class:'linklike',on:{click:e=>actions.reportIssue(e.currentTarget)}},'Report a problem'))),
  h('section',{class:'fo-panel','aria-labelledby':'help-heading'},tab==='Rulebook'?Rulebook(place):tab==='Proposals and changes'?Changes():tab===RULINGS_TAB?RulingsPage(movesContext(LOCAL_STANDINGS,franchise.id)):tab==='How-to guides'?Guides():tab==='Messages and polls'?Messages():tab==='Classic MFL'?OnMfl():tab==='Glossary'?Glossary():Moved(actions)));
}

// Rules & Help with league data: the rulebook by topic, rule changes, where old tools went, and the words this site uses.
// Every rule line comes from src/data/rulebook.js, which is copied from the league rules. No rule is written or reworded here.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {PageHead,SectionTabs,sectionHref} from '../kit/kit.js';
import {Note} from '../../screens/shared.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {snapshotDateLabel,plural} from '../../format/index.js';
import {Propose,Guides,Messages,OnMfl} from './help_more.js';

export const HELP_TABS=Object.freeze(['Rulebook','Proposals and changes','How-to guides','Where did everything go?','Messages and polls','Classic MFL','Glossary']);
const AREA='rules-help';
export const topicHref=id=>'#/'+AREA+'/'+id;
const words=v=>typeof v==='string'?v:Array.isArray(v)?v.map(words).join(' '):v&&typeof v==='object'?Object.values(v).map(words).join(' '):'';
const TEXT=new Map(RULEBOOK.topics.map(t=>[t.id,words([t.title,t.summary,t.today,t.numbers,t.table,t.timeline,t.examples,t.gotchas,t.rules]).toLowerCase()]));
/** Topics holding every word typed, best title match first, with the line that matched. */
export function searchRules(query,book=RULEBOOK){
 const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
 if(!terms.length)return book.topics.map(topic=>({topic,line:null}));
 const has=text=>terms.every(w=>text.toLowerCase().includes(w));
 return book.topics.filter(t=>has(TEXT.get(t.id)??words(t))).map(topic=>{
  const lines=[topic.summary,...topic.today,...topic.gotchas,...topic.numbers.map(n=>n.join(': ')),...(topic.table?.rows.map(r=>r.join(' · '))??[]),...topic.timeline.map(e=>[e.what,e.when,e.detail].filter(Boolean).join(' · ')),...topic.examples.map(e=>e.title+': '+e.lines.join('. '))];
  return {topic,line:lines.find(has)??null,title:has(topic.title)};
 }).sort((a,b)=>Number(b.title)-Number(a.title));
}
const leagueDate=key=>{const c=LOCAL_STANDINGS?.calendar,r=c?.rows.find(r=>r.key===key&&r.season===LOCAL_STANDINGS.season);return r?.start?whenLabel(r):null;};
const list=lines=>h('ul',{class:'ut-lines'},lines.map(x=>h('li',null,x)));
const BLOCKS={
 today:t=>['The rule today',t.today.map(x=>h('p',null,x))],
 numbers:t=>[null,h('dl',{class:'ut-numbers'},t.numbers.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))))],
 table:t=>[t.table.caption,DataTable({caption:t.table.caption,tableClass:'dt-text ut-table',rows:t.table.rows.map(cells=>({cells})),columns:t.table.head.map((label,i)=>({key:'c'+i,label:label||h('span',{class:'sr-only'},'Item'),id0:i===0,render:r=>r.cells[i]}))})],
 timeline:t=>['The league year',h('ol',{class:'ut-timeline'},t.timeline.map(e=>h('li',null,h('b',{class:'ut-when'},e.when??leagueDate('tradeDeadline')??'See the league calendar'),h('div',null,h('b',null,e.what),e.detail?h('p',null,e.detail):null))))],
 examples:t=>['Worked examples',t.examples.map(e=>h('div',{class:'ut-example'},h('h4',null,e.title),h('ol',null,e.lines.map(x=>h('li',null,x)))))],
 gotchas:t=>['Details that matter',list(t.gotchas)],
 era_notes:t=>t.history.length?['How it has changed',list(t.history)]:null,
};
function article(t,heading){
 heading.textContent=t.title;
 const deadline=t.calendarDates?leagueDate('tradeDeadline'):null;
 return h('article',{class:'ut-rule'},heading,h('p',{class:'ut-summary'},t.summary),
  deadline?h('p',{class:'ut-date'},h('b',null,EVENT_NAMES.tradeDeadline+' this season: '),deadline,' · ',h('a',{class:'ulink',href:'#/calendar'},'League calendar')):null,
  t.order.map(b=>BLOCKS[b](t)).filter(Boolean).map(([title,body])=>h('section',null,title?h('h3',null,title):null,body)),
  t.leftOut?Note(plural(t.leftOut,'line')+' of this topic '+(t.leftOut===1?'isn’t':'aren’t')+' shown because a later ruling changed '+(t.leftOut===1?'it':'them')+' or the wording needs a fix. Ask the commissioner if you need that part.'):null);
}
function aside(t){
 const asked=RULEBOOK.questions.filter(q=>q.topic!==t.id);
 return h('aside',{class:'ut-context','aria-label':'About this topic'},
  t.rules.length?[h('h3',null,'League rules behind this'),h('ul',{class:'ut-plain'},t.rules.map(r=>h('li',null,r)))]:null,
  h('h3',null,'Common questions'),h('ul',{class:'ut-plain'},asked.map(q=>h('li',null,h('a',{class:'ulink',href:topicHref(q.topic)},q.q)))),
  h('p',{class:'muted cap'},'Rulebook '+RULEBOOK.version+' · text from '+snapshotDateLabel(RULEBOOK.textDate)));
}
let query='',openByLink=false;
function Rulebook(topic){
 const heading=h('h2',{id:'help-heading',tabindex:'-1'}),rail=h('div',{class:'ut-topics'}),status=h('p',{role:'status',class:'muted cap'});
 const link=(t,line)=>h('a',{class:'ut-topic',href:topicHref(t.id),'aria-current':t===topic?'page':null,on:{click:()=>{openByLink=true;}}},h('b',null,t.title),line?h('small',null,line):null);
 function draw(){
  const found=searchRules(query),searching=Boolean(query.trim());
  status.textContent=searching?found.length?plural(found.length,'topic')+' found':'No topic has those words.':'';
  rail.replaceChildren(...(searching?found.map(f=>link(f.topic,f.line)):RULEBOOK.groups.map(g=>h('section',null,h('h2',null,g.title),RULEBOOK.topics.filter(t=>t.group===g.id).map(t=>link(t))))));
 }
 const input=h('input',{id:'rules-search',type:'search',class:'field',value:query,on:{input:e=>{query=e.target.value;draw();}}});
 draw();
 if(openByLink){openByLink=false;queueMicrotask(()=>heading.focus({preventScroll:true}));}
 return h('div',{class:'ut-split ut-rule-layout'},h('nav',{class:'ut-rail','aria-label':'Rule topics'},h('label',{class:'fo-field',for:'rules-search'},'Search the rules',input),status,rail),article(topic,heading),aside(topic));
}
const BODY={h:x=>h('h4',null,x),p:x=>h('p',null,x)};
/** Proposal text, with runs of points gathered into one list. */
function proposal(text){
 const out=[];
 for(const [kind,x] of text){if(kind!=='li'){out.push(BODY[kind](x));continue;}
  if(out.at(-1)?.tagName!=='UL')out.push(h('ul',{class:'ut-lines'}));out.at(-1).append(h('li',null,x));}
 return out;
}
const Changes=()=>h('div',{class:'ut-changes'},h('h2',{id:'help-heading',tabindex:'-1'},'Proposals and changes'),Propose(),h('h3',null,'Decided so far'),
 h('ol',{class:'ut-change-list'},RULEBOOK.changes.map(c=>h('li',null,
  h('div',{class:'ut-change-when'},h('b',null,snapshotDateLabel(c.date)),h('span',{class:'state '+(c.result==='Rejected'?'error':'confirmed')},c.result+(c.vote?' '+c.vote:''))),
  h('div',null,h('h3',null,c.title),c.affects.length?h('p',{class:'muted cap'},'Affects: '+c.affects.join(', ')):null,c.text.length?h('details',null,h('summary',null,'What was proposed'),proposal(c.text)):null)))),
 Note('Changes recorded since '+snapshotDateLabel(RULEBOOK.changes.at(-1).date)+'. Votes in progress aren’t listed here.'));
/** [old tool, where it is now, address]. Only places that exist in this version. */
export const MOVED=Object.freeze([
 ['Roster Workbench','Front Office › Roster & Contracts',sectionHref('front-office','Roster & Contracts')],['Contract actions and cap planning','Front Office › Cap Plan',sectionHref('front-office','Cap Plan')],
 ['Draft picks you hold','Front Office › Draft Picks',sectionHref('front-office','Draft Picks')],['Trade War Room','Market › Trade war room',sectionHref('market','Trade war room')],
 ['Free agents and blind bids','Market › Free agents',sectionHref('market','Free agents')],['Auction research','Auctions › Prepare',sectionHref('auctions','Prepare')],['Auction results','Auctions › League results',sectionHref('auctions','League results')],
 ['Rookie draft results','Rookie Draft › Results',sectionHref('rookie-draft','Results')],['Player research','Players','#/players'],['Stats leaderboards','Statistics','#/statistics'],['Matchups and lineup','Game Day','#/game-day'],
 ['Standings and playoff picture','League › Standings',sectionHref('league','Standings')],['Transaction reports','League › Transactions',sectionHref('league','Transactions')],['Weekly articles and previews','UPS Center','#/ups-center'],['Message board and polls','Rules & Help › Messages and polls',sectionHref(AREA,'Messages and polls')],['Champions and past seasons','League › History',sectionHref('league','History')],['Rulebook','Rules & Help › Rulebook',sectionHref(AREA,'Rulebook')]]);
const Moved=actions=>[h('h2',{id:'help-heading',tabindex:'-1'},'Where did everything go?'),
 DataTable({caption:'Old tools and where they are now',tableClass:'dt-text ut-table',rows:MOVED.map(([old,now,href])=>({old,now,href})),columns:[{key:'old',label:'You used to use',id0:true},{key:'now',label:'It’s here now',render:r=>h('a',{class:'ulink',href:r.href},r.now)}]}),
 h('p',null,'Press / on any page to search for a player or a page. To see the site as another team does, use the team menu at the top right.'),Button({label:'Can’t find something? Report it',onClick:e=>actions.reportIssue(e.currentTarget)})];
const GLOSSARY=Object.freeze([['AAV','Average annual value: the contract’s total divided by its years.'],['TCV','Total contract value.'],['MYM','Mid-Year Multi.'],['WW','Waiver wire.'],['FCFS','First come, first served.'],['ERA','Expired Rookie Auction.'],['IR','Injured reserve.'],
 ['IDP','Individual defensive players: linemen, linebackers and defensive backs.'],['PPG','Points per game: points divided by weeks with a score.'],['All-Play','Each week’s score compared with every other team’s, not only your opponent’s.'],['Weekly finish','Where a player’s score ranked at the position that week.'],
 ['Projected','Worked out from what is signed today. It will change.'],['Not available','The number isn’t known. It never means zero.'],['Not confirmed','A move was sent but MFL hasn’t shown it yet. Check before you try again.']]);
const Glossary=()=>[h('h2',{id:'help-heading',tabindex:'-1'},'Glossary'),h('dl',{class:'ut-glossary'},GLOSSARY.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),h('p',{class:'muted cap'},'These are the words this site uses. For the rule itself, see the Rulebook.')];
/** Which tab and topic an address means. Old links used ?topic=. */
export function helpPlace(hash){
 const slug=(/^#\/rules-help\/([a-z0-9-]+)/.exec(hash)||[])[1]??new URLSearchParams(hash.split('?')[1]||'').get('topic'),topic=RULEBOOK.topics.find(t=>t.id===slug);
 if(slug==='rule-changes')return {topic:RULEBOOK.topics[0],tab:'Proposals and changes'};   // its earlier address
 return {topic:topic??RULEBOOK.topics[0],tab:topic?HELP_TABS[0]:HELP_TABS.find(t=>sectionHref(AREA,t)==='#/'+AREA+'/'+slug)??HELP_TABS[0]};
}
export function LeagueHelp({actions}){
 const {tab,topic}=helpPlace(location.hash);
 return h('div',{class:'pg research-page ut-page ut-help'},PageHead({title:'Rules & Help',stamp:'Rulebook text from '+snapshotDateLabel(RULEBOOK.textDate)}),SectionTabs({area:AREA,label:'Rules and help sections',sections:HELP_TABS,active:tab}),
  h('section',{class:'fo-panel','aria-labelledby':'help-heading'},tab==='Rulebook'?Rulebook(topic):tab==='Proposals and changes'?Changes():tab==='How-to guides'?Guides():tab==='Messages and polls'?Messages():tab==='Classic MFL'?OnMfl():tab==='Glossary'?Glossary():Moved(actions)));
}

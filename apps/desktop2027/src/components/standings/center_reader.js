// Reads one published UPS Center issue inside the app. Text arrives as plain nodes (scripts/lib/center_articles.mjs) and is only ever
// written as text, never as markup. Outside links and pictures are not in this build, and the page says so.
import {h} from '../../lib/dom.js';
import {centerArticles} from '../../data/center_now.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {Note} from '../../screens/shared.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {Mark,Panel,pairs,go,CORRECTIONS} from '../league/parts.js';
export const hasArticle=(issue,all=centerArticles())=>Boolean(issue&&all?.issues.some(a=>a.id===issue.id));
export const articleFor=(issue,all=centerArticles())=>all?.issues.find(a=>a.id===issue?.id)??null;
/** One address per issue: week-14, team-3 or forecast. Any other published piece goes by its own ID. */
export const issueHref=issue=>'#/ups-center/'+(issue.kind==='weekly'?'week-'+issue.week:issue.kind==='team'?'team-'+Number(issue.franchiseId):issue.kind==='forecast'?'forecast':issue.id);
export const issueAt=(hash,issues)=>issues.find(i=>issueHref(i)===hash)??null;
const svg=(tag,attrs,kids)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));el.append(...[].concat(kids??[]));return el;};
/** A bar drawn at the published positions. The numbers are in the text beside it, so it is hidden from screen readers. */
const graph=(bars,marks)=>svg('svg',{class:'rd-graph',width:'100%','aria-hidden':'true',focusable:'false'},[...bars.map(([x,w,tone])=>svg('line',{class:'rd-g-'+tone,x1:x+'%',x2:x+w+'%',y1:'50%',y2:'50%'})),...marks.map(x=>svg('line',{class:'rd-g-mark',x1:x+'%',x2:x+'%',y1:0,y2:'100%'}))]);
const SPAN=/^c(\d{1,2})$/;
/** A table with long text: on a phone each row becomes a card, so every cell carries its column name. */
function stacked(table,at){
 const el=draw(table,at),names=[...el.querySelector('thead tr').children].map(c=>c.textContent);el.classList.add('rd-stack');
 for(const row of el.querySelectorAll('tbody tr'))[...row.children].forEach((c,i)=>{c.dataset.label=names[i];});
 return el;
}
export function draw(n,at){
 if(typeof n==='string')return n;
 let [,cls,...kids]=n;const tag=n[0]==='th'&&!n.slice(2).some(k=>typeof k!=='string'||k.trim())?'td':n[0]; // a blank corner cell is not a header
 if(tag==='br')return h('br');
 if(tag==='crest')return Identity({franchise:franchiseById(cls),slot:'tableCell'});
 if(tag==='graph')return graph(cls,kids[0]);
 if(tag==='axis')return svg('svg',{class:'rd-axis',width:'100%','aria-hidden':'true',focusable:'false'},cls.map(([x,label])=>svg('text',{x:x+'%',y:'75%','text-anchor':'middle'},label)));
 if(cls==='stack')return stacked(kids[0],at);
 if(cls==='pair'&&at.changed?.size)kids=kids.flatMap(k=>typeof k==='string'&&at.changed.has(k.trim())?[['span',0,k,['sup','changed','◆'],['span','sr-only',' MFL’s score changed after this issue']]]:[k]);
 const names=cls?cls.split(' '):[],span=names.map(c=>SPAN.exec(c)?.[1]).find(Boolean),shown=names.filter(c=>!SPAN.test(c)&&c!=='rowhead');
 const el=h(tag,{class:shown.length?shown.map(c=>['num','meta','sr-only'].includes(c)?c:'rd-'+c).join(' '):null,colspan:span??null,scope:tag==='th'?(names.includes('rowhead')?'row':'col'):null},kids.map(k=>draw(k,at)));
 return tag==='table'?h('div',{class:'rd-table',role:'region',tabindex:'0','aria-label':'Table '+(++at.table)+' in '+at.title},el):el;
}
const leftOut=l=>{
 const parts=[l.links?plural(l.links,'outside link'):null,l.pictures?plural(l.pictures,'picture'):null,l.notes?'the notes on sources and method':null].filter(Boolean);
 return 'The words are as published.'+(parts.length?' Not included here: '+(parts.length>2?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts.join(' and '))+'.':'');
};
// A heading followed by bars is one figure, with the caption under it.
function figures(body,at,changed){
 const out=[];let box=null;const close=()=>{if(!box)return;const moved=changed.filter(c=>box.texts.has(c.text));if(moved.length)box.el.append(Changed(moved));box=null;};
 body.forEach((n,i)=>{
  const kind=Array.isArray(n)&&n[0]==='div'?n[1]:Array.isArray(n)&&n[0]==='p'?n[1]:null,next=body[i+1];
  if(kind==='tag'&&!box&&Array.isArray(next)&&next[1]==='bar'){box={el:h('div',{class:'rd-box'}),texts:new Set()};out.push(box.el);}
  if(box&&(kind==='bar'||kind==='tag'&&Array.isArray(next)&&next[1]==='bar'||kind==='cap')){if(kind==='bar')for(const c of changed)if(JSON.stringify(n).includes(c.text))box.texts.add(c.text);box.el.append(draw(n,at));if(kind==='cap')close();return;}
  close();out.push(draw(n,at));
 });
 close();return out;
}
const Changed=list=>h('p',{class:'rd-late'},h('b',null,'MFL’s score changed after this issue'),' · ',[...new Set(list.map(c=>c.week))].map(w=>'Week '+w+': '+list.filter(c=>c.week===w).map(c=>franchiseById(c.franchiseId).name+' '+c.was.toFixed(1)+' → '+c.now.toFixed(1)).join(', ')).join('. ')+'. The issue keeps the figures it was published with. ',h('a',{class:'ulink',href:CORRECTIONS},'See every score change'),'.');
const nameOf=i=>i.kind==='weekly'?'Week '+i.week:i.franchiseId?franchiseById(i.franchiseId).name:i.kind==='forecast'?'Season forecast':articleFor(i)?.headline??'UPS Center feature';
const WEEK_STATE={final:'Final',unofficial:'Final, unofficial',on:'Live · not final',open:'Not played yet'};
/** What League says now, beside an issue that never changes. */
function FromLeague(issue,league){
 const week=issue.kind==='weekly'&&issue.week<league.lastWeek?issue.week+1:null;
 return Panel('From League',pairs([week?['Week '+week,go(WEEK_STATE[league.state(week)],'league/scores-and-schedule')]:null,league.brackets?['Brackets',go('League standings','league/standings/brackets')]:['Standings',go('League standings','league/standings')],['Chances',go('Forecast history','league/standings/forecast-history')]]));
}
/** league: {lastWeek, state(week), brackets, changed(body)}: what the reader needs from the league's own record. */
export function IssueReader({issue,title,dates,older=null,newer=null,league}){
 const a=articleFor(issue),heads=[],weekly=issue.kind==='weekly',team=issue.franchiseId?franchiseById(issue.franchiseId):null,season=issue.id.slice(0,4);
 const sections=a.sections.map(s=>{
  const changed=league.changed(s.body),at={title:s.title,table:0,changed:new Set(changed.map(c=>c.text))};
  const head=h('h3',{tabindex:'-1'},s.title);heads.push(head);
  return h('section',{class:'rd-section'},head,s.note?h('p',{class:'rd-sub'},'— '+s.note):null,figures(s.body,at,changed));
 });
 const jump=el=>{el.scrollIntoView({block:'start'});el.focus({preventScroll:true});};
 const buttons=a.sections.map((s,i)=>h('button',{type:'button',class:'linklike',on:{click:()=>jump(heads[i])}},s.title));
 follow(sections,buttons);
 const step=(i,label,arrow)=>i?h('a',{class:'lg-go rd-'+label.toLowerCase(),href:issueHref(i)},arrow==='‹'?h('span',{'aria-hidden':'true'},'‹ '):null,h('span',{class:'sr-only'},label+': '),nameOf(i)+(weekly?' · '+snapshotDateLabel(i.publishedOn):''),arrow==='›'?h('span',{'aria-hidden':'true'},' ›'):null):null;
 const later=step(newer,weekly?'Later':'Next','›')??(weekly&&issue.week<league.lastWeek?h('span',{class:'muted'},'Week '+(issue.week+1)+' · not yet published'):h('span'));
 const contents=h('nav',{class:'rd-contents','aria-label':'In this issue'},h('h3',null,'In this issue'),h('ol',null,buttons.map(b=>h('li',null,b))),issue.readMinutes?h('p',{class:'muted cap'},issue.readMinutes+' min read'):null);
 return h('article',{class:'rd-issue','aria-labelledby':'center-heading'},
  h('div',{class:'rd-head'},a.kicker?h('p',{class:'cf-kick rd-kicker'},a.kicker):null,h('h2',{class:'lg-headline',id:'center-heading',tabindex:'-1'},title),a.dek?h('p',{class:'center-dek'},a.dek):null,h('p',{class:'cf-by'},dates,' ',Mark('editorial'),h('span',null,' official results live in League')),a.desk?h('p',{class:'muted cap'},a.desk):null,
   weekly||issue.kind==='feature'?null:Note('Rosters, ranks and odds are from the day this was published, not today.'),
   a.facts.length?h('dl',{class:'rd-facts'},a.facts.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))):null),
  contents,h('div',{class:'rd'},sections,Note(leftOut(a.left)),h('nav',{class:'rd-nav','aria-label':'More issues'},step(older,weekly?'Earlier':'Previous','‹')??h('span'),h('a',{class:'lg-go',href:weekly||issue.kind==='feature'?'#/ups-center/archive':'#/ups-center/coverage'},weekly||issue.kind==='feature'?'All weekly issues':'All preseason previews'),later)),
  h('aside',{class:'rd-about','aria-label':'About this issue'},Panel('About this issue',team?h('p',{class:'rd-crest'},Identity({franchise:team,slot:'homeSpotlight'})):null,pairs([['Published',snapshotDateLabel(issue.publishedOn)],issue.updatedOn?['Updated',snapshotDateLabel(issue.updatedOn)]:null,['Covers',weekly?'Week '+issue.week+(issue.playoffPreviewWeek?' · Week '+issue.playoffPreviewWeek+' preview':''):issue.kind==='feature'?(issue.week?'Week '+issue.week:season+' season'):(team?team.name:'All twelve teams')+' · '+season+' preseason'],['Type',Mark('editorial')]]),
    h('p',{class:'muted cap'},'Figures are as of publication. Where a weekly score table in the issue no longer matches MFL, a note under it says so.')),FromLeague(issue,league)));
}
/** Marks the section being read in the list beside it. */
function follow(sections,buttons){
 buttons[0]?.setAttribute('aria-current','true');
 if(typeof IntersectionObserver!=='function')return;
 const seen=new Set(),mark=()=>{const i=sections.findIndex(s=>seen.has(s));if(i>=0)buttons.forEach((b,j)=>j===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'));};
 const watch=new IntersectionObserver(list=>{for(const e of list)e.isIntersecting?seen.add(e.target):seen.delete(e.target);mark();},{rootMargin:'-10% 0% -60% 0%'});
 for(const s of sections)watch.observe(s);
}

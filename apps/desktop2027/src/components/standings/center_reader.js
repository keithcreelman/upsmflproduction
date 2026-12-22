// Reads one published UPS Center issue inside the app. Text arrives as plain nodes (scripts/lib/center_articles.mjs) and is only ever
// written as text, never as markup. Outside links and pictures are not in this build, and the page says so.
import {h} from '../../lib/dom.js';
import {CENTER_ARTICLES} from '../../data/center_articles.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';
import {plural} from '../../format/index.js';
export const hasArticle=(issue,all=CENTER_ARTICLES)=>Boolean(issue&&all?.issues.some(a=>a.id===issue.id));
export const articleFor=(issue,all=CENTER_ARTICLES)=>all?.issues.find(a=>a.id===issue?.id)??null;
/** '#/ups-center/week-14' -> 14. Anything else is not an issue address. */
export const weekFromHash=hash=>{const m=/^#\/ups-center\/week-(\d{1,2})$/.exec(hash||'');return m?Number(m[1]):null;};
export const issueHref=issue=>'#/ups-center/week-'+issue.week;
const svg=(tag,attrs,kids)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));el.append(...[].concat(kids??[]));return el;};
/** A bar drawn at the published positions. The numbers are in the text beside it, so it is hidden from screen readers. */
const graph=(bars,marks)=>svg('svg',{class:'rd-graph',width:'100%','aria-hidden':'true',focusable:'false'},[...bars.map(([x,w,tone])=>svg('line',{class:'rd-g-'+tone,x1:x+'%',x2:x+w+'%',y1:'50%',y2:'50%'})),...marks.map(x=>svg('line',{class:'rd-g-mark',x1:x+'%',x2:x+'%',y1:0,y2:'100%'}))]);
const SPAN=/^c(\d{1,2})$/;
function draw(n,at){
 if(typeof n==='string')return n;
 const [,cls,...kids]=n,tag=n[0]==='th'&&!n.slice(2).some(k=>typeof k!=='string'||k.trim())?'td':n[0]; // a blank corner cell is not a header
 if(tag==='br')return h('br');
 if(tag==='crest')return Identity({franchise:franchiseById(cls),slot:'tableCell'});
 if(tag==='graph')return graph(cls,kids[0]);
 if(tag==='axis')return svg('svg',{class:'rd-axis',width:'100%','aria-hidden':'true',focusable:'false'},cls.map(([x,label])=>svg('text',{x:x+'%',y:'75%','text-anchor':'middle'},label)));
 const names=cls?cls.split(' '):[],span=names.map(c=>SPAN.exec(c)?.[1]).find(Boolean),shown=names.filter(c=>!SPAN.test(c)&&c!=='rowhead');
 const el=h(tag,{class:shown.length?shown.map(c=>['num','meta','sr-only'].includes(c)?c:'rd-'+c).join(' '):null,colspan:span??null,scope:tag==='th'?(names.includes('rowhead')?'row':'col'):null},kids.map(k=>draw(k,at)));
 return tag==='table'?h('div',{class:'rd-table',role:'region',tabindex:'0','aria-label':'Table '+(++at.table)+' in '+at.title},el):el;
}
const leftOut=l=>{
 const parts=[l.links?plural(l.links,'outside link'):null,l.pictures?plural(l.pictures,'picture'):null].filter(Boolean);
 return 'The words are as published.'+(parts.length?' Not included here: '+parts.join(' and ')+'.':'');
};
export function IssueReader({issue,title,dates,older=null,newer=null}){
 const a=articleFor(issue),heads=[];
 const sections=a.sections.map(s=>{
  const at={title:s.title,table:0};
  const head=h('h3',{tabindex:'-1'},s.title);heads.push(head);
  return h('section',{class:'rd-section'},head,s.note?h('p',{class:'muted cap'},s.note):null,s.body.map(n=>draw(n,at)));
 });
 const jump=el=>{el.scrollIntoView({block:'start'});el.focus({preventScroll:true});};
 const go=(i,label)=>i?h('a',{class:'ubtn sm',href:issueHref(i)},label+': Week '+i.week):null;
 const nav=label=>h('nav',{class:'rd-nav','aria-label':label},h('a',{class:'ubtn sm',href:'#/ups-center/archive'},'All weekly issues'),go(older,'Earlier'),go(newer,'Later'));
 return h('article',{class:'rd',dataset:{tier:TIERS.verified.id}},nav('Issues'),h('p',{class:'muted cap'},a.kicker),h('h2',{class:'lg-headline',id:'center-heading',tabindex:'-1'},title),h('p',{class:'center-dek'},a.dek),h('p',{class:'muted cap'},a.desk),h('p',{class:'muted cap'},dates),
  h('nav',{class:'rd-contents','aria-label':'In this issue'},h('ol',null,a.sections.map((s,i)=>h('li',null,h('button',{type:'button',class:'linklike',on:{click:()=>jump(heads[i])}},s.title))))),
  sections,Note(leftOut(a.left)),nav('More issues'));
}

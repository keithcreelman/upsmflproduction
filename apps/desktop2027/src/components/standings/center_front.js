// UPS Center's front page and archive: the latest issue, every week of the season with its issue or its gap, how much has been published, and a search
// through the published words. Only published issues are here. A week with nothing says so, and a kind of article nobody has written shows zero.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {CENTER_ARTICLES} from '../../data/center_articles.js';
import {snapshotDateLabel,plural} from '../../format/index.js';
import {LatestIssue,issueTitle} from './center_verified.js';
import {articleFor,hasArticle,issueHref} from './center_reader.js';
export const LAST_WEEK=17;
export const seasonOf=issue=>Number(issue.id.slice(0,4));
/** [{season, before:[forecast, team previews], weeks:[{week, issue|null, state}]}], newest season first. state: published · none (a later issue exists) · later. */
export function archive(center){
 return [...new Set(center.issues.map(seasonOf))].sort((a,b)=>b-a).map(season=>{
  const own=center.issues.filter(i=>seasonOf(i)===season),weekly=new Map(own.filter(i=>i.kind==='weekly').map(i=>[i.week,i])),last=Math.max(-1,...weekly.keys());
  return {season,forecast:own.find(i=>i.kind==='forecast')??null,previews:own.filter(i=>i.kind==='team'),weeks:Array.from({length:LAST_WEEK},(_,i)=>({week:i+1,issue:weekly.get(i+1)??null,state:weekly.has(i+1)?'published':i+1<last?'none':'later'}))};
 });
}
/** What has been published, by kind. */
export const coverage=center=>{const n=(...kinds)=>center.issues.filter(i=>kinds.includes(i.kind)).length;return [['Weekly issues','The week, both brackets and the picks at stake',n('weekly')],['Previews','The season forecast and one preview for each team',n('forecast','team')],['Season reviews','A look back when a season ends',n('review')],['Features','Trade stories and longer reads',n('feature')]];};
const words=n=>typeof n==='string'?n:Array.isArray(n)?n.slice(2).map(words).join(['p','div','li','td','th','tr','h4'].includes(n[0])?' ':''):'';
const plain=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,'\'').toLowerCase();
/** Every section that holds the words: [{issue, section, count, excerpt:[before, found, after]}], in archive order. Without the full text, titles only. */
export function searchIssues(issues,text,all=CENTER_ARTICLES){
 const q=plain(text).trim();if(q.length<2)return [];
 return issues.flatMap(issue=>{
  const a=articleFor(issue,all),parts=a?a.sections.map(s=>({title:s.title,text:s.body.map(words).join(' ').replace(/\s+/g,' ').trim()})):issue.sections.map(title=>({title,text:''})),head=a?.headline??issueTitle(issue);
  return [{title:null,text:[head,a?.dek??''].join('. ')},...parts].flatMap(({title,text:body})=>{
   const full=title?title+'. '+body:body,low=[...full].map(c=>{const p=plain(c);return p.length===1?p:c;}).join(''),count=low.split(q).length-1;if(!count)return [];
   const at=low.indexOf(q),from=Math.max(0,full.lastIndexOf(' ',at-60)+1),end=full.indexOf(' ',at+q.length+70);
   return [{issue,section:title,count,excerpt:[(from?'… ':'')+full.slice(from,at),full.slice(at,at+q.length),full.slice(at+q.length,end<0?undefined:end)+(end<0?'':' …')]}];
  });
 });
}
const where=i=>i.kind==='weekly'?'Week '+i.week:i.kind==='team'?franchiseById(i.franchiseId)?.name+' preview':'Season forecast';
const cell=(title,sub,href)=>h('li',{class:href?'is-out':'is-none'},href?h('a',{href},h('b',null,title),' ',h('small',null,sub)):[h('b',null,title),h('small',null,sub)]);
export function ArchiveStrip(center){
 if(!center.issues.length)return null;
 return h('section',{'aria-label':'Archive'},archive(center).map(s=>h('div',{class:'cf-season'},h('h3',null,s.season+' season'),h('ol',{class:'cf-weeks'},
   s.forecast?cell('Forecast',snapshotDateLabel(s.forecast.publishedOn),issueHref(s.forecast)):null,s.previews.length?cell('Previews',plural(s.previews.length,'team'),'#/ups-center/previews'):null,
   s.weeks.map(w=>w.issue?cell('Week '+w.week,snapshotDateLabel(w.issue.publishedOn),hasArticle(w.issue)?issueHref(w.issue):'#/ups-center/archive'):cell('Week '+w.week,w.state==='none'?'No issue':'Not here yet'))))),
  h('p',{class:'muted cap'},'Issues published by '+snapshotDateLabel(center.snapshotDate)+'. No issues were published for seasons before '+archive(center).at(-1).season+'.'));
}
export function FrontPage(center,me){
 if(!center.issues.length)return StatePanel({kind:'empty',title:'No issue is published yet.'});
 const team=center.issues.filter(i=>i.kind==='team'&&hasArticle(i)).sort((a,b)=>(b.franchiseId===me)-(a.franchiseId===me)).slice(0,4);
 return h('div',{class:'cf'},LatestIssue(center),ArchiveStrip(center),h('div',{class:'cf-two'},
  h('section',null,h('h3',null,'What’s been published'),h('ul',{class:'lg-lines'},coverage(center).map(([name,about,n])=>h('li',null,h('span',null,h('b',{class:'ch-count'},n),h('span',{class:'hs-line'},h('b',null,name),h('small',{class:'muted hs-under'},about))),n?null:h('span',{class:'muted'},'None yet'))))),
  team.length?h('section',null,h('h3',null,'From the team previews'),h('ul',{class:'cf-stories'},team.map(i=>h('li',null,FranchiseCell({franchise:franchiseById(i.franchiseId)}),h('a',{class:'center-story',href:issueHref(i)},articleFor(i).headline),h('small',{class:'muted'},snapshotDateLabel(i.publishedOn)+' · '+i.readMinutes+' min read'))))):null));
}
const searched={text:''};                           // kept for this visit
export function SearchArchive(center){
 const out=h('div'),count=h('p',{role:'status',class:'muted'}),field=h('input',{type:'search',class:'field',id:'cf-find',value:searched.text,placeholder:'A player, a team or any words',on:{input:e=>{searched.text=e.target.value;fill();}}}),full=center.issues.some(i=>hasArticle(i));
 function fill(){
  const text=searched.text.trim(),hits=searchIssues(center.issues,text),shown=hits.slice(0,40);
  count.textContent=text.length<2?(full?'Searches every word of every published issue.':'Searches issue and section titles.'):hits.length?plural(hits.length,'section')+' in '+plural(new Set(hits.map(x=>x.issue.id)).size,'issue')+(hits.length>40?'. The newest 40 are shown.':''):'';
  out.replaceChildren(text.length>=2&&!hits.length?StatePanel({kind:'empty',title:'Nothing published has those words'}):h('ul',{class:'cf-hits'},shown.map(x=>h('li',null,hasArticle(x.issue)?h('a',{class:'center-story',href:issueHref(x.issue)},where(x.issue)+(x.section?' · '+x.section:'')):h('b',null,where(x.issue)+(x.section?' · '+x.section:'')),h('p',null,x.excerpt[0],h('mark',null,x.excerpt[1]),x.excerpt[2]),h('small',{class:'muted'},snapshotDateLabel(x.issue.publishedOn)+(x.count>1?' · '+x.count+' times in this section':''))))));
 }
 fill();return h('div',{class:'cf'},h('label',{for:'cf-find'},'Search every issue'),field,count,out);
}
export const AboutCenter=()=>h('div',{class:'cf reading'},[['What it is','UPS Center is the league’s own weekly magazine: what happened, what is at stake and what is coming up.'],['Opinion, not the record','Issues are written once and keep the numbers they were published with. League standings, scores and history are always on their own pages, and those are right if the two differ.'],['Forecasts in an issue','A forecast printed in an issue is as old as the issue. League › Standings › Forecast history keeps every saved one with its date.'],['Reading only','Nothing on this page publishes an issue or posts anywhere.']].map(([t,b])=>h('section',null,h('h3',null,t),h('p',null,b))));

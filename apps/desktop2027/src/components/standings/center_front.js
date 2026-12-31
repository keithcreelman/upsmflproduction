// UPS Center's front page and archive: the latest issue, every week of the season with its issue or its gap, how much has been published, and a search
// through the published words. Only published issues are here. A week with nothing says so, and a kind of article nobody has written shows zero.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {centerArticles,centerPicture} from '../../data/center_now.js';
import {etDayClock} from '../../live/when.js';
import {snapshotDateLabel,weekdayDateLabel,plural} from '../../format/index.js';
import {Mark} from '../league/parts.js';
import {currentWeek,weekState,isPostseason} from '../league/season_model.js';
import {isUnofficial} from '../league/result_label.js';
import {latestIssue,issueTitle,headlineOf,FULL_TEXT_NOTE} from './center_verified.js';
import {articleFor,hasArticle,issueHref} from './center_reader.js';
export const LAST_WEEK=17;
export const seasonOf=issue=>Number(issue.id.slice(0,4));
/** [{season, forecast, previews, features, weeks:[{week, issue|null, state}]}], newest season first. state: published · none (a later issue exists) · later. */
export function archive(center){
 return [...new Set(center.issues.map(seasonOf))].sort((a,b)=>b-a).map(season=>{
  const own=center.issues.filter(i=>seasonOf(i)===season),weekly=new Map(own.filter(i=>i.kind==='weekly').map(i=>[i.week,i])),last=Math.max(-1,...weekly.keys());
  return {season,forecast:own.find(i=>i.kind==='forecast')??null,previews:own.filter(i=>i.kind==='team'),features:own.filter(i=>i.kind==='feature'),weeks:Array.from({length:LAST_WEEK},(_,i)=>({week:i+1,issue:weekly.get(i+1)??null,state:weekly.has(i+1)?'published':i+1<last?'none':'later'}))};
 });
}
/** What has been published, by UPS Wire family. A family with nothing published says so. */
export const coverage=center=>{const n=(...kinds)=>center.issues.filter(i=>kinds.includes(i.kind)).length,none='no published pieces yet';return [['The Week',n('weekly')?'recaps and previews, in season':none,n('weekly')],['Previews',n('team')?'season forecast and '+plural(n('team'),'team preview'):none,n('forecast','team')],['Trade Desk',none,0],['Dispatches',n('feature')?'one-offs and features':none,n('feature')]];};
const words=n=>typeof n==='string'?n:Array.isArray(n)?n.slice(2).map(words).join(['p','div','li','td','th','tr','h4'].includes(n[0])?' ':''):'';
const plain=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,'\'').toLowerCase();
/** Every section that holds the words: [{issue, section, count, excerpt:[before, found, after]}], in archive order. Without the full text, titles only. */
export function searchIssues(issues,text,all=centerArticles()){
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
const where=i=>i.kind==='weekly'?'Week '+i.week:i.kind==='team'?franchiseById(i.franchiseId)?.name+' preview':issueTitle(i);
const short=day=>snapshotDateLabel(day).replace(/, \d{4}$/,'');
const ADDRESS={'Front page':'#/ups-center',Archive:'#/ups-center/archive','UPS Wire coverage':'#/ups-center/coverage','About UPS Center':'#/ups-center/about'};
/** The name of the publication, where the reader is, and its four pages. */
export const Masthead=(where,active)=>h('div',{class:'cf-mast'},h('div',null,h('h1',{id:'ups-h1',tabindex:'-1'},'UPS Center'),h('p',{class:'muted'},where)),
 h('nav',{class:'fo-nav cf-tabs','aria-label':'UPS Center pages'},Object.entries(ADDRESS).map(([name,href])=>h('a',{class:'ubtn',href,'aria-current':name===active?'page':null},name))));
/** 'The UPS weekly publication · 2026 season · Week 16 playoffs, not started'. */
export function edition(snapshot){
 const week=currentWeek(snapshot),state=Number.isInteger(week)&&week?{final:'final',on:'in progress',open:'not started'}[weekState(snapshot,week)]:null;
 return 'The UPS weekly publication · '+snapshot.season+' season'+(state?' · Week '+week+(isPostseason(snapshot,week)?' playoffs ':' ')+(isUnofficial(snapshot,week)?'over, unofficial':state):'');
}
/** Puts the address of an issue on the clipboard. Nothing is posted anywhere. */
export function ShareLink(issue){
 const said=h('span',{role:'status',class:'muted'}),link=()=>location.href.split('#')[0]+issueHref(issue);
 return [h('button',{type:'button',class:'ubtn',on:{click:async()=>{try{await navigator.clipboard.writeText(link());said.textContent='Link copied.';}catch{said.textContent='Couldn’t copy. The address is in your browser’s address bar once the issue is open.';}}}},'Share link'),said];
}
export const published=i=>'Published '+weekdayDateLabel(i.publishedOn)+(i.updatedOn?' · Updated '+weekdayDateLabel(i.updatedOn):'')+(i.readMinutes?' · '+i.readMinutes+' min read':'');
/** UPS Center's own front page picture, when it has been read. Never a stand-in for one. */
export const Picture=(cls='cf-picture')=>{const src=centerPicture();return src?h('img',{class:cls,src,alt:cls==='cf-picture'?'UPS Center, with the logo of every team':'',width:'1600',height:'900'}):null;};
/** Said only when the newest list couldn't be read: how old the one on screen is. */
export const FeedAge=center=>!['kept','built'].includes(center?.feed)?null:h('p',{class:'cf-age',role:'status'},'UPS Center couldn’t be reached. These are the issues published by '+(center.feed==='kept'?etDayClock(center.readAt):snapshotDateLabel(center.snapshotDate))+'.');
function Lead(center){
 const i=latestIssue(center);if(!i)return StatePanel({kind:'empty',title:'No weekly issue has been published yet'});
 const a=articleFor(i),titles=a?a.sections.map(s=>s.title):i.sections;
 return h('div',{class:'cf-lead'},h('article',null,Picture(),h('p',{class:'cf-kick'},(a?.kicker??(i.week?'Week '+i.week:'UPS Center'))+' · latest issue'),h('h3',{class:'lg-headline'},headlineOf(i)),a?.dek?h('p',{class:'center-dek'},a.dek):null,
   h('p',{class:'cf-by'},published(i),' ',Mark('editorial')),h('div',{class:'cf-do'},hasArticle(i)?h('a',{class:'ubtn pri',href:issueHref(i)},'Read the issue'):h('span',{class:'muted'},FULL_TEXT_NOTE),hasArticle(i)?ShareLink(i):null)),
  h('aside',{'aria-label':'In this issue'},h('h3',null,'In this issue'),h('ol',{class:'cf-toc'},titles.map(t=>h('li',null,t)),!a&&i.sectionsWithheld?h('li',{class:'is-more'},i.sectionsWithheld+' more in the issue'):null)));
}
const cell=(cls,top,main,sub,href,extra)=>h('li',{class:cls},href?h('a',{href},h('small',null,top),' ',h('b',null,main),' ',sub?h('small',null,sub):null,extra??null):[h('small',null,top),' ',h(main?'b':'small',null,main??sub)]);
/** Every season with an issue, week by week, and the season before it saying there were none. */
export function ArchiveStrip(center,{search=true}={}){
 if(!center.issues.length)return null;
 const seasons=archive(center),latest=latestIssue(center),before=seasons.at(-1).season-1;
 return h('section',{class:'cf-archive','aria-label':'Archive'},h('div',{class:'cf-head'},h('h3',null,'Archive ',h('small',null,'every published issue, by season and week')),search?h('a',{class:'ubtn sm',href:'#/ups-center/search'},'Search the archive'):null),
  seasons.map(s=>{const count=s.weeks.filter(w=>w.issue).length;return h('div',{class:'cf-season'},h('p',{class:'cf-year'},h('b',null,s.season),h('small',null,plural(count,'weekly issue'))),h('ol',{class:'cf-weeks'},
   s.forecast?cell('is-out is-pre','Preseason','Season forecast',short(s.forecast.publishedOn)+' · '+s.forecast.readMinutes+' min',hasArticle(s.forecast)?issueHref(s.forecast):ADDRESS['UPS Wire coverage'],Mark('old','Historical forecast')):null,
   s.previews.length?cell('is-out is-pre','Preseason','Team previews',plural(s.previews.length,'preview')+' · '+short(s.previews[0].publishedOn),ADDRESS['UPS Wire coverage']):null,
   s.features.map(f=>cell('is-out'+(f===latest?' is-latest':''),f.week?'Week '+f.week+' feature':'Feature',issueTitle(f),short(f.publishedOn),hasArticle(f)?issueHref(f):ADDRESS.Archive)),
   s.weeks.map(w=>w.issue?cell('is-out'+(w.issue===latest?' is-latest':''),'Week '+w.week,short(w.issue.publishedOn),w.issue.readMinutes?w.issue.readMinutes+' min':null,hasArticle(w.issue)?issueHref(w.issue):ADDRESS.Archive):cell(w.state==='none'?'is-none':'is-none is-later','Week '+w.week,null,w.state==='none'?'No issue':'Not yet published'))));}),
  h('div',{class:'cf-season'},h('p',{class:'cf-year'},h('b',null,before),h('small',null,'no published issues')),h('p',{class:'cf-empty'},'No issues from '+before+' or earlier are in the published archive. A season appears here only once an issue for it is published.')),
  h('p',{class:'cf-notes'},h('span',null,'Weeks without an issue say so; nothing is filled in later.'),h('span',null,'Forecasts inside an issue keep that issue’s date and are never shown as current. Current standings and chances live in League.'),h('span',null,'Issues published by '+snapshotDateLabel(center.snapshotDate)+'.')));
}
export const Coverage=center=>h('section',null,h('h3',null,'UPS Wire coverage'),h('ul',{class:'cf-cover'},coverage(center).map(([name,about,n])=>h('li',null,h('b',{class:'ch-count'},n),h('span',null,name,h('small',null,about))))));
export function FrontPage(center,me){
 if(!center.issues.length)return StatePanel({kind:'empty',title:'No issue is published yet.'});
 const team=center.issues.filter(i=>i.kind==='team'&&hasArticle(i)).sort((a,b)=>(b.franchiseId===me)-(a.franchiseId===me)).slice(0,3),apart=h('p',{class:'muted cap'},'Editorial coverage, labeled apart from the official record. UPS Center shows published issues only; nothing here publishes or posts.');
 return h('div',{class:'cf'},FeedAge(center),Lead(center),ArchiveStrip(center),h('div',{class:'cf-two'},Coverage(center),
  h('section',null,team.length?[h('h3',null,'From the team previews'),h('ul',{class:'cf-stories'},team.map(i=>h('li',null,h('small',null,short(i.publishedOn)),h('a',{class:'center-story',href:issueHref(i)},articleFor(i).headline),h('small',null,i.readMinutes+' min'))))]:null,apart)));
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
export const AboutCenter=()=>h('div',{class:'cf reading'},[['What it is','UPS Center is the league’s own weekly magazine: what happened, what is at stake and what is coming up.'],['Opinion, not the record','Issues are written once and keep the numbers they were published with. League standings, scores and history are always on their own pages, and those are right if the two differ.'],['Forecasts in an issue','A forecast printed in an issue is as old as the issue. League › Standings › Forecast history keeps every saved one with its date.'],['Published issues only','UPS Center lists an issue once it’s out. Nothing on this page publishes an issue or posts anywhere.']].map(([t,b])=>h('section',null,h('h3',null,t),h('p',null,b))));

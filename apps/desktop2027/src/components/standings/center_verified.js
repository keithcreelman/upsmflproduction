// Published UPS Center issues: what came out, when, and what each covered. Full text, when this build has it, opens in center_reader.js.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {Note} from '../../screens/shared.js';
import {StatePanel} from '../state/state.js';
import {snapshotDateLabel} from '../../format/index.js';
import {hasArticle,articleFor,issueHref} from './center_reader.js';
export const issueTitle=i=>i.kind==='weekly'?'Week '+i.week+(i.playoffPreviewWeek?' · Week '+i.playoffPreviewWeek+' Playoff Preview':''):i.kind==='forecast'?'Season forecast':i.kind==='feature'?articleFor(i)?.headline??'UPS Center feature':'Team preview';
/** An issue's own headline when its words can be shown here, otherwise what it is. */
export const headlineOf=i=>articleFor(i)?.headline??(i.kind==='weekly'?'UPS Center: '+issueTitle(i):issueTitle(i));
/** The newest coverage: the last weekly issue, or a feature that came out after it. */
export const latestIssue=center=>{const w=center?.issues.find(i=>i.kind==='weekly')??null,f=center?.issues.find(i=>i.kind==='feature')??null;return w&&f&&f.at>(w.at??Date.parse(w.publishedOn+'T23:59:00Z'))?f:w??f;};
/** Weeks between the first and latest issue with no published issue. */
export function missingWeeks(center){const have=new Set(center.issues.filter(i=>i.kind==='weekly').map(i=>i.week)),out=[];for(let w=Math.min(...have);w<Math.max(...have);w++)if(!have.has(w))out.push(w);return out;}
export const issueDates=i=>'Published '+snapshotDateLabel(i.publishedOn)+(i.updatedOn?' · Updated '+snapshotDateLabel(i.updatedOn):'')+(i.readMinutes?' · '+i.readMinutes+' min read':'');
export const FULL_TEXT_NOTE='The full issue is on the league site.';
// Section titles can name an owner. With the full issue in this build, UPS Center lists every title; Home keeps the reviewed ones only.
const contents=(i,full=true)=>{const a=full?articleFor(i):null;return h('ol',{class:'hcontents'},(a?a.sections.map(s=>s.title):i.sections).map(t=>h('li',null,h('b',null,t))),!a&&i.sectionsWithheld?h('li',null,i.sectionsWithheld+' more in the issue'):null);};
const nothing=title=>StatePanel({kind:'empty',title});
export function LatestIssue(center,{level='h3',actions=null,home=false}={}){
 const i=latestIssue(center),sub='h'+(Number(level[1])+1);
 if(!i)return nothing('No weekly issue has been published yet');
 return h('div',{class:'lg-editorial'},h('article',{class:'hlead'},h('p',{class:'muted cap'},'Latest issue'),h(level,{class:'lg-headline'},'UPS Center: '+issueTitle(i)),!home&&articleFor(i)?h('p',{class:'center-dek'},articleFor(i).dek):null,h('p',{class:'muted'},issueDates(i)),hasArticle(i)?h('p',null,h('a',{class:'ubtn pri',href:issueHref(i)},'Read the issue')):Note(FULL_TEXT_NOTE),actions),
  h('aside',null,h(sub,null,'In this issue'),contents(i,!home)));
}
export function IssueArchive(center){
 const rows=center.issues.filter(i=>i.kind==='weekly'),gaps=missingWeeks(center);if(!rows.length)return nothing('No weekly issue has been published yet');
 let open=rows[0].id;
 const detail=h('section',{class:'center-issue','aria-live':'polite'});
 const buttons=new Map(rows.map(i=>[i.id,h('button',{type:'button',class:'ubtn sm','aria-label':'Show sections for Week '+i.week,on:{click:()=>{open=i.id;draw();}}},'Sections')]));
 function draw(){const i=rows.find(r=>r.id===open);for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===open));detail.replaceChildren(h('h3',null,'In Week '+i.week),contents(i));}
 draw();
 return h('div',null,DataTable({caption:'Published weekly issues',tableClass:'dt-text',rows,columns:[{key:'week',label:'Issue',id0:true,render:issueTitle},{key:'publishedOn',label:'Published',render:i=>snapshotDateLabel(i.publishedOn)+(i.updatedOn?' · updated '+snapshotDateLabel(i.updatedOn):'')},{key:'readMinutes',label:'Minutes',num:true},{key:'id',label:'Contents',render:i=>hasArticle(i)?h('span',{class:'rd-actions'},h('a',{class:'ubtn sm pri',href:issueHref(i),'aria-label':'Read Week '+i.week},'Read'),buttons.get(i.id)):buttons.get(i.id)}]}),
  gaps.length?Note('No published issue for Week '+gaps.join(', ')+'.'):null,detail);
}
export function PreviewList(center){
 const all=center.issues.filter(i=>i.kind!=='weekly'),full=all.some(i=>hasArticle(i));
 if(!all.length)return nothing('No preseason preview has been published yet');
 const name={key:'id',label:'Preview',id0:true,render:i=>i.franchiseId?FranchiseCell({franchise:franchiseById(i.franchiseId)}):issueTitle(i)};
 const listed=[{key:'publishedOn',label:'Published',render:i=>snapshotDateLabel(i.publishedOn)},{key:'readMinutes',label:'Minutes',num:true}];
 const story={key:'kind',label:'Story',render:i=>[hasArticle(i)?h('a',{class:'center-story',href:issueHref(i)},articleFor(i).headline):'Full text not available',h('small',{class:'muted cap'},issueDates(i))]};
 return h('div',null,DataTable({caption:'Published preseason previews',tableClass:'dt-text',rows:all,columns:full?[name,story]:[name,...listed]}));
}

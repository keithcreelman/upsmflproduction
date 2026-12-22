// Published UPS Center issues: what came out, when, and what each covered. The articles themselves are not in this build.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';
import {snapshotDateLabel} from '../../format/index.js';
export const issueTitle=i=>i.kind==='weekly'?'Week '+i.week+(i.playoffPreviewWeek?' · Week '+i.playoffPreviewWeek+' Playoff Preview':''):i.kind==='forecast'?'Season forecast':'Team preview';
export const latestIssue=center=>center?.issues.find(i=>i.kind==='weekly')??null;
/** Weeks between the first and latest issue with no published issue. */
export function missingWeeks(center){const have=new Set(center.issues.filter(i=>i.kind==='weekly').map(i=>i.week)),out=[];for(let w=Math.min(...have);w<Math.max(...have);w++)if(!have.has(w))out.push(w);return out;}
const dates=i=>'Published '+snapshotDateLabel(i.publishedOn)+(i.updatedOn?' · Updated '+snapshotDateLabel(i.updatedOn):'')+' · '+i.readMinutes+' min read';
export const FULL_TEXT_NOTE='The full issue is on the league site. This test site lists what was published.';
const contents=i=>h('ol',{class:'hcontents'},i.sections.map(s=>h('li',null,h('b',null,s))),i.sectionsWithheld?h('li',null,i.sectionsWithheld+' more, title withheld'):null);
export function LatestIssue(center,{level='h3',actions=null}={}){
 const i=latestIssue(center),sub='h'+(Number(level[1])+1);
 return h('div',{class:'lg-editorial',dataset:{tier:TIERS.verified.id}},h('article',{class:'hlead'},h('p',{class:'muted cap'},'Latest issue'),h(level,{class:'lg-headline'},'UPS Center: '+issueTitle(i)),h('p',{class:'muted'},dates(i)),Note(FULL_TEXT_NOTE),actions),
  h('aside',null,h(sub,null,'In this issue'),contents(i)));
}
export function IssueArchive(center){
 const rows=center.issues.filter(i=>i.kind==='weekly'),gaps=missingWeeks(center);let open=rows[0].id;
 const detail=h('section',{class:'center-issue','aria-live':'polite'});
 const buttons=new Map(rows.map(i=>[i.id,h('button',{type:'button',class:'ubtn sm','aria-label':'Show sections for Week '+i.week,on:{click:()=>{open=i.id;draw();}}},'Sections')]));
 function draw(){const i=rows.find(r=>r.id===open);for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===open));detail.replaceChildren(h('h3',null,'In Week '+i.week),contents(i));}
 draw();
 return h('div',{dataset:{tier:TIERS.verified.id}},DataTable({caption:'Published weekly issues',tableClass:'dt-text',rows,columns:[{key:'week',label:'Issue',id0:true,render:issueTitle},{key:'publishedOn',label:'Published',render:i=>snapshotDateLabel(i.publishedOn)+(i.updatedOn?' · updated '+snapshotDateLabel(i.updatedOn):'')},{key:'readMinutes',label:'Minutes',num:true},{key:'id',label:'Contents',render:i=>buttons.get(i.id)}]}),
  gaps.length?Note('No published issue for Week '+gaps.join(', ')+'.'):null,detail);
}
export function PreviewList(center){
 const all=center.issues.filter(i=>i.kind!=='weekly');
 return h('div',{dataset:{tier:TIERS.verified.id}},DataTable({caption:'Published preseason previews',tableClass:'dt-text',rows:all,columns:[{key:'id',label:'Preview',id0:true,render:i=>i.franchiseId?FranchiseCell({franchise:franchiseById(i.franchiseId)}):issueTitle(i)},{key:'publishedOn',label:'Published',render:i=>snapshotDateLabel(i.publishedOn)},{key:'readMinutes',label:'Minutes',num:true}]}));
}

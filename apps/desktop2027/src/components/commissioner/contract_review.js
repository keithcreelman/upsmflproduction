// The commissioner's queue for the reviewed contract history: what needs a decision, what still needs research, what has no record at all, questions about money,
// corrections nobody has approved yet, what was settled and on which ruling, and the cap figures we once worked out wrong. Each has its own list, so nobody has to
// sort one kind from another. None of it is in this site's files. This site's own server holds it and answers only the commissioner's sign-in
// (hosted-live/read_relay.js), and what it answered is forgotten with that sign-in (access.js). Nothing here changes anything: a ruling is copied out and recorded.
import {h} from '../../lib/dom.js';
import {StackTable} from '../draft/bits.js';
import {StatePanel} from '../state/state.js';
import {pastTeamName} from '../../data/past_team_names.js';
import {moneyExact,snapshotDateLabel,plural} from '../../format/index.js';
import {isCommissioner,forgetWith} from './access.js';
import {TEAMS,nameOf} from './model.js';
import {H,mark} from './parts.js';
/** Every list, in the order the commissioner needs them. A list says what it is and what to do with it. */
export const QUEUES=[
 ['decide','Your decision','Two records written at the time disagree, or only you would know. Open one to see both sides.'],
 ['research','More research','Our own arithmetic, or a value carried from another year, doesn’t match a record. We have to explain it first. Nothing is needed from you.'],
 ['missing','No record found','No form, post, log or MFL record gives these terms. They stay marked until one turns up.'],
 ['financial','Money and penalties','Kept apart from the contracts on purpose. No amount here is a confirmed debt, a confirmed violation or part of any cap figure.'],
 ['corrections','Proposed corrections','What this version changes from the approved one. None is approved unless its own line says so.'],
 ['resolved','Resolved','Closed by your ruling or from the records. The conflicting records are kept.'],
 ['tags','Tags not carried out','Asked for, then withdrawn or not allowed. Only you see these. They count in no tag total and changed no contract.'],
 ['errors','Our calculation errors',null]];
const FRESH=(queue='decide')=>({queue,season:'',player:'',team:'',category:'',confidence:'',status:'',most:40});
let source=null,kept=null,asking=null,view=FRESH();
/** f() -> Promise of {status, body}. null: this copy can't ask. */
export function useReview(f){source=f;kept=null;asking=null;}
forgetWith(()=>{kept=null;asking=null;view=FRESH();});
const list=v=>{if(!Array.isArray(v))throw Error('not a list');return v;};
/** The server's answer, or why there is none. An answer that isn't whole is no answer: a short list must never look like the full one. */
export function readReview(r){
 if(r?.status===404)return {state:'absent'};if(r?.status===401||r?.status===403)return {state:'refused'};if(r?.status!==200)return {state:'failed'};
 try{const b=r.body,items=list(b.items),errors=list(b.errors),corrections=list(b.corrections),tags=list(b.tags),kinds=new Set(QUEUES.map(q=>q[0]));if(!b.version||!b.rulings||typeof b.errorsAre!=='string'||items.some(i=>!i.id||!i.status||!['contract','financial'].includes(i.kind)||!kinds.has(i.need)||(i.status==='Open')===(i.need==='resolved')||!Array.isArray(i.seasons)||i.rulings.some(x=>!b.rulings[x]))||corrections.some(c=>!c.id||!c.approval||!Array.isArray(c.seasons)||!Array.isArray(c.evidence))||tags.some(t=>!t.id||!t.season||!t.why||!t.outcome)||new Set([...items,...corrections].map(i=>i.id)).size!==items.length+corrections.length)throw Error('shape');return {state:'ready',data:{version:b.version,baseline:b.baseline??null,asOf:b.asOf,items,corrections,tags,errors,errorsAre:b.errorsAre,rulings:b.rulings}};}catch{return {state:'failed'};}
}
async function ask(again){
 if(!source||!isCommissioner()||asking)return;const mine=asking={};kept={state:'loading'};let got;try{got=readReview(await source());}catch{got={state:'failed'};}
 if(mine!==asking||!isCommissioner())return;asking=null;kept=got;again();
}
const two=n=>String(n).padStart(4,'0'),seasonsOf=i=>i.seasons.length?i.seasons.length>2?i.seasons[0]+' to '+i.seasons.at(-1):i.seasons.join(', '):'Several seasons';
const teamThen=(season,id)=>season>=2026?nameOf(two(id)):pastTeamName({season,franchiseId:two(id),name:null})??nameOf(two(id));
/** Team numbers in the review's own words become that season's team name. */
const spoken=(text,season)=>text==null?'':String(text).replace(/\b(?:team )?(00(?:0[1-9]|1[0-2]))\b/g,(_,id)=>teamThen(season??2026,id));
const shownValue=(field,v)=>v==null||v===''?'Not recorded':field==='salary'&&/^\d+(?:\.0+)?$/.test(v)?moneyExact(Number(v)):field==='final season'&&/^\d{4}$/.test(v)?'through '+v:String(v);
const dateOf=t=>t?String(t).split(' to ').map(snapshotDateLabel).join(' to '):'';
/** What each filter keeps. All of them work together. */
export function chosen(items,v){
 const q=v.player.trim().toLowerCase();
 return items.filter(i=>(!v.season||i.seasons.includes(Number(v.season)))&&(!q||[i.player,i.title,i.id].some(t=>t?.toLowerCase().includes(q)))&&(!v.team||i.teams.includes(Number(v.team)))&&(!v.category||i.category===v.category)&&(!v.confidence||i.confidence===v.confidence)&&(!v.status||i.status===v.status));
}
/** One queue's own list. Corrections and errors are given the same few fields the filters read. */
export const inQueue=(data,queue)=>queue==='corrections'?data.corrections.map(c=>({...c,title:c.player,category:KIND[c.effect],status:c.approval})):queue==='errors'?data.errors.map(e=>({...e,seasons:[e.season],teams:[e.team],player:null,title:e.why})):queue==='tags'?data.tags.map(t=>({...t,seasons:[t.season],teams:[t.team],title:t.player,status:t.outcome})):data.items.filter(i=>i.need===queue);
const KIND={changes:'Changes a contract fact',adds:'Adds a missing fact',none:'Display only'};
const GRADES=['High','Medium','Low','Confirmed','Reconstructed','Requested','Disputed','Unresolved','Unknown','Not graded','See the outcome'];
const settledMark=s=>mark(/^(Open|Proposed)$/.test(s)?'wait':s==='Withdrawn'?'off':'ok',s);
/** One open item as plain text, both sides and their sources, for a ruling given somewhere else. Nothing is sent. */
export const asText=(i,say=t=>t)=>[`${i.id}: ${i.title}${i.seasons.length?', '+seasonsOf(i):''}`,say(i.question??''),...i.conflicts.filter(c=>c[7]).map(c=>`${c[0]} ${c[1]}: used here ${shownValue(c[1],c[2])}; other record ${shownValue(c[1],c[3])}${c[4]?` (${c[4]})`:''}`),i.found?'Found: '+i.found:'','My ruling: '].filter(Boolean).join('\n');
function Copy(text){const said=h('span',{role:'status',class:'muted'});return h('p',null,h('button',{type:'button',class:'ubtn sm',on:{click:async()=>{try{await navigator.clipboard.writeText(text);said.textContent=' Copied. Nothing was sent or recorded.';}catch{said.textContent=' Couldn’t copy.';}}}},'Copy for my ruling'),said);}
function Case(i,data){
 const y=i.seasons[0],say=t=>spoken(t,y),title=i.title.replace(/^(00\d\d)\b/,id=>teamThen(y,id)),part=(name,...body)=>[h('h3',null,name),...body];
 return h('details',{class:'cm-case',id:'case-'+i.id},h('summary',null,h('span',null,h('b',null,i.id),h('small',null,i.category)),h('span',null,h('b',null,title),h('small',null,[seasonsOf(i),i.teams.map(t=>teamThen(y,t)).join(', ')].filter(Boolean).join(' · '))),h('span',null,settledMark(i.status),h('small',null,i.status==='Open'?i.confidence==='Not graded'?'Not graded':'Confidence: '+i.confidence:null))),
  h('div',{class:'cm-case-body'},
   i.question?part(i.need==='decide'?'Your decision':'Outstanding question',h('p',null,say(i.question))):null,i.found?part('What we found',h('p',null,say(i.found))):null,i.need==='decide'?Copy(asText(i,say)):null,i.outcome?part('Outcome',h('p',null,say(i.outcome))):null,
   i.known?part('What is known',h('p',null,say(i.known)+(/[.?]$/.test(i.known)?'':'.')),i.shown?h('p',{class:'muted'},'How the history shows it: '+say(i.shown)+'.'):null):null,
   i.conflicts.length?part('Conflicting information',StackTable({caption:'Conflicting information for '+i.id,tableClass:'ut-table',rows:i.conflicts,columns:[{key:'season',label:'Season',id0:true,render:r=>String(r[0])},{key:'field',label:'About',render:r=>r[1][0].toUpperCase()+r[1].slice(1)},{key:'used',label:'Used here',render:r=>shownValue(r[1],r[2])},{key:'other',label:'Other record',render:r=>h('span',null,shownValue(r[1],r[3]),h('small',{class:'muted cap'},' '+(r[4]??'')))},{key:'state',label:'Status',render:r=>r[7]?'Open':'Decided'}]})):null,
   i.evidence.length?part('Evidence',StackTable({caption:'Evidence for '+i.id,tableClass:'ut-table',rows:i.evidence,columns:[{key:'kind',label:'Record',id0:true,render:r=>r[0]},{key:'when',label:'When',render:r=>r[4]?dateOf(r[4]):r[1]??'Not dated'},{key:'what',label:'What it says',render:r=>{const t=say(r[2]);return t[0].toUpperCase()+t.slice(1);}},{key:'where',label:'Where it’s from',render:r=>r[3]?r[3][0].toUpperCase()+r[3].slice(1):'This history'}]})):i.status==='Open'?part('Evidence',h('p',null,'No single record beyond what is said above.')):null,
   part('Commissioner ruling',i.rulings.length?i.rulings.map(id=>h('div',{class:'cm-ruling'},h('b',null,id),h('small',null,[data.rulings[id].date?snapshotDateLabel(data.rulings[id].date):null,data.rulings[id].about].filter(Boolean).join(' · ')),h('p',null,data.rulings[id].text))):h('p',null,i.status==='Open'?'None on this item yet.':'None was needed. The records settled it.')),
   i.related.length?part('Related case',h('p',null,i.related.join(', '))):null,i.playerId?h('p',null,h('a',{class:'ulink',href:'#/player/'+i.playerId+'/history'},'Open his UPS contract history')):null,i.contractId?h('p',{class:'muted cap'},'Contract '+i.contractId):null));
}
/** One correction: what it replaces, what each record says, what is still not proved, and where it stands. */
function Correction(c,data){
 const y=c.seasons[0],say=t=>spoken(t,y),part=(name,...body)=>[h('h3',null,name),...body],item=c.openItem?data.items.find(i=>i.id===c.openItem):null;
 return h('details',{class:'cm-case',id:'case-'+c.id},h('summary',null,h('span',null,h('b',null,c.id),h('small',null,KIND[c.effect])),h('span',null,h('b',null,`${c.player}, ${c.pos}`),h('small',null,[seasonsOf(c),c.teams.map(t=>teamThen(y,t)).join(', '),c.change].filter(Boolean).join(' · ')),h('small',{class:'cm-now'},say(c.now))),h('span',null,settledMark(c.approval),h('small',null,c.confidence))),
  h('div',{class:'cm-case-body'},
   c.approval==='Withdrawn'?part('Why it was withdrawn',h('p',null,say(c.proof))):null,
   part('What changes',h('dl',{class:'cm-pair'},h('dt',null,'Before'),h('dd',null,say(c.was)),h('dt',null,c.approval==='Withdrawn'?'Was proposed':'Now'),h('dd',null,say(c.now))),h('p',{class:'muted'},`${c.why}. It is about ${c.terms}.`)),
   c.proof&&c.approval!=='Withdrawn'?part('How it is supported',h('p',null,say(c.proof)+'.')):null,c.notProved?part('What isn’t proved',h('p',null,say(c.notProved))):null,
   part('Evidence',StackTable({caption:'Evidence for '+c.id,tableClass:'ut-table',rows:c.evidence,columns:[{key:'who',label:'Record',id0:true,render:r=>r[0]},{key:'when',label:'When',render:r=>/^\d{4}-\d\d-\d\d$/.test(r[1]??'')?snapshotDateLabel(r[1]):'Not dated'},{key:'what',label:'What it says',render:r=>say(r[2])},{key:'where',label:'Where it’s from',render:r=>r[3]}]})),
   item?part('Open item',h('p',null,`${item.id} asks you: ${say(item.question)}`)):null,part('History of this correction',h('ul',null,c.history.map(([d,t])=>h('li',null,`${snapshotDateLabel(d)}: ${t}.`.replace(/\.\.$/,'.'))))),
   h('p',null,h('a',{class:'ulink',href:'#/player/'+c.playerId+'/history'},'Open his UPS contract history')),h('p',{class:'muted cap'},'Contract '+c.contractId)));
}
const Pick=(key,label,options,fill)=>{const el=h('select',{id:'cm-f-'+key,class:'field','data-no-record':'',on:{change:e=>{view[key]=e.target.value;view.most=40;fill();}}},options.map(([v,t])=>h('option',{value:v,selected:v===view[key]},t)));return h('div',null,h('label',{for:'cm-f-'+key},label),el);};
/** The filters stay where they are and only what they find is drawn again, so typing a name never loses the reader's place. */
function Cases(data,again){
 const [queue,title,about]=QUEUES.find(q=>q[0]===view.queue),mine=inQueue(data,queue),has=key=>[...new Set(mine.flatMap(i=>i[key]??[]))],count=h('p',{role:'status'}),results=h('div'),one=queue==='corrections'?Correction:Case;
 const fill=()=>{
  const found=chosen(mine,view),shown=found.slice(0,view.most);count.replaceChildren(h('b',null,plural(found.length,'item')),found.length===mine.length?'.':' of '+mine.length+'.');
  results.replaceChildren(...[...(!found.length?[h('p',{class:'muted'},mine.length?'Nothing matches these filters.':'Nothing here.')]:queue==='errors'?[ErrorTable(found)]:queue==='tags'?[TagTable(found)]:shown.map(i=>one(i,data))),!['errors','tags'].includes(queue)&&found.length>shown.length?h('p',null,h('button',{type:'button',class:'ubtn',on:{click:()=>{const at=view.most;view.most=found.length;fill();results.querySelectorAll('.cm-case > summary')[at]?.focus();}}},'Show all '+found.length)):null].flat(9).filter(Boolean));
 };
 const tab=([k,words])=>h('button',{type:'button',class:'ubtn'+(queue===k?' pri':''),'aria-pressed':String(queue===k),'data-fk':'cm-queue-'+k,on:{click:()=>{view=FRESH(k);again();}}},words+' ',h('b',null,String(k==='corrections'?data.corrections.filter(c=>c.approval==='Proposed').length:inQueue(data,k).length)));
 const name=h('input',{id:'cm-f-player',class:'ufield-input',type:'search',autocomplete:'off','data-no-record':'',on:{input:e=>{view.player=e.target.value;view.most=40;fill();}}});name.value=view.player;fill();
 const some=(key,label,any,order)=>has(key).length>1?Pick(key,label,[['',any],...order(has(key)).map(c=>[c,c])],fill):null;
 return [h('div',{class:'cm-kinds',role:'group','aria-label':'Which list'},QUEUES.map(tab)),H(title,'cm-cases'),h('p',null,queue==='errors'?data.errorsAre:queue==='corrections'&&data.baseline?`${about} The approved version is still ${data.baseline}.`:about),
  h('div',{class:'cm-filters',role:'group','aria-label':'Filter the list'},Pick('season','Season',[['','All seasons'],...has('seasons').sort((a,b)=>b-a).map(y=>[String(y),String(y)])],fill),queue==='errors'?null:h('div',null,h('label',{for:'cm-f-player'},'Player or item'),name),Pick('team','Franchise',[['','All franchises'],...TEAMS.map(id=>[String(Number(id)),nameOf(id)])],fill),
   some('category',queue==='corrections'?'Kind of correction':'Issue category','All kinds',a=>a.sort()),some('confidence','Confidence','Any confidence',a=>GRADES.filter(g=>a.includes(g))),some('status','Status','Any status',a=>a.sort())),
  h('div',{class:'cm-found'},count,h('button',{type:'button',class:'ubtn sm','data-fk':'cm-f-clear',on:{click:()=>{view=FRESH(queue);again();}}},'Clear filters')),results];
}
const ErrorTable=rows=>StackTable({caption:'Our calculation errors, all corrected',tableClass:'ut-table',rows,columns:[{key:'id',label:'ID',id0:true},{key:'week',label:'Week',render:e=>e.season+', Week '+e.week},{key:'team',label:'Team',render:e=>teamThen(e.season,e.team)},{key:'over',label:'Was off by',render:e=>moneyExact(e.wronglyOver)},{key:'now',label:'Now',render:e=>mark('ok',e.now[0].toUpperCase()+e.now.slice(1))},{key:'why',label:'What was wrong',render:e=>h('span',null,e.why,h('small',{class:'muted cap'},' '+e.changed))}]});
const TagTable=rows=>StackTable({caption:'Tags asked for and not carried out',tableClass:'ut-table',rows,columns:[{key:'player',label:'Player',id0:true,render:t=>h('span',null,t.player,h('small',{class:'muted cap'},` ${t.pos}`))},{key:'season',label:'Season',render:t=>String(t.season)},{key:'team',label:'Team',render:t=>teamThen(t.season,t.team)},{key:'price',label:'Asked for',render:t=>h('span',null,[t.type,t.price===null?'price not on record':moneyExact(t.price)].filter(Boolean).join(', '),h('small',{class:'muted cap'},' '+(t.asked?snapshotDateLabel(t.asked):'Day not on record')))},{key:'outcome',label:'Outcome',render:t=>mark('off',t.outcome)},{key:'why',label:'Why',render:t=>h('span',null,spoken(t.why,t.season)+'.',h('small',{class:'muted cap'},' '+t.source))}]});
const SAID={loading:['loading','Loading the review…'],absent:['error','This version of the site doesn’t hold the review.'],refused:['error','The site’s server didn’t accept your sign-in as the commissioner’s.'],failed:['error','Couldn’t load the review.','This doesn’t mean there are no open items.']};
export function ContractReview(again){
 if(!isCommissioner())return null;if(!source)return StatePanel({kind:'error',title:'This copy can’t read the review.'});
 if(!kept)ask(again);
 if(kept.state!=='ready'){const [kind,title,body]=SAID[kept.state];return [StatePanel({kind,title,body}),kept.state==='failed'?h('button',{type:'button',class:'ubtn','data-fk':'cm-review-again',on:{click:()=>{kept=null;again();}}},'Try again'):null];}
 const d=kept.data;return [h('p',{class:'muted'},`History version ${d.version}${d.baseline&&d.baseline!==d.version?`, proposed. ${d.baseline} is the approved version`:''}. Checked ${snapshotDateLabel(d.asOf)}. This page only shows what is on record.`),...Cases(d,again)];
}

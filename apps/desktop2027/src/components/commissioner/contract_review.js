// The commissioner's page on the reviewed contract history: what is still open, what was settled and on which ruling, and the cap figures we once worked out wrong.
// None of it is in this site's files. This site's own server holds it and answers only the commissioner's sign-in (hosted-live/read_relay.js), and what it
// answered is forgotten with that sign-in (access.js). Questions about money are kept apart from questions about contracts. Nothing here changes anything.
import {h} from '../../lib/dom.js';
import {StackTable} from '../draft/bits.js';
import {StatePanel} from '../state/state.js';
import {pastTeamName} from '../../data/past_team_names.js';
import {moneyExact,snapshotDateLabel,plural} from '../../format/index.js';
import {isCommissioner,forgetWith} from './access.js';
import {TEAMS,nameOf} from './model.js';
import {H,mark} from './parts.js';
const FRESH=()=>({kind:'contract',season:'',player:'',team:'',category:'',confidence:'',status:'Open',most:40});
let source=null,kept=null,asking=null,view=FRESH();
/** f() -> Promise of {status, body}. null: this copy can't ask. */
export function useReview(f){source=f;kept=null;asking=null;}
forgetWith(()=>{kept=null;asking=null;view=FRESH();});
const list=v=>{if(!Array.isArray(v))throw Error('not a list');return v;};
/** The server's answer, or why there is none. An answer that isn't whole is no answer: a short list must never look like the full one. */
export function readReview(r){
 if(r?.status===404)return {state:'absent'};if(r?.status===401||r?.status===403)return {state:'refused'};if(r?.status!==200)return {state:'failed'};
 try{const b=r.body,items=list(b.items),errors=list(b.errors);if(!b.version||!b.rulings||items.some(i=>!i.id||!i.status||!['contract','financial'].includes(i.kind)||!Array.isArray(i.seasons)||i.rulings.some(x=>!b.rulings[x]))||new Set(items.map(i=>i.id)).size!==items.length)throw Error('shape');return {state:'ready',data:{version:b.version,asOf:b.asOf,items,errors,rulings:b.rulings}};}catch{return {state:'failed'};}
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
/** What each filter keeps. All six work together. */
export function chosen(items,v){
 const q=v.player.trim().toLowerCase();
 return items.filter(i=>i.kind===v.kind&&(!v.season||i.seasons.includes(Number(v.season)))&&(!q||[i.player,i.title].some(t=>t?.toLowerCase().includes(q)))&&(!v.team||i.teams.includes(Number(v.team)))&&(!v.category||i.category===v.category)&&(!v.confidence||i.confidence===v.confidence)&&(!v.status||i.status===v.status));
}
const STATUS=['Open','Settled by ruling','Settled from the records'],GRADES=['High','Medium','Low','Unresolved','Unknown','Not graded','See the outcome'];
const settledMark=s=>mark(s==='Open'?'wait':'ok',s);
function Case(i,data){
 const y=i.seasons[0],say=t=>spoken(t,y),title=i.title.replace(/^(00\d\d)\b/,id=>teamThen(y,id)),part=(name,...body)=>[h('h3',null,name),...body];
 return h('details',{class:'cm-case',id:'case-'+i.id},h('summary',null,h('span',null,h('b',null,i.id),h('small',null,i.category)),h('span',null,h('b',null,title),h('small',null,[seasonsOf(i),i.teams.map(t=>teamThen(y,t)).join(', ')].filter(Boolean).join(' · '))),h('span',null,settledMark(i.status),h('small',null,i.status==='Open'?i.confidence==='Not graded'?'Not graded':'Confidence: '+i.confidence:null))),
  h('div',{class:'cm-case-body'},
   i.question?part('Outstanding question',h('p',null,say(i.question))):null,i.outcome?part('Outcome',h('p',null,say(i.outcome))):null,
   i.known?part('What is known',h('p',null,say(i.known)+(/[.?]$/.test(i.known)?'':'.')),i.shown?h('p',{class:'muted'},'How the history shows it: '+say(i.shown)+'.'):null):null,
   i.conflicts.length?part('Conflicting information',StackTable({caption:'Conflicting information for '+i.id,tableClass:'ut-table',rows:i.conflicts,columns:[{key:'season',label:'Season',id0:true,render:r=>String(r[0])},{key:'field',label:'About',render:r=>r[1][0].toUpperCase()+r[1].slice(1)},{key:'used',label:'Used here',render:r=>shownValue(r[1],r[2])},{key:'other',label:'Other record',render:r=>h('span',null,shownValue(r[1],r[3]),h('small',{class:'muted cap'},' '+(r[4]??'')))},{key:'state',label:'Status',render:r=>r[7]?'Open':'Decided'}]})):null,
   i.evidence.length?part('Evidence',StackTable({caption:'Evidence for '+i.id,tableClass:'ut-table',rows:i.evidence,columns:[{key:'kind',label:'Record',id0:true,render:r=>r[0]},{key:'when',label:'When',render:r=>r[4]?dateOf(r[4]):r[1]??'Not dated'},{key:'what',label:'What it says',render:r=>{const t=say(r[2]);return t[0].toUpperCase()+t.slice(1);}},{key:'where',label:'Where it’s from',render:r=>r[3]?r[3][0].toUpperCase()+r[3].slice(1):'This history'}]})):i.status==='Open'?part('Evidence',h('p',null,'No single record beyond what is said above.')):null,
   part('Commissioner ruling',i.rulings.length?i.rulings.map(id=>h('div',{class:'cm-ruling'},h('b',null,id),h('small',null,[data.rulings[id].date?snapshotDateLabel(data.rulings[id].date):null,data.rulings[id].about].filter(Boolean).join(' · ')),h('p',null,data.rulings[id].text))):h('p',null,i.status==='Open'?'None on this item yet.':'None was needed. The records settled it.')),
   i.related.length?part('Related case',h('p',null,i.related.join(', '))):null,i.playerId?h('p',null,h('a',{class:'ulink',href:'#/player/'+i.playerId+'/history'},'Open his UPS contract history')):null,i.contractId?h('p',{class:'muted cap'},'Contract '+i.contractId):null));
}
const Pick=(key,label,options,fill)=>{const el=h('select',{id:'cm-f-'+key,class:'field','data-no-record':'',on:{change:e=>{view[key]=e.target.value;view.most=40;fill();}}},options.map(([v,t])=>h('option',{value:v,selected:v===view[key]},t)));return h('div',null,h('label',{for:'cm-f-'+key},label),el);};
/** The filters stay where they are and only what they find is drawn again, so typing a name never loses the reader's place. */
function Cases(data,again){
 const mine=data.items.filter(i=>i.kind===view.kind),has=key=>[...new Set(mine.flatMap(i=>i[key]))],open=k=>data.items.filter(i=>i.kind===k&&i.status==='Open').length,count=h('p',{role:'status'}),results=h('div');
 const fill=()=>{
  const found=chosen(data.items,view),shown=found.slice(0,view.most);count.replaceChildren(h('b',null,plural(found.length,'item')),' of '+mine.length+'.');
  results.replaceChildren(...[...(found.length?shown.map(i=>Case(i,data)):[h('p',{class:'muted'},'Nothing matches these filters.')]),found.length>shown.length?h('p',null,h('button',{type:'button',class:'ubtn',on:{click:()=>{const at=view.most;view.most=found.length;fill();results.querySelectorAll('.cm-case > summary')[at]?.focus();}}},'Show all '+found.length)):null,...Errors(data)].flat(9).filter(Boolean));
 };
 const kind=(k,words)=>h('button',{type:'button',class:'ubtn'+(view.kind===k?' pri':''),'aria-pressed':String(view.kind===k),'data-fk':'cm-kind-'+k,on:{click:()=>{view={...FRESH(),kind:k};again();}}},words+' ('+open(k)+' open)');
 const name=h('input',{id:'cm-f-player',class:'ufield-input',type:'search',autocomplete:'off','data-no-record':'',on:{input:e=>{view.player=e.target.value;view.most=40;fill();}}});name.value=view.player;fill();
 return [H('Questions and cases','cm-cases'),h('div',{class:'cm-kinds',role:'group','aria-label':'Which questions'},kind('contract','Contracts'),kind('financial','Money and penalties')),
  view.kind==='financial'?h('p',null,'Kept apart from the contracts on purpose. No amount here is a confirmed debt, a confirmed violation or part of any cap figure.'):null,
  h('div',{class:'cm-filters',role:'group','aria-label':'Filter the list'},Pick('season','Season',[['','All seasons'],...has('seasons').sort((a,b)=>b-a).map(y=>[String(y),String(y)])],fill),h('div',null,h('label',{for:'cm-f-player'},'Player'),name),Pick('team','Franchise',[['','All franchises'],...TEAMS.map(id=>[String(Number(id)),nameOf(id)])],fill),
   Pick('category','Issue category',[['','All categories'],...has('category').sort().map(c=>[c,c])],fill),Pick('confidence','Confidence',[['','Any confidence'],...GRADES.filter(g=>has('confidence').includes(g)).map(g=>[g,g])],fill),Pick('status','Resolution status',[['','Any status'],...STATUS.map(s=>[s,s])],fill)),
  h('div',{class:'cm-found'},count,h('button',{type:'button',class:'ubtn sm','data-fk':'cm-f-clear',on:{click:()=>{view={...FRESH(),kind:view.kind,status:''};again();}}},'Clear filters')),results];
}
function Errors(data){
 const rows=data.errors.filter(e=>(!view.season||e.season===Number(view.season))&&(!view.team||e.team===Number(view.team)));
 return [H('Corrected calculations','cm-errors'),h('p',null,'Earlier versions of our own calculation put a team over the cap in '+data.errors.length+' team-weeks by mistake. All '+data.errors.length+' are corrected. They were never league violations.'),
  h('details',{class:'cm-more'},h('summary',null,rows.length===data.errors.length?'Show all '+rows.length:'Show the '+rows.length+' for this season and franchise'),rows.length?StackTable({caption:'Corrected calculations',tableClass:'ut-table',rows,columns:[{key:'id',label:'ID',id0:true},{key:'week',label:'Week',render:e=>e.season+', Week '+e.week},{key:'team',label:'Team',render:e=>teamThen(e.season,e.team)},{key:'over',label:'Wrongly over by',render:e=>moneyExact(e.wronglyOver)},{key:'now',label:'Now',render:e=>mark('ok',e.now[0].toUpperCase()+e.now.slice(1))},{key:'why',label:'What was wrong',render:e=>h('span',null,e.why,h('small',{class:'muted cap'},' '+e.changed))}]}):h('p',{class:'muted'},'None.'))];
}
const SAID={loading:['loading','Loading the review…'],absent:['error','This version of the site doesn’t hold the review.'],refused:['error','The site’s server didn’t accept your sign-in as the commissioner’s.'],failed:['error','Couldn’t load the review.','This doesn’t mean there are no open items.']};
export function ContractReview(again){
 if(!isCommissioner())return null;if(!source)return StatePanel({kind:'error',title:'This copy can’t read the review.'});
 if(!kept)ask(again);
 if(kept.state!=='ready'){const [kind,title,body]=SAID[kept.state];return [StatePanel({kind,title,body}),kept.state==='failed'?h('button',{type:'button',class:'ubtn','data-fk':'cm-review-again',on:{click:()=>{kept=null;again();}}},'Try again'):null];}
 const d=kept.data;return [h('p',{class:'muted'},'History version '+d.version+', checked '+snapshotDateLabel(d.asOf)+'. This page only shows what is on record.'),...Cases(d,again)];
}

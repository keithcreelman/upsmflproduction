// A taxi call-up from Game Day: the facts Front Office uses, in a window over the lineup, so an owner never leaves an unsaved lineup to make one.
// The count and salary come from the same place Front Office's do. The move itself goes through startAction, which checks it again.
import {h} from '../../lib/dom.js';
import {openWindow} from './window.js';
import {plural} from './bits.js';
import {kickoffText} from './week_model.js';
import {changesFor} from './draft.js';
import {officeTeam} from '../../data/cap_team.js';
import {TAXI,usedWords} from '../../data/taxi_rule.js';
import {rosterLimit,rosterFull,ofLimit} from '../../data/roster_limit.js';
import {moneyExact} from '../../format/index.js';
import {startAction,canStart,actionNote} from '../kit/act.js';
/** What this call-up is: {kind, left, detail}. A count that isn't settled is said, never guessed. */
export function callupKind(t){
 if(t.reason==='legacy_2025'||t.reason==='permanently_promoted')return {kind:'Permanent',left:'None',detail:t.reason==='legacy_2025'?'He was active in 2025, so he can’t go back to the taxi squad.':'He has used his three call-ups, so he can’t go back to the taxi squad.'};
 if(t.eligible!==true||t.most!==t.least)return {kind:'Not confirmed',left:'Not confirmed',detail:(t.detail?t.detail+' ':'')+'The fourth call-up is permanent.'};
 const next=t.least+1,left=TAXI.callups-t.least;
 return next>TAXI.callups?{kind:'Permanent',left:'None',detail:'This would be his fourth. He couldn’t go back to the taxi squad.'}:{kind:'Call-up '+next+' of '+TAXI.callups,left:left+' now, '+(left-1)+' after',detail:'It counts once his game begins with him active. He can go back to the taxi squad after it.'};
}
/** Everything the window says about one call-up, or null when he isn't on this team's taxi squad here. */
export function promotion(snapshot,id,playerId){
 const team=officeTeam(snapshot,id),row=team.rows.find(r=>r.id===playerId);if(!row||row.status!=='taxi')return null;
 const limit=rosterLimit(snapshot),active=team.counts.active,full=limit.applies!==false&&rosterFull(active,limit),salary=row.contract?.currentSalary??null,room=team.cap&&!team.cap.missing?.length&&Number.isFinite(team.cap.room)?team.cap.room:null,after=room===null||salary===null?null:room-salary;
 return {row,...callupKind(row.taxi),used:usedWords(row.taxi,row.taxi.weeks),active,limit,full,salary,room,after};
}
const cash=n=>n<0?moneyExact(-n)+' over the cap':moneyExact(n);
export function PromoteDialog({model,id,line,opener}){
 const p=promotion(model.snapshot,id,line.id),n=changesFor(id,model.week),row=(label,...v)=>h('div',null,h('dt',null,label),h('dd',null,v));
 if(!p)return openWindow({title:'Promote '+line.name,returnFocus:opener,body:h('p',null,'His contract or roster spot isn’t available here right now, so this can’t be checked.')});
 const begun=!['notStarted','noGame'].includes(line.state),when=line.kickoff?kickoffText(line.kickoff):null;
 const deadline=model.later?'He has to be promoted before his Week '+model.week+' game begins to start in it.':line.state==='noGame'?'He has no game in Week '+model.week+', so this week can’t use a call-up.':begun?'His Week '+model.week+' game has started, so he can’t start for you this week.':when?'To start in Week '+model.week+' he has to be promoted before his game, '+when+'.':'His Week '+model.week+' kickoff isn’t known here.';
 const may=!p.full&&canStart(id);
 const lines=[p.kind+'. Call-ups left: '+p.left+'.','Active roster: '+p.active+' now, '+(p.active+1)+' after.',p.salary===null?'His salary isn’t known here.':'His '+moneyExact(p.salary)+' would count against your cap.'];
 const go=()=>startAction({id:'roster_move',args:{playerId:line.id,move:'from_taxi'},estimate:{title:'Promote '+line.name,confirm:'Promote',lines},opener});
 return openWindow({title:'Promote '+line.name,returnFocus:opener,body:h('div',{class:'gd-dialog gd-promote'},h('dl',{class:'gd-detail'},
   row('This call-up',h('b',null,p.kind),h('small',null,p.detail)),row('Call-ups left',p.left,p.used?h('small',null,p.used):null),
   row('Active roster',p.full?h('b',{class:'gd-short'},ofLimit(p.active,p.limit)+'. No open spot'):[ofLimit(p.active,p.limit)+' now, '+(p.active+1)+' after'],p.limit.why?h('small',null,p.limit.why):null),
   row('Cap room',p.room===null||p.salary===null?'Not available':[cash(p.room)+' now, ',h('b',{class:p.after<0?'gd-short':null},cash(p.after)),' after'],p.salary===null?null:h('small',null,'His '+moneyExact(p.salary)+' salary starts to count')),
   row('Week '+model.week,deadline)),
  h('p',null,'He goes to your bench. A promotion never starts him.'),
  h('p',{class:'gd-soft'},(n?'Your '+plural(n,'unsaved lineup change')+' '+(n===1?'stays':'stay')+' as '+(n===1?'it is':'they are')+'. ':'')+'Discarding lineup changes later does not undo this promotion.'),
  p.full?h('p',{class:'gd-callout is-warn'},'Open a spot on your active roster first, in ',h('a',{href:'#/front-office/roster-and-contracts'},'Front Office'),'.'):may?null:h('p',{class:'gd-soft'},actionNote(id)??'This can’t be started here.')),
  actions:may?[{label:'Promote',variant:'pri',onClick:go}]:[]});
}
export const PromoteButton=({model,id,line,small=true})=>h('button',{type:'button',class:'ubtn'+(small?' sm':''),'data-fk':'gd-promote:'+line.id,'aria-label':'Promote '+line.name,'aria-haspopup':'dialog',on:{click:e=>PromoteDialog({model,id,line,opener:e.currentTarget})}},'Promote');

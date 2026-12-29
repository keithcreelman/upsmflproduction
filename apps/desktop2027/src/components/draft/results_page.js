// Results: the latest draft. A confirmed selection and its contract are two separate facts, so each has its own column: a selection never waits for its contract.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {Label} from '../label/label.js';
import {Money} from '../money/money.js';
import {toggles} from '../player/browse.js';
import {playerIndex,searchKey} from '../../data/player_index.js';
import {csv} from '../../data/draft_class.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {ROOMS_REPLAY} from '../../data/live_rooms_replay.js';
import {ROOKIE_SCHEDULE,plural,POSITIONS,snapshotDateLabel,dateLabel,timeLabel} from '../../format/index.js';
import {latestResults,slotLabel} from './draft_model.js';
import {firstOwner} from './history_model.js';
import {fname,fact,spoken,select,search,quiet,button,StackTable,teams,playerName,saveFile,readOn} from './bits.js';
/** What MFL's contract says against the salary the pick is worth. 'verified': the whole schedule agrees. 'changed': an extension or a new deal has replaced it. */
export function contractState(p){
 const c=p.player?.franchiseId?p.player.contract:null;if(!c||!Number.isFinite(c.currentSalary))return 'unknown';
 if(c.contractStatus&&!/^rookie/i.test(c.contractStatus))return 'changed';
 const paid=c.salarySchedule;return c.currentSalary===p.deal.salary&&Array.isArray(paid)&&paid.length===p.deal.yearly.length&&paid.every((v,i)=>v===p.deal.yearly[i])?'verified':'attention';
}
const NV=text=>Label({family:'data',value:'notVerified',text}),OK='✓';
const CONTRACT={verified:()=>h('span',{class:'ulab dr-ok'},OK+' Contract verified'),attention:()=>h('span',{class:'ulab dr-attn'},'Contract needs commissioner attention'),changed:()=>NV('Contract changed since the draft'),unknown:()=>NV('Contract: not verified')};
const Confirmed=text=>h('span',{class:'ulab dr-confirmed'},OK+' '+text);
export function Results(snapshot,id){
 const index=playerIndex(snapshot),{year,rows}=latestResults(snapshot.draft,index,[]),log=ROOMS_REPLAY?.season===year?new Map(ROOMS_REPLAY.draft.picks.map(p=>[slotLabel({round:p[0],slot:p[1]}),{at:p[4]*1000,byCommissioner:Boolean(p[5])}])):new Map();
 const made=new Map((snapshot.transactions?.rows??[]).filter(r=>r.kind==='draft').map(r=>[String(r.added[0]).slice(1),r.at*1000]));
 const all=rows.map(p=>({...p,via:firstOwner(DRAFT_BOOK,{season:year,round:p.round,pick:p.slot,holder:p.franchiseId},fname),entry:log.get(p.label)??(made.has(p.playerId)?{at:made.get(p.playerId),byCommissioner:null}:null),state:contractState(p)}));
 const total=ROOKIE_SCHEDULE.rounds*ROOKIE_SCHEDULE.picksPerRound,times=all.map(p=>p.entry?.at).filter(Number.isFinite),read=snapshot.rosters?.snapshotDate??snapshot.snapshotDate;
 const entered=all.filter(p=>p.entry?.byCommissioner===true).length,known=all.filter(p=>p.entry&&p.entry.byCommissioner!==null).length,verified=all.filter(p=>p.state==='verified').length,attention=all.filter(p=>p.state==='attention'),off=all.filter(p=>p.state==='unknown');
 const span=()=>times.length?dateLabel(Math.min(...times))+' '+timeLabel(Math.min(...times)).replace(' ET','')+' to '+dateLabel(Math.max(...times))+' '+timeLabel(Math.max(...times)):'Times not recorded';
 const kept=viewState('draft:results',{round:'1',who:'all',pos:'all',query:'',mine:false});let {round,who,pos,query,mine}=kept.now;const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'sr-only'});
 const optionEnds=year+ROOKIE_SCHEDULE.years-1;
 const now=p=>p.player?.franchiseId?fname(p.player.franchiseId):quiet('Not on a UPS roster');
 const list=()=>all.filter(p=>(round==='all'||p.round===Number(round))&&(!mine||p.franchiseId===id)&&(who==='all'||p.franchiseId===who)&&(pos==='all'||p.pos===pos)&&(!query||searchKey(spoken(p.name)).includes(query)));
 function draw(){
  kept.put({round,who,pos,query,mine});
  const shown=list();count.textContent=shown.length?plural(shown.length,'pick'):'No picks match.';
  out.replaceChildren(shown.length?StackTable({caption:year+' Rookie Draft results',tableClass:'dr-results',rows:shown,mineKey:p=>p.franchiseId===id,columns:[
   {key:'label',label:'Pick',id0:true},{key:'team',label:'Franchise at selection',render:p=>h('span',{class:'dr-orig'},p.franchiseId===id?h('b',null,fname(p.franchiseId)):p.teamName??fname(p.franchiseId),p.via?h('small',{class:'muted'},'via '+p.via):null)},
   {key:'player',label:'Player',render:p=>h('span',{class:'dr-player'},playerName(p.playerId,p.name,snapshot,index),h('small',{class:'muted'},[p.pos??'Position not recorded',p.player?.team].filter(Boolean).join(' · ')))},
   {key:'entered',label:'Entered',render:p=>p.entry?h('span',null,p.entry.byCommissioner===null?'':(p.entry.byCommissioner?'Commissioner':'Owner')+' · ',timeLabel(p.entry.at).replace(' ET','')):quiet('Not recorded')},
   {key:'selection',label:'Selection',render:()=>Confirmed('Confirmed by MFL')},
   {key:'deal',label:'Original contract',sub:'schedule',num:true,render:p=>h('span',null,Money({value:p.deal.salary}),' × '+p.deal.years)},
   {key:'salary',label:'MFL salary now',num:true,render:p=>p.player?.franchiseId&&Number.isFinite(p.player.contract?.currentSalary)?Money({value:p.player.contract.currentSalary}):quiet('–')},
   {key:'now',label:'Held by now',render:now},{key:'contract',label:'Contract',render:p=>CONTRACT[p.state]()},
   {key:'option',label:'4th-year option',render:p=>!p.deal.option?quiet('Round 1 only'):!p.player?.franchiseId?quiet('Not on a UPS roster'):h('span',{class:'dr-orig'},'Eligible',h('small',{class:'muted'},'decide by Sept '+optionEnds))}]}):h('p',{class:'muted'},'No picks match.'));
 }
 const rounds=toggles('Round',[...Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>[String(i+1),'Round '+(i+1)]),['all','All']],round,v=>{round=v;draw();}),everyRound=()=>{round='all';rounds.set('all');};
 const mineButton=h('button',{type:'button',class:'ubtn sm','aria-pressed':String(mine),'data-fk':'mine',on:{click:()=>{mine=!mine;mineButton.setAttribute('aria-pressed',String(mine));if(mine)everyRound();draw();}}},'My picks');
 const save=()=>{saveFile('ups-'+year+'-rookie-draft.csv',csv([['pick','franchise_at_selection','first_held_by','player','position','nfl_team','entered_by','entered_at_et','selection','contract_schedule','years','mfl_salary_now','held_by_now','contract'],...list().map(p=>[p.label,p.teamName??fname(p.franchiseId),p.via??'',spoken(p.name),p.pos,p.player?.team,p.entry?p.entry.byCommissioner===null?'':p.entry.byCommissioner?'Commissioner':'Owner':'',p.entry?dateLabel(p.entry.at)+' '+timeLabel(p.entry.at):'','Confirmed by MFL',p.deal.salary,p.deal.years,p.player?.franchiseId?p.player.contract?.currentSalary:'',p.player?.franchiseId?fname(p.player.franchiseId):'Not on a UPS roster',{verified:'Verified',attention:'Needs commissioner attention',changed:'Changed since the draft',unknown:'Not verified'}[p.state]])]));};
 const moved=all.filter(p=>p.round===1&&p.player?.franchiseId&&p.player.franchiseId!==p.franchiseId).length,ones=all.filter(p=>p.round===1).length;
 draw();
 return [h('h2',{class:'sr-only'},year+' draft results'),h('dl',{class:'dr-facts'},
   fact('Selections confirmed by MFL',rows.length+' of '+total,ROOKIE_SCHEDULE.rounds+' rounds · '+span()),
   fact('Entered by the commissioner',known?entered+' of '+known:'Not recorded',known?'on the owner’s word, no owner approval step':null),
   fact('Contracts verified',verified+' of '+rows.length,'MFL salary = the slot schedule (MFL contracts, '+readOn(read)+')'),
   fact('Contracts needing attention',String(attention.length),attention.length?attention.map(p=>p.label+' '+spoken(p.name)).join(', '):off.length?off.map(p=>p.label+' '+spoken(p.name)).join(', ')+': no longer on a UPS roster, so not verifiable':'Every contract matches')),
  h('div',{class:'dr-toolbar'},rounds.node,h('div',{class:'dr-end dr-acts'},mineButton,button('Export',save,{fk:'export'}))),
  h('details',{class:'player-how dr-more'},h('summary',null,'Find a franchise, position or player'),h('div',{class:'fo-controls'},select('draft-result-team','Team',[['all','All teams'],...teams],who,v=>{who=v;if(v!=='all'&&round!=='all')everyRound();draw();}),select('draft-result-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;draw();}),
   search('draft-result-search','Player',v=>{query=v;if(v&&round!=='all')everyRound();draw();},query))),count,out,
  h('div',{class:'dr-legend'},Confirmed('Selection confirmed by MFL'),h('span',{class:'ulab dr-applied'},'Contract applied'),CONTRACT.verified(),CONTRACT.attention(),h('span',{class:'dr-src'},'Four separate indicators: a confirmed selection never depends on its contract.')),
  h('p',{class:'dr-src dr-foot'},h('span',null,moved+' of '+ones+' first-rounders are now on another franchise'),h('span',null,'Contract problems go to the commissioner; corrections are kept in the history'),h('span',null,'MFL draft results, '+readOn(snapshot.draft.snapshotDate))),
  h('details',{class:'player-how'},h('summary',null,'How contracts are checked'),h('p',{class:'note'},'A pick’s salary comes from the league’s rookie schedule. “Contract verified” means MFL shows that salary in all '+ROOKIE_SCHEDULE.years+' seasons for the player today. “Contract applied” will appear for a pick whose contract has been put on MFL but not yet checked. There is no record of when each '+year+' contract was applied, so that isn’t shown. A player who has left every UPS roster has no contract left to check.'))];
}

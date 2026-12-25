// The last look before a selection is sent: what is checked, and the contract the league's rookie scale gives this pick. Two columns on a desktop, one on a phone.
// It opens the app's one action window, so there is one press, and nothing is sent again by itself.
import {h} from '../lib/dom.js';
import {openAction} from '../components/kit/kit.js';
import {canSend} from '../components/kit/act.js';
import {moneyExact} from '../format/index.js';
import {contractFor,ROUND_SIX_TEXT} from './draft_engine.js';
import {STILL} from './room_kit.js';
const mark=ok=>h('span',{class:'dm-mark '+(ok?'is-ok':'is-no')},ok?'Passed':'Not verified');
/** The five things a selection has to pass, as this page reads them now. */
export function checksFor({slot,team,pos,year,known}){
 return [['Player eligibility',known?(year??'This')+' rookie on MFL’s list'+(pos?', position verified':', position not listed'):'Not on the list this page has',known&&!!pos],
  ['Pick ownership now',slot.label+' is on the clock and held by '+team,true],
  ['Round restriction',slot.round===6?ROUND_SIX_TEXT:'Round '+slot.round+' takes any position',true],
  ['Previously confirmed selections','Not already selected. No confirmed pick at '+slot.label,true],
  ['Duplicate submission','No other submission for '+slot.label+' from this team here',true]];
}
/** What the rookie scale pays, year by year. */
export function contractRows(slot,season){
 const c=contractFor(slot),years=Array.from({length:c.years},(_,i)=>season+i);
 return [['Original contract',c.years+' years · '+moneyExact(c.salary)+' each · '+moneyExact(c.tcv)+' total'],['Salary schedule',years.map((y,i)=>y+' '+moneyExact(c.yearly[i])).join(' · ')],
  ['4th-year option',c.option?'Eligible · '+(season+c.option.year-1)+' '+moneyExact(c.option.salary)+' · decide by the September '+years.at(-1)+' contract deadline':'Round 1 only'],['Taxi',slot.round===1?'Not eligible (Round 1)':'Eligible']];
}
/** How a pick that wasn't made ended, in the same words everywhere. Only MFL's own no reads as MFL's: a no from this page or the room server means nothing was sent. */
export const noKind=r=>r.step==='not_made'&&r.code!=='mfl_refused'?'lost':(r.fromServer?r.code==='mfl_refused':r.history?.some(x=>x.step==='sending'))?'refused':'stopped';
export const NO_WORDS=Object.freeze({refused:'MFL refused it',lost:'it never reached MFL',stopped:'not sent'});
const OUTCOME={confirmed:'confirmed',refused:'refused',not_confirmed:'not_confirmed',not_made:'refused'},NOTHING='Practice only. Nothing went to MFL.';
/**
 * sub: the player's facts in one line. checks: checksFor(). rows: contractRows() and the cap line. place: a line about where the choice is kept.
 * band: who is on the clock, above the title, where the window fills a phone. back: what the way out is called there.
 * practice(): sends to the stand-in; without it the last step says that sending is off. after(result) once it is back.
 */
export function pickSheet({title,sub,checks,rows,confirm,opener,band=null,back=null,practice=null,after}){
 const words=r=>r.why?r.why+(r.fromServer&&!r.done?' '+STILL:''):NOTHING;
 const dlg=openAction({title:practice?'Practice: '+title:title,confirm,opener,review:[h('p',{class:'dm-sheet-sub'},sub),
  h('div',{class:'dm-sheet'},h('section',null,h('h3',null,'Checks'),h('ul',{class:'dm-checks'},checks.map(([name,text,ok])=>h('li',null,mark(ok),h('span',null,h('b',null,name),h('small',null,text))))),h('p',{class:'cap muted'},'Read from the board on this page. The server checks all five again before anything is sent.')),
   h('section',null,h('h3',null,'Rookie contract preview'),h('dl',{class:'dm-terms'},rows.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),h('p',{class:'cap muted'},'By the league’s rookie scale. The contract is applied after MFL confirms the selection, then checked against MFL.'))),
  h('p',{class:'dm-unsent'},h('b',null,'Not sent yet'),' Your choice is kept on this device if the page refreshes or the connection drops. It’s only sent when you press '+confirm+'.'),
  h('p',{class:'cap muted'},practice?'This is a practice step. Nothing goes to MFL. ':'Sending is switched off in this version, so the last step changes nothing. ','The draft moves on once MFL confirms the selection. One submission for each pick. Nothing is sent again by itself.')],
  run:async()=>{
   if(!practice)return {outcome:canSend()?'refused':'sending_off'};
   const r=await practice();after?.(r);const odd=r.notMatched||r.named;
   const told={confirmed:r.status?'Practice: '+r.status:'Practice: confirmed',refused:'Practice: '+NO_WORDS[noKind(r)],not_confirmed:'Practice: not confirmed'}[OUTCOME[r.step]];
   return {outcome:odd?'not_confirmed':OUTCOME[r.step],title:odd?'Practice: '+r.word:told,message:words(r),lines:r.why?[NOTHING]:[]};
  }});
 dlg.dialog.classList.add('lg','dm-window');if(band){dlg.dialog.prepend(band);const top=()=>{const layer=dlg.dialog.closest('.udlg-layer');if(layer)layer.scrollTop=0;};top();requestAnimationFrame(top);}if(back)dlg.dialog.querySelector('.udlg-f button').textContent=back;return dlg;
}

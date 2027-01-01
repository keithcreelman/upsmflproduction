// The top of Game Day: the title, the week, how fresh the scores are, and Refresh. It stays while the page under it is drawn again.
import {h} from '../../lib/dom.js';
import {isPhone} from '../../core/screen_size.js';
import {Button} from '../controls/controls.js';
import {connected,readAgain} from '../kit/act.js';
import {etClock,etDayClock} from '../../live/when.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {gamesLine} from '../standings/as_of.js';
import {changedText,closesText,isUnofficial} from '../league/result_label.js';
import {weekName,isPostseason,weekState} from '../league/season_model.js';
const STATE={final:'final',on:'in progress',open:'not played yet'};
/** The week picker. A playoff week carries its round, and every week in the list but the one on screen says where it stands: the line beside the picker already says it for that one. current: the week being played, marked when the picker stands beside a lineup. */
export function WeekPicker({snapshot,week,last,onWeek,label=false,current=null}){
 // on a phone the round alone: "Finals", not "Finals and 3rd-place game", which the closed picker can only cut off; each game is named with its score
 const round=w=>isPhone()?weekName(snapshot,w).split(' and ')[0]:weekName(snapshot,w),text=w=>'Week '+w+(isPostseason(snapshot,w)?' · '+round(w):'')+(w===current&&!(isPhone()&&w===week)?' (this week)':'');
 return h('label',{class:'gd-week',for:'gd-week'},h('span',{class:label?null:'sr-only'},'Week'),
  h('select',{id:'gd-week',class:'field'+(text(week)===('Week '+week)?'':' is-long'),on:{change:e=>onWeek(Number(e.target.value),'gd-week')}},Array.from({length:last},(_,i)=>h('option',{value:i+1,selected:week===i+1},text(i+1)+(week===i+1?'':' · '+(isUnofficial(snapshot,i+1)?'unofficial':STATE[weekState(snapshot,i+1)]))))));
}
/** How fresh what is on screen is: {live, text}. A last good score keeps its time and is never called live. */
export function freshness({snapshot,model=null,area}){
 if(!model)return {live:false,text:snapshot.live?.week?(snapshot.notUpdated?.week?'Scores last read at ':'This week’s scores as of ')+etClock(snapshot.live.week):gamesLine(snapshot)};
 if(model.final)return {live:false,text:isUnofficial(snapshot,model.week)?['Unofficial, '+closesText(snapshot,model.week),changedText(snapshot,model.week)].filter(Boolean).join(' · '):'Final · official'};
 const {state,readAt}=model.scores;
 if(state==='none')return {live:false,text:'Live scores not available'};
 if(state==='old')return {live:false,text:'Scores last read '+etDayClock(readAt)};
 if(model.state==='live'&&readAt!==null)return {live:true,text:'Scores as of '+etDayClock(readAt)};
 const kicks=Object.values(model.games??{}).map(g=>g.kickoff*1000).filter(k=>k>model.now);
 if(model.state==='before'&&kicks.length)return {live:false,text:'Lineups open · first kickoff '+etDayClock(Math.min(...kicks))};
 return {live:false,text:area==='My Matchup'&&model.state==='later'?'Week '+model.week+' hasn’t come yet':gamesLine(snapshot)};
}
/** node: the header. show(what): the week (or own, a page's own picker), the freshness line and whether a refresh is any use. The picker keeps its focus. */
export function Head(){
 const week=h('span',{class:'gd-head-week'}),line=h('p',{class:'sub gd-as'}),again=Button({id:'gd-refresh',label:'Refresh',onClick:async()=>{again.disabled=true;releaseAnnouncement('gd-scores');announce('gd-scores','Reading the scores again…');
  const r=await readAgain().catch(()=>({state:'failed'}));again.disabled=false;releaseAnnouncement('gd-scores');announce('gd-scores',['failed','stale'].includes(r?.state)?'The scores couldn’t be read again. Your unsaved changes are kept.':'Scores read again. Your unsaved changes are kept.');}});let shown='';
 const node=h('div',{class:'pg-title kit-head gd-head'},h('h1',{id:'ups-h1',tabindex:'-1'},'Game Day'),week,line,again);
 return {node,show({picker=null,own=null,fresh}){
  const key=picker?[picker.week,picker.last,picker.current].join():'';if(key!==shown||!picker){shown=key;const on=week.contains(document.activeElement);week.replaceChildren(...(picker?[WeekPicker(picker)]:own?[own]:[]));if(on)week.querySelector('select')?.focus({preventScroll:true});}
  line.replaceChildren(...(fresh.live?[h('b',{class:'gd-live'},'Live'),' ']:[]),fresh.text);again.textContent=fresh.again??'Refresh';again.hidden=!(fresh.live||fresh.text==='Live scores not available'||fresh.text.startsWith('Scores last'))||!connected();
 }};
}

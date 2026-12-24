// The scores at the top of My Matchups: the viewing team once, its opponents beside it, and the strip that keeps them in view while the page scrolls.
import {h} from '../../lib/dom.js';
import {etClock} from '../../live/when.js';
import {record,EN_DASH} from '../../format/index.js';
import {fname,weekName,weekState,seasonRows,bracketGame} from '../league/season_model.js';
import {allPlay,against,leftOutText} from './week_model.js';
import {Mark,Score,counts,marginText,signed,tone,ordinal,one,plural,chip} from './bits.js';
const STATE={final:'final',on:'in progress',open:'not played yet'};
export const weekLine=({snapshot,week,scores})=>'Week '+week+' · '+weekName(snapshot,week)+' · '+STATE[scores.state==='none'?'on':weekState(snapshot,week)];
const wl=r=>record(r.w,r.l,r.t);
/** A callout when the scores aren't as fresh as they should be: the last good ones stay, with their time. */
export function ScoresNotice(model){
 const s=model.scores;
 if(s.state==='old')return h('p',{class:'gd-callout is-warn',role:'status'},h('b',null,'Scores are out of date.'),' These are from '+etClock(s.readAt)+'. They update when MFL answers again.');
 if(s.state==='none')return h('p',{class:'gd-callout is-bad',role:'status'},h('b',null,'Live scores aren’t available right now.'),' Games have started, but MFL’s scores can’t be read. Players who haven’t started can still be changed.');
 return null;
}
export const oldScore=model=>model.scores.state==='old'?h('span',{class:'gd-old'},'From '+etClock(model.scores.readAt)):null;
export function ScoreBand({model,id,mine,opponent,finish,onOpponent}){
 const {snapshot,week}=model,me=model.team(id),opponents=model.opponents(id),rows=seasonRows(snapshot),row=rows.find(r=>r.franchiseId===id),now=against(model,id),ap=allPlay(model.teams).get(id),left=leftOutText(finish);
 const fact=(label,value,cls=null)=>h('div',null,h('dt',null,label),h('dd',{class:cls},value));
 const facts=[!model.final&&finish?.total!=null?fact('Projected finish',one(finish.total),'gd-projected'):null,now?fact(model.final?'This week':'Right now',wl(now)):null,
  ap&&me.points!==null&&ap.of>1?fact('All-Play',wl(ap)+', '+ordinal(ap.rank)+(ap.of<model.teams.length?' of '+ap.of:'')):null,!now||finish?.total==null?fact('Season',record(row.wins,row.losses,row.ties)):null,row.seed?fact('Seed',row.seed):null];
 const card=(o,i)=>{
  const t=model.team(o),m=marginText(model,me,t),found=bracketGame(snapshot,week,id,o),f=t?.finish,d=finish?.total!=null&&f?.total!=null?Math.round((finish.total-f.total)*10)/10:null;
  const body=[h('span',{class:'gd-game-no'},found?found.side.name+' · '+found.name:opponents.length>1?'Game '+(i+1)+' of '+opponents.length:'Your game'),h('span',{class:'gd-vs'},Mark(o,'matchupBand'),h('b',null,fname(o))),Score(model,t),
   m?h('span',{class:['gd-margin',tone(m.d)].filter(Boolean).join(' ')},model.final?[chip(m.d,true),' ']:null,m.text):null,counts(model,t)?h('span',{class:'gd-count'},counts(model,t)):null,oldScore(model),
   !model.final&&f?.total!=null?h('span',{class:'gd-pf'},'Projected finish ',h('b',{class:'gd-projected'},one(f.total)),d===null?null:[' · ',fname(id)+' ',h('b',{class:tone(d)},signed(d))]):null,!model.final&&leftOutText(f)?h('small',null,leftOutText(f)):null];
  return opponents.length>1?h('button',{type:'button',class:'gd-card',id:'gd-opponent-'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-opponent-'+o)}},body):h('div',{class:'gd-card is-only'},body);
 };
 return h('div',{class:'gd-band ondark',id:'gd-band',role:'group','aria-label':'Week '+week+' scores'},
  h('div',{class:'gd-own'},h('span',{class:'gd-game-no'},weekLine(model)),h('span',{class:'gd-vs'},Mark(id,'homeSpotlight'),h('b',null,fname(id))),mine.bye?h('span',{class:'gd-waiting'},'Round 1 bye'):Score(model,me,'is-own'),
   counts(model,me)?h('span',{class:'gd-count'},counts(model,me)):null,oldScore(model),h('dl',{class:'gd-facts'},facts),left&&!model.final?h('small',null,left):null),
  opponents.length?h('div',{class:'gd-ops','data-n':opponents.length,role:opponents.length>1?'group':null,'aria-label':opponents.length>1?'Opponents this week. Pick one to see its lineup beside yours.':null},opponents.map(card))
   :h('div',{class:'gd-ops','data-n':1},h('div',{class:'gd-card is-only'},h('span',{class:'gd-game-no'},mine.bye?'Round 1':'This week'),h('span',{class:'gd-vs'},h('b',null,mine.bye?'Bye':'No game')),h('p',null,mine.bye?'Seeds 1 and 2 on each side skip Round 1 and play in Week '+(week+1)+'.':'No matchup is recorded for your team this week.'))));
}
/** The same scores in one line, shown once the band has scrolled away. note: what is next; unsaved: how many changes wait. */
export function PinnedScores({model,id,opponent,note,unsaved,onOpponent,watch}){
 const me=model.team(id),opponents=model.opponents(id),n=t=>t?.points!=null?one(t.points):EN_DASH;
 const team=o=>{const t=model.team(o),m=marginText(model,me,t),body=[Mark(o),h('b',null,n(t)),m?h('span',{class:tone(m.d)},signed(m.d)):null],label=fname(o)+(t?.points!=null?' '+one(t.points):', no score yet')+(m?', '+m.text:'');
  return opponents.length>1?h('button',{type:'button',class:'gd-pin-team','data-fk':'gd-pin:'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-pin:'+o)}},body,h('span',{class:'sr-only'},t?.points!=null?(m?m.text:''):'no score yet')):h('span',{class:'gd-pin-team',role:'img','aria-label':label},body);};
 const strip=h('div',{class:'gd-pin',hidden:true},h('div',{class:'gd-pin-in ondark'},h('span',{class:'gd-pin-team is-own',role:'img','aria-label':fname(id)+(me?.points!=null?' '+one(me.points):', no score yet')},Mark(id),h('b',null,n(me))),opponents.map(team),h('span',{class:'gd-pin-note'},[model.scores.state==='old'?'Scores from '+etClock(model.scores.readAt):null,note,unsaved?plural(unsaved,'change')+' not saved':null].filter(Boolean).join(' · '))));
 keepInView(strip,watch);return strip;
}
let eye=null;
/** Shows the strip only while the band is above the window. One watcher for the page: a redraw replaces the last one. */
function keepInView(strip,band){
 eye?.disconnect();if(!band||typeof IntersectionObserver==='undefined')return;
 eye=new IntersectionObserver(([e])=>{const gone=!e.isIntersecting&&e.boundingClientRect.bottom<=0;if(strip.hidden===gone){strip.hidden=!gone;strip.parentElement?.classList.toggle('is-pinned',gone);}});eye.observe(band);
}

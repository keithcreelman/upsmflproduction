// The scores at the top of My Matchup: the viewing team once, its opponents beside it, and the strip that keeps them in view while the page scrolls.
import {h} from '../../lib/dom.js';
import {etClock} from '../../live/when.js';
import {isPhone} from '../../core/screen_size.js';
import {record,EN_DASH} from '../../format/index.js';
import {fname,seasonRows,bracketGame,isPostseason} from '../league/season_model.js';
import {overWord} from '../league/result_label.js';
import {allPlay,against,leftOutText} from './week_model.js';
import {seasonPlaces,Moved} from './season_all_play.js';
import {Mark,Score,counts,marginText,signed,tone,ordinal,one,plural,chip} from './bits.js';
const wl=r=>record(r.w,r.l,r.t);
/** A callout when the scores aren't as fresh as they should be: the last good ones stay, with their time. */
export function ScoresNotice(model){
 const s=model.scores;
 if(s.state==='old')return h('p',{class:'gd-callout is-warn',role:'status'},h('b',null,'Scores are out of date.'),' These are from '+etClock(s.readAt)+'. They update when MFL answers again.');
 if(s.state==='none')return h('p',{class:'gd-callout is-bad',role:'status'},h('b',null,'Live scores aren’t available right now.'),model.games?' Kickoff times still work, so unlocked spots can be changed.':' Kickoff times couldn’t be read either.');
 return null;
}
export const oldScore=model=>model.scores.state==='old'?h('span',{class:'gd-old'},'From '+etClock(model.scores.readAt)):null;
/** One line under an opponent's score: what it is on course for, and where that leaves your team. */
const course=(f,d,id)=>h('span',{class:'gd-pf'},'Projected ',h('b',{class:'gd-projected'},one(f.total)),d===null?null:' · '+fname(id)+' '+signed(d));
/** Opponents' projected totals that leave somebody out say so; an injury or a bye really adds nothing, so those don't. */
const without=f=>f?.without?leftOutText({...f,out:[],bye:[]}):null;
export function ScoreBand({model,id,mine,opponent,finish,onOpponent}){
 const {snapshot,week}=model,me=model.team(id),opponents=model.opponents(id),rows=seasonRows(snapshot),row=rows.find(r=>r.franchiseId===id),now=against(model,id),ap=allPlay(model.teams).get(id),lost=model.scores.state==='none',left=leftOutText(lost&&finish?{...finish,unknown:[],unprojected:[]}:finish);   // the callout already says no score can be read; the band doesn't count it out again
 const fact=(label,value,cls=null)=>h('div',null,h('dt',null,label),h('dd',{class:cls},value)),season=r=>record(r.wins,r.losses,r.ties),before=!model.final&&model.state!=='live',year=model.state==='live'?seasonPlaces(model).get(id):null;
 // before kickoff the projection is the number that matters, so it is the large one; from then on it is the score
 const big=(t,f,cls='')=>before&&f?.total!=null?h('span',{class:('gd-points is-ahead-of '+cls).trim()},h('small',null,'Projected'),' ',one(f.total)):Score(model,t,cls),said=t=>lost?null:before?['Not started',counts(model,t)].filter(Boolean).join(' · '):counts(model,t)||null;
 const guess=!model.final&&!before&&finish?.total!=null;
 const facts=[guess?fact('Projected final',one(finish.total),'gd-projected'):null,now?fact(model.final?'This week':'Right now',wl(now)):null,
  ap&&me.points!==null&&ap.of>1?fact('All-Play',wl(ap)+', '+ordinal(ap.rank)+(ap.of<model.teams.length?' of '+ap.of:'')):null,year?.now?fact('Season All-Play',[wl(year.now),', '+ordinal(year.place)+(year.moved?' ':''),Moved(year.moved)]):null,!guess&&!model.final||!now?fact('Season',season(row)):null,row.seed?fact('Seed',row.seed):null];
 const card=o=>{
  const t=model.team(o),m=marginText(model,me,t),found=bracketGame(snapshot,week,id,o),f=t?.finish,d=finish?.total!=null&&f?.total!=null?Math.round((finish.total-f.total)*10)/10:null,theirs=rows.find(r=>r.franchiseId===o);
  const body=[found?h('span',{class:'gd-game-no'},found.side.name+' · '+found.name):null,h('span',{class:'gd-vs'},Mark(o,'matchupBand'),h('b',null,fname(o))),big(t,f),
   h('span',{class:'gd-said'},m?h('span',{class:['gd-margin',tone(m.d)].filter(Boolean).join(' ')},model.final?[chip(m.d,true),' ']:null,m.text):null,said(t)?h('span',{class:'gd-count'},said(t)):null,
    model.final?null:before&&d!==null?h('span',{class:'gd-pf'},fname(id)+' '+signed(d)+' projected'):f?.total!=null&&!before?course(f,d,id):h('span',{class:'gd-pf'},'Season '+season(theirs))),oldScore(model),!lost&&!model.final&&without(f)?h('small',null,without(f)):null];
  return opponents.length>1?h('button',{type:'button',class:'gd-card',id:'gd-opponent-'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-opponent-'+o)}},body):h('div',{class:'gd-card is-only'},body);
 };
 const resting=isPhone()&&!mine.bye&&isPostseason(snapshot,week);   // a playoff week with no bracket game: one line; the line under the scores says why the lineup still counts
 return h('div',{class:'gd-band ondark'+(opponents.length===1?' is-faceoff':''),id:'gd-band',role:'group','aria-label':'Week '+week+' scores'},
  h('div',{class:'gd-own'},h('span',{class:'gd-vs'},Mark(id,'matchupBand'),h('b',null,fname(id))),mine.bye?h('span',{class:'gd-waiting'},'Round 1 bye'):big(me,finish,'is-own'),
   said(me)?h('span',{class:'gd-count'},said(me)):null,oldScore(model),h('dl',{class:'gd-facts'},facts),left&&!model.final?h('small',null,left):null),
  opponents.length?h('div',{class:'gd-ops','data-n':opponents.length,role:opponents.length>1?'group':null,'aria-label':opponents.length>1?'Opponents this week. Pick one to see its lineup beside yours.':null},opponents.map(card))
   :h('div',{class:'gd-ops','data-n':1},h('div',{class:'gd-card is-only'},h('span',{class:'gd-vs'},h('b',null,mine.bye?'Bye':resting?'No opponent this week':'No game')),resting?null:h('p',null,mine.bye?'Seeds 1 and 2 on each side skip Round 1 and play in Week '+(week+1)+'.':'No matchup is recorded for this team this week.'))));
}
/** The same scores in one line, shown once the band has scrolled away. note: what is next; unsaved: how many changes wait. */
export function PinnedScores({model,id,opponent,note,unsaved,onOpponent,watch,plain=false}){
 const me=model.team(id),opponents=model.opponents(id),n=t=>t?.points!=null?one(t.points):model.scores.state==='none'?'n/a':EN_DASH;
 const team=o=>{const t=model.team(o),m=marginText(model,me,t),body=[Mark(o),h('span',{class:'gd-pin-name'},fname(o)),h('b',null,n(t)),m?h('span',{class:tone(m.d)},signed(m.d)):null],label=fname(o)+(t?.points!=null?' '+one(t.points):', no score yet')+(m?', '+m.text:'');
  return opponents.length>1&&!plain?h('button',{type:'button',class:'gd-pin-team','data-fk':'gd-pin:'+o,'aria-pressed':String(o===opponent),on:{click:()=>onOpponent(o,'gd-pin:'+o)}},body,h('span',{class:'sr-only'},t?.points!=null?(m?m.text:''):'no score yet')):h('span',{class:'gd-pin-team',role:'img','aria-label':label},body);};
 const strip=h('div',{class:'gd-pin',hidden:true},h('div',{class:'gd-pin-in ondark'},h('span',{class:'gd-pin-team is-own',role:'img','aria-label':fname(id)+(me?.points!=null?' '+one(me.points):', no score yet')},Mark(id),h('span',{class:'gd-pin-name'},fname(id)),h('b',null,n(me))),opponents.map(team),h('span',{class:'gd-pin-note'},[model.scores.state==='old'?'Scores from '+etClock(model.scores.readAt):null,model.final?overWord(model.snapshot,model.week):note].filter(Boolean).join(' · '),unsaved?[model.final||note||model.scores.state==='old'?' · ':null,h('b',null,plural(unsaved,'change')+' not saved')]:null)));
 keepInView(strip,watch);return strip;
}
let eye=null;
/** Shows the strip only while the band is above the window. One watcher for the page: a redraw replaces the last one. */
function keepInView(strip,band){
 eye?.disconnect();if(!band||typeof IntersectionObserver==='undefined')return;
 eye=new IntersectionObserver(([e])=>{const gone=!e.isIntersecting&&e.boundingClientRect.bottom<=0;if(strip.hidden===gone){strip.hidden=!gone;strip.parentElement?.classList.toggle('is-pinned',gone);}});eye.observe(band);
}

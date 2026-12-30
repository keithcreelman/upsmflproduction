// All-Play in full: the season record with this week in it, places moved, this week now and as projected, the high score, and what a team's All-Play still decides.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {record} from '../../format/index.js';
import {fname,isPostseason,bracketGame,gamesOf} from '../league/season_model.js';
import {allPlay,round} from './week_model.js';
import {seasonPlaces,highScore,Moved} from './season_all_play.js';
import {Mark,one,ordinal,none} from './bits.js';
import {sectionHref} from '../kit/kit.js';
import {currentView,weeklyHighs} from './playoffs/model.js';
import {money} from './playoffs/words.js';
const wl=r=>r?record(r.w,r.l,r.t):null;
/** The playoff games of the week as they stand, a line each. */
function bracketLines(model){
 const {snapshot,week}=model;if(!isPostseason(snapshot,week))return [];
 return gamesOf(snapshot,week).map(g=>{const a=g.franchiseA,b=g.franchiseB,found=a&&b?bracketGame(snapshot,week,a,b):null,x=model.team(a)?.points,y=model.team(b)?.points;if(!found)return null;const d=x==null||y==null?null:round(x-y);
  return [found.side.name+' · '+found.name,d===null?fname(a)+' vs '+fname(b):d?fname(d>0?a:b)+(model.final?' beat ':' leads ')+fname(d>0?b:a)+' by '+one(Math.abs(d)):fname(a)+' and '+fname(b)+(model.final?' tied':' are level')];}).filter(Boolean);
}
export function AllPlayView({model,id,size}){
 const {snapshot,week}=model,live=model.state==='live',final=model.final,before=!final&&!live,year=seasonPlaces(model),now=allPlay(model.teams,'points'),ahead=final?new Map():allPlay(model.teams,'finish'),race=new Map(highScore(model).map(r=>[r.id,r])),through=week-1,post=isPostseason(snapshot,week),Y=t=>year.get(t.id);
 const order=t=>(before?Y(t)?.was:Y(t)?.place)??99,teams=[...model.teams].sort((a,b)=>order(a)-order(b)||(a.id<b.id?-1:1)),na=words=>none(words);
 const place=t=>{const n=order(t);return n===99?na('Not ranked'):[String(n),before?null:[' ',Moved(Y(t).moved)]];},gap=t=>{const r=race.get(t.id);return r?r.behind?one(r.behind)+' behind':'High':null;};
 const projected=t=>Y(t)?.ahead?[wl(Y(t).ahead),h('small',null,ordinal(Y(t).next))]:na('Not available');
 const me=Y(model.team(id)??{}),mine=now.get(id),lead=h('p',{class:'gd-lead'},fname(id)+': ',h('b',null,me&&(before?me.done:me.now)?wl(before?me.done:me.now)+', '+ordinal(before?me.was:me.place):'All-Play not available'),me?.moved&&!before?[' ',Moved(me.moved)]:null,mine?(final?'. Week '+week+': ':'. This week so far: ')+wl(mine):'',!final&&ahead.get(id)?'. Projected this week: '+wl(ahead.get(id)):'','.');
 const table=()=>DataTable({caption:'All-Play through Week '+week,tableClass:'gd-board gd-allplay',rows:teams,mineKey:t=>t.id===id,columns:[
  {key:'place',label:'Place',num:true,render:place},{key:'team',label:'Team',id0:true,render:t=>h('span',{class:'gd-team-name'},Mark(t.id),h('b',null,fname(t.id)))},
  ...(before?[]:[{key:'now',label:final?'Season':'Season with this week',num:true,render:t=>Y(t)?.now?h('b',null,wl(Y(t).now)):na('Not available')}]),
  ...(before?[]:[{key:'week',label:final?'Week '+week:'This week so far',num:true,render:t=>wl(now.get(t.id))??na('Not started')},{key:'score',label:'Score',num:true,render:t=>race.get(t.id)?[h('span',{class:'gd-pts'},one(race.get(t.id).points)),h('small',null,gap(t))]:na('Not started')}]),
  ...(final?[]:[{key:'aheadWeek',label:'This week, projected',num:true,render:t=>h('span',{class:'gd-proj'},wl(ahead.get(t.id))??na('Not available'))},{key:'ahead',label:'Season, projected',num:true,render:t=>h('span',{class:'gd-proj'},projected(t))}]),
  ...(through>0?[{key:'done',label:'Weeks 1–'+through,num:true,render:t=>Y(t)?.done?[wl(Y(t).done),h('small',null,ordinal(Y(t).was))]:na('Not available')}]:[])]});
 const phone=()=>h('ol',{class:'gd-board-list gd-allplay-list'},teams.map(t=>h('li',{class:t.id===id?'is-mine':null},h('span',{class:'gd-rank'},place(t)),h('span',{class:'gd-who'},h('b',null,fname(t.id)),before?null:h('small',null,now.get(t.id)?(final?'Week '+week+' ':'This week ')+wl(now.get(t.id))+(race.get(t.id)?' · '+one(race.get(t.id).points)+', '+gap(t).toLowerCase():''):'Not started'),
   final||!ahead.get(t.id)?null:h('small',{class:'gd-proj'},'Projected '+wl(ahead.get(t.id))+(Y(t)?.ahead?', season '+wl(Y(t).ahead)+', '+ordinal(Y(t).next):'')),before||!through?null:h('small',null,'Weeks 1–'+through+': '+(wl(Y(t)?.done)??'Not available'))),h('span',{class:'gd-num'},h('b',null,wl(before?Y(t)?.done:Y(t)?.now)??na('Not available'))))));
 const view=post?currentView(snapshot,id):null,high=view?.sides?weeklyHighs(view).find(x=>x.week===week):null,games=bracketLines(model);
 return [lead,size==='phone'?phone():table(),
  h('div',{class:'gd-allplay-why'},h('p',null,h('b',null,post?'What it counts for now':'What it decides'),' ',post?'Playoff weeks count in the season All-Play record. The seeds are set by the regular season only, so they don’t move.':'The two byes among the division winners, both wild cards and seeds 3 to 6 go by regular-season All-Play. ',high?.open?' The '+money(view.payouts.weeklyHigh.amount)+' weekly high score is open to all 12 teams.':'',' ',h('a',{href:sectionHref('game-day','Playoffs')},post?'Brackets and paths':'If the season ended today')),
   games.length?h('ul',null,games.map(([k,v])=>h('li',null,h('small',null,k),' ',v))):null),
  h('p',{class:'gd-foot'},(final?'':live?'This week is as it stands; the record is final once MFL closes the week. ':'')+(before?'':'Arrows are places moved since Week '+through+'. ')+(final?'':'Projected uses each starter’s MFL projection for what is left of his game.'))];
}

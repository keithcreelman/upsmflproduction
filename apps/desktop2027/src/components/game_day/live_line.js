// One line about the game a player is in this week, for Quick look and the player page. Nothing when he hasn't started, or when no score for him was read.
import {h} from '../../lib/dom.js';
import {etClock} from '../../live/when.js';
import {halfUpText} from '../../data/half_up.js';
import {GAME_OVER} from '../league/result_label.js';
const ON={playing:p=>p.secondsLeft<3600?Math.ceil(p.secondsLeft/60)+' min left':'Playing',over:()=>'Clock at 0:00',final:()=>GAME_OVER};
export function LiveLine(snapshot,playerId){
 const live=snapshot?.liveWeek,p=live?.teams?.flatMap(t=>[...(t.players??[]),...(t.bench??[])]).find(x=>x.playerId===String(playerId));
 if(!p||!ON[p.state]||p.points===null)return null;
 return h('p',{class:'gd-line'},h('b',null,'Week '+live.week),h('span',null,h('b',null,p.points.toFixed(1)),' points'),h('span',{class:p.state==='playing'?'gd-line-on':null},ON[p.state](p)),
  p.state==='playing'&&p.finish!==null?h('span',null,'Projected finish '+halfUpText(p.finish)):null,live.readAt?h('small',null,(snapshot.notUpdated?.week?'Out of date, from ':'Scores read at ')+etClock(live.readAt)):null);
}

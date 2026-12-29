// The team's own week on Home, in the playoffs: the game itself first (who, seeds, score or projection), then what it leads to. A team with no game left gets its season instead.
// A result the league hasn't confirmed is marked Unofficial, and nothing that follows from it is said as settled (approved Dec 29, 2026).
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {dateTimeLabel} from '../../format/index.js';
import {matchupHref} from '../standings/scores_verified.js';
import {bracketGames,picksDecided,weekName} from '../league/season_model.js';
import {Unofficial,isUnofficial} from '../league/result_label.js';
import {nextRival} from './home_league.js';
import {weekFor,whenRead,Spot,standsNow} from './season_view.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const name=id=>franchiseById(id)?.name??'Not available',one=v=>v.toFixed(1),andList=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0];
/** 'Round 1', 'Semifinal', '5th-place game', 'Championship game' */
const round=(s,g)=>/^Game \d$/.test(g.title)?weekName(s,g.week).split(' and ')[0].replace('Semifinals','Semifinal'):g.title;
/** Where this team stands in its bracket: 'game' (it plays this week or later), 'done' (its season is over) or null without a bracket. */
export const pathStage=facts=>!facts.path?null:facts.path.games.some(g=>g.week>=facts.week)?'game':'done';
/** One finished game in a line: "Week 16 · Semifinal  Won 225.7 to 224.5 against C-Town Chivalry  Unofficial" */
function played(s,g,id){
 const mine=g.slots.find(t=>t.franchiseId===id),other=g.slots.find(t=>t!==mine),r=mine?.result,me=mine?.points??null,x=other?.franchiseId,them=other?.points??null;
 return h('li',null,h('span',{class:'hdone-w'},'Week '+g.week+' · '+round(s,g)),h('span',null,h('b',null,{W:'Won',L:'Lost',T:'Tied'}[r]??'Played'),me!==null&&them!==null?[' ',h('span',{class:'num'},one(me)+' to '+one(them))]:null,x?[' against ',h('a',{class:'ulink',href:matchupHref({week:g.week,franchiseA:id,franchiseB:x},id)},name(x))]:null),Unofficial(s,g.week));
}
const pickLines=(facts,id)=>[facts.owned?.length?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'You own ':name(id)+' owns ')+facts.owned.map(x=>name(x)+'’s').join(' and ')+' first-round pick'+(facts.owned.length>1?'s':'')+'.')):null,
 facts.holder&&facts.holder!==id?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'Your own':'Their own')+' first-round pick belongs to '+name(facts.holder)+'.')):null];
/** The two teams, big, with where the game stands. It is redrawn when the league's lineups and kickoffs arrive. */
function Duel(s,g,id){
 const host=h('div',{class:'hduel'}),order=[...g.slots].sort((a,b)=>(b.franchiseId===id)-(a.franchiseId===id));
 const side=(t,m)=>{
  if(!t.franchiseId)return h('div',{class:'hduel-t'},h('b',{class:'hduel-n'},t.pending));
  const now=g.status==='final'?null:m?.team(t.franchiseId)??null,pts=t.points??now?.points??null,won=t.result==='W';
  return h('div',{class:'hduel-t'+(t.franchiseId===id?' is-mine':'')},h('span',{class:'hduel-i','aria-hidden':'true'},Identity({franchise:franchiseById(t.franchiseId),slot:'homeSpotlight'})),h('b',{class:'hduel-n'},name(t.franchiseId)),h('span',{class:'muted cap'},t.seed?'Seed '+t.seed:''),
   pts===null?null:h('strong',{class:'num hbig'},one(pts)),h('span',{class:'muted cap'},g.status==='final'?won?'Won':t.result==='L'?'Lost':'':standsNow(s,g.week,now,t.franchiseId===id)));
 };
 const draw=()=>{const m=weekFor(s,g.week);host.replaceChildren(side(order[0],m),h('div',{class:'hduel-v'},h('b',null,round(s,g)),h('span',{class:'muted cap'},'Week '+g.week),Unofficial(s,g.week)),side(order[1],m));};
 draw();whenRead(g.week,host,draw);
 const live=s.liveWeek?.week===g.week&&s.liveWeek.readAt&&g.status!=='final'?h('p',{class:'muted cap'},(s.liveWeek.teams?.some(t=>t.started&&g.slots.some(x=>x.franchiseId===t.franchiseId))?'Live · as of ':'Scores as of ')+dateTimeLabel(s.liveWeek.readAt)):null;
 return [host,live];
}
const picks=p=>'winner '+p.winner+', loser '+p.loser;
export function MyGame(s,facts,id){
 const {path,week}=facts,mine=facts.mine,all=bracketGames(path.side),find=x=>all.find(g=>g.id===x),done=path.games.filter(g=>g.week<week&&g.status==='final'),now=facts.game,open=now&&now.status!=='final',next=path.games.find(g=>g.week>week)??null;
 const later=(g,win)=>{const p=picksDecided(path.side,g);return win?round(s,g)+' in Week '+g.week:round(s,g)+' in Week '+g.week+(p?' · first-round picks: '+picks(p):'');};
 const lead=open?['g1','g2'].includes(now.id)?{win:'Semifinal in Week '+(week+1),rival:nextRival(path.side,now,id),lose:later(find('placement'))}:['g3','g4'].includes(now.id)?{win:later(find('final'),true),lose:later(find('third'))}:null:null,decided=now?picksDecided(path.side,now):null;
 // this game's two teams come from last week's results: until those are confirmed, the pairing isn't either
 const rests=open&&done.length&&isUnofficial(s,week-1)&&!['g1','g2'].includes(now.id);
 return Spot((mine?'My game':'This week’s game')+' · Week '+week,link('Open brackets','game-day/playoffs'),
  now?Duel(s,now,id):h('p',null,(mine?'You have':name(id)+' has')+' no game in Week '+week+(next?'. The next one is the '+round(s,next).toLowerCase()+' in Week '+next.week+'.':'.')),
  now&&now.slots.every(x=>x.franchiseId)?h('p',{class:'hduel-go'},h('a',{class:'ubtn pri',href:matchupHref({week,franchiseA:now.slots[0].franchiseId,franchiseB:now.slots[1].franchiseId},id)},'Open the scoreboard'),mine&&open?h('a',{class:'ubtn',href:'#/game-day/lineup'},'My lineup'):null):null,
  rests?h('p',{class:'hstake'},h('b',null,'If the Week '+(week-1)+' results hold. '),'They can still be corrected, and a change could alter this game.'):null,
  lead?h('dl',{class:'ukv hfacts hnext'},h('dt',null,mine?'If you win':'With a win'),h('dd',null,lead.win,lead.rival?' against '+name(lead.rival.franchiseId)+', seed '+lead.rival.seed:''),h('dt',null,mine?'If you lose':'With a loss'),h('dd',null,lead.lose)):null,
  decided?h('p',{class:'hstake'},h('b',null,open?'At stake ':'Decided '),'First-round picks by league rule: '+picks(decided)+'.'):null,
  done.length?h('ul',{class:'hdone','aria-label':'Playoff games played'},done.map(g=>played(s,g,id))):null,...pickLines(facts,id));
}
/** A team whose games are over: what it did, and the pick that came of it. Unconfirmed results say so, and so does the end of the season. */
export function MySeason(s,facts,id){
 const {path}=facts,games=path.games.filter(g=>g.status==='final'),last=games.at(-1),p=last?picksDecided(path.side,last):null,r=last?.slots.find(t=>t.franchiseId===id)?.result??null,pick=p&&(r==='W'?p.winner:r==='L'?p.loser:null),soft=last&&isUnofficial(s,last.week);
 return Spot((facts.mine?'My season':'This season')+' · '+s.season,link('Open brackets','game-day/playoffs'),
  h('p',null,(facts.mine?'Your':'This team’s')+(soft?' season is finished if the Week '+last.week+' result holds.':' season is finished.')+' '+path.side.name+', seed '+path.seed+'.'),
  games.length?h('ul',{class:'hdone','aria-label':'Playoff games played'},games.map(g=>played(s,g,id))):null,
  pick?h('p',{class:'hstake'},h('b',null,'First-round pick '),pick+' by the league’s draft-order rule'+(facts.holder&&facts.holder!==id?', held by '+name(facts.holder):'')+(soft?', if the result holds':'')+'.'):null,
  facts.owned?.length?pickLines({...facts,holder:id},id):null,!pick&&facts.holder&&facts.holder!==id?pickLines({...facts,owned:null},id):null);
}

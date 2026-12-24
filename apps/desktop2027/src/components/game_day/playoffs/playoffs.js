// Game Day › Playoffs. One entry point: Playoffs(snapshot, viewingId) returns the whole tab and keeps the chosen season in the address
// (#/game-day/playoffs/2010). Past seasons come from a file only the private build has; without it the tab shows this season and says so.
import {leagueNow} from '../../../live/league_clock.js';
import {h} from '../../../lib/dom.js';
import {viewParts,keepView} from '../../kit/kit.js';
import {StatePanel} from '../../state/state.js';
import {PLAYOFF_HISTORY} from '../../../data/playoffs_history.js';
import {SIDES} from '../../../data/playoffs_rules.js';
import {currentView,pastView,sideOf,KEYS} from './model.js';
import {Bracket} from './bracket.js';
import {PathBand,MyStakes,PastPick} from './stakes.js';
import {DraftTable,Payouts,Champions,AllPlay} from './tables.js';
import {Mark,nameOf,f1,ord,Note} from './words.js';
const how=()=>h('details',{class:'po-how'},h('summary',null,'How the brackets work'),h('ul',null,['Seeds go by All-Play %, then Points For. The league has no rule yet for a tie after that.','Seeds 1 and 2 on each side skip Round 1.','After Round 1 the teams are reseeded: the top seed plays the lowest seed left, and seed 2 plays the other winner.','If a game that sends a team on ends in a tie, the higher seed goes through. There is no rule yet for a tied final or placement game.','The two Round 1 losers meet for 5th place. The two semifinal losers meet for 3rd.','H1 to H6 are the six teams outside the playoffs.'].map(t=>h('li',null,t))));
function Champion(view){
 const {champion:c,runnerUp:r,score}=view,n=c.titles.length;
 return h('div',{class:'po-hero'},Mark(view,c.franchiseId,'homeSpotlight'),h('div',null,h('p',null,view.season+' UPS champion'),h('strong',null,nameOf(view,c.franchiseId)),h('p',null,c.owner+', '+(n===1?'only title':ord(c.titles.indexOf(view.season)+1)+' of '+n+' titles')),h('p',null,h('b',null,f1(score[0])+'–'+f1(score[1])),' over '+nameOf(view,r.franchiseId))));
}
function status(view){
 if(!view.current)return 'Official results';
 if(view.moment==='seeds')return 'Seeds are set after Week '+(view.weeks[0]-1);
 const games=KEYS.flatMap(k=>Object.values(view.sides[k].games)),now=games.filter(g=>g.week===view.week),last=games.filter(g=>g.status==='final').at(-1);
 if(now.some(g=>g.status==='live'))return 'Week '+view.week+' is live. Nothing is final.';
 if(now.some(g=>g.status==='noScores'))return 'Week '+view.week+' scores aren’t available';
 if(view.moment==='over')return games.every(g=>g.official==='official')?'Season finished. Results are official.':'Season finished. Some results are provisional.';
 return (last?'Week '+(view.week-1)+' final on MFL. ':'')+'Week '+view.week+' hasn’t started.';
}
/** history, now: for tests and pictures; the page itself never passes them. */
export function Playoffs(snapshot,viewingId,{history=PLAYOFF_HISTORY,now=leagueNow()/1000,games=null}={}){
 const seasons=[snapshot.season,...(history?.seasons??[]).map(s=>s.season).filter(y=>y<snapshot.season).reverse()],asked=Number(viewParts()[0]),root=h('div',{class:'po'});
 let year=seasons.includes(asked)?asked:snapshot.season,side=null;
 const viewOf=y=>{const at=history?.seasons.findIndex(s=>s.season===y)??-1;return y===snapshot.season||at<0?currentView(snapshot,viewingId,now,{games}):pastView(history.seasons[at],viewingId,history.seasons[at+1]?.teams??history.teams);};
 function open(y,top=false){year=y;side=null;keepView('game-day','Playoffs',y===snapshot.season?null:String(y));draw();const pick=root.querySelector('select[data-fk="po:season"]');pick?.focus({preventScroll:!top});if(top)root.scrollIntoView?.({block:'start'});}
 function draw(){
  const view=viewOf(year),own=sideOf(view,view.me)?.key??'championship',shown=side??own;
  const pick=h('label',{class:'po-when'},'Season ',h('select',{class:'field','data-fk':'po:season',on:{change:e=>open(Number(e.target.value))}},seasons.map(y=>h('option',{value:y,selected:y===year},y+' playoffs'))));
  const missing=view.current&&view.sides&&KEYS.some(k=>Object.values(view.sides[k].games).some(g=>g.status==='noScores'));
  const names=k=>view.sides[k].list?'Outside the playoffs':SIDES[k].name;
  const part=k=>h('button',{type:'button','aria-pressed':String(k===shown),'data-fk':'po:side-'+k,on:{click:()=>{side=k;draw();root.querySelector('[data-fk="po:side-'+k+'"]')?.focus({preventScroll:true});}}},names(k));
  root.replaceChildren(h('div',{class:'po-top'},pick,h('p',{role:'status'},status(view))),
   h('div',{class:'po-band ondark'+(view.current?'':' is-past'),role:'region','aria-label':view.current?'Your playoffs':'The '+view.season+' champion and your season'},view.current?null:Champion(view),h('div',{class:'po-yours'},PathBand(view),view.current?null:PastPick(view))),
   ...[missing?StatePanel({kind:'unavailable',title:'Scores aren’t available for some games',body:'Seeds and pairings are right. No score, lead or result is shown until the scores are here.'}):null,
    MyStakes(view),view.sides?null:AllPlay(view),
    view.sides?h('div',{class:'po-switch',role:'group','aria-label':'Bracket'},KEYS.map(part)):null,view.format?.note?Note(view.format.note):null,
    ...(view.sides?KEYS.map(k=>Bracket(view,k,k===shown)):[]),view.current?how():null,DraftTable(view,snapshot),
    h('div',{class:'po-pair'},Payouts(view),Champions(history,year,open)),view.otherScore?Note('The title game’s '+f1(view.score[0])+' was checked against MFL. An older saved list has '+f1(view.otherScore)+'.'):null].filter(Boolean));
 }
 draw();
 return root;
}

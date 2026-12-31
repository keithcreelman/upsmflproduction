// Game Day › Playoffs. One entry point: Playoffs(snapshot, viewingId) returns the whole tab and keeps the chosen season in the address
// (#/game-day/playoffs/2010). Past seasons come from a file only the private build has; without it the tab shows this season and says so.
import {your} from '../../kit/own.js';
import {leagueNow} from '../../../live/league_clock.js';
import {h} from '../../../lib/dom.js';
import {viewParts,keepView} from '../../kit/kit.js';
import {etDayClock} from '../../../live/when.js';
import {PLAYOFF_HISTORY} from '../../../data/playoffs_history.js';
import {SIDES} from '../../../data/playoffs_rules.js';
import {currentView,pastView,sideOf,bracketsOf,KEYS} from './model.js';
import {Bracket} from './bracket.js';
import {PathBand,MyStakes} from './stakes.js';
import {DraftTable,Payouts,Champions,AllPlay,IfToday} from './tables.js';
import {Mark,nameOf,f1,ord,Note} from './words.js';
import {ownerNameThen} from '../../../data/owner_names.js';
const how=()=>h('details',{class:'gd-fold po-how'},h('summary',null,h('b',null,'How the brackets work')),h('ul',null,['Seeds 1 and 2 on each side skip Round 1.','After Round 1, the top seed plays the lowest seed left. Seed 2 plays the other winner.','If a game that sends a team on ends in a tie, the higher seed goes through. The league has no rule yet for a tied final or placement game.','The two Round 1 losers meet in the next week. The two semifinal losers meet in the last week.','H1 to H6 are the six teams outside the playoffs, best All-Play first.','Seeds 3 to 6 and H1 to H6 go by All-Play %, then Points For. The league has no rule yet for a tie after that.'].map(t=>h('li',null,t))));
function Champion(view){
 const {champion:c,runnerUp:r,score}=view,n=c.titles.length,who=ownerNameThen(view.season,c.franchiseId);
 return h('div',{class:'po-hero'},h('p',{class:'po-who'},Mark(view,c.franchiseId),view.season+' UPS champion'),h('strong',null,nameOf(view,c.franchiseId)),h('p',{class:'po-owner'},(who?who+', ':'That season’s owner: ')+(n===1?'only title':ord(c.titles.indexOf(view.season)+1)+' of '+n+' titles')),h('p',null,h('span',{class:'nb'},f1(score[0])+'–'+f1(score[1])),' over '+nameOf(view,r.franchiseId)));
}
/** The line beside the page title, in the header's own words. */
function status(view,s){
 const still=text=>({live:false,text});if(!view.current)return still('Final');
 if(view.moment==='seeds')return still((s.throughWeek?'Through Week '+s.throughWeek+' · seeds':'Seeds')+' set after Week '+(view.weeks[0]-1));
 const games=KEYS.flatMap(k=>Object.values(view.sides[k].games)),now=games.filter(g=>g.week===view.week),at=s.live?.week??s.liveWeek?.readAt;
 if(now.some(g=>g.status==='live'))return s.notUpdated?.week?still('Scores last read '+etDayClock(at)):{live:true,text:'as of '+etDayClock(at)};
 if(now.some(g=>g.status==='noScores'))return {live:false,text:'Live scores not available',again:'Try again'};
 if(view.moment==='over'){const open=[...new Set(games.filter(g=>g.official==='provisional').map(g=>g.week))];return still(open.length?'Season over · Week '+open.at(-1)+' unofficial':'Final');}
 const last=view.week-1,done=games.some(g=>g.week===last&&g.status==='final')||last<view.weeks[0],soft=games.some(g=>g.week===last&&g.status==='final'&&g.official!=='official');return still((done?'Week '+last+(soft?' unofficial · ':' final · '):'')+'Week '+view.week+' not started');
}
/** history, now: for tests and pictures; the page itself never passes them. divisions: {franchiseId: name}, for the standings if the season ended today.
 *  head: the page's own top line, which holds the season list and how fresh the scores are. */
export function Playoffs(snapshot,viewingId,{history=PLAYOFF_HISTORY,now=leagueNow()/1000,games=null,divisions=null,head=null}={}){
 const seasons=[snapshot.season,...(history?.seasons??[]).map(s=>s.season).filter(y=>y<snapshot.season).reverse()],asked=Number(viewParts()[0]),root=h('div',{class:'po'});
 let year=seasons.includes(asked)?asked:snapshot.season,side=null;
 const viewOf=y=>{const at=history?.seasons.findIndex(s=>s.season===y)??-1;return y===snapshot.season||at<0?currentView(snapshot,viewingId,now,{games,divisions}):pastView(history.seasons[at],viewingId,history.seasons[at+1]?.teams??history.teams);};
 function open(y,top=false){year=y;side=null;keepView('game-day','Playoffs',y===snapshot.season?null:String(y));draw();document.querySelector('select[data-fk="po:season"]')?.focus({preventScroll:!top});if(top)scrollTo?.(0,0);}
 function draw(){
  const view=viewOf(year),own=sideOf(view,view.me)?.key??'championship',shown=side??own;
  const pick=h('label',{class:'gd-week',for:'gd-week'},h('span',{class:'sr-only'},'Season'),h('select',{class:'field',id:'gd-week','data-fk':'po:season',on:{change:e=>open(Number(e.target.value))}},seasons.map(y=>h('option',{value:y,selected:y===year},y+' playoffs'))));
  const sides=bracketsOf(view),gaps=view.current&&view.sides?KEYS.flatMap(k=>Object.values(view.sides[k].games)).filter(g=>g.status==='noScores'):[];
  const names=k=>sides[k].list?'Outside the playoffs':SIDES[k].name;
  const part=k=>h('button',{type:'button','aria-pressed':String(k===shown),'data-fk':'po:side-'+k,on:{click:()=>{side=k;draw();root.querySelector('[data-fk="po:side-'+k+'"]')?.focus({preventScroll:true});}}},names(k));
  const fresh=status(view,snapshot),warn=(title,body)=>h('div',{class:'gd-callout is-warn',role:'status'},h('p',null,h('b',null,title),' ',body));
  if(head)head.show({own:pick,fresh});
  root.replaceChildren(...[head?null:h('div',{class:'po-top'},pick,h('p',{role:'status'},fresh.text)),
   h('div',{class:'po-band ondark'+(view.current?'':' is-past'),role:'region','aria-label':view.current?your(view.me,'Your playoffs'):'The '+view.season+' champion and '+your(view.me,'your')+' season'},view.current?null:Champion(view),h('div',{class:'po-yours'},PathBand(view))),
   !gaps.length?null:gaps.every(g=>g.week===view.week)?warn('Live scores aren’t loading.','Seeds and pairings are right. No score, lead or result is shown until the feed is back.'):warn('Scores aren’t available for some games.','Seeds and pairings are right. No score, lead or result is shown until the scores are here.'),
   MyStakes(view),view.sides?null:view.today?IfToday(view):AllPlay(view),
   sides?h('div',{class:'po-switch',role:'group','aria-label':'Bracket'},KEYS.map(part)):null,view.format?.note?Note(view.format.note):null,
   ...(sides?KEYS.map(k=>Bracket(view,k,k===shown)):[]),view.current||view.season>=2021?how():null,DraftTable(view,snapshot),
   Payouts(view),Champions(history,year,open),view.otherScore?Note('The title game’s '+f1(view.score[0])+' was checked against MFL. An older saved list has '+f1(view.otherScore)+'.'):null].filter(Boolean));
 }
 draw();
 return root;
}

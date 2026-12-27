// The playoff line on My Matchups, for every team in every playoff week: the game and what it decides, a bye and what comes next, or where the season ended.
import {your} from '../kit/own.js';
import {h} from '../../lib/dom.js';
import {isPostseason} from '../league/season_model.js';
import {sectionHref} from '../kit/kit.js';
import {Stakes} from './matchup.js';
import {currentView,pathOf,weeklyHighs} from './playoffs/model.js';
import {headline} from './playoffs/stakes.js';
import {money} from './playoffs/words.js';
/** null outside the playoffs, and until the seeds are set. */
export function PlayoffStrip(snapshot,id,games,week){
 if(!isPostseason(snapshot,week))return null;
 const link=[' ',h('a',{href:sectionHref('game-day','Playoffs')},your(id,'Your path'))],game=Stakes(snapshot,id,games,week);if(game){game.append(...link);return game;}
 const view=currentView(snapshot,id),path=view.sides?pathOf(view,id):null,step=path?.steps.find(s=>s.week===week);if(!step||step.game||step.feeds)return null;   // a week isn't offered here until its games are set
 const high=weeklyHighs(view).find(x=>x.week===week),open=high?.open?' The '+money(view.payouts.weeklyHigh.amount)+' weekly high score is still open to all 12 teams.':'';
 const words=step.bye?'A bye: seeds 1 and 2 skip Round 1. Next is a semifinal in Week '+(week+1)+'.':headline(view,path.side)+'. No bracket game this week.';
 return h('p',{class:'gd-stake'},h('strong',null,your(id,'Your playoffs')),' ',words+open,link);
}

// Under Value, as approved: what this season's auction purchases have produced, and what traded players have done since. Facts side by side, no verdict,
// no grade and no figure for points against price.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {PlayerButton,TeamMark} from '../player/parts.js';
import {Money} from '../money/money.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerName} from '../../data/player_index.js';
import {weeksText} from '../standings/as_of.js';
import {auctionOutcomes,tradeOutcomes} from '../../data/value_outcomes.js';
import {box,sub,about,noFigure} from './ui.js';
import {Listing} from './listing.js';
import {halfUpText} from '../../data/half_up.js';
const view={auctions:{sort:{key:'bid',dir:'desc'}},trades:{sort:{key:'day',dir:'desc'}}},PAGE=10;
followState('statistics:outcomes',view);
const team=id=>franchiseById(id).name,one=v=>halfUpText(v),average=f=>f?.games?one(f.ppg):null;
const mark=id=>TeamMark({franchiseId:id});
/** Where he is today, in words, seen from the team that got him. */
const today=(r,id)=>r.now===id?'Still there':r.now?h('span',null,'Now ',mark(r.now)):'Not on a UPS roster';
const did=t=>!t?noFigure():t.weeks?h('span',null,one(t.points)+' ',h('small',{class:'muted'},plural(t.starts,'start'))):h('span',{class:'muted'},'Never on the active roster');
export function Outcomes({index,snapshot,franchiseId,positions,who,open}){
 const span=weeksText(1,index.regularThrough),mine=r=>(r.to??r.franchiseId)===franchiseId,inside=r=>positions.includes(r.pos);
 const name={key:'name',label:'Player',id0:true,value:r=>r.name??'',render:r=>r.p?PlayerButton({...r.p,bye:null,injury:null},open,{pos:positions.length>1}):r.name??playerName({id:r.id})};
 const bought=auctionOutcomes(snapshot,index).filter(inside),moved=tradeOutcomes(snapshot,index),traded=moved?.filter(inside);
 const day={key:'day',label:'Date',value:r=>r.at,render:r=>snapshotDateLabel(r.day)};
 const auctions=box('What auction purchases produced',sub(index.season+' auctions · regular season · '+span),Listing({caption:'What '+index.season+' auction purchases produced, '+who+', '+span,rows:bought,place:view.auctions,mine,page:PAGE,noun:'purchases',ties:r=>r.season?.points??-1,empty:'No '+who+' were won in this season’s auctions.',columns:[name,
  {key:'team',label:'Won by',value:r=>team(r.franchiseId),render:r=>mark(r.franchiseId)},{key:'auction',label:'Auction',value:r=>r.auction,render:r=>r.auction},{key:'bid',label:'Winning bid',num:true,value:r=>r.bid,render:r=>Money({value:r.bid})},
  {key:'games',label:'G',sub:'MFL wks',num:true,edge:true,value:r=>r.season?.games??null,render:r=>String(r.season?.games??'—')},{key:'points',label:'Points',num:true,value:r=>r.season?.points??null,render:r=>r.season?.points==null?noFigure('No MFL score'):one(r.season.points)},{key:'ppg',label:'PPG',num:true,value:r=>r.season?.ppg??null,render:r=>average(r.season)??noFigure('No MFL score')},
  {key:'started',label:'Points started for that team',num:true,edge:true,value:r=>r.team?.points??null,render:r=>did(r.team)},{key:'now',label:'Today',value:r=>r.now===r.franchiseId?0:r.now?1:2,render:r=>today(r,r.franchiseId)}]}),
  about('The winning bid isn’t always the salary: a contract can be loaded into other years','Points started: only the weeks in that team’s lineup','Earlier seasons’ auctions aren’t available here'));
 const trades=box('What traded players did afterward',sub(index.season+' trades · regular season · '+span),traded?Listing({caption:'What players traded in '+index.season+' did afterward, '+who,rows:traded,place:view.trades,mine,page:PAGE,noun:'traded players',ties:r=>r.after?.ppg??-1,empty:'No '+who+' were traded this season.',columns:[name,day,
  {key:'from',label:'From',value:r=>team(r.from),render:r=>mark(r.from)},{key:'to',label:'To',value:r=>team(r.to),render:r=>mark(r.to)},
  {key:'was',label:'PPG before',num:true,edge:true,value:r=>r.before?.ppg??null,render:r=>r.before===null?h('span',{class:'muted'},'Before Week 1'):average(r.before)?h('span',null,average(r.before)+' ',h('small',{class:'muted'},plural(r.before.games,'wk'))):noFigure('No MFL score before the trade')},
  {key:'since',label:'PPG after',num:true,value:r=>r.after?.ppg??null,render:r=>r.week===null?h('span',{class:'muted'},'No weeks left'):average(r.after)?h('span',null,average(r.after)+' ',h('small',{class:'muted'},plural(r.after.games,'wk'))):noFigure('No MFL score since the trade')},
  {key:'started',label:'Points started for new team',num:true,edge:true,value:r=>r.team?.points??null,render:r=>r.week===null?noFigure('No regular-season weeks left'):did(r.team)},{key:'now',label:'Today',value:r=>r.now===r.to?0:r.now?1:2,render:r=>today(r,r.to)}]}):h('p',{class:'muted'},'Not available: the league calendar doesn’t say when the weeks start.'),
  about('After: every MFL score from the first week that starts after the trade day','Picks and salary in a trade aren’t weighed here','A trade is more than one player’s points, so nothing here says who did better'));
 return [auctions,trades];
}

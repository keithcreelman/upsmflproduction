// League › Standings › Final standings: where every team finishes, 1 to 12, and the draft order that finish sets. Built on the Playoffs tab's own facts.
// A place that is still open lists every finish the team can reach. A tie in a deciding game names nobody, because the league has no rule for it yet.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {StatePanel} from '../state/state.js';
import {TIERS} from '../../core/tier.js';
import {record} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {RANK} from '../../data/playoffs_rules.js';
import {currentView,firstRoundPlaces,sideOf,seedText} from '../game_day/playoffs/model.js';
import {DraftTable} from '../game_day/playoffs/tables.js';
import {seasonRows} from './season_model.js';
import {ord} from './history.js';
/** [{franchiseId, finishes: [1..12], state, side, seed}] with the best possible finish first; null until the seeds are set. */
export function finishRows(view){
 if(!view.sides)return null;
 return [...firstRoundPlaces(view)].map(([franchiseId,{places,state}])=>{const side=sideOf(view,franchiseId);return {franchiseId,state,side:side.key,seed:seedText(side,franchiseId),finishes:places.map(p=>RANK[p]+(side.key==='hawktuah'?6:0)).sort((a,b)=>a-b)};})
  .sort((a,b)=>a.finishes[0]-b.finishes[0]||a.finishes.at(-1)-b.finishes.at(-1)||(a.seed<b.seed?-1:1));
}
export const finishText=list=>list.length===1?ord(list[0]):list.length===2?ord(list[0])+' or '+ord(list[1]):list.at(-1)-list[0]===list.length-1?ord(list[0])+' to '+ord(list.at(-1)):list.slice(0,-1).map(ord).join(', ')+' or '+ord(list.at(-1));
const STATE={open:['projected','Still open'],provisional:['projected','Unofficial'],settled:['actual','Final'],tied:['not-verified','Tied, not decided']};
export function FinalStandings(snapshot,me,now){
 const view=currentView(snapshot,me,now),rows=finishRows(view),season=new Map(seasonRows(snapshot).map(r=>[r.franchiseId,r]));
 if(!rows)return StatePanel({kind:'empty',title:'Final places start with the playoffs',body:'They appear here once the playoff seeds are set.'});
 const done=rows.filter(r=>r.state==='settled').length,some=s=>rows.some(r=>r.state===s);
 return h('div',{class:'hs',dataset:{tier:TIERS.verified.id}},h('p',{role:'status'},done===12?'Every place is official.':done+' of 12 places are final.'),
  DataTable({caption:snapshot.season+' final standings',tableClass:'dt-text lg-finish',rows,mineKey:r=>r.franchiseId===me,columns:[{key:'finishes',label:'Finish',render:r=>h('b',null,finishText(r.finishes))},{key:'state',label:'Status',render:r=>h('span',{class:'state '+STATE[r.state][0]},STATE[r.state][1])},{key:'franchiseId',label:'Franchise',id0:true,render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})},{key:'side',label:'Bracket',render:r=>r.side==='championship'?'UPS Championship':'Hawktuah Bowl'},{key:'seed',label:'Seed'},{key:'record',label:'Regular season',num:true,render:r=>(x=>record(x.wins,x.losses,x.ties))(season.get(r.franchiseId))}]}),
  h('ul',{class:'lg-steps'},[some('open')?'An open place lists every finish the team can still reach. A lead during a game settles nothing.':null,some('provisional')?'An unofficial place can still change with scoring corrections.':null,some('tied')?'A deciding game ended level. The league has no rule for that yet, so neither team is placed ahead.':null,'The championship bracket decides 1st to 6th, and the Hawktuah Bowl decides 7th to 12th.'].filter(Boolean).map(t=>h('li',null,t))),
  DraftTable(view,snapshot));
}

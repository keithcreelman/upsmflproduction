// Where each figure comes from, what each position has, and what is held back and why.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FULL_POSITIONS,note,boxSource,archiveSource,draftSource} from './parts.js';
const OFF=['QB','RB','WR','TE'],DEF=['DL','LB','DB'];
const COVER=[['UPS points, ranks and weekly finishes',FULL_POSITIONS],['NFL box score',FULL_POSITIONS],['Share of his team’s chances',['RB','WR','TE']],['Near the goal line',OFF],['Opportunity trend',[...OFF,'PK','PN']],['Points given up by opponents',FULL_POSITIONS]];
const HELD=[['Snap counts and snap share','The source and its terms are still being checked. Defenders have no opportunity trend for the same reason.'],['Betting lines','The source is still being checked.'],
 ['Drops, broken tackles, missed tackles, pressures and coverage','They are compiled by a site whose terms are still being checked.'],['Speed, separation and time to throw','The source’s terms are still being checked.'],
 ['Net punting average','It is waiting for a check against the official figure.'],['Expected points, points above a replacement player and scoring tiers','The league hasn’t approved a method.'],['Draft prices from other sites','Only MFL’s own drafts are cleared for use so far.']];
export function Sources(book){
 if(!book)return [];
 const c=book.coverage,box=c.attributed[book.season],worst=Object.entries(c.withoutBox).sort((a,b)=>b[1]-a[1])[0];
 return [h('h2',{class:'dr-h'},'What each position has'),DataTable({caption:'Figures by position',tableClass:'st-ledger st-cover',rows:COVER.map(([name,has])=>({name,has})),columns:[{key:'name',label:'Figures',id0:true},...FULL_POSITIONS.map(p=>({key:p,label:p,render:r=>r.has.includes(p)?'Yes':h('span',{class:'muted'},'No')}))]}),
  h('h2',{class:'dr-h'},'Football stats'),h('dl',{class:'ut-glossary'},[
   ['NFL games and UPS games','An NFL game is a week with a box score for him. G counts weeks with a UPS score. The two can differ, so per-game football stats always use NFL games.'],
   ['Ranks under a figure','They compare every player at the position with a box score in those weeks. A rate needs enough attempts each week. A per-game figure needs a game in at least half the weeks. A zero is never ranked.'],
   ['Tackles','Solo tackles, tackles made with help and assists, added together. Solo tackles are also listed alone.'],
   ['Red zone','Plays from the opponent’s 20-yard line or closer. End-zone targets are throws that reached the end zone from anywhere. Two-point tries are left out.'],
   ['Past seasons','Points work for any weeks since '+book.first+'. Football stats for a past season cover its whole UPS regular season.'],
   ['Points against',box.box.toLocaleString('en-US')+' of this season’s '+Object.values(box).reduce((a,b)=>a+b,0).toLocaleString('en-US')+' scores that aren’t zero were matched to a box score for the team he faced. The rest use his listed team’s game.'],
   ['Matching players','MFL and NFL records are matched by player number, never by name. '+worst[0]+' has the most scoring players without a match: '+worst[1]+'. Their football stats stay blank.']].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
  h('h2',{class:'dr-h'},'Not shown, and why'),h('dl',{class:'ut-glossary'},HELD.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
  h('h2',{class:'dr-h'},'Sources'),note('UPS points, rosters and salaries: MFL. ',boxSource(book)),note(archiveSource(book),' ',draftSource(book))];
}

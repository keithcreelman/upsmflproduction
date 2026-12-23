// Both playoff brackets from the recorded seeds, pairings and results, plus what each placement game decides for the next Rookie Draft.
// A game that has not been played shows no winner. Draft slots are the league's rule, marked Projected until the order is recorded.
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {FranchiseCell} from '../cell/cell.js';
import {DataTable} from '../table/table.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {bothSides,bracketGames,pathOf,firstRoundHolder,picksDecided,currentWeek,isFinal,weekState,fname} from './season_model.js';
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const line=(s,key)=>s.pending?h('div',{class:'bk-row bk-tbd'},h('span',{class:'bk-seed'}),h('span',null,s.pending)):
 h('div',{class:'bk-row'+(s.result==='W'?' bk-won':'')},h('span',{class:'bk-seed'},(key==='hawktuah'?'H':'')+s.seed),Identity({franchise:franchiseById(s.franchiseId),slot:'tableCell'}),h('span',{class:'bk-name'},fname(s.franchiseId)),
  s.points==null?null:h('b',{class:'num'},s.points.toFixed(1)),s.result==='W'?h('span',{class:'sr-only'},'Won'):null);
export function BracketGame(game,viewingId,held=new Set()){
 const mine=game.slots.some(s=>s.franchiseId===viewingId),owned=!mine&&game.slots.find(s=>held.has(s.franchiseId));
 return h('div',{class:'bk-game'+(mine?' bk-mine':owned?' bk-held':'')},
  h('small',null,game.title,owned?' · '+fname(owned.franchiseId)+'’s first-round pick is yours':'',mine?h('span',{class:'sr-only'},' · your game'):null),h('div',{class:'bk-box'},game.slots.map(s=>line(s,game.side))));
}
const status=(snapshot,week)=>isFinal(snapshot,week)?'final':weekState(snapshot,week)==='on'?'in progress':week===currentWeek(snapshot)?'this week':'not set';
function Bracket(snapshot,side,viewingId,held){
 return h('section',{class:'bk-side','aria-label':side.name},h('h3',null,side.name),h('p',{class:'muted cap'},'Six teams · seeds 1 and 2 had a Round 1 bye · plays for picks '+side.picks.range),
  h('div',{class:'bk-rounds'},side.rounds.map(r=>h('div',{class:'bk-round'},h('h4',null,r.name+' · Week '+r.week+' · '+status(snapshot,r.week)),h('div',{class:'bk-games'},r.games.map(g=>BracketGame(g,viewingId,held)))))),
  h('div',{class:'bk-place'},h('h4',null,'Placement games'),h('div',{class:'bk-places'},side.placement.map(g=>h('div',null,BracketGame(g,viewingId,held),h('small',{class:'muted'},'Week '+g.week+' · '+status(snapshot,g.week)))))));
}
const outcome=(game,id)=>{const me=game.slots.find(s=>s.franchiseId===id),them=game.slots.find(s=>s!==me),who=them?.pending??(them?fname(them.franchiseId):'');
 return me.result?(me.result==='W'?'Beat ':'Lost to ')+who+' '+me.points.toFixed(1)+' to '+them.points.toFixed(1):(them?.pending?them.pending.replace(/^./,c=>c.toLowerCase()):who)+(me.points==null&&them?.points==null?'':', '+[me,them].map(s=>s.points==null?'not started':s.points.toFixed(1)).join(' to ')+' so far');};
export function YourPath(snapshot,id){
 const path=pathOf(snapshot,id);if(!path)return null;
 const first=snapshot.throughWeek+1,bye=path.seed<=2;
 return h('p',{class:'bk-path'},h('strong',null,'Your path'),h('span',null,path.side.name+', seed '+(path.side.key==='hawktuah'?'H':'')+path.seed),bye?h('span',null,'Week '+first+' · bye'):null,
  path.games.map(g=>h('span',null,'Week '+g.week+' · '+(['g3','g4'].includes(g.id)?'Semifinal':['g1','g2'].includes(g.id)?'Round 1':g.title)+' · '+outcome(g,id))));
}
/** The picks each last game decides. Range while the game is open; the rule's slot once it is final. */
export function draftStakes(snapshot){
 const year=snapshot.season+1;
 return bothSides(snapshot).flatMap(side=>['placement','third','final'].map(id=>{
  const g=bracketGames(side).find(g=>g.id===id),p=picksDecided(side,g);
  return {key:side.key+id,game:side.name+(id==='final'?' · final':' · '+g.title),week:g.week,winner:p.winner,loser:p.loser,year,
   teams:g.slots.map(s=>s.franchiseId?{id:s.franchiseId,result:s.result,holder:firstRoundHolder(snapshot,s.franchiseId)}:{pending:s.pending})};
 }));
}
export function DraftImplications(snapshot){
 const year=snapshot.season+1,rows=draftStakes(snapshot);
 return h('section',null,h('h3',null,'Draft-pick implications ',h('small',{class:'muted'},'Projected from the league’s draft-order rule. The '+year+' order is not recorded yet.')),
  DataTable({caption:year+' first-round picks decided by the brackets',tableClass:'dt-text',rows,columns:[
   {key:'game',label:'Game',id0:true},{key:'week',label:'Week',render:r=>'Week '+r.week},
   {key:'picks',label:'Picks at stake',render:r=>'Winner '+r.winner+' · loser '+r.loser},
   {key:'teams',label:'Teams, and who holds their '+year+' first-round pick',render:r=>h('ul',{class:'bk-holders'},r.teams.map(t=>h('li',null,t.pending??h('span',null,h('b',null,fname(t.id)),t.holder==null?' · holder not recorded':t.holder===t.id?' · own pick':' · held by '+fname(t.holder),t.result?' · projected '+(t.result==='W'?r.winner:r.loser):null))))},
   {key:'status',label:'Status',render:()=>h('span',{class:'state projected'},'Projected')}]}));
}
export function Brackets(snapshot,viewingId){
 const sides=bothSides(snapshot);if(!sides.length)return h('p',{class:'muted'},'Brackets appear once the seeds and pairings are recorded.');
 const held=new Set(sides.flatMap(s=>s.seeds).filter(id=>id!==viewingId&&firstRoundHolder(snapshot,id)===viewingId));
 return h('div',{class:'bk'},YourPath(snapshot,viewingId),h('div',{class:'bk-sides'},sides.map(s=>Bracket(snapshot,s,viewingId,held))),DraftImplications(snapshot),
  h('p',{class:'muted cap'},'Pairings and scores are MFL’s. A solid outline marks your games; a dashed outline marks a team whose first-round pick you hold.'));
}
export {team};

// Prepare › My picks and All picks: who earned each pick, who holds it, where it can still land and what it can cost.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Money} from '../money/money.js';
import {sectionHref} from '../kit/kit.js';
import {toggles} from '../player/browse.js';
import {Note} from '../../screens/shared.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {capRoom,NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {ROOKIE_SCHEDULE,isAmount,moneyExact,plural,rookieSalary} from '../../format/index.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {ROUND_SIX_POSITIONS,picksHeld} from './draft_model.js';
import {draftPlan,orderBoard,laterPicks} from './order_model.js';
import {pickLabel} from '../game_day/playoffs/model.js';
import {team,fname,range,fact,heading,select,spot,StackTable,teams} from './bits.js';
const LAST=ROOKIE_SCHEDULE.rounds;
export const draftDate=(snapshot,year)=>snapshot.calendar?.rows.find(r=>r.key==='rookieDraft'&&r.season===year)??null;
export const orderLine=view=>!view.sides?'The playoffs set the order for Rounds 1 to 5. The playoff teams aren’t set yet.':view.moment==='over'?'The playoffs are over. The order isn’t official until MFL lists it.':'The playoffs set the order for Rounds 1 to 5. It isn’t official until MFL lists it.';
const amounts=(a,b)=>a===b?moneyExact(a):moneyExact(a)+' to '+moneyExact(b);
export function MyPicks(snapshot,id){
 const mine=draftPlan(snapshot,id),date=draftDate(snapshot,mine.year),next=capRoom({snapshot,franchiseId:id,season:snapshot.season+1}),room=next.season===mine.year&&isAmount(next.room)?next.room:null,after=room===null?null:[room-mine.max,room-mine.min],later=laterPicks(snapshot.season);
 return [h('dl',{class:'dr-facts'},
   fact('Draft date',date?.start?whenLabel(date):'Not set',date?.basis==='rule'?'Expected by league rule. The commissioner hasn’t confirmed it.':null),
   fact('Picks you hold',String(mine.rows.length),picksHeld(mine.rows.filter(p=>p.tradeable).length)),
   fact('What they cost a season',range(mine),mine.min===mine.max?null:'Round 1 sets the difference.'),
   fact(mine.year+' cap room before rookies',room===null?'Not available':Money({value:room}),room===null?null:'Projected. '+NEXT_SEASON_LEAVES_OUT)),
  h('div',{class:'dr-two'},h('div',null,
    h('section',null,heading('Your '+mine.year+' picks'),StackTable({caption:'Your '+mine.year+' picks',rows:mine.rows,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},
     {key:'from',label:'Earned by',render:p=>h('span',{class:'dr-from'},team(p.originalFranchiseId),h('small',{class:'muted'},p.own?'your own':'yours by trade'))},
     {key:'spot',label:'Can land at',render:spot},
     {key:'range',label:'Salary a season',render:p=>range(p.range)},
     {key:'years',label:'Contract',render:p=>p.round===1?ROOKIE_SCHEDULE.years+' years, plus a 4th-year option':ROOKIE_SCHEDULE.years+' years'},
     {key:'note',label:'Can you trade it?',render:p=>p.tradeable?'Yes':'No. '+ROUND_SIX_POSITIONS.join(', ')+' only'}]}),
     Note(orderLine(mine.view))),
    h('section',null,heading('Your own picks, traded away'),mine.traded.length?StackTable({caption:'Your own '+mine.year+' picks held by other teams',rows:mine.traded,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},{key:'holder',label:'Held by',render:p=>team(p.holderFranchiseId)},{key:'spot',label:'Can land at',render:spot}]}):h('p',{class:'muted'},'None. You still hold all of your own picks.')),
    h('section',null,heading('Your '+later[0].year+' picks'),h('p',null,'You have your own pick in all '+LAST+' rounds. '+later[0].year+' picks can’t be traded until the '+mine.year+' season opens.'),
     Note('Round 1 will cost '+amounts(later[0].range.min,later[0].range.max)+' a season, Round 2 '+moneyExact(later[1].range.min)+', Rounds 3 to 5 '+moneyExact(later[2].range.min)+' each and Round 6 '+moneyExact(later[5].range.min)+'. A pick the league has taken away as a penalty isn’t shown here yet.'))),
   h('aside',{class:'dr-aside'},h('h2',null,'What your picks would cost'),h('p',{class:'dr-big'},range(mine)),h('p',null,'a season, if you use all '+mine.rows.length+'.'),
    h('dl',{class:'dr-sum'},h('div',null,h('dt',null,'Round 1'),h('dd',null,mine.top.max?range(mine.top):'No pick')),h('div',null,h('dt',null,'Rounds 2 to 6'),h('dd',null,Money({value:mine.later}))),
     after?h('div',null,h('dt',null,'Cap room left'),h('dd',{class:after[0]<0?'is-over':null},after[0]<0?'Up to '+moneyExact(-after[0])+' over':range({min:after[0],max:after[1]}))):null),
    h('p',{class:'muted'},'Players from Rounds 2 to 6 can go on the taxi squad, where their salary doesn’t count against the cap. Round 1 players can’t.'),
    h('ul',{class:'dr-links'},[['Plan your cap',sectionHref('front-office','Cap Plan')],['Look for a trade',sectionHref('market','Trade war room')],['Try a mock draft',sectionHref('rookie-draft','Mock draft')],['Rookie contract rules','#/rules-help/contracts']].map(([t,href])=>h('li',null,h('a',{class:'ulink',href},t))))))];
}
export function AllPicks(snapshot,id){
 const board=orderBoard(snapshot);let who=id,by='earned';
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'}),away=board.rows.flatMap(r=>r.cells.filter(c=>c.holder!==r.franchiseId)).length,total=board.rows.length*5;
 const cell=(row,c)=>{const own=c.holder===row.franchiseId,mark=c.holder===who;
  return h('span',{class:'dr-cell'+(mark?' is-mine':'')+(own?' is-own':'')},c.holder===null?'Not available':own?'Own':fname(c.holder),mark?h('span',{class:'sr-only'},', held by '+fname(who)):null);};
 function draw(){
  const held=board.rows.flatMap(r=>r.cells).filter(c=>c.holder===who).length;
  count.textContent=fname(who)+' '+(held===1?'holds 1 pick':'holds '+held+' picks')+' in Rounds 1 to 5, plus its own Round '+LAST+' pick.';
  if(by==='held'){
   out.replaceChildren(StackTable({caption:'What each team holds in '+board.year,mineKey:r=>r.id===who,rows:SIM_FRANCHISES.map(f=>({id:f.id,...draftPlan(snapshot,f.id)})),columns:[{key:'team',label:'Held by',id0:true,render:r=>team(r.id)},
    {key:'n',label:'Picks',num:true,render:r=>String(r.rows.length)},{key:'what',label:'Which picks',render:r=>h('ul',{class:'dr-picks'},r.rows.map(p=>h('li',null,'Round '+p.round+(p.own?'':', from '+fname(p.originalFranchiseId)))))},{key:'cost',label:'Cost a season',render:r=>range(r)}]}));
   return;}
  out.replaceChildren(StackTable({caption:'Who earned and who holds every '+board.year+' pick',tableClass:'dr-board',rows:board.rows,mineKey:r=>r.franchiseId===id,columns:[
   {key:'team',label:'Earned by',id0:true,render:r=>team(r.franchiseId)},{key:'spot',label:'Round 1 can land at',render:spot},...board.rows[0].cells.map((c,i)=>({key:'r'+c.round,label:'Round '+c.round,render:r=>cell(r,r.cells[i])})),
   {key:'last',label:'Round '+LAST,render:()=>h('span',{class:'dr-cell is-own'},'Own')}]}));
 }
 draw();
 return [heading('Every '+board.year+' pick'),h('p',{class:'dr-lede'},orderLine(board.view)),toggles('Show by',[['earned','Who earned it'],['held','Who holds it']],by,v=>{by=v;draw();}).node,h('div',{class:'fo-controls'},select('draft-board-team','Highlight',teams,who,v=>{who=v;draw();}),count),out,
  Note(away+' of '+total+' tradeable picks are held by another team. A team’s place is the same in Rounds 1 to 5. Round '+LAST+' has its own random draw, and those picks can’t be traded.'),
  Note('An extra pick after 1.12 or 3.12 is added only if the league awards one. It never moves another pick.')];
}
/** What each pick costs, by slot. */
export function Salaries(){
 const rows=[...Array.from({length:10},(_,i)=>[pickLabel(i+1),rookieSalary({round:1,pick:i+1})]),['1.11 and 1.12',rookieSalary('1.11')],['Round 2',rookieSalary('2.01')],['Rounds 3 to 5',rookieSalary('3.01')],['Round 6',rookieSalary('6.01')]];
 return h('details',{class:'player-how'},h('summary',null,'What every pick costs'),DataTable({caption:'Rookie salaries',tableClass:'dt-text',rows,columns:[{key:0,label:'Pick',id0:true},{key:1,label:'A season',num:true,render:r=>Money({value:r[1]})},{key:'t',label:plural(3,'season'),num:true,render:r=>Money({value:r[1]*ROOKIE_SCHEDULE.years})},{key:'o',label:'4th-year option',num:true,render:(r)=>/^1\./.test(r[0])?Money({value:r[1]+ROOKIE_SCHEDULE.optionRaise}):h('span',{class:'muted'},'None')}]}));
}

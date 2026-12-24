// The Rookie Draft page with league data: the picks you hold, who holds every pick, this year's results, and every recorded draft since 2012.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {Identity} from '../identity/identity.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref} from '../kit/kit.js';
import {toggles} from '../player/browse.js';
import {openPlayerProfile} from '../player/profile.js';
import {Note} from '../../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {playerIndex,contractText,searchKey} from '../../data/player_index.js';
import {capRoom,NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {ROOKIE_SCHEDULE,plural,POSITIONS,snapshotDateLabel,dateLabel,isAmount} from '../../format/index.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {tradedPicks} from '../standings/transactions_verified.js';
import {ROUND_SIX_POSITIONS,picksHeld,teamPicks,ownership,seasonLines,latestResults,slotLabel,draftPosition,madeBy,FORMER} from './draft_model.js';
import {DraftRoom} from '../../live_rooms/draft_room.js';

export const DRAFT_SECTIONS=Object.freeze(['My picks','Room','All picks','Results','History']);
const team=id=>FranchiseCell({franchise:franchiseById(id)}),fname=id=>franchiseById(id).name;
const range=r=>r.min===r.max?Money({value:r.min}):h('span',{class:'dr-range'},Money({value:r.min}),' to ',Money({value:r.max}));
const fact=(label,value,note)=>h('div',null,h('dt',null,label),h('dd',null,value),note?h('dd',{class:'muted cap'},note):null);
/** Older lists wrote names last name first. */
const spoken=name=>{const [last,first]=String(name).split(', ');return first?first+' '+last:name;};
const select=(id,label,options,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:String(v)===String(value)},t))));
const search=(id,label,change)=>h('label',{class:'fo-field',for:id},label,h('input',{id,type:'search',class:'field',on:{input:e=>change(searchKey(e.target.value))}}));
const teams=[['all','All teams'],...SIM_FRANCHISES.map(f=>[f.id,f.name])];
const pickers=[...teams,[FORMER,'Owners no longer in UPS']];
function pickedBy(p){
 if(!p.franchiseId)return h('span',{class:'muted'},'Team not matched');
 const now=p.todaysTeamId&&fname(p.todaysTeamId);
 return p.teamName===now?team(p.todaysTeamId):h('span',{class:'dr-from'},p.teamName,h('small',{class:'muted'},now?'now '+now:'owner no longer in UPS'));
}
const heading=text=>h('h2',{class:'dr-h'},text);

function MyPicks(snapshot,id){
 const mine=teamPicks(snapshot.draft,id),date=snapshot.calendar?.rows.find(r=>r.key==='rookieDraft'&&r.season===mine.year),next=capRoom({snapshot,franchiseId:id,season:snapshot.season+1}),room=next.season===mine.year&&isAmount(next.room)?next.room:null;
 return [h('dl',{class:'dr-facts'},
   fact('Draft date',date?.start?whenLabel(date):'Not set',date?.basis==='rule'?'Expected by league rule. The commissioner hasn’t confirmed it.':null),
   fact('Picks you hold',String(mine.rows.length),picksHeld(mine.rows.filter(p=>p.tradeable).length)),
   fact('Draft order','Not set yet','No pick number is shown until the commissioner sets the order.'),
   fact(mine.year+' cap room before rookies',room===null?'Not available':Money({value:room}),room===null?null:'Projected. '+NEXT_SEASON_LEAVES_OUT)),
  h('div',{class:'dr-two'},h('div',null,
    h('section',null,heading('Your '+mine.year+' picks'),DataTable({caption:'Your '+mine.year+' picks',tableClass:'dt-text dr-wide',rows:mine.rows,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},
     {key:'from',label:'Original team',render:p=>h('span',{class:'dr-from'},team(p.originalFranchiseId),p.own?null:h('small',{class:'muted'},'by trade'))},
     {key:'range',label:'Salary each year',render:p=>range(p.range)},
     {key:'years',label:'Contract',render:p=>p.round===1?ROOKIE_SCHEDULE.years+' years, plus a 4th-year option':ROOKIE_SCHEDULE.years+' years'},
     {key:'note',label:'Can you trade it?',render:p=>p.tradeable?'Yes':'No. '+ROUND_SIX_POSITIONS.join(', ')+' only'}]})),
    h('section',null,heading('Your own picks, traded away'),mine.traded.length?DataTable({caption:'Your own '+mine.year+' picks held by other teams',tableClass:'dt-text dr-wide',rows:mine.traded,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},{key:'holder',label:'Held by',render:p=>team(p.holderFranchiseId)}]}):h('p',{class:'muted'},'None. You still hold all of your own picks.'))),
   h('aside',{class:'dr-aside'},h('h2',null,'What your picks would cost'),h('p',{class:'dr-big'},range(mine)),h('p',null,'a year, if you use all '+mine.rows.length+'.'),
    h('p',{class:'muted'},'Rookie salary is set by where a pick falls, so Round 1 stays a range until the order is set. Later rounds are the same for every pick in the round.'),
    h('ul',{class:'dr-links'},h('li',null,h('a',{class:'ulink',href:sectionHref('front-office','Cap Plan')},'Plan your cap')),h('li',null,h('a',{class:'ulink',href:sectionHref('market','Trade war room')},'Look for a trade')),h('li',null,h('a',{class:'ulink',href:'#/rules-help/contracts'},'Rookie contract rules')))))];
}
function AllPicks(snapshot,id){
 const board=ownership(snapshot.draft,SIM_FRANCHISES.map(f=>f.id));let who=id;
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const cell=(row,c)=>{const own=c.holder===row.franchiseId,mark=c.holder===who;
  return h('span',{class:'dr-cell'+(mark?' is-mine':'')+(own?' is-own':'')},c.holder===null?'Not available':own?'Own':fname(c.holder),mark?h('span',{class:'sr-only'},', held by '+fname(who)):null);};
 function draw(){
  const held=board.rows.flatMap(r=>r.cells).filter(c=>c.holder===who).length;
  count.textContent=fname(who)+' '+(held===1?'holds 1 pick':'holds '+held+' picks')+' in Rounds '+board.rounds[0]+'–'+board.rounds.at(-1)+', plus its own Round '+ROOKIE_SCHEDULE.rounds+' pick.';
  out.replaceChildren(DataTable({caption:'Who holds every '+board.year+' pick',tableClass:'dt-text dr-board',rows:board.rows,mineKey:r=>r.franchiseId===id,columns:[
   {key:'team',label:'Original team',id0:true,render:r=>team(r.franchiseId)},...board.rounds.map((round,i)=>({key:'r'+round,label:'Round '+round,render:r=>cell(r,r.cells[i])})),
   {key:'last',label:'Round '+ROOKIE_SCHEDULE.rounds,render:()=>h('span',{class:'dr-cell is-own'},'Own')}]}));
 }
 draw();
 return [heading('Who holds every '+board.year+' pick'),h('div',{class:'fo-controls'},select('draft-board-team','Highlight',SIM_FRANCHISES.map(f=>[f.id,f.name]),who,v=>{who=v;draw();}),count),out,
  Note(board.away+' of '+board.total+' tradeable picks are held by another team. Round '+ROOKIE_SCHEDULE.rounds+' picks can’t be traded.')];
}
const playerCell=(p,snapshot)=>p.player?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(p.playerId,e.currentTarget,{snapshot})}},p.player.name??spoken(p.name)):spoken(p.name);
function Results(snapshot,id){
 const index=playerIndex(snapshot),traded=snapshot.transactions?tradedPicks(snapshot.transactions,snapshot.draft):[],{year,rows}=latestResults(snapshot.draft,index,traded);
 let round='1',who='all',pos='all',query='';
 const when=snapshot.transactions?.rows.filter(r=>r.kind==='draft').map(r=>r.at),out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const now=p=>!p.player?.franchiseId?h('span',{class:'muted'},'Free agent'):p.player.franchiseId===p.franchiseId?'Same team':team(p.player.franchiseId);
 function draw(){
  const list=rows.filter(p=>(round==='all'||p.round===Number(round))&&(who==='all'||p.franchiseId===who)&&(pos==='all'||p.pos===pos)&&(!query||searchKey(spoken(p.name)).includes(query)));
  count.textContent=list.length?plural(list.length,'pick'):'No picks match.';
  out.replaceChildren(...(list.length?[DataTable({caption:year+' Rookie Draft results',tableClass:'dt-text dr-wide',rows:list,mineKey:p=>p.franchiseId===id,columns:[
   {key:'label',label:'Pick',id0:true},{key:'team',label:'Selected by',render:p=>h('span',{class:'dr-from'},team(p.franchiseId),p.from?h('small',{class:'muted'},'pick from '+fname(p.from)):null)},
   {key:'player',label:'Player',render:p=>h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,playerCell(p,snapshot))},
   {key:'deal',label:'Rookie contract',render:p=>h('span',null,Money({value:p.deal.salary}),' a year, '+p.deal.years+' years')},
   {key:'option',label:'4th-year option',render:p=>p.deal.option?h('span',null,(year+p.deal.option.year-1)+': ',Money({value:p.deal.option.salary})):h('span',{class:'muted'},'Round 1 only')},
   {key:'now',label:'Held by now',render:now},{key:'contract',label:'Contract now',render:p=>p.player?.franchiseId?contractText(p.player.contract):h('span',{class:'muted'},'None')}]})]:[]));
 }
 const rounds=toggles('Round',[...Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>[String(i+1),String(i+1)]),['all','All']],round,v=>{round=v;draw();});
 const mine=rows.filter(p=>p.franchiseId===id),kept=rows.filter(p=>p.player?.franchiseId===p.franchiseId).length;
 draw();
 return [heading(year+' draft results'),h('dl',{class:'dr-facts'},fact('Picks made',rows.length+' of '+ROOKIE_SCHEDULE.rounds*ROOKIE_SCHEDULE.picksPerRound,when?.length?dateLabel(Math.min(...when)*1000):null),fact('First pick',h('span',null,playerCell(rows[0],snapshot)),fname(rows[0].franchiseId)),
   fact('Your picks',String(mine.length),mine.map(p=>p.label).join(', ')||null),fact('Still with the team that drafted them',kept+' of '+rows.length,'As of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate))),
  h('div',{class:'dr-bar'},rounds.node,h('div',{class:'fo-controls'},select('draft-result-team','Team',teams,who,v=>{who=v;if(v!=='all'&&round!=='all'){round='all';rounds.set('all');}draw();}),select('draft-result-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;draw();}),
   search('draft-result-search','Player',v=>{query=v;if(v&&round!=='all'){round='all';rounds.set('all');}draw();}))),count,out,
  Note('Rookie contract is what the pick pays by league rule. Contract now is what MFL lists today, so an extension or a claim after a release can change it.')];
}
function History(snapshot,id){
 const {history}=snapshot.draft,lines=seasonLines(history),index=playerIndex(snapshot);let year=lines[1]?.year??lines[0].year,who='all',query='';
 const out=h('div',{class:'fo-results'}),title=h('h2',{class:'dr-h',tabindex:'-1'}),count=h('p',{role:'status',class:'muted cap'});
 const everySeason=()=>who!=='all'||query;
 function draw(){
  const list=history.filter(p=>(everySeason()||p.year===year)&&madeBy(p,who)&&(!query||searchKey(spoken(p.name)).includes(query))).sort((a,b)=>b.year-a.year||a.round-b.round||a.slot-b.slot).map(p=>({...p,player:index.byId.get(p.playerId)??null}));
  title.textContent=everySeason()?'Picks that match, every season':year+' draft';count.textContent=list.length?plural(list.length,'pick'):'No picks match.';
  const shown=list.slice(0,200);if(list.length>shown.length)count.textContent+=' · first '+shown.length+' shown';
  out.replaceChildren(...(list.length?[DataTable({caption:title.textContent,tableClass:'dt-text dr-wide',rows:shown,mineKey:p=>p.todaysTeamId===id,columns:[...(everySeason()?[{key:'year',label:'Season'}]:[]),{key:'slot',label:'Pick',id0:true,render:slotLabel},
   {key:'team',label:'Selected by',render:pickedBy},{key:'player',label:'Player',render:p=>playerCell(p,snapshot)},
   {key:'pos',label:'Position',render:p=>draftPosition(p.position)?PositionChip(draftPosition(p.position)):h('span',{class:'muted'},'Not recorded')}]})]:[]));
 }
 const note=l=>[l.missing.length?'No record of pick '+l.missing.join(', '):null,l.unmatched?plural(l.unmatched,'pick')+' not matched to a team':null,l.unknown?plural(l.unknown,'position')+' not recorded':null].filter(Boolean).join(' · ');
 const open=l=>h('button',{type:'button',class:'linklike','aria-label':'Show the '+l.year+' draft',on:{click:()=>{year=l.year;who='all';query='';controls.querySelector('select').value='all';controls.querySelector('input').value='';draw();title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});}}},String(l.year));
 const controls=h('div',{class:'fo-controls'},select('draft-history-team','Picks by',pickers,who,v=>{who=v;draw();}),search('draft-history-search','Player',v=>{query=v;draw();}));
 draw();
 return [h('div',{class:'dr-history'},h('section',null,heading('Every season'),DataTable({caption:'Rookie drafts by season',tableClass:'dt-text dr-wide',rows:lines,columns:[{key:'year',label:'Season',id0:true,render:open},{key:'rounds',label:'Rounds',num:true},{key:'picks',label:'Picks',num:true},
    {key:'offense',label:'Offense',num:true},{key:'defense',label:'Defense',num:true},{key:'kicking',label:'PK and PN',num:true},{key:'first',label:'First pick',render:l=>l.first?spoken(l.first.name):'Not recorded'},{key:'note',label:'Gaps',render:l=>note(l)||h('span',{class:'muted'},'None')}]}),
    Note('Drafts through 2017 come from the league’s own workbook, later ones from MFL. Each pick shows the team name used that season. Choosing a team shows every pick its current owner made, under any name. Picks by an earlier owner of the same spot are not included.')),
   h('section',null,title,controls,count,out))];
}
const NEEDS_HISTORY=['Results','History'];
const VIEW={Room:DraftRoom,'My picks':MyPicks,'All picks':AllPicks,Results,History};
export function LeagueDraft({snapshot,franchise}){
 const section=sectionFrom(DRAFT_SECTIONS),f=franchiseById(franchise.id);
 return h('div',{class:'pg research-page dr-page'},PageHead({title:'Rookie Draft',stamp:'Picks and results as of '+snapshotDateLabel(snapshot.draft.snapshotDate),right:Identity({franchise:f,slot:'eventBroadcast',optional:true})}),
  SectionTabs({area:'rookie-draft',label:'Rookie Draft sections',sections:DRAFT_SECTIONS,active:section}),
  snapshot.draft.inventory.length?h('div',{class:'dr-view'},!snapshot.draft.history.length&&NEEDS_HISTORY.includes(section)?StatePanel({kind:'empty',title:'No draft results are recorded yet'}):VIEW[section](snapshot,franchise.id)):StatePanel({kind:'unavailable',title:'Draft picks aren’t available right now'}));
}

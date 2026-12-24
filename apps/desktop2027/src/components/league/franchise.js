// One franchise's season on one page: standing, roster and contracts, next year's picks, scoring and recent moves. Read-only.
import {weeksText} from '../standings/as_of.js';
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {CapLine} from '../kit/kit.js';
import {PlayerButton,SalaryCell,contractOf} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerIndex,ROSTER_STATUS} from '../../data/player_index.js';
import {capRoom} from '../../data/cap_room.js';
import {TIERS} from '../../core/tier.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {record,snapshotDateLabel,dateLabel,plural,amountOrUnknown} from '../../format/index.js';
import {moveTitle,moveLines,seenBy,pickLabel} from '../standings/transactions_verified.js';
import {picksHeld} from '../draft/draft_model.js';
import {placeLabel} from '../standings/standings_verified.js';
import {seasonRows,pathOf,fname,currentWeek} from './season_model.js';
export const PROFILE_VIEWS=Object.freeze(['Overview','Roster','Weekly scores','Transactions','Picks']);
const ORDER=['QB','RB','WR','TE','PK','PN','DL','LB','DB'];
const lines=rows=>h('dl',{class:'lg-facts'},rows.filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
const place=(rows,id,key)=>{const sorted=rows.slice().sort((a,b)=>b[key]-a[key]);return 1+sorted.filter(r=>r[key]>rows.find(x=>x.franchiseId===id)[key]).length;};
export function franchiseSummary(snapshot,id){
 const rows=seasonRows(snapshot),me=rows.find(r=>r.franchiseId===id),roster=playerIndex(snapshot).players.filter(p=>p.franchiseId===id),count=s=>roster.filter(p=>p.rosterStatus===s).length;
 const scores=me.weekly.map((points,i)=>({week:i+1,points})).filter(x=>x.points!=null),best=scores.reduce((a,b)=>b.points>a.points?b:a),worst=scores.reduce((a,b)=>b.points<a.points?b:a);
 return {rows,me,roster,active:count('ROSTER'),ir:count('INJURED_RESERVE'),taxi:count('TAXI_SQUAD'),ending:roster.filter(p=>p.contract?.endSeason===snapshot.season).length,best,worst,highs:me.highWeeks.filter(Boolean).length,scoring:place(rows,id,'pointsFor'),
  held:snapshot.draft.inventory.filter(p=>p.holderFranchiseId===id&&p.year===snapshot.season+1),own:snapshot.draft.inventory.filter(p=>p.originalFranchiseId===id&&p.year===snapshot.season+1),
  moves:(snapshot.transactions?.rows??[]).filter(m=>(m.franchiseId===id||m.partnerId===id)&&m.kind!=='commissioner').map(m=>seenBy(m,id))};
}
// A moved player opens his profile; money and picks are words.
function moved(snapshot,ref){
 if(ref[0]==='m')return amountOrUnknown(Number(ref.slice(1)))+' in traded salary';
 if(ref[0]!=='p')return pickLabel(ref);
 const p=playerIndex(snapshot).byId.get(ref.slice(1)),name=p?.name??snapshot.transactions.players.find(x=>x.playerId===ref.slice(1))?.name??'MFL player '+ref.slice(1);
 return p?h('button',{type:'button',class:'fr-open fr-link',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},name+(p.pos?' '+p.pos:'')):name;
}
const listed=nodes=>nodes.flatMap((n,i)=>i?[', ',n]:[n]);
function moveList(snapshot,moves){
 return h('ul',{class:'lg-moves'},moves.map(m=>h('li',null,h('span',{class:'muted'},dateLabel(m.at*1000)),h('div',null,h('b',null,moveTitle(m)),moveLines(m).map(([label,refs])=>h('small',null,label+' ',refs.length?listed(refs.map(r=>moved(snapshot,r))):'nothing recorded'))))));
}
export function FranchiseProfile(snapshot,id,view,set){
 const s=franchiseSummary(snapshot,id),{me}=s,path=pathOf(snapshot,id),year=snapshot.season+1,week=currentWeek(snapshot);
 const now=path?.games.find(g=>g.week===week),against=now&&now.slots.find(x=>x.franchiseId!==id);
 const more=(label,to)=>h('button',{type:'button',class:'ubtn sm',on:{click:()=>set({view:to},'fr-view-'+PROFILE_VIEWS.indexOf(to))}},label);
 const panel=(title,to,label,...body)=>h('section',null,h('div',{class:'lg-panel-head'},h('h3',null,title),more(label,to)),body);
 const picks=()=>h('div',null,lines([['Picks held',picksHeld(s.held.length)],['Rounds 1 to 5',s.held.length?s.held.sort((a,b)=>a.round-b.round).map(p=>h('span',{class:'lg-pick'},'Round '+p.round+(p.originalFranchiseId===id?'':' from '+fname(p.originalFranchiseId)))):'None'],
   ...s.own.sort((a,b)=>a.round-b.round).filter(p=>p.holderFranchiseId!==id).map(p=>['Own round '+p.round,'Held by '+fname(p.holderFranchiseId)])]),h('p',{class:'muted cap'},'Draft slots are set once the order is recorded.'));
 const roster=()=>Object.entries(ROSTER_STATUS).map(([k,label])=>{const list=s.roster.filter(p=>p.rosterStatus===k).sort((a,b)=>ORDER.indexOf(a.pos)-ORDER.indexOf(b.pos)||(b.contract?.currentSalary??-1)-(a.contract?.currentSalary??-1));return list.length?[h('h3',null,label+' · '+list.length),DataTable({caption:fname(id)+' '+label.toLowerCase(),tableClass:'lg-roster',rows:list,columns:[
   {key:'pos',label:'Pos.',sortable:true,render:p=>PositionChip(p.pos)},{key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,(x,opener)=>openPlayerProfile(x.id,opener))},
   {key:'salary',label:snapshot.season+' salary',num:true,sortable:true,sortValue:p=>p.contract?.currentSalary,render:p=>SalaryCell(p,false)},{key:'end',label:'Signed through',num:true,sortable:true,sortValue:p=>p.contract?.endSeason,render:p=>p.contract?.endSeason},{key:'contract',label:'Contract',render:contractOf},
   {key:'points',label:'Points',sub:weeksText(1,playerIndex(snapshot).regularThrough),num:true,sortable:true,render:p=>p.points===null?'No score':p.points.toFixed(1)}]})]:null;});
 const weekly=()=>DataTable({caption:fname(id)+' weekly scores',tableClass:'lg-season',rows:me.weekly.map((points,i)=>({week:i+1,points,rank:1+s.rows.filter(r=>r.weekly[i]>points).length,high:me.highWeeks[i]})),columns:[{key:'week',label:'Week',id0:true,sortable:true,render:r=>'Week '+r.week},{key:'points',label:'Score',num:true,sortable:true,render:r=>r.points==null?null:r.points.toFixed(1)},{key:'rank',label:'Rank that week',num:true,sortable:true},{key:'high',label:'High score',render:r=>r.high?'High score of the week':h('span',{class:'muted'},'No')}]});
 const body={
  Overview:()=>h('div',{class:'lg-two'},h('div',null,panel('Roster and contracts','Roster','Full roster',lines([['Players',plural(s.roster.length,'player')+' · '+s.active+' active, '+s.ir+' injured reserve, '+s.taxi+' taxi'],['Contracts ending after '+snapshot.season,s.ending]]),CapLine({cap:capRoom({snapshot,franchiseId:id})})),
     panel('Scoring','Weekly scores','Every week',lines([['Points scored',s.scoring+' of 12'],['Best week',s.best.points.toFixed(1)+' · Week '+s.best.week],['Lowest week',s.worst.points.toFixed(1)+' · Week '+s.worst.week],['High score of the week',s.highs?plural(s.highs,'time'):'None']]))),
    h('div',null,panel(year+' draft picks','Picks','All picks',picks()),panel('Recent transactions','Transactions','All moves',s.moves.length?moveList(snapshot,s.moves.slice(0,5)):h('p',{class:'muted'},'No moves recorded this season.')))),
  Roster:roster,'Weekly scores':weekly,Transactions:()=>s.moves.length?h('section',null,h('h3',null,plural(s.moves.length,'move')+' this season'),moveList(snapshot,s.moves)):h('p',{class:'muted'},'No moves recorded this season.'),Picks:()=>h('section',null,h('h3',null,year+' draft picks'),picks())}[view]();
 return h('section',{class:'lg-real fr',dataset:{tier:TIERS.verified.id},'aria-label':fname(id)},
  h('div',{class:'fr-head'},Identity({franchise:franchiseById(id),slot:'homeSpotlight'}),h('div',null,h('h3',{class:'fr-name'},fname(id)),h('p',{class:'muted'},[me.detail?'Division '+me.detail.division:null,placeLabel(me),me.seed?'seed '+me.seed:null].filter(Boolean).join(' · '))),
   h('div',{class:'fr-pick'},h('label',{for:'lg-verified-franchise',class:'cap muted'},'Franchise'),h('select',{class:'field',id:'lg-verified-franchise',on:{change:e=>set({id:e.target.value,view:'Overview'},'lg-verified-franchise')}},SIM_FRANCHISES.map(f=>h('option',{value:f.id,selected:f.id===id},f.name))))),
  h('div',{class:'lg-stats'},[[snapshot.season+' record',record(me.wins,me.losses,me.ties),me.detail?'Division '+record(me.detail.divisionWins,me.detail.divisionLosses,me.detail.divisionTies):null],['All-Play',record(me.allPlayWins,me.allPlayLosses,me.allPlayTies),'Rank '+me.allPlayRank+' of 12'],['Points scored',me.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}),me.perWeek.toFixed(1)+' a week'],
    ['Playoffs',me.seed?'Seed '+me.seed:'Not available',path?(against?'Week '+week+' vs '+(against.pending??fname(against.franchiseId)):path.side.name):null]].map(([k,v,sub])=>h('div',null,h('small',null,k),h('strong',null,v),sub?h('span',{class:'muted cap'},sub):null))),
  h('div',{class:'research-presets',role:'group','aria-label':'Franchise profile views'},PROFILE_VIEWS.map((v,i)=>h('button',{type:'button',class:'ubtn sm',id:'fr-view-'+i,'aria-pressed':String(v===view),on:{click:()=>set({view:v},'fr-view-'+i)}},v))),
  body,h('p',{class:'muted cap'},'From MFL as of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate)+'. Actions are in Front Office.'));
}
/** All twelve on one table; choosing one opens its profile. */
export function FranchiseList(snapshot,viewingId,onOpen){
 return h('section',{class:'lg-real',dataset:{tier:TIERS.verified.id}},h('h3',{class:'sr-only'},'All franchises'),DataTable({caption:'All franchises',rows:seasonRows(snapshot).map(r=>({...r,sum:franchiseSummary(snapshot,r.franchiseId)})),mineKey:r=>r.franchiseId===viewingId,columns:[
  {key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>h('button',{type:'button',class:'fr-open',on:{click:()=>onOpen(r.franchiseId)}},FranchiseCell({franchise:franchiseById(r.franchiseId)}))},
  {key:'order',label:'Seed',sortable:true,render:r=>r.seed},{key:'recordPct',label:'Record',num:true,sortable:true,render:r=>record(r.wins,r.losses,r.ties)},{key:'pointsFor',label:'Points scored',num:true,sortable:true,render:r=>r.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})},
  {key:'players',label:'Active · IR · taxi',num:true,sortable:true,sortValue:r=>r.sum.active,render:r=>[r.sum.active,r.sum.ir,r.sum.taxi].join(' · ')},{key:'ending',label:'Contracts ending',num:true,sortable:true,sortValue:r=>r.sum.ending,render:r=>String(r.sum.ending)},
  {key:'picks',label:(snapshot.season+1)+' picks, rounds 1 to 5',num:true,sortable:true,sortValue:r=>r.sum.held.length,render:r=>String(r.sum.held.length)},{key:'moves',label:'Moves',num:true,sortable:true,sortValue:r=>r.sum.moves.length,render:r=>String(r.sum.moves.length)}]}));
}

// Draft prices: where MFL leagues drafted each player, beside where he finished in UPS scoring. MFL's own average draft position is the only source used here.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PAGE_SIZE} from '../player/browse.js';
import {StatePanel} from '../state/state.js';
import {pastIndex,draftRows} from '../../data/statistics_model.js';
import {matchesPlayer} from '../../data/player_index.js';
import {weeksText} from '../standings/as_of.js';
import {none,note,seasonPick,positionPick,draftSource,archiveSource,playerIn,notHere} from './parts.js';
import {halfUpText} from '../../data/half_up.js';
const view={season:null,pos:'all',query:'',shown:PAGE_SIZE,sort:{key:'overall',dir:'asc'}};
followState('statistics:draft-prices',view);
export function DraftPrices({book,index,snapshot,franchiseId,redraw}){
 if(!book)return notHere('Draft prices');
 view.season??=book.season;
 const now=view.season===book.season,season=now?index:pastIndex(book,view.season,index),data=draftRows(book,view.season,season),who=playerIn(snapshot,index),host=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'});
 const words=(pos,n)=>pos+n,value={overall:r=>r.overall,name:r=>r.name,average:r=>r.average,place:r=>r.place,finish:r=>r.finish?.rank??null,gap:r=>r.gap,range:r=>r.earliest,drafts:r=>r.drafts};
 const columns=[{key:'overall',label:'Order',num:true,sortable:true},{key:'name',label:'Player',id0:true,sortable:true,render:r=>who({...r,season:view.season})},{key:'average',label:'Average pick',num:true,sortable:true,render:r=>halfUpText(r.average)},
  {key:'place',label:'Drafted',num:true,sortable:true,render:r=>r.place?words(r.pos,r.place):none('–')},{key:'finish',label:now?'Now':'Finished',sub:'by points',num:true,sortable:true,render:r=>r.finish?words(r.pos,r.finish.rank):none('No score')},
  {key:'gap',label:'Places',sub:'up or down',num:true,sortable:true,render:r=>r.gap===null?none('–'):h('span',{class:'st-change '+(r.gap>0?'up':r.gap<0?'down':'')},r.gap>0?'+'+r.gap:r.gap<0?'−'+-r.gap:'0')},
  {key:'range',label:'Earliest to latest',num:true,sortable:true,render:r=>r.earliest+' to '+r.latest},{key:'drafts',label:'Drafts',num:true,sortable:true,render:r=>r.drafts.toLocaleString('en-US')}].map(c=>({...c,sortValue:()=>0}));
 function draw(){
  const v=value[view.sort.key],sign=view.sort.dir==='desc'?-1:1;
  const list=data.rows.filter(r=>(view.pos==='all'||r.pos===view.pos)&&(!view.query||matchesPlayer({name:r.name,team:r.team,pos:r.pos,franchiseId:r.franchiseId},view.query))).sort((a,b)=>{const x=v(a),y=v(b);if(x===null||y===null)return x===y?a.overall-b.overall:x===null?1:-1;return (typeof x==='string'?x.localeCompare(y):x-y)*sign||a.overall-b.overall;}),rows=list.slice(0,view.shown);
  count.textContent=list.length?list.length.toLocaleString('en-US')+(list.length===1?' player':' players')+(list.length>rows.length?' · first '+rows.length+' shown':''):'No players match.';
  host.replaceChildren(...(rows.length?[DataTable({caption:'Average draft position, '+view.season,tableClass:'st-ledger st-draft',columns,rows,sort:view.sort,mineKey:r=>r.franchiseId===franchiseId,onSort:s=>{view.sort=s;view.shown=PAGE_SIZE;draw();host.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();}})]:[]));
  more.replaceChildren(...(list.length>rows.length?[h('button',{type:'button',class:'ubtn',on:{click:()=>{view.shown+=PAGE_SIZE;draw();}}},'Show '+Math.min(PAGE_SIZE,list.length-rows.length)+' more')]:[]));
 }
 draw();
 return [h('div',{class:'st-bar'},positionPick(view.pos,v=>{view.pos=v;view.shown=PAGE_SIZE;draw();},{all:true})),
  h('div',{class:'fo-controls st-controls'},seasonPick(book,view.season,v=>{view.season=v;view.shown=PAGE_SIZE;redraw('stats-draft-season');},{id:'stats-draft-season',seasons:Object.keys(book.adp).map(Number).sort((a,b)=>b-a)}),
   h('label',{class:'fo-field player-search',for:'stats-draft-search'},'Player',h('input',{id:'stats-draft-search',class:'field',type:'search',value:view.query,on:{input:e=>{view.query=e.target.value;view.shown=PAGE_SIZE;draw();}}}))),
  count,host,more,
  note('Average pick in '+data.drafts.toLocaleString('en-US')+' real 12-team drafts on MFL'+(data.period==='AUG1'?' since August 1':', from the whole preseason')+'. Keeper leagues are left out. Those leagues use many different scoring rules and lineups, so compare players at one position.'),
  note('Drafted is the player’s place at the position. '+(now?'Now':'Finished')+' is the UPS points rank, '+(now?weeksText(1,index.regularThrough):'regular season '+weeksText(1,season.regularThrough))+'. +5 means five places higher than drafted.'),
  note(draftSource(book),now?null:' '+archiveSource(book))];
}
/** The view that was designed and is held back, with the reason in plain words. */
export const BettingLines=()=>[StatePanel({kind:'unavailable',title:'Betting lines aren’t shown here yet',body:'Point spreads and totals are waiting for a check of where the numbers come from and whether the league may show them.'}),
 h('h2',{class:'dr-h'},'What will be here'),h('p',null,'Each NFL game that week with its spread, its total and the points that implies for each team. Until then, use Pace and Schedule for what teams have done.')];

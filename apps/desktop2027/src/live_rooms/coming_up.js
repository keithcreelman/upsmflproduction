// Who may be in the next auctions: every contract that ends with this season, and which auction the rules send him to if nothing changes. No price is guessed.
// It is a list of what may happen: a player can still be extended, tagged or cut first.
import {halfUpText} from '../data/half_up.js';
import {viewState} from '../core/view_state.js';
import {h} from '../lib/dom.js';
import {DataTable} from '../components/table/table.js';
import {FranchiseCell,PositionChip} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {StatePanel} from '../components/state/state.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {watchlist} from '../components/player/parts.js';
import {Note} from '../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../data/sim_franchises.js';
import {playerIndex,searchKey} from '../data/player_index.js';
import {POSITIONS,plural} from '../format/index.js';
import {lineupNeeds,needsText} from './money.js';
import {AUCTION_RULES} from './rules.js';
import {choice,pick} from './room_kit.js';
/** 'era' for a rookie contract, 'faa' for the rest. A rookie contract that began in the Free Agent Auction isn't settled in the rules: null. */
export const goesTo=status=>/^Rookie-FAA/.test(status)?null:/^Rookie/.test(status)?'era':'faa';
export function endingContracts(snapshot,index=playerIndex(snapshot)){
 return (snapshot.contracts?.rows??[]).filter(c=>c.endSeason===snapshot.season).map(c=>({...c,player:index.byId.get(c.playerId)??null,to:goesTo(c.contractStatus),tagged:c.contractStatus==='Tag'}));
}
/** The lineup spots a team can't fill next season with the players signed past this one. Taxi players aren't counted. null when a position isn't listed. */
export function spotsNextSeason(snapshot,team,index=playerIndex(snapshot)){
 const counts={},signed=(snapshot.contracts?.rows??[]).filter(c=>c.franchiseId===team&&c.endSeason>snapshot.season&&c.rosterStatus!=='TAXI_SQUAD').map(c=>index.byId.get(c.playerId)?.pos??null);
 if(!snapshot.contracts||signed.includes(null))return null;
 for(const p of POSITIONS)counts[p]=signed.filter(x=>x===p).length;return lineupNeeds(counts);
}
const team=id=>FranchiseCell({franchise:franchiseById(id)});
/** page: how many players to show at a time. start: the auction to show first. watched(): called when a player is starred here or unstarred. */
export function ComingUp(snapshot,teamId,{start='faa',watched=null,page:PAGE=40}={}){
 const index=playerIndex(snapshot),all=endingContracts(snapshot,index),watch=watchlist(teamId),out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const kept=viewState('coming-up',{to:start,who:'all',pos:'all',query:'',shown:PAGE,sort:{key:'salary',dir:'desc'}});let {to,who,pos,query,shown,sort}=kept.now;
 const name=c=>c.player?.name??'Name not listed',val={salary:c=>c.currentSalary,name,ppg:c=>c.player?.ppg??null};
 function draw(){
  kept.put({to,who,pos,query,shown,sort});
  const v=val[sort.key],sign=sort.dir==='desc'?-1:1,list=all.filter(c=>c.to===to&&(who==='all'||c.franchiseId===who)&&(pos==='all'||c.player?.pos===pos)&&(!query||searchKey(name(c)).includes(query))).sort((a,b)=>{const x=v(a),y=v(b);return x===y?name(a).localeCompare(name(b)):x===null?1:y===null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});
  const page=list.slice(0,shown);count.textContent=list.length?plural(list.length,'player')+(list.length>page.length?' · first '+page.length+' shown':''):'';
  out.replaceChildren(...(page.length?[DataTable({caption:'Contracts that end with '+snapshot.season,tableClass:'dt-text dr-wide',rows:page,sort,onSort:s=>{sort=s;shown=PAGE;draw();out.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();},mineKey:c=>c.franchiseId===teamId,columns:[
    {key:'star',label:h('span',{class:'sr-only'},'Watchlist'),render:c=>h('button',{type:'button',class:'research-star','aria-label':'Watchlist: '+name(c),'aria-pressed':String(watch.has(c.playerId)),on:{click:e=>{watch.toggle(c.playerId);const on=watch.has(c.playerId);e.currentTarget.textContent=on?'★':'☆';e.currentTarget.setAttribute('aria-pressed',String(on));watched?.();}}},watch.has(c.playerId)?'★':'☆')},
    {key:'name',label:'Player',id0:true,sortable:true,sortValue:()=>0,render:c=>h('span',{class:'dr-player'},c.player?.pos?PositionChip(c.player.pos):null,c.player?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(c.playerId,e.currentTarget,{snapshot})}},name(c)):name(c),c.tagged?h('small',{class:'muted'},'Tagged'):null)},
    {key:'team',label:'Team now',render:c=>team(c.franchiseId)},{key:'salary',label:snapshot.season+' salary',num:true,sortable:true,sortValue:()=>0,render:c=>Money({value:c.currentSalary})},{key:'ppg',label:'PPG',num:true,sortable:true,sortValue:()=>0,render:c=>Number.isFinite(c.player?.ppg)?halfUpText(c.player.ppg):h('span',{class:'muted'},'None')}]})]:[StatePanel({kind:'empty',title:'No players match'})]),
   ...(list.length>page.length?[h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn',on:{click:()=>{shown+=PAGE;draw();}}},'Show '+Math.min(PAGE,list.length-page.length)+' more'))]:[]));
 }
 const set=fn=>v=>{fn(v);shown=PAGE;draw();},switcher=h('div',null),Switch=()=>switcher.replaceChildren(choice('Auction','lr-to',['faa','era'].map(k=>[k,AUCTION_RULES[k].name+' ('+all.filter(c=>c.to===k).length+')']),to,v=>{to=v;shown=PAGE;Switch();draw();switcher.querySelector('[data-fk="lr-to:'+v+'"]')?.focus();},{hide:true}));
 const unsettled=all.filter(c=>c.to===null);Switch();draw();
 return h('section',{class:'lr-coming'},h('h2',{class:'dr-h'},'Who may be available'),h('p',{class:'muted'},'Contracts that end with '+snapshot.season+'. Some can still be extended or tagged first.'),switcher,
  h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'lr-coming-find'},'Player',h('input',{id:'lr-coming-find',type:'search',class:'field',value:query,on:{input:e=>set(v=>{query=searchKey(v);})(e.target.value)}})),pick('lr-coming-team','Team now',[['all','All teams'],...SIM_FRANCHISES.map(f=>[f.id,f.name])],who,set(v=>{who=v;})),pick('lr-coming-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,set(v=>{pos=v;}))),
  count,out,Note('Players nobody has under contract can be nominated in the Free Agent Auction too.'),unsettled.length?Note(unsettled.map(name).join(', ')+': the rules don’t settle which auction.'):null);
}
/** For the team table: how many lineup spots a team still can't fill next season. */
export function NextSpots(snapshot,franchiseId){const n=spotsNextSeason(snapshot,franchiseId);return n===null?h('span',{class:'muted'},'Not available'):n.total?h('span',{class:'lr-needs'},n.total+' to fill',h('small',{class:'lr-sub'},needsText(n.needs).join(' · '))):'Can field a lineup';}

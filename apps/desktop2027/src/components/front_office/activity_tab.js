// Activity & History: this team's recorded moves this season, newest first, each read from this team's side.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {StatePanel} from '../state/state.js';
import {dateLabel,timeLabel,moneyExact} from '../../format/index.js';
import {playerIndex,playerName} from '../../data/player_index.js';
import {openPlayerProfile} from '../player/profile.js';
import {seenBy,moveTitle,moveLines,pickLabel,CATEGORIES} from '../standings/transactions_verified.js';
import {field} from './parts.js';
const GROUP={freeAgentAuction:'auction',expiredRookieAuction:'auction',ir:'lists',taxi:'lists'},STEP=25;
export function ActivityTab(snapshot,team){
 const t=snapshot.transactions;
 if(!t)return [StatePanel({kind:'unavailable',title:'This season’s moves aren’t available right now'})];
 const index=playerIndex(snapshot),names=new Map(t.players.map(p=>['p'+p.playerId,p.name])),mine=t.rows.filter(r=>r.franchiseId===team.franchiseId||r.partnerId===team.franchiseId).map(r=>seenBy(r,team.franchiseId));
 let type='all',query='',shown=STEP;
 const label=ref=>ref[0]==='p'?names.get(ref)??'MFL player '+ref.slice(1):ref[0]==='m'?moneyExact(Number(ref.slice(1)))+' in traded salary':pickLabel(ref);
 const item=ref=>{const p=ref[0]==='p'?index.byId.get(ref.slice(1)):null;return h('li',null,p?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},playerName(p)):label(ref));};
 const text=new Map(mine.map(r=>[r,[moveTitle(r),...[...r.added,...r.removed].map(label)].join(' ').toLowerCase()]));
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const draw=()=>{
  const rows=mine.filter(r=>(type==='all'?r.kind!=='commissioner':(GROUP[r.kind]??r.kind)===type)&&(!query||text.get(r).includes(query)));
  count.textContent=rows.length?'Showing '+Math.min(shown,rows.length)+' of '+rows.length+' moves, newest first':'No moves match.';
  result.replaceChildren(...(rows.length?[DataTable({caption:'Your moves this season',tableClass:'dt-text fo-wide',rows:rows.slice(0,shown),columns:[
   {key:'at',label:'Date',render:r=>h('span',null,dateLabel(r.at*1000),h('small',{class:'muted gd-block'},timeLabel(r.at*1000)))},
   {key:'kind',label:'Move',id0:true,render:r=>h('span',null,moveTitle(r),r.byCommissioner&&r.kind!=='commissioner'?h('small',{class:'muted gd-block'},'Entered by the commissioner'):null)},
   {key:'what',label:'Players, picks and cap money',render:r=>h('div',{class:'fo-moves'},moveLines(r).map(([word,refs])=>h('div',null,h('span',{class:'muted'},word),refs.length?h('ul',null,refs.map(item)):' Nothing recorded')))}]}),
   shown<rows.length?Button({label:'Show '+Math.min(STEP,rows.length-shown)+' more',onClick:()=>{shown+=STEP;draw();}}):null].filter(Boolean):[]));
 };
 draw();
 return [h('div',{class:'fo-tools'},h('div',{class:'fo-tools-end is-start'},h('input',{class:'field',type:'search',id:'fo-activity-search',placeholder:'Search','aria-label':'Search your moves',on:{input:e=>{query=e.target.value.trim().toLowerCase();shown=STEP;draw();}}}),
  field('Type','fo-activity-type',CATEGORIES,'all',v=>{type=v;shown=STEP;draw();}))),count,result];
}

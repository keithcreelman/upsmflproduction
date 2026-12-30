// Auctions › Franchise research: where every franchise stands and what each has done in past Free Agent Auctions. The same page for every owner. Recorded facts
// only: no predicted bids, no suggested targets, no advice, and nothing private. A season belongs to whoever owned the team then.
import {contractSeason} from '../../data/league_season.js';
import {h} from '../../lib/dom.js';

import {Money} from '../money/money.js';
import {Label} from '../label/label.js';
import {StackTable} from '../draft/bits.js';
import {sectionHref} from '../kit/kit.js';
import {NextSpots} from '../../live_rooms/coming_up.js';
import {playerIndex} from '../../data/player_index.js';
import {AUCTION_HISTORY,OWNER_SINCE} from '../../data/auction_history.js';
import {AUCTION_RULES} from '../../live_rooms/rules.js';
import {NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {isAmount,moneyExact,snapshotDateLabel} from '../../format/index.js';
import {auctionHref} from './auction_head.js';
import {teamStanding} from './auction_model.js';
import {GROUPS,franchiseResearch,groupOf,seasonsText,shares} from './auction_past.js';
import {SectionHead,dash,fname,link,quiet,teamLink} from './auction_bits.js';
const IDS=SIM_FRANCHISES.map(f=>f.id),OPENING=moneyExact(AUCTION_RULES.faa.opening),two=(a,b)=>h('span',{class:'ar-two'},a,h('small',{class:'muted'},b)),percent=(n,all)=>all?Math.round(n/all*100)+'%':null;
const rowsOf=({snapshot,wins,replay})=>franchiseResearch({since:OWNER_SINCE,history:AUCTION_HISTORY,season:snapshot.season,wins,replay,index:playerIndex(snapshot),ids:IDS});
const first=AUCTION_HISTORY.reduce((n,s)=>Math.min(n,s.season),Infinity),since=last=>first+'–'+last;
/** Franchises whose owner came after the first season on record. */
const later=()=>IDS.filter(id=>OWNER_SINCE[id]>first).map(id=>fname(id)+' since '+OWNER_SINCE[id]).join(', ');
/** The short table on Prepare. */
export function ResearchBrief(x){
 const {snapshot,id}=x;
 return h('section',{class:'ar-block'},SectionHead('Franchise research','all twelve franchises · the same view for every owner · facts only',link('Open Franchise research →',auctionHref('Franchise research','faa'))),StackTable({caption:'Free Agent Auction history by franchise',rows:rowsOf(x),mineKey:r=>r.franchiseId===id,columns:[{key:'team',label:'Franchise',id0:true,render:r=>teamLink(r.franchiseId)},{key:'seasons',label:'Seasons',sub:'current owner',render:r=>seasonsText(r.seasons)},
   {key:'won',label:'Won',sub:'players · total',num:true,render:r=>r.won+' · '+(r.total===null?'Not available':moneyExact(r.total))},{key:'average',label:'Winning bid',sub:'average · highest',num:true,render:r=>r.average===null?dash('Not available'):h('span',null,moneyExact(Math.round(r.average))+' · '+moneyExact(r.high.amount)+' ',quiet(String(r.high.season)))},{key:'low',label:'Won at '+OPENING,num:true,render:r=>percent(r.atLow,r.won)??dash('Won nobody')}]}),
  h('p',{class:'ar-foot'},Label({family:'data',value:'actual'}),' MFL’s Free Agent Auction logs, '+since(snapshot.season)+'. Seasons follow the current owner ('+later()+'). The full page adds rosters, contracts ending, spending by position, nominations and '+snapshot.season+' acquisitions. No predicted bids, no suggested targets, nothing private.'));
}
/** Each team's roster and next season's contracts, from the same contract list the Front Office uses. */
export function standingRows(snapshot,index=playerIndex(snapshot)){
 const now=contractSeason(snapshot);
 return IDS.map(id=>{
  const rows=(snapshot.contracts?.rows??[]).filter(c=>c.franchiseId===id),on=s=>rows.filter(c=>c.rosterStatus===s).length,signed=rows.filter(c=>c.endSeason>snapshot.season&&c.rosterStatus!=='TAXI_SQUAD'),ends=rows.filter(c=>c.endSeason===now),by=GROUPS.map((_,i)=>signed.filter(c=>groupOf(index.byId.get(c.playerId)?.pos)===i).length),s=teamStanding(snapshot,id);
  return {franchiseId:id,since:OWNER_SINCE[id],active:on('ROSTER'),ir:on('INJURED_RESERVE'),taxi:on('TAXI_SQUAD'),salaries:s.now.active,room:s.next.missing.length||!isAmount(s.next.beforePenalties??s.next.active)?null:s.next.beforePenalties??s.next.limit-s.next.active-s.next.ir,roomNow:s.now.missing.length||!isAmount(s.now.room)?null:s.now.room,by,ending:ends.length,endingMoney:ends.every(c=>isAmount(c.currentSalary))?ends.reduce((n,c)=>n+c.currentSalary,0):null};
 });
}
const Room=v=>v===null?quiet('Not available'):v<0?h('span',{class:'au-over'},'Over by ',Money({value:-v})):Money({value:v});
export function FranchiseResearch(x){
 const {snapshot,id}=x,signedFor=contractSeason(snapshot),next=snapshot.season+1,known=!!snapshot.contracts,index=playerIndex(snapshot),num=(key,label,sub,render,sortValue)=>({key,label,sub,num:true,sortable:true,sortValue,render}),mix=(list,all)=>list.length?h('span',{class:'ar-mix'},list.map(([k,p])=>h('span',null,h('b',null,k),' '+p+'%'))):dash(all),team={key:'team',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>teamLink(r.franchiseId)};
 const past=rowsOf(x),brief=w=>(w.name??'Name not listed')+' '+(w.pos??'')+' '+moneyExact(w.amount)+(w.player&&isPoints(w.player.points)?' · '+w.player.points.toFixed(0)+' pts':'');
 return [h('section',{class:'ar-block'},SectionHead('Where every franchise stands','rosters on '+snapshotDateLabel(snapshot.contracts?.snapshotDate??snapshot.snapshotDate)+' · '+next+' contracts'),known?StackTable({caption:'Where every franchise stands',tableClass:'ar-stand',rows:standingRows(snapshot,index),mineKey:r=>r.franchiseId===id,columns:[team,{key:'since',label:'Owner since',num:true,sortable:true},num('active','Active','+ IR · taxi',r=>two(r.active,'+'+r.ir+' · '+r.taxi),r=>r.active),num('salaries','Active salaries',signedFor+', before adjustments',r=>r.salaries===null?quiet('Not available'):Money({value:r.salaries}),r=>r.salaries),
    num('room',next+' cap room','before penalties',r=>two(Room(r.room),h('span',null,signedFor+' now: ',Room(r.roomNow))),r=>r.room),...GROUPS.map((g,i)=>num('g'+i,g,null,r=>String(r.by[i]),r=>r.by[i])),{key:'spots',label:'Open spots',sub:'lineup for '+next,render:r=>NextSpots(snapshot,r.franchiseId)},num('ending','Contracts ending','after '+signedFor,r=>r.ending+(r.endingMoney===null?'':' · '+moneyExact(r.endingMoney)),r=>r.ending)]}):h('p',{class:'muted'},'Contracts aren’t available right now.'),
   h('p',{class:'ar-foot'},'QB to IDP: players under contract for '+next+', active and injured reserve. Room is this season’s cap limit less contracts signed for '+next+'. It leaves out '+next+' penalties, because each owner sees only their own, so the twelve can be compared. '+NEXT_SEASON_LEAVES_OUT)),
  h('section',{class:'ar-block'},SectionHead('Free Agent Auction history','the current owner’s seasons only · '+since(snapshot.season),Label({family:'data',value:'actual'})),StackTable({caption:'Free Agent Auction history',tableClass:'ar-past',rows:past,mineKey:r=>r.franchiseId===id,columns:[team,{key:'seasons',label:'Seasons',render:r=>seasonsText(r.seasons)},num('won','Won','players · total',r=>two(r.won,r.total===null?'Not available':moneyExact(r.total)),r=>r.won),num('average','Winning bid','average · highest',r=>r.average===null?dash('Not available'):two(moneyExact(Math.round(r.average)),moneyExact(r.high.amount)+' in '+r.high.season),r=>r.average),
    num('low','Won at '+OPENING,'share',r=>percent(r.atLow,r.won)??dash('Won nobody'),r=>r.won?r.atLow/r.won:null),{key:'spend',label:'Spending by position',sub:'share of dollars',render:r=>two(mix(shares(r.spend,3,r.unlisted),'Won nobody'),r.unlisted&&r.total?percent(r.unlisted,r.total)+' position not in MFL’s list':'')},{key:'noms',label:'Nominations',sub:'most-nominated positions',render:r=>r.noms===null?quiet('Not available'):mix(shares(r.noms,2,r.nomsUnlisted),'None')},
    {key:'now',label:snapshot.season+' acquisitions',sub:'later '+snapshot.season+' points, through Week '+index.through,render:r=>r.now.won?two(r.now.won+' for '+(r.now.total===null?'Not available':moneyExact(r.now.total))+' · '+Math.round(r.now.points).toLocaleString('en-US')+' pts'+(r.now.unscored?' ('+r.now.unscored+' not listed)':''),r.now.top.map(brief).join(' · ')):quiet('Won nobody')}]}),
   h('p',{class:'ar-foot'},'Seasons follow the current owner, not the franchise number: '+later()+' show only their own seasons; earlier ones belong to the previous owners, in ',link('League › History',sectionHref('league','History')),'. Points are what those players scored in '+snapshot.season+', wherever they played.')),
  h('div',{class:'ar-three'},[['Same figures as their homes','Rosters: League › Franchises. Cap room and contracts ending: Front Office. Auction totals: Auctions › History.'],['What this never does','No predicted bids for other franchises, no suggested targets and no advice on using another owner’s habits. Nothing private appears: no watchlists, targets, plans or maximums.'],['Every owner, the same view','Every owner sees exactly this page; the commissioner’s copy is no different.']].map(([t,p])=>h('section',null,h('h2',null,t),h('p',{class:'ar-foot'},p))))];
}
const isPoints=v=>Number.isFinite(v);

// The Auctions page with league data: which auction and which page the address names, and the head they share. Each page is in its own file.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {sectionFrom,keepView} from '../kit/kit.js';
import {playerIndex} from '../../data/player_index.js';
import {ROOMS_REPLAY} from '../../data/live_rooms_replay.js';
import {todayOr} from '../../data/today.js';
import {AuctionRoom} from '../../live_rooms/auction_room.js';
import {AuctionHead,EVENTS,auctionHref,eventSlug,eventInAddress,momentInAddress} from './auction_head.js';
import {AUCTIONS,auctionWins} from './auction_model.js';
import {Prepare,MyTargets} from './auction_prepare.js';
import {FranchiseResearch} from './auction_research.js';
import {MyResults,LeagueResults,Summary,ResultTabs,RESULTS} from './auction_results.js';
import {History} from './auction_history_page.js';

/** Every address on the Auctions page. Prepare and Results are each one tab with pages of their own, and every page has its own address. */
export const AUCTION_SECTIONS=Object.freeze(['Prepare','My targets','Franchise research','Room','My results','League results','Auction summary','History']);
// Which auction the pages show, kept while moving between them.
let event=null,redraw=()=>{};
const empty=()=>StatePanel({kind:'empty',title:'No wins are recorded for this auction'});
const PREPARE=['Prepare','My targets','Franchise research'],PLAN={Prepare,'My targets':MyTargets,'Franchise research':FranchiseResearch};
/** On the two pages behind Prepare: the way between them and back to the dates. */
const PreparePills=(section,event)=>h('div',{class:'ar-prepnav'},h('nav',{class:'ar-pills','aria-label':'Prepare'},PREPARE.map((s,i)=>h('a',{class:'ubtn sm',href:auctionHref(s,event),'aria-current':s===section?'page':null,'data-fk':'prep:'+i},i?s:'Calendar'))),section===PREPARE[2]?h('span',{class:'ar-note'},'The same view for every owner · facts only'):null);
const VIEW={'My results':MyResults,'League results':LeagueResults,'Auction summary':Summary};
/** The section in the address. "results" is where the Results tab is spelled out in full. */
const here=()=>/^#\/auctions\/results\b/i.test(location.hash)?RESULTS[0]:sectionFrom(AUCTION_SECTIONS);
/** The auction that is open today, and the one that opens next, by the league calendar. */
export function eventsNow(snapshot){
 const today=todayOr(snapshot.snapshotDate),rows=EVENTS.flatMap(e=>(snapshot.calendar?.rows??[]).filter(r=>r.key===e.key&&r.start).map(r=>({...e,start:r.start,end:r.end})));
 return {running:rows.find(r=>r.start<=today&&r.end&&r.end>=today)??null,next:rows.filter(r=>r.start>today).sort((a,b)=>a.start.localeCompare(b.start))[0]??null};
}
export function LeagueAuctions({snapshot,franchise}){
 const section=here(),tab=RESULTS.includes(section)?'Results':PREPARE.includes(section)?PREPARE[0]:section,index=playerIndex(snapshot),panel=h('div',{class:'dr-view ar-panel'}),top=h('div',null),now=eventsNow(snapshot);
 // What an address that names no auction opens. The address is left as it was given while it still says what is on screen.
 const plain=(section==='History'?now.next?.id:null)??'faa',named=eventInAddress();let moment=momentInAddress();event=named??event??plain;
 let write=event!==(named??plain)||moment!==null;
 redraw=()=>{
  const kept=top.contains(document.activeElement)?document.activeElement.dataset.fk:null,season=tab==='Prepare'||tab==='History'?snapshot.season+1:snapshot.season;
  if(write)keepView('auctions',section,eventSlug(event));
  const head=AuctionHead({snapshot,tab,event,season,choose:id=>{event=id;write=true;redraw();}});top.replaceChildren(head.node);
  if(kept)top.querySelector('[data-fk="'+kept+'"]')?.focus({preventScroll:true});
  const wins=k=>auctionWins(snapshot.transactions,index,k),both={faa:wins(AUCTIONS[0].kind),era:wins(AUCTIONS[1].kind)};
  if(section==='Room'){const at=moment;moment=null;return panel.replaceChildren(...AuctionRoom(snapshot,franchise.id,{event,head,moment:at}));}
  if(section==='History'){if(!now.running)head.say('Off-season · no auction is running','off');return panel.replaceChildren(...History({snapshot,wins:both,replay:ROOMS_REPLAY,...now}));}
  if(tab==='Prepare')return panel.replaceChildren(...(section===tab?[]:[PreparePills(section,event)]),...PLAN[section]({snapshot,id:franchise.id,event,wins:section===PREPARE[2]?both.faa:both,replay:ROOMS_REPLAY}));
  panel.replaceChildren(ResultTabs(section,event,franchise.id),...(both[event].length?VIEW[section]({snapshot,id:franchise.id,event,wins:both[event],both,replay:ROOMS_REPLAY}):[empty()]));
 };
 redraw();
 return h('div',{class:'pg research-page dr-page au-league ar-page'},top,panel);
}

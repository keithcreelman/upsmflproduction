// Auctions › History: every season this site has a log for, and what is next. Open all year. A season it has no log for says so and is never called "none".
import {h} from '../../lib/dom.js';
import {Money} from '../money/money.js';
import {Label} from '../label/label.js';
import {StatePanel} from '../state/state.js';
import {StackTable,select} from '../draft/bits.js';
import {EVENTS,auctionHref,eventState} from './auction_head.js';
import {SectionHead,dash,kv,link,pill,quiet} from './auction_bits.js';
import {seasonRows} from './auction_past.js';
import {AUCTION_HISTORY} from '../../data/auction_history.js';
import {AUCTION_RULES} from '../../live_rooms/rules.js';
import {moneyExact} from '../../format/index.js';
const OPENING=moneyExact(AUCTION_RULES.era.opening);
let show='both',season='all';
const high=x=>x?.top?h('span',null,x.top[0]+' · ',moneyExact(x.top[1])):null,NONE='none in May';
/** running: the auction that is open now, or null. next: the one that opens next, or null. */
export function History({snapshot,wins,replay,running,next}){
 const rows=seasonRows({history:AUCTION_HISTORY,season:snapshot.season,wins,replay}),out=h('div',null),pills=h('div',{class:'ar-pills',role:'group','aria-label':'Auction'}),first=rows.at(-1).season,span=first+'–'+rows[0].season;
 const num=(key,label,of)=>({key,label,num:true,render:of}),faa=f=>r=>r.faa?f(r.faa):dash('Not held'),era=f=>r=>r.era?f(r.era):quiet(NONE),count=v=>v===null||v===undefined?quiet('Not available'):String(v);
 function draw(){
  const both=show==='both',list=rows.filter(r=>season==='all'||r.season===Number(season)),name=(short,rest)=>both?short+' '+rest:rest[0].toUpperCase()+rest.slice(1);
  pills.replaceChildren(...[['both','Both auctions'],['faa',EVENTS[0].name],['era',EVENTS[1].name]].map(([k,t])=>pill('hist:'+k,t,show===k,()=>{show=k;draw();pills.querySelector('[data-fk="hist:'+k+'"]').focus();})));
  out.replaceChildren(StackTable({caption:'Auctions by season',rows:list,columns:[{key:'season',label:'Season',id0:true,render:r=>h('b',null,String(r.season))},
   ...(show==='era'?[]:[num('n',name('FAA','nominations'),faa(x=>count(x.nominations))),num('w',name('FAA','players won'),faa(x=>count(x.won))),num('t',name('FAA','winning bids'),faa(x=>Money({value:x.total}))),{key:'h',label:both?'Highest FAA bid':'Highest winning bid',render:faa(high)},...(both?[]:[num('low','Won at '+OPENING,faa(x=>x.atLow+' of '+x.won))])]),
   ...(show==='faa'?[]:[...(both?[]:[num('en','Nominations',era(x=>count(x.nominations)))]),num('ew',name('ERA','players won'),era(x=>count(x.won))),num('et',name('ERA','winning bids'),r=>r.era?Money({value:r.era.total}):dash('No auction in May')),...(both?[]:[{key:'eh',label:'Highest winning bid',render:r=>r.era?high(r.era):dash('No auction in May')}])])]}),
   season==='all'?h('p',{class:'ar-gap'},h('b',null,'2012–'+(first-1)),' Not available in this view. This doesn’t mean there were no auctions.'):null);
 }
 draw();
 const state=EVENTS.map(e=>[(snapshot.season+1)+' '+e.name,eventState(snapshot,e,snapshot.season+1).text.replace('date not set','Not yet set')]);
 return [h('div',{class:'ar-split'},h('section',null,SectionHead('Auction history','winning bids from MFL’s own logs, '+span),h('div',{class:'ar-tools'},pills,h('span',{class:'ar-grow'}),select('auction-seasons','Seasons',[['all',span],...rows.map(r=>[r.season,r.season])],season,v=>{season=v;draw();})),out,
   h('p',{class:'ar-foot'},Label({family:'data',value:'actual'}),' ERA rows are the auctions held in May. Before 2025 the opening bid was the prior salary plus '+OPENING+', so prices aren’t comparable. 2021 also had ten player auctions on June 1, not counted above. A franchise’s own seasons are under ',link('Franchise research',auctionHref('Prepare','faa','franchise-research')),'.')),
  h('aside',{class:'ar-side'},h('section',null,SectionHead('Room'),running?StatePanel({kind:'empty',title:'The '+running.name+' is open',body:h('span',null,link('Open the room →',auctionHref('Room',running.id)))}):StatePanel({kind:'empty',title:'No auction is running',body:(next?'The '+next.name+' is next. ':'')+'History stays open all year.'})),
   h('section',null,SectionHead('Prepare'),kv([...state,['Dates and how firm each one is',h('span',null,link('Prepare › Calendar →',auctionHref('Prepare',next?.id??'faa')))]])),
   h('section',null,SectionHead('Results'),kv(EVENTS.map(e=>[snapshot.season+' '+e.name,h('span',{class:'ar-links'},link('League results',auctionHref('League results',e.id)),link('Summary',auctionHref('Auction summary',e.id)))])))))];
}

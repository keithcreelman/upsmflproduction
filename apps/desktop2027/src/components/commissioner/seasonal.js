// Draft day and auction tools for the commissioner. They run on the saved 2026 draft and auctions, through the same engines and the same request words as the
// live rooms (src/live_rooms): checking, sending, confirmed, not confirmed, refused. Practice only: nothing goes to MFL.
// The auction list is what MFL's own board shows everyone. A losing bid, a maximum, a bid count or a team's room after bids is never drawn.
import {h} from '../../lib/dom.js';
import {Money} from '../money/money.js';
import {StackTable,team} from '../draft/bits.js';
import {sectionHref,keepView} from '../kit/kit.js';
import {auctionHref,eventInAddress,momentInAddress,eventSlug,eventOf as auctionNamed} from '../auction/auction_head.js';
import {ROOMS_REPLAY} from '../../data/live_rooms_replay.js';
import {weekdayDateLabel,moneyExact,plural} from '../../format/index.js';
import {etDay} from '../../live/when.js';
import {names,auctionEvent,recordsUntil} from '../../live_rooms/replay.js';
import {readDraft,eligible,contractFor,slotName} from '../../live_rooms/draft_engine.js';
import {readAuction,boardFor,nominationsIn} from '../../live_rooms/auction_engine.js';
import {nominationWindow,windowKey,AUCTION_RULES} from '../../live_rooms/rules.js';
import {createDesk,WORDS} from '../../live_rooms/requests.js';
import {ANSWERS} from '../../live_rooms/practice.js';
import {finalStep,requestId,choice,pick,when,spanText,dayJumps} from '../../live_rooms/room_kit.js';
import {isCommissioner,forgetWith,windowFor} from './access.js';
import {TEAMS,nameOf} from './model.js';
import {SAVED_DATES,leagueDates} from '../../data/league_dates_2027.js';
import {H,mark,lastStep} from './parts.js';
import {AUCTION_PARTS} from './more.js';
const D=ROOMS_REPLAY?.draft??null,WHO=ROOMS_REPLAY?names(ROOMS_REPLAY):new Map(),who=id=>WHO.get(id)?.name??'MFL player '+id,pos=id=>WHO.get(id)?.pos??null;
/** The practice draft: the first `made` picks of 2026 as MFL had them, with the commissioner's own changes on top. It starts over with the sign-in. */
const fresh=()=>({tool:'draft',made:0,picks:[],answer:'normal',says:'',six:null,moved:new Map(),event:'faa',at:null,waiting:null,read:null,from:null});
let p=fresh();forgetWith(()=>{p=fresh();});
/** As MFL has it now. picks: something else to read instead, for the board as it was last confirmed. */
const draftNow=(picks=p.picks)=>readDraft({order:D.order.map(([r,n,f])=>[r,n,p.moved.get(slotName(r,n))??f]),picks});
/** The draft as it stood after n picks, with MFL's own trades up to then folded into who holds each pick. */
export function draftAfter(d,n){
 const picks=d.picks.slice(0,n),whole=readDraft({order:d.order,picks,trades:d.trades.filter(t=>t[0]<=(d.picks[n]?.[4]??Infinity))}),moved=new Map(whole.slots.filter(s=>s.holder!==s.original).map(s=>[s.label,s.holder]));
 return {picks,moved};
}
/** Why the player can't be entered for the pick on the clock, or null. */
export function whyNotEnter(draft,label,playerId,d=D,position=pos){
 const slot=draft.current;if(!slot||slot.label!==label)return 'That pick has already been made.';if(!playerId)return 'Choose a player.';
 const s=eligible(slot,{pos:position(playerId),takenBy:draft.taken.get(playerId)??null,held:d.onRosters.includes(playerId)});return s.ok?null:s.why;
}
const makeDesk=()=>{const silent=new Set();return createDesk({check:r=>{const why=!isCommissioner()?'You’re not signed in as the commissioner.':r.undo?(p.picks.at(-1)&&slotName(p.picks.at(-1)[0],p.picks.at(-1)[1])===r.target?null:'Only the last pick can be undone.'):whyNotEnter(draftNow(),r.target,r.player);return why?{ok:false,why}:{ok:true};},
 send:r=>{if(p.answer==='refused')return {refused:true,why:'MFL didn’t accept it.'};if(p.answer!=='normal')silent.add(r.id);if(p.answer!=='lost'){r.placed=true;if(r.undo)p.picks=p.picks.slice(0,-1);else{const s=draftNow().current,before=p.picks.at(-1);p.picks=[...p.picks,[s.round,s.pick,s.holder,r.player,before?before[4]+1:1,true]];}}return {ok:true};},
 readBack:r=>silent.delete(r.id)?{state:'unknown'}:{state:r.placed?'made':'not_made'}});};
let desk=makeDesk();forgetWith(()=>{desk=makeDesk();});
const start=n=>{const a=draftAfter(D,n);p={...p,made:n,picks:a.picks,moved:a.moved,waiting:null,says:''};desk=makeDesk();};

/** #/commissioner/seasonal-events/<auction>/<milliseconds> opens that auction at that moment, and remembers it as the place to go back to. */
function arrive(){
 if(location.hash===p.read)return;p.read=location.hash;const event=eventInAddress(location.hash);if(!event){p.from=null;return;}
 const rows=ROOMS_REPLAY.events[event].rows,opens=eventOf(event).opensAt,ms=momentInAddress(location.hash),at=ms!==null&&ms>=opens&&ms<=rows.at(-1)[0]*1000+60000?ms:null;p={...p,tool:'auction',event,at,from:{event,at}};
}
/** The address follows the auction and the moment, so a reload or a shared link shows the same thing. */
const follow=()=>{keepView('commissioner','Seasonal events',eventSlug(p.event),p.at);p.read=location.hash;};
export function Seasonal(s,items,redraw){
 if(D)arrive();
 const dates=leagueDates(s.season+1===Number(SAVED_DATES.season)?SAVED_DATES:null,s.calendar?.rows??[],s.season+1),date=id=>{const d=dates.find(x=>x.id===id);return d?.day?weekdayDateLabel(d.day)+(d.time?', '+d.time:''):'Not set';};
 const head=[H('Event calendar','cm-events'),h('dl',{class:'ukv'},[['Rookie Draft','ups_rookie_draft'],['Expired Rookie Auction','ups_expired_rookie_auction_start'],['Free Agent Auction','ups_fa_auction_start']].flatMap(([k,id])=>[h('dt',null,k),h('dd',null,date(id))]))];
 if(!D)return [...head,h('p',{class:'muted'},'No draft or auction is running.')];
 return [...head,h('div',{class:'cm-consoles'},Live(s.season+1,date('ups_rookie_draft')),Rehearsal()),
  H('Auctions workspace','cm-auctions','Free Agent Auction and Expired Rookie Auction'),h('ul',{role:'list',class:'cm-parts'},AUCTION_PARTS.map(([name,where])=>h('li',null,h('b',null,name),h('small',null,where)))),h('p',{class:'muted cap'},'Auction maximums and waiting bids never appear here, in reports or in anything you save.'),
  h('div',{class:'cm-practice',id:'cm-practice'},h('p',null,h('b',{class:'lr-badge'},'Practice on 2026'),' The saved 2026 draft and auctions. Nothing goes to MFL.'),
  choice('Tool','cm-tool',[['draft','Rookie Draft'],['six','Round 6 drawing'],['auction','Auctions']],p.tool,v=>{p.tool=v;if(v==='auction')follow();else{keepView('commissioner','Seasonal events');p.read=location.hash;}redraw();},{hide:true}),p.tool==='draft'?Draft(redraw):p.tool==='six'?Six(redraw):Auctions(redraw))];
}
/** Board f16: the league's own draft and a rehearsal can't be mistaken for each other. The live one opens only on draft day, and not from this version. */
const Live=(season,when)=>h('section',{class:'cm-console is-live','aria-labelledby':'cm-draft'},h('div',{class:'cm-console-h'},h('span',{class:'cm-live'},'Live'),h('h2',{id:'cm-draft'},'Rookie Draft console'),h('span',null,season+' · '+(when==='Not set'?'date not set':when))),
 h('div',null,h('p',null,'For the league’s own draft. The owner says the pick, you enter it, MFL confirms it and the draft moves on.'),h('dl',{class:'ukv'},[['Owner approval','Not needed for a pick said out loud'],['Shown with the pick','Entered by the commissioner, and for which team'],['Rookie contract','Applied after the pick. A problem never reverses the pick'],['Draft clock','Proposed. It waits for a league vote and isn’t enforced']].flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)])),
  h('button',{type:'button',class:'ubtn',disabled:true},'Open the live console'),' ',h('span',{class:'muted cap'},'Off in this version. It’s for draft day.')));
const Rehearsal=()=>h('section',{class:'cm-console is-rehearsal','aria-labelledby':'cm-rehearsal'},h('div',{class:'cm-console-h'},h('span',{class:'cm-reh'},'Rehearsal'),h('h2',{id:'cm-rehearsal'},'Practice copy'),h('span',null,'Nothing here reaches MFL, Discord or the league')),
 h('div',null,h('p',null,'The 2026 draft and auctions, saved. The same screens and checks, with no way to send anything.'),h('h3',null,'What you can try'),h('ul',null,['Picks by an owner and by the commissioner','Traded picks and who can be picked in Round 6','The same pick sent twice','MFL not answering, or refusing','Undoing the last pick'].map(x=>h('li',null,x))),h('p',{class:'muted cap'},'Not here yet: rookie contracts that fail, the Draft Night broadcast, and the proposed clock and queue picks.'),
  h('button',{type:'button',class:'ubtn','data-fk':'cm-start-rehearsal',on:{click:()=>{const el=document.getElementById('cm-practice');el.tabIndex=-1;el.scrollIntoView();el.focus({preventScroll:true});}}},'Start a rehearsal')));
function Draft(redraw){
 if(!p.picks.length&&!p.made)start(0);
 const waiting=p.waiting?desk.get(p.waiting):null,stuck=waiting?.step==='not_confirmed',d=draftNow(stuck?p.before:p.picks),c=d.current,last=d.last;   // until it's confirmed the board stays as it was
 const free=c?D.prospects.filter(id=>!whyNotEnter(d,c.label,id)&&WHO.get(id)?.name).sort((a,b)=>who(a).localeCompare(who(b))):[],chosen=h('select',{id:'cm-prospect',class:'field','data-no-record':''},h('option',{value:''},'Choose a player'),free.map(id=>h('option',{value:id},who(id)+', '+pos(id))));
 const send=request=>async()=>{if(!isCommissioner())return {step:'refused',why:'You’re not signed in as the commissioner.'};const id=requestId();p.before=p.picks;const r=await desk.submit({id,kind:'pick',...request});if(r.step==='not_confirmed')p.waiting=id;return r;},done=text=>r=>{p.says=r.step==='confirmed'?text:WORDS[r.step]+(r.why?': '+r.why:'.');redraw();};
 return h('div',null,h('div',{class:'filters'},pick('cm-round','Start at',[...new Set(D.order.map(o=>o[0]))].map(r=>[D.picks.findIndex(x=>x[0]===r),'Round '+r]),p.made,v=>{start(Number(v));redraw();}),pick('cm-answer','What MFL does',ANSWERS,p.answer,v=>{p.answer=v;redraw();})),
  h('p',{role:'status'},p.says),
  stuck?h('div',{class:'cm-blind'},h('b',null,'Pick '+waiting.target+': not confirmed'),h('p',null,'Look at MFL before you do anything else. It isn’t sent again.'),h('button',{type:'button',class:'ubtn','data-fk':'cm-again',on:{click:async()=>{const r=await desk.recheck(p.waiting);if(!isCommissioner())return;if(r.step!=='not_confirmed')p.waiting=null;p.says='Pick '+r.target+': '+(r.step==='confirmed'?'confirmed. MFL has it.':r.why);redraw();}}},'Check MFL again')):null,
  c?[h('div',{class:'cm-clock'},h('span',null,'On the clock'),h('strong',null,c.label),team(c.holder),h('span',{class:'muted'},contractLine(c))),
   h('div',{class:'filters'},h('label',{class:'fo-field',for:'cm-prospect'},'Player',chosen),h('button',{type:'button',class:'ubtn pri','data-fk':'cm-enter',disabled:stuck||null,on:{click:e=>{const id=chosen.value,why=whyNotEnter(draftNow(),c.label,id);if(why){p.says=why;return redraw();}
    windowFor(()=>finalStep({title:'Enter pick '+c.label,confirm:'Enter the pick',opener:e.currentTarget,lines:[who(id)+', '+pos(id),'For '+nameOf(c.holder),contractLine(c),'It will show as entered by the commissioner.'],practice:send({team:c.holder,target:c.label,player:id}),after:done('Pick '+c.label+' is in: '+who(id)+' to '+nameOf(c.holder)+'.')}));}}},'Enter the pick'),
    last?h('button',{type:'button',class:'ubtn','data-fk':'cm-undo-pick',disabled:stuck||null,on:{click:e=>windowFor(()=>finalStep({title:'Undo pick '+last.label,confirm:'Undo the pick',opener:e.currentTarget,lines:[who(last.playerId)+' goes back to the list',nameOf(last.holder)+' is on the clock again'],practice:send({team:last.holder,target:last.label,undo:true}),after:done('Pick '+last.label+' was undone.')}))}},'Undo pick '+last.label):null)]:h('p',null,'The draft is over.'),
  Move(d,redraw),H('Last picks'),d.made.length?StackTable({caption:'Last picks',tableClass:'ut-table',rows:d.made.slice(-6).reverse(),columns:[{key:'label',label:'Pick',id0:true},{key:'team',label:'Team',render:r=>team(r.holder)},{key:'player',label:'Player',render:r=>who(r.playerId)+', '+(pos(r.playerId)??'position not listed')},{key:'by',label:'Entered by',render:r=>r.byCommissioner?'Commissioner':'The team'}]}):h('p',{class:'muted'},'No pick yet.'));
}
const contractLine=slot=>{const c=contractFor(slot);return c?.salary?moneyExact(c.salary)+' a year':'Contract set by the pick';};
function Move(d,redraw){
 const left=(d.current?[d.current,...d.next]:d.next).filter(s=>s.round!==6),slot=h('select',{id:'cm-slot',class:'field'},left.map(s=>h('option',{value:s.label},s.label+', '+nameOf(s.holder)))),to=h('select',{id:'cm-to',class:'field'},TEAMS.map(id=>h('option',{value:id},nameOf(id)))),error=h('p',{role:'alert',class:'cm-error'});
 return left.length?h('details',{class:'cm-more'},h('summary',null,'Move a pick to another team'),h('p',null,'For a trade MFL already has, when the draft page still shows the old team. Round 6 picks can’t be traded.'),h('div',{class:'filters'},h('label',{class:'fo-field',for:'cm-slot'},'Pick',slot),h('label',{class:'fo-field',for:'cm-to'},'New team',to),h('button',{type:'button',class:'ubtn',on:{click:e=>{const s=left.find(x=>x.label===slot.value);if(to.value===s.holder){error.textContent=nameOf(s.holder)+' already has it.';return;}error.textContent='';
  lastStep({title:'Move pick '+s.label,confirm:'Move the pick',opener:e.currentTarget,review:['From '+nameOf(s.holder)+' to '+nameOf(to.value),'Check that both owners agreed and that MFL shows the trade.']});}}},'Review the move')),error):null;
}
/** A fair shuffle: each order is as likely as any other. rand(n) gives a whole number from 0 to n-1. */
export function shuffled(list,rand){const out=[...list];for(let i=out.length-1;i>0;i--){const j=rand(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;}
const rand=n=>{const most=Math.floor(0x100000000/n)*n,b=new Uint32Array(1);do crypto.getRandomValues(b);while(b[0]>=most);return b[0]%n;};
const Six=redraw=>h('div',null,h('p',null,'Round 6 has its own random order. Each team gets one pick, for a defensive player, a kicker or a punter.'),h('button',{type:'button',class:'ubtn pri','data-fk':'cm-draw',on:{click:()=>{p.six=shuffled(TEAMS,rand);redraw();}}},p.six?'Draw again':'Draw a practice order'),
 p.six?[h('ol',{class:'cm-order'},p.six.map(id=>h('li',null,team(id)))),h('button',{type:'button',class:'ubtn','data-fk':'cm-save-six',on:{click:e=>lastStep({title:'Use this Round 6 order',confirm:'Save the order',opener:e.currentTarget,review:[p.six.map((id,i)=>(i+1)+'. '+nameOf(id)).join(', '),'It can be saved only before the first pick of the draft.']})}},'Use this order')]:null);

const eventOf=id=>auctionEvent(ROOMS_REPLAY,id);
/** What the commissioner watches at one moment: nothing in it that MFL's own board doesn't show every owner. */
export function auctionWatch(replay,id,now){
 const event=auctionEvent(replay,id),records=recordsUntil(replay,id,now),board=boardFor(readAuction(records,{event,now}),null),w=nominationWindow(event,now);
 return {board,window:w,open:board.open.map(x=>({playerId:x.playerId,price:x.price,leader:x.leader,closesAt:x.closesAt,state:x.state,nominatedBy:x.nominatedBy})),late:board.noResult.map(x=>({playerId:x.playerId,price:x.price,leader:x.leader,closesAt:x.closesAt})),odd:board.problems.length,
  teams:TEAMS.map(t=>({team:t,made:w.key?nominationsIn(records,t,at=>windowKey(event,at)===w.key).length:null,won:board.settled.filter(x=>x.wonBy===t).length}))};
}
function Auctions(redraw){
 const event=eventOf(p.event),rows=ROOMS_REPLAY.events[p.event].rows,to=rows.at(-1)[0]*1000+60000,days=dayJumps(event.opensAt,to),mid=days[Math.min(3,days.length-1)].at,now=p.at??mid,w=auctionWatch(ROOMS_REPLAY,p.event,now),rules=AUCTION_RULES[p.event];
 const need=w.window.least?w.window.least+' needed':w.window.most?'up to '+w.window.most:null;
 return h('div',null,p.from?h('p',null,h('a',{class:'ubtn',href:auctionHref('Room',p.from.event,...(p.from.at?[p.from.at]:[])),'data-fk':'cm-back-auction'},'← Back to the '+auctionNamed(p.from.event).name+(p.from.at?', '+when(p.from.at):''))):null,h('div',{class:'filters'},pick('cm-event','Auction',[['faa','Free Agent Auction'],['era','Expired Rookie Auction']],p.event,v=>{p.event=v;p.at=null;follow();redraw();}),pick('cm-when','Moment',[...days.map(d=>[d.at,d.label]),...(days.some(d=>d.at===now)?[]:[[now,when(now)]])],now,v=>{p.at=Number(v);follow();redraw();}),h('button',{type:'button',class:'ubtn','data-fk':'cm-hour',on:{click:()=>{p.at=Math.min(now+3600000,to);follow();redraw();}}},'One hour later')),
  h('p',null,h('strong',null,when(now)),': '+plural(w.open.length,'player')+' open, '+w.board.settled.length+' won.'),
  w.late.length?h('div',{class:'cm-blind'},h('b',null,plural(w.late.length,'result')+' missing'),h('p',null,'The clock ran out and MFL hasn’t recorded a winner: '+w.late.map(x=>who(x.playerId)).join(', ')+'.')):null,w.odd?h('p',null,plural(w.odd,'MFL entry','MFL entries')+' didn’t fit the auction’s rules.'):null,
  H('Open now'),w.open.length?StackTable({caption:'Open auctions',tableClass:'ut-table',rows:w.open,columns:[{key:'player',label:'Player',id0:true,render:r=>who(r.playerId)+(pos(r.playerId)?', '+pos(r.playerId):'')},{key:'price',label:'Price',num:true,render:r=>Money({value:r.price})},{key:'leader',label:'Leading',render:r=>team(r.leader)},{key:'closes',label:'Closes',render:r=>r.state==='closing'?mark('wait','Waiting for MFL’s result'):spanText(r.closesAt-now)}]}):h('p',{class:'muted'},'Nobody is up for auction at this moment.'),
  h('p',{class:'muted cap'},'A player stays open '+rules.clock/3600000+' hours after the lead last changed. MFL’s clock decides.'),
  H('Nominations'+(w.window.phase==='open'||w.window.phase==='final'?' '+(p.event==='faa'?'on '+weekdayDateLabel(etDay(now)):'in this window'):'')),w.window.key?StackTable({caption:'Nominations by team',tableClass:'ut-table',rows:w.teams,columns:[{key:'team',label:'Team',id0:true,render:r=>team(r.team)},{key:'made',label:'Made',num:true,render:r=>String(r.made)},{key:'won',label:'Players won so far',num:true,render:r=>String(r.won)}]}):h('p',{class:'muted'},'Nominations are closed.'),
  need?h('p',{class:'muted cap'},(need[0].toUpperCase()+need.slice(1))+' from each team. '+(p.event==='faa'?'A team that can already field a legal lineup isn’t required to.':'None is required.')):null,
  p.event==='faa'?h('p',null,h('a',{class:'ulink',href:sectionHref('commissioner','Rules and compliance')+'/'+now},'Nomination days at this moment: verified, potential, unresolved')):null,
  h('p',{class:'muted cap'},'Bids, maximums and each team’s cap room after bids are withheld. ',h('a',{class:'ulink',href:auctionHref('Room',p.event,now)},'Open the auction room at this moment')));
}

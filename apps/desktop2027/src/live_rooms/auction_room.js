// The auction room: one for free agents, one for expired rookies. It draws whatever board it is given. Today that is the 2026 record, played back;
// a live auction gives it the same kind of board. Bids and nominations stop at the last step: nothing is sent.
import {h} from '../lib/dom.js';
import {keepPlace} from '../lib/keep_place.js';
import {DataTable} from '../components/table/table.js';
import {FranchiseCell,PositionChip} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {Label} from '../components/label/label.js';
import {StatePanel} from '../components/state/state.js';
import {openDialog} from '../components/dialog/dialog.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {watchlist} from '../components/player/parts.js';
import {Note} from '../screens/shared.js';
import {franchiseById} from '../data/sim_franchises.js';
import {playerIndex,searchKey} from '../data/player_index.js';
import {ROOMS_REPLAY} from '../data/live_rooms_replay.js';
import {ROOMS_SERVER} from './connection.js';
import {createFeed} from './server_feed.js';
import {POSITIONS,plural,isAmount,moneyExact} from '../format/index.js';
import {EVENT_NAMES,whenLabel} from '../components/standings/calendar_verified.js';
import {sectionHref} from '../components/kit/kit.js';
import {etDay} from '../live/when.js';
import {auctionEvent,names,SPEEDS} from './replay.js';
import {AUCTION_RULES,nominationWindow} from './rules.js';
import {needsText,mostFor,overCap} from './money.js';
import {practiceDesk,ANSWERS} from './practice.js';
import {flat,yearsOnWin,THREE_YEAR_MOST} from './win_years.js';
import {LIMITS} from '../data/restructure.js';
import {auctionAt,auctionFrom,mostOn,whyNotBid,whyNotNominate,whyNotYears,pool,noticesBetween} from './auction_model.js';
import {createReplay,createLive,endedAs,lookOnReturn,behindLine,othersLine,aheadLine,sentHere,dayJumps,spanText,when,choice,pick,privatePlan,finalStep,refuse,requestId,speak,STALE,staleLine,connectionButton,practiceTag,settleButtons} from './room_kit.js';

const fname=id=>franchiseById(id).name,team=id=>FranchiseCell({franchise:franchiseById(id)}),muted=t=>h('span',{class:'muted'},t);
const fact=(label,value,note)=>h('div',null,h('dt',null,label),h('dd',null,value),note?h('dd',{class:'muted cap'},note):null);
/** The 2026 record read salaries once a morning, some moved for a single day, and nobody has checked them against MFL's own. The room server's figures are its own check. */
const COPY='that morning’s salary copy, not checked against MFL';
const say=why=>typeof why==='string'?why:why.why+(why.code==='over_cap'&&!LIVE?' That’s by '+COPY+'.':'')+(isAmount(why.most)?' The most is '+moneyExact(why.most)+'.':isAmount(why.least)?' The least is '+moneyExact(why.least)+'.':'');
/** A team over the cap. Never "$0 left". null when it isn't over. The replay gives the amount and says whose figures those are: it never calls a real team's 2026
 *  auction not valid. Only the room server's own figures say that. */
const Over=stand=>{const o=overCap(stand);if(!o)return null;const all='If it wins everyone it leads';
 return LIVE?h('span',{class:'lr-over'},h('b',{class:'lr-invalid'},'Over the cap by '+moneyExact(o.by)),h('small',{class:'lr-sub'},o.already?'Not valid':all))
  :h('span',{class:'lr-over'},h('b',null,moneyExact(o.by)+' over '+moneyExact(stand.limit)),h('small',{class:'lr-sub'},(o.already?'By':all+', by')+' '+COPY));};
const STATUS={Leading:['auctionPosition','leading'],Outbid:['auctionPosition','outbid'],Won:['auctionPosition','won'],'Not won':['auctionPosition','notWon']};
const StatusLabel=s=>s==='Not valid'?h('b',{class:'lr-invalid'},'Not valid: past '+AUCTION_RULES.faa.rosterMost+' players'):s===WAITING?Label({family:'auctionSubmission',value:'notConfirmed'}):s?Label({family:STATUS[s][0],value:STATUS[s][1]}):muted('No bid');
/** What became of this owner's own request comes before news about everybody else, which could push it out of sight. */
const newsFirst=list=>{const own=list.find(n=>n.settled);return own?[own,...list.filter(n=>n!==own)]:list;};
const WAITING='waiting',KINDS=['faa','era'];
// Where the board comes from: the 2026 record played back in this page or, in a practice event on one Mac, the room server. The screens are the same.
const LIVE=ROOMS_SERVER?.practice===true?ROOMS_SERVER:null,DATA=LIVE?LIVE.league:ROOMS_REPLAY,WHO=DATA?names(DATA):new Map();
let shown='faa';
const rooms=new Map();
if(LIVE)lookOnReturn(()=>[...rooms.values()].map(r=>r.feed));
/** One auction's replay and what the reader has chosen in it, kept while moving around the site. */
function roomOf(id){
 if(!rooms.has(id)&&LIVE){
  const feed=createFeed({server:LIVE,id,keepIn:team=>sentHere(team,id),hidden:()=>document.hidden});
  rooms.set(id,{id,feed,replay:createLive(feed),view:'open',filter:'all',pos:'all',query:'',practice:true,get lostAt(){return feed.lostAt;},mine:new Map(),more:new Set(),shown:40});
 }
 if(!rooms.has(id)){
  const rows=ROOMS_REPLAY.events[id].rows,event=auctionEvent(ROOMS_REPLAY,id),to=rows.at(-1)[0]*1000+60000;
  rooms.set(id,{id,event,replay:createReplay({name:id,from:event.opensAt,to,speeds:SPEEDS.auction,start:1,times:rows.map(r=>r[0]*1000),days:dayJumps(event.opensAt,to)}),
   view:'open',filter:'all',pos:'all',query:'',practice:false,lostAt:null,answer:'normal',mine:new Map(),more:new Set(),shown:40});
 }
 return rooms.get(id);
}
/** Practice for one team in one auction: its bids, its request desk, its notices. */
function practiceOf(room,teamId){
 if(!room.mine.has(teamId)){
  const p={bids:[],years:new Map(),notices:[],waiting:[]};room.mine.set(teamId,p);
  if(room.feed){p.desk=room.feed.desk;return p;}
  p.desk=practiceDesk({now:()=>room.replay.clock.at,answer:()=>room.answer,check:(r,{holds})=>{if(room.lostAt!==null)return {ok:false,why:STALE};const m=modelOf(room,teamId,undefined,holds),x={replay:ROOMS_REPLAY,player:r.target,amount:r.amount,who:WHO},why=r.kind==='years'?whyNotYears(m,{player:r.target,schedule:r.schedule}):r.kind==='bid'?whyNotBid(m,x):whyNotNominate(m,x);return why?{ok:false,why:say(why)}:{ok:true};},place:r=>r.kind==='years'?p.years.set(r.target,r.schedule):p.bids.push({at:Math.floor(room.replay.clock.at/1000),playerId:r.target,max:r.amount}),
   statusOf:r=>{if(r.kind==='years')return 'years set';const b=modelOf(room,teamId).board.byPlayer.get(r.target);return b?.leader===teamId?'Leading':b?'Outbid':null;}});
 }
 return room.mine.get(teamId);
}
/** holds: what this team's own requests hold; the desk gives them to its rules check, and the page shows the same money the check will use. */
const modelOf=(room,teamId,now=room.lostAt??room.replay.clock.at,holds=null)=>{if(room.feed)return auctionFrom({board:room.feed.board,own:room.feed.own(teamId),team:teamId,now,who:WHO,holds:room.feed.desk.holds(teamId),ahead:room.feed.desk.ahead(teamId),newer:room.feed.ownNewer});const p=room.practice?practiceOf(room,teamId):null;return auctionAt({replay:ROOMS_REPLAY,id:room.id,team:teamId,now,who:WHO,...(p?{bids:p.bids,years:p.years,holds:holds??p.desk.holds(teamId)}:{})});};

export function AuctionRoom(snapshot,teamId){
 const kinds=choice('Auction','lr-event',KINDS.map(k=>[k,AUCTION_RULES[k].name]),shown,v=>{shown=v;redrawAll();},{hide:true}),page=h('div',{class:'lr-room'}),dates=nextDates(snapshot);
 let leave=()=>{};
 function redrawAll(){
  leave();for(const b of kinds.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.fk==='lr-event:'+shown));
  if(!DATA)return page.replaceChildren(StatePanel({kind:'empty',title:'No auction is running',body:dates[shown]}),h('p',null,h('a',{class:'ulink',href:sectionHref('auctions','Prepare')},'Get ready for the next one')));
  const room=roomOf(shown);if(room.feed&&!room.feed.board)return waitFor(room);
  const made=draw(snapshot,teamId,room,dates[shown]);leave=made.leave;page.replaceChildren(...made.nodes);
 }
 /** Until the server has given a board there is nothing to draw. The page looks again by itself. */
 function waitFor(room){
  const say=h('div',null),tell=()=>{const f=room.feed;say.replaceChildren(StatePanel(f.note?{kind:'empty',title:'There’s no board yet',body:f.note}:f.lostAt!==null?{kind:'error',title:'The board couldn’t be read',body:'This page keeps trying.'}:{kind:'loading',title:'Reading the board…'}));};tell();
  page.replaceChildren(room.replay.strip(),say);let on=true;leave=room.replay.watch(()=>{if(!on||!say.isConnected)return false;if(room.feed.board){on=false;redrawAll();return false;}tell();return true;});
 }
 redrawAll();
 return [h('div',{class:'lr-top'},kinds),page];
}
function nextDates(snapshot){
 const line=key=>{const r=snapshot.calendar?.rows.find(x=>x.season>snapshot.season&&x.key===key);return r?.start?'Next: '+EVENT_NAMES[key]+', '+whenLabel(r)+(r.basis==='rule'?', expected by league rule':'')+'.':'The next '+EVENT_NAMES[key]+' has no date yet.';};
 return {faa:line('freeAgentAuction'),era:line('expiredRookieAuction')};
}

function draw(snapshot,teamId,room,nextDate){
 const {replay,feed=null}=room,season=DATA.season,faa=room.id==='faa',index=playerIndex(snapshot),watch=watchlist(teamId),plan=privatePlan(teamId),me=()=>practiceOf(room,teamId);
 const pinned=h('div',{class:'lr-pin'}),notices=h('div',{class:'lr-notices'}),body=h('div',{class:'lr-main'}),rail=h('aside',{class:'lr-rail','aria-label':'My auction'}),tools=h('div',{class:'lr-tools'}),count=h('p',{role:'status',class:'muted cap'});
 let model=modelOf(room,teamId),drawnAt=0,signature='';
 const nameOf=id=>WHO.get(id)?.name??'Name not listed',posOf=id=>WHO.get(id)?.pos??null;
 const Player=(id,{chip=true}={})=>h('span',{class:'dr-player'},chip&&posOf(id)?PositionChip(posOf(id)):null,index.byId.has(id)?h('button',{type:'button',class:'ubtn fo-player','data-fk':'p:'+id,on:{click:e=>openPlayerProfile(id,e.currentTarget,{snapshot})}},nameOf(id)):h('b',null,nameOf(id)));
 /** Says Practice beside anything practice made or changed; nothing beside what 2026 recorded. */
 const inPractice=id=>model.practiced.players.has(id),teamPractice=f=>model.practiced.teams.has(f),Mark=id=>inPractice(id)?practiceTag():null,TeamMark=f=>teamPractice(f)?practiceTag():null;
 const fresh=()=>{me().notices=[];model=modelOf(room,teamId);};   // practice was switched or cleared: nothing "happened", so there is no news
 const Star=id=>{const b=h('button',{type:'button',class:'research-star','data-fk':'star:'+id,'aria-label':'Watchlist: '+nameOf(id),'aria-pressed':String(watch.has(id)),on:{click:()=>{watch.toggle(id);paint(true);}}},watch.has(id)?'★':'☆');return b;};
 /** What to show beside a player: while something this team sent on him isn't confirmed, that, and not a standing nobody has confirmed. */
 const shownStatus=p=>room.practice&&me().desk.waiting(teamId).some(r=>r.target===p.playerId)?WAITING:model.status(p);
 const left=p=>p.state==='open'?spanText(p.closesAt-model.now):p.state==='closing'?'Waiting for MFL':'No result';
 const soon=p=>p.state==='open'&&p.closesAt-model.now<3*3600000;

 // ---------- bid and nominate ----------
 function moneyLines(id,amount){
  if(!faa)return ['The Expired Rookie Auction has no cap ceiling, roster limit or money kept back.','If you win him you must keep him until the Free Agent Auction closes. His salary counts this season.'];
  const m=mostOn(model,id,WHO);if(!m?.known)return [];
  return ['Most you can bid on him: '+moneyExact(m.most)+', worked out from this board.',m.keep?plural(m.keep,'more spot')+' to fill after him, '+moneyExact(m.reserve)+' kept back.':'No spots left to fill after him.',m.warn].filter(Boolean);
 }
 function amountForm({id,title,least,review,opener,nominate}){
  const kept=plan.get(id),input=h('input',{id:'lr-amount',class:'field',type:'number',inputmode:'numeric',min:least,step:model.rules.increment,value:least,autocomplete:'off','data-no-record':''}),error=h('p',{id:'lr-amount-why',role:'status',class:'lr-why'}),money=h('ul',{class:'kit-lines'});
  const target=h('input',{id:'lr-target',class:'field',type:'number',inputmode:'numeric',min:1000,step:1000,value:kept?.target??'',autocomplete:'off','data-no-record':''}),note=h('input',{id:'lr-note',class:'field',type:'text',maxlength:120,value:kept?.note??'',autocomplete:'off','data-no-record':''});
  const keep=()=>{const t=Number(target.value);plan.set(id,{target:t>0&&t%1000===0?t:null,note:note.value.trim()});};target.addEventListener('change',keep);note.addEventListener('change',keep);
  const p=model.board.byPlayer.get(id),held=model.mine.get(id);
  const tell=()=>money.replaceChildren(...moneyLines(id,Number(input.value)).map(t=>h('li',null,t)));tell();input.addEventListener('input',()=>{error.textContent='';});
  feed?.watching(id);
  openDialog({title,size:'large',returnFocus:opener,initial:'#lr-amount',onClose:()=>{feed?.watching(null);paint(true);},body:[
   room.practice?practiceTag('Practice. Nothing goes to MFL.'):null,h('dl',{class:'dr-facts lr-facts'},nominate?fact('Opening price',Money({value:model.rules.opening})):fact('Price now',Money({value:p.price})),nominate?null:fact('Leader',team(p.leader)),nominate?null:fact('Time left',left(p),'League estimate. MFL runs the clock.'),held?fact('Your practice maximum',Money({value:held.max}),'Only you see it'):null),
   h('div',{class:'au-bid-field'},h('label',{for:'lr-amount'},'Your maximum'),input,h('p',{class:'muted cap'},'Only you see it. You pay just enough to stay in front.'+(nominate?' He opens at '+moneyExact(model.rules.opening)+'.':'')),error),money,
   h('details',{class:'lr-plan'},h('summary',null,'My private notes'),h('div',{class:'au-bid-field'},h('label',{for:'lr-target'},'My target price'),target),h('div',{class:'au-bid-field'},h('label',{for:'lr-note'},'Note'),note),h('p',{class:'muted cap'},'Kept in this browser only.'))].filter(Boolean),
   actions:[{label:'Cancel',reason:'cancel'},{label:'Review',variant:'pri',keepOpen:true,onClick:api=>{const amount=Number(input.value),why=nominate?whyNotNominate(model,{replay:DATA,player:id,who:WHO,amount}):whyNotBid(model,{replay:DATA,player:id,amount,who:WHO});
    if(why){error.textContent=say(why);input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','lr-amount-why');input.focus();return;}
    api.close('go');review(amount);}}]});
 }
 /** The server version only: what has to be true before a bid can even be started. The owner's own view is read again first. The board isn't: it keeps the server's times,
  *  and the server checks every bid against MFL's list as it is then. Returns why not, or null. */
 async function notReady(){
  if(!feed||room.lostAt!==null)return null;me().notices=me().notices.filter(n=>!n.settled);await feed.readOwn();const own=feed.own(teamId);paint(true);
  if(!own)return ['Sign in as this team',feed.signedInAs()?'You’re signed in as '+fname(feed.signedInAs())+'. You can only act for your own team.':feed.why??'Your own team couldn’t be read. Try again in a moment.'];
  if(!own.actions.on)return ['Bids are paused',own.actions.why];
  return me().desk.waiting(teamId).length?['Not confirmed yet','Your last one isn’t confirmed. Check it before you bid or nominate again.']:null;
 }
 const send=(kind,id,amount)=>()=>me().desk.submit({id:requestId(),kind,team:teamId,target:id,amount}).then(r=>feed&&r.why?{...r,why:say(r)}:r);
 const after=r=>{if(r.step==='not_confirmed')me().waiting.push(r);paint(true);};
 async function bid(id,opener){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();if(room.lostAt!==null)return refuse('The board isn’t up to date',STALE,opener);const p=model.board.byPlayer.get(id),held=model.mine.get(id),leads=model.status(p)==='Leading',open=room.practice?me().desk.waiting(teamId).find(r=>r.target===id):null;
  if(open)return refuse('Not confirmed yet','Your last one for '+nameOf(id)+' isn’t confirmed. Check it before you bid again.',opener);
  const least=(leads&&held?held.max:p.price)+model.rules.increment,first=whyNotBid(model,{replay:DATA,player:id,amount:least,who:WHO});if(first)return refuse('You can’t bid on him now',say(first),opener);
  amountForm({id,title:(leads?'Raise your maximum · ':'Bid · ')+nameOf(id),least,opener,nominate:false,review:amount=>finalStep({title:'Bid on '+nameOf(id),confirm:room.practice?'Place practice bid':'Place bid',opener,after,practice:room.practice?send('bid',id,amount):null,
   lines:['Your maximum: '+moneyExact(amount)+'. Only you see it.','Price now: '+moneyExact(p.price)+'. '+(leads?'You lead.':'Leader: '+fname(p.leader)+'.'),held?'This replaces your practice maximum of '+moneyExact(held.max)+'.':null,'If someone else’s maximum is the same or higher, you’re outbid right away.',...moneyLines(id,amount)].filter(Boolean)})});
 }
 async function nominate(opener,id=null){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();if(room.lostAt!==null)return refuse('The board isn’t up to date',STALE,opener);const why=whyNotNominate(model,{replay:DATA,player:id,who:WHO});if(why)return refuse('You can’t nominate now',say(why),opener);
  if(id)return amountForm({id,title:'Nominate · '+nameOf(id),least:model.rules.opening,opener,nominate:true,review:amount=>finalStep({title:'Nominate '+nameOf(id),confirm:room.practice?'Practice nomination':'Nominate',opener,after,practice:room.practice?send('nominate',id,amount):null,
   lines:['He opens at '+moneyExact(model.rules.opening)+' with you in the lead.','Your maximum: '+moneyExact(amount)+'. Only you see it.',model.me.left===Infinity?'Last day to nominate: there is no limit today.':'You have '+plural(model.me.left,'nomination')+' left '+(faa?'today':'in this window')+'.','He stays open for '+model.rules.clock/3600000+' hours after the last change of leader.',...moneyLines(id,amount)]})});
  const list=pool(model,{replay:DATA,who:WHO}),out=h('ul',{class:'lr-pool'}),found=h('p',{role:'status',class:'muted cap'});let pos='all',query='';
  const search=h('input',{id:'lr-find',type:'search',class:'field',autocomplete:'off',on:{input:e=>{query=searchKey(e.target.value);fill();}}});
  const fill=()=>{const rows=list.filter(p=>(pos==='all'||p.pos===pos)&&(!query||searchKey(p.name).includes(query))).sort((a,b)=>watch.has(b.id)-watch.has(a.id)||a.name.localeCompare(b.name));found.textContent=rows.length?plural(rows.length,'player')+(rows.length>25?' · first 25 shown':''):'No players match.';
   out.replaceChildren(...rows.slice(0,25).map(p=>h('li',null,h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,h('b',null,p.name),watch.has(p.id)?h('span',{class:'muted'},'On your watchlist'):null),h('button',{type:'button',class:'ubtn','aria-label':'Nominate '+p.name,on:{click:()=>{dlg.close('go');nominate(opener,p.id);}}},'Nominate'))));};
  fill();const dlg=openDialog({title:'Nominate a player',size:'large',returnFocus:opener,initial:'#lr-find',body:[h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'lr-find'},'Player',search),pick('lr-find-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;fill();})),found,out],actions:[{label:'Close',reason:'cancel'}]});
 }

 /** Years on a win: one, two or three, the same every year or loaded. */
 function setYears(id,opener){
  replay.pause();if(room.lostAt!==null)return refuse('The board isn’t up to date',STALE,opener);if(model.past.has(id))return refuse('That win isn’t valid','It took you past '+model.rules.rosterMost+' players.',opener);const price=model.board.byPlayer.get(id).amount,now=room.practice?me().years.get(id):null,fields=h('div',{class:'lr-years'}),error=h('p',{id:'lr-years-why',role:'status',class:'lr-why'}),total=h('p',{class:'muted cap'});let years=now?.length??2,plan=now??flat(price,2);
  const read=()=>[...fields.querySelectorAll('input')].map(i=>Number(i.value)),tell=()=>{const s=read().reduce((a,b)=>a+b,0);total.textContent='Total '+moneyExact(price*years)+', '+moneyExact(price)+' a year on average. '+(s===price*years?'The years add up.':'The years add up to '+moneyExact(s)+'.');};
  const fill=()=>{fields.replaceChildren(...plan.map((v,i)=>h('label',{class:'fo-field',for:'lr-year-'+i},String(season+i),h('input',{id:'lr-year-'+i,class:'field',type:'number',inputmode:'numeric',min:1000,step:1000,value:v,readonly:years===1,autocomplete:'off',on:{input:()=>{error.textContent='';tell();}}}))));tell();};
  const length=h('div',null),Length=()=>length.replaceChildren(choice('Years','lr-len',[[1,'1 year'],[2,'2 years'],[3,'3 years']],years,v=>{years=v;plan=flat(price,v);Length();fill();length.querySelector('[data-fk="lr-len:'+v+'"]')?.focus();},{hide:true}));Length();fill();
  openDialog({title:'Set the years · '+nameOf(id),size:'large',returnFocus:opener,body:[room.practice?practiceTag('Practice. Nothing goes to MFL.'):null,h('p',null,'He has one year at '+moneyExact(price)+' unless you change it by the September contract deadline.'),length,fields,total,error,
    Note('Change the yearly amounts to load the contract. The first year has to be at least 20% of the total. You can have '+LIMITS.loaded+' loaded contracts and '+THREE_YEAR_MOST+' three-year contracts; rookie contracts don’t count toward the three-year limit.')].filter(Boolean),
   actions:[{label:'Cancel',reason:'cancel'},{label:'Review',variant:'pri',keepOpen:true,onClick:api=>{const r=yearsOnWin({price,schedule:read()});if(!r.ok){error.textContent=r.why;fields.querySelector('input').focus();return;}api.close('go');
    finalStep({title:'Set the years for '+nameOf(id),confirm:room.practice?'Set practice years':'Set years',opener,after,practice:room.practice?()=>me().desk.submit({id:requestId(),kind:'years',team:teamId,target:id,schedule:r.schedule}):null,
     lines:[plural(r.schedule.length,'year')+', '+(r.kind==='flat'?'the same every year':r.kind==='front'?'more money in the first year':'less money in the first year')+'.',...r.schedule.map((v,i)=>(season+i)+': '+moneyExact(v)),'Total: '+moneyExact(r.total)+'.',...r.unchecked.map(x=>'How many '+x+' you already have isn’t checked in this replay.')]});}}]});
 }
 const Years=p=>{if(p.wonBy!==teamId||model.past.has(p.playerId))return null;const set=room.practice?me().years.get(p.playerId):null;if(feed)return null;const text=set?'Practice: '+plural(set.length,'year'):'Set years';return h('button',{type:'button',class:'ubtn','data-fk':'years:'+p.playerId,'aria-label':text+': '+nameOf(p.playerId),on:{click:e=>setYears(p.playerId,e.currentTarget)}},text);};

 // ---------- the board ----------
 const Act=p=>{const s=model.status(p);return p.state==='open'?h('button',{type:'button',class:'ubtn'+(s==='Outbid'?' pri':''),'data-fk':'bid:'+p.playerId,'aria-label':(s==='Leading'?'Raise your maximum on ':'Bid on ')+nameOf(p.playerId),on:{click:e=>bid(p.playerId,e.currentTarget)}},s==='Leading'?'Raise':'Bid'):null;};
 const steps=p=>h('ol',{class:'lr-steps'},[inPractice(p.playerId)?h('li',null,practiceTag('Practice, not the 2026 bidding')):null,...p.earlier.map(e=>h('li',null,when(e.nominatedAt)+' · nominated by '+fname(e.nominatedBy)+'. MFL dropped that nomination and recorded no reason.')),...p.steps.map(s=>h('li',null,h('span',{class:'muted'},when(s.at)+' · '),
   s.kind==='nominated'?['nominated by '+fname(s.team)+' at ',Money({value:s.price})]:s.kind==='lead'?[fname(s.team)+' took the lead at ',Money({value:s.price})]:['price went up to ',Money({value:s.price}),', '+fname(s.team)+' still leads',s.yours?'. That was your bid.':''])),p.wonAt?h('li',null,h('span',{class:'muted'},when(p.wonAt)+' · '),'won by '+fname(p.wonBy)+' for ',Money({value:p.amount})):null].filter(Boolean));
 const More=p=>h('button',{type:'button',class:'linklike','data-fk':'more:'+p.playerId,'aria-expanded':String(room.more.has(p.playerId)),'aria-label':plural(p.steps.length,'step')+', price history of '+nameOf(p.playerId),on:{click:()=>{room.more.has(p.playerId)?room.more.delete(p.playerId):room.more.add(p.playerId);paint(true);}}},plural(p.steps.length,'step'));
 const Late=p=>model.early?.has(p.playerId)?h('small',null,'The board hasn’t caught up with your bid yet'):null;
 const targetOf=p=>{const t=plan.get(p.playerId);return t?.target?h('small',{class:'lr-target'},'Your target ',Money({value:t.target})):null;};
 const rowsNow=()=>model.board.open.filter(p=>{const s=model.status(p);return (room.filter==='all'||room.filter==='leading'&&s==='Leading'||room.filter==='outbid'&&s==='Outbid'||room.filter==='watch'&&watch.has(p.playerId))&&(room.pos==='all'||posOf(p.playerId)===room.pos)&&(!room.query||searchKey(nameOf(p.playerId)).includes(room.query));});
 function Open(){
  const list=rowsNow();count.textContent=list.length+' of '+model.board.open.length+' open players, first to finish on top';
  if(!model.board.open.length)return [StatePanel({kind:'empty',title:model.window.phase==='before'?'The auction hasn’t opened yet':model.board.settled.length?'Nobody is open right now':'Nobody has been nominated yet'})];
  if(!list.length)return [StatePanel({kind:'empty',title:'No open players match'})];
  const page=list.slice(0,room.shown),more=list.length>page.length?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'lr-more',on:{click:()=>{room.shown+=40;paint(true);}}},'Show '+Math.min(40,list.length-page.length)+' more')):null;
  const table=DataTable({caption:'Open players',tableClass:'dt-text dr-wide lr-board',rows:page,mineKey:p=>p.leader===teamId,rowClass:p=>model.status(p)==='Outbid'?'lr-outbid':null,expand:p=>room.more.has(p.playerId)?steps(p):null,columns:[
   {key:'star',label:h('span',{class:'sr-only'},'Watchlist'),render:p=>Star(p.playerId)},{key:'player',label:'Player',id0:true,render:p=>h('span',null,Player(p.playerId),Mark(p.playerId),targetOf(p))},{key:'left',label:'Time left',num:true,render:p=>h('span',{class:soon(p)?'lr-soon':null},left(p))},{key:'price',label:'Price',num:true,render:p=>h('b',null,Money({value:p.price}))},
   {key:'leader',label:'Leader',render:p=>team(p.leader)},{key:'you',label:'You',render:p=>h('span',{class:'lr-you'},StatusLabel(shownStatus(p)),model.mine.has(p.playerId)?h('small',null,'Your practice maximum ',Money({value:model.mine.get(p.playerId).max})):null,Late(p))},{key:'steps',label:'History',render:More},{key:'act',label:h('span',{class:'sr-only'},'Bid'),render:Act}]});
  const cards=h('ul',{class:'lr-cards','aria-label':'Open players'},page.map(p=>h('li',{class:p.leader===teamId?'is-mine':model.status(p)==='Outbid'?'is-out':null},h('div',{class:'lr-card-top'},Star(p.playerId),Player(p.playerId),Mark(p.playerId),h('b',{class:'lr-price'},Money({value:p.price}))),
   h('div',{class:'lr-card-mid'},team(p.leader),h('span',{class:soon(p)?'lr-soon':null},left(p))),h('div',{class:'lr-card-end'},h('span',{class:'lr-you'},StatusLabel(shownStatus(p)),model.mine.has(p.playerId)?h('small',null,'Your practice maximum ',Money({value:model.mine.get(p.playerId).max})):null,Late(p),targetOf(p)),More(p),Act(p)),room.more.has(p.playerId)?steps(p):null)));
  return [table,cards,more].filter(Boolean);
 }
 function Results(){
  const list=model.board.settled;const made=list.filter(p=>inPractice(p.playerId)).length;count.textContent=plural(list.length,'player')+' won so far'+(made?' · '+made+' from practice, not 2026':'');
  if(!list.length&&!model.board.noResult.length)return [StatePanel({kind:'empty',title:'Nobody has been won yet'})];
  return [DataTable({caption:'Players won so far',tableClass:'dt-text dr-wide',rows:list.slice(0,60),mineKey:p=>p.wonBy===teamId,columns:[{key:'player',label:'Player',id0:true,render:p=>h('span',null,Player(p.playerId),Mark(p.playerId))},{key:'team',label:'Won by',render:p=>model.past.has(p.playerId)?h('span',null,team(p.wonBy),StatusLabel('Not valid')):team(p.wonBy)},{key:'amount',label:'Price',num:true,render:p=>Money({value:p.amount})},{key:'at',label:'When',render:p=>when(p.wonAt)},{key:'years',label:'Contract',render:p=>model.past.has(p.playerId)?muted('None'):Years(p)??muted('1 year at first')}]}),
   list.length>60?Note('The latest 60 are here. Every win is under League results.'):null,model.board.noResult.length?Note(model.board.noResult.map(p=>nameOf(p.playerId)+(inPractice(p.playerId)?' (practice)':'')).join(', ')+': nominated, and MFL recorded no result.'):null].filter(Boolean);
 }
 function Teams(){
  const w=model.window,used=t=>w.phase==='before'||w.phase==='over'?muted('Closed'):faa?t.used+(w.most===Infinity?'':' of '+w.most):t.used?'Used':'Not used';count.textContent=faa?w.phase==='over'?'Nominations are closed':'Nominations reset at midnight ET':'One nomination each in every 12-hour window. None is required.';
  const most=t=>known2(t.stand)?t.stand.available:null,need=t=>!t.stand?muted('Not available'):t.stand.now.total?h('span',{class:'lr-needs'},t.stand.now.total+' to fill',h('small',{class:'lr-sub'},needsText(t.stand.now.needs).join(' · '))):'Can field a lineup';
  return [DataTable({caption:'Where every team stands',tableClass:'dt-text dr-wide lr-teams',rows:model.teams,sort:faa?{key:'room',dir:'desc'}:{key:'won',dir:'desc'},mineKey:t=>t.team===teamId,columns:[{key:'team',label:'Team',id0:true,sortable:true,sortValue:t=>fname(t.team),render:t=>h('span',null,team(t.team),TeamMark(t.team))},
   {key:'used',label:faa?'Nominated today':'This window',num:true,sortable:true,render:used},...(faa?[{key:'room',label:'Room left, at most',num:true,sortable:true,sortValue:most,render:t=>Over(t.stand)??Money({value:most(t)})},{key:'lead',label:'Leading for',num:true,sortable:true,sortValue:t=>t.leadingFor,render:t=>h('span',null,Money({value:t.leadingFor}),h('small',{class:'lr-sub'},plural(t.leading.length,'player')))},{key:'size',label:'Roster',num:true,sortable:true,sortValue:t=>t.stand?.size??null,render:t=>!t.stand?muted('Not available'):t.stand.size>model.rules.rosterMost?h('b',{class:'lr-invalid'},t.stand.size+', over '+model.rules.rosterMost):t.stand.size+' of '+model.rules.rosterMost},{key:'need',label:'Lineup spots',sortable:true,sortValue:t=>t.stand?.now.total??null,render:need}]:[{key:'lead',label:'Leading for',num:true,sortable:true,sortValue:t=>t.leadingFor,render:t=>h('span',null,Money({value:t.leadingFor}),h('small',{class:'lr-sub'},plural(t.leading.length,'player')))}]),
   {key:'won',label:'Won',num:true,sortable:true,sortValue:t=>t.wonFor,render:t=>h('span',null,Money({value:t.wonFor}),h('small',{class:'lr-sub'},plural(t.won.length,'player')),t.past.length?h('small',{class:'lr-sub'},t.past.length+' of them not valid'):null)}]}),
   model.practiced.teams.size?Note('Practice marks a team whose numbers differ from 2026 because of your practice.'):null,
   faa?Note('Room left counts each team’s leading bids at the price everyone can see. Private maximums are never shown, so a team can have less than this. Two nominations a day are required only until a team can field a full lineup.'):null].filter(Boolean);
 }
 function Activity(){
  const list=model.board.feed.slice(0,60);count.textContent=list.length?'Newest first':'Nothing has happened yet';
  return list.length?[h('ol',{class:'lr-feed'},list.map(e=>h('li',{class:e.team===teamId?'is-mine':null},h('span',{class:'muted lr-when'},when(e.at)),h('span',null,inPractice(e.playerId)?[practiceTag(),' ']:null,e.kind==='nominated'?[fname(e.team)+' nominated ',Player(e.playerId)]:e.kind==='lead'?[fname(e.team)+' leads for ',Player(e.playerId),' at ',Money({value:e.amount})]:e.kind==='raised'?[Player(e.playerId),' went up to ',Money({value:e.amount}),'. '+fname(e.team)+' still leads.'+(e.yours?' That was your bid.':'')]:[fname(e.team)+' won ',Player(e.playerId),' for ',Money({value:e.amount}),model.past.has(e.playerId)?'. Not valid: past '+model.rules.rosterMost+' players.':'']))))]:[StatePanel({kind:'empty',title:'Nothing has happened yet'})];
 }
 const VIEW={open:Open,results:Results,teams:Teams,activity:Activity};

 // ---------- always in view ----------
 function nominationsText(){
  const w=model.window,t=model.me;if(w.phase==='before')return 'Opens '+when(w.next);if(w.phase==='over')return model.board.open.length?'Final bidding underway':'Closed';
  if(!faa)return 'Window '+w.number+' of '+model.rules.windows+' · '+(t.used?'used':'1 left')+' · '+spanText(w.to-model.now)+' to go';
  return w.most===Infinity?'Last day · '+t.used+' made, no limit':'Day '+w.number+' · '+t.used+' of '+w.most+' made · '+spanText(w.to-model.now)+' to go';
 }
 /** This team's nominations MFL has and the board hasn't listed yet. */
 const unlisted=()=>[...model.early??[]].filter(([,x])=>x.kind==='nominate');
 function pin(){
  const lead=[...model.board.open.filter(p=>model.status(p)==='Leading'),...unlisted().filter(([,x])=>x.status==='Leading')],next=model.board.open.find(p=>model.status(p)==='Leading'),out=model.board.open.filter(p=>model.status(p)==='Outbid').length,stand=model.me.stand;
  const cell=(label,value,cls)=>h('div',{class:cls??null},h('small',null,label),h('strong',{class:'num'},value));
  return h('div',{class:'lr-pin-in'},feed?practiceTag():teamPractice(teamId)?practiceTag('Practice numbers, not 2026'):null,faa?cell('Room left, at most',!known(stand)?'Not verified':Over(stand)??moneyExact(stand.available)):cell('Leading for',moneyExact(model.me.leadingFor)),cell('Leading',String(lead.length)),cell('Outbid',String(out),out?'is-out':null),cell('My next finish',next?left(next):'None'),h('button',{type:'button',class:'ubtn pri','data-fk':'lr-nominate',on:{click:e=>nominate(e.currentTarget)}},'Nominate'));
 }
 const known2=stand=>!!stand&&stand.available!==null,known=stand=>known2(stand)&&(!room.practice||me().desk.moneyKnown(teamId));
 function Rail(){
  const t=model.me,stand=t.stand,mine=[...model.board.open.filter(p=>model.status(p)==='Leading'),...model.board.open.filter(p=>model.status(p)==='Outbid'),...model.board.settled.filter(p=>p.wonBy===teamId)],waiting=room.practice?me().desk.waiting(teamId):[];
  const money=!faa?[h('dl',{class:'lr-kv'},fact('Won so far',Money({value:t.wonFor}),plural(t.won.length,'player')),fact('Leading for',Money({value:t.leadingFor}))),Note('This auction has no cap ceiling or roster limit. What you win counts on this season’s cap.')]:
   !known(stand)?[Note('Affordability: Not verified. '+(waiting.length?'Something you sent isn’t confirmed yet.':'A figure is missing.'))]:
   [h('dl',{class:'lr-kv'},fact('Salaries and adjustments',Money({value:stand.spent})),fact('Held by your leading bids',Money({value:stand.committed}),model.mine.size?'Your own practice maximums, in full':'At their prices here'),fact('Room left, at most',Over(stand)??Money({value:stand.available})),fact('Roster',stand.size>model.rules.rosterMost?stand.size+', over '+model.rules.rosterMost:stand.size+' of '+model.rules.rosterMost,'At least '+model.rules.rosterLeast+' when the auction closes'),
     fact('Lineup spots to fill',stand.now.total?needsText(stand.now.needs).join(' · '):'None'),fact('Spending floor',stand.floorLeft?h('span',null,Money({value:stand.floorLeft}),' to go'):'Reached',moneyExact(model.rules.capFloor)+' at some point in the auction')),
    h('details',null,h('summary',null,'Most I can bid, by position'),h('div',{class:'dt-scroll',role:'region',tabindex:'0','aria-label':'Most I can bid, by position'},h('table',{class:'dt lr-most'},h('thead',null,h('tr',null,['Position','Filling to '+model.rules.rosterLeast,'What if '+model.rules.rosterMost].map(x=>h('th',{scope:'col'},x)))),h('tbody',null,POSITIONS.map(pos=>{const a=mostFor(stand,{pos}),b=mostFor(stand,{pos,to:model.rules.rosterMost});return h('tr',null,h('th',{scope:'row'},pos),h('td',{class:'num'},a.code?'Not now':moneyExact(a.most)),h('td',{class:'num'},b.code?'Not now':moneyExact(b.most)));})))),Note('Filling to '+model.rules.rosterLeast+' is the rule. '+model.rules.rosterMost+' is only a what-if.'))];
  return [waiting.length?h('section',{class:'lr-waiting'},h('h2',null,'Practice: not confirmed'),waiting.map(r=>h('div',null,h('span',null,({bid:'Your bid on ',nominate:'Your nomination of ',years:'The years for '})[r.kind]+nameOf(r.target)),settleButtons(r,me().desk,(x,found)=>{const text='Practice: '+nameOf(r.target)+': '+found;speak(text);me().notices.unshift({practice:true,settled:true,text});paint(true);})))):null,
   h('section',null,h('h2',null,'My money'),TeamMark(teamId),money),h('section',null,h('h2',null,'My nominations'),TeamMark(teamId),h('p',null,nominationsText()),t.required?h('p',{class:'muted'},plural(t.required,'nomination')+' still required today, until your roster can field a lineup.'):null),
   h('section',null,h('h2',null,'My players'),mine.length||unlisted().length?h('ul',{class:'lr-mine'},unlisted().map(([id,x])=>h('li',null,h('span',null,Player(id)),h('span',{class:'lr-mine-end'},x.status?StatusLabel(x.status):null,h('small',{class:'muted'},'Not on the board yet')))),mine.slice(0,40).map(p=>h('li',null,h('span',null,Player(p.playerId),Mark(p.playerId)),h('span',{class:'lr-mine-end'},Money({value:p.wonAt?p.amount:p.price}),StatusLabel(shownStatus(p)),p.wonAt?Years(p):h('small',{class:'muted'},left(p)))))):h('p',{class:'muted'},'You haven’t bid on anyone open here.'))];
 }
 function Notices(){return [staleLine(room,replay.clock.at),feed?behindLine(feed,replay.clock.at):null,feed?othersLine(feed.own(teamId)):null,...[...model.early??[]].slice(0,3).map(([id,x])=>aheadLine((x.kind==='nominate'?'your nomination of ':'your bid on ')+nameOf(id))),feed&&feed.own(teamId)?.actions.on===false?h('p',{class:'lr-notice is-out'},feed.own(teamId).actions.why):null,...newsFirst(me().notices.filter(n=>!n.practice||room.practice)).slice(0,3).map(n=>h('p',{class:'lr-notice'+(n.kind==='outbid'?' is-out':'')},n.text))].filter(Boolean);}

 // ---------- redraw only what moved ----------
 function paint(force=false){
  const before=model;if(feed)for(const x of feed.news()){const text='Practice: '+({bid:'your bid on ',nominate:'your nomination of '})[x.kind]+nameOf(x.target)+': '+endedAs(x);me().notices.unshift({practice:true,settled:true,text});speak(text);force=true;}
  if(!force&&replay.clock.playing&&Date.now()-drawnAt<450)return;
  model=modelOf(room,teamId);const now=model.now;
  // going back in the replay takes the news back. The server version never goes back: each answer only corrects its clock, sometimes by a moment the other way
  if(!feed&&now<before.now)me().notices=[];let news=null;
  if(feed||now>before.now)for(const n of noticesBetween(before.board,model.board,teamId,{told:before.early,telling:model.early})){
   const name=nameOf(n.playerId),made=!!feed||inPractice(n.playerId),text=(made?'Practice: ':'')+(model.past.has(n.playerId)&&n.kind==='won'?name+' would be past '+model.rules.rosterMost+' players on your roster, so that win isn’t valid.':n.kind==='outbid'?'You were outbid on '+name+'. The price is '+moneyExact(n.amount)+'.':n.kind==='won'?'You won '+name+' for '+moneyExact(n.amount)+'.':name+' went to '+fname(n.by)+' for '+moneyExact(n.amount)+'.');
   me().notices.unshift({...n,practice:made,text});news=text;
  }
  if(news)speak(news);
  const sign=[feed?[feed.version,!!behindLine(feed,replay.clock.at),JSON.stringify(feed.own(teamId)),waitingText(),JSON.stringify([...model.early].map(([id,x])=>[id,x.status]))].join():'',model.board.feed.length,model.board.open.map(p=>left(p)).join(),nominationsText(),room.lostAt===null?'':spanText(replay.clock.at-room.lostAt)].join('|');if(!force&&sign===signature)return;
  signature=sign;drawnAt=Date.now();
  keepPlace(layout,null,()=>{pinned.replaceChildren(pin());notices.replaceChildren(...Notices());body.replaceChildren(...VIEW[room.view]());rail.replaceChildren(...Rail().filter(Boolean));});
 }
 const waitingText=()=>me().desk.waiting(teamId).map(r=>r.id+r.step+r.why).join();
 function Tools(){
  const again=fn=>v=>{fn(v);room.shown=40;Tools();paint(true);tools.querySelector('[data-fk="'+last+'"]')?.focus();};let last='';
  const set=(name,key)=>again(v=>{room[key]=v;last=name+':'+v;});
  tools.replaceChildren(choice('Show','lr-view',[['open','Open players'],['results','Won so far'],['teams','Teams'],['activity','Activity']],room.view,set('lr-view','view'),{hide:true}),
   ...(room.view==='open'?[choice('Filter','lr-filter',[['all','All players'],['leading','Leading'],['outbid','Outbid'],['watch','Watchlist']],room.filter,set('lr-filter','filter'),{hide:true}),h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'lr-search'},'Player',h('input',{id:'lr-search',type:'search',class:'field',value:room.query,on:{input:e=>{room.query=searchKey(e.target.value);paint(true);}}})),pick('lr-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],room.pos,v=>{room.pos=v;paint(true);}))]:[]));
 }
 const answers=h('div',{class:'lr-answers'}),Answers=()=>answers.replaceChildren(...(room.practice&&!feed?[pick('lr-answer','When I send',ANSWERS,room.answer,v=>{room.answer=v;}),h('button',{type:'button',class:'ubtn','data-fk':'lr-clear',on:{click:()=>{room.mine.delete(teamId);fresh();speak('Your practice bids are cleared.');paint(true);}}},'Clear my practice bids'),connectionButton(room,()=>paint(true))]:[]));
 const practice=h('label',{class:'lr-practice'},h('input',{type:'checkbox',id:'lr-practice',checked:room.practice,on:{change:e=>{room.practice=e.target.checked;room.lostAt=null;fresh();Answers();explain();paint(true);}}}),'Practice bids');
 const about=h('p',{class:'muted cap lr-about'}),explain=()=>{replay.practice(room.practice);about.textContent=feed?'Practice: a made-up auction with made-up players. Nothing goes to MFL.':room.practice?'Practice: your bids are played against how far the other teams really went in 2026. Anything marked Practice isn’t a 2026 result. Nothing goes to MFL.':'These are the real 2026 bids and results. Nothing here is live, and nothing is sent.';};
 const layout=h('div',{class:'lr-layout'},h('div',{class:'lr-work'},tools,count,body),rail);
 Tools();Answers();explain();
 const strip=feed?replay.strip():replay.strip(practice,answers);paint(true);
 const stop=replay.watch(()=>{if(!layout.isConnected)return false;paint();return true;});
 return {nodes:[feed?null:h('p',{class:'lr-off'},h('b',null,'No auction is running now. '),nextDate),strip,about,pinned,notices,layout].filter(Boolean),leave:stop};
}

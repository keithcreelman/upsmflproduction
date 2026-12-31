// The auction room: one for free agents, one for expired rookies, laid out as approved (AV1). It draws whatever board it is given. Today that is the 2026 record,
// played back; a live auction gives it the same kind of board. Bids and nominations stop at the last step: nothing is sent.
// Its pieces: auction_parts.js (band, actions line, maximum, tracker), auction_sheet.js (the bid panel), auction_pool.js (the nomination page).
import {h} from '../lib/dom.js';
import {halfUpText} from '../data/half_up.js';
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
import {POSITIONS,plural,isAmount,moneyExact,nflTeam} from '../format/index.js';
import {EVENT_NAMES,whenLabel} from '../components/standings/calendar_verified.js';
import {auctionHref} from '../components/auction/auction_head.js';
import {auctionEvent,names,SPEEDS} from './replay.js';
import {AUCTION_RULES} from './rules.js';
import {practiceDesk,ANSWERS} from './practice.js';
import {flat,yearsOnWin,THREE_YEAR_MOST} from './win_years.js';
import {LIMITS} from '../data/restructure.js';
import {MFL_PAGES} from '../data/league_links.js';
import {auctionAt,auctionFrom,ownModel,mostOn,startOn,whyNotBid,whyNotNominate,whyNotYears,takesBids,pool,noticesBetween} from './auction_model.js';
import {lastSeason,shortSpan,rookiePast} from './auction_facts.js';
import {onWhose} from '../core/whose.js';
import {drawPublic,publicChoices} from './auction_public.js';
import {Band,PinnedBar,AlertsLine,createTicker,justWon,MaximumCard,OutbidTable,PlanningMoney,Tracker,WindowStrip,HowItWorks,MyActivity,SectionHead,phaseText,closesHead,closesNote,isMflTime,CLOSING} from './auction_parts.js';
import {openBidPanel} from './auction_sheet.js';
import {NominatePage,poolState} from './auction_pool.js';
import {ownRoom,createReplay,createLive,endedAs,lookOnReturn,behindLine,othersLine,aheadLine,sentHere,dayJumps,spanText,when,choice,pick,privatePlan,finalStep,refuse,requestId,speak,STALE,staleLine,connectionButton,practiceTag,settleButtons} from './room_kit.js';

const fname=id=>franchiseById(id).name,team=id=>FranchiseCell({franchise:franchiseById(id)}),muted=t=>h('span',{class:'muted'},t);
/** The 2026 record's salaries come from one read a morning and the league's own contract times, and nobody has checked them against MFL's own. The room server's figures are its own check. */
const COPY='the 2026 record’s salaries, not checked against MFL';
const say=why=>typeof why==='string'?why:why.why+(why.code==='over_cap'&&!LIVE?' That’s by '+COPY+'.':'')+(isAmount(why.most)&&(why.most>0||!why.code)?' The most is '+moneyExact(why.most)+'.':isAmount(why.least)?' The least is '+moneyExact(why.least)+'.':'');
const STATUS={Leading:['auctionPosition','leading'],Outbid:['auctionPosition','outbid'],Won:['auctionPosition','won'],'Not won':['auctionPosition','notWon']};
const StatusLabel=s=>s==='Not valid'?h('span',null,Label({family:'auctionPosition',value:'won'}),h('small',{class:'lr-sub'},'Doesn’t count: past '+AUCTION_RULES.faa.rosterMost+' players')):s===WAITING?Label({family:'auctionSubmission',value:'notConfirmed'}):s?Label({family:STATUS[s][0],value:STATUS[s][1]}):muted('No bid');
/** What became of this owner's own request comes before news about everybody else, which could push it out of sight. */
const newsFirst=list=>{const own=list.find(n=>n.settled);return own?[own,...list.filter(n=>n!==own)]:list;};
const WAITING='waiting';
// Where the board comes from: the 2026 record played back in this page or, in a practice event on one Mac, the room server. The screens are the same.
const LIVE=ROOMS_SERVER?.practice===true?ROOMS_SERVER:null,DATA=LIVE?LIVE.league:ROOMS_REPLAY,WHO=DATA?names(DATA):new Map();
const rooms=new Map(),PAGE=16;
/** What a reader chooses in one auction, kept while moving around the site. selected: the player whose maximum is shown. hidden: columns turned off. */
const choices=()=>({view:'open',filter:'all',pos:'all',query:'',mine:new Map(),more:new Set(),shown:PAGE,sort:{key:'left',dir:'asc'},selected:null,hidden:new Set(),whatIf:null,pool:poolState()});
if(LIVE)lookOnReturn(()=>[...rooms.values()].map(r=>r.feed));
/** Somebody else is here now, or nobody. What the last reader practiced, chose, typed and was told goes with them; only the replay's own clock stays where it is. */
function forget(room){Object.assign(room,choices(),{typed:'',pub:publicChoices(),practice:!!room.feed},room.feed?{}:{lostAt:null,answer:'normal'});}
onWhose(()=>rooms.forEach(forget));
/** One auction's replay and what the reader has chosen in it, kept while moving around the site. */
function roomOf(id){
 if(!rooms.has(id)&&LIVE){
  const feed=createFeed({server:LIVE,id,keepIn:team=>sentHere(team,id),hidden:()=>document.hidden});
  rooms.set(id,{id,feed,replay:createLive(feed),...choices(),pub:publicChoices(),practice:true,get lostAt(){return feed.lostAt;}});
 }
 if(!rooms.has(id)){
  const rows=ROOMS_REPLAY.events[id].rows,event=auctionEvent(ROOMS_REPLAY,id),to=rows.at(-1)[0]*1000+60000;
  rooms.set(id,{id,event,replay:createReplay({name:id,from:event.opensAt,to,speeds:SPEEDS.auction,start:1,times:rows.map(r=>r[0]*1000),days:dayJumps(event.opensAt,to)}),
   ...choices(),pub:publicChoices(),practice:false,lostAt:null,answer:'normal'});
 }
 return rooms.get(id);
}
/** Practice for one team in one auction: its bids, its request desk, its notices. Only its own signed-in owner has any. */
function practiceOf(room,teamId){
 if(!ownRoom(teamId,room.feed))throw new Error('Not signed in as this team.');
 if(!room.mine.has(teamId)){
  const p={bids:[],years:new Map(),notices:[],waiting:[],refused:[]};room.mine.set(teamId,p);
  if(room.feed){p.desk=room.feed.desk;return p;}
  p.desk=practiceDesk({now:()=>room.replay.clock.at,answer:()=>room.answer,check:(r,{holds})=>{if(!ownRoom(teamId))return {ok:false,why:'You’re no longer signed in as this team.'};if(room.lostAt!==null)return {ok:false,why:STALE};const m=modelOf(room,teamId,undefined,holds),x={replay:ROOMS_REPLAY,player:r.target,amount:r.amount,who:WHO},why=r.kind==='years'?whyNotYears(m,{player:r.target,schedule:r.schedule}):r.kind==='bid'?whyNotBid(m,x):whyNotNominate(m,x);return why?{ok:false,why:say(why)}:{ok:true};},place:r=>r.kind==='years'?p.years.set(r.target,r.schedule):p.bids.push({at:Math.floor(room.replay.clock.at/1000),playerId:r.target,max:r.amount}),
   statusOf:r=>{if(!ownRoom(teamId))return null;if(r.kind==='years')return 'years set';const b=modelOf(room,teamId).board.byPlayer.get(r.target);return b?.leader===teamId?'Leading':b?'Outbid':null;}});
 }
 return room.mine.get(teamId);
}
/** holds: what this team's own requests hold; the desk gives them to its rules check, and the page shows the same money the check will use. */
const modelOf=(...x)=>ownModel(roomAt(...x));
const roomAt=(room,teamId,now=room.lostAt??room.replay.clock.at,holds=null)=>{if(!ownRoom(teamId,room.feed))throw new Error('Not signed in as this team.');if(room.feed)return auctionFrom({board:room.feed.board,own:room.feed.own(teamId),team:teamId,now,who:WHO,holds:room.feed.desk.holds(teamId),ahead:room.feed.desk.ahead(teamId),newer:room.feed.ownNewer});const p=room.practice?practiceOf(room,teamId):null;return auctionAt({replay:ROOMS_REPLAY,id:room.id,team:teamId,now,who:WHO,...(p?{bids:p.bids,years:p.years,holds:holds??p.desk.holds(teamId)}:{})});};

/** head.say(text, tone): what the badge beside the page's title says about this auction. The switch between the two auctions is in the page's head, not here. */
export function AuctionRoom(snapshot,teamId,{event='faa',head=null,moment=null}={}){
 const page=h('div',{class:'lr-room ar-room'}),dates=nextDates(snapshot);let leave=()=>{};
 function redrawAll(){
  leave();if(!DATA){head?.say('No auction is running','off');return page.replaceChildren(StatePanel({kind:'empty',title:'No auction is running',body:dates[event]}),h('p',null,h('a',{class:'ulink',href:auctionHref('Prepare',event)},'Get ready for the next one')));}
  const room=roomOf(event);if(moment!==null&&!room.feed){room.replay.pause();room.replay.go(moment);moment=null;}if(room.feed&&!room.feed.board)return waitFor(room);
  const mine=()=>ownRoom(teamId,room.feed),turn=()=>{if(page.isConnected)redrawAll();},made=mine()?draw(snapshot,teamId,room,dates[event],head,turn):drawPublic({snapshot,teamId,room,pub:room.pub,data:DATA,who:WHO,nextDate:dates[event],head,mine,turn});leave=made.leave;page.replaceChildren(...made.nodes);
 }
 /** Until the server has given a board there is nothing to draw. The page looks again by itself. */
 function waitFor(room){
  const say=h('div',null),tell=()=>{const f=room.feed;say.replaceChildren(StatePanel(f.note?{kind:'empty',title:'There’s no board yet',body:f.note}:f.lostAt!==null?{kind:'error',title:'The board couldn’t be read',body:'This page keeps trying.'}:{kind:'loading',title:'Reading the board…'}));};tell();
  page.replaceChildren(room.replay.strip(),say);let on=true;leave=room.replay.watch(()=>{if(!on||!say.isConnected)return false;if(room.feed.board){on=false;redrawAll();return false;}tell();return true;});
 }
 redrawAll();
 // A sign-in or a sign-out changes whose room this is at once, whether or not the replay is moving.
 const off=onWhose(()=>{if(!page.isConnected)return off();if(DATA)redrawAll();});
 return [page];
}
function nextDates(snapshot){
 const line=key=>{const r=snapshot.calendar?.rows.find(x=>x.season>snapshot.season&&x.key===key);return r?.start?'Next: '+EVENT_NAMES[key]+', '+whenLabel(r)+(r.basis==='rule'?', expected by league rule':'')+'.':'The next '+EVENT_NAMES[key]+' has no date yet.';};
 return {faa:line('freeAgentAuction'),era:line('expiredRookieAuction')};
}

function draw(snapshot,teamId,room,nextDate,head,turn){
 const {replay,feed=null}=room,season=DATA.season,faa=room.id==='faa',index=playerIndex(snapshot),stats=lastSeason(index,season),watch=watchlist(teamId),plan=privatePlan(teamId),me=()=>practiceOf(room,teamId);
 const alerts=h('div',{class:'ar-alerts-at'}),pinned=h('div',{class:'lr-pin'}),bar=h('div',{class:'ar-bar'}),ticker=createTicker(),notices=h('div',{class:'lr-notices'}),body=h('div',{class:'lr-main'}),rail=h('aside',{class:'lr-rail','aria-label':'My auction'}),tools=h('div',{class:'ar-views ar-tools'}),count=h('p',{role:'status',class:'muted cap'});
 let model=modelOf(room,teamId),drawnAt=0,signature='',sheet=null;
 const nameOf=id=>WHO.get(id)?.name??'Name not listed',posOf=id=>WHO.get(id)?.pos??null,placeOf=id=>[posOf(id)??'Position not listed',WHO.get(id)?.nfl?nflTeam(WHO.get(id).nfl):'FA'].join(' · ');
 const profile=(id,text,cls)=>h('button',{type:'button',class:cls,'data-fk':(cls==='linklike'?'q:':'p:')+id,on:{click:e=>openPlayerProfile(id,e.currentTarget,{snapshot})}},text);
 const Player=(id,{chip=true}={})=>h('span',{class:'dr-player'},chip&&posOf(id)?PositionChip(posOf(id)):null,index.byId.has(id)?profile(id,nameOf(id),'ubtn fo-player'):h('b',null,nameOf(id)));
 /** His name with his position and NFL team after it, as on the approved board. */
 const Name=id=>h('span',{class:'dr-player ar-name'},index.byId.has(id)?profile(id,nameOf(id),'ubtn fo-player'):h('b',null,nameOf(id)),h('span',{class:'ar-ps'},placeOf(id)));
 /** Says Practice beside anything practice made or changed; nothing beside what 2026 recorded. */
 const inPractice=id=>model.practiced.players.has(id),teamPractice=f=>model.practiced.teams.has(f),Mark=id=>inPractice(id)?practiceTag():null,TeamMark=f=>teamPractice(f)?practiceTag():null;
 const fresh=()=>{me().notices=[];me().refused=[];model=modelOf(room,teamId);};   // practice was switched or cleared: nothing "happened", so there is no news
 const Star=id=>{const b=h('button',{type:'button',class:'research-star','data-fk':'star:'+id,'aria-label':'Watchlist: '+nameOf(id),'aria-pressed':String(watch.has(id)),on:{click:()=>{watch.toggle(id);paint(true);}}},watch.has(id)?'★':'☆');return b;};
 /** What to show beside a player: while something this team sent on him isn't confirmed, that, and not a standing nobody has confirmed. */
 const shownStatus=p=>room.practice&&me().desk.waiting(teamId).some(r=>r.target===p.playerId)?WAITING:model.status(p);
 const left=p=>p.state==='open'?shortSpan(p.closesAt-model.now):p.state==='closing'?(takesBids(model,p)?CLOSING:'Waiting for MFL'):'No result',HOT=2*3600000;
 /** list: the rows he is shown with. When some of them have MFL's time and he doesn't, his own is marked. */
 const Left=(p,list=[])=>h('span',{class:'ar-left'+(p.state!=='open'?' is-ended':p.closesAt-model.now<HOT?' is-hot':'')},left(p),p.state==='open'&&!isMflTime(p)&&list.some(isMflTime)?h('small',null,'estimate'):null);
 // ---------- the one selected player ----------
 /** The player whose maximum is shown: the one the reader chose while he can still be bid on, or else the next to close that this team doesn't lead. */
 const selected=()=>{if(room.view==='nominate')return room.pool.now;const own=room.selected&&live(room.selected)?room.selected:null,open=model.board.open.filter(p=>p.state==='open');return own??(open.find(p=>model.status(p)==='Outbid')??open.find(p=>model.status(p)!=='Leading')??open[0])?.playerId??null;};
 const live=id=>{const p=model.board.byPlayer.get(id);return !!p&&(p.state==='open'||p.state==='closing');};
 const choose=id=>{if(room.view==='nominate')room.pool.chosen=id;else room.selected=id;paint(true);};
 const Pick=(id,label='Show my maximum for ')=>{const on=selected()===id;return h('button',{type:'button',class:'ar-pick','data-fk':'pick:'+id,'data-pick':id,'aria-label':label+nameOf(id),'aria-pressed':String(on),on:{click:()=>choose(id)}},h('span',{'aria-hidden':'true'},on?'●':'○'));};
 const Ppg=id=>{const x=stats.of(id);return x?.ppg===null||x?.ppg===undefined?h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},stats.known?'No games':'Not available')):halfUpText(x.ppg);};
 const lastText=id=>{const x=stats.of(id);return !stats.known?'Not available':!x||!x.games?'No games':halfUpText(x.ppg)+' PPG · '+plural(x.games,'game')+(x.rank?' · '+x.rank:'');};
 const rookie=id=>rookiePast(DATA.era.pool,season,snapshot.draft?.history,id);
 /** Turns columns on and off. The choice lasts while the site is open. */
 const Columns=list=>h('details',{class:'ar-menu is-end'},h('summary',{class:'ubtn sm','data-fk':'columns'},'Columns'),h('div',{class:'ar-menu-in'},list.map(([key,label])=>h('label',{class:'ar-check-row'},h('input',{type:'checkbox','data-fk':'col:'+key,id:'lr-col-'+key,checked:!room.hidden.has(key),on:{change:e=>{e.target.checked?room.hidden.delete(key):room.hidden.add(key);paint(true);}}}),label))));
 const starting=(id,nominate=false)=>startOn(model,{replay:DATA,player:id,who:WHO,nominate}),cantStart=(id,nominate=false)=>{const s=starting(id,nominate);return s.state==='no'?s:null;};
 /** The reason beside him before anything is pressed, or null. */
 const startText=(id,nominate=false)=>{const s=starting(id,nominate);return s.state==='yes'?null:s.code==='own_cut'?s.why.split('. ')[0]+'.':s.why;};
 /** His maximum, or none at all when this team may not go after him. */
 const mostFor=(id,to)=>{const no=cantStart(id);return no?.code==='own_cut'?{known:true,most:0,keep:null,reserve:null,needs:null,warn:null,...no}:mostOn(model,id,WHO,to);};
 /** Everything the room's pieces need. They read it; only this file changes it. */
 const c={snapshot,room,team:teamId,rules:AUCTION_RULES[room.id],faa,data:DATA,who:WHO,live:!!LIVE,season,stats,plan,watch,get model(){return model;},nameOf,posOf,placeOf,Name,Pick,Star,Ppg,Left,TeamMark,Columns,lastText,inPractice,rookie,say,selected,staleText:STALE,
  most:id=>mostFor(id),mostFor,starting,cantStart,startText,known:()=>!room.practice||me().desk.moneyKnown(teamId),waiting:()=>room.practice?me().desk.waiting(teamId):[],refused:()=>room.practice?me().refused:[],unlisted:()=>unlisted(),notNominated:()=>pool(model,{replay:DATA,who:WHO}).length,
  expiredFrom:id=>rookie(id).from,pastOf:id=>{const x=rookie(id);return x.from?'expired from '+fname(x.from)+(x.slot?' (drafted '+x.year+' '+x.slot+')':''):null;},Profile:id=>index.byId.has(id)?profile(id,'Profile','linklike'):h('span',{class:'muted'},'No profile'),
  marks:()=>feed?practiceTag():teamPractice(teamId)?practiceTag('Practice numbers, not '+season):null,canNominate:id=>room.lostAt===null&&!whyNotNominate(model,{replay:DATA,player:null,who:WHO})&&!cantStart(id,true),bid:(id,opener)=>bid(id,opener),nominate:(opener,id)=>nominate(opener,id),show:view=>show(view),paint:force=>paint(force),focusSort:key=>layout.querySelector('.sortbtn[data-k="'+key+'"]')?.focus()};

 // ---------- bid and nominate ----------
 /** The server version only: what has to be true before a bid can even be started. The owner's own view is read again first. The board isn't: it keeps the server's times,
  *  and the server checks every bid against MFL's list as it is then. Returns why not, or null. */
 async function notReady(){
  if(!feed||room.lostAt!==null)return null;me().notices=me().notices.filter(n=>!n.settled);await feed.readOwn();const own=feed.own(teamId);paint(true);
  if(!own)return ['Sign in as this team',feed.signedInAs()?'You’re signed in as '+fname(feed.signedInAs())+'. You can only act for your own team.':feed.why??'Your own team couldn’t be read. Try again in a moment.'];
  if(!own.actions.on)return ['Bids are paused',own.actions.why];
  return me().desk.waiting(teamId).length?['Not confirmed yet','Your last one isn’t confirmed. Check it before you bid or nominate again.']:null;
 }
 const send=(kind,id,amount)=>()=>me().desk.submit({id:requestId(),kind,team:teamId,target:id,amount}).then(r=>feed&&r.why?{...r,why:say(r)}:r);
 const after=r=>{if(!ownRoom(teamId,feed))return;if(r.step==='not_confirmed')me().waiting.push(r);else if(r.step==='refused'||r.step==='not_made')me().refused=[{at:r.at,target:r.target,why:r.why??'It wasn’t accepted.'},...me().refused].slice(0,10);paint(true);};
 const panel=more=>{feed?.watching(more.id);sheet=openBidPanel(c,{...more,after,onClose:()=>{sheet=null;feed?.watching(null);paint(true);}});};
 /** The panel opens wherever some amount could be taken, or might be. Where none could, the row already says why and this says it again. */
 async function bid(id,opener){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();if(room.lostAt!==null)return refuse('The board isn’t up to date',STALE,opener);const no=cantStart(id);if(no)return refuse('You can’t bid on him now',no.own?startText(id):say(no),opener);const p=model.board.byPlayer.get(id),held=model.mine.get(id),leads=model.status(p)==='Leading',open=room.practice?me().desk.waiting(teamId).find(r=>r.target===id):null;
  if(open)return refuse('Not confirmed yet','Your last one for '+nameOf(id)+' isn’t confirmed. Check it before you bid again.',opener);
  const least=(leads&&held?held.max:p.price)+model.rules.increment,shut=!takesBids(model,p)?whyNotBid(model,{replay:DATA,player:id,amount:least,who:WHO}):null;if(shut)return refuse('You can’t bid on him now',say(shut),opener);
  room.selected=id;paint(true);panel({id,least,held:held?.max??null,leads,opener,send:amount=>send('bid',id,amount)()});
 }
 async function nominate(opener,id){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();if(room.lostAt!==null)return refuse('The board isn’t up to date',STALE,opener);const why=whyNotNominate(model,{replay:DATA,player:null,who:WHO});if(why)return refuse('You can’t nominate now',say(why),opener);const no=cantStart(id,true);if(no)return refuse('You can’t nominate him',no.own?startText(id,true):say(no),opener);
  panel({id,least:model.rules.opening,nominate:true,opener,send:amount=>send('nominate',id,amount)()});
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
 /** Why this team can't bid or raise on him, or why that can't be confirmed, on his row before anything is pressed. The whole rule is under his maximum. */
 const shut=p=>{const why=takesBids(model,p)?startText(p.playerId):null;return why?h('small',{class:'ar-why'},why):null;};
 const Act=p=>{const s=model.status(p);return takesBids(model,p)?h('button',{type:'button',class:'ubtn sm ar-act','data-fk':'bid:'+p.playerId,'aria-label':(s==='Leading'?'Raise max: ':'Bid on ')+nameOf(p.playerId),disabled:!!cantStart(p.playerId),on:{click:e=>bid(p.playerId,e.currentTarget)}},s==='Leading'?'Raise max':'Bid'):null;};
 const steps=p=>h('ol',{class:'lr-steps'},[inPractice(p.playerId)?h('li',null,practiceTag('Practice, not the 2026 bidding')):null,...p.earlier.map(e=>h('li',null,when(e.nominatedAt)+' · nominated by '+fname(e.nominatedBy)+'. MFL dropped that nomination and recorded no reason.')),...p.steps.map(s=>h('li',null,h('span',{class:'muted'},when(s.at)+' · '),
   s.kind==='nominated'?['nominated by '+fname(s.team)+' at ',Money({value:s.price})]:s.kind==='lead'?[fname(s.team)+' took the lead at ',Money({value:s.price})]:['price went up to ',Money({value:s.price}),', '+fname(s.team)+' still leads',s.yours?'. Your bid pushed it there.':''])),p.wonAt?h('li',null,h('span',{class:'muted'},when(p.wonAt)+' · '),'won by '+fname(p.wonBy)+' for ',Money({value:p.amount})):null].filter(Boolean));
 /** How many bids he has had, his opening bid included. The number opens every one of them. */
 const Bids=(p,word='')=>h('button',{type:'button',class:'linklike','data-fk':'more:'+p.playerId,'aria-expanded':String(room.more.has(p.playerId)),'aria-label':plural(p.steps.length,'bid')+', price history of '+nameOf(p.playerId),on:{click:()=>{room.more.has(p.playerId)?room.more.delete(p.playerId):room.more.add(p.playerId);paint(true);}}},word?plural(p.steps.length,'bid'):String(p.steps.length));
 const Late=p=>model.early?.has(p.playerId)?h('small',null,'The board hasn’t caught up with your bid yet'):null;
 const targetOf=p=>{const t=plan.get(p.playerId);return t?.target?h('small',{class:'lr-target'},'Your target ',Money({value:t.target})):null;};
 /** Where this team stands on him, with its own maximum. In the record a leader's maximum isn't known, only that it is at least the price. */
 const You=p=>{const s=shownStatus(p),mine=model.mine.get(p.playerId);return h('span',{class:'lr-you ar-you'},s?StatusLabel(s):h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'No bid')),mine?h('small',null,'Your practice maximum ',Money({value:mine.max}),' · private'):s==='Leading'&&!feed?h('small',null,h('span',{'aria-hidden':'true'},'your max ≥ '),h('span',{class:'sr-only'},'your maximum is at least '),moneyExact(p.price)+' · private'):null,shut(p),Late(p));};
 const SORT={left:p=>p.closesAt,player:p=>nameOf(p.playerId),ppg:p=>stats.of(p.playerId)?.ppg??null,price:p=>p.price,leader:p=>fname(p.leader),bids:p=>p.steps.length,you:p=>['Leading','Outbid'].indexOf(model.status(p))+1||null};
 const passes=(p,filter)=>{const s=model.status(p);return filter==='all'||filter==='leading'&&s==='Leading'||filter==='outbid'&&s==='Outbid'||filter==='watch'&&watch.has(p.playerId);};
 const rowsNow=()=>{const v=SORT[room.sort.key]??SORT.left,sign=room.sort.dir==='desc'?-1:1;return model.board.open.filter(p=>passes(p,room.filter)&&(room.pos==='all'||posOf(p.playerId)===room.pos)&&(!room.query||searchKey(nameOf(p.playerId)).includes(room.query))).sort((a,b)=>{const x=v(a),y=v(b);return x===y?a.closesAt-b.closesAt:x===null?1:y===null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});};
 const SORTED={left:'bidding closes',player:'name',ppg:'last season’s points',price:'current bid',leader:'high bidder',bids:'bids',you:'your standing'};
 function nominateText(){const w=model.window,t=model.me;return w.phase==='before'?'Nominate · not open yet':w.phase==='over'?'Nominate · closed':w.most===Infinity?'Nominate · no limit today':faa?'Nominate · '+t.used+' of '+w.most+' used today':'Nominate · '+(t.used?'used in this window':'1 left in this window');}
 /** The filters with how many players each has, the way to nominate, and the columns. */
 function Pills(){
  const tally=f=>model.board.open.filter(p=>passes(p,f)).length,again=x=>()=>{room.filter=x;room.shown=PAGE;paint(true);};
  return h('div',{class:'ar-tools'},h('div',{class:'ar-pills',role:'group','aria-label':'Filter'},[['all','All players'],['leading','Leading'],['outbid','Outbid'],['watch','Watchlist']].map(([k,t])=>h('button',{type:'button',class:'ubtn sm','data-fk':'lr-filter:'+k,'aria-pressed':String(room.filter===k),on:{click:again(k)}},t+' · '+tally(k)))),
   h('span',{class:'ar-grow'}),
   h('button',{type:'button',class:'ubtn sm'+(model.window.key&&model.me.left>0?' pri':' ar-spent'),'data-fk':'lr-nominate',on:{click:()=>show('nominate')}},nominateText()),Columns([['ppg',stats.season+' PPG'],['leader','High bidder'],['bids','Bids'],['star','Watchlist']]));
 }
 function Open(){
  const list=rowsNow(),id=selected();count.textContent='';
  const title=SectionHead('Active auctions',[model.board.open.length+' open',list.length===model.board.open.length?null:list.length+' shown','sorted by '+SORTED[room.sort.key]+(room.sort.dir==='desc'?', high to low':''),id?'selected: '+nameOf(id):null].filter(Boolean).join(' · ')),below=[HowItWorks(c),Tracker(c)],strip=faa?null:WindowStrip(c);
  const board=()=>{
   if(!model.board.open.length)return [StatePanel({kind:'empty',title:model.window.phase==='before'?'The auction hasn’t opened yet':model.board.settled.length?'Nobody is open right now':'Nobody has been nominated yet'})];
   if(!list.length)return [StatePanel({kind:'empty',title:'No open players match'})];
   const page=list.slice(0,room.shown),rest=list.length-page.length,more=rest?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'lr-more',on:{click:()=>{room.shown+=40;paint(true);}}},'Show '+Math.min(40,rest)+' more')):null,hide=room.hidden,by=x=>({...x,sortable:true,sortValue:()=>0});
   const table=DataTable({caption:'Active auctions',tableClass:'dt-text dr-wide lr-board'+(faa?'':' is-era'),rows:page,sort:room.sort,onSort:sort=>{room.sort=sort;room.shown=PAGE;paint(true);c.focusSort(sort.key);},mineKey:p=>p.leader===teamId,rowClass:p=>p.playerId===id?'ar-sel':null,expand:p=>room.more.has(p.playerId)?steps(p):null,columns:[
    {key:'star',label:h('span',{class:'sr-only'},'Select and watch'),render:p=>h('span',{class:'ar-pickstar'},Pick(p.playerId),hide.has('star')?null:Star(p.playerId))},by({key:'player',label:'Player',id0:true,render:p=>h('span',null,Name(p.playerId),Mark(p.playerId),targetOf(p))}),
    ...(faa?[by({key:'ppg',label:stats.season+' PPG',num:true,render:p=>Ppg(p.playerId)})]:[{key:'from',label:'Expired from',render:p=>{const f=rookie(p.playerId).from;return f?team(f):null;}},{key:'salary',label:'Prior rookie salary',num:true,render:p=>{const v=rookie(p.playerId).salary;return v===null?h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'Not drafted here')):Money({value:v});}},by({key:'ppg',label:stats.season+' PPG',num:true,render:p=>Ppg(p.playerId)})]),
    by({key:'price',label:'Current bid',num:true,render:p=>h('b',null,Money({value:p.price}))}),by({key:'leader',label:'High bidder',render:p=>team(p.leader)}),by({key:'you',label:'You',render:You}),by({key:'bids',label:'Bids',num:true,render:p=>Bids(p)}),by({key:'left',...closesHead(page),num:true,render:p=>Left(p,page)}),{key:'act',label:h('span',{class:'sr-only'},'Bid'),render:Act}].filter(x=>x.key==='star'||!hide.has(x.key))});
   const cards=h('ul',{class:'lr-cards','aria-label':'Active auctions'},page.map(p=>h('li',{class:[p.leader===teamId?'is-mine':null,p.playerId===id?'ar-sel':null].filter(Boolean).join(' ')||null},h('div',{class:'lr-card-top'},Star(p.playerId),Name(p.playerId),Mark(p.playerId),h('b',{class:'lr-price'},Money({value:p.price}))),
    h('div',{class:'lr-card-mid'},team(p.leader),h('span',null,p.state!=='open'?null:muted(isMflTime(p)?'closes in ':'closes in about '),Left(p))),h('p',{class:'ar-card-facts'},stats.season+' PPG ',Ppg(p.playerId),' · ',Bids(p,'bids'),faa?null:[' · expired from ',rookie(p.playerId).from?fname(rookie(p.playerId).from):'not available']),h('div',{class:'lr-card-end'},You(p),targetOf(p),faa?h('button',{type:'button',class:'ubtn sm','data-fk':'max:'+p.playerId,'aria-label':'My max: '+nameOf(p.playerId),'aria-pressed':String(p.playerId===id),on:{click:()=>choose(p.playerId)}},'My max'):null,Act(p)),room.more.has(p.playerId)?steps(p):null)));
   return [table,cards,more,h('p',{class:'ar-foot'},(rest?rest+' more below. ':'')+(faa?'The current bid is public; “your max” is private to you. Bid placed isn’t won: you’ve won a player only when bidding closes and MFL records the win.'+(stats.through?' '+stats.season+' PPG is points for each week MFL scored him, regular season, Weeks 1 to '+stats.through+'.':''):'Your maximum is private to you. The original franchise bids on equal terms, and more points or a prior salary change nothing about who may bid.')+' '+closesNote(c))].filter(Boolean);
  };
  return [title,strip,Pills(),...board(),...below].filter(Boolean);
 }
 function Results(){
  const list=model.board.settled;const made=list.filter(p=>inPractice(p.playerId)).length;count.textContent=plural(list.length,'player')+' won so far'+(made?' · '+made+' from practice, not 2026':'');
  if(!list.length&&!model.board.noResult.length)return [StatePanel({kind:'empty',title:'Nobody has been won yet'}),Tracker(c)];
  return [Tracker(c),h('div',{class:'ar-block'},SectionHead('Every win','newest first')),DataTable({caption:'Players won so far',tableClass:'dt-text dr-wide',rows:list.slice(0,60),mineKey:p=>p.wonBy===teamId,columns:[{key:'player',label:'Player',id0:true,render:p=>h('span',null,Name(p.playerId),Mark(p.playerId))},{key:'team',label:'Won by',render:p=>model.past.has(p.playerId)?h('span',null,team(p.wonBy),StatusLabel('Not valid')):team(p.wonBy)},{key:'amount',label:'Price',num:true,render:p=>Money({value:p.amount})},{key:'at',label:'When',render:p=>when(p.wonAt)},{key:'years',label:'Contract',render:p=>model.past.has(p.playerId)?muted('None'):Years(p)??muted('1 year at first')}]}),
   list.length>60?Note('The latest 60 are here. Every win is under League results.'):null,model.board.noResult.length?Note(model.board.noResult.map(p=>nameOf(p.playerId)+(inPractice(p.playerId)?' (practice)':'')).join(', ')+': nominated, and MFL recorded no result.'):null].filter(Boolean);
 }
 function Activity(){
  const list=model.board.feed.slice(0,60);count.textContent='';
  return [MyActivity(c),SectionHead('Everything that happened','league-wide · newest first'),...(list.length?[h('ol',{class:'lr-feed'},list.map(e=>h('li',{class:e.team===teamId?'is-mine':null},h('span',{class:'muted lr-when'},when(e.at)),h('span',null,inPractice(e.playerId)?[practiceTag(),' ']:null,e.kind==='nominated'?[fname(e.team)+' nominated ',Player(e.playerId)]:e.kind==='lead'?[fname(e.team)+' leads for ',Player(e.playerId),' at ',Money({value:e.amount})]:e.kind==='raised'?[Player(e.playerId),' went up to ',Money({value:e.amount}),'. '+fname(e.team)+' still leads.'+(e.yours?' Your bid pushed it there.':'')]:[fname(e.team)+' won ',Player(e.playerId),' for ',Money({value:e.amount}),model.past.has(e.playerId)?'. It doesn’t count: past '+model.rules.rosterMost+' players.':'']))))]:[StatePanel({kind:'empty',title:'Nothing has happened yet'})])];
 }
 /** The nomination page and its side panel are drawn together, once for each redraw. */
 let page=null;const Nominate=()=>page??(page=NominatePage(c));
 const VIEW={open:Open,nominate:()=>[Nominate()[0]],results:Results,activity:Activity};

 // ---------- always in view ----------
 function nominationsText(){
  const w=model.window,t=model.me;if(w.phase==='before')return 'Opens '+when(w.next);if(w.phase==='over')return model.board.open.length?'Final bidding underway':'Closed';
  if(!faa)return 'Window '+w.number+' of '+model.rules.windows+' · '+(t.used?'used':'1 left')+' · '+spanText(w.to-model.now)+' to go';
  return w.most===Infinity?'Last day · '+t.used+' made, no limit':'Day '+w.number+' · '+t.used+' of '+w.most+' made · '+spanText(w.to-model.now)+' to go';
 }
 /** This team's nominations MFL has and the board hasn't listed yet. */
 const unlisted=()=>[...model.early??[]].filter(([,x])=>x.kind==='nominate');
 const known2=stand=>!!stand&&stand.available!==null,known=stand=>known2(stand)&&(!room.practice||me().desk.moneyKnown(teamId));
 const backup=()=>h('p',null,h('a',{class:'ulink',href:MFL_PAGES.auction.href,target:'_blank',rel:'noopener noreferrer'},'Classic MFL auction page (backup)'));
 function Rail(){
  const waiting=room.practice?me().desk.waiting(teamId):[];
  const box=waiting.length?h('section',{class:'lr-waiting'},h('h2',null,'Practice: not confirmed'),waiting.map(r=>h('div',null,h('span',null,({bid:'Your bid on ',nominate:'Your nomination of ',years:'The years for '})[r.kind]+nameOf(r.target)),settleButtons(r,me().desk,(x,found)=>{const text='Practice: '+nameOf(r.target)+': '+found;speak(text);me().notices.unshift({practice:true,settled:true,text});paint(true);})))):null;
  if(room.view==='nominate')return [box,Nominate()[1],backup()];
  return [box,...(faa?[MaximumCard(c)]:PlanningMoney(c)),OutbidTable(c),backup()];
 }
 function Notices(){return [staleLine(room,replay.clock.at),feed?behindLine(feed,replay.clock.at):null,feed?othersLine(feed.own(teamId)):null,...[...model.early??[]].slice(0,3).map(([id,x])=>aheadLine((x.kind==='nominate'?'your nomination of ':'your bid on ')+nameOf(id))),feed&&feed.own(teamId)?.actions.on===false?h('p',{class:'lr-notice is-out'},feed.own(teamId).actions.why):null,...newsFirst(me().notices.filter(n=>!n.practice||room.practice)).slice(0,3).map(n=>h('p',{class:'lr-notice'+(n.kind==='outbid'?' is-out':'')},n.text))].filter(Boolean);}

 // ---------- redraw only what moved ----------
 function paint(force=false){
  if(!ownRoom(teamId,feed))return whole.isConnected?turn():undefined;   // nothing of this owner's is worked out again once they've left
  const before=model;if(feed)for(const x of feed.news()){const text='Practice: '+({bid:'your bid on ',nominate:'your nomination of '})[x.kind]+nameOf(x.target)+': '+endedAs(x);me().notices.unshift({practice:true,settled:true,text});speak(text);force=true;}
  if(!force&&replay.clock.playing&&Date.now()-drawnAt<450)return;
  model=modelOf(room,teamId);const now=model.now;
  // going back in the replay takes the news back. The server version never goes back: each answer only corrects its clock, sometimes by a moment the other way
  if(!feed&&now<before.now)me().notices=[];let news=null;
  if(feed||now>before.now)for(const n of noticesBetween(before.board,model.board,teamId,{told:before.early,telling:model.early}).filter(n=>n.kind!=='lost')){   // a player somebody else won is in My activity as Not won
   const name=nameOf(n.playerId),made=!!feed||inPractice(n.playerId),text=(made?'Practice: ':'')+(model.past.has(n.playerId)&&n.kind==='won'?name+' would be past '+model.rules.rosterMost+' players on your roster, so that win isn’t valid.':n.kind==='outbid'?'You were outbid on '+name+'. The price is '+moneyExact(n.amount)+'.':'You won '+name+' for '+moneyExact(n.amount)+'.');
   me().notices.unshift({...n,practice:made,text});news=text;
  }
  if(news)speak(news);
  const sign=[feed?[feed.version,!!behindLine(feed,replay.clock.at),JSON.stringify(feed.own(teamId)),waitingText(),JSON.stringify([...model.early].map(([id,x])=>[id,x.status]))].join():'',model.board.feed.length,model.board.open.map(p=>left(p)).join(),nominationsText(),standSign(),room.lostAt===null?'':spanText(replay.clock.at-room.lostAt)].join('|');if(!force&&sign===signature)return;
  signature=sign;drawnAt=Date.now();
  keepPlace(whole,null,()=>{page=null;body.replaceChildren(...VIEW[room.view]());rail.replaceChildren(...Rail().filter(Boolean));alerts.replaceChildren(AlertsLine(c));pinned.replaceChildren(Band(c));bar.replaceChildren(PinnedBar(c));notices.replaceChildren(...Notices());});
  if(faa)ticker.draw(justWon(c));if(sheet)sheet.tell();const p=phaseText(c);head?.say(p.text,p.tone);head?.watching(feed?null:model.now);
 }
 /** This team's spots and money: when any of them moves, every row is drawn again without a reload. */
 const standSign=()=>{const s=model.me?.stand;return (s?JSON.stringify([s.size,s.withLeads,s.counts,s.available,s.unknown,model.range]):'');};
 const waitingText=()=>me().desk.waiting(teamId).map(r=>r.id+r.step+r.why).join();
 /** The board and its three other views. The nomination page is one step in from the board, with its own way back. */
 function Tools(){
  tools.replaceChildren(choice('Show','lr-view',[['open','Active auctions'],['results','Won so far'],['activity','My activity']],room.view==='nominate'?'open':room.view,v=>show(v),{hide:true}),...(room.view==='open'?[h('span',{class:'ar-grow'}),h('label',{class:'fo-field',for:'lr-search'},'Player',h('input',{id:'lr-search',type:'search',class:'field',autocomplete:'off',value:room.typed??'',on:{input:e=>{room.typed=e.target.value;room.query=searchKey(e.target.value);room.shown=PAGE;paint(true);}}})),
   pick('lr-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],room.pos,v=>{room.pos=v;room.shown=PAGE;paint(true);})]:[]));
 }
 function show(view){room.view=view;Tools();paint(true);const to=view==='nominate'?body.querySelector('h2'):tools.querySelector('[data-fk="lr-view:'+view+'"]');if(!to)return;if(view==='nominate')to.tabIndex=-1;to.focus({preventScroll:true});if(to.getBoundingClientRect().top<0)to.scrollIntoView();}
 const answers=h('div',{class:'lr-answers'}),Answers=()=>answers.replaceChildren(...(room.practice&&!feed?[pick('lr-answer','When I send',ANSWERS,room.answer,v=>{room.answer=v;}),h('button',{type:'button',class:'ubtn','data-fk':'lr-clear',on:{click:()=>{room.mine.delete(teamId);fresh();speak('Your practice bids are cleared.');paint(true);}}},'Clear my practice bids'),connectionButton(room,()=>paint(true))]:[]));
 const practice=h('label',{class:'lr-practice'},h('input',{type:'checkbox',id:'lr-practice',checked:room.practice,on:{change:e=>{room.practice=e.target.checked;room.lostAt=null;fresh();Answers();explain();paint(true);}}}),'Practice bids');
 const about=h('p',{class:'muted cap lr-about'}),explain=()=>{replay.practice(room.practice);about.textContent=feed?'Practice: a made-up auction with made-up players. Nothing goes to MFL.':room.practice?'Practice: your bids are played against how far the other teams really went in 2026. Anything marked Practice isn’t a 2026 result. Nothing goes to MFL.':'These are the real 2026 bids and results. Nothing here is live, and nothing is sent.';};
 const layout=h('div',{class:'lr-layout'},h('div',{class:'lr-work'},tools,count,body),rail),whole=h('div',{class:'ar-whole'},alerts,pinned,bar,faa?ticker.node:null,notices,layout);
 // The bar under the top edge shows only while the band itself is out of sight, so the same facts are never on screen twice.
 const seen=new IntersectionObserver(([e])=>{bar.classList.toggle('is-on',!e.isIntersecting&&e.boundingClientRect.top<0);},{rootMargin:'0% 0% 9999% 0%'});seen.observe(pinned);
 Tools();Answers();explain();
 const strip=feed?replay.strip():replay.strip(practice,answers);paint(true);
 const stop=replay.watch(()=>{if(!layout.isConnected)return false;paint();return ownRoom(teamId,feed);});
 return {nodes:[feed?null:h('p',{class:'lr-off'},h('b',null,'No auction is running now. '),nextDate),strip,about,whole].filter(Boolean),leave(){seen.disconnect();stop?.();}};
}

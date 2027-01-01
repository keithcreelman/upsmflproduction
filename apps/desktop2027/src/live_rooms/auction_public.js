// The auction room for anyone who isn't signed in as the team on screen: the board as the whole league can see it, and nothing that is one owner's own. It isn't
// the owner's page with parts hidden. It is worked out for nobody (no team, no bids, no plan), so there is nothing private in it to show, in the 2026 replay too.
import {h} from '../lib/dom.js';
import {halfUpText} from '../data/half_up.js';
import {keepPlace} from '../lib/keep_place.js';
import {DataTable} from '../components/table/table.js';
import {FranchiseCell,PositionChip} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {StatePanel} from '../components/state/state.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {Note} from '../screens/shared.js';
import {franchiseById} from '../data/sim_franchises.js';
import {playerIndex,searchKey} from '../data/player_index.js';
import {POSITIONS,plural,moneyExact,nflTeam} from '../format/index.js';
import {AUCTION_RULES} from './rules.js';
import {auctionAt,auctionFrom,publicModel,takesBids} from './auction_model.js';
import {lastSeason,shortSpan,rookiePast} from './auction_facts.js';
import {createTicker,justWon,Tracker,WindowStrip,SectionHead,phaseText,closesHead,closesNote,isMflTime,afterClose,dayAndTime,CLOSING} from './auction_parts.js';
import {when,choice,pick,behindLine} from './room_kit.js';

const fname=id=>franchiseById(id).name,team=id=>FranchiseCell({franchise:franchiseById(id)}),muted=t=>h('span',{class:'muted'},t),PAGE=16,HOT=2*3600000;
/** What a reader of the public board chooses. Nothing in it is about a team. */
export const publicChoices=()=>({view:'open',pos:'all',query:'',typed:'',more:new Set(),shown:PAGE,sort:{key:'left',dir:'asc'}});
/** The board at one moment, worked out for nobody. */
export const publicAt=({feed=null,data,id,now,who})=>publicModel(feed?auctionFrom({board:feed.board,own:null,team:null,now,who}):auctionAt({replay:data,id,team:null,now,who}));
/** Said to everyone who gets this page: what it leaves out, and who has it. */
export const publicWords=teamId=>'This is the public board, the same for the whole league. '+fname(teamId)+'’s maximums, bids, targets and alerts show only to its own signed-in owner.';

/** pub: this page's own choices. mine(): whether the reader has become the owner, and turn(): then draw the page again as the owner's. */
export function drawPublic({snapshot,teamId,room,pub,data,who,nextDate,head=null,mine,turn}){
 const {replay,feed=null,id}=room,faa=id==='faa',season=data.season,index=playerIndex(snapshot),stats=lastSeason(index,season),ticker=createTicker();
 const read=()=>publicAt({feed,data,id,now:feed?room.lostAt??replay.clock.at:replay.clock.at,who});
 let model=read(),signature='',drawnAt=0;
 const nameOf=p=>who.get(p)?.name??'Name not listed',posOf=p=>who.get(p)?.pos??null,placeOf=p=>[posOf(p)??'Position not listed',who.get(p)?.nfl?nflTeam(who.get(p).nfl):'FA'].join(' · ');
 const Press=p=>index.byId.has(p)?h('button',{type:'button',class:'ubtn fo-player','data-fk':'p:'+p,on:{click:e=>openPlayerProfile(p,e.currentTarget,{snapshot})}},nameOf(p)):h('b',null,nameOf(p));
 const Name=p=>h('span',{class:'dr-player ar-name'},Press(p),h('span',{class:'ar-ps'},placeOf(p))),Player=p=>h('span',{class:'dr-player'},posOf(p)?PositionChip(posOf(p)):null,Press(p));
 /** What the shared pieces read. No team, and none of this room's own things. */
 const c={room:{id},team:null,rules:AUCTION_RULES[id],faa,data,who,live:!!feed,season,stats,get model(){return model;},nameOf,posOf,placeOf,TeamMark:()=>null,inPractice:()=>false};
 const left=p=>p.state==='open'?shortSpan(p.closesAt-model.now):p.state==='closing'?(takesBids(model,p)?CLOSING:'Waiting for MFL'):'No result';
 const Left=(p,list=[])=>h('span',{class:'ar-left'+(p.state!=='open'?' is-ended':p.closesAt-model.now<HOT?' is-hot':'')},left(p),p.state==='open'&&!isMflTime(p)&&list.some(isMflTime)?h('small',null,'estimate'):null);
 const none=words=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},words)),Ppg=p=>{const x=stats.of(p);return Number.isFinite(x?.ppg)?halfUpText(x.ppg):none(stats.known?'No games':'Not available');},rookie=p=>rookiePast(data.era.pool,season,snapshot.draft?.history,p);
 const again=()=>paint(true),steps=p=>h('ol',{class:'lr-steps'},[...p.earlier.map(e=>h('li',null,when(e.nominatedAt)+' · nominated by '+fname(e.nominatedBy)+'. MFL dropped that nomination and recorded no reason.')),...p.steps.map(s=>h('li',null,muted(when(s.at)+' · '),
  s.kind==='nominated'?['nominated by '+fname(s.team)+' at ',Money({value:s.price})]:s.kind==='lead'?[fname(s.team)+' took the lead at ',Money({value:s.price})]:['price went up to ',Money({value:s.price}),', '+fname(s.team)+' still leads'])),p.wonAt?h('li',null,muted(when(p.wonAt)+' · '),'won by '+fname(p.wonBy)+' for ',Money({value:p.amount})):null].filter(Boolean));
 const Bids=(p,word='')=>h('button',{type:'button',class:'linklike','data-fk':'more:'+p.playerId,'aria-expanded':String(pub.more.has(p.playerId)),'aria-label':plural(p.steps.length,'bid')+', price history of '+nameOf(p.playerId),on:{click:()=>{pub.more.has(p.playerId)?pub.more.delete(p.playerId):pub.more.add(p.playerId);again();}}},word?plural(p.steps.length,'bid'):String(p.steps.length));

 // ---------- always in view ----------
 const cell=(label,value,note)=>h('div',null,h('small',null,label),h('strong',{class:'ar-figure'},value),note?h('span',{class:'ar-under'},note):null);
 function Band(){
  const w=model.window,open=model.board.open,p=open.filter(x=>x.state==='open').sort((a,b)=>a.closesAt-b.closesAt)[0]??null,ends=w.number?'ends in '+shortSpan(w.to-model.now)+(faa?' · midnight ET':' · '+dayAndTime(w.to)):w.phase==='before'?'opens '+dayAndTime(w.next):open.length?'Final bidding underway':'every auction resolved';
  return h('div',{class:'ar-band'+(faa?'':' is-era')},h('div',{class:'ar-next'},h('small',null,'Bidding closes next, '+(isMflTime(p)?'MFL’s time':'estimate')),p?h('div',{class:'ar-next-in'},h('strong',{class:'ar-clock'},shortSpan(p.closesAt-model.now)),h('span',null,h('b',null,nameOf(p.playerId)),' ',h('span',{class:'ar-ps'},placeOf(p.playerId)),h('span',{class:'ar-under'},'Current bid ',moneyExact(p.price),' · ',fname(p.leader)))):h('strong',{class:'ar-figure'},open.length?'Waiting for MFL':'None open'),open.length?h('span',{class:'ar-under ar-after'},afterClose(c)):null),
   cell('Active auctions',String(open.length),null),cell('Players won so far',String(model.board.settled.length),'since '+dayAndTime(model.event.opensAt)),cell(faa?'Nomination day':'Nomination window',w.number?faa?'Day '+w.number:w.number+' of '+c.rules.windows:w.phase==='before'?'Not open':'Closed',ends),faa?null:cell('Pool',String(data.era.pool.length),'confirmed'));
 }

 // ---------- the board ----------
 const SORT={left:p=>p.closesAt,player:p=>nameOf(p.playerId),ppg:p=>stats.of(p.playerId)?.ppg??null,price:p=>p.price,leader:p=>fname(p.leader),bids:p=>p.steps.length},SORTED={left:'bidding closes',player:'name',ppg:'last season’s points',price:'current bid',leader:'high bidder',bids:'bids'};
 const rowsNow=()=>{const v=SORT[pub.sort.key]??SORT.left,sign=pub.sort.dir==='desc'?-1:1;return model.board.open.filter(p=>(pub.pos==='all'||posOf(p.playerId)===pub.pos)&&(!pub.query||searchKey(nameOf(p.playerId)).includes(pub.query))).sort((a,b)=>{const x=v(a),y=v(b);return x===y?a.closesAt-b.closesAt:x===null?1:y===null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});};
 function Open(){
  const all=model.board.open,list=rowsNow(),strip=faa?null:WindowStrip(c),title=SectionHead('Active auctions',[all.length+' open',list.length===all.length?null:list.length+' shown','sorted by '+SORTED[pub.sort.key]+(pub.sort.dir==='desc'?', high to low':'')].filter(Boolean).join(' · '));
  if(!list.length)return [title,strip,StatePanel({kind:'empty',title:all.length?'No open players match':model.window.phase==='before'?'The auction hasn’t opened yet':model.board.settled.length?'Nobody is open right now':'Nobody has been nominated yet'}),Tracker(c)].filter(Boolean);
  const page=list.slice(0,pub.shown),rest=list.length-page.length,by=x=>({...x,sortable:true,sortValue:()=>0}),from=p=>rookie(p.playerId).from;
  const table=DataTable({caption:'Active auctions',tableClass:'dt-text dr-wide lr-board'+(faa?'':' is-era'),rows:page,sort:pub.sort,onSort:sort=>{pub.sort=sort;pub.shown=PAGE;again();whole.querySelector('.sortbtn[data-k="'+sort.key+'"]')?.focus();},expand:p=>pub.more.has(p.playerId)?steps(p):null,columns:[
   by({key:'player',label:'Player',id0:true,render:p=>Name(p.playerId)}),...(faa?[]:[{key:'from',label:'Expired from',render:p=>from(p)?team(from(p)):null},{key:'salary',label:'Prior rookie salary',num:true,render:p=>{const v=rookie(p.playerId).salary;return v===null?none('Not drafted here'):Money({value:v});}}]),by({key:'ppg',label:stats.season+' PPG',num:true,render:p=>Ppg(p.playerId)}),
   by({key:'price',label:'Current bid',num:true,render:p=>h('b',null,Money({value:p.price}))}),by({key:'leader',label:'High bidder',render:p=>team(p.leader)}),by({key:'bids',label:'Bids',num:true,render:p=>Bids(p)}),by({key:'left',...closesHead(page),num:true,render:p=>Left(p,page)})]});
  const cards=h('ul',{class:'lr-cards','aria-label':'Active auctions'},page.map(p=>h('li',null,h('div',{class:'lr-card-top'},Name(p.playerId),h('b',{class:'lr-price'},Money({value:p.price}))),h('div',{class:'lr-card-mid'},team(p.leader),h('span',null,p.state!=='open'?null:muted(isMflTime(p)?'closes in ':'closes in about '),Left(p))),
   h('p',{class:'ar-card-facts'},stats.season+' PPG ',Ppg(p.playerId),' · ',Bids(p,'bids'),faa?null:[' · expired from ',from(p)?fname(from(p)):'not available']),pub.more.has(p.playerId)?steps(p):null)));
  return [title,strip,table,cards,rest?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'lr-more',on:{click:()=>{pub.shown+=40;again();}}},'Show '+Math.min(40,rest)+' more')):null,h('p',{class:'ar-foot'},(rest?rest+' more below. ':'')+'Leading isn’t winning: a player is won only when bidding closes and MFL records the win. '+closesNote(c)),Tracker(c)].filter(Boolean);
 }
 function Results(){
  const list=model.board.settled,past=p=>model.past.has(p.playerId);if(!list.length&&!model.board.noResult.length)return [StatePanel({kind:'empty',title:'Nobody has been won yet'}),Tracker(c)];
  return [Tracker(c),h('div',{class:'ar-block'},SectionHead('Every win','newest first')),DataTable({caption:'Players won so far',tableClass:'dt-text dr-wide',rows:list.slice(0,60),columns:[{key:'player',label:'Player',id0:true,render:p=>Name(p.playerId)},{key:'team',label:'Won by',render:p=>past(p)?h('span',null,team(p.wonBy),h('small',{class:'lr-sub'},'Doesn’t count: past '+c.rules.rosterMost+' players')):team(p.wonBy)},{key:'amount',label:'Price',num:true,render:p=>Money({value:p.amount})},{key:'at',label:'When',render:p=>when(p.wonAt)}]}),
   list.length>60?Note('The latest 60 are here. Every win is under League results.'):null,model.board.noResult.length?Note(model.board.noResult.map(p=>nameOf(p.playerId)).join(', ')+': nominated, and MFL recorded no result.'):null].filter(Boolean);
 }
 function Activity(){
  const list=model.board.feed.slice(0,60);
  return [SectionHead('Everything that happened','league-wide · newest first'),list.length?h('ol',{class:'lr-feed'},list.map(e=>h('li',null,h('span',{class:'muted lr-when'},when(e.at)),h('span',null,e.kind==='nominated'?[fname(e.team)+' nominated ',Player(e.playerId)]:e.kind==='lead'?[fname(e.team)+' leads for ',Player(e.playerId),' at ',Money({value:e.amount})]:e.kind==='raised'?[Player(e.playerId),' went up to ',Money({value:e.amount}),'. '+fname(e.team)+' still leads.']:[fname(e.team)+' won ',Player(e.playerId),' for ',Money({value:e.amount}),model.past.has(e.playerId)?'. It doesn’t count: past '+c.rules.rosterMost+' players.':''])))):StatePanel({kind:'empty',title:'Nothing has happened yet'})];
 }
 const VIEW={open:Open,results:Results,activity:Activity};

 // ---------- the page ----------
 const pinned=h('div',{class:'lr-pin'}),behind=h('div',{class:'lr-notices'}),tools=h('div',{class:'ar-views ar-tools'}),body=h('div',{class:'lr-main'}),whole=h('div',{class:'ar-whole ar-public'},pinned,faa?ticker.node:null,behind,h('div',{class:'lr-work'},tools,body));
 function Tools(){
  tools.replaceChildren(choice('Show','lr-view',[['open','Active auctions'],['results','Won so far'],['activity','League activity']],pub.view,v=>{pub.view=v;Tools();again();tools.querySelector('[data-fk="lr-view:'+v+'"]')?.focus({preventScroll:true});},{hide:true}),...(pub.view==='open'?[h('span',{class:'ar-grow'}),
   h('label',{class:'fo-field',for:'lr-search'},'Player',h('input',{id:'lr-search',type:'search',class:'field',autocomplete:'off',value:pub.typed,on:{input:e=>{pub.typed=e.target.value;pub.query=searchKey(e.target.value);pub.shown=PAGE;again();}}})),pick('lr-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pub.pos,v=>{pub.pos=v;pub.shown=PAGE;again();})]:[]));
 }
 function paint(force=false){
  if(!force&&replay.clock.playing&&Date.now()-drawnAt<450)return;
  model=read();const late=feed?behindLine(feed,replay.clock.at):null,sign=[feed?.version,!!late,model.board.feed.length,model.window.key,shortSpan((model.window.to??model.now)-model.now),model.board.open.map(p=>left(p)).join()].join('|');if(!force&&sign===signature)return;
  signature=sign;drawnAt=Date.now();keepPlace(whole,null,()=>{pinned.replaceChildren(Band());behind.replaceChildren(...[late].filter(Boolean));body.replaceChildren(...VIEW[pub.view]());});
  if(faa)ticker.draw(justWon(c));const p=phaseText(c);head?.say(p.text,p.tone);head?.watching(feed?null:model.now);
 }
 replay.practice(false);Tools();
 const strip=replay.strip();paint(true);
 const stop=replay.watch(()=>{if(!whole.isConnected)return false;if(mine()){turn();return false;}paint();return true;});
 return {nodes:[feed?null:h('p',{class:'lr-off'},h('b',null,'No auction is running now. '),nextDate),strip,h('p',{class:'muted cap lr-about'},feed?'Practice: a made-up auction with made-up players.':'These are the real 2026 bids and results. Nothing here is live, and nothing is sent.'),h('p',{class:'lr-notice lr-public'},publicWords(teamId)),whole].filter(Boolean),leave(){stop?.();}};
}

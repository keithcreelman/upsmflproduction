// The pieces of the auction room as approved (AV1): the band that stays in view, the actions line, the players just won, the one maximum bid with its parts,
// the league-wide nomination tracker, this team's own activity and how it all works. Each draws from the room's model; none of them keeps or sends anything.
import {h} from '../lib/dom.js';
import {DataTable} from '../components/table/table.js';
import {FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {Label} from '../components/label/label.js';
import {Note} from '../screens/shared.js';
import {franchiseById} from '../data/sim_franchises.js';
import {plural,moneyExact,weekdayDateLabel} from '../format/index.js';
import {sectionHref} from '../components/kit/kit.js';
import {etDay,etClock} from '../live/when.js';
import {when,practiceTag} from './room_kit.js';
import {shortSpan,dueNow,tracker,maximumParts,ownActivity,pushedOver,pushedNote,leadsHeld,heldBasis,roomAtOpening} from './auction_facts.js';
import {takesBids} from './auction_model.js';
const fname=id=>franchiseById(id).name,team=id=>FranchiseCell({franchise:franchiseById(id)}),muted=(t,cls='')=>h('span',{class:('muted '+cls).trim()},t);
const clock=ms=>etClock(ms,ms).replace(':00 ',' ').replace(/^12 PM ET$/,'noon ET').replace(/^12 AM ET$/,'midnight ET'),dayName=d=>weekdayDateLabel(d).replace(/, \d{4}$/,'').replace(',',''),day=ms=>dayName(etDay(ms));
/** "Sat Jul 25": the auction runs inside one summer, so its days don't repeat the year. */
export {dayName};
export const dayAndTime=ms=>day(ms)+', '+clock(ms);
export const SectionHead=(title,note,...more)=>h('div',{class:'ar-head'},h('h2',null,title),note?h('span',{class:'ar-note'},note):null,more);
/** MFL closes the bidding. A signed-in owner in a live room gets MFL's own times. Any other time is the league's rule worked out from the public record, and is called an estimate. */
export const isMflTime=p=>p?.clock==='mfl';
/** The heading for the times in view: who they come from. When both kinds are there, each estimate is marked on its own row. */
export const closesHead=list=>({label:'Closes in',sub:!list.some(isMflTime)?'estimate':list.every(isMflTime)?'MFL’s time':'MFL’s time or estimate'});
export const CLOSING='Closing now, checking with MFL';
/** Said by the clock itself, because the two rooms differ: MFL still takes a bid after the time shown until it records the win, and the replay has no MFL to ask. */
export const afterClose=c=>c.live?'Bids are still taken after this time, until MFL records the win.':'In this replay, bids stop at this time.';
export const closesNote=c=>(c.model.board.open.some(isMflTime)?'Closing times are MFL’s own. One marked estimate is the league’s: ':'Closing times are estimates: ')+c.rules.clock/3600000+' hours after the leader last changed. A raise that doesn’t change the leader doesn’t restart the clock. '+(c.live?'After that time bids are still taken until MFL records the win.':'In this replay no bids are taken after that time; in a live auction they are, until MFL records the win.');
/** "≤ $8,000". Read out as "At most". */
export const AtMost=value=>h('span',{class:'ar-most'},h('span',{'aria-hidden':'true'},'≤ '),h('span',{class:'sr-only'},'At most '),moneyExact(value));
/** Whose figure the maximum is. The 2026 record isn't MFL's own money check, and even a live figure is only what this page knows until the server checks the bid. */
export const mostBasis=c=>c.live?'from this board; the server checks every bid':c.season+' replay estimate';
const newestLead=(a,b)=>a.closesAt-b.closesAt;

/** Where the auction is, in the words for the badge beside the title: {text, tone}. A day number never says how long the auction runs. */
export function phaseText(c){
 const w=c.model.window,open=c.model.board.open.length,from=c.live?'Practice':c.season+' replay',say=(t,on=true)=>({text:from+' · '+t,tone:on?'on':'off'});
 if(w.phase==='before')return say('not open yet',false);if(w.phase==='over')return open?say('final bidding underway'):say('every auction resolved',false);
 return say(c.faa?(w.phase==='final'?'day '+w.number+', final nomination day':'day '+w.number):'window '+w.number+' of '+c.rules.windows);
}

// ---------- the actions line ----------
export function AlertsLine(c){
 const d=dueNow(c.model);
 return h('section',{class:'ar-alerts','aria-label':'Alerts for this auction'},h('b',null,'Alerts'),d.due?h('span',{class:'ar-due'},h('b',{class:'ar-count'},String(d.due)),d.text):h('span',{class:d.tone==='done'?'ar-done':null},d.text),
  d.spots?h('span',{class:'muted'},'Roster construction: ',h('b',null,d.spots==='none'?'no lineup spot open':d.spots+' still open'),' · information, not an action'):null,
  c.faa||c.model.window.phase==='before'||c.model.window.phase==='over'||c.model.me.used?null:h('span',{class:'muted'},'Update, not counted: you may nominate one expired rookie in this window (ends '+dayAndTime(c.model.window.to)+')'),
  h('span',{class:'muted'},d.updates?'Updates, not counted: '+plural(d.updates,'outbid update'):'No updates'));
}

// ---------- the band ----------
/** Everything the band and the bar under the page's top edge say, worked out once so they can't differ. */
export function bandFacts(c){
 const m=c.model,w=m.window,board=m.board,next=board.open.filter(p=>p.state==='open').sort(newestLead)[0]??null,count=s=>board.open.filter(p=>m.status(p)===s).length,own=c.unlisted().filter(([,x])=>x.status==='Leading').length;
 const id=c.selected(),most=id?c.most(id):null,due=dueNow(m);
 const nominate=w.phase==='before'?{value:'Not open',note:'opens '+dayAndTime(w.next)}:w.phase==='over'?{value:'Closed',note:board.open.length?'Final bidding underway':'every auction resolved'}
  :w.most===Infinity?{value:m.me.used+' made',note:'final day, no limit · ends in '+shortSpan(w.to-m.now)}:{value:m.me.used+' of '+w.most,note:c.faa?'next window in '+shortSpan(w.to-m.now)+' · midnight ET':'optional · no fine'};
 return {next,leading:count('Leading')+own,outbid:count('Outbid'),open:board.open.length,won:board.settled.length,nominate,id,most,known:id!==null&&!!most?.known&&c.known(),range:rangeOf(c,most),due};
}
const cell=(label,value,note,cls)=>h('div',{class:cls??null},h('small',null,label),h('strong',{class:'ar-figure'},value),note?h('span',{class:'ar-under'},note):null);
/** Where the 2026 record can't say when a salary changed, the maximum is a range and says so. */
export const rangeOf=(c,most)=>most?.code==='unsure'&&c.known()?moneyExact(most.low)+' to '+moneyExact(most.high):null;
/** The maximum for the selected player, or why there is no figure. */
const Most=f=>!f.id?'No player':!f.known?f.range??'Not verified':f.most.code?'None now':AtMost(f.most.most);
export function Band(c){
 const f=bandFacts(c),m=c.model,w=m.window,p=f.next,standing=p?m.status(p):null;
 const first=h('div',{class:'ar-next'},h('small',null,'Bidding closes next, '+(isMflTime(p)?'MFL’s time ':'estimate '),h('span',{class:'ar-chip'},'Pinned while you scroll')),p?h('div',{class:'ar-next-in'},h('strong',{class:'ar-clock'},shortSpan(p.closesAt-m.now)),h('span',null,h('b',null,c.nameOf(p.playerId)),' ',h('span',{class:'ar-ps'},c.placeOf(p.playerId)),h('span',{class:'ar-under'},'Current bid ',moneyExact(p.price),' · ',standing==='Leading'?'Leading':fname(p.leader)))):h('strong',{class:'ar-figure'},f.open?'Waiting for MFL':'None open'),f.open?h('span',{class:'ar-under ar-after'},afterClose(c)):null);
 const cells=[first,cell('Active auctions',String(f.open),'Leading '+f.leading+' · Outbid '+f.outbid)];
 if(c.faa)cells.push(cell('Players won so far',String(f.won),'since '+dayAndTime(m.event.opensAt)),cell('Nominations today',f.nominate.value,f.nominate.note),
  cell('Maximum bid'+(f.id?' · '+c.nameOf(f.id):''),Most(f),f.known&&!f.most.code?[h('b',{class:'ar-upper'},'upper bound'),' · '+mostBasis(c)]:f.id?(f.known?'see why under Maximum bid':f.range?'not certain at this moment':'something isn’t confirmed'):'choose one below'));
 else cells.push(cell('Nomination window',w.number?w.number+' of '+c.rules.windows:w.phase==='before'?'Not open':'Closed',w.number?'ends in '+shortSpan(w.to-m.now)+' · '+dayAndTime(w.to):f.nominate.note),cell('Your nomination',w.number?f.nominate.value:'None due',w.number?f.nominate.note:'optional · no fine'),
  cell('Pool',String(c.data.era.pool.length),'confirmed · '+c.notNominated()+' not yet nominated'));
 return h('div',{class:'ar-band'+(c.faa?'':' is-era')},c.marks(),cells);
}
/** The same facts in one line at the top of the window once the band has scrolled away. On a phone it keeps the clock, the maximum and the bid button. */
export function PinnedBar(c){
 const f=bandFacts(c),m=c.model,w=m.window,b=(value,text,cls)=>h('div',{class:cls??null},h('b',null,value),h('span',null,text)),sel=f.id?m.board.byPlayer.get(f.id):null,open=takesBids(m,sel);
 return h('div',{class:'ar-bar-in'},b(f.next?shortSpan(f.next.closesAt-m.now):'None',f.next?'closes next'+(isMflTime(f.next)?'':', estimate')+' · '+c.nameOf(f.next.playerId):'closing next','is-next'),b(String(f.open),'active · Leading '+f.leading+' · Outbid '+f.outbid,'is-wide'),
  c.faa?b(f.nominate.value,'nominations today','is-wide'):b(w.number?w.number+' of '+c.rules.windows:'Closed','nomination window · yours '+f.nominate.value,'is-wide'),
  c.faa?h('div',{class:'is-most'},h('b',null,Most(f)),h('span',null,f.id?'maximum bid · '+c.nameOf(f.id)+' ':'',f.known&&!f.most.code?h('b',{class:'ar-upper'},'upper bound'):null)):null,
  h('div',{class:'is-wide'},h('b',null,'Alerts'),h('span',null,f.due.due?plural(f.due.due,'action')+' required':'no actions required')),
  f.id&&c.room.view==='nominate'?h('button',{type:'button',class:'ubtn pri ar-bar-bid','data-fk':'bar-nom',disabled:!c.canNominate(f.id),on:{click:e=>c.nominate(e.currentTarget,f.id)}},'Nominate · '+c.nameOf(f.id)):f.id&&open?h('button',{type:'button',class:'ubtn pri ar-bar-bid','data-fk':'bar-bid',disabled:!!c.cantStart(f.id),on:{click:e=>c.bid(f.id,e.currentTarget)}},(m.status(sel)==='Leading'?'Raise max':'Bid')+' · '+c.nameOf(f.id)):null,h('span',{class:'ar-pinned','aria-hidden':'true'},'Pinned'));
}

// ---------- just won ----------
/** A strip that moves by itself, with a button to stop it. It never moves for a reader who asked for less motion. */
export function createTicker(){
 const track=h('div',{class:'ar-tick-track'}),view=h('div',{class:'ar-tick-view'},track),button=h('button',{type:'button',class:'ar-tick-stop','data-fk':'ticker'},'Pause'),node=h('section',{class:'ar-tick','aria-label':'Just won'},h('b',null,'Just won'),view,button);
 let shown='',run=null,stopped=false;
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.upsMotion==='reduced';
 const label=()=>{button.textContent=stopped?'Play':'Pause';button.setAttribute('aria-label',(stopped?'Play':'Pause')+' the moving list of players just won');};
 const hold=on=>{if(!run)return;on||stopped?run.pause():run.play();};
 button.addEventListener('click',()=>{stopped=!stopped;label();hold(false);});for(const [ev,on] of [['pointerenter',true],['pointerleave',false],['focusin',true],['focusout',false]])view.addEventListener(ev,()=>hold(on));label();
 return {node,draw(items){
  const key=items.map(i=>i.key).join();if(key===shown&&key)return;shown=key;const at=run&&run.currentTime!==null?run.currentTime:0;run?.cancel();run=null;
  const list=hidden=>h('ul',{'aria-hidden':hidden?'true':null},items.map(i=>h('li',null,h('b',null,i.name),' '+i.text)));
  track.replaceChildren(items.length?list(false):muted('Nobody has been won yet'));const moves=items.length>2&&!calm();button.hidden=!moves;if(!moves)return;
  requestAnimationFrame(()=>{const wide=track.firstChild?.getBoundingClientRect().width;if(!wide||!track.isConnected||!track.animate||shown!==key)return;track.append(list(true));run=track.animate([{transform:'translateX(0)'},{transform:'translateX(-50%)'}],{duration:wide*28,iterations:Infinity});run.currentTime=at%(wide*28);if(stopped)run.pause();});
 }};
}
export const justWon=c=>c.model.board.settled.filter(p=>!c.model.past.has(p.playerId)).slice(0,14).map(p=>({key:p.playerId+p.amount,name:c.nameOf(p.playerId)+(c.inPractice(p.playerId)?' (practice)':''),text:(c.posOf(p.playerId)??'')+' · '+moneyExact(p.amount)+' · '+fname(p.wonBy)}));

// ---------- the one maximum ----------
const line=(label,value,note)=>h('div',null,h('dt',null,label,note?h('small',null,note):null),h('dd',null,value));
const least=label=>[label,' ',h('b',{class:'ar-least'},'at least')];
/** How the maximum is made up, as lines that add up to it. */
export function MaximumLines(c,id){
 const x=maximumParts(c.model,id,c.who),less=v=>v?'−'+moneyExact(v):moneyExact(0);if(!x)return null;
 return [h('dl',{class:'ar-kv'},line(c.season+' cap ceiling',moneyExact(x.limit)),line(least('Current cap commitments'),less(x.spent),'Roster salaries and adjustments. Injured reserve counts half; taxi counts nothing.'),
  line(least('Private maximum commitments'),less(x.held),x.heldOn?heldBasis(x.heldOn,x.heldAtPrice,c.live,c.season):'You lead nobody else'),
  line('Required roster reserves',less(x.reserve),x.keep?moneyExact(c.rules.reserve)+' for each of '+plural(x.keep,'spot')+' still owed after him':'No spot is still owed after him'),
  line('Remaining roster requirements',x.needs?x.needs+' open':'Lineup can be filled',c.rules.rosterLeast+' players at the close'),line('Effect of getting him','',x.effect),
  h('div',{class:'is-total'},h('dt',null,'Maximum bid'),h('dd',null,AtMost(x.most)))),WhatIf(c,id)];
}
/**
 * The owner's own what-if, kept apart from the rule: 27 sets the maximum, a larger roster never does. It opens on 27 and says so in words, with no second figure
 * until the owner picks one.
 */
function WhatIf(c,id){
 const least=c.rules.rosterLeast,text=h('p',{class:'muted cap',role:'status'}),tell=()=>{const to=c.room.whatIf,m=to?c.mostFor(id,to):null;text.replaceChildren(!m?least+' players at the close is the rule, and it sets your maximum.':m.code||!m.known?m.why:h('span',null,'For '+to+' players, '+moneyExact(m.reserve)+' would be kept back, which leaves at most '+moneyExact(m.most)+' for him. Only a what-if: your maximum stays as above.'));};tell();
 return h('div',{class:'ar-whatif'},h('label',{class:'fo-field'},'My own what-if roster',h('select',{class:'field','data-fk':'whatif:'+id,'data-no-record':'',on:{change:e=>{c.room.whatIf=Number(e.target.value)||null;tell();}}},[['',least+' (the rule)'],...Array.from({length:c.rules.rosterMost-least},(_,i)=>[least+1+i,least+1+i+' players'])].map(([v,t])=>h('option',{value:v,selected:v===(c.room.whatIf??'')},t)))),text);
}
export const HOLD_RULE='Your private maximum counts in full on every auction where you’re Leading. It’s released when you’re outbid or the auction resolves, and a raise replaces it rather than adding to it.';
export function MaximumCard(c){
 const id=c.selected(),most=id?c.most(id):null,known=!!most?.known&&c.known(),range=rangeOf(c,most),why=!id?'Choose a player on the board to see your maximum for him.':range?most.why:!known?'Affordability: Not verified. '+(c.waiting().length?'Something you sent isn’t confirmed yet.':most?.why??'A figure is missing.'):most.code?c.say(most):null;
 return h('section',{class:'ar-maximum'},SectionHead('Maximum bid','selected player · one figure',c.TeamMark(c.team)),id?h('div',{class:'ar-card'},h('small',null,c.nameOf(id)+' · '+(c.posOf(id)??'position not listed')+' · '+c.season+' cap'),h('strong',null,!known?range??'Not verified':most.code?'None now':AtMost(most.most)),why?h('span',{class:'ar-why'},why):h('b',{class:'ar-upper'},'upper bound · '+(c.live?'the server checks every bid against MFL':'historical replay estimate, not an allowance'))):h('p',{class:'muted'},why),
  most?.warn&&known?h('p',{class:'ar-why'},most.warn):null,known&&!most.code&&c.starting(id).code==='under_least'?h('p',{class:'ar-why'},c.startText(id)):null,
  known&&!most.code?h('details',{class:'ar-parts'},h('summary',null,'Details: cap commitments, private maximums, reserves, roster requirements, effect of this player'),MaximumLines(c,id),h('p',{class:'muted cap'},HOLD_RULE)):null);
}
export function OutbidTable(c){
 const rows=c.model.board.open.filter(p=>c.model.status(p)==='Outbid');
 return h('section',{class:'ar-outbid'},SectionHead('Outbid · '+rows.length,'outbid updates · optional · not counted in Alerts'),rows.length?DataTable({caption:'Players you were outbid on',tableClass:'dt-text ar-small',rows,rowClass:p=>p.playerId===c.selected()?'ar-sel':null,columns:[{key:'player',label:'Player · now leading',id0:true,render:p=>h('span',{class:'ar-out-name'},c.Pick(p.playerId),h('span',null,c.Name(p.playerId),h('small',null,fname(p.leader)),c.starting(p.playerId).state==='yes'?null:h('small',{class:'ar-why'},c.cantStart(p.playerId)?'You can’t bid on him: see his maximum':'Can’t confirm a bid: see his maximum')))},{key:'price',label:'Current bid',num:true,render:p=>Money({value:p.price})},{key:'left',...closesHead(rows),num:true,render:p=>c.Left(p,rows)}]}):h('p',{class:'muted'},'You aren’t outbid on anyone open.'),
  c.faa?h('p',{class:'muted cap'},'Select one to see your maximum bid for him. A fact, not advice.'):null);
}
/** The room this team takes into the Free Agent Auction. The replay has that auction's own record, so it can say what it came to; a live auction has no salaries to work it out from. */
function openingRoom(c){
 const label='Projected '+c.season+' room at the Free Agent Auction opening',x=c.live?null:roomAtOpening(c.data,c.team,c.who);
 if(c.live)return line(label,muted('Not available'),'Salaries aren’t read during the Expired Rookie Auction, so this can’t be worked out until the Free Agent Auction opens.');
 if(!x||x.room===null)return line(label,muted('Not available'),'A salary on your roster that day isn’t on record.');
 return line(label,x.room<0?moneyExact(-x.room)+' over the cap':AtMost(x.room),'What the '+c.season+' record shows for '+dayAndTime(x.at)+', with your wins here and every move after them. Nobody knew it at this point in the replay.'+(c.room.practice?' Your practice isn’t in it.':''));
}
/** The Expired Rookie Auction has no ceiling, so there is no maximum: what a win means instead, as facts. */
export function PlanningMoney(c){
 const t=c.model.me,held=leadsHeld(c.model);
 return [h('section',{class:'ar-planning'},SectionHead('Planning money','facts, not limits',c.TeamMark(c.team)),h('p',{class:'muted'},'During this auction there’s no cap ceiling, roster limit or minimum-roster reserve. A projected shortfall never blocks a bid.'),
  h('dl',{class:'ar-kv'},line('Won so far',moneyExact(t.wonFor),plural(t.won.length,'player')),line(least('Your leading bids'),moneyExact(held.total),held.on?heldBasis(held.on,held.atPrice,c.live,c.season,'leading auction'):'You lead nobody'),line(c.season+' salary already committed',muted('Not available'),'The saved record has no salaries for these days'),openingRoom(c),line('Future seasons',h('a',{class:'ulink',href:sectionHref('front-office','Decisions & Cap Plan')},'Front Office › Decisions & Cap Plan'))),h('p',{class:'muted cap'},'Every win here is kept until the Free Agent Auction closes, so it goes into that auction as a fixed commitment.')),
  h('section',{class:'ar-ifwin'},SectionHead('If you win'),h('dl',{class:'ar-kv'},...ERA_WIN(c).map(([k,v])=>line(k,v))))];
}
export const ERA_WIN=c=>[['Contract','1-year Auction at the bid'],['Two or three years','By the September contract deadline'],['Based on','The winning bid'],['Retention','Until the Free Agent Auction closes'],['Trade with an extension','Not while his years can still be set']];

// ---------- the tracker ----------
const NEED=(x,used,w)=>x.need===null?muted('Not verified'):x.need.state==='made'?muted('Made'):x.need.state==='open'?x.need.left+' not yet made · deadline midnight ET':muted('Optional: can field a lineup');
/** What is left of the window that is open, said beside the title. */
const timeLeft=(w,now,faa)=>w.key?(!faa?'window '+w.number+' ends in ':'today’s nominations end in ')+shortSpan(w.to-now):w.phase==='over'?'nominations are closed':'nominations aren’t open yet';
/** The one league-wide tracker: nominations, allowance, time left, and what each team has won and paid. Never a maximum, and never what a team has out in open bids. */
export function Tracker(c){
 const m=c.model,w=m.window,rows=tracker(m),mine=x=>x.team===c.team,name={key:'team',label:'Franchise',id0:true,render:x=>h('span',null,team(x.team),c.TeamMark(x.team))},num=(key,label,render)=>({key,label,num:true,render}),wins=[num('won','Players won',x=>String(x.won)),num('wonFor','Winning bids',x=>Money({value:x.wonFor}))];
 if(!c.faa){
  const windows=Array.from({length:c.rules.windows},(_,i)=>({key:'w'+(i+1),label:'W'+(i+1),num:true,render:x=>w.phase==='over'||w.number>i?(x.byWindow[i]?String(x.byWindow[i]):h('span',null,h('span',{'aria-hidden':'true'},'·'),h('span',{class:'sr-only'},'None'))):muted('Not open','ar-later')}));
  return h('section',{class:'ar-tracker'},SectionHead('Nomination tracker','league-wide · public facts · all nominations optional · '+timeLeft(w,m.now,false)),DataTable({caption:'Nominations by team and window',tableClass:'dt-text dr-wide ar-track is-w'+(w.number||'none'),rows,mineKey:mine,columns:[name,...windows,num('made','Completed',x=>String(x.made)),num('left','Left this window',x=>w.key?String(x.left):muted('Closed')),num('leading','Leading now',x=>String(x.leading)),...wins]}),
   h('p',{class:'ar-foot'},(w.number?'Window '+w.number+' of '+c.rules.windows+' is current'+(w.number<c.rules.windows?'; window '+(w.number+1)+' opens '+dayAndTime(w.to):', the last one')+'. ':'')+'At most one nomination for each team in a window; none required, no fines. After window '+c.rules.windows+' the event shows ',h('b',null,'Final bidding underway'),'. Maximums, targets and plans never appear.'));
 }
 const last=m.event.lastNominationDay;
 return h('section',{class:'ar-tracker'},SectionHead('Nomination tracker','league-wide · public facts at '+when(m.now)+' · '+timeLeft(w,m.now,true)+' · not a compliance verdict'),DataTable({caption:'Nominations and wins by team',tableClass:'dt-text dr-wide ar-track',rows,mineKey:mine,columns:[name,num('made','Completed since '+day(m.event.opensAt).replace(/^\w+ /,''),x=>String(x.made)),num('used','Today',x=>!w.key?muted('Closed'):w.most===Infinity?String(x.used):x.used+' of '+w.most),num('left','Allowance left today',x=>!w.key?muted('Closed'):x.left===Infinity?'No limit':String(x.left)),
   {key:'need',label:'Today’s required '+c.rules.nominations,render:x=>!w.key?muted('Closed'):NEED(x)},...wins]}),
  h('p',{class:'ar-foot'},w.phase==='open'?'Next nomination window: '+day(w.to)+' from midnight ET ('+shortSpan(w.to-m.now)+'). ':w.phase==='before'?'Nominations open '+dayAndTime(w.next)+'. ':'','Required: '+c.rules.nominations+' for each Eastern day until a team can field a lineup; optional after that, and never more than '+c.rules.nominations+'. ',last?'Final nomination day '+dayName(last)+': the maximum is waived, so extra nominations that day are optional. ':'','After nominations close, the event shows ',h('b',null,'Final bidding underway'),' until every player auction resolves. Penalties and rulings are separate, in ',h('a',{class:'ulink',href:sectionHref('front-office','Adjustments & Penalties')},'Adjustments & Penalties'),'.'));
}
/** W1 to W6 and what comes after, with the one that is open now. */
export function WindowStrip(c){
 const {event,window:w,now}=c.model,step=c.rules.window,short=ms=>day(ms).split(' ')[0]+' '+clock(ms).replace(' ET','');
 return h('ol',{class:'ar-windows','aria-label':'Nomination windows'},Array.from({length:c.rules.windows},(_,i)=>{const from=event.opensAt+i*step,state=now>=from+step?'past':now>=from?'now':'next';return h('li',{class:'is-'+state,'aria-current':state==='now'?'step':null},h('b',null,'Window '+(i+1)),h('span',null,short(from)+' – '+(day(from)===day(from+step)?clock(from+step).replace(' ET',''):short(from+step))),state==='now'?h('span',{class:'ar-now'},'now'):null);}),
  h('li',{class:w.phase==='over'?'is-now':'is-next'},h('b',null,'Then'),h('span',null,c.live?'Final bidding underway until MFL closes each one':'Final bidding underway to the estimated closing times')));
}

// ---------- how it works, and this team's own activity ----------
export const HowItWorks=c=>h('details',{class:'ar-how'},h('summary',null,'How this works: bidding clocks, private maximums, what counts as winning'),h('ul',null,[
 'Bidding stays open '+c.rules.clock/3600000+' hours after the last change of leader. MFL runs the clock. When you’re signed in during an auction, the time here is MFL’s own; anywhere else it’s the league’s estimate and says so.',
 'You enter a private maximum. MFL raises your bid in steps of '+moneyExact(c.rules.increment)+' only as far as it has to. Nobody else sees your maximum, and this site never shows anyone else’s.',HOLD_RULE,
 'Bid placed isn’t a win. You’ve won a player only when bidding closes and MFL records the win.','If MFL doesn’t answer, the bid reads Not confirmed. It’s never sent again by itself, because that could place a second bid.',
 c.faa?'A team can hold up to '+c.rules.rosterMost+' players during the auction and at least '+c.rules.rosterLeast+' when it closes. The cap is '+moneyExact(c.rules.capLimit)+', and each team has to reach '+moneyExact(c.rules.capFloor)+' at some point.':'This auction has no cap ceiling or roster limit. A win is kept until the Free Agent Auction closes.'].map(t=>h('li',null,t))));
const WORD={nominated:['auctionSubmission','nominated'],placed:['auctionSubmission','placed'],outbid:['auctionPosition','outbid'],won:['auctionPosition','won'],notWon:['auctionPosition','notWon'],notConfirmed:['auctionSubmission','notConfirmed'],notChanged:['auctionSubmission','notChanged'],leading:['auctionPosition','leading']};
export const StatusWord=w=>Label({family:WORD[w][0],value:WORD[w][1]});
const KEY=[['nominated','MFL shows your nomination (your opening bid)'],['placed','MFL read your bid back. Not a win'],['leading','You hold the public current bid now'],['outbid','Someone else holds it'],['won','Bidding closed and MFL recorded the win'],['notWon','Bidding closed with another winner'],['notConfirmed','No read-back yet; never sent again by itself'],['notChanged','Refused, with the reason']];
const NOTICES=[['Outbid','Optional','On','Site · phone'],['Leading again, or Bid placed confirmed','Optional','Off','Site'],['Won, with the contract written','Optional','On','Site · phone'],['Bidding closes soon on a player you lead or bid on','Optional','On, 2 hours before','Site · phone'],['Nomination required and not yet made today','Required while unmet','Always','Alerts · site · phone'],['Official compliance deadline, such as last cuts','Required while unmet','Always','Alerts · site · phone'],['New nominations','Optional','Off','Site'],['Event opening and completion','Optional','On','Site · Discord'],['Contract deadline on a win','Optional','On, 7 days before','Site · phone'],['Something you sent isn’t confirmed','Always','Always','Site · phone']];
export function MyActivity(c){
 // Any team can be looked at. What a team could bid then is for that team alone: whoever is signed in as it, or a copy with no sign-in at all. Never for someone signed in as another team, or not signed in.
 const own=c.ownView()&&c.faa&&!c.model.live,over=e=>own&&!c.model.touched.has(e.playerId)?pushedOver({replay:c.data,team:c.team,player:e.playerId,at:e.at,price:e.amount,who:c.who}):null;
 const words=e=>{const figure=moneyExact(e.amount);switch(e.word){
  case 'nominated':return ['opening bid '+figure,'MFL shows it on the board.'];
  case 'placed':return e.now==='lead'?[figure,'MFL read it back. You took the lead.']:['price pushed to '+figure,'Your bid didn’t take the lead. '+fname(e.by)+' still led. '+pushedNote(e.amount,c.rules.increment,over(e))];
  case 'outbid':return ['now '+figure,fname(e.by)+' took the lead. Outbid update: optional, not counted in Alerts.'];
  case 'won':return [figure,e.past?'Past '+c.rules.rosterMost+' players, so this win isn’t valid.':'MFL recorded the win when bidding closed. 1-year Auction at '+figure+' until you set the years.'];
  default:return [figure,'Won by '+fname(e.by)+'.'];}};
 const rows=ownActivity(c.model,c.team),open=c.waiting(),said=c.refused(),item=(at,word,title,note,id)=>h('li',null,h('span',{class:'ar-act-at'},at===null?'':when(at)),StatusWord(word),h('span',null,h('b',null,title),h('small',null,id&&c.inPractice(id)?[practiceTag(),' ']:null,note)));
 const today=rows.filter(e=>day(e.at)===day(c.model.now)),older=rows.slice(today.length,today.length+40),acts=list=>list.map(e=>{const [figure,note]=words(e);return item(e.at,e.word,c.nameOf(e.playerId)+' · '+figure,note,e.playerId);});
 return h('div',{class:'ar-activity'},h('section',null,SectionHead('Your activity today',day(c.model.now)+' · newest first · '+(c.live?'from MFL’s list':'from MFL’s log')),today.length||open.length||said.length?h('ol',{class:'ar-acts'},open.map(r=>item(r.at,'notConfirmed',({bid:'Your bid on ',nominate:'Your nomination of ',years:'The years for '})[r.kind]+c.nameOf(r.target),'MFL hasn’t confirmed it. It’s never sent again by itself. Check it under Not confirmed.',r.target)),said.map(r=>item(r.at,'notChanged',c.nameOf(r.target),r.why,r.target)),acts(today)):h('p',{class:'muted'},rows.length?'Nothing today.':'Nothing yet. Your nominations, bids and wins are listed here.'),
   older.length?h('details',{class:'ar-how ar-earlier'},h('summary',null,'Earlier activity · '+(rows.length-today.length)),h('ol',{class:'ar-acts'},acts(older)),rows.length-today.length>40?Note('The latest 40 are here.'):null):null,
   h('div',{class:'ar-keys'},SectionHead('Status key'),h('ul',{class:'ar-key'},KEY.map(([w,t])=>h('li',null,StatusWord(w),h('span',null,t)))),h('p',{class:'muted cap'},'Routine nominations and bids need no commissioner approval. A player is never shown as won before MFL records it.'))),
  h('div',{class:'ar-side'},h('section',null,SectionHead('Auction notifications','facts only'),DataTable({caption:'Auction notifications',tableClass:'dt-text ar-small',rows:NOTICES,columns:[{key:0,label:'Notice',id0:true},{key:1,label:'Kind'},{key:2,label:'Default'},{key:3,label:'Where'}]}),h('p',{class:'muted cap'},'This is the plan for each notice. This version doesn’t send any of them. One notice for each event, never repeated in a second place, and no suggested bids. Only a required nomination or an official deadline ever counts in Alerts; being outbid and open lineup spots never do.')),
   h('section',null,SectionHead('Recovery'),h('p',{class:'muted'},'A stale board pauses bidding and says when it was last read. A refusal says what to change. An unconfirmed result keeps the last known standing and is never sent again by itself, because that could place a second bid.'))));
}

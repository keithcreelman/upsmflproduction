// Everything the auction room shows at one moment, for one team, from the replay's records and that team's practice bids. Pure: no page code.
import {readAuction,boardFor,statusFor,nominationsIn,recordKey} from './auction_engine.js';
import {withPractice} from './practice.js';
import {auctionEvent,rostersAt,teamAt,leadingOf,cutBlock} from './replay.js';
import {mostFor,standingOf} from './money.js';
import {nominationWindow,windowKey,AUCTION_RULES,RESULT_WAIT} from './rules.js';
const TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
/**
 * MFL's own closing times over the league's estimate. closes: {player: ms, or null when MFL gave none}. A player with one is shown, ordered and closed by it; every other
 * keeps the estimate and is marked as one (p.clock: 'mfl' or 'estimate'). Neither kind of time ends an auction: only MFL's list says he was won.
 */
export function withClocks(board,closes,now){
 if(!closes)return board;const by=new Map(),soonest=(a,b)=>a.closesAt-b.closesAt||a.playerId.localeCompare(b.playerId);
 for(const [id,p] of board.byPlayer){
  const t=closes[id];if(p.wonAt!==null||!Number.isFinite(t)){by.set(id,p);continue;}
  by.set(id,{...p,closesAt:t,clock:'mfl',state:now<t?'open':now<t+RESULT_WAIT?'closing':'no_result'});
 }
 const all=[...by.values()];return {...board,byPlayer:by,open:all.filter(p=>p.state==='open'||p.state==='closing').sort(soonest),noResult:all.filter(p=>p.state==='no_result').sort(soonest)};
}
/** Whether a bid on him can still go out. In a live room a time that has passed doesn't end it: MFL does, and the server asks MFL about every bid. The 2026 replay has no one to ask. */
export const takesBids=(room,p)=>!!p&&(p.state==='open'||room.live&&p.state==='closing');
/** The room from its parts, wherever they came from. stand(team, board, sent) → that team's money and spots, or null when there is none to show. */
function assemble({event,records,team,now,holds,mine,touched=new Set(),past=new Set(),stand,salaryOf=()=>null,extra=()=>[],closes=null,live=false}){
 const rules=AUCTION_RULES[event.id],full=withClocks(readAuction(records,{event,now}),closes,now),board=boardFor(full,team),window=nominationWindow(event,now),sent=holds.filter(x=>x.kind==='bid'||x.kind==='nominate'),nominating=[...sent.filter(x=>x.kind==='nominate'),...extra(full)];
 const teams=TEAMS.map(f=>{
  const named=window.key?nominationsIn(records,f,at=>windowKey(event,at)===window.key).map(n=>n.playerId):[],going=f===team&&window.key?nominating.filter(x=>windowKey(event,x.at)===window.key&&!named.includes(x.playerId)):[];
  const used=named.length+going.length,won=board.settled.filter(p=>p.wonBy===f),leading=board.open.filter(p=>p.leader===f),t=stand(f,full,f===team?sent:[]);
  // Two a day are required only while the roster can't field a legal lineup. A day in progress is never called a miss.
  return {team:f,used,left:window.most===Infinity?Infinity:Math.max(0,window.most-used),required:t&&window.least?(t.now.total>0?Math.max(0,window.least-used):0):0,won,wonFor:won.reduce((n,p)=>n+p.amount,0),leading,leadingFor:leading.reduce((n,p)=>n+p.price,0),stand:t,past:won.filter(p=>past.has(p.playerId))};
 });
 return {team,event,rules,now,live,board,window,teams,me:teams.find(t=>t.team===team)??null,mine,touched,records:records.map(r=>r[5]&&r[5]!==team?r.slice(0,5):r),status:p=>past.has(p.playerId)&&p.wonBy===team?'Not valid':statusFor(p,team),past,salaryOf};
}
/**
 * What the 2026 record can't time to the minute at `now`: a salary or a team's adjustments that changed somewhere between two reads. Until the later one that figure is
 * unknown, never a guess, and this team's money is worked out both ways: with the higher figures and with the lower. → {high, low, facts} or null when all of it is known.
 */
function unsureAt(replay,money,now,{team,skip}){
 const s=now/1000,on=l=>(l??[]).filter(([from,to])=>s>=from&&s<to),byId=new Map(money.players.map(p=>[p.playerId,p])),pay=on(replay.faa.unsure?.salaries).filter(([,,id])=>byId.has(id)&&!skip(id)),added=on(replay.faa.unsure?.adjustments);if(!pay.length&&!added.length)return null;
 const as=i=>({players:money.players.map(p=>{const u=pay.find(x=>x[2]===p.playerId);return u?{...p,salary:i===null?null:u[i]}:p;}),adjustments:{...money.adjustments,...Object.fromEntries(added.map(u=>[u[2],i===null?null:u[i]]))}});
 const low=as(3),high=as(4),mine=pay.filter(([,,id])=>byId.get(id).team===team&&byId.get(id).status!=='TAXI_SQUAD'),own=added.filter(([,,f])=>f===team);Object.assign(money,as(null));
 return mine.length||own.length?{low,high,facts:{players:mine.map(u=>u[2]),adjusted:own.length>0,from:Math.min(...[...mine,...own].map(u=>u[0]))*1000,to:Math.max(...[...mine,...own].map(u=>u[1]))*1000}}:null;
}
/** holds: what this team's own requests hold until they are answered (requests.js). They count against its money, its spots and its nominations.
 *  past: wins that took a team past the roster limit. They are never "Won". MFL's record has them until the commissioner settles it, so one rule for
 *  every total: the salary, the roster spot and the Won total all count them, and each says how many aren't valid. practiced: the players and teams whose rows aren't what 2026 recorded. */
export function auctionAt({replay,id,team,now,bids=[],years=new Map(),who,holds=[]}){
 const event=auctionEvent(replay,id),{records,touched,mine}=withPractice(replay.events[id].rows,{team,bids,event,now}),money=id==='faa'?rostersAt(replay,now,who,{records,touched}):null;
 const open=money?unsureAt(replay,money,now,{team,skip:p=>touched.has(p)||years.has(p)}):null;
 const dressed=players=>players.map(p=>years.has(p.playerId)&&p.team===team?{...p,salary:years.get(p.playerId)[0]}:p).map(p=>later.has(p.playerId)&&p.team===team?{...p,salary:p.salary===null||!Number.isFinite(later.get(p.playerId))?null:Math.max(p.salary,later.get(p.playerId))}:p);
 const later=new Map(holds.filter(x=>x.kind==='years').map(x=>[x.playerId,x.schedule?.[0]]));
 for(const m of [money,open?.high,open?.low])if(m)m.players=dressed(m.players);
 let range=null;const past=money?.past??new Set(),room=assemble({event,records,team,now,holds,mine,touched,past,stand:(f,board,sent)=>{if(!money)return null;const more={who,maxima:f===team?mine:new Map(),holds:sent};if(f===team&&open)range={...open.facts,high:teamAt(open.high,board,f,more),low:teamAt(open.low,board,f,more)};return teamAt(money,board,f,more);},salaryOf:player=>money?.players.find(p=>p.playerId===player)?.salary??null});
 room.unpriced=(money?.players??[]).filter(p=>p.team===team&&p.status!=='TAXI_SQUAD'&&!Number.isFinite(p.salary)&&!range?.players.includes(p.playerId)).map(p=>p.playerId);room.range=range;   // named wherever a figure is missing because of them
 let told=null;
 /** Worked out the first time it is asked for: a player with a practice bid, practice years or a
  *  request on its way (it holds money and a spot even if it never arrives), a win only practice
  *  took past the roster limit, and every team whose numbers differ from 2026 because of them. */
 return Object.defineProperty(room,'practiced',{get(){
  if(told)return told;const players=new Set([...touched,...years.keys(),...holds.map(x=>x.playerId)]);if(!players.size)return told={players,teams:new Set()};
  const plain=auctionAt({replay,id,team,now,who}),real=plain.teams,sums=t=>JSON.stringify([t.used,t.won.map(p=>p.playerId),t.wonFor,t.leading.map(p=>p.playerId),t.leadingFor,t.past.length,t.required,t.stand&&[t.stand.size,t.stand.withLeads,t.stand.committed,t.stand.available,t.stand.now]]);
  for(const p of [...past,...plain.past])if(past.has(p)!==plain.past.has(p))players.add(p);
  return told={players,teams:new Set(room.teams.filter((t,i)=>sums(t)!==sums(real[i])).map(t=>t.team))};
 }});
}
/**
 * The same room from the room server's answers. board: the shared board, the same for everyone. own: what the server told this signed-in team about itself, or null.
 * Nothing about any other team is in either. The team's own maximums come from its own MFL page, so where the page and the shared list differ for a moment both
 * count: a player only the page has is held at his maximum, and one only the list has makes the room unknown. The one exception: a page read after MFL's list (newer) that
 * no longer has him says he was lost since.
 * own.closesAt: MFL's own closing times, from the same reading. When the last reading failed they are as old as the maximums, so the estimate is used instead.
 * ahead: this team's own confirmed bids and nominations the board hasn't caught up with. The room says where the team stands with them, from its own page.
 */
export function auctionFrom({board,own=null,team,now,who,holds=[],ahead=[],newer=false}){
 const event=board.event,last=board.records.at(-1),at=last?Math.max(now,last[0]*1000):now,pushes=new Set(own?.yourPushes??[]);   // MFL's clock can be a moment ahead of the server's
 const records=board.records.map(r=>r[5]===''&&pushes.has(recordKey(r))?[...r.slice(0,5),team]:r),mine=new Map(Object.entries(own?.maximums??{}).map(([id,max])=>[id,{max,leading:true}])),facts=new Map((board.teams??[]).map(t=>[t.team,t]));
 const sure=own?.maximumsRead===true,noRow=p=>!p||p.state==='no_result',lost=p=>newer&&sure&&p.leader===team&&p.state==='open'&&!mine.has(p.playerId);
 const extra=full=>{const asked=ahead.filter(x=>x.kind==='nominate'&&noRow(full.byPlayer.get(x.target))).map(x=>({playerId:x.target,at:x.at}));return [...asked,...[...mine.keys()].filter(id=>noRow(full.byPlayer.get(id))&&!asked.some(x=>x.playerId===id)).map(id=>({playerId:id,at}))];};
 const stand=(f,full,sent)=>{
  const t=facts.get(f);if(!t)return null;const me=f===team&&own!==null;let maxima=new Map(),held=sent;
  if(me){
   const leads=full.open.filter(p=>p.leader===f&&!lost(p));maxima=new Map(leads.map(p=>[p.playerId,{leading:true,max:mine.get(p.playerId)?.max??(own.maximumsRead&&p.state==='closing'?p.price:NaN)}]));
   held=[...[...mine].filter(([id])=>!maxima.has(id)&&!sent.some(x=>x.playerId===id)).map(([playerId,{max}])=>({kind:'bid',playerId,amount:max})),...sent];
  }
  return standingOf({counts:t.counts,size:t.size,taxi:t.taxi,ir:t.ir,unknown:t.unknownPositions,salary:t.salary},{adjustments:t.adjustments,leading:leadingOf(full,f,{who,maxima,holds:held}).filter(l=>!me||l.held||!lost(full.byPlayer.get(l.playerId)))});
 };
 const room=assemble({event,records,team,now:at,holds,mine,stand,extra,live:true,closes:sure?own.closesAt??null:null}),onBoard=room.status,early=new Map();
 for(const [id] of mine){const p=room.board.byPlayer.get(id);if(noRow(p)||p.wonAt===null&&p.leader!==team)early.set(id,{kind:noRow(p)?'nominate':'bid',status:'Leading'});}
 for(const x of ahead)if((x.kind==='bid'||x.kind==='nominate')&&!early.has(x.target)){const p=room.board.byPlayer.get(x.target);if(noRow(p)||p.wonAt===null&&p.leader!==team)early.set(x.target,{kind:x.kind,status:sure?'Outbid':null});}
 return {...room,early,status:p=>p.wonAt!==null?onBoard(p):early.get(p.playerId)?.status??(lost(p)?'Outbid':onBoard(p)),practiced:{players:new Set(),teams:new Set()}};
}
/**
 * What may be handed to a page that isn't the team's own: the public board and the public tallies, and nothing else. Made field by field, so something added to the room later
 * isn't in it until somebody puts it here. stand: only whether a team's roster is known, never its money or its spots.
 */
export function publicModel(room){
 if(room.team!==null)throw new Error('A public board is worked out for nobody.');
 const {event,rules,now,live,window,past}=room;
 return Object.freeze({event,rules,now,live,window,past,board:room.board,records:room.records.map(r=>r.slice(0,5)),teams:room.teams.map(({team,used,left,required,won,wonFor,leading,leadingFor,past:over,stand})=>({team,used,left,required,won,wonFor,leading,leadingFor,past:over,stand:Boolean(stand)})),me:null,status:()=>null});
}
/** A team's own room as its page gets it: of every other team it holds only what is public. */
export const ownModel=room=>Object.create(room,{teams:{enumerable:true,value:room.teams.map(t=>t===room.me?t:{...t,stand:Boolean(t.stand)})}});
/** A salary that isn't on record is never counted as nothing: there is no maximum until it is, and the page says whose it is. */
const missingSalary=(room,who)=>{const names=(room.unpriced??[]).map(id=>who.get(id)?.name??'a player whose name isn’t listed');return (names.length?'No salary on record for '+names.join(', '):'A salary on your roster isn’t on record')+', so your maximum can’t be worked out.';};
/** The most this team can bid on this player. The expired rookie auction has no cap ceiling, roster limit or money kept back, so there is no figure for it.
 *  to: a larger roster the owner is thinking about. Never given for the maximum itself, only for the what-if inside its details.
 *  ruling: an answer to the open question in money.js other than the one in force, for checking both. The page never gives one. */
export function mostOn(room,player,who,to,ruling){
 if(room.event.id==='era'||!room.me)return null;if(!room.me.stand)return {known:false,code:'unknown',why:'Your room can’t be confirmed right now.',warn:null};
 if(room.range)return between(room,mostWith(room,room.range.high,player,who,to,ruling),mostWith(room,room.range.low,player,who,to,ruling),who);
 if(room.me.stand.salary===null)return {known:false,code:'unknown',why:missingSalary(room,who),warn:null};
 return mostWith(room,room.me.stand,player,who,to,ruling);
}
function mostWith(room,stand,player,who,to,ruling){
 const held=room.mine.get(player),p=room.board.byPlayer.get(player),leads=!!p&&p.wonAt===null&&room.status(p)==='Leading';
 return mostFor(stand,{pos:who.get(player)?.pos??null,leads,current:leads?held?.leading?held.max:p.price:0,to,ruling});
}
const usd=n=>'$'+n.toLocaleString('en-US'),at=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
/** least: with the higher figures. most: with the lower. A refusal that holds both ways is certain; anything else is a range, never one figure. */
function between(room,least,most,who){
 if(!most.known||most.code)return most.code==='over_cap'?{...most,why:'You’re over the cap.'}:most;if(!least.code&&least.most===most.most)return least;
 const r=room.range,what=[...r.players.map(id=>(who.get(id)?.name??'A player')+'’s salary'),...r.adjusted?['Your adjustments']:[]],low=least.code?0:least.most;
 return {known:false,code:'unsure',low,high:most.most,unsure:what,warn:null,why:'Not certain at this moment: between '+usd(low)+' and '+usd(most.most)+'. '+what.join(' and ')+' changed between '+at(r.from)+' and '+at(r.to)+' ET, and the 2026 record doesn’t say when.'};
}
/** Why an amount can't be cleared when the maximum isn't one known figure, or null. Within the lower end of a range it is certain. */
const notCleared=(most,amount)=>!most||most.known||most.code==='unsure'&&amount<=most.low?null:most.why;
const K=n=>n%1000===0,asNomination=why=>why.replace('bid on him','nominate him or bid on him').replace('before you bid','before you nominate him');
const notCertain=what=>what.join(' and ')+(what.length>1||what[0]==='Your adjustments'?' aren’t':' isn’t')+' certain at this moment.';
/** The lowest amount that could be sent on him now: a step over his price, a step over this team's own maximum when it leads and that is known, or the opening bid. */
const leastOn=(room,player,nominate)=>{if(nominate)return room.rules.opening;const p=room.board.byPlayer.get(player),held=room.mine.get(player);return (room.status(p)==='Leading'&&held?held.max:p.price)+room.rules.increment;};
/**
 * The one check for every place a bid, a raise or a nomination can start: the row, the bar, the panel, the nomination page. → {state, code, why, own}
 *  no      nothing this team could enter would be taken: he was released under contract, the roster has no spot for him, or the lowest bid is over its maximum.
 *  unsure  the panel opens. The record can't say whether the lowest bid fits, so it is never called a no.
 *  yes     the panel opens. A contract that isn't on record is one of these: the panel says to ask the commissioner first, and nothing can be submitted there.
 * own: the reason gives this team's own money, so only that team may read it. ruling: as for mostOn.
 */
export function startOn(room,{replay,player,who,nominate=false,ruling}){
 const yes={state:'yes',code:null,why:null,own:false};if(room.event.id!=='faa'||!room.me)return yes;
 const cut=cutBlock(replay,room.me.team,player);if(cut.code==='own_cut')return {state:'no',code:'own_cut',why:nominate?asNomination(cut.why):cut.why,own:false};
 const p=room.board.byPlayer.get(player);if(!nominate&&!takesBids(room,p))return yes;
 const most=mostOn(room,player,who,undefined,ruling),least=leastOn(room,player,nominate);
 if(most?.code==='unsure')return most.low>=least?yes:{state:'unsure',code:'unsure',why:'Can’t confirm now: '+notCertain(most.unsure),own:false};
 if(!most?.known)return yes;if(most.code)return {state:'no',code:most.code,why:most.why,own:most.code==='over_cap'};
 return most.most>=least?yes:{state:'no',code:'under_least',why:(nominate?'He opens at ':'The lowest '+(room.status(p)==='Leading'?'raise':'bid')+' is ')+usd(least)+'. The most you can bid on him is '+usd(most.most)+'.',own:true};
}
/** Why nothing can be started on him, {code, why}, or null when the panel opens. */
export const whyNotStart=(room,x)=>{const s=startOn(room,x);return s.state==='no'?{code:s.code,why:s.why}:null;};
/** Why this bid can't be made, or null. amount is the team's own maximum. */
export function whyNotBid(room,{replay,player,amount,who}){
 const p=room.board.byPlayer.get(player);
 if(!p||p.wonAt!==null)return 'His auction isn’t open.';
 if(!takesBids(room,p))return 'His time has run out.';
 const cut=room.event.id==='faa'?cutBlock(replay,room.me.team,player):{ok:true};if(!cut.ok)return cut.why;
 if(!Number.isInteger(amount)||!K(amount))return 'Use whole thousands.';
 const held=room.mine.get(player),leads=room.status(p)==='Leading',least=leads&&held?held.max+room.rules.increment:p.price+room.rules.increment;
 if(amount<least)return {why:leads&&held?'You already lead. A new maximum has to be higher than yours now.':'It has to be at least one step over the price now.',least};
 const most=mostOn(room,player,who),open=notCleared(most,amount);if(open)return open;
 if(most?.known&&most.code)return most.why;if(most?.known&&amount>most.most)return {why:'That’s more than you can bid on him.',most:most.most};
 return null;
}
/** Why this player can't be nominated now, or null. */
export function whyNotNominate(room,{replay,player,who,amount=null}){
 const w=room.window,faa=room.event.id==='faa';
 if(w.phase==='before')return 'Nominations haven’t opened yet.';
 if(w.phase==='over')return 'Nominations are closed. Players already nominated stay open until their time runs out.';
 if(room.me.left<=0)return faa?'You’ve made your two nominations today. You get two more at midnight ET.':'You’ve used this window’s nomination. The next window opens every 12 hours.';
 if(player){
  if(room.early?.get(player)?.kind==='nominate')return 'Your nomination of him is in. The board hasn’t caught up with it yet.';
  const p=room.board.byPlayer.get(player);if(p?.wonAt)return 'He’s been won.';if(p&&p.state!=='no_result')return 'He’s already nominated.';
  const cut=faa?cutBlock(replay,room.me.team,player):{ok:true};if(!cut.ok)return asNomination(cut.why);
  if(amount!==null&&(!Number.isInteger(amount)||!K(amount)||amount<room.rules.opening))return 'Use whole thousands.';
  const most=mostOn(room,player,who),open=notCleared(most,amount??room.rules.opening);if(open)return open;if(most?.known&&most.code)return most.why;if(most?.known&&(amount??room.rules.opening)>most.most)return {why:'That’s more than you can bid on him.',most:most.most};
 }
 return null;
}
/** Why these years can't be set on a win, or null. A higher first year takes money a bid may already be using, so it has to fit in what is left. */
export function whyNotYears(room,{player,schedule}){
 const p=room.board.byPlayer.get(player);if(p?.wonBy!==room.me.team)return 'You haven’t won him.';
 if(room.past.has(player))return 'That win isn’t valid. It took you past '+room.rules.rosterMost+' players.';
 if(!room.me.stand)return null;
 const more=schedule?.[0]-(room.salaryOf(player)??NaN);if(more<=0)return null;
 if(room.me.stand.available===null||!Number.isFinite(more))return 'Your room can’t be confirmed right now.';
 return more>room.me.stand.available?'That first year is more than your room this season.':null;
}
/** Players nobody has nominated yet, in the pool for this auction. */
export function pool(room,{replay,who}){
 const ids=room.event.id==='era'?replay.era.pool.map(([p])=>p):replay.faa.free;
 return ids.filter(id=>{const p=room.board.byPlayer.get(id);return (!p||p.state==='no_result')&&!room.early?.has(id)&&who.get(id)?.name;}).map(id=>who.get(id));
}
/** What changed for this team between two moments: outbid, won, lost, or back in the lead. For the notices in the room; none of it is sent anywhere.
 *  told, telling: where the owner's own view put the team with a player before and now, while the board hadn't caught up: Map of player → {status}. A team that was told it
 *  leads and is outbid before the board ever listed its bid has to hear it, and one the own view still puts in the lead isn't outbid by a board that is behind. */
export function noticesBetween(before,after,team,{told=new Map(),telling=new Map()}={}){
 const out=[];
 for(const p of after.byPlayer.values()){
  const was=before.byPlayer.get(p.playerId),a=told.get(p.playerId)?.status??(was?statusFor(was,team):null),b=statusFor(p,team);if(a===b||b===null||b==='Outbid'&&telling.get(p.playerId)?.status==='Leading')continue;
  if(b==='Outbid'&&a==='Leading')out.push({kind:'outbid',playerId:p.playerId,amount:p.price,at:p.leadSince});
  else if(b==='Won')out.push({kind:'won',playerId:p.playerId,amount:p.amount,at:p.wonAt});
  else if(b==='Not won')out.push({kind:'lost',playerId:p.playerId,amount:p.amount,at:p.wonAt,by:p.wonBy});
 }
 return out.sort((x,y)=>x.at-y.at);
}

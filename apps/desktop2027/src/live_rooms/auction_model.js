// Everything the auction room shows at one moment, for one team, from the replay's records and that team's practice bids. Pure: no page code.
import {readAuction,boardFor,statusFor,nominationsIn} from './auction_engine.js';
import {withPractice} from './practice.js';
import {auctionEvent,rostersAt,teamAt,cutBlock} from './replay.js';
import {mostFor} from './money.js';
import {nominationWindow,windowKey,AUCTION_RULES} from './rules.js';
const TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
export function auctionAt({replay,id,team,now,bids=[],years=new Map(),who}){
 const event=auctionEvent(replay,id),rules=AUCTION_RULES[id],{records,touched,mine}=withPractice(replay.events[id].rows,{team,bids,event,now}),full=readAuction(records,{event,now}),board=boardFor(full,team);
 const window=nominationWindow(event,now),money=id==='faa'?rostersAt(replay,now,who,{records,touched}):null;
 if(money)money.players=money.players.map(p=>years.has(p.playerId)&&p.team===team?{...p,salary:years.get(p.playerId)[0]}:p);
 const teams=TEAMS.map(f=>{
  const used=window.key?nominationsIn(records,f,at=>windowKey(event,at)===window.key).length:0,won=board.settled.filter(p=>p.wonBy===f),leading=board.open.filter(p=>p.leader===f);
  const stand=money?teamAt(money,full,f,{who,maxima:f===team?mine:new Map()}):null;
  // Two a day are required only while the roster can't field a legal lineup. A day in progress is never called a miss.
  return {team:f,used,left:window.most===Infinity?Infinity:Math.max(0,window.most-used),required:stand&&window.least?(stand.now.total>0?Math.max(0,window.least-used):0):0,won,wonFor:won.reduce((n,p)=>n+p.amount,0),leading,leadingFor:leading.reduce((n,p)=>n+p.price,0),stand};
 });
 const me=teams.find(t=>t.team===team)??null,status=p=>statusFor(p,team);
 return {event,rules,now,board,window,teams,me,mine,touched,records,status,full};
}
/** The most this team can bid on this player. The expired rookie auction has no cap ceiling, roster limit or money kept back, so there is no figure for it. */
export function mostOn(room,player,who){
 if(room.event.id==='era'||!room.me)return null;
 const held=room.mine.get(player),leads=room.board.byPlayer.get(player)?.leader===room.me.team&&room.board.byPlayer.get(player)?.wonAt===null;
 return mostFor(room.me.stand,{pos:who.get(player)?.pos??null,leads,current:leads?held?.leading?held.max:room.board.byPlayer.get(player).price:0});
}
const K=n=>n%1000===0;
/** Why this bid can't be made, or null. amount is the team's own maximum. */
export function whyNotBid(room,{replay,player,amount,who}){
 const p=room.board.byPlayer.get(player);
 if(!p||p.wonAt!==null)return 'His auction isn’t open.';
 if(p.state!=='open')return 'His time has run out.';
 const cut=room.event.id==='faa'?cutBlock(replay,room.me.team,player):{ok:true};if(!cut.ok)return cut.why;
 if(!Number.isInteger(amount)||!K(amount))return 'Use whole thousands.';
 const held=room.mine.get(player),leads=p.leader===room.me.team,least=leads&&held?held.max+room.rules.increment:p.price+room.rules.increment;
 if(amount<least)return {why:leads&&held?'You already lead. A new maximum has to be higher than yours now.':'It has to be at least one step over the price now.',least};
 const most=mostOn(room,player,who);
 if(most&&!most.known)return most.why;if(most?.code)return most.why;if(most&&amount>most.most)return {why:'That’s more than you can bid on him.',most:most.most};
 return null;
}
/** Why this player can't be nominated now, or null. */
export function whyNotNominate(room,{replay,player,who,amount=null}){
 const w=room.window,faa=room.event.id==='faa';
 if(w.phase==='before')return 'Nominations haven’t opened yet.';
 if(w.phase==='over')return 'Nominations are closed. Players already nominated stay open until their time runs out.';
 if(room.me.left<=0)return faa?'You’ve made your two nominations today. You get two more at midnight ET.':'You’ve used this window’s nomination. The next window opens every 12 hours.';
 if(player){
  const p=room.board.byPlayer.get(player);if(p?.wonAt)return 'He’s been won.';if(p&&p.state!=='no_result')return 'He’s already nominated.';
  const cut=faa?cutBlock(replay,room.me.team,player):{ok:true};if(!cut.ok)return cut.why.replace('bid on him','nominate him or bid on him').replace('before you bid','before you nominate him');
  if(amount!==null&&(!Number.isInteger(amount)||!K(amount)||amount<room.rules.opening))return 'Use whole thousands.';
  const most=mostOn(room,player,who);if(most&&!most.known)return most.why;if(most?.code)return most.why;if(most&&(amount??room.rules.opening)>most.most)return {why:'That’s more than you can bid on him.',most:most.most};
 }
 return null;
}
/** Players nobody has nominated yet, in the pool for this auction. */
export function pool(room,{replay,who}){
 const ids=room.event.id==='era'?replay.era.pool.map(([p])=>p):replay.faa.free;
 return ids.filter(id=>{const p=room.board.byPlayer.get(id);return (!p||p.state==='no_result')&&who.get(id)?.name;}).map(id=>who.get(id));
}
/** What changed for this team between two moments: outbid, won, lost, or back in the lead. For the notices in the room; none of it is sent anywhere. */
export function noticesBetween(before,after,team){
 const out=[];
 for(const p of after.byPlayer.values()){
  const was=before.byPlayer.get(p.playerId),a=was?statusFor(was,team):null,b=statusFor(p,team);if(a===b||b===null)continue;
  if(b==='Outbid'&&a==='Leading')out.push({kind:'outbid',playerId:p.playerId,amount:p.price,at:p.leadSince});
  else if(b==='Won')out.push({kind:'won',playerId:p.playerId,amount:p.amount,at:p.wonAt});
  else if(b==='Not won')out.push({kind:'lost',playerId:p.playerId,amount:p.amount,at:p.wonAt,by:p.wonBy});
 }
 return out.sort((x,y)=>x.at-y.at);
}

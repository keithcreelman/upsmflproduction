// The auction board. Plain code: a list of MFL's own records goes in, the board comes out. No network, no clock of its own, nothing remembered between calls,
// so the same records always give the same board, whether they come from a live read, a saved season or a test.
//
//   record: [at (seconds), 'N' nominated | 'B' price or leader changed | 'W' won, franchise, player, amount, pushedBy | null]
//   readAuction(records, {event, now}) → {open, settled, byPlayer, feed, problems, lastAt}
//
// What MFL's records mean, checked against all of 2026: a record always names the LEADER after it. When a challenger's maximum is lower than the leader's,
// MFL raises the leader's price and names the challenger in the comment. Only a change of leader restarts the clock. The last record's team and amount win.
// MFL has the last word: a record that doesn't fit is listed in `problems`, never repaired by a guess.
import {AUCTION_RULES,RESULT_WAIT} from './rules.js';
export const recordKey=r=>r.slice(0,5).join('|');
const FIRST=Object.freeze({N:0,B:1,W:2});
/** Oldest first, each record once. Records in the same second keep the order they came in, except one player's own: his nomination comes before his bids,
 *  bids go up in price, and a win is last. That is the only order they can have happened in, and a list can arrive in any. */
export function inOrder(records){
 const seen=new Set(),out=[];records.forEach((r,i)=>{const k=recordKey(r);if(!seen.has(k)){seen.add(k);out.push([r,i]);}});
 const list=out.sort((a,b)=>a[0][0]-b[0][0]||a[1]-b[1]).map(([r])=>r);
 for(let from=0,to;from<list.length;from=to){
  for(to=from+1;to<list.length&&list[to][0]===list[from][0];)to++;
  if(to-from<2)continue;
  const places=new Map();for(let i=from;i<to;i++){const id=list[i][3];if(!places.has(id))places.set(id,[]);places.get(id).push(i);}
  for(const at of places.values())if(at.length>1){const own=at.map(i=>list[i]).sort((a,b)=>FIRST[a[1]]-FIRST[b[1]]||a[4]-b[4]);at.forEach((i,n)=>{list[i]=own[n];});}
 }
 return list;
}
const valid=r=>Array.isArray(r)&&Number.isInteger(r[0])&&['N','B','W'].includes(r[1])&&/^\d{4}$/.test(r[2])&&/^\d{1,10}$/.test(r[3])&&Number.isInteger(r[4])&&r[4]>0;
export function readAuction(records,{event,now=Infinity}){
 const {clock}=AUCTION_RULES[event.id],byPlayer=new Map(),problems=[],feed=[],until=now/1000;let lastAt=null;
 const odd=(record,why)=>problems.push(Object.freeze({record,why}));
 const start=(id,r,at)=>({playerId:id,nominatedBy:r[1]==='N'?r[2]:null,nominatedAt:r[1]==='N'?at:null,price:null,leader:null,leadSince:null,steps:[],bidders:new Set(),wonBy:null,amount:null,wonAt:null,earlier:[]});
 for(const r of inOrder(records)){
  if(!valid(r)){odd(r,'not a record this board understands');continue;}
  if(r[0]>until)break;
  const [seconds,kind,team,id,amount,pushedBy=null]=r,at=seconds*1000;let p=byPlayer.get(id);lastAt=at;
  if(kind==='W'){
   if(!p||p.wonAt!==null){odd(r,p?'won twice':'won without a nomination');if(p)continue;p=start(id,r,at);byPlayer.set(id,p);}
   else if(p.leader!==team||p.price!==amount)odd(r,'the winner or amount differs from the last price');
   Object.assign(p,{wonBy:team,amount,wonAt:at});feed.push({at,kind:'won',playerId:id,team,amount});continue;
  }
  if(kind==='N'){
   // A second nomination of a player who was never won: MFL dropped the first one. It is kept as history, with no reason made up.
   const earlier=p?[...p.earlier,{nominatedBy:p.nominatedBy,nominatedAt:p.nominatedAt,price:p.price,leader:p.leader,endedBy:at}]:[];
   // A recorded win stands: he is never won and open at once. What a nomination after it means is for the commissioner.
   if(p&&p.wonAt!==null){odd(r,'nominated after he was won');continue;}
   p={...start(id,r,at),earlier};byPlayer.set(id,p);
  }else if(!p||p.wonAt!==null){
   odd(r,p?'a bid after he was won':'a bid without a nomination');if(p)continue;
   p=start(id,r,at);byPlayer.set(id,p);
  }else if(amount<=p.price){odd(r,'a price that didn’t go up');continue;}
  const changed=p.leader!==team;
  if(!changed&&pushedBy===null&&kind==='B')odd(r,'the leader’s price moved with no challenger named');
  if(changed)p.leadSince=at;
  p.leader=team;p.price=amount;p.bidders.add(team);if(pushedBy)p.bidders.add(pushedBy);
  p.steps.push({at,kind:kind==='N'?'nominated':changed?'lead':'raised',team,price:amount,pushedBy});
  feed.push({at,kind:kind==='N'?'nominated':changed?'lead':'raised',playerId:id,team,amount,pushedBy});
 }
 for(const p of byPlayer.values()){
  p.closesAt=p.leadSince===null?null:p.leadSince+clock;p.lastAt=p.steps.at(-1)?.at??p.wonAt;
  p.state=p.wonAt!==null?'won':now<p.closesAt?'open':now<p.closesAt+RESULT_WAIT?'closing':'no_result';
 }
 const all=[...byPlayer.values()],soonest=(a,b)=>a.closesAt-b.closesAt||a.playerId.localeCompare(b.playerId);
 return {open:all.filter(p=>p.state==='open'||p.state==='closing').sort(soonest),settled:all.filter(p=>p.state==='won').sort((a,b)=>b.wonAt-a.wonAt),noResult:all.filter(p=>p.state==='no_result').sort(soonest),byPlayer,feed:feed.reverse(),problems,lastAt};
}
/**
 * MFL's auction page has the last word on price, leader and time left. page: Map of player → {price, leader, closesAt}.
 * A difference is taken from the page and marked, so the room can say it is catching up instead of showing two answers. A recorded win stands: a page that
 * still lists him is behind. Every player is in one list only.
 */
export function withPage(board,page,{now}){
 const open=[],differs=[];
 for(const [id,seen] of page){
  const p=board.byPlayer.get(id);if(p&&p.wonAt!==null){differs.push(id);continue;}
  const was=p??{playerId:id,nominatedBy:null,nominatedAt:null,steps:[],bidders:new Set(),earlier:[],wonBy:null,amount:null,wonAt:null};
  const same=p&&p.price===seen.price&&p.leader===seen.leader;if(!same)differs.push(id);
  open.push({...was,price:seen.price,leader:seen.leader,closesAt:seen.closesAt??p?.closesAt??null,clock:seen.closesAt?'mfl':'estimate',state:now<(seen.closesAt??p?.closesAt??Infinity)?'open':'closing',behind:!same});
 }
 // Open here but not on MFL's page: it just ended. Its result comes with the next read of the log.
 for(const p of board.open)if(!page.has(p.playerId)){differs.push(p.playerId);open.push({...p,state:'closing',behind:true});}
 return {...board,open:open.sort((a,b)=>(a.closesAt??Infinity)-(b.closesAt??Infinity)),noResult:board.noResult.filter(p=>!page.has(p.playerId)),byPlayer:new Map([...board.byPlayer,...open.map(p=>[p.playerId,p])]),differs};
}
export const STATUS=Object.freeze(['Nominated','Bid placed','Leading','Outbid','Won','Not won','Not confirmed','Not changed']);
/** One team's place on one player, in the approved words. null when it never bid on him. */
export function statusFor(p,team){
 if(!team||!p.bidders.has(team))return null;
 if(p.wonAt!==null)return p.wonBy===team?'Won':'Not won';
 return p.leader===team?'Leading':'Outbid';
}
/**
 * What one team may see. A losing bid tells the league how far a leader would go, so who pushed a price up is shown only to the team that did it.
 * Every other team sees the price, the leader and the times, which is what MFL's own board shows.
 */
export const seenBy=(step,team)=>step.pushedBy===null||step.pushedBy===undefined?step:step.pushedBy===team?{...step,yours:true}:{...step,pushedBy:undefined};
/** A copy of the board with nothing in it that the viewer may not see. */
export function boardFor(board,team){
 const player=p=>{const mine=p.bidders.has(team);return {...p,steps:p.steps.map(s=>seenBy(s,team)),bidders:new Set([...new Set([...p.steps.map(s=>s.team),...(mine?[team]:[])])])};};
 return {...board,open:board.open.map(player),settled:board.settled.map(player),noResult:board.noResult.map(player),byPlayer:new Map([...board.byPlayer].map(([id,p])=>[id,player(p)])),feed:board.feed.map(e=>seenBy(e,team))};
}
/** Nominations by team in one window, from the records themselves, so one made on MFL counts too. */
export function nominationsIn(records,team,within){
 return inOrder(records).filter(r=>r[1]==='N'&&r[2]===team&&within(r[0]*1000)).map(r=>({playerId:r[3],at:r[0]*1000}));
}

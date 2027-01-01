// The facts beside the board, for the auction room's band, its panels and its nomination page. Pure: no page code, no network, no clock of its own.
// Everything here is read from the same model the room draws (auction_model.js) or from last season's scores. Nothing is guessed: a part that isn't known is null.
import {statisticsBook,pastIndex} from '../data/statistics_model.js';
import {nominationsIn} from './auction_engine.js';
import {cutBlock,auctionEvent} from './replay.js';
import {mostOn,auctionAt} from './auction_model.js';
import {spotsOwed} from './money.js';
import {AUCTION_RULES,windowKey} from './rules.js';
import {rookieSalary,rookieSlotLabel,plural,moneyExact} from '../format/index.js';
const MIN=60000,HOUR=60*MIN;
/** "1h 06m", "23h 42m", "2d 03h". For figures that change; sentences use spanText. */
export function shortSpan(ms){
 if(!Number.isFinite(ms))return 'Not available';if(ms<MIN)return 'under 1m';
 const two=n=>String(n).padStart(2,'0'),hours=Math.floor(ms/HOUR),m=Math.floor(ms%HOUR/MIN);
 return hours>=48?Math.floor(hours/24)+'d '+two(hours%24)+'h':hours?hours+'h '+two(m)+'m':m+'m';
}
// ---------- last season ----------
/** What each player did the season before this auction: {season, known, of(id) → {ppg, games, rank} | null}. known is false in a copy without past seasons, and then nobody has a figure. */
export function lastSeason(index,auctionSeason,book=statisticsBook()){
 const season=auctionSeason-1,past=book?pastIndex(book,season,index):null;
 return {season,known:!!past,through:past?.regularThrough??null,of(id){const p=past?.byId.get(id);return p?{ppg:p.ppg,games:p.games,rank:p.ppgRank?p.pos+p.ppgRank.rank:null}:null;}};
}
// ---------- lineup spots ----------
const FLEX={QB:['superflex'],RB:['flex','superflex'],WR:['flex','superflex'],TE:['flex','superflex'],DL:['defense'],LB:['defense'],DB:['defense']},SPOT={flex:'RB, WR or TE',superflex:'QB, RB, WR or TE',defense:'DL, LB or DB'};
/** The open lineup spot this position fills: "LB 2 open". '' when none is open, null when the roster can't be told. It counts who is on the roster now, not who the team leads. */
export function opensFor(stand,pos){
 if(!stand||stand.unknown||!pos)return null;const n=stand.now.needs;if(n[pos])return pos+' '+n[pos]+' open';
 const other=(FLEX[pos]??[]).find(k=>n[k]);return other?SPOT[other]+' '+n[other]+' open':'';
}
/** "LB 2 · DB 2" */
export const openSpots=stand=>Object.entries(stand.now.needs).filter(([,n])=>n>0).map(([k,n])=>(SPOT[k]??k)+' '+n).join(' · ');
// ---------- the one maximum, taken apart ----------
/**
 * How the maximum on one player is made up. The lines add up to it. null when there is no figure for this auction or it can't be confirmed.
 * A raise replaces the maximum already held on him, so what is held is counted without it.
 */
export function maximumParts(room,player,who,most=mostOn(room,player,who)){
 if(!most?.known||most.code||!room.me?.stand)return null;
 const s=room.me.stand,rules=AUCTION_RULES.faa,p=room.board.byPlayer.get(player),leads=!!p&&p.wonAt===null&&room.status(p)==='Leading',lead=leads?s.leading.find(l=>l.playerId===player):null,own=lead?lead.holds:0,others=s.leading.length-(leads?1:0),pos=who.get(player)?.pos??null;
 const before=spotsOwed(s,{pos,leads}).before.keep;
 const fills=before-most.keep,open=opensFor(s,pos),was=moneyExact(before*rules.reserve),is=moneyExact(most.reserve);
 const lines=s.leading.filter(l=>l.playerId!==player),seen=lines.filter(l=>!Number.isFinite(l.max)).length;
 return {limit:s.limit,spent:s.spent,held:s.committed-own,heldOn:others,heldAtPrice:seen,reserve:most.reserve,keep:most.keep,most:most.most,needs:s.now.total?openSpots(s):null,
  effect:(open?'Fills 1 '+(open.startsWith(pos)?pos:'lineup')+' spot':fills>0?'Fills 1 of the '+rules.rosterLeast+' spots':'Fills no spot you still need')+'. Money kept back '+(is===was?'stays at '+is:'goes from '+was+' to '+is)+'.'};
}
/** What a team had left under the cap when the Free Agent Auction opened, from that auction's own record: {at, room}. room is null when a salary isn't on record. */
export function roomAtOpening(replay,team,who){
 const at=auctionEvent(replay,'faa').opensAt,s=auctionAt({replay,id:'faa',team,now:at-1,who}).me.stand;
 return s?{at,room:s.spent===null?null:s.limit-s.spent}:null;
}
/** What this team's own leading bids come to: at its own maximum where that is known, or else at the public price. atPrice counts the second kind. */
export function leadsHeld(room){
 const leads=room.board.open.filter(p=>room.status(p)==='Leading'),own=p=>{const x=room.mine.get(p.playerId);return x?.leading&&Number.isFinite(x.max)?x.max:null;};
 return {on:leads.length,atPrice:leads.filter(p=>own(p)===null).length,total:leads.reduce((n,p)=>n+(own(p)??p.price),0)};
}
/** What the leading bids are held at. The 2026 record has only public prices; a live room has this team's own maximums, and says so if one is missing. */
export const heldBasis=(on,atPrice,live,season,what='other leading auction')=>'Your '+plural(on,what)+(!atPrice?', at your own maximums':atPrice<on?', at your own maximums where they’re known; '+atPrice+' at the price everyone can see':live?', at the price everyone can see, because your own maximums couldn’t be read':', at the price everyone can see: the '+season+' record has no private maximums');
// ---------- what is due ----------
/**
 * The line above the board. Only a nomination that is due now counts as an action. Open lineup spots and being outbid are information.
 * → {due: number, tone: 'due'|'done'|'none', text, spots: text|null, updates: number}
 */
export function dueNow(room){
 const w=room.window,t=room.me,faa=room.event.id==='faa',updates=room.board.open.filter(p=>room.status(p)==='Outbid').length,spots=faa&&t?.stand&&!t.stand.unknown?openSpots(t.stand)||'none':null,say=(due,tone,text)=>({due,tone,text,spots,updates});
 if(w.phase==='before')return say(0,'none','No actions required. Nominations haven’t opened yet.');
 if(w.phase==='over')return say(0,'none','No actions required. Nominations are closed.');
 if(!faa)return say(0,'none','No actions required. This auction has no nomination obligation.');
 if(t.used>=w.least)return say(0,'done','No actions required: today’s nominations made, '+(w.most===Infinity?t.used+' so far':t.used+' of '+w.most));
 if(!t.stand)return say(0,'none','Whether you still have to nominate today can’t be confirmed right now.');
 return t.required?say(t.required,'due','Nominate '+plural(t.required,'more player','more players')+' by midnight ET'):say(0,'none','No actions required: your roster can field a lineup, so nominating is optional.');
}
/**
 * The nomination tracker: what each team has done, from the public log, in this window and since the auction opened. It is never a ruling: a window still open is
 * never called a miss, and a day that has passed isn't judged here.
 * need: 'made' | 'optional' | 'open' (with how many) | null when the roster can't be told
 */
export function tracker(room){
 const {event,window:w,records}=room,faa=event.id==='faa',all=room.teams.map(t=>{
  const made=nominationsIn(records,t.team,()=>true),byWindow=faa?null:Array.from({length:AUCTION_RULES.era.windows},(_,i)=>made.filter(n=>windowKey(event,n.at)==='w'+(i+1)).length);
  const need=!w.key||!faa?null:t.used>=w.least?{state:'made'}:!t.stand?null:t.required?{state:'open',left:t.required}:{state:'optional'};
  return {team:t.team,made:made.length+Math.max(0,t.used-made.filter(n=>w.key&&windowKey(event,n.at)===w.key).length),used:t.used,left:w.key?t.left:0,need,byWindow,leading:t.leading.length,won:t.won.length,wonFor:t.wonFor,past:t.past.length};
 });
 return all;
}
// ---------- the nomination page ----------
/** Whether this team may go after him: {state: 'yes'|'no'|'ask', why}. His own rule only; the day's limit and the money are said once, not on every row. */
export function eligibility(room,replay,player){
 if(room.event.id!=='faa')return {state:'yes',why:null};
 const cut=cutBlock(replay,room.me.team,player);return cut.ok?{state:'yes',why:null}:{state:cut.code==='own_cut'?'no':'ask',why:cut.why};
}
/** An expired rookie's way here: who he expired from, his draft slot and what the league's rookie schedule paid for it. history: past drafts, or nothing where this copy has none. */
export function rookiePast(pool,season,history,player){
 const from=pool.find(([p])=>p===player)?.[1]??null,pick=(history??[]).find(p=>p.playerId===player&&p.year===season-3)??null,at=pick?{round:pick.round,pick:pick.slot}:null;
 return {from,year:pick?.year??null,slot:at?rookieSlotLabel(at):null,salary:at?rookieSalary(at):null};
}
// ---------- this team's own activity ----------
const thenOver=new Map();
/**
 * Whether a bid that only pushed the price was over what the team could bid a second before it: {most, sure} or null. sure: both amounts it can have been are over; otherwise
 * only the higher one is. null when neither is, or when there was no one firm figure then. From the 2026 record alone, so a practice bid never changes what it says.
 * FOR THAT TEAM'S OWN EYES ONLY: it gives that team's maximum. MyActivity asks for it, and only for the team of whoever is signed in.
 */
export function pushedOver({replay,team,player,at,price,who,ruling}){
 const key=[team,player,at,price,ruling].join();if(thenOver.has(key))return thenOver.get(key);
 const now=mostOn(auctionAt({replay,id:'faa',team,now:at-1000,who}),player,who,undefined,ruling),out=now?.known&&!now.code&&price>now.most?{most:now.most,sure:price-AUCTION_RULES.faa.increment>now.most}:null;
 thenOver.set(key,out);return out;
}
/** What a team reads about its own bid that only pushed the price. over: from pushedOver, or null. */
export function pushedNote(price,step,over){
 const either='your own bid was '+moneyExact(price-step)+' or '+moneyExact(price)+'.';
 return over?.sure?'This was over your maximum of '+moneyExact(over.most)+'.':over?'This may have been over your maximum of '+moneyExact(over.most)+'. MFL records only the new price, so '+either:'MFL records only the price your bid led to: '+either;
}
/**
 * What this team did and what became of it, newest first, in the approved words: Nominated, Bid placed, Outbid, Won, Not won.
 * A bid that lost to a higher private maximum is in the record only as the leader's new price. The team that made it, and nobody else, sees that its bid pushed the price
 * there (now: 'behind'). The amount is that price. What the team entered isn't in the record: it was that price or one step less.
 */
export function ownActivity(room,team){
 const out=[];
 for(const p of room.board.byPlayer.values()){
  if(!p.bidders.has(team))continue;let leader=null;const id=p.playerId;
  for(const s of p.steps){
   if(s.kind==='nominated'&&s.team===team)out.push({at:s.at,word:'nominated',playerId:id,amount:s.price});
   else if(s.kind==='lead'&&s.team===team)out.push({at:s.at,word:'placed',playerId:id,amount:s.price,now:'lead'});
   else if(s.yours)out.push({at:s.at,word:'placed',playerId:id,amount:s.price,now:'behind',by:s.team});
   if(leader===team&&s.team!==team)out.push({at:s.at,word:'outbid',playerId:id,amount:s.price,by:s.team});
   leader=s.team;
  }
  if(p.wonAt!==null)out.push({at:p.wonAt,word:p.wonBy===team?'won':'notWon',playerId:id,amount:p.amount,by:p.wonBy,past:room.past.has(id)});
 }
 return out.sort((a,b)=>b.at-a.at);
}

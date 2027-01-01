// The mock draft: practice, in this browser only. It uses the real rules (order, who holds each pick, salaries, Round 6 positions) and never the real draft.
// Pure data; no page code. The same start and the same choices always give the same draft, so undo and a saved mock are exact.
//   mock: { v:1, id, name, at, me, year, list, way, order:[12 ids], drawn:[12 ids for Round 6], given:{ slot number: team }, seed, picks:[player ids], mine:[slot numbers chosen by hand] }
import {placeFor} from '../../core/whose.js';
import {ROOKIE_SCHEDULE,rookieContract} from '../../format/index.js';
import {ROUND_SIX_POSITIONS,draftPosition,slotLabel} from './draft_model.js';
const PER=ROOKIE_SCHEDULE.picksPerRound,LAST=ROOKIE_SCHEDULE.rounds;export const TOTAL=PER*LAST,MOST_SAVED=6;
export const STYLES=Object.freeze([['past','Like past UPS drafts'],['list','Straight down the list']]);
/** Six statuses, always in these words. */
export const STATUSES=Object.freeze(['Available','Selected','Selection pending','On a UPS roster','Restricted','Not verified']);
/** A number from 0 up to 1 for one step of one seed. */
export function chance(seed,step){let t=(seed+Math.imul(step+1,0x6D2B79F5))|0;t=Math.imul(t^t>>>15,1|t);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;}
/** An equal-chance order: every team is as likely to land on every place. */
export function shuffled(ids,roll){const out=[...ids];for(let i=out.length-1;i>0;i--){const j=Math.floor(roll(i)*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
export const drawSix=(ids,seed)=>shuffled([...ids].sort(),i=>chance(seed,1000+i));
export const newMock=({id,name,at,me,year,list,way='past',order,drawn,seed})=>({v:1,id,name,at,me,year,list,way,order:[...order],drawn:[...drawn],given:{},seed,picks:[],mine:[]});
/** Every slot of the draft: {n, round, slot, label, earnedBy, team}. earnedBy is null in Round 6, where the order is drawn. */
export function slotsOf(mock,inventory){
 const holder=new Map(inventory.filter(p=>p.year===mock.year).map(p=>[p.originalFranchiseId+':'+p.round,p.holderFranchiseId]));
 return Array.from({length:TOTAL},(_,n)=>{const round=Math.floor(n/PER)+1,slot=n%PER+1,six=round===LAST,earnedBy=six?null:mock.order[slot-1];
  return {n,round,slot,label:slotLabel({round,slot}),earnedBy,team:six?mock.drawn[slot-1]:mock.given[n]??holder.get(earnedBy+':'+round)??null};});
}
export const onClock=mock=>mock.picks.length<TOTAL?mock.picks.length:null;
/** Why a player can or can't be picked now. A position that isn't known is never guessed. */
export function statusIn(mock,player,round=Math.floor(mock.picks.length/PER)+1){
 if(mock.picks.includes(player.id))return 'Selected';
 if(player.hold)return player.hold;
 if(!player.pos)return 'Not verified';
 return round===LAST&&!ROUND_SIX_POSITIONS.includes(player.pos)?'Restricted':'Available';
}
/** Makes one pick for the team on the clock, or returns null and changes nothing. */
export function pick(mock,player,byHand=false){
 const n=onClock(mock);if(n===null||!player||statusIn(mock,player)!=='Available')return null;
 return {...mock,picks:[...mock.picks,player.id],mine:byHand?[...mock.mine,n]:mock.mine};
}
/** Undoes the last n picks. */
export const takeBack=(mock,n=1)=>{const picks=mock.picks.slice(0,Math.max(0,mock.picks.length-n));return {...mock,picks,mine:mock.mine.filter(i=>i<picks.length)};};
/** Pretend a team holds a later pick. Round 6 picks can't move, and a pick already made stays where it was. */
export function giveSlot(mock,n,team){if(n<mock.picks.length||n>=PER*(LAST-1))return null;const given={...mock.given};if(team)given[n]=team;else delete given[n];return {...mock,given};}
/** How many players UPS teams took at each position in one round, over every recorded draft: {WR: 31, ...}. */
export function roundCounts(history,round){const out={};for(const p of history)if(p.round===round){const pos=draftPosition(p.position);if(pos)out[pos]=pos in out?out[pos]+1:1;}return out;}
/** The pretend pick for another team. 'list': the first player left on the list. 'past': a position drawn from what UPS teams really took in that round, then the
 *  first player left on the list at that position. No player is rated here: the list is in the order its source published. */
export function pretendPick(mock,players,history){
 const open=players.filter(p=>statusIn(mock,p)==='Available').sort((a,b)=>a.rank-b.rank);if(!open.length)return null;
 if(mock.way==='list')return open[0];
 const counts=Object.entries(roundCounts(history,Math.floor(mock.picks.length/PER)+1)).filter(([pos])=>open.some(p=>p.pos===pos)).sort(([a],[b])=>a<b?-1:1),all=counts.reduce((n,[,c])=>n+c,0);
 if(!all)return open[0];
 let at=chance(mock.seed,mock.picks.length)*all;const pos=(counts.find(([,c])=>(at-=c)<0)??counts.at(-1))[0];
 return open.find(p=>p.pos===pos);
}
/** Other teams pick until a team in `stop` is on the clock, or the draft or the list runs out. most: at most this many picks. */
export function runTo(mock,{players,history,inventory,stop,most=TOTAL}){
 let now=mock;
 for(let i=0;i<most;i++){const n=onClock(now);if(n===null||stop&&slotsOf(now,inventory)[n].team===stop)break;const next=pretendPick(now,players,history),made=next&&pick(now,next);if(!made)break;now=made;}
 return now;
}
/** What one team drafted so far, with each contract by the salary schedule, and what it all costs a season. */
export function haul(mock,{players,inventory,team=mock.me}){
 const by=new Map(players.map(p=>[p.id,p])),rows=slotsOf(mock,inventory).slice(0,mock.picks.length).filter(s=>s.team===team).map(s=>({...s,player:by.get(mock.picks[s.n])??null,deal:rookieContract(s.label)}));
 return {rows,cost:rows.reduce((n,r)=>n+r.deal.salary,0),top:rows.filter(r=>r.round===1).reduce((n,r)=>n+r.deal.salary,0)};
}
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v),TEAM=/^00(0[1-9]|1[0-2])$/;
const twelve=v=>Array.isArray(v)&&v.length===PER&&new Set(v).size===PER&&v.every(x=>TEAM.test(x));
/** A saved mock, read back. Anything that isn't whole is dropped, never repaired. */
export function readMock(m){
 if(!isObject(m)||m.v!==1||!twelve(m.order)||!twelve(m.drawn)||!TEAM.test(m.me)||!Number.isInteger(m.year)||!Number.isInteger(m.seed)||!STYLES.some(([s])=>s===m.way)||typeof m.list!=='string'||!Array.isArray(m.picks)||m.picks.length>TOTAL||new Set(m.picks).size!==m.picks.length||!m.picks.every(p=>typeof p==='string')||!isObject(m.given)||!Object.entries(m.given).every(([n,t])=>+n>=0&&+n<PER*(LAST-1)&&TEAM.test(t)))return null;
 return {v:1,id:String(m.id),name:String(m.name??'').slice(0,40)||'Mock draft',at:Number.isFinite(m.at)?m.at:null,me:m.me,year:m.year,list:m.list,way:m.way,order:m.order,drawn:m.drawn,given:m.given,seed:m.seed,picks:m.picks,mine:(Array.isArray(m.mine)?m.mine:[]).filter(Number.isInteger)};
}
/** The mock in hand and the saved ones, in this browser only. */
export function mockShelf(browser,franchiseId){
 const place=placeFor(browser,franchiseId),{store}=place,key=place.key('mocks.'+franchiseId),raw=store.get(key);let data={now:readMock(raw?.now),saved:(Array.isArray(raw?.saved)?raw.saved:[]).map(readMock).filter(Boolean).slice(0,MOST_SAVED)};
 const write=()=>store.set(key,data);
 return {get now(){return data.now;},get saved(){return data.saved;},set(m){data={...data,now:m};return write();},
  save(m){if(data.saved.length>=MOST_SAVED&&!data.saved.some(x=>x.id===m.id))return false;data={...data,saved:[m,...data.saved.filter(x=>x.id!==m.id)]};write();return true;},
  forget(id){data={...data,saved:data.saved.filter(x=>x.id!==id)};write();}};
}

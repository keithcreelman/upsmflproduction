// The years on a contract won at auction. He starts on a one-year contract; through the September contract deadline his team may make it two or three years at
// the same average, the same salary every year or loaded. Rules: docs/league_context_v1.md A2, A3, C2 and T3.1. The arithmetic is yearsOnWin, which the auction
// room uses too; this adds who may have one, whether the window is open, and each check in words. Pure: no page code, nothing is sent.
import {yearsOnWin,THREE_YEAR_MOST} from '../live_rooms/win_years.js';
import {LIMITS,baseStatus,guaranteeOf} from './restructure.js';
import {calendarDay,dayLabel,easternDay} from './cap_team.js';
import {moneyExact} from '../format/index.js';

export const LENGTHS=Object.freeze([2,3]);
/** How he was won, by the contract MFL gives him. A waiver claim counts only when it was made by the contract deadline. */
const WON=Object.freeze({'Vet-FAA':'Free Agent Auction','Rookie-FAA':'Free Agent Auction','Vet-ERA':'Expired Rookie Auction','Vet-WW':'Preseason waivers','Rookie-WW':'Preseason waivers'});
const DAY=864e5,daysTo=(day,today)=>Math.round((Date.parse(day)-Date.parse(today))/DAY);
/** The window for one season: {season, closes: day or null, open: true | false | null, left: days, words}. today: an Eastern day. */
export function auctionWindow(snapshot,season,today){
 const closes=calendarDay(snapshot,season,'contractDeadline')?.start??null,left=closes?daysTo(closes,today):null;
 return {season,closes,left,open:closes?left>=0:null,
  words:!closes?'The '+season+' contract deadline isn’t set yet.':left<0?'It closed '+dayLabel(closes)+'.':left===0?'It closes today, '+dayLabel(closes)+'.':'Through '+dayLabel(closes)+'.'};
}
/** Whether one contract may still have its years set. -> null when it isn't an auction win, or {row, how, price, state: 'open' | 'closed' | 'unknown', why}. */
export function auctionWin(row,window){
 const c=row.contract,how=c&&WON[c.contractStatus];
 if(!how||c.term!==1||c.remainingYears!==1)return null;
 const win={row,how,price:c.currentSalary,traded:row.joined?.kind==='trade',taxi:row.status==='taxi'},say=(state,why)=>({...win,state,why});
 if(/WW$/.test(c.contractStatus)){
  const claim=row.pickup&&['freeAgent','blindBid'].includes(row.pickup.kind)?easternDay(row.pickup.at):null;
  if(claim&&window.closes&&claim>window.closes)return null;   // claimed during the season: that is an MYM, not this
  if(!claim)return say('unknown','When he was claimed isn’t known, so whether this window is his can’t be told.');
 }
 if(row.tagLimit)return say('closed',row.tagLimit.why);   // a tag's limits rule this out too, until he has been through the auction (C8)
 return window.open===null?say('unknown',window.words):window.open?say('open',window.words):say('closed',window.words);
}
/** Every auction win on one team, and the contracts whose years were already set. log: rows of the league's contract record, or null when there is none. */
export function auctionContracts(snapshot,team,log=null){
 const window=auctionWindow(snapshot,team.season,team.today),order={open:0,unknown:1,closed:2};
 const wins=team.rows.map(r=>auctionWin(r,window)).filter(Boolean).sort((a,b)=>order[a.state]-order[b.state]||b.price-a.price||a.row.name.localeCompare(b.row.name));
 const set=(log??[]).filter(e=>e.kind==='myac'&&!e.void&&e.team===team.franchiseId).map(e=>({entry:e,row:team.rows.find(r=>r.id===e.player)??null,how:WON[baseStatus(e.was?.type??e.now.type)]??null,price:e.was?.years[0]??null,years:e.now.years,...shapeOf(e.now.years)}));
 return {window,wins,set,recorded:log!==null};
}
/** {loaded, kind: 'flat' | 'front' | 'back' | null (uneven, with the first year at the average)} */
export function shapeOf(years){
 const average=years.reduce((a,b)=>a+b,0)/years.length;
 return years.every(v=>v===years[0])?{loaded:false,kind:'flat'}:{loaded:true,kind:years[0]>average?'front':years[0]<average?'back':null};
}
export const SHAPES=Object.freeze({flat:'Same every year',front:'Front-loaded',back:'Back-loaded'});
/** The contract MFL would show afterward: the type stays, a rookie's too (the league's own fix of September 2, 2026, after 17521 was written the day before), and a loaded one gets its ending. */
export const typeAfter=(status,kind)=>baseStatus(status)+(kind==='front'?'-FL':kind==='back'?'-BL':'');
/** What a cut would rest on: the guarantee, or for a small contract the flat charge the rules give it. */
export const guaranteeWords=(total,first)=>total>4*LIMITS.step?{amount:guaranteeOf(total,first),why:'75% of the total.'}
 :{amount:null,flat:LIMITS.step,why:'A contract of '+moneyExact(4*LIMITS.step)+' or less has no 75% guarantee. Cutting him costs '+moneyExact(LIMITS.step)+' while two or more years are left, and nothing in his last year.'};
/**
 * Every check on one set of years.
 * held: {loaded, unknown, three} without him. room: this season's room if his winning price is already counted, else the room he would come out of (won: false);
 * a number, [least, most], or null. -> {ok, checks: [[true | false | null, words]], total, least, kind, status, guarantee, change}
 */
export function checkYears({price,schedule,held=null,taxi=false,won=true,room=null,status='Vet-FAA',season}){
 const years=schedule.length,good=Number.isInteger(price)&&price>=LIMITS.step&&price%LIMITS.step===0,typed=!schedule.some(v=>v===null),total=good?price*years:null;
 if(!good)return {ok:false,checks:[[false,'Enter his winning price in whole thousands, '+moneyExact(LIMITS.step)+' or more.']],total:null,least:null,kind:null};
 const r=yearsOnWin({price,schedule,held:null,taxi}),shape=typed?shapeOf(schedule):{loaded:false,kind:null},checks=[],put=(ok,words)=>checks.push([ok,words]);
 put(LENGTHS.includes(years),years===1?'One year is what he has now.':'The total is '+moneyExact(price)+' a year for '+(years===2?'two':'three')+' years: '+moneyExact(total)+'.');
 if(!typed)put(false,'Enter a salary for each year.');
 else{
  const sum=schedule.reduce((a,b)=>a+b,0);
  if(sum!==total)put(false,'The years add up to '+moneyExact(sum)+'.');
  if(schedule.some(v=>v%LIMITS.step))put(false,'Use whole thousands.');
  if(schedule.some(v=>v<LIMITS.step))put(false,'Every year must be at least '+moneyExact(LIMITS.step)+'.');
  put(schedule[0]>=r.least,'The first year must be at least '+moneyExact(r.least)+', 20% of the total'+(r.least===total/5?'.':' rounded up.'));
  if(shape.loaded&&shape.kind===null)put(null,'The first year is exactly the average and the later years differ. The rules don’t say whether that counts as loaded, so it can’t be set.');
 }
 if(shape.loaded){
  if(taxi)put(false,'A player on the taxi squad can’t have a loaded contract.');
  if(!held)put(null,'Loaded contracts: how many you have isn’t known. The most allowed is '+LIMITS.loaded+'.');
  else put(held.loaded>=LIMITS.loaded?false:held.loaded+held.unknown>=LIMITS.loaded?null:true,'Loaded contracts after this: '+(held.loaded+1)+' of '+LIMITS.loaded+(held.unknown?', and '+held.unknown+' that can’t be told':'')+'.');
 }
 if(years===3)put(!held?null:held.three<THREE_YEAR_MOST,held?'Three-year contracts after this: '+(held.three+1)+' of '+THREE_YEAR_MOST+', counting deals with three years left and not rookies.':'Three-year contracts: how many you have isn’t known. The most allowed is '+THREE_YEAR_MOST+'.');
 const takes=typed?schedule[0]-(won?price:0):null,[low,high]=Array.isArray(room)?room:[room,room];
 if(takes!==null&&takes>0)put(low!==null&&low!==undefined&&low>=takes?true:high!==null&&high!==undefined&&high<takes?false:null,
  low===null||low===undefined||low<takes&&!(high!==null&&high!==undefined&&high<takes)?'It takes '+moneyExact(takes)+(won?' more':'')+' in '+season+'. Whether you have that much room isn’t certain.':'It takes '+moneyExact(takes)+(won?' more':'')+' in '+season+(low>=takes?', and you have the room.':'. You don’t have that much room.'));
 const ok=r.ok&&checks.every(([v])=>v===true);
 return {ok,broken:!r.ok||checks.some(([v])=>v===false),checks,total,least:r.least,kind:shape.kind,status:shape.kind?typeAfter(status,shape.kind):null,guarantee:typed?guaranteeWords(total,schedule[0]):null,change:schedule.map((v,i)=>v===null?null:i===0&&won?v-price:v)};
}

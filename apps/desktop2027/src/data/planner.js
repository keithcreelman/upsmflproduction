// The cap planner's rules, with no page code. Nothing here can send anything.
//
// An amount is a number when it is known and [least, most] when it isn't. null on either side means nobody knows how far it goes.
// Unknown is never $0: a missing price leaves the room at "At most ...", never at a number that looks settled.
//
//   make(D) -> {evaluate, across, capture, recheck, terms, held, start, one, pickKey, players}     D comes from planner_inputs.js
//   planStatus(what evaluate gave back) -> the worst thing to know about a plan, in a few words, or null
//
// Seasons are places in a list, and place 1 is ALWAYS the season being planned: 0 is the one before it, then 2 and 3. Which seasons those are comes with the league
// data (D.plan, from league_season.js), never from here. Until contracts roll over, place 0 is the season being played. Once they are proven rolled over, the season
// being planned is also the confirmed one: place 0 is a finished season, its room reads "Not known", and every contract still starts where it did. A move is one of:
//   {k:'cut', id, at:'now'|'end'}   {k:'ext', id, years:1|2, first?}   {k:'tag', id}   {k:'mym', id, years:2|3}   {k:'opt', id}
//   {k:'up', id}   {k:'rs', id, to:[dollars, one per year left]}   {k:'trade', fid, out, in, po, pi, cs, cg}
// po and pi are pick keys you send and get; cs and cg are traded salary you send and get.
import {moneyExact,rookieSalary,rookieSalaryRange} from '../format/index.js';
import {firstYearLeast,LIMITS as LOADING} from './restructure.js';
import {RULES as ROSTER} from './cap_team.js';
import {tagSide} from './tag_prices.js';
import {goodMove,goodCap,goodPick,goodRow,goodYears} from './plans.js';
import {afterSeason} from './trade_season.js';
import {capWindow} from './cap_window.js';
import {etDay} from '../live/when.js';

// ---------- the season and the limits ----------
/** The cap limit. For the seasons after next it is an assumption the owner can change (plan.cap). */
export const CAP=300000;
export const LIM=Object.freeze({loaded:LOADING.loaded,three:6,mym:ROSTER.midYearDeals,restructures:LOADING.restructures,tags:1,min:ROSTER.rosterMin,max:ROSTER.rosterMax,taxi:10,floor:ROSTER.floor,qb:5,taxiIdp:1,ir:15});
/** The rule set these limits came from. A saved scenario keeps this name, so a later change of rules can be pointed out. */
export const RULES='UPS rules read Dec 24, 2026';
const DAY=864e5,ALL=[0,1,2,3];

// ---------- amounts ----------
export const lo=a=>Array.isArray(a)?a[0]:a;
export const hi=a=>Array.isArray(a)?a[1]:a;
export const known=a=>!Array.isArray(a)&&a!=null;
const range=(least,most)=>least!=null&&least===most?least:[least,most];
const plus=(a,b)=>a==null||b==null?null:a+b;
const minus=v=>v==null?null:-v;
const halved=v=>v==null?null:v/2;
export const add=(a,b)=>range(plus(lo(a),lo(b)),plus(hi(a),hi(b)));
export const neg=a=>range(minus(hi(a)),minus(lo(a)));
export const sub=(a,b)=>add(a,neg(b));
const half=a=>range(halved(lo(a)),halved(hi(a)));
const sum=list=>list.reduce((a,b)=>a+b,0);
export const usd=moneyExact;
/** An amount in words: "$5,000", "$5,000 to $15,000", "At least $5,000", "At most $5,000", "At least $5,000 over" (room below zero), "Not known". */
export function words(a){
 if(known(a))return usd(a);
 const least=lo(a),most=hi(a);
 if(least==null&&most==null)return 'Not known';
 if(least==null)return most<0?'At least '+usd(-most)+' over':'At most '+usd(most);
 if(most==null)return 'At least '+usd(least);
 return usd(least)+' to '+usd(most);
}

// ---------- words, dates and picks ----------
const eastern=o=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',...o});
const MOMENT=eastern({weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),DATE=eastern({month:'short',day:'numeric',year:'numeric'});
/** Milliseconds -> "Wed, Dec 23, 7:58 PM ET" */
export const when=ms=>MOMENT.format(new Date(ms))+' ET';
/** "2027-05-27" -> "May 27, 2027" */
export const day=d=>DATE.format(new Date(d+'T17:00:00Z'));
/** Has this day ended, Eastern time? A date nobody has set hasn't passed. Every date here falls in daylight time. */
const after=(d,now)=>!!d&&now>Date.parse(d+'T23:59:59-04:00');
export const pickKey=p=>p.y+'-'+p.r+'-'+p.o;
/** A round 1 salary by its place in the round. */
export const R1=slot=>rookieSalary({round:1,pick:slot});
/** What a pick costs each season. Round 1 is a range until its place is known. */
export function pickCost(round,slot){
 if(round>1)return rookieSalary({round,pick:1});
 const {min,max}=rookieSalaryRange(1);
 return R1(slot)??[min,max];
}
/** The least one year of an uneven contract may be: 20% of the total, up to the next $1,000. */
export const firstLeast=firstYearLeast;
export const sideOf=tagSide;
/** A planned auction buy that can be counted: whole thousands, one to three years. */
export const goodBuy=b=>Number.isInteger(b.amt)&&b.amt>=1000&&b.amt%1000===0&&[1,2,3].includes(b.years??1);
const DEFENDERS=['DL','LB','DB'];
export const DID=Object.freeze({cut:'being cut',ext:'being extended',tag:'being tagged',mym:'getting an MYM',opt:'using the rookie option',rs:'being restructured',out:'being traded away',get:'coming in a trade',up:'moving up from taxi'});
/** What a player may already have had done, earlier in the same plan, for each move still to be allowed. */
export const AFTER=Object.freeze({cut:['get','up'],ext:['get','up'],tag:['get','up'],mym:['up'],opt:['get','up','rs'],rs:['get','up','ext','mym','opt'],up:['get'],out:['ext','tag','mym','rs','opt','up','get'],get:[]});
const PLACE={ROSTER:'the active roster',INJURED_RESERVE:'injured reserve',TAXI_SQUAD:'the taxi squad'};
const LIMIT_WORDS={cap:'The cap limit',floor:'The cap floor',loaded:'The loaded contract limit',three:'The three-year contract limit',mym:'The MYM limit',restructures:'The restructure limit',tags:'The tag limit on each side',min:'The player minimum',max:'The player maximum',taxi:'The taxi limit',taxiIdp:'The taxi defender minimum',qb:'The quarterback limit'};

// ---------- one contract inside a plan ----------
// {id, pos, y: salary by season, ld: loaded (1, 0, null can't be told), rk: rookie contract, pickup: rookie contract that didn't come from the Rookie Draft,
//  taxi, ir, did: what the plan has done so far, up: first season off the taxi squad, inn: came in a trade, ghost: gone after this season}
// nl, nld and nrk are years left, loaded and rookie for THIS season's limits, which an off-season move never changes. cur: the place of the season the league has confirmed.
/** A season past the end of a contract costs a true $0. */
const payIn=(r,k)=>r.y[k]==null?0:r.y[k];
/** Where the confirmed season sits: place 1 once contracts have rolled over, else place 0, as in everything saved before that could happen. */
const placeNow=x=>x.cur===1?1:0;
/** On the taxi squad in season k? The added years of an extension are always on the active roster. */
const onTaxi=(r,k)=>r.taxi&&!(r.up&&k>=r.up);
/** What a contract counts in season k. For an extended taxi player the rules don't say what happens before the added years, so that is a range. */
function pay(r,k){
 const salary=payIn(r,k);
 if(onTaxi(r,k))return r.up&&r.y[k]!=null?[0,salary]:0;
 return k===placeNow(r)&&r.ir?half(salary):salary;
}
const total=(state,k)=>[...state.values()].reduce((a,r)=>add(a,pay(r,k)),0);
/** A rookie contract signed at auction or off waivers in the player's NFL rookie season. */
const isPickup=status=>/^Rookie-(?!Draft|Ext)/.test(status??'');
/**
 * Left out of the six three-year contracts? A rookie contract issued in the player's NFL rookie season is, however the player was acquired
 * (commissioner ruling, December 23, 2026). The contract decides, not the player: once it is extended it counts like any other.
 */
const exempt=(r,rookie)=>!!rookie||r.pickup&&!r.did.includes('ext');
/** How one contract counts in season k, or null when it doesn't. */
function standing(r,k){
 if(k===0)return r.nl==null?null:{taxi:r.taxi,loaded:r.nld,left:r.nl,exempt:exempt(r,r.nrk)};
 return r.y[k]==null||r.ghost?null:{taxi:onTaxi(r,k),loaded:r.ld,left:r.y.length-k,exempt:exempt(r,r.rk)};
}
/** Everything a limit is checked against, for one season. A contract counts toward the six only while it has three years left. today: as rosters stand now. */
function limits(state,k,today=k===0){
 const n={loaded:0,unknown:0,three:0,players:0,taxi:0,taxiIdp:0};
 for(const r of state.values()){
  const s=standing(r,k);
  if(!s)continue;
  // This season the 27 to 30 is the active roster, and a player on injured reserve isn't on it (league_context_v1.md §B3).
  if(!s.taxi){if(!(today&&r.ir))n.players++;}
  else{n.taxi++;if(DEFENDERS.includes(r.pos))n.taxiIdp++;}
  if(s.loaded===1)n.loaded++;
  else if(s.loaded==null)n.unknown++;
  if(s.left===3&&!s.exempt)n.three++;
 }
 return n;
}

// ---------- next season's lineup ----------
const STARTERS={QB:1,RB:2,WR:2,TE:1,PK:1,PN:1,DL:2,LB:2,DB:2},SPOTS=18;
/** The starting spots the signed players and planned buys can fill next season. */
function lineup(state,buys){
 const n={};let none=0;
 const count=pos=>{if(!pos)none++;else n[pos]=has(pos)+1;};
 const has=pos=>n[pos]===undefined?0:n[pos];
 for(const b of buys)count(b.pos);
 for(const r of state.values())if(r.y[1]!=null&&!onTaxi(r,1))count(r.pos);
 const extra=pos=>Math.max(0,has(pos)-STARTERS[pos]),short={};
 for(const [pos,need] of Object.entries(STARTERS))if(has(pos)<need)short[pos]=need-has(pos);
 // two flex spots (RB, WR, TE), one superflex (those or a QB), one more defender
 const skill=extra('RB')+extra('WR')+extra('TE');
 const flex=Math.max(0,2-skill),sf=Math.max(0,1-extra('QB')-Math.max(0,skill-2)),df=Math.max(0,1-extra('DL')-extra('LB')-extra('DB'));
 return {n,none,need:{...STARTERS},short,flex,sf,df,filled:SPOTS-sum(Object.values(short))-flex-sf-df};
}

// ---------- small helpers ----------
const copy=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const no=(why,kind='rule')=>({ok:false,why,kind});
const playersIn=moves=>new Set(moves.flatMap(m=>m.k==='trade'?[...(m.out??[]),...(m.in??[])]:[m.id]));
/** A count with nothing known about what was used before this scenario is "at least" this many. */
const countOf=(used,here)=>known(used)?used+here:[here,null];

/**
 * Where a plan stands, worst first, for every place that shows one without its whole list of problems: {key, text}. null only when nothing is broken, left
 * out, unknown, unsettled or worth checking. x: what evaluate gave back, or the same thing out of a saved scenario.
 */
export function planStatus(x){
 const left=x.items.filter(i=>!i.ok).length,out=left?`${left} not counted`:'',open=a=>lo(a)==null||hi(a)==null;
 if(x.stop.length)return {key:'stop',text:'Breaks a rule'+(out?', '+out:'')};
 if(out)return {key:'out',text:out};
 if(x.room.some((a,k)=>k>=placeNow(x)&&!known(a))||open(x.after[1])||x.unknown?.length||[0,1].some(k=>x.lim[k].unknown)||[x.mym,x.rs].some(n=>!known(n)&&lo(n)>0))return {key:'unknown',text:'Part of it isn’t known'};
 if(x.asks?.length)return {key:'asks',text:'A rule isn’t settled'};
 return x.warn.length?{key:'check',text:'Something to check'}:null;
}

// ---------- is a saved copy whole? ----------
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v),listOf=(v,test)=>Array.isArray(v)&&v.every(test),text=v=>typeof v==='string';
const goodTerms=v=>isObject(v)&&text(v.n)&&Array.isArray(v.y),goodResult=(r,moves)=>isObject(r)&&listOf(r.items,i=>isObject(i)&&isObject(i.m))&&Array.isArray(moves)&&r.items.length===moves.length
 &&['room','after','pen','buy','caps','stop','warn'].every(k=>Array.isArray(r[k]))&&listOf(r.lim,isObject)&&r.lim.length===3&&['room','after','pen','buy','caps'].every(k=>r[k].length===ALL.length)&&isObject(r.lineup)&&r.items.every(i=>!i.ok||Array.isArray(i.d));
const each=(v,test)=>isObject(v)&&Object.entries(v).every(test);
/** Each part of a saved scenario: [name, words, whole?]. A part that is gone is named; it is never filled in. What a live plan couldn't hold is damaged here too. */
const PARTS=[['moves','its moves',v=>listOf(v,goodMove)],['pk','what its picks cost',v=>each(v,goodPick)],['buys','its planned auction spending',v=>listOf(v,b=>goodRow(b)&&(b.years==null||goodYears(b.years)))],
 ['cap','the cap limits it assumed',v=>each(v,goodCap)],['team','the roster it was made for',v=>isObject(v)&&Object.values(v).every(goodTerms)],['other','the other teams’ players in it',v=>isObject(v)&&Object.values(v).every(x=>x===null||goodTerms(x))],
 ['held','the draft picks held then',v=>listOf(v,text)],['season','the season it was saved for',(v,s)=>seasonOf(s)!==null],['lim','the limits then',isObject],['booked','the penalties already charged then',v=>v!==undefined],['room',s=>`the ${seasonOf(s)===null?'cap':seasonOf(s)+placeNow(s)} room then`,v=>v!==undefined],['res','what it came to',(v,s)=>goodResult(v,s.moves)]];
/** The parts of a saved scenario that are missing or damaged, in words. Any one of them and it can't be compared. */
export const missingParts=(s,only=null)=>PARTS.filter(([key,,whole])=>(!only||only.includes(key))&&!whole(s?.[key],isObject(s)?s:{})).map(([,words])=>typeof words==='function'?words(isObject(s)?s:{}):words);
/** The season before the one a scenario plans for. One from before that was kept says it in its picks: every team holds its own round 6 pick for the next season. */
export const seasonOf=s=>Number.isInteger(s?.season)?s.season:/^\d{4}-/.test(s?.held?.[0]??'')?Number(s.held[0].slice(0,4))-1:null;
/** Dates a plan's moves rest on, in words. */
const DATE_WORDS={tagDeadline:'The tag deadline',freeAgentAuction:'The Free Agent Auction',contractDeadline:'The contract deadline'};
/** A single limit that wasn't kept. The rest can still be compared. */
const missingLimits=s=>Object.entries(LIMIT_WORDS).filter(([key])=>!Number.isFinite(s.lim[key])).map(([,label])=>`${label} on that day wasn’t kept, so it can’t be compared.`);

/**
 * D: {fid, now, asOf, season: the one the league has confirmed, plan: the one being planned, players:[{id,n,pos,st,fid,win:[[kind, closes, opens in words]]}], x:{player id: contract}, booked:{fid: amount, or null},
 *     picks:[{y,r,o,h}] or null, firsts:[every first round a bracket can still give, [{team: spot}]] or null, used:{mym:{fid:n}, rsNext:{fid:n}}, cal:{key:date}, opens:{at}, names:{fid:name}, room:{fid: room this season}}
 *     finals and auctionEnds: the title game's week and the last day of the next auction, or null. afterSeason and capReturns: the settings in trade_season.js and
 *     cap_window.js, left out to use the league's.
 */
export function make(D){
 const NEXT=D.plan??D.season+1,BASE=NEXT-1,cur=D.season===NEXT?1:0;   // cur: 1 once contracts have rolled over to the season being planned
 if(!Number.isInteger(NEXT))throw Error('planner: which season is being planned isn’t known');
 const capOf=(plan,k)=>k===0?CAP:plan.cap?.[BASE+k]??CAP;
 const BY=new Map(D.players.map(p=>[p.id,p])),TEAM=new Map(),MOST=D.most??LIM.max;   // MOST: active players allowed today. LIM.max is the limit after the contract deadline
 for(const p of D.players)if(p.fid)TEAM.set(p.fid,[...(TEAM.get(p.fid)??[]),p]);
 const roster=f=>TEAM.get(f)??[],signed=f=>roster(f).filter(p=>D.x[p.id]);
 /** Counting against the cap, with no contract on record: what the player costs is unknown, never $0. */
 const unread=f=>roster(f).filter(p=>!D.x[p.id]);
 /** One team's counts. A player with no contract on record still fills a spot this season. */
 const tally=(f,state,k)=>{const n=limits(state,Math.max(k,cur),k===0);if(k===0)n.players+=unread(f).filter(p=>p.st==='ROSTER').length;return n;};
 const name=f=>D.names[f]??'Another team';
 /** The picks a team holds. Everyone's own round 6 pick stays with them. */
 const held=(f,y=NEXT)=>[...(D.picks??[]).filter(p=>p.h===f&&p.y===y).map(p=>({...p})),{y,r:6,o:f,h:f}].sort((a,b)=>a.r-b.r||(a.o===f?-1:1));
 const contractOf=(p,extra)=>{const x=D.x[p.id];return {id:p.id,pos:p.pos,y:x.y.slice(),ld:x.ld,rk:x.rk,pickup:isPickup(x.cs),taxi:p.st==='TAXI_SQUAD',ir:p.st==='INJURED_RESERVE',did:[],cur,...extra};};
 /** The contracts a plan starts from. */
 const start=f=>new Map(signed(f).map(p=>{const x=D.x[p.id];return [p.id,contractOf(p,{nl:x.y.length,nld:x.ld,nrk:x.rk})];}));
 const windowOf=(p,kind,now)=>{const all=(p.win??[]).filter(w=>w[0]===kind);return {open:all.find(w=>w[1]>now)??null,last:all[0]??null};};

 // ---------- the moves ----------
 // Each takes {p: player, x: recorded contract, r: contract in the plan, m: move, end: last season, mine: on the roster before this scenario}, the plan's
 // state and its context c. The answer is no(why) with nothing changed, or {ok:true, pen, cash, by, later, ask, note, unknown} with the state changed.
 const unpriced=p=>'The penalty for cutting '+p.n+' isn’t known.';
 const penalty=(p,v)=>({ok:true,pen:v??[0,null],unknown:v==null?[unpriced(p)]:[]});
 function cut({p,x,r,m,end,mine},state,c){
  if(after(D.cal.freeAgentAuction,c.now))return no(`A cut after the auction starts is charged to ${cur?`the ${NEXT+1} cap`:'the season after next'}. The planner can’t price that yet.`,'unknown');
  const atEnd=!cur&&(m.at==='end'||!mine);   // contracts have rolled over: a cut planned for then is a cut now
  if(cur&&r.y.length<2)return no(`The contract ended with the ${end} season, so there is nothing left to cut.`);
  if(atEnd&&r.y.length<2)return no(`The contract expires after ${end}, so there is nothing left to cut then.`);
  state.delete(m.id);c.gone.set(m.id,'cut');
  if(atEnd){
   // still here for this season's cap and limits
   state.set('~'+m.id,{...r,y:[r.y[0]],did:['cut'],ghost:1});
   return {...penalty(p,x.end),later:'When contracts roll over to '+NEXT,ask:x.rolls?[`The rules don’t say what cutting ${p.n} costs after the season but before contracts roll over in March: nothing, or ${usd(x.rolls)}. This waits for the rollover.`]:[]};
  }
  const pickupWeek=/WW|MYM/.test(x.cs)&&known(x.cut)&&x.cut>0;
  return {...penalty(p,x.cut),ask:pickupWeek?['The rules disagree on whether the week a player was picked up counts as earned. This counts it.']:[]};
 }
 function midYear({p,x,r,m},state,c){
  if(x.tl)return no(x.tl);
  const w=windowOf(p,'mym',c.now);
  if(!x.mym&&!w.last)return no('Only a player picked up in the last 14 days can get an MYM.');
  if(!w.open)return no(`The mid-year window closed ${w.last?when(w.last[1]):'already'}.`,'closed');
  if(![2,3].includes(m.years))return no('An MYM is two or three years.');
  for(let i=1;i<m.years;i++)r.y[cur+i]=r.y[cur];
  r.nl=m.years;r.rk=0;r.did.push('mym');c.mym++;
  return {ok:true,by:w.open[1]};
 }
 /** When an extension has to be done by: {by, later} or a refusal. */
 function extensionTime({p,x,r,mine},rookie,now){
  if(r.y.length===2){
   // this is the last contract year now. A veteran has until the contract deadline, a rookie until the next rookie extension deadline (league_context_v1.md §C4)
   if(cur&&!x.rk)return after(D.cal.contractDeadline,now)?no('Extensions closed at the contract deadline.','closed'):{by:D.cal.contractDeadline??null,later:null};
   return {by:null,later:`In ${NEXT}, the last contract year`};
  }
  if(rookie)return after(D.cal.tagDeadline,now)?no(`Rookie extensions closed ${day(D.cal.tagDeadline)}.`,'closed'):{by:D.cal.tagDeadline,later:null};
  if(!mine)return no('The extension window will be over before trades reopen.','closed');
  const w=windowOf(p,'extend',now);
  if(!w.open)return no(w.last?`The extension window closed ${when(w.last[1])}.`:'The extension window has closed.','closed');
  return {by:w.open[1],later:w.open[2]&&now<w.open[1]-14*DAY?'Opens '+w.open[2]+' ET':null};
 }
 /** The added years: even, or a two-year extension with its years moved apart. */
 function addedYears(price,m){
  if(m.first==null)return {years:Array(m.years).fill(price),loaded:0};
  const both=price*2,least=firstLeast(both),second=both-m.first;
  if(m.years!==2)return no('Only a two-year extension can be split unevenly.');
  if(m.first%1000||m.first<least||second<least)return no(`Each added year must be at least ${usd(least)}, 20% of the ${usd(both)} total.`);
  return {years:[m.first,second],loaded:m.first!==second?1:0};
 }
 function extend(at,state,c){
  const {x,r,m,end}=at,first=r.y.length,rookie=!!x.rk&&first===1;
  if(/tag/i.test(x.cs))return no('A tagged player can’t be extended.');
  if(x.tl)return no(x.tl);
  if(first>2)return no(`Only a player in the last contract year can be extended. This contract runs through ${end}.`);
  const time=extensionTime(at,rookie,c.now);
  if(time.ok===false)return time;
  const price=x['e'+m.years];
  if(price==null)return no('The league’s price for this isn’t known, so it can’t be counted.','unknown');
  const added=addedYears(price,m);
  if(added.ok===false)return added;
  const ask=[];
  if(r.taxi)ask.push(`The rules don’t say whether extending a taxi player moves that player to the active roster right away. If it does, ${words(r.y.at(-1))} counts in ${BASE+first-1} too.`);
  if(added.loaded&&!r.rk)ask.push('The rules don’t say whether 20% is measured on the two added years or the whole contract. This uses the two added years.');
  r.y.push(...added.years);
  // A veteran extended in the final season is signed now: this season plus the added years. Two added years make it a three-year contract at once
  // (commissioner ruling, December 23, 2026).
  if(first===1&&!rookie){r.nl=1+m.years;r.nld=added.loaded;}
  if(r.taxi)r.up=first;
  r.ld=added.loaded;r.rk=0;r.did.push('ext');
  return {ok:true,...time,ask};
 }
 function tag({p,x,r,end},state,c){
  if(/tag/i.test(x.cs))return no('Tagged for this season, so the Free Agent Auction comes next.');
  if(x.tl)return no(x.tl);
  if(r.y.length!==1)return no(`Only a player whose contract is ending can be tagged. This contract runs through ${end}.`);
  if(r.taxi)return no('A taxi squad player can’t be tagged here.');
  if(!x.tg)return no('This player can’t be tagged.');
  if(after(D.cal.tagDeadline,c.now))return no(`Tags closed ${day(D.cal.tagDeadline)}.`,'closed');
  const {p:price,al:atLeast,s}=x.tg,side=s??sideOf(p.pos),unknown=[];
  if(price==null)unknown.push(`${p.n}’s tag price isn’t known.`);
  else if(atLeast)unknown.push(`${p.n}’s tag price could be higher than ${usd(price)}.`);
  r.y[1]=price==null?[0,null]:atLeast?[price,null]:price;
  r.ld=0;r.did.push('tag');
  if(side)c.tags[side]++;
  return {ok:true,by:D.cal.tagDeadline,later:'Off-season',est:1,unknown};
 }
 function option({x,r,end},state,c){
  if(!x.op)return no('Only a first-round pick from 2025 or later has a rookie option.');
  if(after(D.cal.contractDeadline,c.now)&&end===NEXT)return no('The option deadline has passed.','closed');
  r.y.push(x.op);r.did.push('opt');
  return {ok:true,later:`Decided by the ${end} contract deadline`};
 }
 function callUp({r}){
  if(!r.taxi)return no('Already on the active roster.');
  r.taxi=false;r.did.push('up');
  return {ok:true};
 }
 /** Why these salaries can't replace the ones from next season on, or null. */
 function restructureProblem(from,to){
  const t=sum(from),least=firstLeast(t);
  if(!Array.isArray(to)||to.length!==from.length||to.some(v=>!Number.isInteger(v)||v%1000))return `Use whole thousands for each of the ${from.length} years.`;
  if(to.some(v=>v<1000))return 'Every year must be at least $1,000.';
  if(sum(to)!==t)return `The years must still add up to ${usd(t)}. They add up to ${usd(sum(to))}.`;
  if(to[0]<least)return `${NEXT} must be at least ${usd(least)}, 20% of the ${usd(t)} total.`;
  return to.every((v,i)=>v===from[i])?'That is the contract now.':null;
 }
 function restructure({r,m},state,c){
  if(r.rk)return no('The rules don’t say whether a rookie contract can be restructured, so this isn’t counted.','unclear');
  const from=r.y.slice(1),to=m.to;
  if(from.length<2)return no(`It takes at least two years left in ${NEXT}.`);
  if(!from.every(known))return no('One of the salaries isn’t known.','unknown');
  if(after(D.cal.contractDeadline,c.now))return no('Restructures closed at the contract deadline.','closed');
  const problem=restructureProblem(from,to);
  if(problem)return no(problem);
  const even=to.every(v=>v===to[0]),average=to[0]*to.length===sum(to),ask=[`The rules don’t say when off-season restructures open, or which season’s three they use. This counts them toward ${NEXT}.`];
  if(even)ask.push('The rules don’t say whether an even contract still counts as loaded after a restructure.');
  else if(average)ask.push('The rules don’t say whether uneven later years make a contract loaded when the first year is the average. This counts it as loaded.');
  r.ld=even?null:1;
  to.forEach((v,i)=>{r.y[1+i]=v;});
  r.did.push('rs');c.rs++;
  return {ok:true,later:'Off-season',ask};
 }

 // ---------- trades ----------
 /** A contract that ends this season can't be traded after it, except a rookie's, through the rookie extension deadline (league_context_v1.md §1.A6). */
 const tradeOver=(rookie,now)=>rookie&&after(D.cal.tagDeadline,now);
 const rookieTooLate=n=>no(`${n}’s rookie contract is up. The last day to trade the player was ${day(D.cal.tagDeadline)}.`,'closed');
 const tradable=(r,now=D.now)=>r.y.length>1||!!r.rk&&!tradeOver(true,now);
 // Trading is closed for this season, so a trade in a plan happens after it. Which season its money counts in is one setting for every page (trade_season.js):
 // this one until contracts roll over, for the players and the traded salary alike, or all of it next season. By the next Free Agent Auction they have rolled
 // over either way. cashIn: that season's place in the list, for a plan read at this moment.
 const NEXT_ONLY=afterSeason(D.afterSeason).counts==='next',cashIn=now=>cur||NEXT_ONLY||D.cal.freeAgentAuction&&etDay(now)>=D.cal.freeAgentAuction?1:0;
 function sendProblem(ids,state,c){
  for(const id of ids){
   const p=BY.get(id),r=state.get(id),n=p?.n??'A player';
   if(!r)return c.gone.has(id)?no(`${n} is already ${DID[c.gone.get(id)]} in this scenario.`,'conflict'):no(`${n} isn’t on your roster anymore.`,'gone');
   if(r.y.length<2&&!r.rk&&(D.x[id]?.tl||/tag/i.test(D.x[id]?.cs??'')))return no(`${n}’s contract is expiring, so the player can’t be traded after this season. ${D.x[id].tl??'A tagged player can’t be extended or tagged again.'}`);
   if(r.y.length<2&&!r.rk)return no(`${n}’s contract is expiring, so the player can’t be traded after this season unless an extension or tag comes first in this scenario.`);
   if(!tradable(r,c.now))return rookieTooLate(n);
  }
  return null;
 }
 function getProblem(ids,m,c){
  if(c.sent)return null;   // what the other side of a plan sends was checked there
  for(const id of ids){
   const p=BY.get(id),x=D.x[id],n=p?.n??'A player';
   if(!p||p.fid!==m.fid)return no(`${n} isn’t with ${name(m.fid)} anymore.`,'gone');
   if(c.got.has(id))return no(`${n} is already coming in another trade in this scenario.`,'conflict');
   if(!x)return no(`No contract is recorded for ${n}.`,'unknown');
   if(x.y.length<2&&!x.rk)return no(`${n}’s contract is expiring, so the player can’t be traded after this season unless that team extends or tags first.`);
   if(!tradable(x,c.now))return rookieTooLate(n);
  }
  return null;
 }
 /** What the other team brings to a trade: its picks, and a contract. Seen from the other side of a plan, that is what the plan had made of them by then. */
 const heldBy=(m,c)=>c.sent?.get(m).picks??held(m.fid),contractIn=(id,m,c)=>c.sent?.get(m).players.get(id)??contractOf(BY.get(id));
 function pickProblem(send,get,m,c){
  if([...send,...get].some(k=>k.split('-')[1]==='6'))return no('Round 6 picks can’t be traded.');
  if(!D.picks&&(send.length||get.length))return no('Who holds each pick isn’t known.','unknown');
  const mine=c.picks.map(pickKey),theirs=heldBy(m,c).map(pickKey);
  if(send.some(k=>!mine.includes(k)))return no('You don’t hold one of those picks anymore.','gone');
  if(get.some(k=>!theirs.includes(k)))return no(`${name(m.fid)} doesn’t hold one of those picks anymore.`,'gone');
  return null;
 }
 /** The most salary that can go with these players: half of theirs in the season it counts in, in whole thousands. {most, withTaxi}, or null when a salary isn't known. */
 function salaryLimit(contracts,k){
  let active=0,taxi=0;
  for(const r of contracts){
   const v=payIn(r,k);
   if(!known(v))return null;
   if(r.taxi&&!r.up)taxi+=v;else active+=v;
  }
  const halfOf=v=>Math.floor(v/2000)*1000;
  return {most:halfOf(active),withTaxi:halfOf(active+taxi)};
 }
 function salaryProblem(amount,limit,who,k){
  if(!amount)return null;
  if(!Number.isInteger(amount)||amount<0||amount%1000)return no('Traded salary must be in whole thousands.');
  if(!limit)return no('A salary isn’t known, so the most traded salary allowed isn’t known.','unknown');
  if(amount<=limit.most)return null;
  if(amount<=limit.withTaxi)return no(`A taxi salary doesn’t count toward the limit on traded salary. The most ${who} can send is ${usd(limit.most)}.`);
  return no(`The most traded salary ${who} can send is ${usd(limit.most)}, half the ${BASE+k} salary of the players going that way.`);
 }
 function trade(state,m,c){
  const {po=[],pi=[],cs=0,cg=0}=m,k=cashIn(c.now),out=[...new Set(m.out)],get=[...new Set(m.in)];
  if(!out.length&&!po.length)return no('Add a player or a pick you send.');
  if(!get.length&&!pi.length)return no('Add a player or a pick you get.');
  const problem=sendProblem(out,state,c)??getProblem(get,m,c)??pickProblem(po,pi,m,c)
   ??salaryProblem(cs,salaryLimit(out.map(id=>state.get(id)),k),'you',k)??salaryProblem(cg,salaryLimit(get.map(id=>contractIn(id,m,c)),k),'they',k);
  if(problem)return problem;
  const tagged=out.some(id=>state.get(id).did.includes('tag')),note=[];
  c.gave.set(m,{players:new Map(out.map(id=>[id,state.get(id)])),picks:c.picks});
  for(const id of out){
   const r=state.get(id);
   state.delete(id);c.gone.set(id,'out');
   state.set('~'+id,{...r,y:[k?r.y[0]:0],ld:0,ghost:1});   // still here for this season's limits
  }
  for(const id of get){
   const from=contractIn(id,m,c);
   c.got.add(id);
   state.set(id,contractOf(BY.get(id),{y:[k?0:from.y[0],...from.y.slice(1)],ld:from.ld,rk:from.rk,pickup:from.pickup&&!from.did.includes('ext'),inn:1,taxi:false,ir:false,did:['get']}));
  }
  c.picks=[...c.picks.filter(p=>!po.includes(pickKey(p))),...heldBy(m,c).filter(p=>pi.includes(pickKey(p))).map(p=>({...p,h:c.f,via:m.fid}))];
  if(!cur&&k&&(cs||cg))note.push(`Salary can’t be traded before that, so the limit uses ${NEXT} salaries.`);
  if(tagged)note.push('A tagged player can only be traded after the tag is locked. A locked tag can’t be undone.');
  return {ok:true,cash:cs-cg,later:cur?null:k&&(cs||cg)?'When the new league year starts':'When trades reopen after the season',ask:[],note};
 }

 // ---------- one move at a time ----------
 const MOVES={cut,ext:extend,tag,mym:midYear,opt:option,up:callUp,rs:restructure};
 /** Two moves on one player that can't both be counted. */
 function clash(r,kind){
  const earlier=r.did.find(k=>!AFTER[kind].includes(k));
  if(!earlier)return null;
  if(kind==='cut'&&['ext','tag','mym','opt','rs'].includes(earlier))return no(`The planner can’t price a cut after ${DID[earlier]} yet, so it isn’t counted.`,'conflict');
  if(kind==='ext'&&earlier==='ext')return no('The rules don’t say whether a player can be extended twice before one season, so the second one isn’t counted.','conflict');
  if(kind==='ext'&&earlier==='opt')return no(`The option and an extension both start in ${BASE+r.y.length-1}. Use one or the other.`,'conflict');
  return no(`Already ${DID[earlier]} in this scenario, so only that move counts.`,'conflict');
 }
 function apply(state,m,c){
  if(m.k==='trade')return trade(state,m,c);
  if(!Object.hasOwn(MOVES,m.k))return no('This move isn’t one the planner knows.');
  const p=BY.get(m.id),r=state.get(m.id),x=D.x[m.id];
  if(!p)return no('Not on your roster anymore.','gone');
  if(!r&&c.gone.has(m.id))return no(`Already ${DID[c.gone.get(m.id)]} in this scenario, so only that move counts.`,'conflict');
  if(!x&&p.fid===c.f)return no('No contract is recorded.','unknown');
  if(!r)return no(p.fid?`Not on your roster. Now with ${name(p.fid)}.`:'Not on your roster anymore.','gone');
  return clash(r,m.k)??MOVES[m.k]({p,x,r,m,end:BASE+r.y.length-1,mine:!r.did.includes('get')},state,c);
 }

 // ---------- the whole plan ----------
 /** Is the 27 to 30 checked right now? Not from the off-season's opening until the season being planned is under way. */
 const playing=now=>!cur&&(!D.opens?.at||now<D.opens.at);
 /** Every move is tried in order on what the earlier ones left. */
 function runMoves(plan,c,caps){
  const f=c.f,state=start(f),extra=tally(f,state,0).players-limits(state,cur,true).players,base=ALL.map(k=>total(state,k)),before=[0,1,2].map(k=>tally(f,state,k)),blank=unread(f).some(p=>p.st!=='TAXI_SQUAD');
  const run={cashSeason:cashIn(c.now),state,base,before,items:[],over:[],overLoaded:[],overRoster:[],unknown:[],pen:[0,0,0,0],cash:[0,0,0,0],off:[0,0,0,0],added:[0,0,0,0]};
  const booked=D.booked[f]??[0,null];   // not known: no less than nothing
  const roomIn=k=>{
   if(k<cur)return [null,null];   // a finished season: MFL no longer shows its room
   if(k===0)return sub(sub(add(D.room[f],base[0]),total(state,0)),run.cash[0]);
   let v=sub(caps[k],total(state,k));
   if(k===1)v=sub(sub(sub(v,booked),run.pen[1]),run.cash[1]);
   return blank?[null,hi(v)]:v;
  };
  const counts=()=>new Map([...state].map(([id,r])=>[id,ALL.map(k=>pay(r,k))]));
  run.room=ALL.map(roomIn);run.first=run.room.slice();
  for(const m of plan.moves??[]){
   // it has really happened: the roster and the prices already show it, so it changes nothing here
   const done=f===D.fid?D.done?.(m)??null:null;if(done){run.items.push({m,ok:true,done:done.at,...(done.guess?{guess:true}:{}),d:[0,0,0,0],room:run.room.slice()});continue;}
   const was=counts(),then=limits(state,cur,true),loaded=[0,1].map(k=>limits(state,k).loaded),inSeason=playing(c.now),e=apply(state,m,c);
   if(!e.ok){run.items.push({m,...e,d:null,room:run.room.slice()});continue;}
   const d=change(was,counts(),e,run),now=limits(state,cur,true);
   if(m.k!=='trade'&&now.three>LIM.three&&now.three>then.three)run.over.push({m,n:now.three});
   // signed while five are already loaded: refused at the signing (league_context_v1.md §C2), whatever is cut afterward. Only a trade gets 24 hours
   const sixth=m.k==='trade'?undefined:[0,1].map(k=>limits(state,k).loaded).find((n,k)=>n>LIM.loaded&&n>loaded[k]);
   if(sixth)run.overLoaded.push({m,n:sixth});
   // MFL turns down the drop below 27 and the add over the limit when it is made (§B1), whatever comes next
   const had=then.players+extra,has=now.players+extra;
   if(inSeason&&(has<LIM.min&&has<had||has>MOST&&has>had))run.overRoster.push({m,n:has});
   run.room=ALL.map(roomIn);
   run.unknown.push(...(e.unknown??[]));
   run.items.push({m,...e,d,room:run.room.slice()});
  }
  return run;
 }
 /** What one move does to the room in each season. Salary off, salary added, penalties and traded salary are kept apart in the run's totals. */
 function change(was,now,e,run){
  const ids=[...new Set([...was.keys(),...now.keys()])],at=(map,id,k)=>map.has(id)?map.get(id)[k]:0;
  return ALL.map(k=>{
   let saved=0;
   for(const id of ids){const a=at(was,id,k),b=at(now,id,k);if(!same(a,b))saved=add(saved,sub(a,b));}
   if(lo(saved)!=null&&lo(saved)>0)run.off[k]=add(run.off[k],saved);
   else if(!known(saved)||saved!==0)run.added[k]=add(run.added[k],neg(saved));
   let room=saved;
   if(k===1&&e.pen!=null){room=sub(room,e.pen);run.pen[1]=add(run.pen[1],e.pen);}
   if(k===run.cashSeason&&e.cash){room=sub(room,e.cash);run.cash[k]=add(run.cash[k],e.cash);}
   return room;
  });
 }
 /**
  * What first-round picks can cost together. Two picks never share a spot, so they are counted as a set. A spot the owner tries out is kept and the
  * others are worked out around it. D.firsts holds every first round that can still happen; without it any spots could come up.
  * -> {total, one: pick key -> cost of that pick}. A cost is a number, or [least, most].
  */
 function firstRound(picks,plan){
  const one=new Map(),spotOf=p=>plan.pk?.[pickKey(p)]?.slot??null,span=list=>{const a=Math.min(...list),b=Math.max(...list);return a===b?a:[a,b];};
  let total=0;
  const groups=D.firsts?.length?D.firsts.map(ends=>({ends,mine:picks.filter(p=>p.o in ends[0])})):[];
  const loose=picks.filter(p=>!groups.some(g=>g.mine.includes(p)));
  for(const {ends,mine} of groups){
   if(!mine.length)continue;
   const chosen=mine.filter(spotOf),open=mine.filter(p=>!spotOf(p)),fit=ends.filter(e=>chosen.every(p=>e[p.o]===spotOf(p))),from=fit.length?fit:ends;
   for(const p of chosen){const v=pickCost(1,spotOf(p));one.set(pickKey(p),v);total=add(total,v);}
   for(const p of open)one.set(pickKey(p),span(from.map(e=>R1(e[p.o]))));
   if(open.length)total=add(total,span(from.map(e=>open.reduce((n,p)=>n+R1(e[p.o]),0))));
  }
  const taken=loose.map(spotOf).filter(Boolean),left=Array.from({length:12},(_,i)=>i+1).filter(n=>!taken.includes(n)),open=loose.filter(p=>!spotOf(p)),cost=list=>list.reduce((n,s)=>n+R1(s),0);
  for(const p of loose){const v=pickCost(1,spotOf(p));one.set(pickKey(p),v);if(spotOf(p))total=add(total,v);}
  if(open.length)total=add(total,open.length>left.length?[lo(pickCost(1))*open.length,hi(pickCost(1))*open.length]:[cost(left.slice(-open.length)),cost(left.slice(0,open.length))]);
  return {total,one};
 }
 /** The spots a first-round pick can still land on, best first, or null while any spot is possible. */
 const spotsOf=o=>{const ends=D.firsts?.find(e=>o in e[0]);return ends?[...new Set(ends.map(e=>e[o]))].sort((a,b)=>a-b):null;};
 /** Each pick with its cost, and what counts: a round 1 pick always, a later one unless it goes to the taxi squad. Undecided is a range. */
 function pickRows(plan,c){
  const first=firstRound(c.picks.filter(p=>p.r===1),plan);
  const rows=c.picks.map(p=>{
   const key=pickKey(p),chosen=plan.pk?.[key]??{},cost=p.r===1?first.one.get(key):pickCost(p.r),taxi=p.r===1?false:chosen.taxi??null;
   return {...p,key,slot:chosen.slot??null,taxi,cost,count:taxi===null?[0,cost]:taxi?0:cost};
  });
  return {rows,total:rows.filter(p=>p.r!==1).reduce((a,p)=>add(a,p.count),first.total)};
 }

 // ---------- what is wrong with a plan ----------
 // stop: a rule is broken. warn: may be, or has time to be fixed. asks: the rules don't settle it. info: a figure to know, with nothing wrong.
 function checkCounts(x,out){
  for(const [side,n] of Object.entries(x.tags))if(n>LIM.tags)out.stop.push(`This scenario uses ${n} ${side} tags. A team gets one.`);
  if(lo(x.mym)>LIM.mym)out.stop.push(`That is ${lo(x.mym)} MYMs this season. A team gets ${LIM.mym}.`);
  else if(!known(x.mym)&&lo(x.mym))out.warn.push(`How many MYMs this team has already used isn’t known here. A team gets ${LIM.mym} a season.`);
  if(lo(x.rs)>LIM.restructures)out.stop.push(`This scenario has ${lo(x.rs)} restructures. A team gets ${LIM.restructures} a season.`);
  else if(!known(x.rs)&&lo(x.rs))out.warn.push(`How many ${NEXT} restructures this team has already used isn’t known here. A team gets ${LIM.restructures} a season.`);
 }
 function checkLoaded({state,done,overLoaded,lim,lim0},out){
  if(!done.length)return;
  const already=out.stop.length;
  for(const k of [0,1].filter(k=>k>=cur)){
   const {loaded,unknown}=lim[k],came=k===1?[...state.values()].filter(r=>r.inn&&r.ld===1&&r.y[1]!=null).length:0;
   if(loaded>LIM.loaded&&came&&loaded-came<=LIM.loaded)out.warn.push(`A trade brings you to ${loaded} loaded contracts. The most allowed is ${LIM.loaded}, and you would have 24 hours to fix it.`);
   else if(loaded>LIM.loaded&&(k===1||loaded>lim0[k].loaded))out.stop.push(`That is ${loaded} loaded contracts in ${BASE+k}. The most allowed is ${LIM.loaded}.`);
   else if(k===1&&loaded+unknown>LIM.loaded)out.warn.push(`${unknown} contract${unknown>1?'s':''} can’t be read as loaded or not, so the limit of ${LIM.loaded} may be passed.`);
  }
  const [first]=overLoaded;
  if(first&&out.stop.length===already)out.stop.push(`${BY.get(first.m.id)?.n??'That deal'} would be loaded contract number ${first.n} when it’s signed. The most allowed is ${LIM.loaded}. Make room first.`);
 }
 /** Three-year contracts: each season on its own, and in the order the moves happen. Only a trade gets 24 hours to fix it. */
 function checkThree({state,over,lim,lim0},out){
  const most=`The most allowed is ${LIM.three}, counting deals with three years left and not rookies.`,early=over.filter(o=>o.n>lim[0].three);
  for(const o of early)out.stop.push(`${BY.get(o.m.id)?.n??'That deal'} would be three-year contract number ${o.n} when it’s signed. ${most} Make room first.`);
  for(const k of [0,1,2].filter(k=>k>=cur)){
   const n=lim[k].three;
   if(n<=lim0[k].three||n<=LIM.three||k===cur&&early.length)continue;
   const came=k?[...state.values()].filter(r=>r.inn&&r.y.length-k===3&&!exempt(r,r.rk)).length:0;
   if(n-came<=LIM.three)out.warn.push(`A trade brings you to ${n} three-year contracts in ${BASE+k}. ${most} You would have 24 hours to fix it.`);
   else out.stop.push(`That is ${n} three-year contracts in ${BASE+k}. ${most}`);
  }
 }
 function checkRoster({now,done,overRoster,down,lim,lim0,n,lineup:L,buys,planned},out){
  const active=lim[0].players,was=lim0[0].players,inSeason=playing(now);
  if(inSeason&&active<LIM.min&&active<was)out.stop.push(`That leaves ${active} on the active roster this season. A team needs ${LIM.min} all season.`);
  if(inSeason&&active>MOST&&active>was)out.stop.push(`That is ${active} on the active roster this season. The most allowed is ${MOST}.`);
  for(const low of [true,false]){
   const i=overRoster.find(o=>low?o.n<LIM.min:o.n>MOST);if(!i||(low?active<LIM.min:active>MOST))continue;
   const who=BY.get(i.m.id)?.n??'The trade';
   out.stop.push(low?`${who} would leave ${i.n} on the active roster when that move is made. A team needs ${LIM.min} all season, so add a player first.`:`${who} would make ${i.n} on the active roster when that move is made. The most allowed is ${MOST}, so make room first.`);
  }
  // the taxi squad holds at least one defender (league_context_v1.md §B2). Next season a rookie nobody has drafted yet could be it, so that is only a note
  const bare=k=>lim[k].taxiIdp<LIM.taxiIdp,needs=`It needs at least ${LIM.taxiIdp}`;
  if(inSeason&&done.length&&bare(0))out.stop.push(lim0[0].taxiIdp<LIM.taxiIdp?`The taxi squad already had no defender before this scenario. ${needs}.`:`That leaves no defender on the taxi squad this season. ${needs}.`);
  if(done.length&&bare(1))out.warn.push(`No defender is on the taxi squad for ${NEXT} yet. ${needs}, and a rookie you draft could be it.`);
  if(lim[1].taxi>LIM.taxi)out.stop.push(`That is ${lim[1].taxi} on the taxi squad${down?` for ${NEXT}, counting ${down} rookie${down>1?'s':''}`:''}. The most allowed is ${LIM.taxi}.`);
  if(n>LIM.max)out.stop.push(`That is ${n} players for ${NEXT}. The most allowed after the contract deadline is ${LIM.max}.`);
  if(L.n.QB>LIM.qb)out.warn.push(`That is ${L.n.QB} quarterbacks on the ${NEXT} active roster. The most allowed is ${LIM.qb}, checked at the contract deadline in September.`);
  if(buys<planned)out.warn.push('A planned auction buy isn’t counted. Use whole thousands, $1,000 or more.');
 }
 function checkCap({now,rest,fill,done,room:before,first,caps,buys},out){
  const room=rest[1],least=lo(room),most=hi(room),cap=capAt(now),next=overBy(done,first,1),byTrade=cap.ahead===1&&isOver(before[1])&&!isOver(first[1])&&!next.other&&!buys;
  // from the auction on, a trade that is what puts next season over is named below with its amount, and being over doesn't stop it
  if(most!=null&&most<0){if(!byTrade)out.stop.push(`${NEXT} is ${usd(-most)} over the cap${known(room)?'':' or more'}. The limit applies from the Free Agent Auction, so that much has to go before then.`);}
  else if(least!=null&&least<0)out.warn.push(`Depending on your rookies, ${NEXT} could be ${usd(-least)} over the cap.`);
  else if(least!=null&&fill>least)out.stop.push(`Reaching ${LIM.min} players takes at least ${usd(fill)}, and this leaves ${usd(least)}.`);
  if(!cur)thisSeason(done,first[0],cap,out);
  tradesOver(done,first,cap,out);
  // the limits for the seasons after next are assumed, so this is a note and never a broken rule
  for(const k of [2,3]){const left=hi(rest[k]);if(done.length+buys&&left!=null&&left<0)out.warn.push(`${BASE+k} would be ${usd(-left)}${known(rest[k])?'':' or more'} over the ${usd(caps[k])} limit assumed for it.`);}
 }
 const isOver=a=>hi(a)!=null&&hi(a)<0,overAmount=a=>usd(-hi(a))+(known(a)?'':' or more');
 /** Which cap a trade made at this moment is measured against, and whether it is on. D.finals is the title game's week; D.auctionEnds the last day of the next auction. */
 const capAt=now=>{const w=capWindow({day:etDay(now),season:BASE,finals:D.finals??null,opens:D.cal.freeAgentAuction??null,closes:D.auctionEnds??null},D.capReturns);return {...w,ahead:Math.max(cur,w.ahead)};};
 /**
  * The counted moves that take season k over the cap, or further over: {trades, other}. other: the first one that isn't a trade and was made with the team
  * under the cap before the plan or at some point in it. A move that only could be over isn't here.
  */
 function overBy(done,first,k){
  let was=first[k],under=!isOver(was),other=null;const trades=[];
  for(const i of done){
   const now=i.room[k];
   if(isOver(now)&&(!isOver(was)||hi(now)<hi(was))){if(i.m.k==='trade')trades.push(i);else if(under&&!other)other=i;}
   if(!isOver(now))under=true;
   was=now;
  }
  return {trades,other};
 }
 /** A trade that leaves the team over the cap: the exact amount, and what the cap means that day. It never stops a trade (ruling of September 28, 2026). */
 function tradesOver(done,first,{ahead,state},out){
  const MEANS={on:'Being over doesn’t stop a trade. While the cap applies, each team over it accepts its own exact amount.',off:'The cap is off from the end of the fantasy season to the Free Agent Auction, so this is information only.',
   may:'The cap may apply: the rules don’t settle whether it returns when the auction starts or when it ends.'},means=MEANS[state]??'Whether the cap applies then can’t be confirmed, so it is treated as on. '+MEANS.on;
  for(const i of overBy(done,first,ahead).trades)(state==='off'?out.info:out.warn).push(`${BASE+ahead} would be ${overAmount(i.room[ahead])} over the cap after the trade with ${name(i.m.fid)}. ${means}`);
 }
 /**
  * This season's cap, in the order the moves happen. A trade is never stopped by it: tradesOver() gives its amount. Any other move that takes the team over, or
  * further over after a trade did, is named; a season already over before the plan is said that way.
  * Where the rules leave a salary open the room is a range: over only when all of it is, otherwise it could be.
  */
 function thisSeason(done,first,cap,out){
  const over=isOver,could=a=>lo(a)!=null&&lo(a)<0,by=overAmount,who=i=>BY.get(i.m.id)?.n??`the trade with ${name(i.m.fid)}`;
  if(!done.length)return;
  const crosses=test=>done.find((i,k)=>test(i.room[0])&&!test(k?done[k-1].room[0]:first)),{trades,other:sure}=overBy(done,[first],0),end=done.at(-1).room[0],onlyTrades=done.every(i=>i.m.k==='trade');
  if(sure)out.stop.push(`${BASE} is ${by(sure.room[0])} over the cap after ${who(sure)}.`);
  else if(over(first)&&over(end))(!onlyTrades?out.stop:cap.ahead||cap.state==='off'?out.info:out.warn).push(`${BASE} was already ${by(first)} over the cap before this scenario.${hi(end)<hi(first)?` With it, ${BASE} is ${by(end)} over.`:''}`);
  else if(!trades.length){
   const maybe=crosses(could);
   if(maybe)(maybe.m.k==='trade'&&(cap.ahead||cap.state==='off')?out.info:out.warn).push(`${BASE} could be ${usd(-lo(maybe.room[0]))} over the cap after ${who(maybe)}, if the salary counts this season. The rules don’t settle that.`);
  }
 }
 /** What each counted move left open, and what nobody knows. */
 function carryNotes({done,room,unknown,blanks},out){
  for(const i of done){out.asks.push(...(i.ask??[]));out.warn.push(...(i.note??[]));}
  if(!known(room[1])&&unknown.length)out.warn.push(...unknown);
  if(blanks.length)out.warn.push(`No contract is recorded for ${blanks.join(', ')}, so what that costs isn’t known.`);
 }

 /** plan: {moves:[...], pk:{pick key:{slot?,taxi?}}, buys:[{amt,years?,pos?}], cap:{season: limit}}. The plan is read, never changed. */
 function evaluate(plan,{f=D.fid,now=D.now,sent=null}={}){
  const planned=plan.buys??[],buys=planned.filter(goodBuy),lasts=k=>buys.filter(b=>(b.years??1)>=k);
  const buy=ALL.map(k=>k?sum(lasts(k).map(b=>b.amt)):0),caps=ALL.map(k=>capOf(plan,k));
  const c={f,now,gone:new Map(),got:new Set(),tags:{offense:0,defense:0},mym:0,rs:0,picks:held(f),sent,gave:new Map()};
  const {state,base,before,items,over,overLoaded,overRoster,unknown,pen,cash,off,added,room,first}=runMoves(plan,c,caps);
  const done=items.filter(i=>i.ok),blocked=items.filter(i=>!i.ok),mym=countOf(D.used.mym?.[f],c.mym),rs=countOf(D.used.rsNext?.[f],c.rs);
  const {rows:picks,total:signedPicks}=pickRows(plan,c),rook=D.picks?signedPicks:[lo(signedPicks),null];
  const rest=ALL.map(k=>k?sub(sub(room[k],rook),buy[k]):room[0]);
  const lim=[0,1,2].map(k=>tally(f,state,k));
  lim[1].three+=lasts(3).length;
  const down=picks.filter(p=>p.taxi).length;
  lim[1].taxi+=down;
  // a pick with no choice between active and taxi is in neither count
  const unplaced=picks.filter(p=>p.taxi===null).length;
  const L=lineup(state,buys),n=lim[1].players+picks.filter(p=>p.taxi===false).length+buys.length,need=Math.max(0,LIM.min-n),fill=need*1000;
  const out={stop:[],warn:[],asks:[],info:[]};
  checkCounts({tags:c.tags,mym,rs},out);
  checkLoaded({state,done,overLoaded,lim,lim0:before},out);
  checkThree({state,over,lim,lim0:before},out);
  checkRoster({now,done,overRoster,down,lim,lim0:before,n,lineup:L,buys:buys.length,planned:planned.length},out);
  checkCap({now,rest,fill,done,room,first,caps,buys:buys.length},out);
  carryNotes({done,room,unknown,blanks:unread(f).map(p=>p.n)},out);
  return {cur,cashSeason:cashIn(now),items,blocked,room,buy,caps,after:rest,base,added,off,pen,cash,booked:[null,D.booked[f]??null,0,0],rook,picks,lim,lim0:before,tags:c.tags,mym,rs,
   lineup:L,n,unplaced,need,fill,stop:out.stop,warn:out.warn,info:out.info,asks:[...new Set(out.asks)],unknown,state,gave:c.gave};
 }
 /**
  * The other side of a plan: what its counted trades with one team come to for that team, in order, with each contract and pick as the plan had made it by then.
  * null when any of them can't be worked out there, which is never the same as nothing being wrong.
  */
 function across(plan,fid,{f=D.fid,now=D.now}={}){
  const {items,gave}=evaluate(plan,{f,now}),sent=new Map();
  for(const {m,ok} of items)if(ok&&m.k==='trade'&&m.fid===fid)sent.set({k:'trade',fid:f,out:m.in,in:m.out,po:m.pi??[],pi:m.po??[],cs:m.cg,cg:m.cs},gave.get(m));
  const x=evaluate({moves:[...sent.keys()]},{f:fid,now,sent});
  return x.blocked.length?null:x;
 }

 // ---------- saved scenarios ----------
 const closes=(p,kind)=>p.win?.find(w=>w[0]===kind)?.[1]??null;
 /** The facts about one player that a plan rests on. */
 function terms(id){
  const p=BY.get(id),x=D.x[id];
  if(!p||!x)return null;
  return {n:p.n,pos:p.pos??null,fid:p.fid??null,st:p.st??null,y:x.y.slice(),cut:x.cut??null,end:x.end??null,e1:x.e1??null,e2:x.e2??null,
   tag:x.tg?{p:x.tg.p??null,al:x.tg.al?1:0}:null,op:x.op??null,mym:closes(p,'mym'),ext:closes(p,'extend')};
 }
 const teamTerms=f=>Object.fromEntries(signed(f).map(p=>[p.id,terms(p.id)]));
 const plain=({state,gave,...result})=>copy(result);
 /** The league dates as they stand, and when the off-season opens. null: not set. */
 const datesNow=()=>({...Object.fromEntries(Object.keys(DATE_WORDS).map(k=>[k,D.cal[k]??null])),opens:D.opens?.at??null});
 /** Everything a scenario rested on, and what it came to, as plain data. Nothing in it is ever worked out again. */
 function capture(plan,{f=D.fid,now=D.now}={}){
  const team=teamTerms(f),other={};
  for(const id of playersIn(plan.moves??[]))if(!team[id])other[id]=terms(id);
  return {v:1,at:now,season:BASE,cur,data:D.asOf??null,rules:RULES,cal:datesNow(),lim:{...LIM,cap:CAP},moves:copy(plan.moves??[]),pk:copy(plan.pk??{}),buys:copy(plan.buys??[]),cap:copy(plan.cap??{}),
   team,other,held:held(f).map(pickKey),booked:D.booked[f]??null,room:D.room[f]??null,res:plain(evaluate(plan,{f,now}))};
 }
 const byYear=y=>y.map((v,i)=>i<cur&&y.length>cur?null:`${usd(v)} in ${BASE+i}`).filter(Boolean).join(', ');
 const contractChange=(a,b)=>`${a.n}’s contract changed. Then: ${byYear(a.y)}. Now: ${byYear(b.y)}.`;
 const amount=v=>v==null?'not known':words(v);

 /** Moves that counted when saved and don't now, or the other way round. */
 function changedMoves(s,r,put){
  r.items.forEach((i,k)=>{
   const was=s.res.items[k],n=BY.get(i.m.id)?.n??s.team[i.m.id]?.n;
   if(was?.ok&&!i.ok)put(i.kind==='closed'?'window':i.kind==='gone'?'roster':'rule',`${i.m.k==='trade'&&i.kind!=='closed'?'A trade':n??'A player'}: ${i.why}`);
   else if(was&&!was.ok&&i.ok)put('window',`${BY.get(i.m.id)?.n??'A move'}: this move counts now. It didn’t when you saved.`);
  });
 }
 function changedRoster(s,f,put){
  const now=teamTerms(f);
  for(const [id,a] of Object.entries(s.team)){
   const b=now[id],fid=BY.get(id)?.fid;
   if(!b){put('roster',fid===f?`No contract is recorded for ${a.n} anymore.`:`${a.n} is no longer on your roster${fid?`. Now with ${name(fid)}`:''}.`);continue;}
   if(a.st!==b.st)put('roster',`${a.n} moved from ${PLACE[a.st]??a.st} to ${PLACE[b.st]??b.st}.`);
   if(!same(a.y,b.y))put('roster',contractChange(a,b));
  }
  for(const [id,b] of Object.entries(now))if(!s.team[id])put('roster',`${b.n} joined your roster: ${byYear(b.y)}.`);
  for(const [id,a] of Object.entries(s.other)){
   const b=terms(id);
   if(!a||!b)continue;
   if(a.fid!==b.fid)put('roster',`${a.n} is now with ${b.fid?name(b.fid):'no team'}.`);
   if(!same(a.y,b.y))put('roster',contractChange(a,b));
  }
 }
 const PRICES=[['cut','The cost of a cut now',m=>m.k==='cut'&&m.at!=='end'],['end','The cost of a cut after the season',m=>m.k==='cut'&&m.at==='end'],
  ['e1','A one-year extension',m=>m.k==='ext'&&m.years===1],['e2','A two-year extension',m=>m.k==='ext'&&m.years===2],['op','The rookie option',m=>m.k==='opt']];
 const tagAmount=t=>(t?.al?'at least ':'')+amount(t?.p);
 /** Prices the scenario's own moves used. A price nobody planned on isn't news. */
 function changedPrices(s,put){
  for(const id of playersIn(s.moves)){
   const a=s.team[id]??s.other[id],b=terms(id),uses=test=>s.moves.some(m=>m.id===id&&test(m));
   if(!a||!b)continue;
   for(const [key,label,test] of PRICES)if(!same(a[key],b[key])&&uses(test))put('price',`${a.n}: ${label} was ${amount(a[key])}. Now ${amount(b[key])}.`);
   if(!same(a.tag,b.tag)&&uses(m=>m.k==='tag'))put('price',`${a.n}: the tag estimate was ${tagAmount(a.tag)}. Now ${tagAmount(b.tag)}.`);
  }
 }
 function changedTeam(s,f,put){
  // last season's room and this one's aren't the same figure: after contracts roll over, only the season being planned is compared
  if(placeNow(s)===cur&&!same(s.room,D.room[f]))put('price',`${BASE+cur} room was ${amount(s.room)}. Now ${amount(D.room[f])}.`);
  if(!same(s.booked,D.booked[f]))put('price',`Penalties already charged to ${NEXT} were ${amount(s.booked)}. Now ${amount(D.booked[f])}.`);
  const now=held(f).map(pickKey),lost=s.held.filter(k=>!now.includes(k)).length,got=now.filter(k=>!s.held.includes(k)).length;
  if(lost)put('roster',`${lost} of your ${NEXT} picks ${lost>1?'have':'has'} been traded away.`);
  if(got)put('roster',`You have ${got} more ${NEXT} pick${got>1?'s':''}.`);
 }
 /** What the first-round picks can cost, and a spot the scenario tried that can't happen anymore. The playoffs settle both. */
 function changedFirsts(s,r,put){
  const mine=list=>(list??[]).filter(p=>p.r===1&&!p.slot),was=new Map(mine(s.res.picks).map(p=>[p.key,p.cost])),who=p=>p.o===r.f?'Your first-round pick':`${name(p.o)}’s first-round pick`;
  for(const p of mine(r.picks))if(was.has(p.key)&&!same(was.get(p.key),p.cost))put('price',`${who(p)} could cost ${words(was.get(p.key))} a season. Now ${words(p.cost)}.`);
  for(const p of r.picks)if(p.r===1&&p.slot&&spotsOf(p.o)?.includes(p.slot)===false)put('price',`${who(p)} can’t land at 1.${String(p.slot).padStart(2,'0')} anymore. This scenario still uses that cost.`);
 }
 function changedLimits(s,put){
  const now={...LIM,cap:CAP};
  if(text(s.rules)&&s.rules!==RULES)put('rule',`It was saved under “${s.rules}”. Scenarios now use “${RULES}”, so a move that counted then may not now.`);
  for(const [key,label] of Object.entries(LIMIT_WORDS)){
   const show=v=>['cap','floor'].includes(key)?usd(v):v;
   if(!Number.isFinite(s.lim[key]))continue;   // not kept: gapsIn says so
   if(s.lim[key]!==now[key])put('rule',`${label} was ${show(s.lim[key])}. Now ${show(now[key])}.`);
  }
 }
 /** League dates that moved since, and the windows of the players the scenario's own moves touch. */
 function changedDates(s,now,put){
  if(isObject(s.cal)){
   const today=datesNow(),said=v=>v==null?'not set':day(v),moment=v=>v==null?'not set':when(v);
   for(const [key,label] of Object.entries(DATE_WORDS))if(!same(s.cal[key],today[key]))put('window',`${label} was ${said(s.cal[key])}. Now ${said(today[key])}.`);
   if(!same(s.cal.opens,today.opens))put('window',`The off-season opening was ${moment(s.cal.opens)}. Now ${moment(today.opens)}.`);
  }
  for(const m of s.moves)for(const [kind,key,label] of [['mym','mym','mid-year window'],['ext','ext','extension window']]){
   const was=m.k===kind?s.team[m.id]??s.other[m.id]:null,a=was?.[key],b=was?terms(m.id)?.[key]:null;
   if(a!=null&&b!=null&&a!==b)put('window',`${was.n}’s ${label} closed ${when(a)} when you saved. Now ${when(b)}.`);
  }
 }
 /** Limits the plan passes now and didn't when it was saved, and limits the team itself has passed since, whatever the plan does. */
 function changedStops(s,r,now,put){
  // a price or a note about one move is already told with that move
  const told=new Set([...s.res.stop,...s.res.warn,...s.res.info??[],...r.unknown,...r.items.flatMap(i=>i.note??[])]),fresh=[...r.stop,...r.warn,...r.info].filter(t=>!told.has(t));
  for(const t of fresh)put('rule',t);
  const passed=(key,k,most,words,test)=>{const n=r.lim[k]?.[key],was=s.res.lim[k]?.[key];if(n>most&&!(was>most)&&!fresh.some(t=>test.test(t)))put('rule',`The team has ${n} ${words}. The most allowed is ${most}.`);};
  for(const k of [0,1,2].filter(k=>k>=cur)){
   passed('loaded',k,LIM.loaded,`loaded contracts in ${BASE+k}`,/loaded contracts/);
   passed('three',k,LIM.three,`three-year contracts in ${BASE+k}`,/three-year contract/);
  }
  passed('taxi',0,LIM.taxi,'on the taxi squad',/on the taxi squad/);
  if(!playing(now))return;   // 27 to 30 is checked during the season
  passed('players',0,MOST,'on the active roster this season',/on the active roster this season/);
  const n=r.lim[0].players;
  if(n<LIM.min&&!(s.res.lim[0].players<LIM.min)&&!fresh.some(t=>/on the active roster this season/.test(t)))put('rule',`The team has ${n} on the active roster this season. A team needs ${LIM.min} all season.`);
  if(r.lim[0].taxiIdp<LIM.taxiIdp&&!(s.res.lim[0].taxiIdp<LIM.taxiIdp)&&!fresh.some(t=>/defender on the taxi squad this season|already had no defender/.test(t)))put('rule',`The team has no defender on the taxi squad. It needs at least ${LIM.taxiIdp}.`);
 }
 /**
  * What has changed since a scenario was saved. The scenario is read, never written.
  * -> {at, found:[{t:'window'|'roster'|'price'|'rule', x: words}], gaps:[words], res}. res is null, and nothing is compared, when a part of the copy is gone.
  */
 function recheck(s,{f=D.fid,now=D.now}={}){
  const missing=missingParts(s),head={v:1,at:now,data:D.asOf??null,rules:RULES};
  if(missing.length)return {...head,found:[],gaps:missing,res:null};
  // another season's salaries would land in the wrong years
  if(seasonOf(s)!==BASE)return {...head,found:[],gaps:[`It was saved for ${seasonOf(s)+1}, and scenarios are now for ${NEXT}, so it can’t be compared with today.`],past:seasonOf(s),res:null};
  const found=[],put=(t,x)=>found.push({t,x}),r=evaluate({moves:copy(s.moves),pk:copy(s.pk),buys:copy(s.buys),cap:copy(s.cap)},{f,now});
  changedMoves(s,r,put);
  changedDates(s,now,put);
  changedRoster(s,f,put);
  changedPrices(s,put);
  changedTeam(s,f,put);
  changedFirsts(s,{f,picks:r.picks},put);
  changedLimits(s,put);
  changedStops(s,r,now,put);
  return {...head,found,gaps:[...missingLimits(s),...(isObject(s.cal)?[]:['The league dates then weren’t kept, so they can’t be compared. Today’s dates are used.']),...(text(s.rules)?[]:['The rules it was saved under weren’t kept, so they can’t be compared.'])],res:plain(r)};
 }
 /** One move on its own, on the roster as it is. */
 const one=(m,o)=>evaluate({moves:[m]},o).items[0];
 return {base:BASE,planned:NEXT,cur,evaluate,across,capture,recheck,terms,held,start,one,pickKey,spotsOf,tradable,players:BY};
}

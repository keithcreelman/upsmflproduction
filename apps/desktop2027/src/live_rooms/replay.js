// The 2026 season, played back through the same engine the live rooms use. The engine doesn't know the difference: it gets MFL's records up to a moment.
import {inOrder,readAuction} from './auction_engine.js';
import {standing} from './money.js';
import {AUCTION_RULES} from './rules.js';
import {position} from '../format/index.js';
const MIN=60000;
/** How fast a replay runs: league time for every second you watch. */
export const SPEEDS=Object.freeze({
 auction:Object.freeze([['10m','10 minutes a second',10*MIN],['1h','1 hour a second',60*MIN],['4h','4 hours a second',240*MIN]]),
 draft:Object.freeze([['1x','Real time',1000],['30x','30 seconds a second',30000],['2m','2 minutes a second',2*MIN]])});
/** A clock that only moves when told: {at, from, to, playing, speed}. tick() is given the real time that passed, so a test needs no timer. */
export function replayClock({from,to,speed,at=from}){
 let now=Math.min(Math.max(at,from),to),playing=false,rate=speed;
 return {get at(){return now;},get playing(){return playing;},get speed(){return rate;},get ended(){return now>=to;},from,to,
  play(){if(now<to)playing=true;return playing;},pause(){playing=false;},setSpeed(v){rate=v;},
  go(ms){now=Math.min(Math.max(ms,from),to);if(now>=to)playing=false;return now;},
  tick(realMs){if(playing)this.go(now+realMs/1000*rate);return now;}};
}
export const auctionEvent=(replay,id)=>({id,opensAt:replay.events[id].opensAt*1000,lastNominationDay:replay.events[id].lastNominationDay,windows:replay.events[id].windows});
export const recordsUntil=(replay,id,now)=>replay.events[id].rows.filter(r=>r[0]*1000<=now);
/** The next moment something happened after `now`, or null. */
export function nextMoment(times,now){let best=null;for(const t of times)if(t>now&&(best===null||t<best))best=t;return best;}
export const names=replay=>new Map(replay.players.map(([id,name,pos,nfl])=>[id,{id,name,pos:pos?position(pos):null,nfl}]));
/** Every team's roster and money at one moment of the 2026 Free Agent Auction: the opening rosters, then every win, release and salary change up to then.
 *  records and touched: the same, with practice bids played in; a player won in practice keeps his practice price.
 *  past: players whose win took a team past the most it may have. The roster still counts them, because the record has them; the win isn't valid. */
export function rostersAt(replay,now,who=names(replay),{records=replay.events.faa.rows,touched=new Set()}={}){
 const f=replay.faa,roster=new Map(),s=now/1000,adjustments={...f.openingAdjustments},salary=new Map();
 const pos=id=>who.get(id)?.pos??null;
 for(const [team,id,status,pay] of f.opening){roster.set(id,{playerId:id,team,status,salary:pay,pos:pos(id)});salary.set(id,pay);}
 const past=new Set(),onRoster=team=>{let n=0;for(const p of roster.values())if(p.team===team&&p.status==='ROSTER')n++;return n;};
 const steps=[...records.filter(r=>r[1]==='W').map(r=>[r[0],()=>{roster.set(r[3],{playerId:r[3],team:r[2],status:'ROSTER',salary:r[4],pos:pos(r[3]),won:true});salary.set(r[3],r[4]);if(onRoster(r[2])>AUCTION_RULES.faa.rosterMost)past.add(r[3]);}]),
  ...f.moves.map(([at,team,added,dropped])=>[at,()=>{dropped.forEach(id=>roster.delete(id));added.forEach(id=>roster.set(id,{playerId:id,team,status:'ROSTER',salary:salary.get(id)??null,pos:pos(id)}));}]),
  ...f.statuses.map(([at,id,status])=>[at,()=>{const p=roster.get(id);if(p)roster.set(id,{...p,status});}]),
  ...f.salaries.filter(([,id])=>!touched.has(id)).map(([at,id,pay])=>[at,()=>{salary.set(id,pay);const p=roster.get(id);if(p)roster.set(id,{...p,salary:pay});}]),
  ...f.adjustments.map(([at,team,amount])=>[at,()=>{adjustments[team]=amount;}])].filter(([at])=>at<=s).sort((a,b)=>a[0]-b[0]);
 for(const [,step] of steps)step();
 return {players:[...roster.values()],adjustments,past};
}
/**
 * A team's money and spots with its leading bids held at the prices everyone can see, or at its own maximum where `maxima` has one.
 * holds: this team's bids and nominations on their way: {playerId, amount}. Each one takes its whole amount and one spot. On a player the team already leads
 * it is the same spot and the higher of the two amounts, so a bid that is both held and on the board counts once. Once his win is recorded, the win counts.
 * A hold with no readable amount makes the room unknown.
 */
export function teamAt({players,adjustments},board,team,more={}){
 return standing({roster:players.filter(p=>p.team===team),adjustments:adjustments[team]??null,limit:AUCTION_RULES.faa.capLimit,leading:leadingOf(board,team,more)});
}
/** What a team's leading bids and waiting requests hold, one line for each player. */
export function leadingOf(board,team,{maxima=new Map(),who=new Map(),holds=[]}={}){
 const pos=id=>who.get(id)?.pos??null,waiting=new Map();for(const x of holds)if((board.byPlayer.get(x.playerId)?.wonAt??null)===null)waiting.set(x.playerId,Number.isFinite(x.amount)?x.amount:NaN);
 const leads=board.open.filter(p=>p.leader===team),own=p=>maxima.get(p.playerId)?.leading?maxima.get(p.playerId).max:undefined;
 return [...leads.map(p=>({playerId:p.playerId,price:p.price,max:waiting.has(p.playerId)?Math.max(own(p)??p.price,waiting.get(p.playerId)):own(p),pos:pos(p.playerId)})),
   ...[...waiting].filter(([id])=>!leads.some(p=>p.playerId===id)).map(([id,max])=>({playerId:id,price:null,max,pos:pos(id),held:true}))];
}
/** Whether this league gave him a contract this year before `at` (seconds): drafted, or won in the Expired Rookie Auction. It goes with him in a trade. */
const signedBefore=(replay,id,at)=>(replay.draft?.picks??[]).some(p=>p[3]===id&&p[4]<at)||replay.events.era.rows.some(r=>r[1]==='W'&&r[3]===id&&r[0]<at);
/** Whether this team may go after this player: {ok, code, why}. Released by this team while under contract this offseason: never.
 *  The saved cut list only knows contracts from the spring, so this year's rookies and expired rookie wins are looked up here. */
export function cutBlock(replay,team,id){
 const cut=replay.faa.cuts.filter(c=>c[1]===team&&c[2]===id).at(-1);
 const signed=!!cut&&(cut[3]===true||signedBefore(replay,id,cut[0]));
 if(!cut||cut[3]===false&&!signed)return {ok:true,cutAt:cut?cut[0]*1000:null};
 return signed?{ok:false,code:'own_cut',cutAt:cut[0]*1000,why:'You released him this offseason while he was under contract, so you can’t bid on him.'}
  :{ok:false,code:'own_cut_unknown',cutAt:cut[0]*1000,why:'You released him this offseason and his contract then isn’t on record. Ask the commissioner before you bid.'};
}
export {inOrder,readAuction};

// One index of every player in the league data the page was built with: who he is, who has him, contract, recorded weekly scores, injury listing
// and this season's moves. Players, Market, the shared player profile and search all read it, so a player can't differ from page to page.
// Pure data, no page code. Unknown stays null, never 0.
//
// What the scores cover: every week MFL scored a player, whoever had him (`everyone` in the league data). Ranks and weekly finishes compare every player
// at the position with an MFL score: the approved Statistics rule. A copy without `everyone` (basis 'rosters') has only the weeks a player was on a UPS
// ACTIVE roster, so totals can be lower and ranks compare those weeks; every view then says so. The league's own lineups never change either way.
//
// Two different "through" weeks. Season figures (games, points, ppg, ranks, gaps, ppgMinimum) cover the UPS regular season only: `regularThrough`.
// The weekly list (weeks, finishes, lineups) and the recent averages (lastFour, recentPPG) run through `through`, playoff weeks included.
// A finished week whose scores for every player didn't load is `missing`: it is never ranked or averaged, and a player's own recorded score for it is in `later`.
import {contractSeason} from './league_season.js';
import {position,nflTeam,contractType,POSITIONS} from '../format/index.js';
import {etDay} from '../live/when.js';
import {listingOf} from '../live/listing.js';
import {franchiseById} from './sim_franchises.js';
import {initialsOf} from '../format/index.js';
import {hasSchedule,openWeek} from '../components/league/season_model.js';

// NFL bye weeks by season (public MFL list; tests/player_profile.check.mjs compares it with the repository's saved copy).
export const NFL_BYES=Object.freeze({2026:Object.freeze({ARI:14,ATL:11,BAL:13,BUF:7,CAR:5,CHI:10,CIN:6,CLE:11,DAL:14,DEN:10,DET:6,GB:11,HOU:8,IND:13,JAX:7,KC:5,LAC:7,LAR:11,LV:13,MIA:6,MIN:6,NE:11,NO:8,NYG:8,NYJ:13,PHI:10,PIT:9,SEA:11,SF:8,TB:10,TEN:9,WAS:7})});
export const ROSTER_STATUS=Object.freeze({ROSTER:'Active roster',INJURED_RESERVE:'Injured reserve',TAXI_SQUAD:'Taxi squad'});
export const RANK_BASIS='everyone';
const MOVE_WORDS=Object.freeze({trade:['Acquired by trade','Traded away'],blindBid:['Won on a blind bid','Dropped'],freeAgent:['Added as a free agent','Dropped'],
 freeAgentAuction:['Won in the Free Agent Auction','Dropped'],expiredRookieAuction:['Won in the Expired Rookie Auction','Dropped'],draft:['Drafted','Removed'],
 commissioner:['Added by the commissioner','Removed by the commissioner']});

const sumOf=weeks=>Math.round(weeks.reduce((n,v)=>n+Math.round(v*10),0))/10;
const average=weeks=>weeks.length?sumOf(weeks)/weeks.length:null;
/** Competition ranks (1, 2, 2, 4) of `value` inside each position. Players without a value are not ranked. */
function rankInto(players,value,field){
 for(const pos of POSITIONS){
  const group=players.filter(p=>p.pos===pos&&value(p)!==null).sort((a,b)=>value(b)-value(a));
  let place=0;
  group.forEach((p,i)=>{
   if(i===0||Math.abs(value(p)-value(group[i-1]))>1e-9)place=i+1;
   p[field]=Object.freeze({rank:place,of:group.length});
  });
 }
}
/** The newest finished playoff week whose lineups are here for every team, or the regular season's last week. A week with a team missing doesn't count. */
function lastScoredWeek(s,regular){
 const post=s.postseason,rows=s.postseasonLineups?.rows??[],teams=s.rows?.length;
 if(!post||!teams)return regular;
 const done=post.finalThrough??post.currentWeek-1;let w=regular;
 while(w<done&&new Set(rows.filter(r=>r.week===w+1).map(r=>r.franchiseId)).size===teams)w++;
 return w;
}
/** When each week of everyone's scores was read: [{from, to, day}], one entry a day. The saved weeks keep the saved date. */
export function readsOf(through,day,later=[]){
 const out=through>later.length?[{from:1,to:through-later.length,day}]:[];
 for(const r of later){const d=etDay(r.readAt),last=out.at(-1);if(last?.day===d)last.to=r.week;else out.push({from:r.week,to:r.week,day:d});}
 return out;
}
/** His row on the injury list, with MFL's word read the one way every page and rule reads it. */
const injuryRow=row=>{const status=listingOf(row?.status);return !row?null:status===row.status?row:{...row,status};};
/** The oldest date among the parts a page calls "rosters and injuries", so a mixed update never reads newer than it is. */
const oldest=s=>[s.rosters,s.injuries,s.contracts].map(x=>x?.snapshotDate).filter(Boolean).sort()[0]??s.snapshotDate??null;
/** This week's projections, or null when the copy has none for the week being played. Never a finished week's. */
function projected(s){
 const now=s.projections,week=s.postseason||hasSchedule(s)?openWeek(s):s.throughWeek+1;
 return now&&now.week===week?{week,readAt:typeof now.readAt==='number'?now.readAt:Date.parse(now.readAt),points:new Map(now.rows.map(r=>[r.playerId,r.points]))}:null;
}
export const figures=weeks=>{const got=weeks.filter(v=>v!==null);return {games:got.length,points:got.length?sumOf(got):null,ppg:average(got)};};
/** Places every player by his counted weeks. A player whose shown weeks are not the ones that count gets no season rank: the two wouldn't match. */
export function rankAll(players,from,to,ppgMinimum){
 const by=new Map(players.map(p=>[p,figures(p.counted.slice(from-1,to))]));
 rankInto(players,p=>by.get(p).points,'pointsRank');
 rankInto(players,p=>by.get(p).games>=ppgMinimum?by.get(p).ppg:null,'ppgRank');
 for(const p of players)if(p.counted!==p.allWeeks&&figures(p.allWeeks.slice(from-1,to)).games!==by.get(p).games){p.pointsRank=null;p.ppgRank=null;}
}
/** Weekly finish: place that week among players at the position with a counted score that week. */
export function placeWeeks(players,through){
 const weekly=Array.from({length:through},(_,i)=>{const at=new Map();for(const pos of POSITIONS){const list=players.filter(p=>p.pos===pos&&p.counted[i]!==null).map(p=>p.counted[i]).sort((a,b)=>b-a);at.set(pos,list);}return at;});
 for(const p of players)p.finishes=Object.freeze(p.weeks.map((v,i)=>{
  if(v===null)return Object.freeze({week:i+1,points:null,place:null,of:null,bye:p.bye===i+1});
  const list=p.counted[i]===null?null:weekly[i].get(p.pos);
  return Object.freeze({week:i+1,points:v,place:list?list.indexOf(v)+1:null,of:list?list.length:null,bye:false});
 }));
}
export function buildIndex(s,asked=RANK_BASIS){
 // A copy without everyone's scores can only rank what it has, and says so.
 const season=s.season,recorded=s.playerScores?.throughWeek??s.throughWeek,byes=NFL_BYES[season]??s.rosters?.byes??{};
 // A regular season being played live can be a week ahead of everyone's scores: that week is then left out and named, as a playoff week is, and the ranks still count everyone.
 const behind=hasSchedule(s)&&s.everyone?.throughWeek>=1,whole=s.everyone?.rows?.length&&(behind||s.everyone.throughWeek>=recorded)?s.everyone:null,basis=whole?asked:'rosters';
 const regularThrough=behind&&basis==='everyone'?Math.min(recorded,whole.throughWeek):recorded;
 // Ranking everyone stops at the last week everyone's scores cover. A week with only some players' scores is never ranked.
 const finished=lastScoredWeek(s,recorded),through=basis==='everyone'?Math.min(finished,whole.throughWeek):finished;
 const lost=/^week (\d+) /.exec(s.notUpdated?.weeks??'')?.[1],last=lost?Math.max(finished,Number(lost)):finished;
 const scores=new Map((s.playerScores?.rows||[]).map(r=>[r.playerId,r.weeks]));
 const every=new Map((whole?.rows||[]).map(r=>[r.playerId,r.weeks])),proj=projected(s);
 const contracts=new Map((s.contracts?.rows||[]).map(r=>[r.playerId,r])),injuries=new Map((s.injuries?.rows||[]).map(r=>[r.playerId,r]));
 const named=new Map((s.transactions?.players||[]).map(p=>[p.playerId,p]));
 // Free agents aren't in the roster score rows; their recorded weeks come from the lineups they were in.
 const lineupWeeks=new Map(),lineupTeams=new Map();
 for(const line of [...(s.playerScores?.lineups||[]).filter(l=>l.week<=recorded),...(s.postseasonLineups?.rows||[]).filter(l=>l.week>recorded)])for(const p of line.players){
  if(line.week<1||line.week>finished)continue;
  if(!lineupWeeks.has(p.playerId)){lineupWeeks.set(p.playerId,Array(finished).fill(null));lineupTeams.set(p.playerId,Array(finished).fill(null));}
  lineupWeeks.get(p.playerId)[line.week-1]=p.points;
  lineupTeams.get(p.playerId)[line.week-1]=Object.freeze({franchiseId:line.franchiseId,started:p.status==='starter'});
 }
 const moves=new Map();
 for(const r of s.transactions?.rows||[]){
  const add=(ref,side)=>{if(ref[0]!=='p')return;const id=ref.slice(1);if(!moves.has(id))moves.set(id,[]);moves.get(id).push(Object.freeze({at:r.at,kind:r.kind,franchiseId:r.franchiseId,partnerId:r.partnerId,amount:r.amount,side,byCommissioner:r.byCommissioner}));};
  r.added.forEach(x=>add(x,'added'));r.removed.forEach(x=>add(x,'removed'));
 }
 const make=(row,rostered)=>{
  const id=row.playerId,label=named.get(id);
  const name=row.name??label?.name??null,rawPos=row.position??label?.position??null;
  // Someone added since the saved copy has no roster score row, only the lineups he was in.
  const listed=lineupWeeks.get(id)??null,own=rostered?scores.get(id):null;
  const onRosters=(own?Array.from({length:through},(_,i)=>i<own.length?own[i]:listed?.[i]??null):listed?.slice(0,through))??Array(through).fill(null);
  // Every week MFL scored him: always for a free agent, and for a rostered player only when ranks count everyone.
  const full=every.size&&(!rostered||basis==='everyone')?onRosters.map((v,i)=>v??every.get(id)?.[i]??null):null;
  const weeks=Object.freeze(full??onRosters),counted=basis==='everyone'||!full?weeks:Object.freeze(onRosters);
  const regular=weeks.slice(0,regularThrough),season=figures(regular),lastFour=weeks.filter(v=>v!==null).slice(-4),recent=weeks.slice(-4).filter(v=>v!==null);
  // MFL lists a player no NFL team has as "FA". He has no team and no bye.
  const code=row.nflTeam??null,team=code&&code!=='FA'?nflTeam(code):null,bye=byes[team]??null;
  return {id,name,pos:position(rawPos),rawPos,team,bye,noTeam:code==='FA',franchiseId:rostered?row.franchiseId:null,rosterStatus:rostered?row.rosterStatus:null,locked:rostered?false:row.locked===true,
   // Who had him in a weekly lineup list, and whether he started. Null: he wasn't on a UPS active roster that week.
   lineups:Object.freeze(lineupTeams.get(id)?.slice(0,through)??Array(through).fill(null)),
   // His UPS team's own recorded scores for finished weeks that aren't ranked yet.
   later:Object.freeze((listed??[]).slice(through).map((v,i)=>Object.freeze({week:through+i+1,points:v,later:true,lineup:lineupTeams.get(id)[through+i]})).filter(w=>w.points!==null)),
   // fullSeason: his weeks are every week MFL scored him, not only the ones on a UPS active roster. injuryRead: MFL's injury list was read for him. Null: this copy has no list at all.
   weeks,counted,allWeeks:weeks,...season,fullSeason:full!==null,injuryRead:s.injuries?.rows?rostered||every.size>0:null,
   // MFL's projection for the week being played. Null: it has none for him, which is not a zero.
   projected:proj&&bye!==proj.week?proj.points.get(id)??null:null,
   lastFour:average(lastFour),lastFourGames:lastFour.length,recentGames:recent.length,recentPPG:average(recent),
   // Regular-season weeks with no score that the bye doesn't explain. Only said for players who have some scores, and never when a score falls in the listed
   // bye week: his listed team isn't the one he played that week for, so the count would be wrong.
   gaps:season.games&&(bye===null||bye>regularThrough||regular[bye-1]===null)?regular.filter((v,i)=>v===null&&i+1!==bye).length:null,
   contract:contracts.get(id)||null,injury:injuryRow(injuries.get(id)),moves:Object.freeze((moves.get(id)||[]).slice().sort((a,b)=>b.at-a.at)),
   pointsRank:null,ppgRank:null,finishes:null};
 };
 const players=[...(s.rosters?.rows||[]).map(r=>make(r,true)),...(s.market?.rows||[]).map(r=>make(r,false))];
 const ppgMinimum=Math.ceil(regularThrough/2);
 rankAll(players,1,regularThrough,ppgMinimum);
 placeWeeks(players,through);
 const byId=new Map(players.map(p=>[p.id,Object.freeze(p)]));
 return Object.freeze({season,contractSeason:contractSeason(s),through,regularThrough,ppgMinimum,basis,
  // How far free agents' scores go (null: this copy has only the weeks they were in a UPS lineup), and whose week the projections are for.
  everyoneThrough:whole?Math.min(whole.throughWeek,through):null,everyoneReads:whole?.readAt?Object.freeze(readsOf(whole.throughWeek,etDay(Date.parse(whole.readAt)),whole.later)):null,
  // Finished weeks the figures leave out: {from, to}.
  missing:last>through?Object.freeze({from:through+1,to:last}):null,projections:proj?Object.freeze({week:proj.week,readAt:proj.readAt}):null,
  snapshotDate:oldest(s),injuriesDate:s.injuries?.snapshotDate??null,contractsDate:s.contracts?.snapshotDate??s.snapshotDate??null,players:Object.freeze(players),byId});
}
/** The same players with every season figure worked out again for Weeks from..to: games, points, PPG and both ranks. A week's finish never changes. */
export function indexForWeeks(index,from,to){
 const ppgMinimum=Math.ceil((to-from+1)/2);
 const players=index.players.map(p=>{const weeks=p.allWeeks.slice(from-1,to);
  return {...p,weeks,finishes:p.finishes.slice(from-1,to),...figures(weeks),pointsRank:null,ppgRank:null};});
 rankAll(players,from,to,ppgMinimum);
 for(const p of players)Object.freeze(p);
 return Object.freeze({...index,from,to,ppgMinimum,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p]))});
}
/** The same players with the PPG ranks worked out again for another least number of games. Points ranks and every figure stay. usualMinimum: the one it replaces. */
export function withMinimum(index,least){
 if(least===index.ppgMinimum)return index;
 const players=index.players.map(p=>({...p,ppgRank:null}));
 // a player with points and no points rank has weeks that aren't the ones that count, so he has no place here either (rankAll)
 rankInto(players,p=>p.games>=least&&p.pointsRank?p.ppg:null,'ppgRank');for(const p of players)Object.freeze(p);
 return Object.freeze({...index,ppgMinimum:least,usualMinimum:index.ppgMinimum,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p]))});
}
const then=new WeakMap();
/** The index as it stood before one week: no score, finish, lineup or rank from that week or any later one is in it. Built once for each week. Who he is, his team and his contract are today's. */
export function indexBefore(index,week){
 if(!then.has(index))then.set(index,new Map());
 const kept=then.get(index);if(kept.has(week))return kept.get(week);
 const through=Math.min(week-1,index.through),regularThrough=Math.min(through,index.regularThrough),ppgMinimum=Math.max(1,Math.ceil(regularThrough/2));
 const players=index.players.map(p=>{const allWeeks=p.allWeeks.slice(0,through),counted=p.counted.slice(0,through),four=allWeeks.filter(v=>v!==null).slice(-4),recent=allWeeks.slice(-4).filter(v=>v!==null);
  return {...p,weeks:allWeeks,allWeeks,counted:p.counted===p.allWeeks?allWeeks:counted,finishes:p.finishes.slice(0,through),lineups:p.lineups.slice(0,through),later:[],projected:null,...figures(allWeeks.slice(0,regularThrough)),
   lastFour:average(four),lastFourGames:four.length,recentGames:recent.length,recentPPG:average(recent),gaps:null,pointsRank:null,ppgRank:null};});
 if(regularThrough)rankAll(players,1,regularThrough,ppgMinimum);
 for(const p of players)Object.freeze(p);
 const out=Object.freeze({...index,before:week,through,regularThrough,ppgMinimum,projections:null,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p]))});
 kept.set(week,out);return out;
}
const built=new WeakMap();
/** The index for a set of league data, built once. */
export function playerIndex(snapshot){
 if(!snapshot)return null;
 if(!built.has(snapshot))built.set(snapshot,buildIndex(snapshot));
 return built.get(snapshot);
}
export const playerName=p=>p.name??'MFL player '+p.id;
/** His UPS position. MFL also lists places that aren't a player's (XX, a coach): those are not printed. */
export const NO_POSITION='Position not listed';
export const positionText=p=>p.pos??NO_POSITION;
/** "2 yrs · Extension · back-loaded" and "Final year · Tag". Null when no contract is recorded. */
export function contractText(contract){
 if(!contract)return null;
 const {label,modifiers}=contractType(contract.contractStatus),load=modifiers.find(m=>/loaded/.test(m));
 return [contract.remainingYears===1?'Final year':contract.remainingYears+' yrs',label,load?load.toLowerCase():null].filter(Boolean).join(' · ');
}
/** Plain words for one recorded move, read from the player's side. */
export function moveText(move){
 const words=MOVE_WORDS[move.kind];
 if(move.kind==='ir')return move.side==='added'?'Moved to injured reserve':'Activated from injured reserve';
 if(move.kind==='taxi')return move.side==='added'?'Moved to the taxi squad':'Called up from the taxi squad';
 return words?words[move.side==='added'?0:1]:'Roster move';
}
/** The move that brought the player to the team that has him now, or null when it isn't in this season's log. */
export function acquisition(p){
 return p.franchiseId?p.moves.find(m=>m.side==='added'&&m.franchiseId===p.franchiseId&&!['ir','taxi'].includes(m.kind))
  ||p.moves.find(m=>m.kind==='trade'&&m.side==='removed'&&m.partnerId===p.franchiseId)||null:null;
}
/** The last team to drop a player who is now a free agent, or null when nobody dropped him this season. */
export function release(p){
 return p.franchiseId?null:p.moves.find(m=>m.side==='removed'&&['freeAgent','blindBid','commissioner'].includes(m.kind))||null;
}
// ---------- search ----------
export const searchKey=text=>String(text??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/['’.]/g,'').replace(/[^a-z0-9$]+/g,' ').trim();
const keys=new WeakMap();
// NFL teams by the names people type, so "falcons" and "atlanta" find what "ATL" does.
const NFL_NAMES=Object.freeze({ARI:'Arizona Cardinals',ATL:'Atlanta Falcons',BAL:'Baltimore Ravens',BUF:'Buffalo Bills',CAR:'Carolina Panthers',CHI:'Chicago Bears',CIN:'Cincinnati Bengals',CLE:'Cleveland Browns',DAL:'Dallas Cowboys',DEN:'Denver Broncos',DET:'Detroit Lions',GB:'Green Bay Packers',
 HOU:'Houston Texans',IND:'Indianapolis Colts',JAX:'Jacksonville Jaguars',KC:'Kansas City Chiefs',LAC:'Los Angeles Chargers',LAR:'Los Angeles Rams',LV:'Las Vegas Raiders',MIA:'Miami Dolphins',MIN:'Minnesota Vikings',NE:'New England Patriots',NO:'New Orleans Saints',NYG:'New York Giants',NYJ:'New York Jets',
 PHI:'Philadelphia Eagles',PIT:'Pittsburgh Steelers',SEA:'Seattle Seahawks',SF:'San Francisco 49ers',TB:'Tampa Bay Buccaneers',TEN:'Tennessee Titans',WAS:'Washington Commanders'});
export const nflTeamName=code=>NFL_NAMES[code]??null;
const upsNames=id=>{const name=franchiseById(id)?.name;return name?[name,initialsOf(name)]:[];};
const keyOf=p=>{if(!keys.has(p))keys.set(p,{name:searchKey(p.name),rest:searchKey([p.team,NFL_NAMES[p.team],p.pos,...upsNames(p.franchiseId)].filter(Boolean).join(' ')),initials:initialsIn(p.name),code:searchKey(upsNames(p.franchiseId)[1])});return keys.get(p);};
/** True when every word is in the text. One or two letters have to start a word: "RD" isn't every name with an r and a d side by side. words: searchKey'd. */
export function holds(words,...text){const k=searchKey(text.filter(Boolean).join(' '));return words.every(w=>w.length>2?k.includes(w):k.startsWith(w)||k.includes(' '+w));}
/** "cmc" for Christian McCaffrey, "jj" for J.J. Smith: the first letters, with a capital inside a name counted, and without it. */
const initialsIn=name=>{const w=String(name??'').normalize('NFD').replace(/[^A-Za-z .-]/g,'').split(/[ .-]+/).filter(Boolean).filter(x=>!/^(?:jr|sr|i{2,3}|iv|v)$/i.test(x));return w.length<2?[]:[w.map(x=>x[0]).join('').toLowerCase(),w.map(x=>x[0]+(/^(?:Mc|Mac|De|Di|La|Le|Van|St)[A-Z]/.test(x)?x.slice(1).replace(/[^A-Z]/g,''):'')).join('').toLowerCase()];};
/** True when every word of the query starts a word of the name, team, position or UPS franchise. */
export function matchesPlayer(p,query){
 const words=searchKey(query).split(' ').filter(Boolean);
 if(!words.length)return true;
 const k=keyOf(p),all=(k.name+' '+k.rest).split(' ');
 return words.every(w=>all.some(x=>x.startsWith(w)));
}
/** Best matches first: exact name, name starts with the query, then the rest; rostered players and higher scorers lead ties. */
export function searchPlayers(index,query,limit=8){
 const q=searchKey(query);
 if(!index||q.length<2)return {players:[],total:0};
 const score=p=>{const {name:n,initials}=keyOf(p);return n===q?0:n.startsWith(q)?1:n.split(' ').some(w=>w.startsWith(q))?2:initials.includes(q)?3:4;};
 // a franchise's initials alone find the franchise, not everyone on it
 const team=p=>keyOf(p).code===q&&score(p)===4&&!searchKey([p.team,NFL_NAMES[p.team],p.pos].filter(Boolean).join(' ')).split(' ').some(w=>w.startsWith(q))&&!searchKey(franchiseById(p.franchiseId)?.name).split(' ').some(w=>w.startsWith(q));
 const found=index.players.filter(p=>p.name&&(matchesPlayer(p,query)&&!team(p)||keyOf(p).initials.includes(q))).map(p=>[score(p),p]);
 found.sort(([a,p],[b,r])=>a-b||(r.franchiseId?1:0)-(p.franchiseId?1:0)||(r.points??-Infinity)-(p.points??-Infinity)||p.name.localeCompare(r.name));
 return {players:found.slice(0,limit).map(([,p])=>p),total:found.length};
}

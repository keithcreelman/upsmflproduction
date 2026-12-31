// The Playoffs tab's facts, worked out from the league's data and drawn elsewhere. No page code, no win chances, nothing estimated.
// One shape for every season: view {season, current, moment, weeks, me, sides, ...}; side {key, kind, seeds, byes, games}; game {id, week, status, official, slots, winner, loser, tied}.
//   status: proj (who would play if the season ended today) · wait (teams not set) · set (not started) · live · noScores (started, scores not here) · final
//   official: 'official' or 'provisional' for a final game. Scores stay provisional until the Thursday of the following week, by league rule.
import {leagueNow} from '../../../live/league_clock.js';
import {has,pointsOf,isFinal,lastRegular,weekState,liveTeam,lineupsOf,seasonRows,currentWeek} from '../../league/season_model.js';
import {PICKS,RANK,SIDES,formatOf,payoutsOf} from '../../../data/playoffs_rules.js';
import {weekStarts,weekEnds,holderAt} from '../../../data/playoffs_picks.js';
import {ifToday,placesToday} from './if_today.js';
export const KEYS=Object.freeze(['championship','hawktuah']);
export const ORDER=Object.freeze(['g1','g2','g3','g4','placement','third','final']);
const HOUR=3600,LAST=['placement','third','final'];
export const seedNo=(side,id)=>side.seeds?side.seeds.indexOf(id)+1:0;
export const seedText=(side,id)=>seedNo(side,id)?SIDES[side.key].mark+seedNo(side,id):'';
export const inGame=(g,id)=>Boolean(g&&id&&g.slots.some(s=>s.id===id));
export const slotOf=(g,id)=>g.slots.find(s=>s.id===id);
export const against=(g,id)=>g.slots.find(s=>s.id!==id);
export const gamesOf=side=>side.list??ORDER.map(k=>side.games[k]).filter(Boolean);
export const pickLabel=(n,round=1)=>round+'.'+String(n).padStart(2,'0');

// ---------- how sure a result is ----------
/** When a week's scores were read, in seconds, or null. */
const readAt=(s,week)=>{const r=(s.resultReads??[]).find(r=>r.week===week);if(r)return r.readAt/1000;const at=Date.parse(s.sourceCommitUtc??s.snapshotDate+'T12:00:00Z');return Number.isFinite(at)?at/1000:null;};
/** How many of that week's scores MFL has changed since this copy read them: named when every player's scores were read again (scripts/lib/everyone_snapshot.mjs). Once the
 *  week itself has been read again after that, it holds MFL's newer answer. */
export const scoresChanged=(s,week)=>{const at=readAt(s,week);return at!==null&&at*1000>=Date.parse(s.everyone?.readAt)?0:(s.everyone?.changed??[]).filter(c=>c.week===week).length;};
/** {state, readAt, closes, changed}: official only when the scores were read after corrections closed, at noon Eastern on the following Thursday, and MFL isn't known to say otherwise now. */
export function resultStanding(s,week){
 const closes=weekStarts(s.season,week+1)+5*HOUR,at=readAt(s,week),changed=scoresChanged(s,week);
 return {state:at!==null&&at>=closes&&!changed?'official':'provisional',readAt:at,closes,changed};
}

// ---------- the season being played ----------
/** When this week's first NFL game starts, in seconds. The schedule says so; until it has been read, the earliest it could be: noon Eastern on Thursday. */
function firstKickoff(s,games){
 const week=currentWeek(s),at=games?.week===week?Object.values(games.teams??{}).map(g=>g.kickoff).filter(k=>Number.isFinite(k)&&k>0):[];
 return at.length?Math.min(...at):weekStarts(s.season,week)+5*HOUR;
}
function weekStatus(s,week,now,begins){
 if(isFinal(s,week))return 'final';
 if(week!==currentWeek(s))return 'set';
 if(weekState(s,week)==='on')return 'live';
 return s.liveWeek?.week!==week&&now>=begins?'noScores':'set';
}
/** today: the seeds if the season ended today, in place of set ones. Nothing is known about any game then, so the first round says only who would play. */
function currentSide(s,key,weeks,now,begins,today=null){
 const all=s.seeds?.rows,seeds=today?today[key]:(key==='championship'?all.slice(0,6):all.slice(6)).map(r=>r.franchiseId),at=id=>seeds.indexOf(id);
 const post=today?[]:[...s.postseason.completed,...s.postseason.upcoming],found=(week,a,b)=>post.find(g=>g.week===week&&has(g,a)&&has(g,b))??null;
 const high=(a,b)=>at(a)<at(b)?[a,b]:[b,a];
 function make(id,week,teams,pending){
  if(!teams)return {id,week,side:key,status:'wait',official:null,slots:pending.map(p=>typeof p==='string'?{text:p}:p),winner:null,loser:null,tied:false};
  const [a,b]=high(...teams),known=found(week,a,b),status=today?'proj':known||!isFinal(s,week)?weekStatus(s,week,now,begins):'noScores',done=status==='final';
  const slot=t=>{const live=done?null:liveTeam(s,week,t);return {id:t,points:done?pointsOf(known,t):live?.started?live.points:null,started:Boolean(live?.started),playing:live?.playing??null,toPlay:live?.toPlay??null,projected:live?.started?projectedOf(live):null};};
  const slots=[slot(a),slot(b)],[x,y]=slots.map(z=>z.points),tied=done&&x===y;
  // A tie sends the higher seed through. The league has no rule for a tied final or placement game, so nobody is named.
  const winner=!done||x==null||y==null?null:x>y?a:y>x?b:LAST.includes(id)?null:a;
  return {id,week,side:key,status:done&&(x==null||y==null)?'noScores':status,official:done?resultStanding(s,week).state:null,slots,winner,loser:winner?(winner===a?b:a):null,tied};
 }
 const g1=make('g1',weeks[0],[seeds[2],seeds[5]]),g2=make('g2',weeks[0],[seeds[3],seeds[4]]),set=g1.winner&&g2.winner;
 // If these scores held: only while both games have a score, and never as a result.
 const ahead=g=>{const [a,b]=g.slots;return g.status==='live'&&a.points!=null&&b.points!=null&&a.points!==b.points?(a.points>b.points?a.id:b.id):null;},now1=[ahead(g1),ahead(g2)],hint=now1[0]&&now1[1]?now1.sort((a,b)=>at(b)-at(a)):[null,null];
 const rule=set?[g1.winner,g2.winner].sort((a,b)=>at(b)-at(a)):null;
 // The league's recorded pairing is shown as it is; reseeding says what it should be until then.
 const listed=seed=>{const g=post.find(g=>g.week===weeks[1]&&has(g,seed)&&[g.franchiseA,g.franchiseB].every(t=>rule.includes(t)||t===seed));return g?[g.franchiseA,g.franchiseB].find(t=>t!==seed):null;};
 const vsTop=rule?listed(seeds[0])??rule[0]:null,vsSecond=rule?rule.find(t=>t!==vsTop):null;
 const g4=make('g4',weeks[1],rule&&[seeds[0],vsTop],[{id:seeds[0],points:null},{text:'Lowest seed left',hint:hint[0]}]),g3=make('g3',weeks[1],rule&&[seeds[1],vsSecond],[{id:seeds[1],points:null},{text:'Other Round 1 winner',hint:hint[1]}]);
 const placement=make('placement',weeks[1],rule&&[g1.loser,g2.loser],['Round 1 loser','Round 1 loser']),both=g3.winner&&g4.winner;
 return {key,kind:'bracket',seeds,byes:seeds.slice(0,2),offRule:Boolean(rule&&vsTop!==rule[0]),games:{g1,g2,g3,g4,placement,
  third:make('third',weeks[2],both&&[g3.loser,g4.loser],['Semifinal loser','Semifinal loser']),final:make('final',weeks[2],both&&[g3.winner,g4.winner],['Semifinal winner','Semifinal winner'])}};
}
/** What a team's score is headed for: its starters' points so far plus MFL's projection for the rest. null when any starter has no projection. */
function projectedOf(live){
 const on=live.players??[];return on.length&&on.every(p=>Number.isFinite(p.finish))?Math.round(on.reduce((n,p)=>n+p.finish,0)*10)/10:null;
}
/** now: the moment the page is looked at, in seconds. It only says whether a week has begun; it never makes a result official. */
export function currentView(s,me,now=leagueNow()/1000,{games=null,divisions=null}={}){
 const begins=firstKickoff(s,games);
 const first=formatOf(s.season)?.firstWeek??lastRegular(s)+1,weeks=[first,first+1,first+2],ready=s.seeds?.rows?.length===12&&Boolean(s.postseason);
 const base={season:s.season,current:true,snapshot:s,now,weeks,me,payouts:payoutsOf(s.season),format:formatOf(s.season)};
 if(!ready){const today=ifToday(s,divisions);return {...base,moment:'seeds',sides:null,week:null,today,ifNow:today?Object.fromEntries(KEYS.map(k=>[k,currentSide(s,k,weeks,now,begins,today.seeds)])):null};}
 const sides=Object.fromEntries(KEYS.map(k=>[k,currentSide(s,k,weeks,now,begins)])),over=weeks.every(w=>isFinal(s,w));
 return {...base,moment:over?'over':'on',sides,week:over?weeks[2]:currentWeek(s)};
}

// ---------- a finished season ----------
/** season: one row of the private history. todaysId: today's team of whoever is looking; their team that season is found by owner. */
export function pastView(season,todaysId,next){
 const {firstWeek}=formatOf(season.season),weeks=[0,1,2].map(i=>firstWeek+i);
 const mine=teams=>Object.keys(teams).find(id=>teams[id].today===todaysId)??null;
 const shape=key=>{
  const side=season.sides[key],games=side.games.map(g=>{const [a,b]=g.slots,winner=a.points>b.points?a.id:b.id;
   return {id:g.id,week:g.week,side:key,status:'final',official:'official',slots:g.slots.map(x=>({...x})),winner,loser:winner===a.id?b.id:a.id,tied:false};});
  const list=games.some(g=>/^w/.test(g.id));
  return list?{key,kind:'list',seeds:null,byes:[],list:games}:{key,kind:'bracket',seeds:side.seeds,byes:side.byes,offRule:false,games:Object.fromEntries(games.map(g=>[g.id,g]))};
 };
 return {season:season.season,current:false,moment:'over',weeks,week:weeks[2],me:mine(season.teams),meNext:next?mine(next):null,teams:season.teams,nextTeams:next,sides:Object.fromEntries(KEYS.map(k=>[k,shape(k)])),
  champion:season.champion,runnerUp:season.runnerUp,score:season.score,otherScore:season.otherScore,draft:season.draft,payouts:payoutsOf(season.season),format:formatOf(season.season)};
}
/** The brackets on screen: the set ones, or before that the ones the standings would make today. */
export const bracketsOf=view=>view.sides??view.ifNow??null;
export const sideOf=(view,id)=>bracketsOf(view)&&id?KEYS.map(k=>bracketsOf(view)[k]).find(s=>s.seeds?.includes(id)||s.byes.includes(id)||gamesOf(s).some(g=>inGame(g,id)))??null:null;

// ---------- what can still happen ----------
/** Every first-round place each team can still finish on: Map id -> [places], lowest first. Plays out every game that has no winner yet, with the bracket
 *  reseeded after Round 1. A score that isn't final rules nothing out. asked: {gameId: winner} tries one outcome. */
export function possiblePlaces(side,asked={}){
 const {seeds,games}=side,out=new Map(seeds.map(id=>[id,new Set()])),at=id=>seeds.indexOf(id);
 const winners=(id,a,b)=>{const g=games[id];if(g.winner&&inGame(g,a)&&inGame(g,b))return [g.winner];return asked[id]===a||asked[id]===b?[asked[id]]:[a,b];};
 const end=(id,a,b)=>{for(const w of winners(id,a,b)){out.get(w).add(PICKS[side.key][id][0]);out.get(w===a?b:a).add(PICKS[side.key][id][1]);}};
 for(const w1 of winners('g1',seeds[2],seeds[5]))for(const w2 of winners('g2',seeds[3],seeds[4])){
  end('placement',w1===seeds[2]?seeds[5]:seeds[2],w2===seeds[3]?seeds[4]:seeds[3]);
  let [low,other]=[w1,w2].sort((a,b)=>at(b)-at(a));if(side.offRule)[low,other]=[other,low];
  for(const x of winners('g4',seeds[0],low))for(const y of winners('g3',seeds[1],other)){end('final',x,y);end('third',x===low?seeds[0]:low,y===other?seeds[1]:other);}
 }
 return new Map([...out].map(([id,set])=>[id,[...set].sort((a,b)=>a-b)]));
}
/** Each team's own first: {places, state}. state: open · provisional (one place left, on scores that can still be corrected) · settled · unknown (seeds not set). */
export function firstRoundPlaces(view){
 const out=new Map();
 if(!view.sides){for(const r of view.snapshot.rows){const places=view.today?placesToday(view.today,r.franchiseId):null;out.set(r.franchiseId,{places,state:places?'open':view.today?'either':'unknown'});}return out;}
 for(const k of KEYS){const side=view.sides[k],firm=gamesOf(side).every(g=>g.status!=='final'||g.official==='official');
  for(const [id,places] of possiblePlaces(side)){const last=LAST.map(k=>side.games[k]).find(g=>inGame(g,id));out.set(id,{places,state:places.length>1?(last?.tied?'tied':'open'):firm?'settled':'provisional'});}}
 return out;
}
/** Places a win or a loss in one game would leave a team. */
export function ifResult(side,game,id){const o=against(game,id).id;return {win:possiblePlaces(side,{[game.id]:id}).get(id),lose:possiblePlaces(side,{[game.id]:o}).get(id)};}

// ---------- who holds a pick, and when ----------
/** Points in time the draft table can be read at. at: seconds; Infinity means the newest record. */
export function moments(view){
 const start={id:'start',label:'When the playoffs began',at:weekStarts(view.season,view.weeks[0])},season={id:'season',label:'Before Week 1',at:weekStarts(view.season,1)};
 if(!view.current)return view.draft?[{id:'end',label:'When the playoffs ended',at:weekEnds(view.season,view.weeks[2])},start,season,{id:'draft',label:'When the pick was made',at:Infinity}]:[];
 const s=view.snapshot,log=s.transactions?.rows,held=Date.parse(s.draft?.inventoryAt??s.snapshotDate)/1000,out=[{id:'now',label:'Now',at:Infinity}];
 return log?.length?[...out,...[start,season].filter(m=>m.at<held&&m.at>=Math.min(...log.map(r=>r.at)))]:out;
}
/** Who held a team's own pick for the next draft at a moment: today's recorded holders with every later recorded trade undone. null when it isn't recorded. */
export function currentHolder(s,original,at=Infinity,round=1){
 let holder=s.draft?.inventory?.find(p=>p.year===s.season+1&&p.round===round&&p.originalFranchiseId===original)?.holderFranchiseId??null;
 if(holder===null||at===Infinity)return holder;
 const ref='f'+(s.season+1)+'-'+round+'-'+original;
 for(const r of [...s.transactions?.rows??[]].sort((a,b)=>b.at-a.at)){if(r.at<=at||r.kind!=='trade')continue;
  const from=r.removed.includes(ref)?r.franchiseId:r.added.includes(ref)?r.partnerId:null;if(!from)continue;
  if(holder!==(from===r.franchiseId?r.partnerId:r.franchiseId))return null;holder=from;}
 return holder;
}
/** The draft table's rows: the team that earns each place, and separately who held that pick then, who used it, and the player. */
export function draftRows(view,at=Infinity){
 if(!view.current)return (view.draft?.rows??[]).map(r=>({team:r.earnedBy,places:[r.slot],state:'made',holder:holderAt(r,at),usedBy:r.usedBy,player:r.player,moves:r.moves}));
 const places=firstRoundPlaces(view),ids=bracketsOf(view)?[...KEYS].reverse().flatMap(k=>bracketsOf(view)[k].seeds):view.snapshot.rows.map(r=>r.franchiseId);
 const rows=ids.map(id=>({team:id,...places.get(id),holder:currentHolder(view.snapshot,id,at)}));
 return view.sides?rows.map((r,i)=>[r,i]).sort(([a,i],[b,j])=>a.places[0]-b.places[0]||a.places.length-b.places.length||i-j).map(([r])=>r):rows;
}

// ---------- your stakes ----------
/** Each playoff week for one team: {week, game} · {week, bye} · {week, feeds: the unfinished game that decides it} · {week, none}. */
export function pathOf(view,id){
 const side=sideOf(view,id);if(!side)return null;
 return {side,steps:view.weeks.map((week,i)=>{
  const game=gamesOf(side).find(g=>g.week===week&&inGame(g,id));if(game)return {week,game};
  if(i===0&&side.byes.includes(id))return {week,bye:true};
  if(side.list||!view.current)return {week,none:true};
  const {g1,g2,g3,g4}=side.games,first=[g1,g2].find(g=>inGame(g,id)),semi=[g3,g4].find(g=>inGame(g,id));
  if(i===1)return first&&!first.winner?{week,feeds:first}:{week,none:true};
  if(semi)return semi.winner?{week,none:true}:{week,feeds:semi};
  return first&&!first.winner?{week,feeds:first}:{week,none:true};
 })};
}
/** Unfinished games of other teams that matter to one team: they move a pick it holds, or decide who it plays next. */
export function gamesToWatch(view,id){
 if(!view.sides||!view.current)return [];
 const mine=sideOf(view,id),live=mine?gamesOf(mine).filter(g=>inGame(g,id)&&!g.winner).map(g=>g.id):[];
 // Your next opponent comes out of the other game of your round, or out of Round 1 while you wait on a bye.
 const feeds=live.some(g=>['g1','g2'].includes(g))||mine?.byes.includes(id)&&!mine.games.g1.winner?['g1','g2']:live.some(g=>['g3','g4'].includes(g))?['g3','g4']:[];
 return KEYS.flatMap(k=>gamesOf(view.sides[k]).filter(g=>!g.winner&&g.status!=='wait'&&!inGame(g,id)).map(game=>{
  const side=view.sides[k],picks=game.slots.filter(t=>currentHolder(view.snapshot,t.id)===id).map(t=>({team:t.id,...ifResult(side,game,t.id)}));
  const opponent=side===mine&&feeds.includes(game.id);
  return {side,game,picks,opponent};
 }).filter(x=>x.picks.length||x.opponent));
}
/** Next year's picks a team holds now: [{round, original, places}], in round order. Round 6 is drawn at random. */
export function picksHeld(view,id){
 const s=view.snapshot,places=firstRoundPlaces(view);
 return (s.draft?.inventory??[]).filter(p=>p.year===s.season+1&&p.holderFranchiseId===id).map(p=>({round:p.round,original:p.originalFranchiseId,...places.get(p.originalFranchiseId)})).sort((a,b)=>a.round-b.round||(a.places&&b.places?a.places[0]-b.places[0]:0));
}
/** Finishing places still open to a team in its own bracket, best first. */
export const ranksOf=places=>places?places.map(p=>RANK[p]).sort((a,b)=>a-b):null;
/** The top score of each playoff week that is final. Every team can win it. teams is null when a score is missing. */
export function weeklyHighs(view){
 const rule=view.payouts?.weeklyHigh;if(!rule||!view.current)return [];
 return view.weeks.filter(w=>w<=rule.through).map(week=>{
  const s=view.snapshot;if(!isFinal(s,week))return {week,open:true,teams:null};
  const rows=lineupsOf(s,week),whole=rows.length===12&&rows.every(r=>Number.isFinite(r.points)),best=whole?Math.max(...rows.map(r=>r.points)):null,teams=whole?rows.filter(r=>r.points===best).map(r=>r.franchiseId):null;
  return {week,open:false,teams,points:best,each:teams?rule.amount/teams.length:null,official:resultStanding(s,week).state};
 });
}
/** Prize money a team can still win or has won in the brackets: [{place, rank, amount}] for each finish with a prize. */
export function prizesFor(view,id){
 const side=sideOf(view,id),pay=view.payouts;if(!side?.seeds||!pay)return [];
 const list=side.key==='championship'?[[12,pay.final[0]],[11,pay.final[1]],[10,pay.third[0]],[9,pay.third[1]]]:[[1,pay.hawktuah.amount]],open=possiblePlaces(side).get(id);
 return list.filter(([place,amount])=>amount>0&&open.includes(place)).map(([place,amount])=>({place,rank:RANK[place],amount}));
}
/** Before the seeds are set: every team by All-Play. It is not the bracket, because division winners come first. */
export const allPlayOrder=s=>seasonRows(s).sort((a,b)=>(b.allPlayPct??-1)-(a.allPlayPct??-1)||b.pointsFor-a.pointsFor);
/** What a season's money table shows: [{key, amount|records|null, side, game, role}]. null when the season's list isn't settled. */
export function payoutRows(view){
 const p=view.payouts;if(!p)return null;
 const at=(side,game,role)=>{const g=view.sides?.[side]?.games?.[game];return {team:g?.[role]??null,official:g?.official??null,tied:Boolean(g?.tied)};};
 return [{key:'UPS champion',amount:p.final[0],...at('championship','final','winner')},{key:'Runner-up',amount:p.final[1],...at('championship','final','loser')},{key:'3rd place',amount:p.third[0],...at('championship','third','winner')},
  {key:'Hawktuah Bowl winner',amount:p.hawktuah.amount??null,records:p.hawktuah.records??null,why:p.hawktuah.why,...at('hawktuah','final','winner')}];
}

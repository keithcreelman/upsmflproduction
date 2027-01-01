// Reads one season's recorded league data into the rows the League and Game Day pages show. Pure data, no page code.
// Arithmetic only: wins, points and scores come from the recorded results; seeds come from the snapshot. Teams that are level share a rank;
// no tie is broken here. A game that has not been played has no score and no winner.
import {position} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
export const has=(g,id)=>g.franchiseA===id||g.franchiseB===id;
export const otherTeam=(g,id)=>g.franchiseA===id?g.franchiseB:g.franchiseA;
export const pointsOf=(g,id)=>(g.franchiseA===id?g.pointsA:g.pointsB)??null;
export const resultOf=(g,id)=>(g.franchiseA===id?g.resultA:g.resultB)??null;
const fname=id=>franchiseById(id)?.name??'Not available';
const pct=(w,l,t)=>w+l+t?(w+t/2)/(w+l+t):null;
const shared=(rows,key,out)=>{for(const r of rows)r[out]=r[key]==null?null:1+rows.filter(x=>x[key]!=null&&x[key]>r[key]+1e-9).length;};
/** Rank for display: level teams share it. */
export const rankLabel=(rows,key,r)=>r[key]==null?'Not available':(rows.filter(x=>x[key]===r[key]).length>1?'T-':'')+r[key];

function weeklyScores(snapshot){
 const out=new Map(snapshot.rows.map(r=>[r.franchiseId,new Map()]));
 for(const g of snapshot.matchups)for(const id of [g.franchiseA,g.franchiseB])out.get(id)?.set(g.week,pointsOf(g,id));
 return out;
}
function allPlay(weekly,ids,through){
 return new Map(ids.map(id=>{let w=0,l=0,t=0;
  for(let week=1;week<=through;week++){const own=weekly.get(id).get(week);if(own==null)continue;for(const o of ids)if(o!==id){const x=weekly.get(o).get(week);if(x==null)continue;if(own>x)w++;else if(own<x)l++;else t++;}}
  return [id,{w,l,t,pct:pct(w,l,t)}];}));
}
/** Twelve rows in seed order when seeds are recorded, otherwise in franchise order. */
export function seasonRows(snapshot){
 const weekly=weeklyScores(snapshot),ids=snapshot.rows.map(r=>r.franchiseId),through=snapshot.throughWeek;
 const now=allPlay(weekly,ids,through),before=allPlay(weekly,ids,through-1);
 const seeds=new Map((snapshot.seeds?.rows??[]).map(r=>[r.franchiseId,r])),detail=new Map((snapshot.seedDetail?.rows??[]).map(r=>[r.franchiseId,r]));
 const rows=snapshot.rows.map(r=>{
  const id=r.franchiseId,own=snapshot.matchups.filter(g=>has(g,id)),scores=Array.from({length:through},(_,i)=>weekly.get(id).get(i+1)??null),ap=now.get(id);
  return {...r,...(seeds.get(id)??{seed:null,order:null}),detail:detail.get(id)??null,recordPct:pct(r.wins,r.losses,r.ties),
   allPlayWins:ap.w,allPlayLosses:ap.l,allPlayTies:ap.t,allPlayPct:ap.pct,priorPct:before.get(id).pct,weekly:scores,perWeek:through?r.pointsFor/through:null,
   games:own.length,totalAgainst:own.reduce((s,g)=>s+pointsOf(g,otherTeam(g,id)),0),margin:own.length?own.reduce((s,g)=>s+pointsOf(g,id)-pointsOf(g,otherTeam(g,id)),0)/own.length:null};
 });
 shared(rows,'recordPct','recordRank');shared(rows,'allPlayPct','allPlayRank');shared(rows,'priorPct','priorRank');shared(rows,'pointsFor','pointsRank');
 for(const r of rows)r.move=through>1?r.priorRank-r.allPlayRank:null;
 for(const r of rows)r.highWeeks=[];
 for(let i=0;i<through;i++){const best=Math.max(...rows.map(r=>r.weekly[i]??-Infinity));for(const r of rows)r.highWeeks.push(r.weekly[i]!=null&&r.weekly[i]===best);}
 return rows.sort((a,b)=>(a.order??99)-(b.order??99)||(a.franchiseId<b.franchiseId?-1:1));
}

// The regular season's pairings still to come, when the copy was saved with them: schedule {lastRegularWeek, games:[{week, franchiseA, franchiseB}]}.
// Used only when it is whole: every week from its first to the last regular week, and every team in each of them. Otherwise it is as if there were none.
const plans=new WeakMap();
function plan(s){
 const p=s.schedule;if(!p||typeof p!=='object')return null;
 if(!plans.has(p))plans.set(p,wholePlan(p,s.rows.map(r=>r.franchiseId)));
 return plans.get(p);
}
function wholePlan(p,ids){
 const last=p.lastRegularWeek,byWeek=new Map(),known=new Set(ids);
 if(!Number.isInteger(last)||last<1||last>17||!Array.isArray(p.games))return null;
 for(const g of p.games){
  if(!Number.isInteger(g.week)||g.week<1||g.week>last||!known.has(g.franchiseA)||!known.has(g.franchiseB)||g.franchiseA>=g.franchiseB)return null;
  const list=byWeek.get(g.week)??[];if(list.some(x=>x.franchiseA===g.franchiseA&&x.franchiseB===g.franchiseB))return null;
  byWeek.set(g.week,[...list,g]);
 }
 const weeks=[...byWeek.keys()],first=Math.min(...weeks);
 return !weeks.length||weeks.length===last-first+1&&[...byWeek.values()].every(list=>new Set(list.flatMap(g=>[g.franchiseA,g.franchiseB])).size===known.size)?{last,byWeek}:null;
}
/** True when this copy can move through the regular season on its own: it was saved with the pairings still to come. */
export const hasSchedule=s=>plan(s)!==null;
/** One regular-season week's pairings as the league set them; an empty list when they aren't known. Never worked out. */
export const scheduledGames=(s,week)=>plan(s)?.byWeek.get(week)??[];
/** The last week of the regular season. */
export const lastRegular=s=>s.postseason?s.throughWeek:plan(s)?.last??s.throughWeek;
export const isPostseason=(s,week)=>week>lastRegular(s);
/** The week being played, or the newest one this copy has. */
export const currentWeek=s=>{if(s.postseason)return s.postseason.currentWeek;const done=lastFinalWeek(s);return scheduledGames(s,done+1).length?done+1:done;};
/** The week being played or still to be played; null when the newest week here is already final. */
export const openWeek=s=>{const w=currentWeek(s);return Number.isInteger(w)&&!isFinal(s,w)?w:null;};
export const allGames=s=>[...s.matchups,...(s.regular?.games??[]),...(plan(s)?[...plan(s).byWeek].filter(([w])=>!isFinal(s,w)).flatMap(([,list])=>list):[]),...(s.postseason?.completed??[]),...(s.postseason?.upcoming??[])];
/** One week's games, played or not. */
export const gamesOf=(s,week)=>allGames(s).filter(g=>g.week===week);
export const lastWeek=s=>Math.max(s.throughWeek,...allGames(s).map(g=>g.week));
// finalThrough comes with a live update. It is how the season's last week becomes final: there is no later week to move on to.
// regular: finished regular-season weeks the standings don't have yet. Their results are final; the standings page waits for the league's own table.
export const isFinal=(s,week)=>week<=s.throughWeek||s.regular?.finalThrough>=week||Boolean(s.postseason&&(week<s.postseason.currentWeek||s.postseason.finalThrough>=week));
/** The newest week that is final everywhere in this copy. */
export const lastFinalWeek=s=>{let w=s.throughWeek;while(isFinal(s,w+1))w++;return w;};
export function weekName(s,week){return ['Round 1','Semifinals and 5th-place games','Finals and 3rd-place games'][week-lastRegular(s)-1]??'Regular season';}
export const lineupsOf=(s,week)=>[...(s.playerScores?.lineups??[]),...(s.postseasonLineups?.rows??[])].filter(r=>r.week===week);

/** This week's scores while games are on, from the league: {started, points, playing, toPlay}. null when this copy has none for that week. */
export const liveTeam=(s,week,id)=>!isFinal(s,week)&&s.liveWeek?.week===week?s.liveWeek.teams.find(t=>t.franchiseId===id)??null:null;
/** One starter's live line this week: {playerId, points, state, secondsLeft, finish} (src/live/live_points.js), or null when this copy has none for him. */
export const livePlayer=(s,week,franchiseId,playerId)=>liveTeam(s,week,franchiseId)?.players?.find(p=>p.playerId===playerId)??null;
/** What one team's score reads while its week isn't final: the points so far, or where it stands in words. The same on every page. */
export const scoreSoFar=(s,week,id)=>{const t=liveTeam(s,week,id),points=t?.started?t.points:null;return {started:Boolean(t?.started),points,words:points!=null?null:!t?'Not played yet':t.started?'Score not available':'Not started'};};
/** Where a week stands: final, on (at least one team has started) or open. */
export const weekState=(s,week)=>isFinal(s,week)?'final':s.liveWeek?.week===week&&s.liveWeek.teams.some(t=>t.started)?'on':'open';

// The two brackets. Pairings and results are the recorded ones, and a game being played shows its score so far with no winner; the shape (seeds 1 and 2 idle, then seed 1 against the lowest seed left) is the league's.
const SIDE={
 championship:{name:'UPS Championship',finalName:'Championship game',placement:'5th-place game',
  picks:{final:['1.12','1.11'],third:['1.10','1.09'],placement:['1.07','1.08'],range:'1.07 to 1.12'}},
 hawktuah:{name:'Hawktuah Bowl',finalName:'Hawktuah Bowl final',placement:'5th-place game',
  picks:{final:['1.01','1.02'],third:['1.03','1.04'],placement:['1.05','1.06'],range:'1.01 to 1.06'}}};
export function bracketSide(snapshot,key){
 const seeds=snapshot.seeds?.rows;if(!seeds||seeds.length!==12||!snapshot.postseason)return null;
 const side=(key==='championship'?seeds.slice(0,6):seeds.slice(6)).map(r=>r.franchiseId),rule=SIDE[key],first=snapshot.throughWeek+1;
 const seedNumber=id=>side.indexOf(id)+1,post=[...snapshot.postseason.completed,...snapshot.postseason.upcoming];
 const recorded=(week,test)=>post.find(g=>g.week===week&&test([g.franchiseA,g.franchiseB]))??null;
 const make=(id,title,week,known,pending)=>{
  const played=known?.resultA!=null,teams=known?[known.franchiseA,known.franchiseB].sort((a,b)=>seedNumber(b)-seedNumber(a)):null;
  const slots=teams?teams.map(t=>({franchiseId:t,seed:seedNumber(t)||null,points:played?pointsOf(known,t):scoreSoFar(snapshot,week,t).points,result:resultOf(known,t)})):pending.map(p=>typeof p==='object'?{franchiseId:p.id,seed:seedNumber(p.id),points:null,result:null}:{pending:p});
  return {id,title,week,side:key,recorded:Boolean(known),status:played?'final':'open',slots};
 };
 const both=(a,b)=>ids=>ids.includes(a)&&ids.includes(b),within=ids=>ids.every(x=>side.includes(x));
 const won=(g,r)=>g.status==='final'?g.slots.find(s=>s.result===r)?.franchiseId??null:null;
 const one=make('g1','Game 1',first,recorded(first,both(side[2],side[5])),[{id:side[5]},{id:side[2]}]);
 const two=make('g2','Game 2',first,recorded(first,both(side[3],side[4])),[{id:side[4]},{id:side[3]}]);
 const semi=n=>recorded(first+1,ids=>within(ids)&&ids.includes(side[n])&&!ids.includes(side[1-n]));
 const three=make('g3','Game 3',first+1,semi(1),['Other Round 1 winner',{id:side[1]}]);
 const four=make('g4','Game 4',first+1,semi(0),['Lowest seed left',{id:side[0]}]);
 const placement=make('placement',rule.placement,first+1,recorded(first+1,ids=>within(ids)&&!ids.includes(side[0])&&!ids.includes(side[1])),['Loser of game 1','Loser of game 2']);
 const last=(id,title,r,label)=>{const a=won(three,r),b=won(four,r);return make(id,title,first+2,a&&b?recorded(first+2,both(a,b)):null,[a?{id:a}:label+' of game 3',b?{id:b}:label+' of game 4']);};
 return {key,name:rule.name,picks:rule.picks,seeds:side,rounds:[{name:'Round 1',week:first,games:[one,two]},{name:'Semifinals',week:first+1,games:[three,four]},{name:'Final',week:first+2,games:[last('final',rule.finalName,'W','Winner')]}],
  placement:[placement,last('third','3rd-place game','L','Loser')]};
}
export const bracketGames=side=>side?[...side.rounds.flatMap(r=>r.games),...side.placement]:[];
export const bothSides=s=>[bracketSide(s,'championship'),bracketSide(s,'hawktuah')].filter(Boolean);
/** The bracket game two franchises play in a week, with its round and side; null for the regular season or an unrecognized pairing. */
export function bracketGame(snapshot,week,a,b){
 for(const side of bothSides(snapshot)){
  const g=bracketGames(side).find(g=>g.week===week&&g.recorded&&[a,b].every(id=>g.slots.some(s=>s.franchiseId===id)));
  if(g)return {side,game:g,name:['g1','g2'].includes(g.id)?'Round 1':['g3','g4'].includes(g.id)?'Semifinal':g.title};
 }
 return null;
}
/** Every bracket game a franchise is certain to be in, in week order. */
export function pathOf(snapshot,id){
 const side=bothSides(snapshot).find(s=>s.seeds.includes(id));if(!side)return null;
 return {side,seed:side.seeds.indexOf(id)+1,games:bracketGames(side).filter(g=>g.slots.some(s=>s.franchiseId===id)).sort((a,b)=>a.week-b.week)};
}
/** First-round picks a bracket game decides, by the league's draft-order rule. The rule moves the pick of the franchise that played, whoever holds it now. */
export function picksDecided(side,game){const p=side.picks[game.id];return p?{winner:p[0],loser:p[1]}:null;}
export function stakes(found){
 const {side,game}=found,p=picksDecided(side,game),week=game.week+1;
 if(['g1','g2'].includes(game.id))return 'Winner goes to the semifinals. Loser goes to the '+side.placement[0].title+'.';
 if(['g3','g4'].includes(game.id))return 'Winner plays in the '+(side.key==='championship'?'championship game':'Hawktuah Bowl final')+' in Week '+week+'. Loser plays in the 3rd-place game.';
 return (game.id==='final'&&side.key==='championship'?'The winner is the UPS champion. ':'')+'By league rule the winner’s first-round pick becomes '+p.winner+' and the loser’s becomes '+p.loser+'.';
}
/** Who holds a franchise's own first-round pick for the next draft. */
export function firstRoundHolder(snapshot,id){
 return snapshot.draft?.inventory.find(p=>p.year===snapshot.season+1&&p.round===1&&p.originalFranchiseId===id)?.holderFranchiseId??null;
}

// Starting lineups are recorded as a list of players, not slots. This arranges them into the league's slots for reading; the points are untouched.
const FIXED=[['Offense','QB',['QB']],['Offense','RB',['RB']],['Offense','RB',['RB']],['Offense','WR',['WR']],['Offense','WR',['WR']],['Offense','TE',['TE']],
 ['Offense','Flex',['RB','WR','TE'],'RB/WR/TE'],['Offense','Flex',['RB','WR','TE'],'RB/WR/TE'],['Offense','Superflex',['QB','RB','WR','TE'],'QB/RB/WR/TE'],
 ['Kicker and punter','PK',['PK']],['Kicker and punter','PN',['PN']],
 ['Defense','DL',['DL']],['Defense','DL',['DL']],['Defense','LB',['LB']],['Defense','LB',['LB']],['Defense','DB',['DB']],['Defense','DB',['DB']],['Defense','Def flex',['DL','LB','DB'],'DL/LB/DB']];
export const SLOT_GROUPS=Object.freeze(['Offense','Kicker and punter','Defense']);
export function arrangeStarters(players){
 const left=players.map((p,i)=>({...p,at:i,pos:p.pos??position(p.position)})).sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity)||a.at-b.at);
 const slots=FIXED.map(([group,slot,allowed,note],i)=>({key:'s'+i,group,slot,allowed,note:note??null,player:null}));
 const take=test=>{const i=left.findIndex(test);return i<0?null:left.splice(i,1)[0];};
 for(const s of slots.filter(s=>!s.note))s.player=take(p=>s.allowed.includes(p.pos));
 const superflex=slots.find(s=>s.slot==='Superflex');superflex.player=take(p=>p.pos==='QB');
 for(const s of slots.filter(s=>s.note&&!s.player))s.player=take(p=>s.allowed.includes(p.pos));
 return {slots,others:left};
}
/** Games between two franchises this season, oldest first. */
export const meetings=(s,a,b)=>[...s.matchups,...(s.regular?.games??[]),...(s.postseason?.completed??[])].filter(g=>has(g,a)&&has(g,b)).sort((x,y)=>x.week-y.week);
export {fname};

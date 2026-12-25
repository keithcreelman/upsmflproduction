// One week of Game Day as every view reads it: twelve teams, each starter's live line, what the totals leave out, and how the teams compare.
// Pure: no page code and nothing is asked. What isn't known stays null and is counted, so a total always says what it is missing. It is never filled with 0.
//   points     scored so far, as MFL has it            finish   points so far plus what is left of his projection (src/live/live_points.js)
//   left       the part of the finish still to come    proj     MFL's projection for the whole game
import {leagueNow,lockTime} from '../../live/league_clock.js';
import {playerIndex} from '../../data/player_index.js';
import {position,nflTeam,dateTimeLabel} from '../../format/index.js';
import {finishOf,confirmedFinal} from '../../live/live_points.js';
import {allGames,has,otherTeam,pointsOf,isFinal,lineupsOf,arrangeStarters,liveTeam,openWeek,seasonRows} from '../league/season_model.js';
import {arrangeByKickoff,laterListing} from './rules.js';
import {pregameOf} from '../../data/pregame.js';
import {clockFor,ballTag,gameOfTeam,gameStands} from '../../data/nfl_board.js';
export const round=n=>Math.round(n*10)/10;
const add=list=>list.reduce((n,v)=>n+Math.round(v*100),0)/100;
export const GROUPS=Object.freeze(['Offense','Kicker and punter','Defense']);
export const POSITIONS=Object.freeze(['QB','RB','WR','TE','PK','PN','DL','LB','DB']);
/** 'Sun 4:25 PM', from a kickoff in seconds or milliseconds. Eastern time, as the line beside the page title says. */
export const kickoffText=ms=>dateTimeLabel(ms).replace(/^(\w{3}) \w{3} \d+, /,(_,day)=>day+' ').replace(/ ET$/,'');
const FULL=3600,STALE_MS=3*60*1000;

/**
 * weekModel({snapshot, week, rosters, games, now}) -> {week, state, teams, team(id), opponents(id), rosterOf(id), games, scores, index}
 *   rosters, games: the page's live reads (data only), or null.   state: 'final' | 'live' | 'before' | 'later' (a week MFL hasn't opened)
 * A week that hasn't come yet: ahead {id, starters, projections} for one team. starters is what MFL lists for that week (empty when it lists none), never this week's lineup, and
 * projections is that week's own read ({week, players}) or null, never this week's numbers. An out, doubtful or questionable listing is about this week, so it takes nothing away there.
 */
export function weekModel({snapshot,week,rosters=null,games=null,ahead=null,board=null,now:said=null}){
 const now=said??leagueNow(),lockNow=said??lockTime();
 const index=playerIndex(snapshot),final=isFinal(snapshot,week),later=!final&&ahead!==null&&Number.isInteger(rosters?.week)&&week>rosters.week,open=openWeek(snapshot)===week&&!later,read=!final&&(rosters?.week===week||later)?rosters:null;
 const own=later&&ahead.projections?.week===week?ahead.projections.players:null,clubs=!final&&games?.week===week?games.teams:null,projected=later?own&&(id=>own[id]??null):index?.projections?.week===week?id=>index.byId.get(id)?.projected??null:null;
 const known=Boolean(snapshot.injuries?.rows),ids=snapshot.rows.map(r=>r.franchiseId),kickoffOf=club=>{const g=club?clubs?.[club]:null;return g&&Number.isFinite(g.kickoff)&&g.kickoff>0?g.kickoff*1000:null;};
 const seen=board?.week===week&&!final&&!later?board:null;   // ESPN's own games: the quarter and clock, and who has the ball. Never a score for a UPS player
 const lineOf=(p,live)=>{
  const who=index?.byId.get(p.id)??null,pos=who?.pos??position(p.position)??null,club=p.nflTeam??null,listed=who?.injury?.status??null,injury=later?laterListing(listed):listed;
  const game=club&&clubs?clubs[club]??null:null,kickoff=kickoffOf(club),bye=p.bye!=null&&p.bye===week,none=club==='FA'||Boolean(who?.noTeam&&!club);
  const proj=projected&&!(later&&bye)?projected(p.id):null,started=game?game.status!=='scheduled'||(kickoff!==null&&kickoff<=now):null;
  // Without a live line for him the kickoff alone says whether he has started; his score is then not known, which isn't 0.
  const state=live?live.state:bye||none?'noGame':later?'notStarted':game?(started?(confirmedFinal(game,now)?'ended':'unknown'):'notStarted'):'unknown';
  const points=live?live.points:null,secondsLeft=live?live.secondsLeft:state==='notStarted'?FULL:null;
  const finish=live?live.finish:finishOf({points,secondsLeft,state,projected:proj,injury:known?injury??'':null});
  return {id:p.id,week,who,name:who?.name??p.name??'MFL player '+p.id,pos,club,team:club&&club!=='FA'?nflTeam(club):who?.team??null,noTeam:none,status:p.status??'active',bye,injury,later,today:later?listed:null,
   state,points,secondsLeft,finish,proj,left:finish===null||!['playing','notStarted'].includes(state)?null:points===null?finish:Math.round((finish-points)*100)/100,game,kickoff,started,...onBoard(seen,who?.team??(club&&club!=='FA'?nflTeam(club):null),pos,state,now)};
 };
 const teams=ids.map(id=>{
  if(final){
   const row=lineupsOf(snapshot,week).find(r=>r.franchiseId===id)??null,game=allGames(snapshot).find(g=>g.week===week&&has(g,id)),points=row?.points??(game?pointsOf(game,id):null);
   const people=(row?.players??[]).map(p=>{const who=index?.byId.get(p.playerId)??null;return {id:p.playerId,week,who,name:who?.name??'MFL player '+p.playerId,pos:who?.pos??null,club:who?.team??null,team:who?.team??null,status:'active',starting:p.status==='starter',bye:false,injury:null,state:'final',points:p.points??null,finish:p.points??null,proj:null,left:null,secondsLeft:0,game:null,kickoff:null,started:true};});
   return {id,points,started:points!==null,playing:0,toPlay:0,starterIds:row?people.filter(p=>p.starting).map(p=>p.id):null,lines:new Map(people.map(p=>[p.id,p])),members:people,known:Boolean(row)};
  }
  const live=liveTeam(snapshot,week,id),mine=read?.teams?.find(t=>t.id===id)??null,saved=snapshot.liveLineups?.week===week?snapshot.liveLineups.rows.find(r=>r.franchiseId===id)?.starters??null:null;
  const said=live?.players??null,byLive=new Map([...(said??[]),...(live?.bench??[])].map(p=>[p.playerId,p]));
  const starterIds=later?id===ahead.id?ahead.starters:null:open?mine?.starters??saved??said?.map(p=>p.playerId)??null:null,start=new Set(starterIds??[]);
  const roster=mine?.players??starterIds?.map(x=>{const r=snapshot.rosters?.rows.find(r=>r.playerId===x);return {id:x,name:r?.name,position:r?.position,nflTeam:r?.nflTeam??null,bye:r?.nflTeam?snapshot.rosters.byes?.[nflTeam(r.nflTeam)]??null:null,status:'active'};})??[];
  const members=roster.map(p=>({...lineOf(p,byLive.get(p.id)??null),starting:start.has(p.id)}));
  const lines=new Map(members.map(p=>[p.id,p])),starters=members.filter(p=>p.starting);
  const waiting=starters.filter(p=>p.state==='notStarted').length,clock=starters.map(p=>p.state==='noGame'?0:p.secondsLeft),all=starterIds!==null&&clubs!==null;
  return {id,points:live?.started?live.points:null,started:live?Boolean(live.started):all?starters.some(p=>p.started):false,asked:Boolean(live),playing:live?.playing??null,toPlay:live?.toPlay??(all?waiting:null),secondsLeft:live&&clock.length&&clock.every(Number.isFinite)?clock.reduce((a,b)=>a+b,0):null,starterIds,lines,members,known:starterIds!==null};
 }).map(t=>({...t,finish:final?null:finishTotal(t,t.starterIds)}));
 const byId=new Map(teams.map(t=>[t.id,t])),started=teams.some(t=>t.started),playing=teams.some(t=>t.playing>0),readAt=snapshot.liveWeek?.week===week&&!final?snapshot.live?.week??snapshot.liveWeek.readAt??null:null;
 const missed=Boolean(snapshot.live&&snapshot.notUpdated?.week);
 return {week,final,later,ahead:later?ahead:null,projectionsOf:later?own:null,pregame:pregameOf(snapshot,week),index,snapshot,games:clubs,read,now,lockNow,teams,projections:Boolean(projected),injuriesKnown:known,injuriesRead:known&&Boolean(snapshot.live?.injuries),injuriesAt:snapshot.live?.injuries&&snapshot.notUpdated?.injuries?snapshot.live.injuries:null,state:final?'final':!open?'later':started?'live':'before',
  team:id=>byId.get(id)??null,opponents:id=>allGames(snapshot).filter(g=>g.week===week&&has(g,id)).map(g=>otherTeam(g,id)),
  // fresh: read a moment ago.  old: the last good scores, kept with their time.  none: games have started and MFL's scores can't be read.
  scores:final?{state:'final',readAt:null}:readAt===null?{state:started?'none':'before',readAt:null}:{state:missed||(playing&&now-readAt>STALE_MS)?'old':'fresh',readAt}};
}

/** What ESPN says about his NFL game beside MFL's: clock ('Q3 5:32') while it is on, words when it isn't being played as planned, and ball ('has ball', 'defending'). Null when there is nothing recent. */
function onBoard(board,team,pos,state,now){
 const g=gameOfTeam(board,team);if(!g)return {clock:null,ball:null};const stands=gameStands(g);
 return {clock:['playing','over'].includes(state)?clockFor(board,team,now):state==='notStarted'&&stands.state==='odd'?stands.words:null,ball:['playing','over'].includes(state)?ballTag(board,{team,pos},now):null};
}
/** A lineup's projected finish: the team's score so far plus what its starters have left. total is null when nothing can be said. */
export function finishTotal(team,ids){
 if(!ids)return null;
 const lines=ids.map(id=>team.lines.get(id)).filter(Boolean),out={bye:[],out:[],unprojected:[],unknown:[]},left=[];
 for(const p of lines){
  if(p.left!==null)left.push(p.left);
  else if(['final','over'].includes(p.state))continue;
  else if(p.state==='noGame')out.bye.push(p.id);
  else if(p.state==='unknown'||p.state==='ended'||(p.state==='playing'&&p.points===null))out.unknown.push(p.id);
  else if(p.proj===null)out.unprojected.push(p.id);
  else out.out.push(p.id);
 }
 const scoreMissing=team.started&&team.points===null,without=out.unprojected.length+out.unknown.length;
 // nobody still to play has a projection: the score so far is not a projected finish
 const total=scoreMissing||(!left.length&&(!team.started||without>0))?null:round((team.started?team.points:0)+add(left));
 return {total,left:left.length?round(add(left)):scoreMissing?null:0,...out,unprojectedAt:out.unprojected.map(id=>team.lines.get(id).pos??null),without};
}
const plural=(n,one)=>n+' '+one+(n===1?'':'s');
const KIND={PK:'kicker',PN:'punter',DL:'defender',LB:'defender',DB:'defender'},KINDS=['kicker','punter','defender'];
/** Players by kind, for the positions MFL often doesn't project: '1 kicker, 2 defenders'. Anyone else goes by position. */
export function kindsText(positions){
 const n=new Map(),add=k=>n.set(k,n.has(k)?n.get(k)+1:1);for(const pos of positions)add(KIND[pos]??pos??'no position');
 return [...KINDS.filter(k=>n.has(k)).map(k=>plural(n.get(k),k)),...[...n].filter(([k])=>!KINDS.includes(k)).map(([k,c])=>c+' '+k)].join(', ');
}
/** What a projected finish leaves out, in words; null when it leaves out nothing. */
export function leftOutText(f){
 if(!f)return null;
 return [f.unprojected.length?plural(f.unprojected.length,'starter')+(f.unprojected.length===1?' has':' have')+' no projection'+(f.unprojectedAt?.length?' ('+kindsText(f.unprojectedAt)+')':''):null,f.unknown.length?plural(f.unknown.length,'starter')+(f.unknown.length===1?' has':' have')+' no live score':null,
  f.out.length?plural(f.out.length,'starter')+' listed out':null,f.bye.length?plural(f.bye.length,'starter')+' on a bye':null].filter(Boolean).join(' · ')||null;
}
/** The number a comparison uses: the score so far, or the projected finish. */
export const valueOf=(t,key)=>key==='finish'?t.finish?.total??t.points:t.points;
/** One week's All-Play: each team against every other team that has a number. of: how many teams could be compared. */
export function allPlay(teams,key='points'){
 const known=teams.filter(t=>valueOf(t,key)!==null);
 return new Map(teams.map(t=>{const v=valueOf(t,key);if(v===null)return [t.id,null];const above=known.filter(o=>valueOf(o,key)>v).length,below=known.filter(o=>valueOf(o,key)<v).length;
  return [t.id,{w:below,l:above,t:known.length-1-above-below,rank:above+1,shared:known.length-1-above-below>0,of:known.length}];}));
}
/** W-L-T in this week's games against the given opponents, by score so far or by projected finish; null until both sides of one have a number. */
export function against(model,id,key='points'){
 const v=valueOf(model.team(id),key);let w=0,l=0,t=0;if(v===null)return null;
 for(const o of model.opponents(id)){const x=valueOf(model.team(o),key);if(x===null)continue;if(v>x)w++;else if(v<x)l++;else t++;}
 return w+l+t?{w,l,t}:null;
}
/** The league's 18 spots with the group and note each is shown under. The keys are the lineup rules' own (s0 to s17). */
export const SPOTS=arrangeStarters([]).slots.map(({key,group,slot,allowed,note})=>({key,group,slot,allowed,note}));
const seated=(slots,others)=>({slots,others});
/** Starters in the league's spots, the same kickoff in name order. Earlier kickoffs take the one-position spots, so Flex and Superflex stay with the later games. */
export function placed(team,ids=team.starterIds){
 if(!ids)return null;
 const lines=ids.map(id=>team.lines.get(id)).filter(Boolean).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),{slots,unplaced}=arrangeByKickoff(lines,id=>team.lines.get(id).kickoff);
 return seated(SPOTS.map(s=>({...s,line:team.lines.get(slots[s.key])??null})),unplaced.map(id=>team.lines.get(id)));
}
/** For a finished week the best scores take the one-position spots, as the league's results read. */
export function placedByScore(team){
 if(!team.starterIds)return null;
 const {slots,others}=arrangeStarters(team.starterIds.map(id=>team.lines.get(id)).filter(Boolean).map(p=>({line:p,pos:p.pos,points:p.points})));
 return seated(slots.map(({player,...s})=>({...s,line:player?.line??null})),others.map(p=>p.line));
}
/** A group's points and projected finish from its lines. A starter whose score can't be read makes the group's number unknown too: a partial sum would look like a score. */
export function sums(lines){
 const known=k=>{const v=lines.map(p=>p?.[k]).filter(Number.isFinite);return v.length?round(add(v)):null;};
 const gap=lines.some(p=>p&&p.points===null&&(p.state==='unknown'||p.state==='ended'||p.state==='playing'));
 return {points:gap?null:known('points'),finish:gap?null:known('finish'),left:gap?null:known('left')};
}
const places=new WeakMap();
/** A player's place among everyone at his position by MFL's projection for this week, or null. */
export function projectedPlace(model,p){
 if(!model.projections||p.proj===null||!p.pos||!model.index)return null;
 const source=model.projectionsOf??model.index,worth=x=>model.projectionsOf?model.projectionsOf[x.id]:x.projected;let at=places.get(source);if(!at){at=new Map();for(const x of model.index.byId.values())if(Number.isFinite(worth(x)))at.set(x.pos,[...(at.get(x.pos)??[]),worth(x)]);places.set(source,at);}
 return (at.get(p.pos)??[]).filter(v=>v>p.proj).length+1;
}
/** Starters who haven't started, by kickoff, for the teams asked for. */
export function stillToPlay(teams){
 const at=new Map();
 for(const t of teams)for(const id of t.starterIds??[]){const p=t.lines.get(id);if(p?.state!=='notStarted')continue;const k=p.kickoff??Infinity;if(!at.has(k))at.set(k,new Map(teams.map(x=>[x.id,[]])));at.get(k).get(t.id).push(p);}
 return [...at].sort(([a],[b])=>a-b).map(([k,by])=>({kickoff:k===Infinity?null:k,teams:[...by].map(([id,players])=>{const f=players.map(p=>p.finish).filter(v=>v!==null);return {id,players,projected:f.length?round(add(f)):null,without:players.length-f.length};})}));
}
/** Offense, kicker and punter, and defense for one team, from its starters. */
export function byUnit(team,arrange=placed){
 const a=arrange(team);return a?GROUPS.map(group=>({group,...sums(a.slots.filter(s=>s.group===group).map(s=>s.line))})):null;
}
/** The league's four divisions with their teams, or null when they aren't known here. league: the live league read, if there is one. */
export function divisions(snapshot,league=null){
 const of=new Map(seasonRows(snapshot).map(r=>[r.franchiseId,r.detail?.division??null]));
 for(const t of league?.teams??[])if(t.division)of.set(t.id,t.division);
 if(!of.size||[...of.values()].some(d=>!d))return null;
 const names=[...new Set(of.values())].sort();return names.map(name=>({name:/^[A-D]$/.test(name)?'Division '+name:name,ids:[...of].filter(([,d])=>d===name).map(([id])=>id)}));
}
/** NFL games this week that have a starter of one of the teams: [{away, home, kickoff, status, counts}]. all: every game. */
export function nflGames(model,ids,{all=false}={}){
 if(!model.games)return null;const done=new Set(),out=[];
 for(const [club,g] of Object.entries(model.games)){
  if(done.has(club))continue;done.add(club);done.add(g.opp);const [home,away]=g.isHome?[club,g.opp]:[g.opp,club];
  const counts=ids.map(id=>{const t=model.team(id);return {id,n:(t?.starterIds??[]).filter(x=>[home,away].includes(t.lines.get(x)?.club)).length};});
  if(!all&&!counts.some(c=>c.n))continue;
  const playing=ids.flatMap(id=>[...(model.team(id)?.lines.values()??[])]).find(p=>[home,away].includes(p.club)&&p.state==='playing'&&p.secondsLeft<FULL);
  const kickoff=g.kickoff>0?g.kickoff*1000:null,begun=g.status!=='scheduled'||(kickoff!==null&&kickoff<=model.now);
  out.push({home:nflTeam(home),away:nflTeam(away),kickoff,state:confirmedFinal(g,model.now)?'final':g.status==='final'?'over':begun?'started':'scheduled',secondsLeft:playing?.secondsLeft??null,counts});
 }
 return out.sort((a,b)=>(a.kickoff??Infinity)-(b.kickoff??Infinity)||(a.away<b.away?-1:1));
}

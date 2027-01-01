// The NFL's own games as ESPN has them (/api/nfl-scoreboard, /api/nfl-game, /api/nfl-news): scores, quarter and clock, records, box scores and headlines.
// Pure: nothing is asked here. A score, clock or statistic the answer leaves out is null, never 0. Players are matched by MFL id only, never by name.
import {nflTeam,position} from '../format/index.js';
import {espnStory} from './league_links.js';
const text=x=>x==null?'':String(x).trim(),whole=x=>Number.isInteger(x)&&x>=0?x:null,when=x=>{const t=Date.parse(x??'');return Number.isFinite(t)?t:null;},code=x=>text(x)?nflTeam(text(x)):null;
/** One week's games: {season, week, readAt, games: [{id, state, completed, kickoff, period, clock, detail, network, away, home}]}, or null when it isn't a usable answer for exactly that week. */
export function boardFrom(body,{season,week}){
 if(body?.ok!==true||Number(body.season)!==season||Number(body.week)!==week||!Array.isArray(body.games)||!body.games.length)return null;
 const side=t=>({code:code(t?.code),score:whole(t?.score),record:/^\d+-\d+(-\d+)?$/.test(text(t?.record))?text(t.record):null,ball:t?.possession===true});
 const games=body.games.map(g=>{
  const away=g?.teams?.find(t=>t?.home===false),home=g?.teams?.find(t=>t?.home===true),state=text(g?.state);if(!/^\d{6,12}$/.test(text(g?.id))||!away||!home||!code(away.code)||!code(home.code)||!['pre','in','post'].includes(state))return null;
  return Object.freeze({id:text(g.id),state,completed:g.completed===true,kickoff:Number.isFinite(g.kickoff)&&g.kickoff>0?g.kickoff*1000:null,period:whole(g.period),clock:/^\d{1,2}:\d{2}$/.test(text(g.clock))?text(g.clock):null,detail:text(g.detail)||null,network:text(g.network)||null,away:side(away),home:side(home)});
 }).filter(Boolean);
 return games.length?{season,week,readAt:when(body.fetched_at),games}:null;
}
export const gameOfTeam=(board,team)=>board&&team?board.games.find(g=>g.away.code===team||g.home.code===team)??null:null;
export const BALL_FRESH_MS=90*1000,CLOCK_FRESH_MS=3*60*1000;
/** ESPN's read is recent enough to say where a running clock stands, or who has the ball. An answer that doesn't say when it was read is never recent. */
const within=(board,now,ms)=>board?.readAt!=null&&now-board.readAt<=ms;
/** 'Q3 5:32', 'Halftime', 'End of Q1', 'OT 7:12'. null when the game isn't on or the quarter isn't known. */
export function clockWords(g){
 if(g?.state!=='in'||!g.period)return null;const half=/half/i.test(g.detail??''),over=/^end/i.test(g.detail??'')||g.clock==='0:00';
 if(half)return 'Halftime';const q=g.period<=4?'Q'+g.period:'OT';
 return over?g.period===2?'Halftime':'End of '+q:g.clock?q+' '+g.clock:q;
}
/** Shown from a read that isn't recent, while the game has moved on since: it then says when it was read. A finished game stays as it is. */
export const oldGame=(board,g,now)=>!g.completed&&(g.state==='in'||(g.state==='pre'&&g.kickoff!==null&&g.kickoff<=now))&&!within(board,now,CLOCK_FRESH_MS);
/** Where a game stands. A clock at 0:00 is never called final: only a game ESPN says is completed is. */
export function gameStands(g){
 if(g.completed)return {state:'final',words:g.period>4||/OT/.test(g.detail??'')?'Final, overtime':'Final'};
 if(g.state==='in')return {state:'on',words:clockWords(g)??'Started'};
 // postponed, delayed, suspended: ESPN's own words, never "final" and never a kickoff that didn't happen
 if(g.state==='post'||/postpon|cancel|suspend|delay/i.test(g.detail??''))return {state:'odd',words:g.detail??'Not known'};
 return {state:'before',words:null};
}
const DEFENSE=['DL','LB','DB'];
/** 'has ball' for a player whose NFL team has it, 'defending' for a defender whose opponent has it, or null. Only for a game in progress, only from a read under 90 seconds old, and only when exactly one team is marked. */
export function ballTag(board,{team,pos},now){
 const g=gameOfTeam(board,team);if(g?.state!=='in'||g.completed||!within(board,now,BALL_FRESH_MS)||g.away.ball===g.home.ball)return null;
 const own=(g.away.code===team?g.away:g.home).ball;return DEFENSE.includes(position(pos)??'')?own?null:'defending':own?'has ball':null;
}
/** The quarter and clock for a player's game, or null when ESPN's read isn't recent. A finished game stays finished, so any read of it counts. */
export function clockFor(board,team,now){
 const g=gameOfTeam(board,team);if(!g)return null;if(g.completed)return gameStands(g).words;
 return g.state==='in'&&within(board,now,CLOCK_FRESH_MS)?clockWords(g):null;
}

// ---------- one game's box score ----------
const GROUPS=[['passing','Passing',['C/ATT','YDS','TD','INT','SACKS']],['rushing','Rushing',['CAR','YDS','TD','LONG']],['receiving','Receiving',['REC','YDS','TD','TGTS']],['defensive','Defense',['TOT','SOLO','SACKS','TFL','PD','QB HTS']],['interceptions','Interceptions',['INT','YDS','TD']],
 ['fumbles','Fumbles',['FUM','LOST','REC']],['kicking','Kicking',['FG','LONG','XP','PTS']],['punting','Punting',['NO','AVG','In 20','LONG']],['kickReturns','Kick returns',['NO','YDS','LONG','TD']],['puntReturns','Punt returns',['NO','YDS','LONG','TD']]];
const HEADS={'C/ATT':'Comp/Att',YDS:'Yards',TD:'TD',INT:'Int',SACKS:'Sacks',CAR:'Rushes',LONG:'Long',REC:'Rec',TGTS:'Targets',TOT:'Tackles',SOLO:'Solo',TFL:'For loss',PD:'Defended','QB HTS':'QB hits',FUM:'Fumbles',LOST:'Lost',FG:'FG',XP:'XP',PTS:'NFL pts',NO:'No.',AVG:'Average','In 20':'Inside 20'};
/** {id, readAt, completed, detail, teams: [{code, home, score, totals: [{label, value}], groups: [{key, title, heads, rows: [{id, name, stats}]}]}]}, or null. A statistic ESPN leaves out is null. */
export function boxFrom(body,{season,event}){
 if(body?.ok!==true||text(body.event)!==String(event)||Number(body.season)!==season||!Array.isArray(body.teams)||body.teams.length!==2||body.teams.some(t=>!code(t?.code)))return null;
 const teams=body.teams.map(t=>({code:code(t.code),home:t.home===true,score:whole(t.score),totals:(t.stats??[]).filter(s=>text(s?.label)).map(s=>({key:text(s.key),label:text(s.label),value:text(s.value)||null})),
  groups:GROUPS.map(([key,title,want])=>{const g=(t.groups??[]).find(x=>x?.group===key);if(!Array.isArray(g?.rows)||!Array.isArray(g.labels))return null;const at=want.map(l=>g.labels.indexOf(l)),keep=at.filter(i=>i>=0);
   const rows=g.rows.filter(r=>text(r?.name)).map(r=>({id:text(r.mfl)||null,name:text(r.name),stats:keep.map(i=>text(r.stats?.[i])||null)}));
   return rows.length?{key,title,heads:keep.map(i=>key==='fumbles'&&g.labels[i]==='REC'?'Recovered':HEADS[g.labels[i]]??g.labels[i]),rows}:null;}).filter(Boolean)})).sort((a,b)=>a.home-b.home);
 return {id:String(event),readAt:when(body.fetched_at),completed:body.completed===true,state:text(body.state)||null,detail:text(body.detail)||null,teams};
}

// ---------- NFL news ----------
/** ESPN's headlines: {readAt, items: [{id, headline, at, href, players: [MFL id], teams}]}, newest first, or null. Only the headline, its time and its page on espn.com are kept: no story text and no picture. */
export function newsFrom(body,team=null){
 if(body?.ok!==true||!Array.isArray(body.items)||(team&&code(body.team)!==team))return null;const seen=new Set();
 const items=body.items.map(i=>({id:text(i?.id),headline:text(i?.headline),at:when(i?.published),href:espnStory(i?.link),players:[...new Set((i?.athletes??[]).map(a=>text(a?.mfl)).filter(Boolean))],teams:(i?.teams??[]).map(code).filter(Boolean)}))
  .filter(i=>i.headline&&i.href&&i.at!==null&&!seen.has(i.href)&&seen.add(i.href)).sort((a,b)=>b.at-a.at);
 return {readAt:when(body.fetched_at),items};
}

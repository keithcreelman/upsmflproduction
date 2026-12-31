// Small pure helpers for a lineup read from the league: where a player's game stands, a team's active players, and the league's slots.
// The rules for what may change are in src/live/lineup_rules.js. Nothing unknown is treated as open.
import {leagueNow} from '../../live/league_clock.js';
import {dateTimeLabel,nflTeam} from '../../format/index.js';
import {arrangeStarters} from '../league/season_model.js';
import {GAME_OVER} from '../league/result_label.js';
import {confirmedFinal} from '../../live/live_points.js';
const GROUP={DE:'DL',DT:'DL',CB:'DB',S:'DB'};
const HAS_BYE='Bye this week';
/** Where a player's NFL game stands. open: he can still be moved. */
export function gameOf(p,games,week,now=leagueNow()){
 const g=p.nflTeam?games?.[p.nflTeam]:null;
 if(p.nflTeam==='FA')return {open:false,text:'No NFL team'};
 if(p.bye!=null&&p.bye===week)return {open:true,text:HAS_BYE};
 if(!g)return {open:false,text:'Game not known'};
 const who=(g.isHome?'vs ':'at ')+nflTeam(g.opp),at=Number.isFinite(g.kickoff)&&g.kickoff>0?g.kickoff*1000:null;
 if(g.status==='final')return {open:false,text:who+(confirmedFinal(g,now)?' · '+GAME_OVER:' · Clock at 0:00')};   // the clock alone doesn't say it's over: overtime looks the same
 if(g.status!=='scheduled'||(at!==null&&at<=now))return {open:false,text:who+' · Started'};
 if(at===null)return {open:false,text:who+' · time not set'};   // no kickoff time: it can't be confirmed that he hasn't started
 return {open:true,text:who+' · '+(dateTimeLabel(at).replace(/^(\w{3}) \w{3} \d+, /,(_,day)=>day+' '))};
}
/** One team's active players with the week's starters marked; null when MFL has no lineup or roster for it. */
export function teamPlayers(read,id){
 const t=read.teams?.find(t=>t.id===id);if(!t?.players||!t.starters)return null;
 const start=new Set(t.starters);
 const players=t.players.filter(p=>p.status==='active').map(p=>({...p,playerId:p.id,pos:GROUP[p.position]??p.position,points:null,starting:start.has(p.id)}));
 return start.size===players.filter(p=>p.starting).length?players:null;
}
/** Starters in slot order as {slot key: player id}; null when they can't be matched to the league's slots. */
export function slotsOf(players){
 const {slots,others}=arrangeStarters(players.filter(p=>p.starting));
 return others.length?null:Object.fromEntries(slots.map(s=>[s.key,s.player?.id??null]));
}
export const SLOTS=arrangeStarters([]).slots.map(({key,group,slot,allowed,note})=>({key,group,slot,allowed,note}));
/** Who could go in a slot now: active, eligible, not already in this lineup, and his game hasn't started. */
export const choicesFor=(slot,draft,players,games,week,now)=>players.filter(p=>slot.allowed.includes(p.pos)&&!Object.values(draft).includes(p.id)&&gameOf(p,games,week,now).open);

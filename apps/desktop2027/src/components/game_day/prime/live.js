// This week as MFL has it, kept as Prime Time's world while the site is open. Each time a Game Day page is drawn with newer scores, what changed since the last read becomes a moment.
// MFL gives points and not plays, so a moment here says how much a player's score moved and never guesses the play. When a play feed is connected its plays go into the same world.
import {createWorld} from '../../../plays/world.js';
import {bracketGame,gamesOf,isPostseason,otherTeam,has} from '../../league/season_model.js';
import {gameStands,oldGame} from '../../../data/nfl_board.js';
import {nflGames} from '../week_model.js';
/** The week's UPS matchups with their bracket names. playoff: a loss ends or decides something. */
export function pairsOf(snapshot,week){
 const seen=new Set(),out=[];for(const g of gamesOf(snapshot,week)){const a=g.franchiseA??g.franchiseIds?.[0]??g.homeId??null;if(!a)continue;const b=otherTeam(g,a),key=[a,b].sort().join();if(!b||seen.has(key))continue;seen.add(key);
  const found=isPostseason(snapshot,week)?bracketGame(snapshot,week,a,b):null;out.push({a,b,label:found?found.side.name+' · '+found.name:null,playoff:Boolean(found&&['g1','g2','g3','g4'].includes(found.game.id)||found&&/^(final|championship)/i.test(found.name))});}
 return out;
}
/** Every NFL game of the week with its score and clock: ESPN's where the page has them, and MFL's kickoffs otherwise. */
function gamesNow(model,board){
 const list=board?.data?.week===model.week?board.data:null,left=new Map();for(const t of model.teams)for(const p of t.lines.values())if(p.team&&p.secondsLeft!==null&&['playing','over','ended','notStarted'].includes(p.state))left.set(p.team,p.secondsLeft);
 const all=list?list.games.map(g=>{const s=gameStands(g),state=s.state==='final'?'final':s.state==='on'?'on':'pre',old=oldGame(list,g,model.now);return {away:g.away.code,home:g.home.code,kickoff:g.kickoff===null?null:g.kickoff/1000,state,q:g.period,clock:state==='on'&&!old?g.clock:null,words:state==='pre'&&s.state!=='odd'?null:old?'As of an earlier read':s.words,awayScore:g.away.score,homeScore:g.home.score,board:g};})
  :(nflGames(model,model.teams.map(t=>t.id),{all:true})??[]).map(g=>({away:g.away,home:g.home,kickoff:g.kickoff===null?null:g.kickoff/1000,state:g.state==='final'?'final':g.state==='scheduled'?'pre':'on',words:g.state==='over'?'Clock at 0:00':null,board:null}));
 return all.map(g=>({...g,id:g.away+'-'+g.home,left:g.state==='final'?0:left.get(g.away)??left.get(g.home)??(g.state==='pre'?3600:1800)}));
}
let kept=null;
/** The world for the week on screen, brought up to date; null for a finished week or one that hasn't come. */
export function liveWorld(model,board){
 if(model.final||model.state==='later'||!model.teams.some(t=>t.known))return null;const people={},points={},scores={};
 for(const t of model.teams){scores[t.id]=t.points!==null?t.points:t.asked&&!t.started||model.scores.state==='before'?0:null;   // no answer from MFL is not a score of 0
  for(const p of t.lines.values()){people[p.id]={name:p.name,pos:p.pos,team:p.team,franchise:t.id,starter:(t.starterIds??[]).includes(p.id)};if(p.points!==null)points[p.id]=p.points;}}
 const games=gamesNow(model,board),line=Object.entries(people).map(([id,p])=>id+p.franchise+p.starter).join();
 if(kept?.week!==model.week)kept={week:model.week,line,read:null,world:createWorld({week:model.week,teams:model.teams.map(t=>t.id),pairs:pairsOf(model.snapshot,model.week),people,games,base:scores})};
 else if(kept.line!==line){kept.world.lineup(people);kept.line=line;}
 for(const g of games)kept.world.game(g.id,g);
 const at=model.scores.readAt;if(at&&at!==kept.read&&model.scores.state==='fresh'){kept.world.scores(points,Math.round(at/1000),scores,model.teams.filter(t=>t.points!==null).map(t=>t.id));kept.read=at;}
 return kept.world;
}
/** For tests, and when somebody else signs in. */
export const forgetLive=()=>{kept=null;};

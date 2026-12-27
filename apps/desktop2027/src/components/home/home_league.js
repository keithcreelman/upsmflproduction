// Home on league data: a team's facts and its path through the playoffs. The rest of the page: alert_list.js, season_view.js (the strip and the spotlight by time of
// year), rail.js (My snapshot, My team news, Market), pulse.js, front_issue.js and sections.js.
// Facts come from the shared models: season_model (weeks, brackets, picks), player_index (players), cap_room (cap). This file adds no rules of its own.
import {h} from '../../lib/dom.js';
import {matchupHref} from '../standings/scores_verified.js';
import {FranchiseCell} from '../cell/cell.js';
import {icon} from '../icons.js';
import {timeLabel,plural} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex} from '../../data/player_index.js';
import {capRoom} from '../../data/cap_room.js';
import {session} from '../kit/act.js';
import {currentWeek,seasonRows,pathOf,bracketGames,picksDecided,firstRoundHolder,weekName,lineupsOf,allGames,has,otherTeam,pointsOf,resultOf} from '../league/season_model.js';
import {playingNow,STARTERS} from '../../data/alerts_league.js';

const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const name=id=>franchiseById(id)?.name??'Not available';
const team=(id,slot)=>FranchiseCell({franchise:franchiseById(id),slot});
const points=v=>v==null?null:v.toFixed(1);
const RESULT={W:'Won',L:'Lost',T:'Tied'};
/** Whether this team is the signed-in reader's own. Only then does Home say "my" and "your". */
export const isMine=id=>session().signedIn&&session().fid===id;

/** Everything Home says about one franchise. A missing source gives null, never 0 or "none". */
export function homeFacts(snapshot,id){
 const week=currentWeek(snapshot),index=playerIndex(snapshot),row=snapshot.rows.find(r=>r.franchiseId===id)??null;
 const path=snapshot.seeds&&snapshot.postseason?pathOf(snapshot,id):null;
 const mine=index&&snapshot.rosters?index.players.filter(p=>p.franchiseId===id):null;
 let last=null;
 for(let w=week;w>0&&!last;w--)last=lineupsOf(snapshot,w).find(l=>l.franchiseId===id)??null;   // the newest recorded lineup
 const now=snapshot.liveLineups?.week===week?snapshot.liveLineups.rows.find(l=>l.franchiseId===id)??null:null;   // this week's lineup, when it was read live
 const playing=playingNow(snapshot),waiting=!now&&Boolean(snapshot.live?.teams),read=snapshot.liveLineups?.week===week&&!snapshot.notUpdated?.lineups&&snapshot.liveLineups.rows.length>0,starters=now?new Set(now.starters):waiting?null:last?new Set(last.players.filter(p=>p.status==='starter').map(p=>p.playerId)):null;
 const hurt=snapshot.injuries&&mine?mine.filter(p=>p.injury):null;
 const contracts=snapshot.contracts?.rows.filter(r=>r.franchiseId===id)??null;
 const game=path?.games.find(g=>g.week===week)??null;
 return {week,row,mine:isMine(id),seed:seasonRows(snapshot).find(r=>r.franchiseId===id)?.seed??null,path,game,
  games:allGames(snapshot).filter(g=>g.week===week&&has(g,id)),
  starterWeek:now||waiting?week:last?.week??null,noLineup:waiting,
  // MFL gave other teams' lineups and none for this one: nobody has set it. short: how many of the 18 spots are open in the one that is set
  notSet:waiting&&read,short:now?Math.max(0,STARTERS-now.starters.length):null,playing,hurtStarters:playing&&hurt&&starters?hurt.filter(p=>starters.has(p.id)):null,hurt,
  active:mine?mine.filter(p=>p.rosterStatus==='ROSTER').length:null,
  expiring:contracts&&contracts.every(r=>Number.isInteger(r.endSeason))?contracts.filter(r=>r.endSeason===snapshot.season).length:null,
  cap:capRoom({snapshot,franchiseId:id,season:snapshot.season}),capNext:capRoom({snapshot,franchiseId:id,season:snapshot.season+1}),
  moves:snapshot.transactions?.rows.filter(r=>r.kind!=='commissioner')??null,
  holder:firstRoundHolder(snapshot,id),
  owned:snapshot.draft?.inventory.filter(p=>p.year===snapshot.season+1&&p.round===1&&p.holderFranchiseId===id&&p.originalFranchiseId!==id).map(p=>p.originalFranchiseId)??null};
}

/** This week's score as it stands, or null when the team hasn't started or nothing live was read. */
export const liveTeam=(snapshot,week,id)=>(snapshot.liveWeek?.week===week&&snapshot.liveWeek.teams.find(t=>t.franchiseId===id))||null;
/** What to say when a team's lineup for the week isn't complete: every team's is public on MFL. null: complete, or it couldn't be read (never said to be empty). */
export function lineupGap(snapshot,week,id){
 const L=snapshot.liveLineups;if(L?.week!==week||snapshot.notUpdated?.lineups||!L.rows.length)return null;
 const line=L.rows.find(l=>l.franchiseId===id),n=line?.starters.length;return !n?'No lineup set yet':n<STARTERS?plural(STARTERS-n,'starter')+' missing':null;
}
const gapsOf=(g,snapshot)=>g.slots.map(s=>[s.franchiseId,s.franchiseId&&lineupGap(snapshot,g.week,s.franchiseId)]).filter(([,t])=>t);
const slotLine=(s,id,won)=>h('li',{class:(s.franchiseId===id?'is-mine ':'')+(won?'is-won':'')},h('span',{class:'num hseed'},s.seed??''),s.franchiseId?team(s.franchiseId):h('span',{class:'muted'},s.pending),
 s.points==null?null:h('span',{class:'num hscore'},points(s.points)));
/** A game's heading is the link to it, and the whole card takes the click. A game whose teams aren't known has nowhere to go yet. */
const heading=(g,id,label)=>{const [a,b]=[g.franchiseA??g.slots?.[0].franchiseId,g.franchiseB??g.slots?.[1].franchiseId];return h('div',{class:'hpath-h'},a&&b?h('a',{class:'ulink hgo',href:matchupHref({week:g.week,franchiseA:a,franchiseB:b},id),'aria-label':label+': '+name(a)+' and '+name(b)+', open the scoreboard'},label):label);};
const box=(g,id,label,now,snapshot)=>h('div',{class:'hpath-game'+(now?' is-now':'')+(g.status==='final'?'':' is-open')},heading(g,id,label),h('ul',null,g.slots.map(s=>slotLine(now&&s.points==null&&s.franchiseId?{...s,points:liveTeam(snapshot,g.week,s.franchiseId)?.points??null}:s,id,s.result==='W'))),
  now&&g.status!=='final'&&g.slots.some(s=>liveTeam(snapshot,g.week,s.franchiseId)?.started)?h('p',{class:'muted cap'},'Live · as of '+timeLabel(snapshot.liveWeek.readAt)):null,
  now&&g.status!=='final'?gapsOf(g,snapshot).map(([x,t])=>h('p',{class:'muted cap'},name(x)+': '+t)):null);
/** Who a Round 1 winner would meet, when the bracket rule already says: seed 1 plays the lowest seed left, seed 2 the other. null while it depends on the other game. */
export function nextRival(side,game,id){
 const seed=x=>side.seeds.indexOf(x)+1,other=bracketGames(side).find(g=>['g1','g2'].includes(g.id)&&g.id!==game.id),me=seed(id),won=other.status==='final'?other.slots.filter(s=>s.result==='W'):other.slots,low=won.map(s=>me>seed(s.franchiseId));
 if(!won.length||won.some(s=>!s.franchiseId)||new Set(low).size!==1)return null;const n=low[0]?1:2;return {seed:n,franchiseId:side.seeds[n-1]};
}
/** My path: games played, this week's game, and what a win or a loss leads to. */
export function MyPath(snapshot,facts,id){
 const {path,week}=facts,soFar=(g,x)=>pointsOf(g,x)??(resultOf(g,x)?null:liveTeam(snapshot,week,x)?.points??null);
 if(!path)return h('section',{class:'hsec',id:'spotlight','aria-labelledby':'spotlight-h'},h('h2',{id:'spotlight-h'},(facts.mine?'My matchups':'Matchups')+' · Week '+week),
  h('div',{class:'hpath'},facts.games.map(g=>h('div',{class:'hpath-game is-now'},heading({...g,week},id,resultOf(g,id)?'Week '+week+' · '+RESULT[resultOf(g,id)].toLowerCase():'Week '+week),h('ul',null,[id,otherTeam(g,id)].map(x=>h('li',{class:x===id?'is-mine':''},team(x),soFar(g,x)===null?null:h('span',{class:'num hscore'},points(soFar(g,x)))))))),
   facts.games.some(g=>!resultOf(g,id)&&[id,otherTeam(g,id)].some(x=>liveTeam(snapshot,week,x)?.started))?h('p',{class:'muted cap'},'Live · as of '+timeLabel(snapshot.liveWeek.readAt)):null),link('Open Game Day','game-day'));
 const all=bracketGames(path.side),find=x=>all.find(g=>g.id===x),done=path.games.filter(g=>g.week<week&&g.status==='final'),now=facts.game;
 const after=now&&now.status!=='final'?(['g1','g2'].includes(now.id)?{win:{title:'Semifinal',against:nextRival(path.side,now,id)},then:find('final'),lose:find('placement')}:['g3','g4'].includes(now.id)?{win:find('final'),lose:find('third')}:null):null;
 const decided=now&&now.status!=='final'?picksDecided(path.side,now):null,out=!now&&!path.games.some(g=>g.week>=week);
 const arrow=()=>h('span',{class:'hpath-to','aria-hidden':'true'},icon('arrow-right')),parts=[];
 for(const g of done)parts.push(box(g,id,'Week '+g.week+' · '+g.title.replace(/^Game \d$/,weekName(snapshot,g.week).split(' and ')[0].replace('Semifinals','Semifinal')),false),arrow());
 if(now)parts.push(box(now,id,'Week '+now.week+(facts.mine?' · your game':' · this week'),true,snapshot));
 if(after?.win)parts.push(arrow(),h('div',{class:'hpath-game is-open'},h('div',{class:'hpath-h'},'Week '+(week+1)+(facts.mine?' · if you win':' · with a win')),after.win.against?h('ul',null,h('li',null,h('span',{class:'num hseed'},after.win.against.seed),team(after.win.against.franchiseId))):h('b',null,after.win.title)));
 if(after?.then)parts.push(arrow(),h('div',{class:'hpath-game is-open'},h('div',{class:'hpath-h'},'Week '+(week+2)),h('b',null,after.then.title)));
 if(!parts.length)parts.push(h('p',null,(facts.mine?'Your':'The')+' first playoff game is in Week '+(path.games[0]?.week??week)+'.'));
 if(out)parts.pop();
 const picks=p=>'winner '+p.winner+', loser '+p.loser;
 return h('section',{class:'hsec',id:'spotlight','aria-labelledby':'spotlight-h'},h('div',{class:'hsec-h'},h('h2',{id:'spotlight-h'},(facts.mine?'My path':'Path')+' · Week '+week),link('Open brackets','game-day/playoffs')),
  h('div',{class:'hpath'},parts),
  after?.lose?h('p',{class:'hstake'},h('b',null,facts.mine?'If you lose ':'With a loss '),after.lose.title+' in Week '+after.lose.week+(picksDecided(path.side,after.lose)?' · first-round picks: '+picks(picksDecided(path.side,after.lose)):'')):null,
  decided?h('p',{class:'hstake'},h('b',null,'At stake '),'First-round picks by league rule: '+picks(decided)+'.'):null,
  out?h('p',{class:'hstake'},(facts.mine?'Your':'This')+' season is finished.'):null,
  facts.owned?.length?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'You own ':name(id)+' owns ')+facts.owned.map(x=>name(x)+'’s').join(' and ')+' first-round pick'+(facts.owned.length>1?'s':'')+'.')):null,
  facts.holder&&facts.holder!==id?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'Your own':'Their own')+' first-round pick belongs to '+name(facts.holder)+'.')):null);
}

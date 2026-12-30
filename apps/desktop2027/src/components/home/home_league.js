// Home on league data: a team's facts. The rest of the page: alert_list.js, season_view.js (the strip and the spotlight by time of year), my_game.js (the playoffs),
// rail.js (My team news, Coming up, My team, Market), pulse.js, front_issue.js and sections.js.
// Facts come from the shared models: season_model (weeks, brackets, picks), player_index (players), cap_room (cap). This file adds no rules of its own.
import {contractSeason} from '../../data/league_season.js';
import {plural} from '../../format/index.js';
import {playerIndex} from '../../data/player_index.js';
import {capRoom} from '../../data/cap_room.js';
import {session} from '../kit/act.js';
import {currentWeek,seasonRows,pathOf,bracketGames,firstRoundHolder,lineupsOf,allGames,has} from '../league/season_model.js';
import {playingNow,STARTERS} from '../../data/alerts_league.js';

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
  cap:capRoom({snapshot,franchiseId:id}),capNext:capRoom({snapshot,franchiseId:id,season:contractSeason(snapshot)+1}),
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
/** Who a Round 1 winner would meet, when the bracket rule already says: seed 1 plays the lowest seed left, seed 2 the other. null while it depends on the other game. */
export function nextRival(side,game,id){
 const seed=x=>side.seeds.indexOf(x)+1,other=bracketGames(side).find(g=>['g1','g2'].includes(g.id)&&g.id!==game.id),me=seed(id),won=other.status==='final'?other.slots.filter(s=>s.result==='W'):other.slots,low=won.map(s=>me>seed(s.franchiseId));
 if(!won.length||won.some(s=>!s.franchiseId)||new Set(low).size!==1)return null;const n=low[0]?1:2;return {seed:n,franchiseId:side.seeds[n-1]};
}

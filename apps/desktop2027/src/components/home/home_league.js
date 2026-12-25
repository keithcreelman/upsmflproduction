// Home on league data (approved Home board 4): a season strip, updates, the path through the season, UPS Center, one team panel and the league pulse.
// Facts come from the shared models: season_model (weeks, brackets, picks), player_index (players), cap_room (cap). This file adds no rules of its own.
import {h} from '../../lib/dom.js';
import {FranchiseCell} from '../cell/cell.js';
import {icon} from '../icons.js';
import {isAmount,moneyExact,record,snapshotDateLabel,dateLabel,timeLabel,plural} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName} from '../../data/player_index.js';
import {rosterLimit,ofLimit} from '../../data/roster_limit.js';
import {capRoom} from '../../data/cap_room.js';
import {openPlayerProfile} from '../player/profile.js';
import {session,liveRead,heldRead} from '../kit/act.js';
import {bidGroups} from '../market/bids.js';
import {currentWeek,seasonRows,pathOf,bracketGames,picksDecided,firstRoundHolder,weekName,lineupsOf,allGames,has,otherTeam,pointsOf,resultOf} from '../league/season_model.js';
import {moveTitle,moveLines,seenBy,pickLabel} from '../standings/transactions_verified.js';
import {nextLeagueDate,whenLabel} from '../standings/calendar_verified.js';
import {leagueAlerts} from '../../data/alerts_league.js';
import {leaguePlayerNews,MFL_PAGES} from '../../data/league_links.js';
import {outside} from '../rules/help_more.js';
import {DepthNow} from './home_more.js';
import {listingText} from '../../live/lineup_rules.js';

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
 const waiting=!now&&Boolean(snapshot.live?.teams),starters=now?new Set(now.starters):waiting?null:last?new Set(last.players.filter(p=>p.status==='starter').map(p=>p.playerId)):null;
 const hurt=snapshot.injuries&&mine?mine.filter(p=>p.injury):null;
 const contracts=snapshot.contracts?.rows.filter(r=>r.franchiseId===id)??null;
 const game=path?.games.find(g=>g.week===week)??null;
 return {week,row,mine:isMine(id),seed:seasonRows(snapshot).find(r=>r.franchiseId===id)?.seed??null,path,game,
  games:allGames(snapshot).filter(g=>g.week===week&&has(g,id)),
  starterWeek:now||waiting?week:last?.week??null,noLineup:waiting,hurtStarters:hurt&&starters?hurt.filter(p=>starters.has(p.id)):null,hurt,
  active:mine?mine.filter(p=>p.rosterStatus==='ROSTER').length:null,
  expiring:contracts&&contracts.every(r=>Number.isInteger(r.endSeason))?contracts.filter(r=>r.endSeason===snapshot.season).length:null,
  cap:capRoom({snapshot,franchiseId:id,season:snapshot.season}),capNext:capRoom({snapshot,franchiseId:id,season:snapshot.season+1}),
  moves:snapshot.transactions?.rows.filter(r=>r.kind!=='commissioner')??null,
  holder:firstRoundHolder(snapshot,id),
  owned:snapshot.draft?.inventory.filter(p=>p.year===snapshot.season+1&&p.round===1&&p.holderFranchiseId===id&&p.originalFranchiseId!==id).map(p=>p.originalFranchiseId)??null};
}

/** The strip under the header: where the season is, your game, and the next league date. */
export function SeasonStrip(snapshot,facts,id){
 const next=snapshot.calendar?nextLeagueDate(snapshot.calendar):null,round=weekName(snapshot,facts.week);
 const opponent=facts.game?.slots.find(s=>s.franchiseId&&s.franchiseId!==id),own=facts.game?.slots.find(s=>s.franchiseId===id);
 const line=facts.game?(own.seed&&opponent?.seed?'No. '+own.seed+' '+name(id)+' at No. '+opponent.seed+' '+name(opponent.franchiseId)
   :opponent?name(id)+' against '+name(opponent.franchiseId):name(id)+' waits for an opponent'):facts.path?'No game for '+name(id)+' this week':facts.games.length?name(id)+' against '+andList(facts.games.map(g=>name(otherTeam(g,id)))):null;
 return h('div',{class:'hcalendar'},h('strong',null,(facts.path?'Playoffs · ':'')+'Week '+facts.week+(round==='Regular season'?'':' · '+round)),line?h('span',{class:'muted'},line):null,
  next?h('span',{class:'hcalendar-next'},h('span',{class:'muted'},'Next '),next):null);
}

const playerLink=p=>h('button',{type:'button',class:'btnlink hplayer',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},playerName(p));
const andList=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0];
const comma=nodes=>nodes.flatMap((n,i)=>i?[', ',n]:[n]);
/** Alerts on Home: what the team has to do first, then updates. The menu under the header shows the same list. */
export function HomeUpdates(snapshot,facts,id){
 return h('section',{class:'hsec',id:'home-alerts','aria-labelledby':'home-alerts-h'},h('h2',{id:'home-alerts-h'},'Alerts'),AlertList(snapshot,facts,id));
}
/** Only the signed-in owner's own team has alerts; looking at another team, or signed out, shows public updates alone. */
export const alertsFor=(snapshot,id)=>session().signedIn&&session().fid===id?leagueAlerts(snapshot,id,{rosters:heldRead('rosters',{})?.data??null,games:heldRead('games',{week:currentWeek(snapshot)})?.data??null}):null;
const action=([label,route],first)=>h('a',{class:'ubtn'+(first?' pri':''),href:'#/'+route},label);
export function AlertList(snapshot,facts,id){
 const view=alertsFor(snapshot,id),day=n=>n===0?'today':n===1?'tomorrow':'in '+n+' days';
 if(!view)return h('div',{class:'halerts'},h('h3',{class:'hlabel'},'Updates'),UpdateCard(snapshot,facts),h('p',{class:'muted cap'},session().signedIn?'What '+name(id)+' has to do is private to its owner, so it isn’t shown here. Your own alerts are in the header.':alertsNote()));
 return h('div',{class:'halerts'},h('h3',{class:'hlabel'},'Action required'),
  ...view.required.map(a=>h('div',{class:'hupdate is-required'},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag is-required'},'Action required'),h('b',null,a.title)),h('p',{class:'muted cap'},a.text)),action(a.link,true))),
  ...view.failed.map(c=>h('div',{class:'hupdate halert-failed'},h('p',null,h('strong',null,'Couldn’t check: '+c.name+'.'),' '+c.text),c.link?action(c.link):null)),
  view.clear?h('p',{class:'h-clear'},h('strong',{class:'h-clear-check'},'✓ No actions required'),h('span',{class:'muted cap'},' · '+view.checks.map(c=>c.name+': '+c.text).join(' '))):null,
  h('h3',{class:'hlabel'},'Updates'),
  ...view.deadlines.map(d=>h('div',{class:'hupdate'},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag'},'Deadline'),h('b',null,d.title+(d.expected?' expected ':' ')+day(d.left))),h('p',{class:'muted cap'},whenLabel(d.row)+(d.expected?'. By league rule; the commissioner has not confirmed it.':''))),action(d.link))),
  UpdateCard(snapshot,facts),h('p',{class:'muted cap'},alertsNote()));
}
/** The one update both Home and the Alerts menu show. */
export function UpdateCard(snapshot,facts){
 const hurt=facts.hurtStarters;
 return hurt?.length?h('div',{class:'hupdate'},h('div',null,h('div',{class:'hupdate-h'},h('span',{class:'htag'},'Injury update'),h('b',null,plural(hurt.length,'Week '+facts.starterWeek+' starter')+' on the injury list')),
    h('p',{class:'muted cap'},comma(hurt.map(p=>h('span',null,playerLink(p),' ('+listingText(p.injury.status)+')')))),
    h('p',{class:'muted cap'},'MFL injury list, '+snapshotDateLabel(snapshot.injuries.snapshotDate))),h('a',{class:'ubtn'+(facts.mine?' pri':''),href:'#/game-day/lineup'},facts.mine?'Review lineup':'See lineup'))
  :hurt===null&&facts.noLineup&&facts.hurt?h('p',null,(facts.mine?'Your':'This team’s')+' Week '+facts.starterWeek+' lineup isn’t set on MFL or couldn’t be read, so starters can’t be checked. '+plural(facts.hurt.length,'player')+' on '+(facts.mine?'your':'this')+' team '+(facts.hurt.length===1?'is':'are')+' on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.')
  :hurt?h('p',null,'None of '+(facts.mine?'your':'this team’s')+' Week '+facts.starterWeek+' starters are on MFL’s injury list from '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.'):h('p',null,'The injury list isn’t available.');
}
/** Says plainly which alerts exist. Injury updates need no sign-in; the others are private to the team. */
export const alertsNote=()=>session().signedIn?'Your bids and trade offers show on Home. They don’t raise an alert yet.':'Sign in to see lineup, roster and deadline alerts for your team.';

/** This week's score as it stands, or null when the team hasn't started or nothing live was read. */
export const liveTeam=(snapshot,week,id)=>(snapshot.liveWeek?.week===week&&snapshot.liveWeek.teams.find(t=>t.franchiseId===id))||null;
const slotLine=(s,id,won)=>h('li',{class:(s.franchiseId===id?'is-mine ':'')+(won?'is-won':'')},h('span',{class:'num hseed'},s.seed??''),s.franchiseId?team(s.franchiseId):h('span',{class:'muted'},s.pending),
 s.points==null?null:h('span',{class:'num hscore'},points(s.points)));
const box=(g,id,label,now,snapshot)=>h('div',{class:'hpath-game'+(now?' is-now':'')+(g.status==='final'?'':' is-open')},h('div',{class:'hpath-h'},label),h('ul',null,g.slots.map(s=>slotLine(now&&s.points==null&&s.franchiseId?{...s,points:liveTeam(snapshot,g.week,s.franchiseId)?.points??null}:s,id,s.result==='W'))),
  now&&g.status!=='final'&&g.slots.some(s=>liveTeam(snapshot,g.week,s.franchiseId)?.started)?h('p',{class:'muted cap'},'Live · as of '+timeLabel(snapshot.liveWeek.readAt)):null);
/** My path: games played, this week's game, and what a win or a loss leads to. */
export function MyPath(snapshot,facts,id){
 const {path,week}=facts,soFar=(g,x)=>pointsOf(g,x)??(resultOf(g,x)?null:liveTeam(snapshot,week,x)?.points??null);
 if(!path)return h('section',{class:'hsec',id:'spotlight','aria-labelledby':'spotlight-h'},h('h2',{id:'spotlight-h'},(facts.mine?'My matchups':'Matchups')+' · Week '+week),
  h('div',{class:'hpath'},facts.games.map(g=>h('div',{class:'hpath-game is-now'},h('div',{class:'hpath-h'},resultOf(g,id)?RESULT[resultOf(g,id)]:'Week '+week),h('ul',null,[id,otherTeam(g,id)].map(x=>h('li',{class:x===id?'is-mine':''},team(x),soFar(g,x)===null?null:h('span',{class:'num hscore'},points(soFar(g,x)))))))),
   facts.games.some(g=>!resultOf(g,id)&&[id,otherTeam(g,id)].some(x=>liveTeam(snapshot,week,x)?.started))?h('p',{class:'muted cap'},'Live · as of '+timeLabel(snapshot.liveWeek.readAt)):null),link('Open Game Day','game-day'));
 const all=bracketGames(path.side),find=x=>all.find(g=>g.id===x),done=path.games.filter(g=>g.week<week&&g.status==='final'),now=facts.game;
 const after=now&&now.status!=='final'?(['g1','g2'].includes(now.id)?{win:null,lose:find('placement')}:['g3','g4'].includes(now.id)?{win:find('final'),lose:find('third')}:null):null;
 const decided=now&&now.status!=='final'?picksDecided(path.side,now):null,out=!now&&!path.games.some(g=>g.week>=week);
 const arrow=()=>h('span',{class:'hpath-to','aria-hidden':'true'},icon('arrow-right')),parts=[];
 for(const g of done)parts.push(box(g,id,'Week '+g.week+' · '+g.title.replace(/^Game \d$/,weekName(snapshot,g.week).split(' and ')[0].replace('Semifinals','Semifinal')),false),arrow());
 if(now)parts.push(box(now,id,'Week '+now.week+(facts.mine?' · your game':' · this week'),true,snapshot));
 if(after?.win)parts.push(arrow(),h('div',{class:'hpath-game is-open'},h('div',{class:'hpath-h'},'Week '+(week+1)+(facts.mine?' · if you win':' · with a win')),h('b',null,after.win.title)));
 if(!parts.length)parts.push(h('p',null,(facts.mine?'Your':'The')+' first playoff game is in Week '+(path.games[0]?.week??week)+'.'));
 if(out)parts.pop();
 const picks=p=>'winner '+p.winner+', loser '+p.loser;
 return h('section',{class:'hsec',id:'spotlight','aria-labelledby':'spotlight-h'},h('div',{class:'hsec-h'},h('h2',{id:'spotlight-h'},(facts.mine?'My path':'Path')+' · '+path.side.name),link('Open brackets','game-day/playoffs')),
  h('div',{class:'hpath'},parts),
  after?.lose?h('p',{class:'hstake'},h('b',null,facts.mine?'If you lose ':'With a loss '),after.lose.title+' in Week '+after.lose.week+(picksDecided(path.side,after.lose)?' · first-round picks: '+picks(picksDecided(path.side,after.lose)):'')):null,
  decided?h('p',{class:'hstake'},h('b',null,'At stake '),'First-round picks by league rule: '+picks(decided)+'.'):null,
  out?h('p',{class:'hstake'},(facts.mine?'Your':'This')+' season is finished.'):null,
  facts.owned?.length?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'You own ':name(id)+' owns ')+facts.owned.map(x=>name(x)+'’s').join(' and ')+' first-round pick'+(facts.owned.length>1?'s':'')+'.')):null,
  facts.holder&&facts.holder!==id?h('p',{class:'hstake is-pick'},h('b',null,(facts.mine?'Your own':'Their own')+' first-round pick belongs to '+name(facts.holder)+'.')):null);
}

const kv=rows=>h('dl',{class:'ukv'},rows.filter(Boolean).flatMap(([label,value])=>[h('dt',null,label),h('dd',null,value)]));
/** The signed-in owner's own bids, filled in when they have been read. Nobody else sees the row. */
function bidsRow(id){
 if(!session().signedIn||session().fid!==id)return null;
 const out=h('span',{class:'muted'},'Reading…');
 liveRead('myBids').then(r=>{const g=bidGroups(r),n=g?.reduce((t,x)=>t+x.picks.length,0);out.replaceChildren(!g?'Not available':n?link(plural(n,'bid')+' in '+plural(g.length,'group'),'market/my-bids'):'None in');});
 return ['My bids',out];
}
/** Offers waiting for this owner's answer, from the owner's own read. An offer that couldn't be read is never counted as none. */
export function offersText(r){
 if(!Array.isArray(r?.data?.offers))return 'Not available';
 const n=r.data.offers.filter(o=>o.incoming).length,more=r.data.unread;
 return (n?plural(n,'offer')+' waiting for your answer':more?'':'None waiting')+(more?(n?', and ':'')+plural(more,'offer')+' couldn’t be read. Check MFL':'');
}
function offersRow(id){
 if(!session().signedIn||session().fid!==id)return null;
 const out=h('span',{class:'muted'},'Reading…');
 liveRead('myOffers',{}).then(r=>{const said=offersText(r);out.replaceChildren(r?.data?.offers?.some(o=>o.incoming)?link(said,'market/trade-war-room'):said);});
 return ['Trade offers',out];
}
export const capText=c=>{
 if(!c||!isAmount(c.room)||c.missing.length)return h('span',{class:'muted'},'Not available');
 return h('span',{class:'num'},moneyExact(Math.abs(c.room)),c.room<0?' over':' room',c.projected?h('small',{class:'muted'},' provisional'):null);
};
function moveLine(snapshot,row){
 const names=new Map(snapshot.transactions.players.map(p=>['p'+p.playerId,p.name]));
 const label=r=>r[0]==='p'?names.get(r)??'MFL player '+r.slice(1):r[0]==='m'?'traded salary':pickLabel(r);
 return moveLines(row).filter(([,refs])=>refs.length).map(([word,refs])=>word+' '+refs.slice(0,3).map(label).join(', ')+(refs.length>3?' and '+(refs.length-3)+' more':'')).join(' · ');
}
/** One team panel: record, cap, contracts, team news and the last moves. */
export function TeamPanel(snapshot,facts,id){
 const r=facts.row,own=facts.moves?.filter(x=>x.franchiseId===id||x.partnerId===id).slice(0,3).map(x=>seenBy(x,id))??null,news=facts.hurt?.slice(0,4)??null;
 return [kv([['Record',r?record(r.wins,r.losses,r.ties)+(facts.path?' · '+(facts.path.side.key==='championship'?'':facts.path.side.name+' ')+'seed '+facts.path.seed:''):'Not available'],['Cap '+snapshot.season,capText(facts.cap)],['Cap '+(snapshot.season+1),capText(facts.capNext)],
   ['Contracts',facts.expiring===null?'Not available':facts.expiring+' end after '+snapshot.season],['Active roster',facts.active===null?'Not available':ofLimit(facts.active,rosterLimit(snapshot))],bidsRow(id),offersRow(id)]),h('p',null,link('Open Front Office','front-office')),
  h('section',{class:'hsub'},h('div',{class:'hsec-h'},h('h3',null,facts.mine?'My team news':'Team news'),link('Players','players')),
   news===null?h('p',null,'The injury list isn’t available.'):news.length?h('ul',{class:'ulist'},news.map(p=>h('li',null,h('span',null,h('b',null,playerLink(p)),' ',h('span',{class:'muted'},[p.pos,p.rosterStatus==='ROSTER'?null:p.rosterStatus==='TAXI_SQUAD'?'taxi squad':'injured reserve'].filter(Boolean).join(' · ')),
     h('small',null,[p.injury.status,p.injury.detail].filter(Boolean).join(' · '))),outside({href:leaguePlayerNews(p.id)},h('span',null,'News',h('span',{class:'sr-only'},' about '+playerName(p))))))):h('p',null,'Nobody on '+(facts.mine?'your':'this')+' roster is on MFL’s injury list.'),
   facts.hurt?.length>4?h('p',{class:'muted cap'},plural(facts.hurt.length-4,'more player')+' on the injury list'):null,
   DepthNow(snapshot,id,{own:facts.mine}),h('p',{class:'muted cap'},outside(MFL_PAGES.news,'All player news on MFL'))),
  h('section',{class:'hsub'},h('div',{class:'hsec-h'},h('h3',null,facts.mine?'My latest moves':'Latest moves'),link('All moves','league/transactions')),
   own===null?h('p',null,'Moves aren’t available.'):own.length?h('ul',{class:'ulist'},own.map(x=>h('li',null,h('span',null,h('b',null,moveTitle(x)),h('small',null,moveLine(snapshot,x))),h('span',{class:'muted cap'},dateLabel(x.at*1000))))):h('p',null,'No moves this season.'))];
}
/** League pulse: the latest moves by anyone else. */
export function PulseList(snapshot,facts,id){
 const rows=facts.moves?.filter(x=>!id||x.franchiseId!==id&&x.partnerId!==id).slice(0,5)??null;
 return [rows===null?h('p',null,'Moves aren’t available.'):h('ul',{class:'ulist'},rows.map(x=>h('li',null,h('span',null,h('span',{class:'hpulse'},team(x.franchiseId),h('span',null,moveTitle(x))),h('small',null,moveLine(snapshot,x))),h('span',{class:'muted cap'},dateLabel(x.at*1000))))),link('All league moves','league/transactions')];
}

// The team rail on Home (R02 section 4, R02-2, R02-3; boards f02, f05): My snapshot, My team news and Market. Every number comes from the same place its own
// page uses. Bids and offers are the signed-in owner's alone; looking at another team, the rail shows only what the whole league can see.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {isAmount,moneyExact,moneyCompact,record,plural,snapshotDateLabel,dateLabel,dateTimeLabel,position} from '../../format/index.js';
import {session,liveRead,connected} from '../kit/act.js';
import {rosterLimit,ofLimit,needsDrop} from '../../data/roster_limit.js';
import {officeTeam} from '../../data/cap_team.js';
import {bidGroups,bidCount} from '../market/bids.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName} from '../../data/player_index.js';
import {MFL_PAGES,leaguePlayerNews} from '../../data/league_links.js';
import {outside} from '../rules/help_more.js';
import {ComingUp,DepthNow} from './home_more.js';
import {BID_RUNS,PLAYING} from './phase.js';
import {moveTitle,moveLines,seenBy,pickLabel} from '../standings/transactions_verified.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const kv=rows=>h('dl',{class:'ukv'},rows.filter(Boolean).flatMap(([label,value])=>[h('dt',null,label),h('dd',null,value)]));
const NONE='Not available',own=id=>session().signedIn&&session().fid===id;

/** "$281,000 counted · $19,000 room". Next season is what is signed so far, and says so. */
export function capText(c){
 if(!c||!isAmount(c.room)||c.missing.length)return h('span',{class:'muted'},NONE);
 const used=c.projected?c.active===null||c.ir===null?null:c.active+c.ir:c.used;
 return h('span',{class:'num'},isAmount(used)?moneyExact(used)+(c.projected?' committed · ':' counted · '):'',moneyExact(Math.abs(c.room)),c.room<0?' over':' room',c.projected?h('small',{class:'muted'},' provisional'):null);
}
/** Final-year players Front Office marks as tag candidates; null when it can't say. */
export function tagCandidates(snapshot,id){try{const t=officeTeam(snapshot,id);return t?.rows?.length?t.rows.filter(r=>r.todo?.text==='Tag candidate').length:null;}catch{return null;}}
const ROUND=n=>n+(['th','st','nd','rd'][n%10>3||Math.floor(n/10)===1?0:n%10]);
/** Next draft's picks this team holds, by round: "2 × 1st, 3rd (rounds 1 to 5)", naming the rounds the list covers. null when the inventory isn't here. */
export function draftCapital(snapshot,id,year){
 const mine=snapshot.draft?.inventory?.filter(p=>p.year===year);if(!mine?.length)return null;
 const last=Math.max(...mine.map(p=>p.round)),rounds=new Map();for(const p of mine.filter(p=>p.holderFranchiseId===id))rounds.set(p.round,(rounds.get(p.round)??0)+1);
 return ([...rounds].sort((a,b)=>a[0]-b[0]).map(([r,n])=>(n>1?n+' × ':'')+ROUND(r)).join(', ')||'No picks')+' (rounds 1 to '+last+')';
}
/** "29 of 30"; before the Free Agent Auction there is no roster limit (canon G4), and then no limit is shown. */
const rosterText=(n,l)=>l.applies===false?n+' · no limit until the Free Agent Auction':ofLimit(n,l);
export function Snapshot(snapshot,facts,id,phase){
 const r=facts.row,off=!PLAYING.includes(phase.id),taxi=snapshot.rosters?snapshot.rosters.rows.filter(p=>p.franchiseId===id&&p.rosterStatus==='TAXI_SQUAD').length:null,tags=facts.expiring===null?null:tagCandidates(snapshot,id),year=snapshot.season+1;
 return [kv([['Record',r?record(r.wins,r.losses,r.ties)+(facts.path?' · '+(facts.path.side.key==='championship'?'':facts.path.side.name+' ')+'seed '+facts.path.seed:snapshot.throughWeek>0&&!off?' through Week '+snapshot.throughWeek:''):NONE],
   ['Cap '+snapshot.season,capText(facts.cap)],['Cap '+year,capText(facts.capNext)],
   ['Contracts',facts.expiring===null?NONE:facts.expiring+' end after '+snapshot.season+(tags===null?'':' · '+plural(tags,'tag candidate'))],
   ['Active roster',facts.active===null?NONE:rosterText(facts.active,rosterLimit(snapshot))],['Taxi squad',taxi===null?NONE:plural(taxi,'player')],
   off?[year+' picks',draftCapital(snapshot,id,year)??NONE]:null]),
  h('p',null,link('Open Front Office','front-office')),
  h('section',{class:'hsub','aria-labelledby':'home-dates-h'},h('div',{class:'hsec-h'},h('h3',{id:'home-dates-h'},'Coming up'),link('Calendar','calendar')),ComingUp(snapshot.calendar))];
}

/** Which listing comes first: a player close to coming back, then the ones who won't or may not play, then the long absences. A rule about MFL's words, not a judgment. */
const ORDER=['IR-R','Out','Doubtful','Questionable','Suspended','IR-PUP','IR-NFI','IR'],SHORT={Questionable:'Q',Doubtful:'D',Out:'O',Suspended:'Susp',RETIRED:'Ret'};
export const newsOrder=(a,b)=>{const at=x=>{const i=ORDER.indexOf(x.injury.status);return i<0?ORDER.length:i;};return at(a)-at(b)||(playerName(a)<playerName(b)?-1:1);};
const tone=s=>s==='Questionable'?'warn':['Out','Doubtful','Suspended','RETIRED'].includes(s)||/^IR/.test(s)?'bad':'';
const where={ROSTER:'active roster',TAXI_SQUAD:'taxi squad',INJURED_RESERVE:'injured reserve'};
const nameButton=p=>h('button',{type:'button',class:'btnlink hplayer',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},playerName(p));
/** About three facts on this team's own players. A listed starter is already under Alerts, so he isn't said twice (R02-2). */
export function TeamNews(snapshot,facts,id){
 const starters=new Set((facts.hurtStarters??[]).map(p=>p.id)),list=facts.hurt?.filter(p=>!starters.has(p.id)).sort(newsOrder)??null,shown=list?.slice(0,3)??[],rest=list?.slice(3)??[];
 return [list===null?h('p',null,'The injury list isn’t available.'):shown.length?h('ul',{class:'hnews'},shown.map(p=>h('li',null,h('span',{class:'hchip is-'+tone(p.injury.status),title:p.injury.status},SHORT[p.injury.status]??p.injury.status,SHORT[p.injury.status]?h('span',{class:'sr-only'},' ('+p.injury.status+')'):null),
   h('div',null,h('p',null,h('b',null,nameButton(p)),' ',h('span',{class:'muted'},p.pos+' · '+(facts.mine?'your ':'')+(where[p.rosterStatus]??'roster')),' ',outside({href:leaguePlayerNews(p.id)},h('span',null,'News',h('span',{class:'sr-only'},' about '+playerName(p))))),h('p',{class:'muted cap'},'MFL injury list: '+p.injury.status+(p.injury.detail?' ('+p.injury.detail.toLowerCase()+')':'')+(p.injury.expectedReturn?', expected back '+p.injury.expectedReturn:'')+' · '+snapshotDateLabel(snapshot.injuries.snapshotDate))))))
   :h('p',null,facts.hurt.length?'Only starters are on MFL’s injury list. They are under Alerts.':'Nobody on '+(facts.mine?'your':'this')+' roster is on MFL’s injury list.'),
  rest.length?h('p',{class:'muted cap'},'+'+rest.length+' more ('+rest.slice(0,3).map(playerName).join(', ')+(rest.length>3?' and '+(rest.length-3)+' others':'')+')'):null,
  DepthNow(snapshot,id,{own:facts.mine}),h('p',{class:'muted cap'},outside(MFL_PAGES.news,'All player news on MFL'))];
}

/** This owner's processed blind bids from the newest day that had any: "Won Tucker Kraft TE $16K". */
export function bidResults(snapshot,id){
 const t=snapshot.transactions;if(!t)return null;const wins=t.rows.filter(r=>r.kind==='blindBid'&&r.franchiseId===id);if(!wins.length)return {day:null,text:null};
 const day=dateLabel(wins[0].at*1000),names=new Map(t.players.map(p=>['p'+p.playerId,[p.name,position(p.position)].filter(Boolean).join(' ')])),same=wins.filter(r=>dateLabel(r.at*1000)===day);
 return {day,text:'Won '+same.map(r=>(names.get(r.added[0])??'MFL player '+r.added[0].slice(1))+' '+moneyCompact(r.amount)).join(' · ')};
}
const slot=(text='Reading…')=>h('span',{class:'muted'},text);
function nextRun(phase){
 const usual=PLAYING.includes(phase.id)?BID_RUNS:'In the season: '+BID_RUNS;
 if(!connected()||!session().signedIn)return h('span',null,usual);
 const out=slot();liveRead('addsNow',{}).then(r=>{const at=r?.data?.nextRunAt;out.className='';out.replaceChildren(at?dateTimeLabel(at*1000):usual);});return out;
}
/** Offers waiting for this owner's answer, from the owner's own read. An offer that couldn't be read is never counted as none. */
export function offersText(r){
 if(!Array.isArray(r?.data?.offers))return NONE;
 const n=r.data.offers.filter(o=>o.incoming).length,more=r.data.unread;
 return (n?plural(n,'offer')+' waiting for your answer':more?'':'None waiting')+(more?(n?', and ':'')+plural(more,'offer')+' couldn’t be read. Check MFL':'');
}
function moveLine(snapshot,row){
 const names=new Map(snapshot.transactions.players.map(p=>['p'+p.playerId,p.name])),label=r=>r[0]==='p'?names.get(r)??'MFL player '+r.slice(1):r[0]==='m'?'traded salary':pickLabel(r);
 return moveLines(row).filter(([,refs])=>refs.length).map(([word,refs])=>word+' '+refs.slice(0,3).map(label).join(', ')+(refs.length>3?' and '+(refs.length-3)+' more':'')).join(' · ');
}
export function Market(snapshot,facts,id,phase){
 const mine=own(id),limit=rosterLimit(snapshot),open=facts.active===null||limit.limit===null||limit.applies===false?null:limit.limit-facts.active,won=bidResults(snapshot,id),ahead=!PLAYING.includes(phase.id),cap=ahead?facts.capNext:facts.cap,year=snapshot.season+(ahead?1:0),room=cap&&isAmount(cap.room)&&!cap.missing.length?cap.room:null,rows=[['Next blind-bid run',nextRun(phase)]];
 if(mine){
  const bids=slot(),offers=slot();rows.push(['My pending bids',bids],['Trade offers',offers]);
  liveRead('myBids').then(r=>{const g=bidGroups(r),n=g?.reduce((t,x)=>t+x.picks.length,0);bids.replaceChildren(!g?NONE:n?link(bidCount(g),'market/my-bids'):'None');});
  liveRead('myOffers',{}).then(r=>{const said=offersText(r);offers.replaceChildren(r?.data?.offers?.some(o=>o.incoming)?link(said,'market/trade-war-room'):said);});
 }
 rows.push(['Cap room · the limit for bids',room===null?h('span',{class:'muted'},NONE):h('span',{class:'num'},moneyExact(Math.max(0,room))+' ('+year+(cap?.projected?', provisional':'')+')')],
  ['Roster',facts.active===null?NONE:rosterText(facts.active,limit)+(open===null?'':open>0?' · '+plural(open,'open spot'):needsDrop(facts.active,limit)?' · any add needs a drop':'')],
  [mine?'My results':'Results',won===null?NONE:won.text?won.text+' ('+won.day+')':'No bids won this season']);
 const moves=facts.moves?.filter(x=>x.kind!=='blindBid'&&(x.franchiseId===id||x.partnerId===id)).slice(0,3).map(x=>seenBy(x,id))??null;
 return [kv(rows),h('p',{class:'muted cap'},'UPS has no separate blind-bid budget: a winning bid becomes the player’s '+year+' salary, so cap room is the limit.'+(mine?' Only your own bids are shown.':'')),
  h('div',{class:'hreader-links'},h('a',{class:'ubtn',href:'#/market'},'Market'),mine?h('a',{class:'ubtn',href:'#/market/my-bids'},'My bids'):null),
  h('section',{class:'hsub'},h('div',{class:'hsec-h'},h('h3',null,mine?'My other latest moves':'Other latest moves'),link('All moves','league/transactions')),
   moves===null?h('p',null,'Moves aren’t available.'):moves.length?h('ul',{class:'ulist'},moves.map(x=>h('li',null,h('span',null,h('b',null,moveTitle(x)),h('small',null,moveLine(snapshot,x))),h('span',{class:'muted cap'},dateLabel(x.at*1000))))):h('p',null,'No other moves this season.'))];
}

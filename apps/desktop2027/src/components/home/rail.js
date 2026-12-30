// The team rail on Home (R02 section 4, R02-2, R02-3; boards f02, f05): My team news, Coming up, My team and Market. Record and cap room are in the band at the top and aren't repeated here (approved Dec 29, 2026). Every number comes from the same place its own
// page uses. Bids and offers are the signed-in owner's alone; looking at another team, the rail shows only what the whole league can see.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {isAmount,moneyExact,moneyAbout,moneyCompact,record,plural,snapshotDateLabel,dateLabel,dateTimeLabel,position} from '../../format/index.js';
import {session,liveRead,connected} from '../kit/act.js';
import {nextRoomText,nextRoomAbout,roomBasis} from '../../data/cap_room.js';
import {rosterLimit,ofLimit,needsDrop} from '../../data/roster_limit.js';
import {officeTeam} from '../../data/cap_team.js';
import {bidGroups,bidCount} from '../market/bids.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName} from '../../data/player_index.js';
import {MFL_PAGES,leaguePlayerNews} from '../../data/league_links.js';
import {outside} from '../rules/help_more.js';
import {DepthNow} from './home_more.js';
import {todayOr} from '../../data/today.js';
import {returnOf} from '../../data/injury_list.js';
import {homeNow,PLAYING} from './phase.js';
import {nextBidRun} from '../../data/market_facts.js';
import {tagStatus,eligibleWords,allowedWords} from '../../data/tag_status.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const kv=rows=>h('dl',{class:'ukv'},rows.filter(Boolean).flatMap(([label,value])=>[h('dt',null,label),h('dd',null,value)]));
const NONE='Not available',own=id=>session().signedIn&&session().fid===id;

/** "$281,000 counted · $19,000 room". Next season: "$128,000 signed · $10,316 penalties · at most $161,684 room". */
export function capText(c){
 if(!c||!isAmount(c.room)||c.missing.length)return h('span',{class:'muted'},NONE);
 if(c.projected)return h('span',{class:'num'},isAmount(c.used)?moneyExact(c.used)+' signed · ':'',c.penalties?moneyExact(Math.abs(c.penalties))+(c.penalties<0?' credits · ':' penalties · '):'',nextRoomText(c),c.room<0?'':' room');
 return h('span',{class:'num'},isAmount(c.used)?moneyExact(c.used)+' counted · ':'',moneyExact(Math.abs(c.room)),c.room<0?' over':' room');
}
/** The figures in the band: [label, value, note]. A figure that isn't known is left out here; My team's exact figures say why. */
export function bandFigures(snapshot,facts){
 const r=facts.row,c=facts.cap,n=facts.capNext,known=x=>x&&isAmount(x.room)&&!x.missing.length;
 return [r?['Record',record(r.wins,r.losses,r.ties),facts.path?'seed '+facts.path.seed:null]:null,
  known(c)?['Cap room '+c.season,c.atMost?nextRoomAbout(c):moneyAbout(Math.abs(c.room))+(c.room<0?' over':''),roomBasis(0,null,c.atMost)]:null,known(n)?['Cap room '+n.season,nextRoomAbout(n),'projected, before rookies']:null].filter(Boolean);
}
/** Next season's tags for this team, from the one place that counts them; null when it can't say. */
export function tagsAhead(snapshot,id){try{const t=officeTeam(snapshot,id);return t?.rows?.length&&t.off.ahead?tagStatus(t):null;}catch{return null;}}
const ROUND=n=>n+(['th','st','nd','rd'][n%10>3||Math.floor(n/10)===1?0:n%10]);
/** Next draft's picks this team holds, by round: "2 × 1st, 3rd (rounds 1 to 5)", naming the rounds the list covers. null when the inventory isn't here. */
export function draftCapital(snapshot,id,year){
 const mine=snapshot.draft?.inventory?.filter(p=>p.year===year);if(!mine?.length)return null;
 const last=Math.max(...mine.map(p=>p.round)),rounds=new Map();for(const p of mine.filter(p=>p.holderFranchiseId===id))rounds.set(p.round,rounds.has(p.round)?rounds.get(p.round)+1:1);
 return ([...rounds].sort((a,b)=>a[0]-b[0]).map(([r,n])=>(n>1?n+' × ':'')+ROUND(r)).join(', ')||'No picks')+' (rounds 1 to '+last+')';
}
/** "29 of 30"; before the Free Agent Auction there is no roster limit (canon G4), and then no limit is shown. */
const rosterText=(n,l)=>l.applies===false?n+' · no limit until the Free Agent Auction':ofLimit(n,l);
export function Snapshot(snapshot,facts,id,phase){
 const off=!PLAYING.includes(phase.id),taxi=snapshot.rosters?snapshot.rosters.rows.filter(p=>p.franchiseId===id&&p.rosterStatus==='TAXI_SQUAD').length:null,tags=facts.expiring===null?null:tagsAhead(snapshot,id),year=snapshot.season+1;
 const fig=(label,value,note)=>h('li',null,h('span',null,label),value,h('small',null,note));
 return [h('ul',{class:'hfigs'},fig('Contracts ending',facts.expiring===null?h('b',{class:'is-none'},NONE):h('b',null,facts.expiring),'after '+snapshot.season),tags?fig('Can be tagged',h('b',null,tags.total),link('See tags','front-office/decisions-and-cap-plan/tags')):null),
  kv([['Active roster',facts.active===null?NONE:rosterText(facts.active,rosterLimit(snapshot))],['Taxi squad',taxi===null?NONE:plural(taxi,'player')],off?[year+' picks',draftCapital(snapshot,id,year)??NONE]:null]),
  h('details',{class:'h-more','data-more':'exact'},h('summary',null,'Exact cap figures'),h('div',{class:'h-more-b'},kv([['Cap '+snapshot.season,capText(facts.cap)],['Cap '+year,capText(facts.capNext)],tags?[year+' tags',eligibleWords(tags)+'. '+allowedWords(tags)]:null]))),
  h('p',null,link('Open Front Office','front-office'))];
}

/** Which listing comes first (Dec 29, 2026): players on the active roster, this week's listings before long absences, then the most points a game this season. Between equals, MFL's
 *  own words decide: close to coming back, out, doubtful, questionable. Every step is a fact, not a judgment. */
const ORDER=['IR-R','Out','Doubtful','Questionable','Suspended','IR-PUP','IR-NFI','IR'],SHORT={Questionable:'Q',Doubtful:'D',Out:'O',Suspended:'Susp',RETIRED:'Ret'};
const LONG=ORDER.indexOf('Suspended');
export const newsOrder=(a,b)=>{const at=x=>{const i=ORDER.indexOf(x.injury.status);return i<0?ORDER.length:i;},away=x=>x.rosterStatus&&x.rosterStatus!=='ROSTER'?1:0,long=x=>at(x)>LONG?1:0;
 return away(a)-away(b)||long(a)-long(b)||(b.ppg??-Infinity)-(a.ppg??-Infinity)||at(a)-at(b)||(playerName(a)<playerName(b)?-1:1);};
const tone=s=>s==='Questionable'?'warn':['Out','Doubtful','Suspended','RETIRED'].includes(s)||/^IR/.test(s)?'bad':'';
const where={ROSTER:'active roster',TAXI_SQUAD:'taxi squad',INJURED_RESERVE:'injured reserve'};
const nameButton=p=>h('button',{type:'button',class:'btnlink hplayer',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},playerName(p));
/** ", expected back Jan 10, 2027". MFL leaves an old date on its list; one that has already passed says nothing about when he returns, so it isn't shown. */
export function backText(injury,when){const r=returnOf(injury,when);return !r.date||r.passed?'':r.kind==='seasonEnd'?', through season end':', expected back '+r.date;}
/** About three facts on this team's own players. A listed starter is already under Alerts, so he isn't said twice (R02-2). */
/** depth: who is behind whom on NFL depth charts, a question for a week with games. */
export function TeamNews(snapshot,facts,id,{depth=true}={}){
 const starters=new Set((facts.hurtStarters??[]).map(p=>p.id)),list=facts.hurt?.filter(p=>!starters.has(p.id)).sort(newsOrder)??null,shown=list?.slice(0,3)??[],rest=list?.slice(3)??[];
 return [list===null?h('p',null,'The injury list isn’t available.'):shown.length?h('ul',{class:'hnews'},shown.map(p=>h('li',null,h('span',{class:'hchip is-'+tone(p.injury.status),title:p.injury.status},SHORT[p.injury.status]??p.injury.status,SHORT[p.injury.status]?h('span',{class:'sr-only'},' ('+p.injury.status+')'):null),
   h('div',null,h('p',null,h('b',null,nameButton(p)),' ',h('span',{class:'muted'},p.pos+' · '+(facts.mine?'your ':'')+(where[p.rosterStatus]??'roster')),' ',outside({href:leaguePlayerNews(p.id)},h('span',null,'News',h('span',{class:'sr-only'},' about '+playerName(p))))),h('p',{class:'muted cap'},'MFL injury list: '+p.injury.status+(p.injury.detail?' ('+p.injury.detail.toLowerCase()+')':'')+backText(p.injury,{season:snapshot.season,today:todayOr(snapshot.snapshotDate)})+' · '+snapshotDateLabel(snapshot.injuries.snapshotDate))))))
   :h('p',null,facts.hurt.length?'Only starters are on MFL’s injury list. They are under Alerts.':'Nobody on '+(facts.mine?'your':'this')+' roster is on MFL’s injury list.'),
  rest.length?h('p',{class:'muted cap'},'+'+rest.length+' more ('+rest.slice(0,3).map(playerName).join(', ')+(rest.length>3?' and '+(rest.length-3)+' others':'')+')'):null,
  depth?DepthNow(snapshot,id,{own:facts.mine}):null,h('p',{class:'muted cap'},outside(MFL_PAGES.news,'All player news on MFL'))];
}

/** This owner's processed blind bids from the newest day that had any: "Won Tucker Kraft TE $16K". */
export function bidResults(snapshot,id){
 const t=snapshot.transactions;if(!t)return null;const wins=t.rows.filter(r=>r.kind==='blindBid'&&r.franchiseId===id);if(!wins.length)return {day:null,text:null};
 const day=dateLabel(wins[0].at*1000),names=new Map(t.players.map(p=>['p'+p.playerId,[p.name,position(p.position)].filter(Boolean).join(' ')])),same=wins.filter(r=>dateLabel(r.at*1000)===day);
 return {day,text:'Won '+same.map(r=>(names.get(r.added[0])??'MFL player '+r.added[0].slice(1))+' '+moneyCompact(r.amount)).join(' · ')};
}
const slot=(text='Reading…')=>h('span',{class:'muted'},text);
/** The run that comes next, by the league calendar: its day, whether it is the season's last, and when bids and adds stop. What is open right now is only the league's own answer. */
function nextRun(snapshot){
 const c=nextBidRun(snapshot,homeNow(snapshot)/1000),when=at=>dateTimeLabel(at*1000),stop=c.sure&&c.run?(c.last?'The last run of '+snapshot.season+'. ':'')+'Bids and adds stop '+when(c.closes)+'.':'',note=text=>text?h('span',{class:'muted cap gd-block'},text):null;
 const usual=()=>c.run===null?[h('span',null,'None ahead'),note(c.why)]:[h('span',null,when(c.run)),note(c.sure?stop:'By the usual schedule.')];
 if(!connected()||!session().signedIn)return h('span',null,usual());
 const out=slot();liveRead('addsNow',{}).then(r=>{const at=r?.data?.nextRunAt,open={bbid:'Blind bids are open now.',fcfs:'First-come adds are open now.'}[r?.data?.window]??(r?.data?'Nothing is open now.':'');out.className='';out.replaceChildren(...(at?[h('span',null,when(at)),note([open,stop].filter(Boolean).join(' '))]:usual()).filter(Boolean));});return out;
}
/** Offers waiting for this owner's answer, from the owner's own read. An offer that couldn't be read is never counted as none. */
export function offersText(r){
 if(!Array.isArray(r?.data?.offers))return NONE;
 const n=r.data.offers.filter(o=>o.incoming).length,more=r.data.unread;
 return (n?plural(n,'offer')+' waiting for your answer':more?'':'None waiting')+(more?(n?', and ':'')+plural(more,'offer')+' couldn’t be read. Check MFL':'');
}
export function Market(snapshot,facts,id,phase){
 const mine=own(id),limit=rosterLimit(snapshot),won=bidResults(snapshot,id),year=snapshot.season+(PLAYING.includes(phase.id)?0:1),rows=[['Next blind-bid run',nextRun(snapshot)]];
 if(mine){const bids=slot();rows.push(['My pending bids',bids]);liveRead('myBids').then(r=>{const g=bidGroups(r),n=g?.reduce((t,x)=>t+x.picks.length,0);bids.replaceChildren(!g?NONE:n?link(bidCount(g),'market/my-bids'):'None');});}
 rows.push([mine?'My results':'Results',won===null?NONE:won.text?won.text+' ('+won.day+')':'No bids won this season']);
 return [kv(rows),facts.active!==null&&needsDrop(facts.active,limit)?h('p',null,(mine?'Your':'This')+' active roster is full, so any add needs a drop.'):null,h('p',{class:'muted cap'},'A winning bid becomes the player’s '+year+' salary, so cap room is the limit.'+(mine?' Only your own bids are shown.':'')),
  h('div',{class:'hreader-links'},h('a',{class:'ubtn',href:'#/market'},'Market'),mine?h('a',{class:'ubtn',href:'#/market/my-bids'},'My bids'):null)];
}

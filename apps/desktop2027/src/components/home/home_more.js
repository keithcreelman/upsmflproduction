// More of Home on league data: your starters with their points, the next league dates with the days left, where UPS Center wrote about your team,
// and whether a new issue leads the page (R02 §12.1). Facts only. A source this copy doesn't have leaves its part out or says so.
import {depthPlaces} from '../../live/player_reads.js';
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {plural,dateTimeLabel} from '../../format/index.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerIndex,playerName} from '../../data/player_index.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {bidsStop} from '../../data/market_facts.js';
import {daysAhead,dayName,OPENS,unsetDates} from '../../data/league_days.js';
import {searchIssues} from '../standings/center_front.js';
import {latestIssue} from '../standings/center_verified.js';
import {hasArticle,issueHref} from '../standings/center_reader.js';
import {bothSides,bracketGames,lineupsOf,isFinal,liveTeam,pointsOf,weekState} from '../league/season_model.js';
import {GAME_OVER,Unofficial} from '../league/result_label.js';
import {weekBegun,weekFor,whenRead} from './season_view.js';
import {lineupGap} from './home_league.js';
import {espnStory} from '../../data/league_links.js';
import {newsFor,timeWord,missingFrom} from '../../data/nfl_stories.js';
import {outside} from '../rules/help_more.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {todayOr,nowOr} from '../../data/today.js';
import {etParts} from '../../format/index.js';
import {connected,heldRead,liveRead} from '../kit/act.js';
import {halfUpText} from '../../data/half_up.js';
const DAY=86400000,days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/DAY);
export const daysLeft=n=>n===0?'Today':n===1?'Tomorrow':'In '+n+' days';
/** The next dates, soonest first, each with the days left counted from today (Eastern). An auction already under way says so. */
export function upcoming(calendar,count=4,more=[]){
 const today=todayOr(calendar.snapshotDate),{next}=daysAhead(calendar);
 const rows=[...next,...more.filter(r=>r.start>=today)].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
 return {rows:rows.slice(0,count).map(r=>({key:r.key,name:r.name??dayName(r),when:whenLabel(r),expected:r.basis==='rule',start:r.start,left:days(today,r.start),text:r.start<today?'Under way':daysLeft(days(today,r.start))})),unset:unsetDates(calendar,today).map(u=>u.season+' '+EVENT_NAMES[u.key])};
}
/** Dates nobody has set: the next two by name, the rest as a count that opens the Calendar. */
export const UNSET_SHOWN=2;
export function unsetLine(unset){
 const more=unset.length-UNSET_SHOWN;return unset.length?h('p',{class:'muted cap h-unset'},'No date set yet: '+unset.slice(0,UNSET_SHOWN).join(more>0?', ':' and '),more>0?[' ',h('a',{class:'ulink',href:'#/calendar'},'and '+more+' more',h('span',{class:'sr-only'},' in the Calendar'))]:null,'.'):null;
}
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** The day bids and adds stop for the season, from the same place Market says it. MFL's calendar rows don't carry it, so Home used to skip it. */
export function lastBidDay(season){
 const at=bidsStop(season);if(at===null)return [];const t=etParts(at*1000),two=n=>String(n).padStart(2,'0');
 return [{key:'bidsStop',name:'Last day for bids and adds',start:t.y+'-'+two(t.m)+'-'+two(t.day),end:null,time:two(t.h)+':'+t.min,basis:'recorded'}];
}
export function ComingUp(calendar,season=null){
 if(!calendar)return h('p',null,'The league calendar isn’t available.');
 const {rows,unset}=upcoming(calendar,4,season===null?[]:lastBidDay(season));
 return [rows.length?h('ul',{class:'ulist h-dates'},rows.map(r=>h('li',null,h('span',{class:'h-tile'+(r.left<=7?' is-soon':''),'aria-hidden':'true'},h('small',null,MONTHS[Number(r.start.slice(5,7))-1]),h('b',null,String(Number(r.start.slice(8,10))))),h('span',null,h('b',null,r.name),h('small',null,r.when+(r.expected?' · Expected by league rule':''))),h('span',{class:'h-left'+(r.left<=7?' is-soon':'')},r.text)))):h('p',null,calendar.rows.some(r=>r.start)?'Every date on the calendar has passed.':'No league date is set.'),
  unsetLine(unset)];
}
/** Has this week begun? Its first day has come, or somebody's game has kicked off. */
const begun=(snapshot,week,model)=>Number.isInteger(week)&&!isFinal(snapshot,week)&&(weekState(snapshot,week)==='on'||weekBegun(snapshot.season,week,todayOr(snapshot.snapshotDate))||Boolean(model?.teams.some(t=>t.started)));
/** Your starters: this week's once it has begun, with or without a score yet; before that, the newest finished week's. {week, live, rows:[{id, points, state}]};
 *  null points stay null, and rows is null when this week's lineup couldn't be read. A dated copy that never reads lineups gives the newest finished week and names the one it is missing. */
export function myStarters(snapshot,id,week,model=weekFor(snapshot,week)){
 const live=liveTeam(snapshot,week,id);
 if(live?.players?.length&&live.started)return {week,live:true,readAt:snapshot.liveWeek.readAt,rows:live.players.map(p=>({id:p.playerId,points:p.points,state:p.state}))};
 const on=begun(snapshot,week,model),ids=on?model?.team(id)?.starterIds??null:null;
 if(on&&(ids||snapshot.live)){const t=model?.team(id);return {week,live:true,readAt:snapshot.liveWeek?.week===week?snapshot.liveWeek.readAt:null,rows:ids?.map(x=>({id:x,points:t.lines.get(x)?.points??null,state:t.lines.get(x)?.state??null}))??null};}
 for(let w=week;w>0;w--){const l=lineupsOf(snapshot,w).find(l=>l.franchiseId===id);if(l&&isFinal(snapshot,w))return {week:w,live:false,missing:on?week:null,readAt:null,rows:l.players.filter(p=>p.status==='starter').map(p=>({id:p.playerId,points:p.points??null,state:'final'}))};}
 return null;
}
/** What MFL has as the team's score that week, from its own game. null when it had none on record. */
export function weekTotal(s,id,week){
 const slot=bothSides(s).flatMap(bracketGames).filter(g=>g.week===week&&g.recorded).flatMap(g=>g.slots).find(x=>x.franchiseId===id);
 return slot?.points??(s.matchups??[]).filter(g=>g.week===week&&[g.franchiseA,g.franchiseB].includes(id)).map(g=>pointsOf(g,id))[0]??null;
}
/** Your starters. This week's are an open list. A week that is over is one line that opens: its points and its best player (approved Dec 29, 2026). */
const STATE={playing:'Playing',over:'Clock at 0:00',final:GAME_OVER,bye:'Bye',noGame:'Bye',notStarted:'Not started'};
export function MyPlayers(snapshot,id,week,{own=true}={}){
 const index=playerIndex(snapshot);if(!index||!myStarters(snapshot,id,week))return null;
 const title=h('h2',{id:'home-players-h'}),host=h('div'),go=()=>h('a',{class:'ulink',href:'#/game-day/my-matchup'},'Lineup ',icon('arrow-right')),section=h('section',{class:'hsec',id:'home-starters','aria-labelledby':'home-players-h'});
 const draw=()=>{
  const mine=myStarters(snapshot,id,week),all=mine.rows??[],known=all.filter(p=>p.points!==null).sort((a,b)=>b.points-a.points),blank=all.filter(p=>p.points===null);
  const going=mine.live&&all.some(p=>p.points!==null||['playing','over','final'].includes(p.state));
  title.textContent=mine.live?(own?'My starters':'Starters')+(going?' so far':'')+' · Week '+mine.week:'Week '+mine.week+' lineup';
  // while the week is on, a starter with no score yet is still named; a finished week only counts the ones with none on record
  const unread=mine.live&&!known.length&&Boolean(liveTeam(snapshot,week,id)?.started);   // the team has a score and none of its players do: they weren't read
  const row=p=>{const who=index.byId.get(p.id);return h('li',null,h('button',{type:'button',class:'btnlink hplayer',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},who?playerName(who):'MFL player '+p.id),h('small',{class:'muted'},[who?.pos,mine.live?STATE[p.state]??null:null].filter(Boolean).join(' · ')),p.points===null?h('span',{class:'muted'},'–',h('span',{class:'sr-only'},unread?' not available':' no score yet')):h('b',{class:'num'},p.points.toFixed(1)));};
  host.replaceChildren(...(mine.missing?[h('p',{class:'muted cap'},'There is no Week '+mine.missing+' lineup, so this is Week '+mine.week+'.')]:[]),...(all.length?[h('ol',{class:'h-players'},(mine.live?[...known,...blank]:known).map(row))]:[h('p',null,mine.rows||lineupGap(snapshot,mine.week,id)?'No lineup set yet for Week '+mine.week+'.':(own?'Your':'This team’s')+' Week '+mine.week+' lineup couldn’t be read.')]),
   ...(blank.length?[h('p',{class:'muted cap'},unread?'Each player’s score isn’t available; the team’s is above.':plural(blank.length,'starter')+(mine.live?' with no score yet.':' with no score on record.'))]:[]));
  section.classList.toggle('is-past',!mine.live);
  if(mine.live)section.replaceChildren(h('div',{class:'hsec-h'},title,go()),host);
  else{const best=known[0]&&index.byId.get(known[0].id),sum=weekTotal(snapshot,id,mine.week),open=section.querySelector('details')?.open;
   section.replaceChildren(h('details',{class:'h-more',open:open||null,'data-more':'starters'},h('summary',null,title,' ',Unofficial(snapshot,mine.week),h('span',{class:'muted'},[sum===null?null:halfUpText(sum)+' points',best?'best '+playerName(best)+' '+known[0].points.toFixed(1):null].filter(Boolean).join(' · '))),h('div',{class:'h-more-b'},host,h('p',null,go()))));}
 };
 draw();whenRead(week,host,draw);
 return section;
}
/** Sections of the newest issue that name this team or one of its players: [{issue, section, names}]. */
export function mentions(snapshot,id,all){
 const issue=snapshot.center&&latestIssue(snapshot.center),index=playerIndex(snapshot);if(!issue||!index)return [];
 const names=[franchiseById(id)?.name,...index.players.filter(p=>p.franchiseId===id).map(playerName)].filter(n=>n&&n.length>3),found=new Map();
 for(const name of names)for(const hit of searchIssues([issue],name,all))if(hit.section){const f=found.get(hit.section)??{issue,section:hit.section,names:[]};f.names.push(name);found.set(hit.section,f);}
 return [...found.values()].sort((a,b)=>b.names.length-a.names.length);
}
/** What the lead rule asks (home_order.js). Issues carry a day, not an hour, so "under 48 hours" is the day it came out or the day after. NFL games run Thursday
 *  to Monday; on those days of an open week, or while any starter is playing, a game counts as on, so an issue can only lead when nothing is being played. */
export function leadFacts(snapshot,{week,open,now=nowOr(Date.parse(snapshot.snapshotDate+'T12:00:00-05:00'))}){
 const issue=snapshot.center&&latestIssue(snapshot.center),today=todayOr(snapshot.snapshotDate),at=etParts(new Date(now)),dow=new Date(Date.UTC(at.y,at.m-1,at.day)).getUTCDay();
 const next=snapshot.calendar?upcoming(snapshot.calendar).rows.find(r=>r.key!==OPENS)??null:null,on=open&&(![2,3].includes(dow)||snapshot.liveWeek?.week===week&&snapshot.liveWeek.teams.some(t=>t.playing>0));
 return issue&&days(issue.publishedOn,today)>=0?{issueAgeHours:days(issue.publishedOn,today)*24,featuredAgeDays:null,nextDueHours:next?Math.max(0,next.left-1)*24:null,liveWithinHours:on?0:null}:null;
}
// ---------- NFL news and depth charts ----------
// Built on the league server's own answers (GET /api/nfl-news and /api/nfl-depth?team=ALL, worker/src/nfl_research.js). The connected site reads the depth charts. News is held
// (news_switch.js), and a dated copy has neither, so without an answer the page says so. Players are matched by MFL id only: a story or a depth spot without one is never matched by name.
/** Stories tagged with one of these players, newest first: [{headline, published, href, players:[id]}]. null when there is no answer. */
export function storiesAbout(answer,ids){
 if(answer?.ok!==true||!Array.isArray(answer.items))return null;
 const mine=new Set(ids);
 return answer.items.map(i=>({headline:i.headline,published:i.published,href:espnStory(i.link),players:[...new Set((i.athletes??[]).map(a=>a.mfl).filter(x=>x&&mine.has(x)))]})).filter(i=>i.players.length&&i.headline).sort((a,b)=>a.published<b.published?1:a.published>b.published?-1:0);
}
export {depthPlaces};
/** The same list, with the depth charts asked for once on the connected site and put in place when they arrive. Home is drawn often: a read that just failed isn't asked for again on its own. */
const ASK_AGAIN_MS=5*60000;let failedAt=null;
export function DepthNow(snapshot,id,{own=true}={}){
 const justFailed=()=>failedAt!==null&&Date.now()-failedAt<ASK_AGAIN_MS;
 const seen=heldRead('nflDepthAll',{}),had=seen?.data??null,draw=o=>Stories(snapshot,id,{...o,own,retry:()=>ask(true)});let box=draw({depth:had,depthState:had?seen.state:!connected()?'off':justFailed()?'failed':'loading'});
 const swap=o=>{if(!box.isConnected)return;const again=box.contains(document.activeElement),next=draw(o);box.replaceWith(next);box=next;if(again)next.querySelector('#h-depth-again')?.focus();};
 // a read that fails says so, with a way to try again. It is never "not connected", and never nobody
 const ask=async force=>{if(force)swap({depthState:'loading'});let r=null;try{r=await liveRead('nflDepthAll',{},force?{force:true}:undefined);}catch{r=null;}failedAt=r?.data||r?.state==='signed_out'?null:Date.now();swap(r?.data?{depth:r.data,depthState:r.state}:{depthState:'failed'});};
 if(box&&!had&&connected()&&!justFailed())ask(false);
 return box;
}
/** One line that opens: a roster can have a dozen of these, and most don't change from day to day (Dec 29, 2026). */
const Behind=(names,time)=>names.length?h('details',{class:'h-more','data-more':'depth'},h('summary',null,'Behind others on the depth chart: '+plural(names.length,'player')),h('div',{class:'h-more-b'},h('p',{class:'cap'},names.join(', ')+'.',time))):h('p',{class:'cap'},'Nobody is behind others on the depth chart.',time);
const depthTime=(d,state)=>h('small',null,' ESPN, '+(d.at?'as of '+dateTimeLabel(d.at):'time not known')+(state==='stale'?'. They couldn’t be read again':'')+'.');
/** News about these players, one card for each piece of news; stories that only mention one of them wait behind a press. shared: newsFor(). */
const SHOWN=5,KIND={injury:'Injury',availability:'Availability',role:'Role',transaction:'Move',other:null};
export function NewsCards(shared,named,{own=true,missing=[]}={}){
 const card=c=>h('li',null,h('span',null,KIND[c.kind]?[h('span',{class:'hchip'},KIND[c.kind]),' ']:null,outside({href:c.href},c.headline),h('small',null,c.players.map(named).join(', ')+' · '+c.outlet+(c.source==='bluesky'?' on Bluesky':'')+' · '+timeWord(c)+' '+dateTimeLabel(Date.parse(c.at))+(c.more?' · '+plural(c.more,'more report'):'')))),list=xs=>h('ul',{class:'ulist'},xs.map(card));
 return [shared.about.length?list(shared.about.slice(0,SHOWN)):h('p',null,own?'No recent story is about one of your players.':'No recent story is about a player on this team.'),
  shared.about.length>SHOWN?h('details',{class:'h-more','data-more':'news'},h('summary',null,plural(shared.about.length-SHOWN,'more story','more stories')),h('div',{class:'h-more-b'},list(shared.about.slice(SHOWN)))):null,
  shared.mentioned.length?h('details',{class:'h-more','data-more':'mentions'},h('summary',null,'Only mentioned: '+plural(shared.mentioned.length,'story','stories')),h('div',{class:'h-more-b'},list(shared.mentioned))):null,
  missing.length?h('p',{class:'muted cap'},missing.join(' and ')+' couldn’t be read, so there may be more.'):null];
}
export function Stories(snapshot,id,{news=null,depth=null,depthState='off',retry=null,own=true}={}){
 const index=playerIndex(snapshot);if(!index)return null;
 const mine=index.players.filter(p=>p.franchiseId===id),ids=mine.map(p=>p.id),list=storiesAbout(news,ids),places=depthPlaces(depth,ids),named=x=>playerName(index.byId.get(x));
 const shared=newsFor(news,ids);
 return h('div',{class:'h-stories'},shared?NewsCards(shared,named,{own,missing:missingFrom(news)}):list===null?h('p',{class:'muted cap'},h('span',{class:'state not-verified'},'Not connected'),' News stories don’t reach this site yet.')
   :list.length?h('ul',{class:'ulist'},list.slice(0,5).map(s=>h('li',null,h('span',null,s.href?outside({href:s.href},s.headline):h('b',null,s.headline),h('small',null,s.players.map(named).join(', ')+' · ESPN')))))
   :h('p',null,own?'No recent story names one of your players.':'No recent story names a player on this team.'),
  places===null?depthState==='loading'?h('p',{class:'muted cap'},'Reading the depth charts…'):depthState==='failed'||depth?h('p',{class:'cap'},'Depth charts couldn’t be read. ',retry?h('button',{type:'button',class:'ubtn sm',id:'h-depth-again',on:{click:retry}},'Try again'):null)
    :h('p',{class:'muted cap'},h('span',{class:'state not-verified'},'Not connected'),' Depth charts don’t reach this site yet.')
   :places.size?Behind([...places].filter(([,p])=>p.place>1).map(([x,p])=>named(x)+' ('+p.slot+' '+p.place+')'),depthTime(depth,depthState)):h('p',{class:'muted cap'},own?'The depth charts list none of your players.':'The depth charts list nobody on this team.',depthTime(depth,depthState)));
}

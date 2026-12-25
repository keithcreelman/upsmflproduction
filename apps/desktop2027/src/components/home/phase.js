// What time of the league's year it is, for Home. Pure: the league's own dates and a clock go in, and one phase comes out. A date nobody has set starts
// nothing, and a time nobody has set is never made up: that day is then only a day.
import {AUCTION_RULES,nominationWindow,easternTime,HOURS} from '../../live_rooms/rules.js';
import {etDay} from '../../live/when.js';
import {snapshotDateLabel} from '../../format/index.js';
import {openWeek,isFinal,bothSides,bracketGames} from '../league/season_model.js';
import {nowOr} from '../../data/today.js';
import {SAVED_DATES} from '../../data/league_dates_2027.js';
import {withOpenings} from '../../data/league_days.js';
const DAY=24*HOURS,LAST_WEEK=17;   // the bracket finals' week (league_context_v1.md, season calendar)
/** Why the time of year isn't known, as one sentence without its full stop. */
export const unknownWhy=phase=>phase.ends?'The dates in this copy end '+snapshotDateLabel(phase.ends)+', so it can’t say what time of year this is':'The season is under way, but this copy can’t say which week is being played';
/** The times of year with a week to play. */
export const PLAYING=Object.freeze(['regular','playoffs','deadline']);
export const addDays=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
export const daysBetween=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/DAY);
/** How long Home keeps showing something. These are display choices, not league rules: the champion stays up two weeks after the last week begins plus the week
 *  itself, and an auction whose end isn't recorded stays up three days after the last nomination, since a player stays open for a day or more after a bid. */
export const SHOWN=Object.freeze({championDays:21,auctionTailDays:3,finalsWeekDays:7});
const LAST_NOMINATION=new Map(SAVED_DATES.events.filter(e=>e.event==='ups_faa_nom_deadline'&&e.date).map(e=>[Number(SAVED_DATES.season),e.date]));

/** The champion once the final is recorded: {season, winner:{franchiseId,points}, loser, hawktuah}. null until then. */
export function championOf(snapshot){
 const find=key=>bracketGames(bothSides(snapshot).find(b=>b.key===key)??null).find(g=>g.id==='final'&&g.status==='final')??null;
 const final=find('championship');if(!final)return null;
 const by=(g,r)=>g?.slots.find(s=>s.result===r)??null,winner=by(final,'W'),loser=by(final,'L');
 return winner&&loser?{season:snapshot.season,week:final.week,winner,loser,hawktuah:by(find('hawktuah'),'W')}:null;
}
const at=r=>r.time?easternTime(r.start,r.time):null;
/** An auction as the shared window rules take it. Without an opening hour there are no windows to count. */
export function auctionOf(row){
 const id=row.key==='expiredRookieAuction'?'era':'faa',opensAt=at(row),last=id==='faa'?LAST_NOMINATION.get(row.season)??null:null;
 return {id,row,opensAt,lastNominationDay:last,rules:AUCTION_RULES[id],
  through:row.end??addDays(id==='era'?etDay((opensAt??easternTime(row.start))+AUCTION_RULES.era.windows*AUCTION_RULES.era.window):last??addDays(row.start,10),SHOWN.auctionTailDays)};
}
/** The auction, with where its nominations stand now, when it is on. null before it opens and after it is over. */
export function auctionNow(row,now){
 const a=auctionOf(row),today=etDay(now);
 if(today<row.start||today>a.through)return null;
 return {...a,opened:a.opensAt===null?null:now>=a.opensAt,window:a.opensAt===null?null:nominationWindow(a,now)};
}
/**
 * phaseOf(snapshot, now) -> {id, now, today, week, row?, auction?, champion?, next}
 *  id: 'draft' | 'era' | 'faa' | 'deadline' | 'regular' | 'playoffs' | 'champion' | 'offseason' | 'preseason' | 'unknown' (today is past the calendar's last date, `ends`, or it is the season and no open week is known)
 *  An event on today's date comes before the season around it. next: the league date still to come.
 */
export function phaseOf(snapshot,now){
 const today=etDay(now),rows=(withOpenings(snapshot.calendar)?.rows??[]).filter(r=>r.start),of=(key,test=()=>true)=>rows.find(r=>r.key===key&&test(r))??null,season=snapshot.season;
 const next=[...rows].filter(r=>r.start>today||r.start===today&&(!r.time||at(r)>now)).sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)[0]??null,base={now,today,week:openWeek(snapshot),next};
 const draft=of('rookieDraft',r=>r.start===today);if(draft)return {...base,id:'draft',row:draft};
 for(const [key,id] of [['expiredRookieAuction','era'],['freeAgentAuction','faa']])for(const row of rows.filter(r=>r.key===key)){const auction=auctionNow(row,now);if(auction)return {...base,id,row,auction};}
 // past the calendar's last date nothing can be said about the time of year, and it is never guessed from an old season
 const last=rows.reduce((a,r)=>(r.end??r.start)>a?r.end??r.start:a,'');if(last&&last<today)return {...base,id:'unknown',ends:last};
 const finals=of('finals',r=>r.season===season),cut=of('contractDeadline',r=>r.season===season),champion=championOf(snapshot);
 const over=champion!==null||(finals!==null&&daysBetween(finals.start,today)>=SHOWN.finalsWeekDays)||rows.some(r=>r.season>season&&r.start<=today),before=cut!==null&&today<=cut.start&&!isFinal(snapshot,1);
 if(!over&&!before&&base.week!==null){
  const due=of('tradeDeadline',r=>r.start===today);
  if(due){const closes=at(due);return {...base,id:'deadline',row:due,closes,closed:closes===null?null:now>=closes};}
  return {...base,id:snapshot.postseason?'playoffs':'regular'};
 }
 // the calendar says a week is being played and this copy has none open: that is a gap in the copy, not the offseason
 if(!over&&!before&&cut!==null&&finals!==null&&!isFinal(snapshot,LAST_WEEK))return {...base,id:'unknown',ends:null};
 if(champion&&finals&&daysBetween(finals.start,today)<=SHOWN.championDays)return {...base,id:'champion',champion};
 // the year's own order: after the Free Agent Auction comes the preseason, which ends when Week 1 is being played
 const faa=rows.filter(r=>r.key==='freeAgentAuction'&&auctionOf(r).through<today).at(-1),nextCut=rows.find(r=>r.key==='contractDeadline'&&r.start>=today);
 if(faa&&nextCut&&nextCut.season===faa.season)return {...base,id:'preseason',row:nextCut};
 return {...base,id:'offseason',champion,unrecorded:!champion&&over};
}
/** The blind-bid runs of a season week: Thursday to Sunday at 9:00 AM Eastern (league rule A4). */
export const BID_RUNS='Thu–Sun, 9:00 AM ET';
/** Now, for Home: the clock on the connected site; a dated copy's own last reading, or its midday when only the day is known. */
export const homeNow=snapshot=>nowOr(Number.isFinite(snapshot.live?.teams)?snapshot.live.teams:Date.parse(snapshot.snapshotDate+'T17:00:00Z'));

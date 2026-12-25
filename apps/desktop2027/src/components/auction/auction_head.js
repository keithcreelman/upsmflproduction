// The top of every Auctions page, as approved (AV1): which auction and season, where it is, the switch between the two auctions, that auction's own rules
// as small badges, and the four sections. The commissioner's link is there only for a proven commissioner.
import {h} from '../../lib/dom.js';
import {sectionHref,sectionSlug,viewParts} from '../kit/kit.js';
import {isCommissioner} from '../commissioner/access.js';
import {AUCTION_RULES} from '../../live_rooms/rules.js';
import {moneyExact,weekdayDateLabel} from '../../format/index.js';
import {todayOr} from '../../data/today.js';
export const EVENTS=Object.freeze([{id:'faa',name:'Free Agent Auction',key:'freeAgentAuction'},{id:'era',name:'Expired Rookie Auction',key:'expiredRookieAuction'}]);
export const eventOf=id=>EVENTS.find(e=>e.id===id);
/** Each auction has its own address, so a bookmark or a shared link opens the same one: #/auctions/room/expired-rookie-auction. */
export const eventSlug=id=>sectionSlug(eventOf(id).name);
export const auctionHref=(section,id,...more)=>[sectionHref('auctions',section),eventSlug(id),...more].join('/');
/** The auction the address names, or null. A moment of the replay can follow it, in milliseconds, so a page can send someone back to exactly what they were watching. */
export const eventInAddress=hash=>EVENTS.find(e=>viewParts(hash).includes(eventSlug(e.id)))?.id??null;
export const momentInAddress=hash=>{const at=viewParts(hash).find(p=>/^\d{13}$/.test(p));return at?Number(at):null;};
export const TABS=Object.freeze(['Prepare','Room','Results','History']);
const row=(snapshot,event,season)=>snapshot.calendar?.rows.find(r=>r.season===season&&r.key===event.key)??null,weekday=d=>weekdayDateLabel(d).replace(/, \d{4}$/,'').replace(',',''),short=d=>weekday(d).replace(/^\w+ /,'');
/** How firm a date is, in one word. A date the league set isn't the same as one worked out from the rule. */
export const basisWord=r=>({set:'on the league calendar',rule:'calculated, not confirmed',recorded:'as it ran'})[r?.basis]??'not set';
/** Where an auction stands in one season: "Completed Aug 4", "Opens Sat Jul 31 · on the league calendar" or "date not set". */
export function eventState(snapshot,event,season){
 const r=row(snapshot,event,season),today=todayOr(snapshot.snapshotDate);
 if(!r?.start)return {text:'date not set',done:false};
 if(r.end&&r.end<today)return {text:'Completed '+short(r.end),done:true};
 return r.start>today?{text:'Opens '+weekday(r.start)+' · '+basisWord(r),done:false}:{text:'Opened '+short(r.start),done:false};
}
/** Each auction's own rules. Never one auction's rules on the other's page. */
export function ruleBadges(id){
 const r=AUCTION_RULES[id],hours=ms=>ms/3600000,open=moneyExact(r.opening),step=moneyExact(r.increment);
 return id==='faa'?[r.nominations+' nominations per ET day: minimum and maximum','Final nomination day: maximum waived',hours(r.clock)+'-hour bidding · '+step+' increments','Up to '+r.rosterMost+' players during · '+r.rosterLeast+' at close',moneyExact(r.capLimit)+' cap · '+moneyExact(r.capFloor)+' floor at some point','Missed-nomination fines apply']
  :['At most '+r.nominations+' nomination per '+hours(r.window)+'-hour window · optional','No nomination fines',open+' opening · '+step+' increments · '+hours(r.clock)+'-hour bidding','No cap ceiling, roster limit or reserve','Wins retained until the FA Auction closes'];
}
/** watching(ms): the commissioner's link opens the same auction at the same moment.
 *  tab: the section in view. event: 'faa' or 'era'. season: the one this page is about. choose(id) switches the auction. */
export function AuctionHead({snapshot,tab,event,season,choose}){
 const badge=h('span',{class:'ar-phase'}),now=eventOf(event),state=eventState(snapshot,now,season),subs=new Map();
 const say=(text,tone)=>{badge.textContent=text;badge.className='ar-phase is-'+tone;const sub=subs.get(event);if(sub&&tab==='Room')sub.textContent=text;};
 const seg=h('div',{class:'lr-top ar-seg',role:'group','aria-label':'Auction'},EVENTS.map(e=>{const sub=h('small',null,(season===snapshot.season?'':season+' · ')+eventState(snapshot,e,season).text.split(' · ')[0]);subs.set(e.id,sub);return h('button',{type:'button',class:'ubtn','data-fk':'lr-event:'+e.id,'aria-pressed':String(e.id===event),on:{click:()=>{if(e.id!==event)choose(e.id);}}},h('span',null,e.name),' ',sub);}));
 say(state.text,'off');
 const watched=ms=>[sectionHref('commissioner','Seasonal events'),eventSlug(event),...(ms?[ms]:[])].join('/'),commish=isCommissioner()?h('a',{class:'ubtn ar-commish',href:watched(null)},'Commissioner →'):null;
 const href={Results:auctionHref('My results',event)},nav=h('nav',{class:'fo-nav kit-tabs ar-tabs','aria-label':'Auction sections'},TABS.map(t=>h('a',{class:'ubtn',href:href[t]??auctionHref(t,event),'aria-current':t===tab?'page':null,'data-fk':'tab:'+sectionSlug(t)},t)),
  commish);
 return {node:h('header',{class:'ar-top'},h('div',{class:'ar-title'},h('h1',{id:'ups-h1',tabindex:'-1'},now.name+' '+season),badge,seg),h('ul',{class:'ar-rules','aria-label':'Rules of this auction',tabindex:'0'},ruleBadges(event).map(t=>h('li',null,t))),nav),say,watching(ms){if(commish)commish.href=watched(ms);}};
}

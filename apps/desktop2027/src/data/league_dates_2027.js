// League dates for 2027, saved from the league calendar's own public answer (/api/league-events, read December 24, 2026). The connected site asks again.
// `key` is this site's name for the same date. A date the calendar has no day for is left out here and shown as not set.
export const DATES_READ='2026-12-24';
export const SAVED_DATES=Object.freeze({ok:true,season:'2027',events:[
 {event:'ups_rookieextension_deadline',date:'2027-05-27',description:'Expiring rookie extensions close'},{event:'ups_tag_deadline',date:'2027-05-27',description:'Franchise tag deadline'},
 {event:'ups_rookie_draft',date:'2027-05-30',description:'Rookie draft'},{event:'ups_expired_rookie_auction_start',date:'2027-05-31',description:'Expired Rookie Auction nominations open Monday, May 31, 2027 at 6:00 AM ET (Memorial Day)'},
 {event:'ups_last_day_for_cuts',date:'2027-07-29',description:'Last day for cuts before the Free Agent Auction: closes Thursday, July 29, 2027 at 12:00 PM ET, 48 hours before it opens'},{event:'ups_fa_auction_start',date:'2027-07-31',description:'Free Agent Auction opens'},
 {event:'ups_faa_nom_deadline',date:'2027-08-10',description:'Last day to nominate'},{event:'ups_contract_deadline',date:'2027-09-05',description:'Final-year veteran extensions and multi-year auction contracts close'},
 {event:'preseason_mymdeadline',date:null,description:''},{event:'preseason_extensiondeadline',date:null,description:''}]});
/** [the league calendar's name, this site's key, words, a time the calendar's own words give] */
const NAMES=[['ups_tag_deadline','tagDeadline','Tags and rookie extensions close',null],['ups_rookie_draft','rookieDraft','Rookie Draft',null],['ups_expired_rookie_auction_start','expiredRookieAuction','Expired Rookie Auction nominations open',/\d{1,2}:\d\d [AP]M ET/],
 ['ups_last_day_for_cuts',null,'Last day for cuts before the Free Agent Auction',/\d{1,2}:\d\d [AP]M ET/],['ups_fa_auction_start','freeAgentAuction','Free Agent Auction opens',null],['ups_faa_nom_deadline',null,'Last day to nominate in the Free Agent Auction',null],
 ['ups_contract_deadline','contractDeadline','Contract deadline',null],['preseason_mymdeadline','mymDeadline','Preseason mid-year deals close',null],['preseason_extensiondeadline','extensionDeadline','Preseason extensions close',null],[null,'tradeDeadline','Trade deadline',null]];
const DAY=/^\d{4}-\d\d-\d\d$/;
/**
 * One row for every date the commissioner keeps. body: the league calendar's answer for that season. rows: this site's calendar.
 * site 'differs' when the site shows another day, 'behind' when it shows none yet.
 */
export function leagueDates(body,rows,season){
 const events=body?.ok===true&&String(body.season)===String(season)&&Array.isArray(body.events)?body.events:null;
 return NAMES.map(([event,key,name,at])=>{
  const e=event&&events?.find(x=>x.event===event),day=e&&DAY.test(e.date??'')?e.date:null,here=rows.find(r=>r.season===season&&r.key===key&&r.start)??null;
  return {id:event??key,key,name,day:day??here?.start??null,time:day&&at?at.exec(e.description??'')?.[0]??null:null,from:day?'league':here?'site':null,expected:!day&&here?.basis==='rule',site:!key||!day?null:!here?'behind':here.start===day?'same':'differs'};
 });
}

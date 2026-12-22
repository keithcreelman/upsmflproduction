// League dates from tracked records only. Every row says what it rests on:
//   recorded = MFL's own log of what happened; set = the date the league calendar and its sent reminders used;
//   rule = worked out from a league rule, not yet set by the commissioner; unset = no date exists, so none is shown.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {PINS} from './source_pins.mjs';
const refuse=why=>{throw Error('League calendar refused: '+why);};
export const CALENDAR_SOURCES=Object.freeze({events:'worker/migrations/0026_league_events.sql',correction:'worker/migrations/0126_league_events_2026_extension_deadline.sql',
 reminders:'site/rosters/contract_submissions/deadline_reminders_2026.json',rules:'docs/league_context_v1.md'});
export const CALENDAR_KEYS=Object.freeze(['tagDeadline','rookieDraft','expiredRookieAuction','freeAgentAuction','contractDeadline','mymDeadline','extensionDeadline','tradeDeadline','playoffs1','playoffs2','finals']);
const DAY=/^\d{4}-\d\d-\d\d$/;
const ET=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function easternParts(ms){const p=Object.fromEntries(ET.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
/** Memorial Day is the last Monday of May; the league rules count back from it. */
export function memorialDayMinus(year,days){const last=new Date(Date.UTC(year,4,31));return new Date(last.getTime()-(((last.getUTCDay()+6)%7)+days)*86400000).toISOString().slice(0,10);}
function plannedDates(sql,season){
 const out=new Map();
 for(const m of sql.matchAll(/^INSERT(?: OR REPLACE)? INTO league_events \([^)]*\) VALUES \('([a-z_]+)',\s*'(\d{4}-\d\d-\d\d)',\s*'(\d{4})'/gm))if(Number(m[3])===season){if(out.has(m[1]))refuse('repeated league event');out.set(m[1],m[2]);}
 return out;
}
export function reconcileCalendar(raw,pins=PINS){
 const {season}=pins,planned=plannedDates(raw.events,season);
 const fix=/^UPDATE league_events\s+SET date\s*=\s*'(\d{4}-\d\d-\d\d)'[\s\S]*?WHERE event\s*=\s*'preseason_extensiondeadline'\s+AND nfl_season = '(\d{4})'\s+AND date\s*=\s*'(\d{4}-\d\d-\d\d)';/m.exec(raw.correction);
 if(!fix||Number(fix[2])!==season||planned.get('preseason_extensiondeadline')!==fix[3])refuse('extension deadline correction');
 planned.set('preseason_extensiondeadline',fix[1]);
 const sent=key=>{
  const rows=raw.reminders.reminders.filter(r=>r.event_key===key&&r.season===season&&r.test_flag===0&&r.league_id==='74598');
  const all=new Set(rows.map(r=>r.deadline_date_et+' '+r.deadline_time_et));
  if(all.size!==1)refuse('sent reminders disagree or are missing for '+key);
  const [day,time]=[...all][0].split(' ');
  if(!DAY.test(day)||!/^\d\d:\d\d$/.test(time))refuse('reminder date');
  return {day,time};
 };
 const same=(a,b,why)=>{if(!a||a!==b)refuse(why);return a;};
 const tag=sent('rookie_extensions_and_tags'),contract=sent('contract_deadline'),trade=sent('trade_deadline');
 same(planned.get('ups_tag_deadline'),tag.day,'tag deadline');same(planned.get('ups_rookieextension_deadline'),tag.day,'rookie extension deadline');same(planned.get('ups_contract_deadline'),contract.day,'contract deadline');
 same(memorialDayMinus(season,4),tag.day,'tag deadline rule');
 const units=[raw.draftResults.draftResults.draftUnit].flat(),picked=units.flatMap(u=>u.draftPick).map(p=>Number(p.timestamp)).filter(Boolean);
 if(!picked.length)refuse('draft record');
 const draftDay=easternParts(Math.min(...picked)*1000).day;
 same(planned.get('ups_rookie_draft'),draftDay,'rookie draft');same(memorialDayMinus(season,1),draftDay,'rookie draft rule');
 // Auction dates come from MFL's log, because the planned ones were placeholders.
 const tx=raw.transactions.transactions.transaction,moves=tx.filter(t=>/^AUCTION_(INIT|BID|WON)$/.test(t.type)).map(t=>({at:Number(t.timestamp),won:t.type==='AUCTION_WON'})).sort((a,b)=>a.at-b.at);
 const runs=[];
 for(const m of moves){const last=runs.at(-1);if(last&&m.at-last.end<=5*86400){last.end=m.at;last.wins+=m.won;}else runs.push({start:m.at,end:m.at,wins:Number(m.won)});}
 const one=(test,why)=>{const hit=runs.filter(test);if(hit.length!==1)refuse(why);return {start:easternParts(hit[0].start*1000).day,end:easternParts(hit[0].end*1000).day};};
 const free=one(r=>r.wins>=100,'free agent auction record'),rookie=one(r=>r.wins<100&&Math.abs(r.start-Math.min(...picked))<=3*86400,'expired rookie auction record');
 const lastTrade=Math.max(...tx.filter(t=>t.type==='TRADE').map(t=>Number(t.timestamp))),end=easternParts(lastTrade*1000);
 if(end.day+' '+end.time>trade.day+' '+trade.time)refuse('a trade was recorded after the trade deadline');
 const week=n=>{const hit=[...raw.rules.matchAll(new RegExp('^\\| '+n+' \\| Thu \\| \\*\\*(\\d{4}-\\d\\d-\\d\\d)\\*\\*','gm'))].map(m=>m[1]);if(hit.length!==1||!hit[0].startsWith(String(season)))refuse('playoff week '+n);return hit[0];};
 const row=(year,key,basis,start=null,endDay=null,time=null)=>({season:year,key,basis,start,end:endDay,time});
 const next=season+1,rows=[
  row(season,'tagDeadline','set',tag.day,null,tag.time),row(season,'rookieDraft','recorded',draftDay),row(season,'expiredRookieAuction','recorded',rookie.start,rookie.end),
  row(season,'freeAgentAuction','recorded',free.start,free.end),row(season,'contractDeadline','set',contract.day,null,contract.time),
  row(season,'mymDeadline','set',planned.get('preseason_mymdeadline')??refuse('MYM deadline')),row(season,'extensionDeadline','set',planned.get('preseason_extensiondeadline')),
  row(season,'tradeDeadline','set',trade.day,null,trade.time),row(season,'playoffs1','set',week(15)),row(season,'playoffs2','set',week(16)),row(season,'finals','set',week(17)),
  row(next,'tagDeadline','rule',memorialDayMinus(next,4)),row(next,'rookieDraft','rule',memorialDayMinus(next,1)),
  ...['expiredRookieAuction','freeAgentAuction','contractDeadline','tradeDeadline'].map(k=>row(next,k,'unset'))];
 const dated=rows.filter(r=>r.start);
 if(dated.some((r,i)=>i&&r.start<dated[i-1].start)||dated.some(r=>r.end&&r.end<r.start))refuse('dates out of order');
 return {snapshotDate:pins.snapshotDate,rows};
}
export function readPinnedFile(cwd,pins,path,expected){
 const bytes=execFileSync('git',['show',pins.commit+':'+path],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
 if(!expected||createHash('sha256').update(bytes).digest('hex')!==expected)refuse('source digest mismatch');
 return bytes.toString('utf8');
}
export function readTrackedCalendar(cwd,pins=PINS){
 const text=k=>readPinnedFile(cwd,pins,CALENDAR_SOURCES[k],pins.league[k]),snap=k=>JSON.parse(readPinnedFile(cwd,pins,pins.folder+'/'+k+'.json',pins.digests[k]));
 return reconcileCalendar({events:text('events'),correction:text('correction'),rules:text('rules'),reminders:JSON.parse(text('reminders')),transactions:snap('transactions'),draftResults:snap('draftResults')},pins);
}

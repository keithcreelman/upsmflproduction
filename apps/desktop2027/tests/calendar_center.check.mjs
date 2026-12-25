// League calendar and published UPS Center list. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {reconcileCalendar,memorialDayMinus,easternParts} from '../scripts/lib/league_calendar_snapshot.mjs';
import {reconcileCenter} from '../scripts/lib/center_snapshot.mjs';
import {calendarGroups,nextLeagueDate,whenLabel} from '../src/components/standings/calendar_verified.js';
import {latestIssue,missingWeeks,issueTitle} from '../src/components/standings/center_verified.js';
import {weekdayDateLabel,easternTimeLabel} from '../src/format/index.js';
const at=s=>String(Date.parse(s)/1000);
function raw(){
 const planned={ups_rookieextension_deadline:'2026-05-21',ups_contract_deadline:'2026-09-06',preseason_mymdeadline:'2026-09-24',preseason_extensiondeadline:'2026-10-07',ups_tag_deadline:'2026-05-21',ups_rookie_draft:'2026-05-24'};
 const sent=(event_key,deadline_date_et,deadline_time_et)=>({season:2026,league_id:'74598',test_flag:0,event_key,deadline_date_et,deadline_time_et});
 const tx=(type,when)=>({type,timestamp:at(when)});
 return {next:{season:2027,readAt:'2026-12-24T20:50:00Z',dates:{ups_rookieextension_deadline:'2027-05-27',ups_tag_deadline:'2027-05-27',ups_rookie_draft:'2027-05-30',ups_expired_rookie_auction_start:'2027-05-31',ups_last_day_for_cuts:'2027-07-29',ups_fa_auction_start:'2027-07-31',ups_contract_deadline:'2027-09-05'},times:{ups_expired_rookie_auction_start:'06:00',ups_last_day_for_cuts:'12:00',ups_fa_auction_start:'12:00'}},
  events:Object.entries(planned).map(([k,d])=>`INSERT INTO league_events (event, date, nfl_season) VALUES ('${k}', '${d}', '2026');`).join('\n'),
  correction:"UPDATE league_events\n   SET date        = '2026-10-08',\n       source = 'x'\n WHERE event      = 'preseason_extensiondeadline'\n   AND nfl_season = '2026'\n   AND date       = '2026-10-07';",
  reminders:{reminders:[sent('rookie_extensions_and_tags','2026-05-21','23:59'),sent('contract_deadline','2026-09-06','23:59')]},
  rules:'| 15 | Thu | **2026-12-17** (x) |\n| 16 | Thu | **2026-12-24** (x) |\n| 17 | Thu | **2026-12-31** (x) |',
  draftResults:{draftResults:{draftUnit:{draftPick:[{timestamp:at('2026-05-24T22:41:00Z')},{timestamp:at('2026-05-25T13:44:00Z')}]}}},
  transactions:{transactions:{transaction:[tx('AUCTION_INIT','2026-05-25T16:00:00Z'),tx('AUCTION_WON','2026-05-29T16:00:00Z'),tx('AUCTION_INIT','2026-07-14T16:00:00Z'),tx('AUCTION_WON','2026-07-15T16:00:00Z'),
   tx('AUCTION_INIT','2026-07-25T16:00:00Z'),...Array.from({length:100},(_,i)=>tx('AUCTION_WON','2026-07-'+(26+i%5)+'T16:00:00Z')),tx('AUCTION_WON','2026-08-04T15:40:00Z'),tx('TRADE','2026-11-26T00:58:00Z')]}}};
}
test('calendar: recorded auctions, sent deadlines, rule dates and dates nobody has set stay distinct',()=>{
 const c=reconcileCalendar(raw(),P),find=(s,k)=>c.rows.find(r=>r.season===s&&r.key===k);
 assert.deepEqual(find(2026,'expiredRookieAuction'),{season:2026,key:'expiredRookieAuction',basis:'recorded',start:'2026-05-25',end:'2026-05-29',time:null});
 assert.deepEqual([find(2026,'freeAgentAuction').start,find(2026,'freeAgentAuction').end],['2026-07-25','2026-08-04']);
 assert.equal(find(2026,'extensionDeadline').start,'2026-10-08');assert.deepEqual([find(2026,'tradeDeadline').start,find(2026,'tradeDeadline').time],['2026-11-25','20:00'],'MFL’s own trade lock, with no reminder for it in the record');
 assert.deepEqual([find(2027,'tagDeadline').start,find(2027,'rookieDraft').start,find(2027,'rookieDraft').basis],['2027-05-27','2027-05-30','set']);
 assert.deepEqual(['expiredRookieAuction','cutDeadline','freeAgentAuction','contractDeadline'].map(k=>[find(2027,k).start,find(2027,k).time]),[['2027-05-31','06:00'],['2027-07-29','12:00'],['2027-07-31','12:00'],['2027-09-05',null]]);
 assert.deepEqual([find(2027,'tradeDeadline').basis,find(2027,'tradeDeadline').start],['unset',null]);assert.equal(find(2026,'cutDeadline'),undefined);
});
test('calendar refuses sources that disagree instead of choosing one',()=>{
 for(const mutate of [r=>r.reminders.reminders[1].deadline_date_et='2026-09-05',r=>r.reminders.reminders.push({...r.reminders.reminders[1],deadline_time_et:'12:00'}),r=>r.reminders.reminders.pop(),r=>r.correction='',
  r=>r.draftResults.draftResults.draftUnit.draftPick[0].timestamp=at('2026-05-23T22:00:00Z'),r=>r.transactions.transactions.transaction.push({type:'TRADE',timestamp:at('2026-11-26T01:01:00Z')}),
  r=>r.transactions.transactions.transaction.splice(0,2),r=>r.rules=r.rules.replace('2026-12-24','unknown'),r=>delete r.next,r=>r.next.season=2026,r=>r.next.dates.ups_expired_rookie_auction_start='2027-05-29',r=>r.next.dates.ups_last_day_for_cuts='2027-07-28',r=>r.next.times.ups_fa_auction_start='13:00',
  r=>r.next.dates.ups_tag_deadline='2027-05-26',r=>r.next.dates.ups_contract_deadline='2027-07-30']){const r=raw();mutate(r);assert.throws(()=>reconcileCalendar(r,P),/refused/);}
});
test('Memorial Day rule and Eastern dates',()=>{
 assert.equal(memorialDayMinus(2026,0),'2026-05-25');assert.equal(memorialDayMinus(2027,0),'2027-05-31');assert.equal(memorialDayMinus(2028,1),'2028-05-28');
 assert.deepEqual(easternParts(Date.parse('2026-11-26T00:58:00Z')),{day:'2026-11-25',time:'19:58'});
 assert.equal(weekdayDateLabel('2026-12-24'),'Thu, Dec 24, 2026');assert.equal(weekdayDateLabel(null),'Not available');
 assert.deepEqual(['20:00','23:59','00:05','12:00','24:00'].map(easternTimeLabel),['8:00 PM ET','11:59 PM ET','12:05 AM ET','12:00 PM ET','Not available']);
});
test('calendar view: grouped against the snapshot date; an event that day is still coming up',()=>{
 const c=reconcileCalendar(raw(),P),g=calendarGroups(c);
 assert.deepEqual(g.next.map(r=>r.key),['playoffs2','finals','tagDeadline','rookieDraft','expiredRookieAuction','cutDeadline','freeAgentAuction','contractDeadline']);assert.deepEqual(g.unset.map(r=>r.key),['tradeDeadline']);assert.equal(g.past[0].key,'playoffs1');
 assert.equal(calendarGroups({...c,snapshotDate:'2026-12-24'}).next[0].key,'playoffs2');
 assert.match(nextLeagueDate(c),/5th-place games · Week 16.*Thu, Dec 24, 2026$/);assert.equal(nextLeagueDate(undefined),null);assert.equal(whenLabel(g.unset[0]),'Not set');
});
const base={status:'live',season:2026,publishedAt:'2026-10-01T15:00:00Z',updatedAt:'2026-10-01T15:00:00Z',readMinutes:20,sections:[{title:'The Big Story'}],dek:'Sample Owner wins'};
const index=()=>({schema:1,articles:[
 {...base,id:'2026-wk01-ups-center',week:1,title:'UPS Center: Week 1'},{...base,id:'2026-wk03-ups-center',week:3,title:'UPS Center: Week 3 · Week 4 Playoff Preview',updatedAt:'2026-10-09T15:00:00Z',sections:[{title:'Boomer&rsquo;s Rundown'},{title:'The Sample Owner Slide'}]},
 {...base,id:'2026-wk04-draft',week:4,title:'Sample Owner beats everybody',status:'draft'},{...base,id:'2026-season-forecast',title:'Sample Owner asked'},
 ...Array.from({length:12},(_,i)=>({...base,id:'2026-team-'+String(i+1).padStart(4,'0'),title:'Sample Owner spent'}))]});
test('UPS Center: published issues only, and no headline, summary or unreviewed section title is carried',()=>{
 const c=reconcileCenter(index(),P);
 assert.equal(c.issues.length,15);assert.equal(latestIssue(c).week,3);assert.deepEqual(missingWeeks(c),[2]);assert.equal(issueTitle(c.issues[0]),'Week 3 · Week 4 Playoff Preview');
 assert.deepEqual([c.issues[0].sections,c.issues[0].sectionsWithheld,c.issues[0].updatedOn,c.issues[1].updatedOn],[['Boomer’s Rundown'],1,'2026-10-09',null]);
 assert.ok(!JSON.stringify(c).includes('Sample Owner'));
 for(const mutate of [r=>r.articles[0].title='Sample Owner beats everybody',r=>r.articles[0].week=2,r=>r.articles[0].id='2026-special',r=>r.articles[0].status='review',r=>r.articles.pop(),r=>r.articles[0].publishedAt='soon',
  r=>r.articles[0].updatedAt='2026-12-25T15:00:00Z',r=>r.articles[1].id=r.articles[0].id]){const r=index();mutate(r);assert.throws(()=>reconcileCenter(r,P),/refused/);}
});
test('UPS Center before the first issue: no latest issue and no missing weeks',()=>{
 assert.equal(latestIssue({issues:[]}),null);assert.equal(latestIssue(null),null);assert.deepEqual(missingWeeks({issues:[]}),[]);
});

// The published UPS Center issue list. Owner names never enter an upload package, and issue text, summaries and most preview headlines
// use them, so only the issue's number, dates, reading time and reviewed section titles are carried. Nothing is rewritten.
import {PINS} from './source_pins.mjs';
import {easternParts,readPinnedFile} from './league_calendar_snapshot.mjs';
const refuse=why=>{throw Error('UPS Center snapshot refused: '+why);};
export const CENTER_SOURCE='site/wire/index.json';
// Reviewed section titles that name no owner. A title not on this list is counted as withheld, never shown.
const SECTIONS=new Set(['Four Champions. One Crown.','The first round','Legacy on the Line','The semifinals','Paths to the crown','The race for 1.01','Before kickoff','Who’s hot, who’s fading','Elias alert','Championship bracket','Hawk Tuah bracket','Picks and payouts','Boomer’s Three-Minute Rundown','Boomer’s Rundown','The QB bet','Hall of Shame watch',
 'The Big Story','The Hawk Tuah Bowl','Division Week','The Plays That Made the Week','The Season So Far','Elias','Hammer vs. Real Deal','The Playoff Race','Playoff Picture','Elias: Half a Point','Heat Check',
 'Who Actually Won the Week','Who Is Winning Weeks?','Player and Team Stories','Player Stories','The Survival Line','Elias changes','The Middle Gets Squeezed','Above and below expectations','Opening desk','Division desk','Plays of the Week',
 'League landscape','Landscape','Coffee Shop Talk','The open','Plays of the interdivisional week','Plays of the division','Bust & bargain','The Board','April: What Twelve Teams Had','The Draft and the Tags','The Two Auctions','Since the Auction',
 'The Divisions, Strongest to Weakest','Appendix: How the Forecast Is Calculated','Early Preseason','Pre-Auction','The Auction and Preseason Contracts','History and the Division']);
// a weekly issue may carry its own headline after its number; only the number is kept
const WEEKLY=/^Week \d{1,2}(?: in Brief| preview)?$/;
const plain=v=>String(v).replaceAll('&rsquo;','’').replaceAll('&amp;','&').replaceAll("'",'’');
export const allowedSection=t=>SECTIONS.has(t)||WEEKLY.test(t);
export function reconcileCenter(raw,pins=PINS){
 const {season,snapshotDate}=pins,seen=new Set(),issues=[];
 if(raw.schema!==1||!Array.isArray(raw.articles))refuse('index shape');
 for(const a of raw.articles){
  if(!['live','draft'].includes(a.status))refuse('unknown publication state');
  if(a.status!=='live'||a.season!==season)continue;
  const weekly=/^\d{4}-wk(\d\d)-ups-center$/.exec(a.id),team=/^\d{4}-team-(00(?:0[1-9]|1[0-2]))$/.exec(a.id),forecast=a.id===season+'-season-forecast';
  if(!a.id.startsWith(season+'-')||seen.has(a.id)||!(weekly||team||forecast))refuse('unrecognized published issue');
  seen.add(a.id);
  const week=weekly?Number(weekly[1]):null,preview=weekly?/^UPS Center: Week (\d+)(?: · (?:Week (\d+) Playoff Preview|[^·]{1,80}))?$/.exec(plain(a.title)):null;
  if(weekly&&(!preview||Number(preview[1])!==week||a.week!==week))refuse('weekly issue number');
  const published=Date.parse(a.publishedAt),updated=Date.parse(a.updatedAt);
  if(!Number.isFinite(published)||!Number.isFinite(updated)||updated<published)refuse('publication date');
  const publishedOn=easternParts(published).day,updatedOn=easternParts(updated).day;
  if(updatedOn>snapshotDate)refuse('issue is newer than the snapshot');
  if(!Number.isInteger(a.readMinutes)||a.readMinutes<1||!Array.isArray(a.sections)||!a.sections.length)refuse('issue details');
  const titles=a.sections.map(s=>plain(s.title)),sections=titles.filter(allowedSection);
  issues.push({id:a.id,kind:weekly?'weekly':team?'team':'forecast',week,playoffPreviewWeek:preview?.[2]?Number(preview[2]):null,franchiseId:team?team[1]:null,publishedOn,updatedOn:updatedOn===publishedOn?null:updatedOn,readMinutes:a.readMinutes,sections,sectionsWithheld:titles.length-sections.length});
 }
 const weeks=issues.filter(i=>i.kind==='weekly').sort((a,b)=>b.week-a.week);
 if(!weeks.length||issues.filter(i=>i.kind==='forecast').length!==1||issues.filter(i=>i.kind==='team').length!==12)refuse('issue coverage');
 return {snapshotDate,issues:[...weeks,...issues.filter(i=>i.kind==='forecast'),...issues.filter(i=>i.kind==='team').sort((a,b)=>a.id<b.id?-1:1)]};
}
export function readTrackedCenter(cwd,pins=PINS){return reconcileCenter(JSON.parse(readPinnedFile(cwd,pins,CENTER_SOURCE,pins.league.center)),pins);}

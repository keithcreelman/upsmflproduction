// The header's own panels and the end of a page's title line, on made-up league data: no git, no files, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {monthAhead,CalendarPanel,SPAN,WEEK} from '../src/components/header/calendar_panel.js';
import {movedDates} from '../src/data/live_calendar.js';
import {findAll,privateWork} from '../src/components/header/site_search.js';
import {AccountMenu} from '../src/components/header/account_menu.js';
import {rulesFor,toolsFor} from '../src/components/header/page_aux.js';
import {OLD_NAMES,formerName,FORMERLY_THROUGH} from '../src/data/old_names.js';
import {LEAGUE_LINKS} from '../src/data/league_links.js';
import {playerIndex} from '../src/data/player_index.js';
import {planBook} from '../src/data/plans.js';
import {store} from '../src/core/store.js';
import {franchiseById} from '../src/data/sim_franchises.js';
import {setWhose,ownPlace,personal} from '../src/core/whose.js';
import {savedViewList,nameTrouble,changeView} from '../src/data/saved_views.js';
import {sanitizePrefs,DEFAULT_PREFS} from '../src/core/prefs.js';
import {largerSizes} from '../scripts/lib/larger_text_css.mjs';
import {tokenMaps} from './lib/files.mjs';
import {onPage,read} from './lib/planner_page.mjs';
const ME='0008',OTHER='0003';
const row=(season,key,start,time=null,basis='set')=>({season,key,basis:start?basis:'unset',start,end:null,time});
const calendar=(snapshotDate,rows,more={})=>({snapshotDate,rows,...more});
const league=(day,rows,more)=>({season:2026,throughWeek:15,snapshotDate:day,rows:[],matchups:[],calendar:calendar(day,rows,more)});
const MAY=[row(2027,'tagDeadline','2027-05-27'),row(2027,'rookieDraft','2027-05-30'),row(2027,'expiredRookieAuction','2027-05-31','06:00'),row(2027,'cutDeadline','2027-07-29','12:00'),row(2027,'tradeDeadline',null)];
const text=node=>read([node]).replace(/\s+/g,' ');

test('Calendar panel: this week, then the rest of 30 days, then dates nobody has set',()=>{
 const v=monthAhead(league('2027-05-22',MAY),{id:ME});
 assert.deepEqual(v.week.map(r=>r.left),[5]);assert.ok(v.week.every(r=>r.left<WEEK)&&v.soon.every(r=>r.left>=WEEK&&r.left<=SPAN));assert.equal(v.soon.length,2);
 assert.match(v.after.text,/Jul 29, 2027/);assert.ok(v.unset.includes('2027 Trade deadline'));assert.ok(!v.unset.some(n=>/Rookie Draft/.test(n)));
});
test('Calendar panel: League shows the events alone; Mine says what each is for the owner; nobody signed in gets no Mine',()=>{
 const s=league('2027-05-22',MAY),mine=monthAhead(s,{id:ME,mine:true}),all=monthAhead(s,{id:ME,mine:false});
 assert.match(mine.week[0].text,/Optional/);assert.ok(mine.week[0].link);assert.doesNotMatch(all.week[0].text,/Optional|Required/);assert.equal(all.week[0].link,null);
 onPage(()=>{const out=CalendarPanel(s,{id:null});assert.match(text(out),/Sign in to see what each date means/);assert.doesNotMatch(text(out),/Optional|Required/);
  assert.match(text(CalendarPanel(s,{id:ME})),/Not set yet.*Not configured/);assert.match(text(CalendarPanel(null,{id:ME})),/isn’t available/);});
});
test('Calendar panel: a date worked out from a league rule is Provisional, never Official',()=>{
 const v=monthAhead(league('2027-05-22',[row(2027,'tagDeadline','2027-05-27',null,'rule')]),{id:ME});assert.equal(v.week[0].state,'provisional');assert.match(v.week[0].text,/has not confirmed/);
});
test('Recently changed: only a date that was set and is now different; a copy that kept no record says so',()=>{
 const was=calendar('2026-12-20',MAY),now=calendar('2027-01-20',[row(2027,'tagDeadline','2027-05-26'),row(2027,'rookieDraft','2027-05-30'),row(2027,'tradeDeadline','2027-11-24','20:00')]);
 const moved=movedDates(was.rows,now.rows);assert.deepEqual(moved.map(m=>[m.key,m.was,m.start]),[['tagDeadline','2027-05-27','2027-05-26']],'a first date for an unset one is not a change');
 onPage(()=>{assert.match(text(CalendarPanel(league('2027-05-22',MAY),{id:ME})),/changes to dates aren’t recorded/);
  const told=text(CalendarPanel(league('2027-05-22',MAY,{moved,movedSince:'2026-12-20'}),{id:ME}));assert.match(told,/Was .*May 27.*now .*May 26/);assert.match(told,/Changed/);});
});
const people={season:2026,throughWeek:14,snapshotDate:'2026-12-20',rosters:{rows:[{playerId:'1',franchiseId:ME,rosterStatus:'ROSTER',name:'Sample Lambert',position:'WR',nflTeam:'DAL'},{playerId:'2',franchiseId:OTHER,rosterStatus:'ROSTER',name:'Second Player',position:'RB',nflTeam:'BUF'}]},
 playerScores:{throughWeek:14,rows:[]},contracts:{snapshotDate:'2026-12-20',rows:[]}};
const PAGES=[{label:'Auctions',href:'#/auctions'},{label:'Market',href:'#/market'},{label:'Hawks · Franchise',name:'Hawks',href:'#/league/franchises'}];
const find=(q,me=ME)=>Object.fromEntries(findAll(q,{snapshot:people,index:playerIndex(people),pages:PAGES,me}).map(g=>[g.key,g.rows]));
test('Search: private work is found by its own owner and by nobody else, not even as a count',()=>{
 let who=ME;setWhose(()=>who);
 try{
  const book=planBook(store,ME,people.season+1);book.rename('Tag Lambert');
  assert.deepEqual(find('lambert').private.map(x=>x.title),['Cap plan “Tag Lambert”']);assert.equal(find('lambert').players.length,1);
  who=OTHER;for(const me of [OTHER,ME,''])assert.deepEqual(find('lambert',me).private,[],'another owner, whatever team is on screen');
  who='';for(const me of [ME,''])assert.deepEqual(find('lambert',me).private,[],'signed out');assert.deepEqual(privateWork('',people.season),[]);
 }finally{setWhose(null);}
});
test('Search: an old name finds its new home first, and the start of a name beats the middle',()=>{
 const groups=findAll('auction hub',{snapshot:people,index:playerIndex(people),pages:PAGES,me:ME});assert.equal(groups[0].key,'old');assert.equal(groups[0].rows[0].href,'#/auctions');
 assert.equal(find('add/drop').old[0].old,'Add/Drop Players');assert.equal(find('hawks').franchises[0].name,'Hawks');assert.deepEqual(find('zzzz').players,[]);
});
test('Every old name leads to an area of this site, and "Formerly" lasts one season',()=>{
 const AREAS=['home','front-office','game-day','players','market','rookie-draft','auctions','statistics','league','rules-help','settings'];for(const o of OLD_NAMES)assert.ok(AREAS.includes(o.href.split('/')[1]),o.old+' → '+o.href);
 assert.equal(formerName('#/auctions',2027),'Auction Hub');assert.equal(formerName('#/front-office',2027,'roster-and-contracts'),'Roster Workbench');assert.equal(formerName('#/front-office/cap-plan',2027),null);
 assert.equal(formerName('#/auctions',FORMERLY_THROUGH+1),null);assert.equal(formerName('#/market',2026),null);
});
test('Account menu: commissioner rows only for a commissioner, no claim that anything is recorded, and outside links say so',()=>{
 const on=new Proxy({},{get:()=>()=>{}}),menu=(more)=>onPage(()=>{document.documentElement={classList:{contains:c=>c==='ups-theme-dark'},dataset:{}};return text(AccountMenu({franchise:franchiseById(ME),on,...more}));});
 const owner=menu({}),boss=menu({commissioner:true}),out=menu({signedIn:false});
 assert.doesNotMatch(owner,/[Cc]ommissioner/);assert.match(boss,/Owner · commissioner.*Commissioner workspace.*Verified/);assert.match(boss,/Visits aren’t recorded yet/);assert.doesNotMatch(boss,/every (action|visit)|is recorded/i);
 assert.match(owner,/Sign out/);assert.doesNotMatch(out,/Sign out/);assert.match(out,/Not signed in/);assert.match(owner,/Classic MFL.*asks for Lite Mode.*haven’t checked that it turns on.*Current UPS site/);assert.match(menu({viewing:true}),/Back to my team/);
 for(const k of ['site','discord','classic'])assert.match(LEAGUE_LINKS[k].href,/^https:/);
});
test('Page line: rules that exist, and commissioner tools only where there are some',()=>{
 assert.deepEqual(rulesFor('#/game-day/lineup').map(t=>t.id),['lineups']);assert.ok(rulesFor('#/auctions/room').length);assert.deepEqual(rulesFor('#/home'),[]);assert.deepEqual(rulesFor('#/marketing'),[]);
 assert.equal(toolsFor('#/auctions/room'),'Seasonal events');assert.equal(toolsFor('#/home'),null);
});
test('Saved views: one list from both pages, each person’s own; a new name keeps its place and the table using it follows',()=>{
 let who=ME;setWhose(()=>who);
 try{
  const p=ownPlace(store),taste=personal(store);p.store.set(p.key('statsViews.'+ME),[{name:'One'},{name:'Two'},null]);taste.set('office.sets.roster',{Mine:['end'],Other:['cut']});taste.set('office.set.roster','Mine');
  assert.deepEqual(savedViewList(ME).map(v=>[v.from,v.name]),[['statistics','One'],['statistics','Two'],['roster','Mine'],['roster','Other']]);const [one,,mine]=savedViewList(ME);
  assert.match(nameTrouble(ME,one,' Two '),/already/);assert.match(nameTrouble(ME,one,'  '),/Type a name/);assert.match(nameTrouble(ME,mine,'Usual',['Usual']),/already/);assert.equal(nameTrouble(ME,one,'Mine'),'','the other page’s names don’t clash');
  changeView(ME,one,' First ');changeView(ME,mine,'Ending');assert.deepEqual(savedViewList(ME).map(v=>v.name),['First','Two','Ending','Other']);assert.equal(taste.get('office.set.roster'),'Ending');
  changeView(ME,{from:'roster',name:'Ending'},null);assert.equal(taste.get('office.set.roster'),'Usual');who=OTHER;assert.deepEqual(savedViewList(OTHER),[]);who='';assert.deepEqual(savedViewList(ME),[]);
 }finally{setWhose(null);}
});
test('Larger text: standard until it is chosen, and it raises every size words are read in',async()=>{
 assert.equal(DEFAULT_PREFS.text,'standard');assert.equal(sanitizePrefs({text:'huge'}).text,'standard');assert.equal(sanitizePrefs({text:'larger'}).text,'larger');
 const {css}=await tokenMaps(),up=new Map(largerSizes(css)),was=n=>Number(new RegExp(n+':\\s*([0-9.]+)px').exec(css)[1]);
 for(const n of ['--ups-size-micro','--ups-size-caption','--ups-size-small','--ups-size-body','--ups-size-lede','--ups-size-dek','--ups-header-nav-text','--ups-header-utility-text'])assert.ok(up.get(n)>was(n),n);
 assert.ok(!up.has('--ups-header-height'));for(const [n,v] of up)assert.ok(v>was(n)&&v<=was(n)*1.2,n);
});

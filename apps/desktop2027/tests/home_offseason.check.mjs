// Home's three refinements and its two offseason Homes (approved December 29, 2026): the counts and money are the Cap Plan's own for every team, a matchup that can still
// change says so before the teams, and a story shows its own art or none.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {league as playoffs} from './lib/playoffs_league.mjs';
import {onPage,read,drawn} from './lib/planner_page.mjs';
import {homeFacts} from '../src/components/home/home_league.js';
import {phaseOf} from '../src/components/home/phase.js';
import {OffseasonHome,EarlyOffseason,DraftAuctionPrep,stageOf,offDesk,countOf} from '../src/components/home/offseason_view.js';
import {strengthOf} from '../src/components/front_office/next_season_view.js';
import {stripOf} from '../src/components/home/season_view.js';
import {MyGame} from '../src/components/home/my_game.js';
import {matchupOpen} from '../src/components/league/result_label.js';
import {officeTeam} from '../src/data/cap_team.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {spendOf,whyAtMost} from '../src/components/front_office/plan_money.js';
import {depthOf} from '../src/components/front_office/next_season_view.js';
import {spotsNextSeason} from '../src/live_rooms/coming_up.js';
import {draftPlan} from '../src/components/draft/order_model.js';
import {pictureOf,teamsPictured,ART_MOST} from '../src/data/center_words.js';
import {StoryArt} from '../src/components/home/front_issue.js';
const S=readPinnedProjection(APP),IDS=[...new Set(S.rosters.rows.map(r=>r.franchiseId))].sort(),ms=Date.parse;
const row=(season,key,start,time=null,end=null)=>({season,key,basis:'recorded',start,end,time});
const DATES=[row(2026,'contractDeadline','2026-09-06'),row(2026,'finals','2026-12-31'),row(2027,'tagDeadline','2027-05-27'),row(2027,'rookieDraft','2027-05-30'),row(2027,'expiredRookieAuction','2027-05-31','06:00'),row(2027,'cutDeadline','2027-07-29','12:00'),row(2027,'freeAgentAuction','2027-07-31','12:00'),row(2027,'contractDeadline','2027-09-05')];
const L={...S,calendar:{...S.calendar,rows:DATES}},EARLY=phaseOf(L,ms('2027-02-10T17:00:00Z')),PREP=phaseOf(L,ms('2027-05-28T17:00:00Z')),has=c=>e=>String(e.className??e.attrs?.class??'').split(' ').includes(c);

test('the tag deadline divides the offseason, and a date nobody has set starts nothing',()=>onPage(()=>{
 assert.deepEqual(['2027-02-10','2027-05-27','2027-05-28','2027-07-20'].map(d=>stageOf(L,d)),['early','early','prep','prep']);
 assert.equal(stageOf({...L,calendar:{...L.calendar,rows:DATES.map(r=>r.key==='tagDeadline'?{...r,start:null}:r)}},'2027-07-20'),'early');
 assert.equal(stripOf(L,{...EARLY,stage:'early'}).title,'2027 offseason · Contracts and cuts');assert.equal(stripOf(L,{...PREP,stage:'prep'}).title,'2027 offseason · Draft and auctions');
 assert.equal(stripOf(L,EARLY).title,'Offseason','without a stage the strip says what it always said');
}));
test('for every team the count to 27 adds up, kind by kind, to the Cap Plan’s own',()=>onPage(()=>{
 for(const id of IDS){
  const d=offDesk(L,id),c=countOf(d),x=openDesk(L,officeTeam(L,id)).none;
  assert.equal(c.active+c.ir,x.lim[1].players,id+': active and injured reserve are the planner’s signed players');assert.equal(c.taxi,x.lim[1].taxi,id+': taxi apart');
  assert.equal(c.active+c.ir+c.rookies,c.have,id+': with the first-round rookies');assert.equal(c.need,Math.max(0,27-c.have),id);assert.equal(c.have,x.n,id);assert.equal(c.need,x.need,id);
  assert.equal(c.rookies+c.unplaced,x.picks.length,id+': every pick is either counted or named as not placed');
  assert.equal(spotsNextSeason(L,id)?.total,18-x.lineup.filled,id+': the auction page has the same starting spots open');
 }
}));
test('the money, the picks and the open spots are the other pages’ own figures',()=>onPage(()=>{
 for(const id of IDS){
  const d=offDesk(L,id),x=d.none,money=spendOf({x,next:d.next}),plan=draftPlan(L,id,PREP.now/1000),text=read(DraftAuctionPrep(L,homeFacts(L,id),id,PREP));
  assert.equal(plan.rows.length,x.picks.length,id+': as many picks as the planner counts');assert.ok(text.includes('Draft picks'+plan.rows.length),id);assert.ok(text.includes('Players to sign'+x.need),id);assert.ok(text.includes('Starting spots open'+(18-x.lineup.filled)),id);
  if(money.each)assert.ok(text.includes('about $'+money.each.toLocaleString('en-US')),id);
 }
 const text=read(EarlyOffseason(L,homeFacts(L,'0008'),'0008',EARLY)),team=officeTeam(L,'0008');assert.ok(text.includes('Contracts ending'+team.rows.filter(r=>r.finalYear).length));assert.match(text,/Nothing is cut or sent from here/);
}));
test('on a phone each calculation is one line with its answer that opens and closes; with room, both are simply shown',()=>{
 const parts=width=>onPage(()=>{const p=drawn(DraftAuctionPrep(L,homeFacts(L,'0008'),'0008',PREP));return {d:p.all(e=>e.tagName==='DETAILS'&&/^hoff-/.test(e.attrs['data-more']??e.dataset.more??'')),text:p.textContent.replace(/\s+/g,' ')};},{width});
 const wide=parts(1200),phone=parts(390),sum=e=>e.all(x=>x.tagName==='SUMMARY')[0].textContent.replace(/\s+/g,' ');
 assert.equal(wide.d.length,0);assert.equal(phone.d.length,2);assert.match(sum(phone.d[0]),/^How \d+ adds up · \d+ to sign$/);assert.match(sum(phone.d[1]),/^Auction money · .*\$.* to spend$/);
 for(const e of phone.d)assert.equal(e.attrs.open,undefined,'closed to begin with');
 for(const t of ['Active roster','Taxi squad','Left for the auction','Auction plan and targets'])assert.ok(wide.text.includes(t)&&phone.d.some(e=>e.textContent.includes(t)),t);
});
test('a filled position is told apart from a strong one, and too few games is never called weak',()=>onPage(()=>{
 const d=offDesk(L,'0008'),rows=depthOf(d);
 for(const r of rows){const s=strengthOf(r,d.index);if(!r.signed.length){assert.equal(s,null);continue;}assert.ok(s.strong<=r.signed.length);assert.equal(s.players.filter(p=>p.rank!==null&&p.rank<=s.line).length,s.strong);assert.equal(s.players.filter(p=>p.rank===null).length,s.unranked);}
 assert.ok(rows.some(r=>!r.short&&(strengthOf(r,d.index)?.strong??0)<r.need),'this team has a position that is filled and not known to be strong, which one number would hide');
 assert.match(read(DraftAuctionPrep(L,homeFacts(L,'0008'),'0008',PREP)),/It is last season’s record, not a forecast/);
}));
test('after draft day no pick is listed, and a season the planner doesn’t cover gives nothing rather than a guess',()=>onPage(()=>{
 const june=phaseOf(L,ms('2027-06-20T17:00:00Z')),text=read(DraftAuctionPrep(L,homeFacts(L,'0008'),'0008',june));assert.match(text,/Draft picksDone/);assert.doesNotMatch(text,/My picks|This team’s picks/);
 assert.equal(offDesk({...L,season:2027},'0008'),null);assert.equal(OffseasonHome({...L,season:2027},homeFacts(L,'0008'),'0008',EARLY),null);
}));
test('a matchup that rests on results still open to correction says so before either team is named',()=>onPage(()=>{
 const {s,ids}=playoffs({through:16}),id=ids.find(f=>{const g=homeFacts(s,f).game;return g&&matchupOpen(s,g);});assert.ok(id,'Week 17 games come from Week 16');
 const f=homeFacts(s,id),text=read(MyGame(s,f,id));assert.match(text,/^(My|This week’s) game · Week 17.*?Matchup not official It stands if the Week 16 results hold/);assert.ok(text.indexOf('Matchup not official')<text.indexOf('Seed'));
 assert.match(stripOf(s,phaseOf(s,ms('2026-12-29T17:00:00Z')),{facts:f,id}).line,/, if the Week 16 results hold$/);
 assert.equal(matchupOpen(s,{...f.game,id:'g1'}),false,'Round 1 comes from the seeds');assert.equal(matchupOpen(s,{...f.game,status:'final'}),false,'a finished game has its own label');
}));
test('a story shows its own picture, or the few teams it pictures; the generic picture never takes that place',()=>onPage(()=>{
 const data='data:image/jpeg;base64,AAAA',img=(src,alt)=>'<img src="'+src+'" alt="'+alt+'">';
 assert.deepEqual(pictureOf(img(data,'Hawks logo')+img(data,'The winning lineup')),{src:data,alt:'The winning lineup'});
 for(const bad of [img('https://example.com/a.jpg','x'),img(data,''),img(data,'Hawks logo'),img('data:image/svg+xml;base64,AAAA','x'),img('data:image/png;base64,'+'A'.repeat(ART_MOST),'x')])assert.equal(pictureOf(bad),null);
 assert.equal(pictureOf(img(data,'Hawks'),alt=>alt==='Hawks'?'0011':null),null,'a team’s mark isn’t the story’s picture');
 const story=ids=>({sections:[{body:[['p',0,...ids.map(i=>['crest',i])],['p',0,['crest',ids[0]]]]}]});assert.deepEqual(teamsPictured(story(['0004','0005'])),['0004','0005']);
 assert.equal(drawn(StoryArt({id:'x'},story(['0004','0005']))).all(has('hstory-teams')).length,1);assert.equal(StoryArt({id:'x'},story(IDS)),null,'a table of the whole league is not a story’s art');assert.equal(StoryArt({id:'x'},{sections:[]}),null);
}));
test('a range of money is explained by the picks the team really holds',()=>onPage(()=>{
 let first=0,later=0;
 for(const id of IDS){const d=offDesk(L,id),x=d.none,why=whyAtMost({x,next:d.next}),one=x.picks.some(p=>Array.isArray(p.cost)),free=x.picks.some(p=>p.taxi===null);if(!Array.isArray(x.rook))continue;
  assert.equal(/a round 1 pick has no spot yet/.test(why),one,id+': '+why);assert.equal(/a later pick costs nothing on the taxi squad/.test(why),free,id+': '+why);first+=one;later+=!one;}
 assert.ok(first&&later,'both kinds of team are here');assert.doesNotMatch(read(DraftAuctionPrep(L,homeFacts(L,'0004'),'0004',PREP)),/(\$[\d,]+) to \1/);
}));

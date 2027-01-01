// Home with nobody signed in (approved Home board f08): the league's own page. It never guesses whose team this is, so nothing on it is called "my" or
// "your", and it names what is never shown without a sign-in. Everything here is what the whole league can see.
import {Unofficial,isUnofficial,openScores} from '../league/result_label.js';
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {icon} from '../icons.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {record} from '../../format/index.js';
import {latestIssue} from '../standings/center_verified.js';
import {currentWeek,seasonRows,bothSides,bracketGames,gamesOf,weekName,isFinal,scoreSoFar,pointsOf,resultOf} from '../league/season_model.js';
import {PulseRows,Wire} from './pulse.js';
import {phaseOf,homeNow,PLAYING} from './phase.js';
import {stripOf,Champion,nextDay} from './season_view.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {dayName,dayLine} from '../../data/league_days.js';
import {ComingUp} from './home_more.js';
import {FrontIssue} from './front_issue.js';
import {matchupHref} from '../standings/scores_verified.js';
import {halfUpText} from '../../data/half_up.js';

const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const team=id=>FranchiseCell({franchise:franchiseById(id)});
export const NEVER_SIGNED_OUT='Never shown signed out: Alerts, bids, offers, watchlists, draft queues, saved versions, what an owner has to do, and commissioner items. This page never guesses whose team this is.';

const side=(id,seed,points,won,waiting)=>h('span',{class:'hg-side'+(won?' is-won':'')},seed?h('span',{class:'num hseed'},seed):null,id?team(id):h('span',{class:'muted'},waiting),points==null?null:h('b',{class:'num hscore'},halfUpText(points)));
/** g: {week, franchiseA, franchiseB}, null while a side isn't known. The link covers the row, so the row opens that game on the scoreboard. */
const row=(a,b,note,g=null)=>h('li',{class:'hgame'},a,h('span',{class:'muted hg-at'},'at'),b,note?h('small',{class:'muted'},note):null,g?h('a',{class:'ulink hgo',href:matchupHref(g,null)},'Scoreboard',h('span',{class:'sr-only'},': '+franchiseById(g.franchiseA).name+' and '+franchiseById(g.franchiseB).name)):null);
/** One bracket's games in a week, with the teams that wait. */
function bracketWeek(s,b,week){
 const games=bracketGames(b).filter(g=>g.week===week),idle=week===s.throughWeek+1?b.seeds.slice(0,2):[];
 return h('div',{class:'hg-block'},h('h3',{class:'hlabel'},b.name),h('ul',{class:'hgames'},games.map(g=>row(...g.slots.map(x=>side(x.franchiseId,x.seed,x.points,x.result==='W',x.pending)),g.title.replace(/^Game \d$/,''),g.slots.every(x=>x.franchiseId)?{week,franchiseA:g.slots[0].franchiseId,franchiseB:g.slots[1].franchiseId}:null)),
  idle.length?h('li',{class:'hgame'},h('span',{class:'muted'},'Byes'),...idle.map((id,i)=>side(id,i+1))):null));
}
/** This week's games for the whole league: both brackets in the playoffs, every pairing before them. */
export function WeekGames(s){
 const week=currentWeek(s),sides=bothSides(s),post=Boolean(s.postseason)&&sides.length===2;
 if(!Number.isInteger(week)||week<1)return h('section',{class:'hsec','aria-labelledby':'spotlight-h'},h('h2',{id:'spotlight-h'},'This week'),h('p',null,'No game is on the schedule.'));
 const games=gamesOf(s,week),pts=(g,id)=>pointsOf(g,id)??scoreSoFar(s,week,id).points;
 return h('section',{class:'hsec',id:'home-week','aria-labelledby':'spotlight-h'},h('div',{class:'hsec-h'},h('h2',{id:'spotlight-h'},(post?'Playoffs · ':'')+'Week '+week+(isFinal(s,week)&&!isUnofficial(s,week)?' · final':''),' ',Unofficial(s,week)),link(post?'Brackets':'Scores',post?'game-day/playoffs':'league/scores-and-schedule')),
  post?h('div',{class:'hg-sides'},sides.map(b=>bracketWeek(s,b,week))):games.length?h('ul',{class:'hgames is-wide'},games.map(g=>row(side(g.franchiseA,null,pts(g,g.franchiseA),resultOf(g,g.franchiseA)==='W'),side(g.franchiseB,null,pts(g,g.franchiseB),resultOf(g,g.franchiseB)==='W'),null,{...g,week}))):h('p',null,'No game is on the schedule.'));
}
/** Best record first, points scored between equal records (board f08). Seeds follow the league's own order, and are in League. */
export const byRecord=rows=>[...rows].sort((a,b)=>share(b)-share(a)||b.wins-a.wins||(a.pointsFor===null||b.pointsFor===null?(a.pointsFor===null)-(b.pointsFor===null):b.pointsFor-a.pointsFor));
const share=({wins,losses,ties})=>wins+losses+ties?(wins+ties/2)/(wins+losses+ties):0;
/** Every team's record, by record. */
export function Records(s){
 const rows=byRecord(seasonRows(s)),done=Boolean(s.seeds&&s.postseason),name=(done&&!openScores(s,s.throughWeek)?'Final r':'R')+'egular-season records';
 return h('div',{class:'hsub is-first'},h('div',{class:'hsec-h'},h('h3',{id:'home-records-h'},done?name:'Records through Week '+s.throughWeek),link(done?'Seeds and standings':'Standings','league/standings')),
  DataTable({caption:done?name:'Records through Week '+s.throughWeek,tableClass:'dt-text h-records',rows,columns:[{key:'franchiseId',label:'Team',id0:true,render:r=>team(r.franchiseId)},{key:'wins',label:'W–L',num:true,render:r=>record(r.wins,r.losses,r.ties)},{key:'pointsFor',label:'PF',num:true,render:r=>r.pointsFor==null?'Not available':r.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})}]}));
}
export function SignedOutHome(snapshot,{onSignIn,onChoose=null,checking=false,connected=true}){
 const phase=phaseOf(snapshot,homeNow(snapshot)),said=stripOf(snapshot,phase),playing=PLAYING.includes(phase.id),after=playing?nextDay(snapshot,phase):null,next=after?dayLine(after):null;
 // before the season and after it there is no scoreboard, so the next league event stands in its place (R02-4)
 const middle=phase.id==='champion'?Champion(snapshot,phase):playing?WeekGames(snapshot):h('section',{class:'hsec','aria-labelledby':'spotlight-h'},h('div',{class:'hsec-h'},h('h2',{id:'spotlight-h'},phase.row&&phase.id!=='preseason'?'On now':phase.id==='unknown'?said.title:'Next on the calendar'),link('Calendar','calendar')),
  phase.id!=='unknown'&&(phase.row||phase.next)?h('p',null,h('b',null,dayName(phase.row??phase.next)),' · '+whenLabel(phase.row??phase.next)):h('p',null,phase.id==='unknown'?said.line+'.':'No league date is set.'));
 return h('div',{class:'pg home-page is-league is-out'},h('h1',{id:'ups-h1',tabindex:'-1',class:'sr-only'},'Home'),
  h('div',{class:'hcalendar sx-band ondark'},h('div',{class:'sx-where'},h('strong',{class:'sx-title'},said.title),said.line||next?h('p',null,said.line??'Next: '+next):null),
   h('span',{class:'hcalendar-next hout-in sx-right'},checking?h('span',{class:'muted',role:'status'},'Checking your sign-in…'):[Button({label:'Sign in to see your team',variant:'pri',onClick:e=>onSignIn(e.currentTarget)}),h('span',{class:'muted cap'},connected?'You’ll return to the page you asked for.':'This page isn’t connected to the league, so nobody can sign in here.')])),
  h('div',{class:'hsections'},
   h('section',{class:'hsec',id:'home-center','aria-labelledby':'home-center-h'},snapshot.center&&latestIssue(snapshot.center)?FrontIssue(snapshot.center,{signedOut:connected,onSignIn}):[h('h2',{id:'home-center-h'},'UPS Center'),h('p',null,'No issue is available.')]),
   h('div',{class:'h-lead',id:'home-lead'},middle),
   h('section',{class:'hsec',id:'home-pulse','aria-labelledby':'home-pulse-h'},h('div',{class:'hsec-h'},h('h2',{id:'home-pulse-h'},'UPS Wire')),Wire(snapshot.center,PulseRows(snapshot.transactions,{rows:snapshot.transactions?.rows}))),
   h('aside',{class:'hrail',id:'home-snapshot','aria-label':'Around the league'},Records(snapshot),h('section',{class:'hsub','aria-labelledby':'home-dates-h'},h('div',{class:'hsec-h'},h('h3',{id:'home-dates-h'},'Coming up'),link('Calendar','calendar')),ComingUp(snapshot.calendar,snapshot.season)),
    onChoose?h('p',null,Button({label:'Look at a team',onClick:e=>onChoose(e.currentTarget)})):null,h('p',{class:'muted cap hnever'},NEVER_SIGNED_OUT))));
}

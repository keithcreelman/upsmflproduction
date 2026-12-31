// Both playoff brackets from the recorded seeds, pairings and results, plus what each placement game decides for the next Rookie Draft.
// A game that has not been played shows no winner. Draft slots are the league's rule, marked Projected until the order is recorded.
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {FranchiseCell} from '../cell/cell.js';
import {DataTable} from '../table/table.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {PLAYOFF_HISTORY} from '../../data/playoffs_history.js';
import {dateTimeLabel,snapshotDateLabel} from '../../format/index.js';
import {currentView,firstRoundPlaces} from '../game_day/playoffs/model.js';
import {RANK} from '../../data/playoffs_rules.js';
import {sectionHref} from '../kit/kit.js';
import {Mark,Ruled,pairs,go,Callout} from './parts.js';
import {savedLabel,weeksKnown} from './forecast_history.js';
import {Unofficial,isUnofficial,unofficialLine} from './result_label.js';
import {ruleHref} from '../rules/official.js';
import {Clinching} from '../standings/clinching.js';
import {heldRead} from '../kit/act.js';
import {bothSides,bracketGames,pathOf,firstRoundHolder,picksDecided,currentWeek,isFinal,weekState,fname} from './season_model.js';
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const line=(s,key,bye)=>s.pending?h('div',{class:'bk-row bk-tbd'},h('span',{class:'bk-seed'}),h('span',null,s.pending)):
 h('div',{class:'bk-row'+(s.result==='W'?' bk-won':'')},h('span',{class:'bk-seed'},(key==='hawktuah'?'H':'')+s.seed),Identity({franchise:franchiseById(s.franchiseId),slot:'tableCell'}),h('span',{class:'bk-name'},fname(s.franchiseId),bye?h('small',null,' bye'):null),
  s.points==null?null:h('b',{class:'num'},s.points.toFixed(1)),s.result==='W'?h('span',{class:'sr-only'},'Won'):null);
export function BracketGame(game,viewingId,held=new Set()){
 const mine=game.slots.some(s=>s.franchiseId===viewingId),owned=!mine&&game.slots.find(s=>held.has(s.franchiseId));
 return h('div',{class:'bk-game'+(mine?' bk-mine':owned?' bk-held':'')},
  h('small',null,game.title,owned?' · '+fname(owned.franchiseId)+'’s first-round pick is yours':'',mine?h('span',{class:'sr-only'},' · your game'):null),h('div',{class:'bk-box'},game.slots.map(s=>line(s,game.side,['g3','g4'].includes(game.id)&&s.seed<=2&&s.points==null))));
}
/** 'final' only when the week is confirmed; the Unofficial mark stands beside 'over'. */
const status=(snapshot,week)=>isFinal(snapshot,week)?isUnofficial(snapshot,week)?'over':'final':weekState(snapshot,week)==='on'?'in progress':week===currentWeek(snapshot)?'this week':'not set';
/** A placement game on one line: who plays (or which losers will), what the winner's own first-round pick becomes, and when. */
function PlacementRow(snapshot,side,g,viewingId){
 const known=g.slots.every(s=>s.franchiseId),pick=picksDecided(side,g),of={placement:'Losers of games 1 and 2',third:'Losers of games 3 and 4'}[g.id],mine=g.slots.some(s=>s.franchiseId===viewingId);
 const [a,b]=g.slots,pts=s=>s.points==null?'':' '+s.points.toFixed(1),who=known?[h('b',null,fname(a.franchiseId)+pts(a)),' and ',h('b',null,fname(b.franchiseId)+pts(b)),a.result?h('span',null,' · '+(a.result==='T'?'tied':fname((a.result==='W'?a:b).franchiseId)+' won')):null]:of;
 return {cls:mine?'mine':null,cells:[{node:g.title,head:true},h('span',null,who,' · winner takes pick '+pick.winner+' ',Mark('projected')),h('span',null,'Week '+g.week+' · '+status(snapshot,g.week),' ',Unofficial(snapshot,g.week))]};
}
function Bracket(snapshot,side,viewingId,held){
 return h('section',{class:'bk-side','aria-label':side.name},h('h3',null,side.name),h('p',{class:'muted cap'},'Six teams · seeds 1 and 2 have a Round 1 bye · '+(side.key==='hawktuah'?'the winner takes pick 1.01':'picks '+side.picks.range)),
  h('div',{class:'bk-rounds'},side.rounds.map(r=>h('div',{class:'bk-round'},h('h4',null,r.name+' · Week '+r.week+' · '+status(snapshot,r.week),' ',Unofficial(snapshot,r.week)),h('div',{class:'bk-games'},r.games.map(g=>BracketGame(g,viewingId,held)))))),
  Ruled({caption:side.name+' placement games',className:'bk-placement',head:['Placement games',{label:h('span',{class:'sr-only'},'Teams and what the winner takes')},{label:h('span',{class:'sr-only'},'When')}],rows:side.placement.map(g=>PlacementRow(snapshot,side,g,viewingId))}));
}
const outcome=(game,id)=>{const me=game.slots.find(s=>s.franchiseId===id),them=game.slots.find(s=>s!==me),who=them?.pending??(them?fname(them.franchiseId):'');
 return me.result?(me.result==='W'?'Beat ':'Lost to ')+who+' '+me.points.toFixed(1)+' to '+them.points.toFixed(1):(them?.pending?them.pending.replace(/^./,c=>c.toLowerCase()):who)+(me.points==null&&them?.points==null?'':', '+[me,them].map(s=>s.points==null?'not started':s.points.toFixed(1)).join(' to ')+' so far');};
export function YourPath(snapshot,id){
 const path=pathOf(snapshot,id);if(!path)return null;
 const first=snapshot.throughWeek+1,bye=path.seed<=2;
 return h('p',{class:'bk-path'},h('strong',null,'Your path'),h('span',null,path.side.name+', seed '+(path.side.key==='hawktuah'?'H':'')+path.seed),bye?h('span',null,'Week '+first+' · bye'):null,
  path.games.map(g=>h('span',null,'Week '+g.week+' · '+(['g3','g4'].includes(g.id)?'Semifinal':['g1','g2'].includes(g.id)?'Round 1':g.title)+' · '+outcome(g,id),' ',Unofficial(snapshot,g.week))));
}
/** The picks each last game decides. Range while the game is open; the rule's slot once it is final. */
export function draftStakes(snapshot){
 const year=snapshot.season+1;
 return bothSides(snapshot).flatMap(side=>['placement','third','final'].map(id=>{
  const g=bracketGames(side).find(g=>g.id===id),p=picksDecided(side,g);
  return {key:side.key+id,game:side.name+(id==='final'?' · final':' · '+g.title),week:g.week,winner:p.winner,loser:p.loser,year,
   teams:g.slots.map(s=>s.franchiseId?{id:s.franchiseId,result:s.result,holder:firstRoundHolder(snapshot,s.franchiseId)}:{pending:s.pending})};
 }));
}
const PICK=[null,'1.01','1.02','1.03','1.04','1.05','1.06'];
/** The first-round slots each Hawktuah Bowl team's own pick can still take, by the league's bracket rule: [{franchiseId, seed, picks, holder}]. Empty until the seeds are set. */
export function hawktuahPicks(snapshot,me,now){
 const side=bothSides(snapshot).find(s=>s.key==='hawktuah'),view=side&&currentView(snapshot,me,now),places=view?.sides?firstRoundPlaces(view):null;if(!places)return [];
 return side.seeds.map((franchiseId,i)=>{const {places:p,state}=places.get(franchiseId);return {franchiseId,seed:'H'+(i+1),state,picks:p.map(x=>PICK[RANK[x]]).sort(),holder:firstRoundHolder(snapshot,franchiseId)};});
}
const slots=xs=>xs.length===1?xs[0]:xs.length===Number(xs.at(-1).slice(2))-Number(xs[0].slice(2))+1?xs[0]+'–'+xs.at(-1):xs.join(', ');
export function DraftImplications(snapshot,viewingId){
 const year=snapshot.season+1,rows=draftStakes(snapshot),mine=hawktuahPicks(snapshot,viewingId);
 return h('section',{class:'bk-draft'},h('h3',null,'Draft-pick implications ',Mark('projected'),h('small',null,'from the bracket rule · the official order exists only once MFL records it')),
  mine.length?Ruled({caption:'Picks the Hawktuah Bowl teams play for',head:['Hawktuah team','Picks at stake now',{label:year+' 1st held by',sub:'MFL future picks, '+snapshotDateLabel(snapshot.draft?.snapshotDate??snapshot.snapshotDate)},'Status'],
   rows:mine.map(r=>({cls:r.holder===viewingId?'mine':null,cells:[{node:h('span',{class:'lg-with'},team(r.franchiseId),h('small',null,r.seed)),head:true},slots(r.picks),r.holder==null?'Not recorded':r.holder===r.franchiseId?'Own pick':team(r.holder),h('span',null,Mark('projected'),' ',r.state==='settled'?'place settled · order not recorded yet':'official order not recorded yet')]}))}):null,
  h('p',{class:'muted cap'},'Championship teams play for 1.07–1.12. Placement games are named by place; MFL’s own labels for them aren’t league names. ',go('How the Hawktuah Bowl order is set','rules-help/standings')),
  h('details',{class:'po-how'},h('summary',null,'What each last game decides, in both brackets'),h('p',{class:'muted cap'},Mark('rule'),' ',h('a',{class:'ulink',href:ruleHref('s1-a1')},'A1 · Rookie Draft'),', draft order for Rounds 1 to 5: each finish in the brackets has its pick.'),DataTable({caption:year+' first-round picks decided by the brackets',tableClass:'dt-text',rows,columns:[
   {key:'game',label:'Game',id0:true},{key:'week',label:'Week',render:r=>'Week '+r.week},
   {key:'picks',label:'Picks at stake',render:r=>'Winner '+r.winner+' · loser '+r.loser},
   {key:'teams',label:'Teams, and who holds their '+year+' first-round pick',render:r=>h('ul',{class:'bk-holders'},r.teams.map(t=>h('li',null,t.pending??h('span',null,h('b',null,fname(t.id)),t.holder==null?' · holder not recorded':t.holder===t.id?' · own pick':' · held by '+fname(t.holder),t.result?' · projected '+(t.result==='W'?r.winner:r.loser):null))))},
   {key:'status',label:'Status',render:()=>Mark('projected')}]})));
}
const heldBy=(snapshot,sides,me)=>new Set(sides.flatMap(s=>s.seeds).filter(id=>id!==me&&firstRoundHolder(snapshot,id)===me));
const Sides=(snapshot,sides,me)=>h('div',{class:'bk-sides'},sides.map(s=>Bracket(snapshot,s,me,heldBy(snapshot,sides,me))));
const none=()=>h('p',{class:'muted'},'Brackets appear once the seeds and pairings are recorded.');
const outlines=()=>h('p',{class:'muted cap'},'Pairings and scores are MFL’s. A solid outline marks your games; a dashed outline marks a team whose first-round pick you hold.');
const ROUNDS=['Round 1','Semifinals','Finals'];
/** The one forecast's facts. The saved one is history: the page says when it was made and never shows its chances as today's. */
function ForecastRail(snapshot,forecasts){
 const last=forecasts?.saved.at(-1),week=currentWeek(snapshot);
 return h('aside',{class:'hp bk-forecast'},h('h3',null,'Forecast ',Mark('simulated')),h('p',{class:'muted'},'The one forecast used by Home, Game Day, League, franchise pages and UPS Center. ',last?'No current forecast yet; the latest one is kept as history.':'None is saved.'),
  last?[pairs([['Latest forecast',savedLabel(last)+' · past, not current'],['Calculated',dateTimeLabel(Date.parse(last.madeAt))],['Model version','Not recorded'],['Model','UPS season simulation · '+last.runs.toLocaleString('en-US')+' seasons'],['Rules used','UPS scoring, schedule and seeding steps'],['Ties no rule settles','Equal chances'],
    ['Historical check','Preseason replay '+forecasts.replay.from+'–'+forecasts.replay.to+': '+forecasts.replay.inRange+' of '+forecasts.replay.teamSeasons+' team seasons inside the likely range'],['In-season accuracy','Not verified']]),
   Callout('note','Title, seed and Hawktuah Bowl chances aren’t shown as current: the '+savedLabel(last)+' forecast was made before the results since then'+(week>weeksKnown(last)+1?' (it is now Week '+week+')':'')+'. It stays in Forecast history with its date. A current forecast returns once it has been checked.')]:null,
  h('div',{class:'fv-go'},h('button',{type:'button',class:'ubtn sm',disabled:true},'What-if scenarios · later'),last?h('a',{class:'ubtn sm',href:sectionHref('league','Standings')+'/forecast-history'},'Forecast history ›'):null));
}
/** League › Standings › Playoff picture: where the race stands, both brackets, the picks they decide and what is known about the forecast. */
export function PlayoffPicture(snapshot,viewingId,forecasts=null){
 const sides=bothSides(snapshot),settled=Clinching(snapshot,viewingId,{league:heldRead('league')?.data??null});if(!sides.length)return h('div',{class:'bk'},settled,none());
 const week=currentWeek(snapshot),round=ROUNDS[week-snapshot.throughWeek-1]??'Playoffs',last=forecasts?.saved.at(-1),over=isFinal(snapshot,week),state=over?isUnofficial(snapshot,week)?'over, unofficial':'final':weekState(snapshot,week)==='on'?'in progress':'not started';
 return h('div',{class:'bk'},h('div',{class:'lg-stats bk-stats'},[['Playoff field',['Set ',Mark('official')],'All 12 places from MFL’s bracket; the regular season ended in Week '+snapshot.throughWeek],[round,'Week '+week+' · '+state,over?unofficialLine(snapshot)??'Results are official':'Nothing is final until MFL closes the week'],
   ['Championship chances','Not current',last?'The '+savedLabel(last)+' forecast ('+dateTimeLabel(Date.parse(last.madeAt))+') is kept as history. None is shown until a current one has been checked':'No forecast is saved'],['What-if scenarios','Later','Available once the forecast is current; they never change official records']].map(([k,v,sub])=>h('div',null,h('small',null,k),h('strong',null,v),h('span',{class:'muted cap'},sub)))),
  YourPath(snapshot,viewingId),Sides(snapshot,sides,viewingId),h('div',{class:'lg-cols bk-low'},DraftImplications(snapshot,viewingId),ForecastRail(snapshot,forecasts)),outlines(),settled);
}
/** League › Standings › Brackets: this season's two brackets on their own, and the way to every earlier one. */
export function Brackets(snapshot,viewingId,{history=PLAYOFF_HISTORY}={}){
 const sides=bothSides(snapshot),past=(history?.seasons??[]).map(s=>s.season).filter(y=>y<snapshot.season).sort((a,b)=>b-a),at=sectionHref('game-day','Playoffs');
 return h('div',{class:'bk'},sides.length?[YourPath(snapshot,viewingId),Sides(snapshot,sides,viewingId),outlines()]:none(),
  h('section',{class:'hp bk-past'},h('h3',null,'Earlier brackets'),past.length?h('ul',{class:'bk-years'},past.map(y=>h('li',null,h('a',{class:'ubtn sm',href:at+'/'+y},String(y))))):h('p',{class:'muted'},'Not available.'),h('p',{class:'muted cap'},'Seeds, finishes and champions of every season are in ',go('History, Season archive','league/history/season-archive'))));
}
export {team};

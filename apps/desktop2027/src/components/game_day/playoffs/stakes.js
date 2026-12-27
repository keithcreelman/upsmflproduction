// Your path across the playoff weeks, and My Stakes: games left, where you can finish, picks, prizes and other teams' games that matter to you.
import {ownOr,your} from '../../kit/own.js';
import {h} from '../../../lib/dom.js';
import {PICKS,SIDES} from '../../../data/playoffs_rules.js';
import {isFinal} from '../../league/season_model.js';
import {pathOf,sideOf,seedText,slotOf,against,gamesOf,inGame,possiblePlaces,firstRoundPlaces,ifResult,currentHolder,picksHeld,gamesToWatch,prizesFor,weeklyHighs,ranksOf,draftRows,pickLabel} from './model.js';
import {standsToday} from './if_today.js';
import {Mark,Section,Note,nameOf,isYou,f1,money,gameName,placesText,ranksText,rankName,scoreText,NOT_SAVED} from './words.js';
const finalOf=side=>big(side.key),big=key=>key==='championship'?'championship game':'Hawktuah Bowl final';
const finished=t=>(/^\d\w+$/.test(t)?'Finished ':'')+t;
const RANKS={final:[1,2],third:[3,4],placement:[5,6]};
/** Pick places written as the league writes them, for a game that sets them. */
const picksOf=(side,g)=>PICKS[side.key][g.id]?.map(n=>pickLabel(n));
/** Where a team stands, in a few words. */
export function headline(view,side){
 const me=view.me,all=gamesOf(side).filter(g=>inGame(g,me)),last=['final','third','placement'].map(k=>side.games?.[k]).find(g=>inGame(g,me));
 if(view.today)return standsToday(view.today,me);
 if(last?.status==='final')return last.tied?'Tied in the '+gameName(last).replace(/^C/,'c'):finished(rankName(side.key,RANKS[last.id][last.winner===me?0:1]));
 if(!view.current||side.list)return 'Season over';
 const g=all.find(g=>g.week===view.week)??all.find(g=>!g.winner),top=side.key==='championship'?'the title':'pick 1.01';
 if(g?.status==='live'){const a=slotOf(g,me).points,b=against(g,me).points,where={placement:'for 5th place',third:'for 3rd place',final:'for '+top}[g.id]??(['g1','g2'].includes(g.id)?'in Round 1':'in the semifinal');
  return a==null||b==null?'Playing '+where:(a>b?'Leading ':a<b?'Trailing ':'Level ')+where;}
 if(!g||(g.week>view.week&&side.byes.includes(me)&&view.week===view.weeks[0]))return side.byes.includes(me)?'On a bye':'Waiting on this week';
 return {placement:()=>'Playing for pick '+picksOf(side,g)[0],third:()=>'Playing for 3rd place',final:()=>'Playing for '+top}[g.id]?.()??(['g1','g2'].includes(g.id)?'Playing Round 1':'Two wins from '+top);
}
const lead=(good,...text)=>h('span',{class:good===null?null:good?'gd-up':'gd-down'},text);
function Step(view,side,step,i){
 const me=view.me,{week,game:g}=step,name=side.list?'':g?gameName(g):['Round 1','Round 2','Finals'][i],box=(title,line,more='')=>h('li',{class:('po-step '+more).trim()},h('span',{class:'po-week'},'Week '+week+(name?' · '+name:'')),h('b',null,title),line?h('small',null,line):null);
 const onNow=view.current&&week===view.week?'is-now':'',to=won=>won?big(side.key):'3rd-place game';
 if(g){
  const o=against(g,me),vs=o.id?nameOf(view,o.id):o.text.toLowerCase(),p=picksOf(side,g);
  if(g.status==='proj')return box('vs '+vs,'If it ended today');
  if(g.status==='final')return box([g.tied?'Tied':lead(g.winner===me,g.winner===me?'Won':'Lost'),' '+scoreText(g,me)],[(g.tied?'With ':g.winner===me?'Beat ':'To ')+vs,g.tied&&g.winner?', '+(g.winner===me?ownOr(me,'you go','it goes'):'they go')+' through as the higher seed':null,g.official==='provisional'?' · provisional':null],g.winner===me?'is-won':'');
  if(g.status==='live'){const a=slotOf(g,me).points,b=o.points,d=a!=null&&b!=null?Math.round((a-b)*10)/10:null;return box(scoreText(g,me),d===null?'Against '+vs:d?lead(d>0,(d>0?'Leads ':'Trails ')+vs+' by '+f1(Math.abs(d))):'Level with '+vs,'is-now');}
  if(g.status==='noScores')return box('Score not available','Against '+vs,onNow);
  return box('vs '+vs,g.status==='wait'?'Set when Week '+(week-1)+' is final':['g3','g4'].includes(g.id)?'Winner to the '+to(true):p&&view.format?.draft?'Winner gets pick '+p[0]+', loser '+p[1]:'Winner to the semifinals',onNow);
 }
 if(step.bye)return box('Bye',view.today?'If it ended today':'Seeds 1 and 2 skip Round 1',onNow);
 if(step.feeds){const first=['g1','g2'].includes(step.feeds.id),next=first&&i===1?semiIfHeld(side,me):null;
  return first&&i===1?box('Win: semifinal',(next?nameOf(view,next)+', if these scores hold. ':'')+'Lose: 5th-place game'):first?box('Depends on Week '+(week-1),'Final or 3rd-place game after a Round 1 win'):box('Win: '+to(true),'Lose: '+to(false));}
 const high=view.payouts?.weeklyHigh;return box('No bracket game',view.current&&high&&week<=high.through&&!isFinal(view.snapshot,week)?'The '+money(high.amount)+' weekly high score is still open to all 12 teams':null,'is-off');
}
/** Who a team would meet in the semifinals if the scores on screen held, or null. */
function semiIfHeld(side,me){const g=['g3','g4'].map(k=>side.games[k]).find(g=>g.slots.some(x=>x.hint===me));return g?.slots.find(x=>x.id)?.id??null;}
/** Your own first and every first you hold: where each can land and who holds it, kept apart. A past season says who used it. */
function FirstPicks(view){
 const cell=(name,places,line)=>h('div',null,h('dt',null,name),h('dd',null,places),h('dd',{class:'po-sm'},line));
 if(!view.current){
  const row=draftRows(view,Infinity).find(r=>r.team===view.me);if(!row)return null;
  const own=row.usedBy!=null&&row.usedBy===view.meNext;return h('dl',{class:'po-first'},cell(your(view.me,'Your')+' '+view.draft.year+' first',placesText(row.places),['Used by '+(own?ownOr(view.me,'you','this team'):view.nextTeams?.[row.usedBy]?.name??NOT_SAVED.toLowerCase()),row.player?': '+row.player.name:null]));
 }
 const places=firstRoundPlaces(view),holder=currentHolder(view.snapshot,view.me),said=id=>places.get(id).places?placesText(places.get(id).places):'Not known yet';
 return h('dl',{class:'po-first'},cell(your(view.me,'Your')+' '+(view.season+1)+' first',said(view.me),holderWords(view,holder)),picksHeld(view,view.me).filter(p=>p.round===1&&p.original!==view.me).map(p=>cell(nameOf(view,p.original)+'’s first',said(p.original),ownOr(view.me,'You hold it','This team holds it'))));
}
/** The dark band: who you are, where you stand, the three weeks, and the first-round picks that depend on them. */
export function PathBand(view){
 const side=sideOf(view,view.me);
 if(!view.me)return h('div',{class:'po-path'},h('div',{class:'po-me'},h('strong',null,'No team that season'),h('p',null,ownOr(view.me,'You','This owner')+' didn’t have a team in '+view.season+'.')));
 if(!side)return h('div',{class:'po-path'},h('div',{class:'po-me'},h('span',{class:'po-who'},Mark(view,view.me),nameOf(view,view.me)),h('strong',null,view.sides?'Not in a bracket':'Seeds aren’t set yet'),h('p',null,view.sides?'No playoff game is saved for this team.':your(view.me,'Your')+' path appears once Week '+(view.weeks[0]-1)+' is final.')));
 const seed=seedText(side,view.me);
 const firm=view.current&&view.sides&&!side.list&&possiblePlaces(side).get(view.me).length===1&&firstRoundPlaces(view).get(view.me).state==='provisional';
 return h('div',{class:'po-path'},h('div',{class:'po-me'},h('span',{class:'po-who'},Mark(view,view.me),nameOf(view,view.me)),h('strong',null,headline(view,side)),h('p',null,(side.list?'Outside the playoffs':SIDES[side.key].name)+(seed?', '+(view.today?'would be ':'')+'seed '+seed:'')+(firm?' · provisional':''))),
  h('ol',{class:'po-steps','aria-label':view.current?your(view.me,'Your path'):your(view.me,'Your')+' '+view.season+' playoffs'},pathOf(view,view.me).steps.map((x,i)=>Step(view,side,x,i))),FirstPicks(view));
}

// ---------- My Stakes ----------
const Box=(title,...body)=>h('div',{class:'po-stake'},h('h4',null,title),...body);
const holderWords=(view,id)=>id===null?NOT_SAVED:isYou(view,id)?ownOr(view.me,'You hold it','This team holds it'):'Held by '+nameOf(view,id);
function gamesLeft(view,side,path){
 const me=view.me,items=path.steps.map(({week,game:g,feeds},i)=>{
  if(g&&g.status!=='final'){const o=against(g,me),vs=o.id?nameOf(view,o.id):o.text.toLowerCase(),if_=g.status==='wait'?null:ifResult(side,g,me);
   return h('li',null,h('b',null,'Week '+week+': '+gameName(g)),' vs '+vs,if_?h('small',null,'Win: finish '+ranksText(side.key,if_.win)+'. Lose: '+ranksText(side.key,if_.lose)+'.'):h('small',null,'The opponent is set after Week '+(week-1)+'.'));}
  if(feeds)return h('li',null,h('b',null,'Week '+week),h('small',null,i===1?'A semifinal or the 5th-place game, set by the Round 1 result.':'The '+finalOf(side)+' or the 3rd-place game'+(['g1','g2'].includes(feeds.id)?', but only after a Round 1 win.':'.')));
  return null;}).filter(Boolean);
 return Box('Games left',items.length?h('ul',{class:'po-list'},items):Note('No bracket games left.'));
}
function finish(view,side){
 const places=possiblePlaces(side).get(view.me),ranks=ranksOf(places),state=firstRoundPlaces(view).get(view.me).state;
 return Box(ranks.length>1||state==='tied'?ownOr(view.me,'Where you can finish','Where it can finish'):ownOr(view.me,'Where you finished','Where it finished'),h('strong',{class:'po-big'},ranksText(side.key,places)),h('small',null,state==='tied'?your(view.me,'Your')+' last game is tied, and the league has no rule for that yet.':ranks.length>1?'Every place still possible in the '+SIDES[side.key].name+' bracket, whatever the scores are now.':state==='settled'?'Official.':'Provisional. A scoring correction could still change it.'));
}
function picks(view){
 const mine=firstRoundPlaces(view).get(view.me),holder=currentHolder(view.snapshot,view.me),held=picksHeld(view,view.me),rounds=[...new Set(held.map(p=>p.round))],year=view.season+1,where=p=>p.places?placesText(p.places,p.round):'place not known yet';
 return Box(year+' rookie picks',h('dl',{class:'po-facts'},
   h('div',null,h('dt',null,ownOr(view.me,'You earn (your own first)','This team earns (its own first)')),h('dd',null,h('b',null,placesText(mine.places)),h('small',null,holder===null?'Holder: '+NOT_SAVED.toLowerCase():isYou(view,holder)?ownOr(view.me,'You also hold it','This team also holds it'):'But '+nameOf(view,holder)+' holds it'))),
   h('div',null,h('dt',null,ownOr(view.me,'You hold (Round 1)','This team holds (Round 1)')),h('dd',null,held.some(p=>p.round===1)?held.filter(p=>p.round===1).map(p=>h('span',{class:'po-held'},h('b',null,where(p)),h('small',null,isYou(view,p.original)?ownOr(view.me,'Your own','Its own'):'Earned by '+nameOf(view,p.original)))):view.snapshot.draft?.inventory?.length?'None':NOT_SAVED))),
  rounds.some(r=>r>1)?h('details',{class:'po-more'},h('summary',null,your(view.me,'Your picks in later rounds')),h('ul',{class:'po-list'},held.filter(p=>p.round>1).map(p=>h('li',null,h('b',null,where(p)),h('small',null,(p.places?'':'Round '+p.round+', ')+(isYou(view,p.original)?ownOr(view.me,'your own','its own'):'earned by '+nameOf(view,p.original)))))),Note('Rounds 2 to 5 use the Round 1 order. Round 6 is drawn at random.')):null);
}
function prizesBox(view,side){
 const open=prizesFor(view,view.me),highs=weeklyHighs(view),left=highs.filter(x=>x.open),won=highs.filter(x=>x.teams?.includes(view.me)),rule=view.payouts?.weeklyHigh,over=side.games.final.winner&&possiblePlaces(side).get(view.me).length===1;
 if(!view.payouts)return Box('Prize money',Note('The payouts for '+view.season+' aren’t settled in the league’s records.'));
 const rows=[...open.map(p=>h('li',null,h('b',null,money(p.amount)),h('small',null,(over?'':ownOr(view.me,'If you finish: ','If it finishes: '))+rankName(side.key,p.rank)))),
  ...won.map(x=>h('li',null,h('b',null,money(x.each)),h('small',null,'Week '+x.week+' high score'+(x.teams.length>1?', shared':'')+(x.official==='official'?'':', provisional')))),
  left.length?h('li',null,h('b',null,money(rule.amount)+' a week'),h('small',null,'High score in '+(left.length===1?'Week '+left[0].week:'Weeks '+left[0].week+(left.length===2?' and ':' to ')+left.at(-1).week)+'. Every team can win it.')):null].filter(Boolean);
 return Box('Prize money',rows.length?h('ul',{class:'po-list'},rows):null,
  open.length?null:Note(side.key==='hawktuah'&&view.payouts.hawktuah.amount===0?'The Hawktuah Bowl pays what’s left in the pot, which is nothing this year.':ownOr(view.me,'No bracket prize is left for you.','No bracket prize is left for this team.')));
}
function watch(view){
 const list=gamesToWatch(view,view.me);
 return Box(ownOr(view.me,'Other games that matter to you','Other games that matter to this team'),list.length?h('ul',{class:'po-list'},list.map(({game,picks:own,opponent})=>h('li',null,h('b',null,game.slots.map(x=>nameOf(view,x.id)).join(' vs ')),h('small',null,'Week '+game.week+', '+SIDES[game.side].name+' '+gameName(game).replace(/^[RS]/,c=>c.toLowerCase()).replace('round','Round')),
  own.map(p=>h('small',null,ownOr(view.me,'You hold ','This team holds ')+nameOf(view,p.team)+'’s first: '+placesText(p.win)+' with a win, '+placesText(p.lose)+' with a loss.')),opponent?h('small',null,'Decides '+ownOr(view.me,'who you could play','the possible opponent')+' in Week '+(game.week+1)+'.'):null))):Note('None. No other open game moves a pick '+ownOr(view.me,'you hold or sets your','this team holds or sets its')+' next opponent.'));
}
export function MyStakes(view){
 const side=sideOf(view,view.me);if(!view.current||!view.sides||!side)return null;
 return Section({id:'po-stakes',title:ownOr(view.me,'My Stakes','Stakes'),children:h('div',{class:'po-stakes'},gamesLeft(view,side,pathOf(view,view.me)),finish(view,side),prizesBox(view,side),picks(view),watch(view))});
}

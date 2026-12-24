// Your path across the playoff weeks, and My Stakes: games left, where you can finish, picks, prizes and other teams' games that matter to you.
import {h} from '../../../lib/dom.js';
import {SIDES} from '../../../data/playoffs_rules.js';
import {pathOf,sideOf,seedText,slotOf,against,gamesOf,inGame,possiblePlaces,firstRoundPlaces,ifResult,currentHolder,picksHeld,gamesToWatch,prizesFor,weeklyHighs,ranksOf,draftRows} from './model.js';
import {Mark,Section,Note,nameOf,isYou,f1,money,ord,gameName,placesText,ranksText,rankName,scoreText,NOT_SAVED} from './words.js';
const finalOf=side=>SIDES[side.key].final[0].toLowerCase()+SIDES[side.key].final.slice(1),big=key=>key==='championship'?'championship game':'Hawktuah Bowl final';
const finished=t=>(/^\d/.test(t)?'Finished ':'')+t;
const RANKS={final:[1,2],third:[3,4],placement:[5,6]};
function headline(view,side){
 const me=view.me,all=gamesOf(side).filter(g=>inGame(g,me)),last=['final','third','placement'].map(k=>side.games?.[k]).find(g=>inGame(g,me));
 if(side.list)return 'Outside the playoffs';
 if(last?.status==='final')return last.tied?'Tied in the '+gameName(last).replace(/^C/,'c'):finished(rankName(side.key,RANKS[last.id][last.winner===me?0:1]));
 if(!view.current)return 'Season over';
 const g=all.find(g=>g.week===view.week)??all.find(g=>!g.winner);
 if(g?.status==='live'){const a=slotOf(g,me).points,b=against(g,me).points,where={placement:'for 5th place',third:'for 3rd place',final:side.key==='championship'?'for the title':'in the final'}[g.id]??(['g1','g2'].includes(g.id)?'in Round 1':'in the semifinal');
  return a==null||b==null?'Playing '+where:(a>b?'Leading ':a<b?'Trailing ':'Level ')+where;}
 if(!g||(g.week>view.week&&side.byes.includes(me)&&view.week===view.weeks[0]))return side.byes.includes(me)?'On a bye':'Waiting on this week';
 return {placement:'Playing for 5th place',third:'Playing for 3rd place',final:side.key==='championship'?'Playing for the title':'Playing for the Hawktuah Bowl'}[g.id]??(['g1','g2'].includes(g.id)?'In Round 1':side.key==='championship'?'Two wins from the title':'Two wins from the Hawktuah Bowl');
}
function Step(view,side,step,i){
 const me=view.me,{week,game:g}=step,name=side.list?'':g?gameName(g):['Round 1','Round 2','Finals'][i],box=(title,line,more='')=>h('li',{class:('po-step '+more).trim()},h('span',{class:'po-week'},'Week '+week+(name?' · '+name:'')),h('b',null,title),line?h('small',null,line):null);
 if(g){
  const o=against(g,me),vs=o.id?nameOf(view,o.id):o.text.toLowerCase(),now=view.current&&week===view.week?'is-now':'';
  if(g.status==='final')return box([g.tied?'Tied ':g.winner===me?'Won ':'Lost ',scoreText(g,me)],[(g.tied?'With ':g.winner===me?'Beat ':'To ')+vs,g.tied&&g.winner?', '+(g.winner===me?'you go':'they go')+' through as the higher seed':null,g.official==='provisional'?' · provisional':null],g.winner===me?'is-won':'');
  if(g.status==='live'){const a=slotOf(g,me).points,b=o.points,d=a!=null&&b!=null?Math.round((a-b)*10)/10:null;return box(scoreText(g,me),d===null?'Against '+vs:(d>0?'Leading ':d<0?'Trailing ':'Level with ')+vs+(d?' by '+f1(Math.abs(d)):'')+' · live','is-now');}
  if(g.status==='noScores')return box('Score not available','Against '+vs,now);
  return box('vs '+vs,g.status==='wait'?'Set after Week '+(week-1):['g3','g4'].includes(g.id)?'Winner to the '+big(side.key):g.id==='placement'?'For 5th place':g.id==='third'?'For 3rd place':g.id==='final'?'Winner takes '+(side.key==='championship'?'the title':'the bowl'):'Winner to the semifinals',now);
 }
 if(step.bye)return box('Bye','Seeds 1 and 2 skip Round 1',view.current&&week===view.week?'is-now':'');
 if(step.feeds)return ['g1','g2'].includes(step.feeds.id)&&i===1?box('Semifinal or 5th-place game','Win Round 1 to reach the semifinals'):['g1','g2'].includes(step.feeds.id)?box('Depends on Week '+(week-1),'The '+big(side.key)+' or the 3rd-place game, after a Round 1 win'):box((side.key==='championship'?'Championship':'Bowl final')+' or 3rd-place game','Win the semifinal to reach the final');
 return box(side.list?'No game':'No bracket game',null,'is-off');
}
/** The dark band: who you are, where you stand, and the three weeks. */
export function PathBand(view){
 const side=sideOf(view,view.me);
 if(!view.me)return h('div',{class:'po-path'},h('div',{class:'po-me'},h('strong',null,'No team that season'),h('p',null,'You didn’t have a team in '+view.season+'.')));
 if(!side)return h('div',{class:'po-path'},h('div',{class:'po-me'},h('span',{class:'po-who'},Mark(view,view.me),nameOf(view,view.me)),h('strong',null,view.sides?'Not in a bracket':'Seeds aren’t set yet'),h('p',null,view.sides?'No playoff game is saved for this team.':'Your path appears once Week '+(view.weeks[0]-1)+' is final.')));
 const seed=seedText(side,view.me);
 const firm=view.current&&!side.list&&possiblePlaces(side).get(view.me).length===1&&firstRoundPlaces(view).get(view.me).state==='provisional';
 return h('div',{class:'po-path'},h('div',{class:'po-me'},h('span',{class:'po-who'},Mark(view,view.me),nameOf(view,view.me)),h('strong',null,headline(view,side)),h('p',null,side.list?view.season+' playoffs':SIDES[side.key].name+(seed?', seed '+seed:'')+(firm?' · provisional':''))),
  h('ol',{class:'po-steps','aria-label':view.current?'Your path':'Your '+view.season+' playoffs'},pathOf(view,view.me).steps.map((x,i)=>Step(view,side,x,i))));
}

// ---------- My Stakes ----------
const Box=(title,...body)=>h('div',{class:'po-stake'},h('h4',null,title),...body);
const holderWords=(view,id)=>id===null?NOT_SAVED:isYou(view,id)?'You hold it':'Held by '+nameOf(view,id);
function gamesLeft(view,side,path){
 const me=view.me,items=path.steps.map(({week,game:g,feeds},i)=>{
  if(g&&g.status!=='final'){const o=against(g,me),vs=o.id?nameOf(view,o.id):o.text.toLowerCase(),if_=g.status==='wait'?null:ifResult(side,g,me);
   return h('li',null,h('b',null,'Week '+week+': '+gameName(g)),' vs '+vs,if_?h('small',null,'Win: finish '+ranksText(side.key,if_.win)+'. Lose: '+ranksText(side.key,if_.lose)+'.'):h('small',null,'The opponent is set after Week '+(week-1)+'.'));}
  if(feeds)return h('li',null,h('b',null,'Week '+week),h('small',null,i===1?'A semifinal or the 5th-place game, set by your Round 1 result.':'The '+finalOf(side)+' or the 3rd-place game'+(['g1','g2'].includes(feeds.id)?', but only after a Round 1 win.':'.')));
  return null;}).filter(Boolean);
 return Box('Games left',items.length?h('ul',{class:'po-list'},items):Note('No bracket games left.'));
}
function finish(view,side){
 const places=possiblePlaces(side).get(view.me),ranks=ranksOf(places),state=firstRoundPlaces(view).get(view.me).state;
 return Box(ranks.length>1||state==='tied'?'Where you can finish':'Where you finished',h('strong',{class:'po-big'},ranksText(side.key,places)),h('small',null,state==='tied'?'Your last game is tied, and the league has no rule for that yet.':ranks.length>1?'Every place still possible in the '+SIDES[side.key].name+' bracket, whatever the scores are now.':state==='settled'?'Official.':'Provisional. A scoring correction could still change it.'));
}
function picks(view){
 const mine=firstRoundPlaces(view).get(view.me),holder=currentHolder(view.snapshot,view.me),held=picksHeld(view,view.me),rounds=[...new Set(held.map(p=>p.round))],year=view.season+1,where=p=>p.places?placesText(p.places,p.round):'place not known yet';
 return Box(year+' rookie picks',h('dl',{class:'po-facts'},
   h('div',null,h('dt',null,'You earn (your own first)'),h('dd',null,h('b',null,placesText(mine.places)),h('small',null,holder===null?'Holder: '+NOT_SAVED.toLowerCase():isYou(view,holder)?'You also hold it':'But '+nameOf(view,holder)+' holds it'))),
   h('div',null,h('dt',null,'You hold (Round 1)'),h('dd',null,held.some(p=>p.round===1)?held.filter(p=>p.round===1).map(p=>h('span',{class:'po-held'},h('b',null,where(p)),h('small',null,isYou(view,p.original)?'Your own':'Earned by '+nameOf(view,p.original)))):view.snapshot.draft?.inventory?.length?'None':NOT_SAVED))),
  rounds.some(r=>r>1)?h('details',{class:'po-more'},h('summary',null,'Your picks in later rounds'),h('ul',{class:'po-list'},held.filter(p=>p.round>1).map(p=>h('li',null,h('b',null,where(p)),h('small',null,(p.places?'':'Round '+p.round+', ')+(isYou(view,p.original)?'your own':'earned by '+nameOf(view,p.original)))))),Note('Rounds 2 to 5 use the Round 1 order. Round 6 is drawn at random.')):null);
}
function prizesBox(view,side){
 const open=prizesFor(view,view.me),highs=weeklyHighs(view),left=highs.filter(x=>x.open),won=highs.filter(x=>x.teams?.includes(view.me)),rule=view.payouts?.weeklyHigh,over=side.games.final.winner&&possiblePlaces(side).get(view.me).length===1;
 if(!view.payouts)return Box('Prize money',Note('The payouts for '+view.season+' aren’t settled in the league’s records.'));
 const rows=[...open.map(p=>h('li',null,h('b',null,money(p.amount)),h('small',null,(over?'':'If you finish: ')+rankName(side.key,p.rank)))),
  ...won.map(x=>h('li',null,h('b',null,money(x.each)),h('small',null,'Week '+x.week+' high score'+(x.teams.length>1?', shared':'')+(x.official==='official'?'':', provisional')))),
  left.length?h('li',null,h('b',null,money(rule.amount)+' a week'),h('small',null,'High score in '+(left.length===1?'Week '+left[0].week:'Weeks '+left[0].week+(left.length===2?' and ':' to ')+left.at(-1).week)+'. Every team can win it.')):null].filter(Boolean);
 return Box('Prize money',rows.length?h('ul',{class:'po-list'},rows):null,
  open.length?null:Note(side.key==='hawktuah'&&view.payouts.hawktuah.amount===0?'The Hawktuah Bowl pays what’s left in the pot, which is nothing this year.':'No bracket prize is left for you.'));
}
function watch(view){
 const list=gamesToWatch(view,view.me);
 return Box('Other games that matter to you',list.length?h('ul',{class:'po-list'},list.map(({game,picks:own,opponent})=>h('li',null,h('b',null,game.slots.map(x=>nameOf(view,x.id)).join(' vs ')),h('small',null,'Week '+game.week+', '+SIDES[game.side].name+' '+gameName(game).replace(/^[RS]/,c=>c.toLowerCase()).replace('round','Round')),
  own.map(p=>h('small',null,'You hold '+nameOf(view,p.team)+'’s first: '+placesText(p.win)+' with a win, '+placesText(p.lose)+' with a loss.')),opponent?h('small',null,'Decides who you could play in Week '+(game.week+1)+'.'):null))):Note('None. No other open game moves a pick you hold or sets your next opponent.'));
}
export function MyStakes(view){
 const side=sideOf(view,view.me);if(!view.current||!view.sides||!side)return null;
 return Section({id:'po-stakes',title:'My Stakes',children:h('div',{class:'po-stakes'},gamesLeft(view,side,pathOf(view,view.me)),finish(view,side),prizesBox(view,side),picks(view),watch(view))});
}
/** A past season's own first, beside the champion: earned, held, used. */
export function PastPick(view){
 const row=view.me?draftRows(view,Infinity).find(r=>r.team===view.me):null;if(!row)return null;
 const used=view.nextTeams?.[row.usedBy]?.name??NOT_SAVED;
 return h('p',{class:'po-pastpick'},'Your season earned pick '+placesText(row.places)+' in '+view.draft.year+'. '+(row.usedBy===view.meNext?'You used it':used+' used it')+(row.player?' on '+row.player.name:'')+'.');
}
export {ord};

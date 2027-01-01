// Game Day from the league's own data: the week's scores, both lineups, the owner's draft, the scoreboard and the brackets.
// It draws at once from what the page already read, asks for the rest, and draws again only when something new came back.
import {ownOr,your} from '../kit/own.js';
import {h} from '../../lib/dom.js';
import {TIERS} from '../../core/tier.js';
import {snapshotDateLabel} from '../../format/index.js';
import {etClock} from '../../live/when.js';
import {weekReadDay,weeksText} from './as_of.js';
import {FromRead,keepView} from '../kit/kit.js';
import {connected,heldRead,liveRead} from '../kit/act.js';
import {whenDialogsClose} from '../dialog/dialog.js';
import {keepPlace} from '../../lib/keep_place.js';
import {Segmented} from '../controls/controls.js';
import {projectedNote} from '../player/parts.js';
import {bioOf} from '../../data/player_stats.js';
import {openScoringRules} from '../player/points_earned.js';
import {currentWeek,lastWeek,isFinal,lineupsOf,fname} from '../league/season_model.js';
import {lineupsTitle} from '../league/result_label.js';
import {Playoffs} from '../game_day/playoffs/playoffs.js';
import {teamWeek} from '../game_day/matchup.js';
import {PlayoffStrip} from '../game_day/playoff_strip.js';
import {WeekPicker,freshness} from '../game_day/head.js';
import {weekModel,kickoffText,kindsText,POSITIONS,divisions} from '../game_day/week_model.js';
import {ScoreBand,PinnedScores,ScoresNotice} from '../game_day/score_band.js';
import {isPhone} from '../../core/screen_size.js';
import {Lineup} from '../game_day/lineup_table.js';
import {editing,changesFor} from '../game_day/draft.js';
import {Tools,Callouts,NotStarting,UnsavedBar,nextLock} from '../game_day/editor.js';
import {PickDialog} from '../game_day/picker.js';
import {lineupAttention} from '../game_day/lineup_state.js';
import {StillToPlay,Compare,Hindsight} from '../game_day/around.js';
import {NflGames} from '../game_day/nfl_week.js';
import {PrimeTime} from '../game_day/prime_time.js';
import {PrimePage,freshUi} from '../game_day/prime/page.js';
import {ReplayPage} from '../game_day/prime/replay_page.js';
import {liveWorld} from '../game_day/prime/live.js';
import {visits} from '../game_day/prime/away.js';
import {AlertLine} from '../game_day/prime/alert_line.js';
import {openPointsEarned} from '../player/points_earned.js';
import {sectionHref} from '../kit/kit.js';
import {openBox} from '../game_day/nfl_week.js';
import {Scoreboard} from '../game_day/scoreboard.js';
import {WeeksAhead} from '../game_day/weeks_ahead.js';
import {LaterWeek,OtherWeeks,laterEdit,laterNeeds} from '../game_day/later_week.js';
import {Section,HeadshotsOption,remaining,plural,one} from '../game_day/bits.js';
import {statisticsBook} from '../../data/statistics_model.js';
import {adjustedBefore} from '../../data/matchups.js';
export {currentWeek};
export const GAME_DAY_SECTIONS=Object.freeze(['My Matchup','Prime Time','Scoreboard','Playoffs']);
const said=text=>h('p',{class:'gd-soft'},text);
const primeUi=freshUi();   // what is picked on Prime Time; kept for the visit
let primePage=null;        // the page itself, for one owner's week, so a new score never rebuilds the list he is reading
const folds={},folded=new Set();                      // which blocks are folded; kept for the visit
const kept=new Map(),keyOf=(name,args)=>[name,args.playerId??args.ids,args.week].join(':');   // the newest answer to each read, for a page that is drawn again before it asks
/** What each defense has given up allowing for who it has faced, from the box scores saved with the app; worked out once a week. */
let level=null;const leveled=(index,week)=>{const book=index&&statisticsBook();if(!book)return null;if(level?.week!==week)level={week,data:adjustedBefore(book,index,week)};return level.data;};
const read=(name,args={})=>{if(!connected())return null;const now=heldRead(name,args);return now?.data?now:kept.get(keyOf(name,args))??now;};
// Room for the page itself, not the window: an open player panel narrows it.
const sizeOf=w=>w<700?'phone':w<960?'compact':'wide',splitAt=1132;   // the bench stands beside the lineup from splitAt up
let size=null,split=true,alarm=null;
/** state: {week, later, opponent, pos, show, view, sort, open, pair, ahead, tab, allGames, prime, replay}. prime: 'league' or 'duel' on Prime Time; replay: its demonstration. later: a week still to come, on My Matchup only. set(change, focusKey) redraws the page with the change.
 *  head: the page's own top line (head.js), told which week is on screen and how fresh its scores are. */
export function VerifiedGameDay(snapshot,id,area,state,set,head=null){
 const host=h('div',{class:'gd-verified',dataset:{tier:TIERS.verified.id}}),last=lastWeek(snapshot),week=Math.min(Math.max(1,state.week??currentWeek(snapshot)),last),final=isFinal(snapshot,week);
 if(size===null){const w=globalThis.innerWidth??1440;size=sizeOf(w);split=w>=splitAt;}
 if(area==='Prime Time'&&state.replay){head?.show({picker:null,fresh:{text:'Week 16, played back',live:false}});host.dataset.size=size;watchSize();host.replaceChildren(ReplayPage({id,snapshot,back:h('a',{class:'gd-link',href:sectionHref('game-day','Prime Time')},'Back to this week')}));return host;}
 const needs=area==='Playoffs'?[['games',{week:currentWeek(snapshot)}],...(snapshot.seeds?[]:[['league',{}]])]:[...(final?[]:[['rosters',{}],['games',{week}]]),...(area==='Scoreboard'?[['league',{}]]:area==='My Matchup'||!final?[['nflGames',{}],['allowed',{week:currentWeek(snapshot)}],...(final?[]:[['gameNotes',{week}]])]:[]),...(area!=='Scoreboard'?[['nflBoard',{week}]]:[])];
 const loaded=()=>needs.map(([n,a])=>read(n,a)?.data??null);
 function draw(focus=null){
  if(alarm)clearTimeout(alarm);
  const fill=()=>{const next=[view()].flat(Infinity).filter(Boolean),stay=next.find(n=>n.parentNode===host&&n===primePage?.page.node);
   // Prime Time's own page stays where it is while the rest is drawn around it: taking it out would close an open menu
   if(stay){for(const n of [...host.childNodes])if(n!==stay)n.remove();const k=next.indexOf(stay);stay.before(...next.slice(0,k));stay.after(...next.slice(k+1));}else host.replaceChildren(...next);host.dataset.size=size;host.dataset.split=String(split);};
  if(focus===null){keepPlace(host,null,fill,()=>document.getElementById('gd-week'));return toProblem();}   // whatever had focus has it again, a player's name too, and open notes stay open
  fill();const on=find(focus)??document.getElementById('gd-week');on?.focus();clearOfBar(on);
 }
 // The unsaved-changes bar appears at the bottom of the window: it must not cover the control that was just used.
 const clearOfBar=on=>{const bar=host.querySelector('.gd-unsaved');if(!bar||!on||bar.contains(on))return;const under=on.getBoundingClientRect().bottom+8-bar.getBoundingClientRect().top;if(under>0&&on.getBoundingClientRect().top<innerHeight)scrollBy({top:under,behavior:'instant'});};
 const find=key=>host.querySelector('[id="'+CSS.escape(key)+'"]:not([disabled]),[data-fk="'+CSS.escape(key)+'"]:not([disabled])');
 let state_of=null,onScreen=null,primeTop=null;
 // An alert opened this page: once the lineup is here, go to the first spot that needs fixing. Once only.
 const toProblem=()=>{
  if(!state.fix||!onScreen)return;const look=lineupAttention(onScreen.ids,onScreen.ctx),hurt=[...look.bye,...look.out,...look.doubtful].map(p=>p.id),key=onScreen.check.empty[0]??Object.keys(onScreen.slots??{}).find(k=>hurt.includes(onScreen.slots[k]));
  state.fix=false;keepView('game-day','My Matchup');if(key)setTimeout(()=>{const spot=document.getElementById('gd-slot-'+key);spot?.scrollIntoView({block:'center'});spot?.focus({preventScroll:true});});
 };
 const ask=async(force=false)=>{
  const before=loaded(),answers=await Promise.all(needs.map(([n,a])=>liveRead(n,a,force?{force}:undefined)));
  needs.forEach(([n,a],i)=>{if(answers[i])kept.set(keyOf(n,a),answers[i]);});   // even an answer with nothing in it: the reads themselves already keep an earlier copy when an update fails
  state_of=answers[needs.findIndex(([n])=>n==='rosters')]??null;asked=true;
  const after=loaded();if(host.isConnected&&(first||force||after.some((v,i)=>v!==before[i])))whenDialogsClose(()=>{if(host.isConnected)draw();});first=false;
 };
 let asked=!connected(),first=!final;
 // Reads only one part of a view needs (a later week's lineup, one player's games), asked once for this page when that part is drawn. answered: what came back, good or not.
 const extra=new Map();
 const askFor=(needs,force=false)=>{
  const list=needs.filter(([n,a])=>force||!extra.has(keyOf(n,a)));if(!list.length||!connected())return;for(const [n,a] of list)if(!extra.has(keyOf(n,a)))extra.set(keyOf(n,a),null);
  Promise.all(list.map(([n,a])=>liveRead(n,a,force?{force}:undefined))).then(answers=>{list.forEach(([n,a],i)=>{const r=answers[i]??{state:'failed',data:null,readAt:null,why:''};extra.set(keyOf(n,a),r);kept.set(keyOf(n,a),r);});if(host.isConnected)whenDialogsClose(()=>{if(host.isConnected)draw();});});
 };
 /** Jersey numbers for the players Prime Time shows, from the same read the Player Profile uses. */
 const bios=ids=>{const need=['playerBios',{ids:[...ids].sort((a,b)=>a-b).slice(0,80).join(',')}];if(ids.length)askFor([need]);const got=ids.length?answered(...need)?.data?.players??null:null;return x=>bioOf(got?.[x]??null);};
 const answered=(n,a)=>extra.get(keyOf(n,a))??(extra.has(keyOf(n,a))?read(n,a):null);
 function view(){
  const open=w=>set({week:w,later:null,opponent:null,open:null},'gd-week'),told=(m,shown=week,go=open,current=null)=>head?.show({picker:{snapshot,week:shown,last,onWeek:go,current},fresh:freshness({snapshot,model:m,area})});
  if(area==='Playoffs'){const league=divisions(snapshot,read('league')?.data??null);
   return [Playoffs(snapshot,id,{games:read('games',{week:currentWeek(snapshot)})?.data??null,divisions:league?Object.fromEntries(league.flatMap(d=>d.ids.map(x=>[x,d.name]))):null,head}),About(null)];}
  const rosters=read('rosters'),games=read('games',{week}),board=read('nflBoard',{week}),model=weekModel({snapshot,week,rosters:rosters?.data??null,games:games?.data??null,board:board?.data??null}),mine=teamWeek(snapshot,id,week),me=model.team(id);
  const opponents=model.opponents(id),opponent=opponents.includes(state.opponent)?state.opponent:opponents[0]??null,facts={allowed:read('allowed',{week:currentWeek(snapshot)})?.data??null,notes:read('gameNotes',{week})?.data??null,adjusted:area==='My Matchup'&&!final?leveled(model.index,currentWeek(snapshot)):null};
  const redraw=focus=>draw(focus);if(area!=='My Matchup')told(model);
  const lastPlayed=[...Array(last)].map((_,i)=>last-i).find(w=>w!==week&&lineupsOf(snapshot,w).some(r=>r.franchiseId===id)),go=lastPlayed?h('button',{type:'button',class:'ubtn',id:'gd-last',on:{click:()=>open(lastPlayed)}},your(id,'See your Week')+' '+lastPlayed+' lineup'):null;
  // draw again when the next kickoff passes, so a lock never waits for the next refresh
  const kicks=Object.values(model.games??{}).map(g=>g.kickoff*1000).filter(k=>k>model.now),wait=kicks.length?Math.min(...kicks)-model.now:null;
  if(wait!==null)alarm=setTimeout(()=>{if(host.isConnected)whenDialogsClose(()=>{if(host.isConnected)draw();});},Math.min(wait+1000,21600000));   // a kickoff more than 6 hours off: drawn again then, which sets the next one
  const now=rosters?.data?.week??null,goWeek=w=>set({tab:'week',opponent:null,...(now!==null&&w>now?{later:w}:{week:w,later:null})},'gd-week');
  const toWeek=(w,label)=>h('button',{type:'button',class:'ubtn pri',id:'gd-to-week',on:{click:()=>goWeek(w)}},label);
  /** Why there is no lineup here, when there isn't one. */
  const missing=()=>{
   if(final)return [said('No lineup is recorded for Week '+week+'.'),go];
   if(!connected())return [said('Lineups and kickoff times for Week '+week+' aren’t available here yet. Set yours on the MFL site.'),go];
   if(!asked)return FromRead({read:{state:'loading'},what:'this week’s lineups'});
   const r=rosters?.data?{...rosters,state:'ready'}:state_of??rosters,again=()=>h('button',{type:'button',class:'ubtn sm',id:'gd-again',on:{click:()=>ask(true)}},'Try again');
   return FromRead({read:r,what:'this week’s lineups',onRetry:()=>ask(true),ready:data=>!Number.isInteger(data.week)?[h('p',{class:'gd-soft',role:'status'},'MFL’s current week couldn’t be confirmed, so no lineup is shown.'),again()]
    :data.week<week?[said('Week '+week+' hasn’t come yet.'),toWeek(week,your(id,'Set your Week')+' '+week+' lineup')]:data.week!==week?[said('MFL is on Week '+data.week+' now.'),go]:[said('The Week '+week+' lineup for '+fname(id)+' isn’t available right now.'),again()]});
  };
  const edit=me.known&&!final?editing(model,id):null;if(edit&&!edit.stuck&&['stale','failed'].includes(rosters?.state))edit.asOf=rosters.readAt;onScreen=edit&&!edit.stuck?edit:null;const finish=edit?.finish??me.finish,ahead=area==='My Matchup'&&state.tab==='ahead',prime=area==='Prime Time';
  const pick=edit&&!edit.stuck?(s,line,opener)=>PickDialog({model,edit,slot:s,line,opener,...facts,redraw}):null;
  const seg=(name,label,list,value,change)=>Segmented({name,label,options:list.map(([v,t])=>({id:v,label:t})),value,onChange:v=>{if(v!==value)change(v);}});
  // three small choices the design doesn't draw, kept quiet at the end of the filter row: photos, projected remaining and the order
  const quiet=h('div',{class:'gd-options-row'},h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'gd-by-points',checked:state.order==='points',on:{change:e=>set({order:e.target.checked?'points':'spot'},'gd-by-points')}}),model.state==='live'||final?'Highest points first':'Highest projection first'),
   size==='phone'||final||model.state!=='live'?null:h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'gd-remaining',checked:remaining.on,on:{change:e=>{remaining.on=e.target.checked;draw('gd-remaining');}}}),'Projected remaining'),HeadshotsOption(()=>draw('gd-headshots')));
  const world=model.state!=='later'?liveWorld(model,board):null,news=area==='Prime Time'||!world?null:AlertLine({world,id,href:sectionHref('game-day','Prime Time'),onOpen:item=>{Object.assign(primeUi,{hold:item.key});set({prime:'league'});}});   // every Game Day page keeps this week's moments, so Prime Time has them when it is opened
  if(area==='Scoreboard')return [news,Scoreboard({notice:ScoresNotice(model),model,id,ui:state,set,size,league:read('league')?.data??null}),About(model)];
  if(state.primePair){primeUi.pair=state.primePair;state.primePair=null;}
  if(prime){const choice=state.prime??(model.state==='live'&&world?'league':'duel'),tops=h('div',{class:'gd-top pt-top'},world?seg('gd-prime','Prime Time view',[['league','The league'],['duel','My matchup']],choice,v=>set({prime:v},'gd-prime:'+v)):null,h('a',{class:'gd-link',id:'gd-replay',href:sectionHref('game-day','Prime Time')+'/replay'},'Watch the Week 16 demonstration'));
   if(world&&choice==='league'){
    const boardGame=g=>world.games().find(x=>x.id===g.id)?.board??null,facts={snapshot,bios,onBox:board?.data?(g,opener)=>boardGame(g)&&openBox({model,ids:[id,opponent].filter(Boolean),game:boardGame(g),opener}):null,
     onPoints:(x,opener)=>{const p=model.teams.map(t=>t.lines.get(x)).find(Boolean)??{...world.people[x],points:world.points(x),state:null};openPointsEarned({playerId:x,name:p.name,week,official:p.points,live:['playing','over'].includes(p.state),pos:p.pos,opener});},
     quiet:()=>model.scores.state==='none'?'MFL’s live scores can’t be read right now.':model.state==='live'?'Watching MFL’s scores. The next change shows here.':kicks.length?'The first kickoff is '+kickoffText(Math.min(...kicks))+'.':'The games haven’t started.',empty:(w,u)=>u.game||u.pair||u.filter!=='all'||u.big?'Nothing yet for this choice.':model.state==='live'?'Score changes show here from now on, as MFL reports them.':'Score changes show here once games begin.'};
    if(primePage?.id!==id||primePage.week!==week)primePage={id,week,page:PrimePage({ui:primeUi,id,visit:{...visits(id),live:true},...facts})};const page=primePage.page;page.show(world,facts);return [ScoresNotice(model),tops,page.node,About(model),edit&&!edit.stuck?UnsavedBar({model,id,edit,redraw}):null];
   }
   primeTop=tops;}
  const band=ahead?null:prime?PrimeTime({model,id,opponent,onOpponent:(o,f)=>set({opponent:o},f),bios}):ScoreBand({model,id,mine,opponent,finish,onOpponent:(o,f)=>set({opponent:o},f)});
  const lock=edit&&!edit.stuck?nextLock(edit):null,bar=edit&&!edit.stuck?UnsavedBar({model,id,edit,redraw}):null;
  const pin=band?PinnedScores({model,id,opponent,watch:band,note:lock?'Next kickoff '+kickoffText(lock):edit&&model.games&&edit.ids.length===18?'All starters locked':null,unsaved:edit?.changes,onOpponent:(o,f)=>set({opponent:o},f)}):null;
  const pos=['All',...POSITIONS].includes(state.pos)?state.pos:'All',them=opponent?model.team(opponent):null,both=Boolean(them?.known),onlyThem=!me.known&&both;
  const filter=(label=>size==='phone'?h('label',{class:'gd-pos-pick'},h('span',null,label),h('select',{class:'field',id:'gd-pos','aria-label':label,on:{change:e=>set({pos:e.target.value},'gd-pos')}},['All',...POSITIONS].map(p=>h('option',{value:p,selected:p===pos},p==='All'&&isPhone()?'All positions':p))))
   :seg('gd-pos',label,['All',...POSITIONS].map(p=>[p,p]),pos,v=>set({pos:v},'gd-pos:'+v)))('Position');
  // a draft with no lineup to show it on is kept, and said
  const waiting=()=>{const n=edit?0:changesFor(id,week);return n?h('p',{class:'gd-callout is-warn',role:'status'},h('b',null,plural(n,'unsaved change')+' kept.'),' The lineup didn’t load, so they can’t be shown or checked until it does.'):null;};
  const lineupTitle=final?lineupsTitle(snapshot,week,opponent?2:1):ownOr(id,'My lineup','Lineup');
  const lineup=()=>{
   if(!me.known&&!both)return [waiting(),missing()];
   const unprojected=!final&&edit?edit.ids.map(x=>edit.line(x)).filter(p=>p&&p.game&&p.proj===null&&p.finish===null&&p.state==='notStarted'&&!p.injury):[];
   return [edit&&!edit.stuck?Tools({model,edit,redraw,title:lineupTitle}):null,edit&&!edit.stuck?Callouts({model,id,edit,redraw,retry:()=>ask(true)}):edit?.stuck?said('This lineup couldn’t be matched to its spots, so it can’t be changed here. Set it on MFL.'):null,
    h('div',{class:'gd-bar'},filter,size==='phone'&&both&&me.known?seg('gd-show','Opponent',[['both','Both teams'],['mine','Only mine']],state.show==='mine'?'mine':'both',v=>set({show:v},'gd-show:'+v)):null,size==='phone'?null:quiet),
    Lineup({order:state.order,model,mine:onlyThem?them:me,theirs:onlyThem?null:them?.known?them:null,edit:onlyThem?null:edit?.stuck?null:edit,pos,size,allowed:facts.allowed,adjusted:facts.adjusted,folded,show:state.show==='mine'?'mine':'both',onPick:onlyThem?null:pick,redraw}),
    final?h('p',{class:'gd-foot'},model.pregame?'Above or below is against MFL’s projection from before each player’s kickoff.':'Above or below projection: Not available. MFL’s projections from before kickoff weren’t kept for this week.'):h('p',{class:'gd-foot'},unprojected.length?'No projection for '+kindsText(unprojected.map(p=>p.pos))+' ('+unprojected.map(p=>p.name).join(', ')+'): left out of the projected total, not counted as 0. ':null,'Earlier kickoffs fill the position spots, so Flex and Superflex stay open for late games.'),
    !final&&edit&&size==='wide'&&(!them||model.state==='before')?h('p',{class:'gd-foot'},'Opponent allows: where his opponent stands in points given up to his position. Adj. allows for who that defense has faced.'):null,size==='phone'?quiet:null,
    !me.known?said('The Week '+week+' lineup for '+fname(id)+' isn’t available right now.'):null,waiting(),them&&!them.known?said('The Week '+week+' lineup for '+fname(opponent)+' isn’t available right now.'):null];
  };
  const theirBench=()=>them?.known?NotStarting({model,team:them,edit:null,pos,folds,...facts,redraw,theirs:true}):null;
  const bench=()=>me.known?NotStarting({extra:theirBench(),model,team:me,edit:edit?.stuck?null:edit,pos,folds,...facts,redraw}):null;
  if(prime)return [ScoresNotice(model),primeTop,band,pin,!me.known&&!both?missing():null,About(model),bar];
  const late=!ahead&&!final&&now!==null?state.later>now&&state.later<=last?state.later:week>now?week:null:null,shownWeek=late??week;told(model,shownWeek,goWeek,now??currentWeek(snapshot));
  const stakes=!ahead&&late===null?PlayoffStrip(snapshot,id,mine.games,week):null,tabs=h('div',{class:'gd-top gd-lineup-top'},seg('gd-tab','View',[['week',opponent&&late===null?'Matchup':'Lineup'],['ahead','Weeks Ahead']],ahead?'ahead':'week',v=>set({tab:v},'gd-tab:'+v)),stakes);
  if(ahead){
   if(!asked&&!model.read)return [tabs,FromRead({read:{state:'loading'},what:your(id,'your roster')})];
   const base=model.read?model:weekModel({snapshot,week:rosters?.data?.week??currentWeek(snapshot),rosters:rosters?.data??null,games:null});
   return [tabs,OtherWeeks({id,shown:null,go:goWeek}),WeeksAhead({model:base,id,ui:state,set,lastWeek:last,size,onSet:goWeek})];
  }
  if(late!==null){
   const wants=laterNeeds(id,late);askFor(wants);
   const answers=Object.fromEntries(wants.map(([n,a])=>[n,answered(n,a)])),its=laterEdit({snapshot,id,week:late,rosters:rosters?.data??null,answers});
   return [tabs,OtherWeeks({id,shown:late,go:goWeek}),LaterWeek({id,week:late,...its,rosters:rosters?.data??null,answers,pos,filter:h('div',{class:'gd-bar'},filter),size,allowed:facts.allowed,folds,folded,redraw,retry:()=>askFor(wants,true)}),
    its.edit&&!its.edit.stuck?UnsavedBar({model:its.model,id,edit:its.edit,redraw}):null];
  }
  const sides=[id,opponent].filter(Boolean),still=me.known||both?StillToPlay(model,sides):null;
  const duo=h('div',{class:'gd-duo'},opponent?Compare(model,id,opponent):null,NflGames({model,ids:sides,board,results:read('nflGames')?.data??null,all:Boolean(state.allGames),onAll:()=>set({allGames:!state.allGames},'gd-nfl-all')}));
  // with nobody to face, the bench stands beside the lineup; with an opponent, his lineup does
  const main=Section({id:'lineup',className:edit&&!edit.stuck?'gd-lineup-sec':'',title:lineupTitle,note:final&&me.points!==null&&!opponent?one(me.points)+' points':null},lineup());
  return [band,pin,news,tabs,OtherWeeks({id,shown:week,go:goWeek}),ScoresNotice(model),h('div',{class:me.known&&!opponent?'gd-split':null},main,bench()),Hindsight(model,id,{answered,ask:connected()?askFor:null}),
   still?Section({id:'still',title:'Still to play'},still):null,duo,About(model,facts),bar];
 }
 function About(model,facts=null){
  const index=model?.index,projections=model&&!final&&model.projections?projectedNote(index):null;
  return h('details',{class:'gd-about',id:'gd-about'},h('summary',null,'About these numbers'),connected()?h('p',null,h('button',{type:'button',class:'ubtn sm','data-fk':'gd-rules',on:{click:e=>openScoringRules({opener:e.currentTarget})}},'UPS scoring rules')):null,said('Scores, results and starters are the ones MFL recorded'+(model&&final?'. Week '+week+' was read '+snapshotDateLabel(weekReadDay(snapshot,week)):'')+'.'+(model?.scores.readAt?' This week’s scores were read at '+etClock(model.scores.readAt)+'.':snapshot.live?'':' This page does not update on its own.')),
   model&&!final?[said('Projected finish is points so far plus what is left of MFL’s projection, by game time. It is used as MFL publishes it: a questionable or doubtful player’s counts in full, with his listing beside his name. A holdout’s counts in full too. One listed out or on injured reserve has none. A starter without a projection is counted as not known, never as 0.'),said('MFL can leave an injury listing up after the game it was for, so one from last week may still show here.'),model.pregame?null:said('Above or below projection for a finished game: Not available. It needs MFL’s projection as it stood before that player’s kickoff, and that isn’t kept yet.'),projections?said(projections):null]:null,
   model&&area==='My Matchup'?[said(final?'MFL records who started, not which spot each player filled. UPS arranges starters into spots, best scores first, for reading. A dash means MFL recorded no score.':'MFL records who started, not which spot each player fills. UPS puts the earliest kickoffs in the one-position spots and keeps Flex and Superflex for later games.'),
    index&&!final?said(index.through<1?'Averages fill in once a week is final.':'Average is the regular season, '+weeksText(1,index.regularThrough)+'. Last 4 weeks is his average over Weeks '+Math.max(1,index.through-3)+' to '+index.through+', playoffs included.'+(facts?.allowed?.from?' Opponent allows is '+(facts.allowed.prior?'the '+facts.allowed.season+' season, ':'')+weeksText(facts.allowed.from,facts.allowed.to)+'. 1st gives up the most to that position.':'')):null]:null);
 }
 watchSize();
 function watchSize(){if(typeof ResizeObserver==='undefined')return;const eye=new ResizeObserver(([e])=>{const w=e.contentRect.width,next=w?sizeOf(w):size;if(next!==size){size=next;if(area==='Playoffs'||state.replay)host.dataset.size=size;   // its own styles do the rest
  else if(host.isConnected)whenDialogsClose(()=>{if(host.isConnected)draw();});}if(w&&split!==w>=splitAt){split=!split;host.dataset.split=String(split);}});eye.observe(host);}
 draw();if(needs.length&&connected())ask();
 return host;
}

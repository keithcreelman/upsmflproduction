// Game Day from the league's own data: the week's scores, both lineups, the owner's draft, the scoreboard and the brackets.
// It draws at once from what the page already read, asks for the rest, and draws again only when something new came back.
import {h} from '../../lib/dom.js';
import {TIERS} from '../../core/tier.js';
import {snapshotDateLabel} from '../../format/index.js';
import {etClock} from '../../live/when.js';
import {weekReadDay,weeksText} from './as_of.js';
import {FromRead,sectionHref} from '../kit/kit.js';
import {connected,heldRead,liveRead} from '../kit/act.js';
import {whenDialogsClose} from '../dialog/dialog.js';
import {keepPlace} from '../../lib/keep_place.js';
import {Segmented} from '../controls/controls.js';
import {PhotosOption} from '../player/browse.js';
import {projectedNote} from '../player/parts.js';
import {openScoringRules} from '../player/points_earned.js';
import {currentWeek,lastWeek,isFinal,lineupsOf,fname} from '../league/season_model.js';
import {Playoffs} from '../game_day/playoffs/playoffs.js';
import {teamWeek,WeekPicker,Stakes} from '../game_day/matchup.js';
import {weekModel,kickoffText,POSITIONS} from '../game_day/week_model.js';
import {ScoreBand,PinnedScores,ScoresNotice} from '../game_day/score_band.js';
import {Lineup} from '../game_day/lineup_table.js';
import {editing,changesFor} from '../game_day/draft.js';
import {Tools,Callouts,NotStarting,PickDialog,UnsavedBar,nextLock} from '../game_day/editor.js';
import {StillToPlay,Compare,Hindsight} from '../game_day/around.js';
import {NflGames} from '../game_day/nfl_week.js';
import {PrimeTime} from '../game_day/prime_time.js';
import {Scoreboard} from '../game_day/scoreboard.js';
import {WeeksAhead,laterWeeks} from '../game_day/weeks_ahead.js';
import {LaterWeek,OtherWeeks,laterEdit,laterNeeds} from '../game_day/later_week.js';
import {Section,remaining,plural} from '../game_day/bits.js';
export {currentWeek};
export const GAME_DAY_SECTIONS=Object.freeze(['My Matchups','Lineup','Scoreboard','Playoffs']);
const said=text=>h('p',{class:'gd-soft'},text);
const folds={},folded=new Set();                      // which blocks are folded; kept for the visit
const kept=new Map(),keyOf=(name,args)=>[name,args.playerId,args.week].join(':');   // the newest answer to each read, for a page that is drawn again before it asks
const read=(name,args={})=>{if(!connected())return null;const now=heldRead(name,args);return now?.data?now:kept.get(keyOf(name,args))??now;};
// Room for the page itself, not the window: an open player panel narrows it.
const sizeOf=w=>w<700?'phone':w<1120?'compact':'wide';
let size=null,alarm=null;
/** state: {week, opponent, mode, pos, show, view, sort, open, ahead, tab, allGames}. set(change, focusKey) redraws the page with the change. */
export function VerifiedGameDay(snapshot,id,area,state,set){
 const host=h('div',{class:'gd-verified',dataset:{tier:TIERS.verified.id}}),last=lastWeek(snapshot),week=Math.min(Math.max(1,state.week??currentWeek(snapshot)),last),final=isFinal(snapshot,week);
 size??=sizeOf(globalThis.innerWidth??1440);
 const needs=area==='Playoffs'?([['games',{week:currentWeek(snapshot)}]]):[...(final?[]:[['rosters',{}],['games',{week}]]),...(area==='Scoreboard'?[['league',{}]]:area==='My Matchups'||!final?[['nflGames',{}],['allowed',{}],...(final?[]:[['gameNotes',{week}]])]:[]),...(area==='My Matchups'||area==='Lineup'&&!final?[['nflBoard',{week}]]:[])];
 const loaded=()=>needs.map(([n,a])=>read(n,a)?.data??null);
 function draw(focus=null){
  if(alarm)clearTimeout(alarm);
  const fill=()=>{host.replaceChildren(...[view()].flat(Infinity).filter(Boolean));host.dataset.size=size;};
  if(focus===null)return keepPlace(host,null,fill,()=>find('gd-week'));   // whatever had focus has it again, a player's name too, and open notes stay open
  fill();(find(focus)??find('gd-week'))?.focus();
 }
 const find=key=>host.querySelector('[id="'+CSS.escape(key)+'"]:not([disabled]),[data-fk="'+CSS.escape(key)+'"]:not([disabled])');
 let state_of=null;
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
 const answered=(n,a)=>extra.get(keyOf(n,a))??(extra.has(keyOf(n,a))?read(n,a):null);
 function view(){
  if(area==='Playoffs')return [Playoffs(snapshot,id,{games:read('games',{week:currentWeek(snapshot)})?.data??null}),About(null)];
  const rosters=read('rosters'),games=read('games',{week}),board=read('nflBoard',{week}),model=weekModel({snapshot,week,rosters:rosters?.data??null,games:games?.data??null,board:board?.data??null}),mine=teamWeek(snapshot,id,week),me=model.team(id);
  const opponents=model.opponents(id),opponent=opponents.includes(state.opponent)?state.opponent:opponents[0]??null,facts={allowed:read('allowed')?.data??null,notes:read('gameNotes',{week})?.data??null};
  const picker=WeekPicker(snapshot,week,last,(w,focus)=>set({week:w,opponent:null,open:null},focus),model.scores.state==='none'),redraw=focus=>draw(focus);
  const lastPlayed=[...Array(last)].map((_,i)=>last-i).find(w=>w!==week&&lineupsOf(snapshot,w).some(r=>r.franchiseId===id)),go=lastPlayed?h('button',{type:'button',class:'ubtn',id:'gd-last',on:{click:()=>set({week:lastPlayed,opponent:null},'gd-week')}},'See your Week '+lastPlayed+' lineup'):null;
  // draw again when the next kickoff passes, so a lock never waits for the next refresh
  const kicks=Object.values(model.games??{}).map(g=>g.kickoff*1000).filter(k=>k>model.now),wait=kicks.length?Math.min(...kicks)-model.now:null;
  if(wait!==null)alarm=setTimeout(()=>{if(host.isConnected)whenDialogsClose(()=>{if(host.isConnected)draw();});},Math.min(wait+1000,21600000));   // a kickoff more than 6 hours off: drawn again then, which sets the next one
  const now=rosters?.data?.week??null,goWeek=w=>{const change=w===now?{tab:'week',week:w,opponent:null}:{tab:'ahead',ahead:w};if(area==='Lineup')set(change,w===now?'gd-tab:week':'gd-ahead:'+w);else{set(change);location.hash=sectionHref('game-day','Lineup');}};
  const toWeek=(w,label)=>h('button',{type:'button',class:'ubtn pri',id:'gd-to-week',on:{click:()=>goWeek(w)}},label);
  /** Why there is no lineup here, when there isn't one. */
  const missing=()=>{
   if(final)return [said('No lineup is recorded for Week '+week+'.'),go];
   if(!connected())return [said('Lineups and kickoff times for Week '+week+' aren’t available here yet. Set yours on the MFL site.'),go];
   if(!asked)return FromRead({read:{state:'loading'},what:'this week’s lineups'});
   const r=rosters?.data?{...rosters,state:'ready'}:state_of??rosters,again=()=>h('button',{type:'button',class:'ubtn sm',id:'gd-again',on:{click:()=>ask(true)}},'Try again');
   return FromRead({read:r,what:'this week’s lineups',onRetry:()=>ask(true),ready:data=>!Number.isInteger(data.week)?[h('p',{class:'gd-soft',role:'status'},'MFL’s current week couldn’t be confirmed, so no lineup is shown.'),again()]
    :data.week<week&&area==='Lineup'?[said('Week '+week+' hasn’t come yet. Its lineup is set under Weeks Ahead.'),toWeek(week,'Set your Week '+week+' lineup')]:data.week<week?[said('Week '+week+' hasn’t come yet.'),toWeek(week,'Set your Week '+week+' lineup')]:data.week!==week?[said('MFL is on Week '+data.week+' now.'),go]:[said('The Week '+week+' lineup for '+fname(id)+' isn’t available right now.'),again()]});
  };
  if(area==='Scoreboard')return [h('div',{class:'gd-top'},picker),ScoresNotice(model),Scoreboard({model,id,ui:state,set,size,league:read('league')?.data??null}),About(model)];
  const edit=me.known&&!final?editing(model,id):null,finish=edit?.finish??me.finish,ahead=area==='Lineup'&&state.tab==='ahead',prime=area==='My Matchups'&&state.mode==='prime'&&(me.known||opponent);
  const pick=edit&&!edit.stuck?(s,line,opener)=>PickDialog({model,edit,slot:s,line,opener,...facts,redraw}):null;
  const options=h('div',{class:'gd-options-row'},prime||ahead?null:PhotosOption(()=>draw()),prime||ahead||size==='phone'||final||model.state!=='live'?null:h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'gd-remaining',checked:remaining.on,on:{change:e=>{remaining.on=e.target.checked;draw('gd-remaining');}}}),'Projected remaining'));
  const seg=(name,label,list,value,change)=>Segmented({name,label,options:list.map(([v,t])=>({id:v,label:t})),value,onChange:v=>{if(v!==value)change(v);}});
  const band=ahead?null:prime?PrimeTime({model,id,opponent,onOpponent:(o,f)=>set({opponent:o},f)}):area==='My Matchups'?ScoreBand({model,id,mine,opponent,finish,onOpponent:(o,f)=>set({opponent:o},f)}):null;
  const lock=edit&&!edit.stuck?nextLock(edit):null,bar=edit&&!edit.stuck?UnsavedBar({model,id,edit,redraw}):null;
  const pin=band?PinnedScores({model,id,opponent,watch:band,note:lock?'Next lock '+kickoffText(lock):null,unsaved:edit?.changes,onOpponent:(o,f)=>set({opponent:o},f)}):null;
  const pos=['All',...POSITIONS].includes(state.pos)?state.pos:'All',them=area==='My Matchups'&&opponent?model.team(opponent):null,both=Boolean(them?.known),onlyThem=!me.known&&both;
  const filter=(label=>size==='phone'?h('label',{class:'gd-pos-pick'},h('span',null,label),h('select',{class:'field',id:'gd-pos',on:{change:e=>set({pos:e.target.value},'gd-pos')}},['All',...POSITIONS].map(p=>h('option',{value:p,selected:p===pos},p==='All'?'All positions':p))))
   :h('div',{class:'research-presets',role:'group','aria-label':label},['All',...POSITIONS].map(p=>h('button',{type:'button',class:'ubtn sm','data-fk':'gd-pos:'+p,'aria-pressed':String(p===pos),on:{click:()=>set({pos:p},'gd-pos:'+p)}},p))))('Position');
  // a draft with no lineup to show it on is kept, and said
  const waiting=()=>{const n=edit?0:changesFor(id,week);return n?h('p',{class:'gd-callout is-warn',role:'status'},h('b',null,plural(n,'unsaved change')+' kept.'),' Your lineup didn’t load, so they can’t be shown or checked until it does.'):null;};
  const lineup=()=>{
   if(!me.known&&!both)return [waiting(),missing()];
   return [edit&&!edit.stuck?Tools({model,edit,redraw}):null,edit&&!edit.stuck?Callouts({model,id,edit,redraw,retry:()=>ask(true)}):edit?.stuck?said('This lineup couldn’t be matched to its spots, so it can’t be changed here. Set it on MFL.'):null,
    h('div',{class:'gd-bar'},filter,seg('gd-order','Order starters',[['spot','By spot'],['points',model.state==='live'||final?'By points':'By projection']],state.order==='points'?'points':'spot',v=>set({order:v},'gd-order:'+v)),size==='phone'&&both&&me.known?seg('gd-show','Show',[['mine','Mine'],['both','Both teams']],state.show==='both'?'both':'mine',v=>set({show:v},'gd-show:'+v)):null),
    Lineup({order:state.order,model,mine:onlyThem?them:me,theirs:onlyThem?null:them?.known?them:null,edit:onlyThem?null:edit?.stuck?null:edit,pos,size,allowed:facts.allowed,folded,show:state.show,onPick:onlyThem?null:pick}),
    !me.known?said('The Week '+week+' lineup for '+fname(id)+' isn’t available right now.'):null,waiting(),them&&!them.known?said('The Week '+week+' lineup for '+fname(opponent)+' isn’t available right now.'):null];
  };
  const theirBench=()=>them?.known?NotStarting({model,team:them,edit:null,pos,folds,...facts,redraw,theirs:true}):null;
  const bench=()=>me.known?NotStarting({extra:theirBench(),model,team:me,edit:edit?.stuck?null:edit,pos,folds,...facts,redraw}):null;
  if(area==='Lineup'){
   const tabs=h('div',{class:'gd-top'},seg('gd-tab','Lineup view',[['week','This week'],['ahead','Weeks Ahead']],ahead?'ahead':'week',v=>set({tab:v},'gd-tab:'+v)),ahead?null:picker,options);
   if(ahead){
    if(!asked&&!model.read)return [tabs,FromRead({read:{state:'loading'},what:'your roster'})];
    const base=model.read?model:weekModel({snapshot,week:rosters?.data?.week??currentWeek(snapshot),rosters:rosters?.data??null,games:null}),weeks=laterWeeks({model:base,id,picked:state.ahead,lastWeek:last}),shown=weeks?.shown.week??null;
    const cover=WeeksAhead({model:base,id,ui:state,set,lastWeek:last,size});if(shown===null)return [tabs,OtherWeeks({id,shown,go:goWeek}),cover];
    const wants=laterNeeds(id,shown);askFor(wants);
    const answers=Object.fromEntries(wants.map(([n,a])=>[n,answered(n,a)])),its=laterEdit({snapshot,id,week:shown,rosters:rosters?.data??null,answers});
    return [tabs,OtherWeeks({id,shown,go:goWeek}),cover,LaterWeek({id,week:shown,...its,rosters:rosters?.data??null,answers,pos,filter:h('div',{class:'gd-bar'},filter),size,allowed:facts.allowed,folds,folded,redraw,retry:()=>askFor(wants,true)}),
     its.edit&&!its.edit.stuck?UnsavedBar({model:its.model,id,edit:its.edit,redraw}):null];
   }
   return [tabs,OtherWeeks({id,shown:week,go:goWeek}),ScoresNotice(model),h('div',{class:me.known?'gd-split':null},Section({id:'lineup',title:'Week '+week+' lineup',note:final?me.points===null?null:me.points.toFixed(1)+' points':model.scores.state==='fresh'?'Scores read at '+etClock(model.scores.readAt):null},lineup()),bench()),Hindsight(model,id,{answered,ask:connected()?askFor:null}),About(model,facts),bar];
  }
  const top=h('div',{class:'gd-top'},picker,seg('gd-mode','My Matchups view',[['lineups','Lineups'],['prime','Prime Time']],prime?'prime':'lineups',v=>set({mode:v},'gd-mode:'+v)),options);
  const stakes=Stakes(snapshot,id,mine.games,week),still=me.known||both?StillToPlay(model,[id,opponent].filter(Boolean)):null,sides=[id,opponent].filter(Boolean);
  const under=[opponent?Compare(model,id,opponent):null,NflGames({model,ids:sides,board,results:read('nflGames')?.data??null,all:Boolean(state.allGames),onAll:()=>set({allGames:!state.allGames},'gd-nfl-all')})];
  if(prime)return [top,ScoresNotice(model),band,pin,stakes,!me.known&&!both?missing():null,...under,About(model),bar];
  return [top,OtherWeeks({id,shown:week,go:goWeek}),band,pin,ScoresNotice(model),stakes,Section({id:'lineups',title:opponent?'Lineups':'Your lineup',note:opponent?fname(id)+' and '+fname(opponent):null},lineup()),bench(),
   still?Section({id:'still',title:'Still to play',note:'Starters, by kickoff'},still):null,Hindsight(model,id,{answered,ask:connected()?askFor:null}),...under,About(model),bar];
 }
 function About(model,facts=null){
  const index=model?.index,projections=model&&!final&&model.projections?projectedNote(index):null;
  return h('details',{class:'gd-about',id:'gd-about'},h('summary',null,'About these numbers'),connected()?h('p',null,h('button',{type:'button',class:'ubtn sm','data-fk':'gd-rules',on:{click:e=>openScoringRules({opener:e.currentTarget})}},'UPS scoring rules')):null,said('Scores, results and starters are the ones MFL recorded'+(model&&final?'. Week '+week+' was read '+snapshotDateLabel(weekReadDay(snapshot,week)):'')+'.'+(model?.scores.readAt?' This week’s scores were read at '+etClock(model.scores.readAt)+'.':snapshot.live?'':' This page does not update on its own.')),
   model&&!final?[said('Projected finish is points so far plus what is left of MFL’s projection, by game time. It is used as MFL publishes it: a questionable or doubtful player’s counts in full, with his listing beside his name. A holdout’s counts in full too. One listed out or on injured reserve has none. A starter without a projection is counted as not known, never as 0.'),projections?said(projections):null]:null,
   model&&(area==='My Matchups'||area==='Lineup')?[said(final?'MFL records who started, not which spot each player filled. UPS arranges starters into spots, best scores first, for reading. A dash means MFL recorded no score.':'MFL records who started, not which spot each player fills. UPS puts the earliest kickoffs in the one-position spots and keeps Flex and Superflex for later games.'),
    index&&!final?said(index.through<1?'Averages fill in once a week is final.':'Average is the regular season, '+weeksText(1,index.regularThrough)+'. Last 4 is the last four scored games, through Week '+index.through+'.'+(facts?.allowed?.from?' Opponent allows is '+(facts.allowed.prior?'the '+facts.allowed.season+' season, ':'')+weeksText(facts.allowed.from,facts.allowed.to)+'. 1st gives up the most to that position.':'')):null]:null);
 }
 if(typeof ResizeObserver!=='undefined'){const eye=new ResizeObserver(([e])=>{const w=e.contentRect.width,next=w?sizeOf(w):size;if(next!==size){size=next;if(area==='Playoffs')host.dataset.size=size;   // its own styles do the rest
  else if(host.isConnected)whenDialogsClose(()=>{if(host.isConnected)draw();});}});eye.observe(host);}
 draw();if(needs.length&&connected())ask();
 return host;
}

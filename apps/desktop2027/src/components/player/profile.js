// The one player profile. Front Office, Game Day, Players, Market and search all open this same side panel:
//   openPlayerProfile(playerId, opener)   -> the dialog, or null when there is no league data or no such player (nothing opens)
// The buttons save a star or a comparison pick in this browser, go to a page, or start an action that fits the player through startAction
// (kit/act.js), which checks it and shows the review. What fits comes from Front Office's own list and the league's answer on free agents, never from here.
import {h} from '../../lib/dom.js';
import {franchise as viewingFranchise} from '../../core/app_state.js';
import {openDialog} from '../dialog/dialog.js';
import {DataTable} from '../table/table.js';
import {Button} from '../controls/controls.js';
import {Money} from '../money/money.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,contractText,positionText,acquisition,release,moveText,ROSTER_STATUS} from '../../data/player_index.js';
import {contractType,dateLabel,timeLabel,initialsOf,snapshotDateLabel,nflTeam} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {missingLine} from '../standings/as_of.js';
import {startAction,canStart,actionNote} from '../kit/act.js';
import {officeTeam} from '../../data/cap_team.js';
import {starts} from '../front_office/actions_tab.js';
import {AcquireButton,addsLine,watchAdds} from '../market/add.js';
import {tradeHref} from '../market/trade_math.js';
import {WeekStrip,WeekLegend,InjuryTag,TeamName,points,rankOf,projectedText,projectedNote,periodNote,freeAgentScores,watchlist,comparison,COMPARE_LIMIT} from './parts.js';

const TABS=['Overview','Performance','Game log','Contract','History'];
const pairs=entries=>h('dl',{class:'player-facts'},entries.filter(Boolean).map(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
const teamName=id=>franchiseById(id)?.name??'UPS franchise not identified';
const heading=(text,note)=>h('h3',{class:'player-h'},text,note?h('small',{class:'muted'},note):null);

export function injuryLine(p,date){
 const as=snapshotDateLabel(date);
 if(p.injury)return p.injury.status+' · '+[p.injury.detail??'injury not recorded',p.injury.expectedReturn?'expected back '+p.injury.expectedReturn:null].filter(Boolean).join(' · ')+' · MFL injury list, '+as;
 if(p.injuryRead===null)return 'MFL’s injury list isn’t available';
 return p.injuryRead?'Not on MFL’s injury list, '+as:'Injury listings cover players on UPS rosters only';
}
/** Weeks without a score, in words. Null when there is nothing to explain. */
export function coverageLine(p,through){
 const weeks='Weeks 1–'+through;
 if(p.fullSeason)return !p.games?'No scores in '+weeks+'.':p.gaps?'In '+weeks+', MFL has no score for him in '+p.gaps+(p.gaps===1?' week':' weeks')+(p.bye?' besides the bye.':'. His bye may be one of them.'):null;
 if(!p.games)return 'No UPS scores in '+weeks+'. Scores are kept only for weeks a player is on a UPS active roster.';
 if(!p.gaps)return null;
 return 'In '+weeks+', '+p.gaps+(p.gaps===1?' week has':' weeks have')+' no UPS score, so the total can be lower than his full season. Scores are kept only for weeks a player is on a UPS active roster.';
}
function overview(p,index){
 const c=p.contract,line=coverageLine(p,index.regularThrough),now=index.projections;
 const box=(label,value,small)=>h('div',null,h('small',{class:'player-box-label'},label),h('strong',null,value),h('small',{class:'muted'},small));
 return [
  h('p',{class:'player-injury'+(p.injury?' listed':'')},h('b',null,'Injury: '),injuryLine(p,index.injuriesDate)+'.'),
  h('div',{class:'player-metrics'},
   box(index.season+' points',points(p.points),p.pointsRank?'Points rank '+rankOf(p.pointsRank,p.pos):'Not ranked'),
   now?box('Projected',projectedText(p.projected),'Week '+now.week+(p.projected==null?' · MFL has none':' · MFL’s estimate')):null,
   box('Points per game',points(p.ppg),p.ppgRank?'PPG rank '+rankOf(p.ppgRank,p.pos):p.games>=index.ppgMinimum?'Not ranked':'PPG rank needs '+index.ppgMinimum+' games'),
   box('Games',String(p.games),p.fullSeason?'weeks with a score':'weeks with a UPS score'),
   box(index.season+' salary',c?Money({value:c.currentSalary}):p.franchiseId?Money({value:null}):'None',c?contractText(c)+' · through '+c.endSeason:p.franchiseId?'Contract not recorded':'Free agent')),
  h('p',{class:'muted cap'},periodNote(index)),
  heading('Weeks 1–'+index.through,p.pos&&!p.fullSeason?'weekly finish among '+p.pos+'s who were on a UPS active roster':null),WeekStrip(p),WeekLegend(),line?Note(line):null,p.fullSeason?Note(freeAgentScores(index)+(index.basis==='everyone'?'':' Weekly finishes and ranks count only weeks on a UPS active roster.')):null,now?Note(projectedNote(index)):null].filter(Boolean);
}
function performance(p,index){
 const played=p.finishes.filter(f=>f.points!==null);
 if(!played.length)return [Note(coverageLine(p,index.regularThrough))];
 const best=played.reduce((a,b)=>b.points>a.points?b:a),worst=played.reduce((a,b)=>b.points<a.points?b:a),top=n=>played.filter(f=>f.place!==null&&f.place<=n).length;
 const placed=played.every(f=>f.place!==null),weeks='Weeks 1–'+index.through,week=f=>points(f.points)+' · Week '+f.week,of=n=>n+' of '+played.length+' games';
 return [heading('Regular season','Weeks 1–'+index.regularThrough),pairs([['Points per game',points(p.ppg)],['Points rank',rankOf(p.pointsRank,p.pos)],['PPG rank',p.ppgRank?rankOf(p.ppgRank,p.pos):p.games>=index.ppgMinimum?'Not ranked':'Needs '+index.ppgMinimum+' games']]),
  heading('Every finished week',weeks),pairs([['Last 4 games',points(p.lastFour)+(p.lastFourGames<4?' · '+p.lastFourGames+(p.lastFourGames===1?' game':' games'):'')],['Best week',week(best)],['Lowest week',week(worst)],
   p.pos&&placed?['Top 12 finishes',of(top(12))]:null,p.pos&&placed?['Top 24 finishes',of(top(24))]:null]),
  Note(index.basis==='everyone'?'Ranks compare every player at the position with a score.':'Ranks compare UPS scores only: players at the position with at least one week on a UPS active roster.'+(placed?'':' His other weeks aren’t ranked.'))];
}
function gameLog(p,index){
 const rows=[...p.finishes.map((f,i)=>({...f,lineup:p.lineups[i]})),...p.later],line=coverageLine(p,index.regularThrough);
 return [DataTable({caption:'Weekly fantasy points for '+playerName(p),columns:[
   {key:'week',label:'Week',id0:true,num:true,sortable:true},
   {key:'points',label:'Points',num:true,sortable:true,render:r=>r.bye?'Bye':points(r.points)},
   {key:'place',label:'Weekly finish',num:true,sortable:true,render:r=>r.place==null?h('span',{class:'muted'},r.later?'Not ranked yet':'None'):r.place+' of '+r.of},
   {key:'team',label:'UPS team',render:r=>r.lineup?teamName(r.lineup.franchiseId):h('span',{class:'muted'},'Not on an active roster')},
   {key:'used',label:'Lineup',render:r=>r.lineup?(r.lineup.started?'Started':'Bench'):h('span',{class:'muted'},'None')}
  ],rows,sort:{key:'week',dir:'desc'},tableClass:'player-log'}),line?Note(line):null,index.missing?Note(missingLine(index)+'.'+(p.later.length?' His own score is shown as his UPS team recorded it.':'')):null];
}
function contract(p,index){
 const c=p.contract;
 if(!c)return [Note(p.franchiseId?'MFL has no contract recorded for this player.':'Free agent. No UPS contract.')];
 const type=contractType(c.contractStatus),years=c.salarySchedule.map((salary,i)=>({year:index.season+i,salary}));
 return [DataTable({caption:'Salary by season for '+playerName(p),columns:[{key:'year',label:'Season',id0:true},{key:'salary',label:'Salary',num:true,render:r=>r.salary===null?h('span',{class:'muted'},r.year>c.endSeason?'No contract':'Not recorded'):Money({value:r.salary})}],rows:years}),
  pairs([['Contract',[type.label,...type.modifiers.map(m=>m.toLowerCase())].join(' · ')],['Years left',String(c.remainingYears)],['Final season',String(c.endSeason)],['Total contract value',Money({value:c.tcv})],
   ['Average annual value',c.aavSegments.length?h('span',null,c.aavSegments.map((v,i)=>[i?' / ':null,Money({value:v})])):'Not recorded'],
   ['Guarantee on file',c.guaranteeAmbiguous?'More than one amount is recorded':c.recordedGuarantee===null?'Not recorded':Money({value:c.recordedGuarantee})]]),
  Note('From MFL, '+snapshotDateLabel(index.contractsDate)+'. The guarantee on file is the original amount, not what a cut would cost today.')];
}
function history(p){
 // A trade is logged from the team that entered it: "added" came to that team, "removed" went to its partner.
 const route=m=>m.side==='added'?teamName(m.partnerId)+' to '+teamName(m.franchiseId):teamName(m.franchiseId)+' to '+teamName(m.partnerId);
 const rows=p.moves.map(m=>({at:m.at,what:m.kind==='trade'?'Trade':moveText(m),team:m.kind==='trade'?route(m):teamName(m.franchiseId),amount:m.amount,note:m.byCommissioner&&m.kind!=='commissioner'?'Entered by the commissioner':null}));
 return rows.length?[DataTable({caption:'This season’s moves for '+playerName(p),tableClass:'dt-text',columns:[{key:'at',label:'Date',id0:true,render:r=>[dateLabel(r.at*1000),h('small',{class:'muted gd-block'},timeLabel(r.at*1000))]},{key:'what',label:'Move',render:r=>[r.what,r.note?h('small',{class:'muted gd-block'},r.note):null]},{key:'team',label:'UPS team'},{key:'amount',label:'Amount',num:true,render:r=>r.amount===null?h('span',{class:'muted'},'None listed'):Money({value:r.amount})}],rows}),Note('This season’s moves only.')]
  :[Note('No moves this season.')];
}
function ownerLine(p,mine){
 if(!p.franchiseId){
  const cut=release(p);
  return h('div',{class:'player-owner'},h('strong',null,'Free agent'),h('span',{class:'muted'},cut?'released by '+teamName(cut.franchiseId)+' '+dateLabel(cut.at*1000):'not on a UPS roster'));
 }
 const got=acquisition(p);
 return h('div',{class:'player-owner'},TeamName(p.franchiseId),h('span',{class:'muted'},[mine?'your player':null,ROSTER_STATUS[p.rosterStatus]?.toLowerCase(),got?(got.kind==='trade'?'acquired by trade':moveText(got).toLowerCase())+' '+dateLabel(got.at*1000):null].filter(Boolean).join(' · ')));
}
const LONG={extend:x=>'Extend '+x.label,mym:x=>'Mid-year deal, '+x.label};
/** What the viewing team can start for its own player now: Front Office's buttons, with the ones that ask a length spelled out. */
export function ownActions(snapshot,franchiseId,playerId){
 if(!snapshot.contracts)return [];
 const team=officeTeam(snapshot,franchiseId),row=team.rows.find(r=>r.id===String(playerId));
 return (row?.actions??[]).filter(a=>a.state==='now').flatMap(a=>starts(row,a,team.season).map(x=>({...x,label:LONG[a.key]?.(x)??x.label})));
}
export function openPlayerProfile(playerId,opener,{snapshot=LOCAL_STANDINGS,onClose}={}){
 const index=playerIndex(snapshot),p=index?.byId.get(String(playerId));
 if(!p)return null;
 const me=viewingFranchise().id,mine=p.franchiseId===me,watch=watchlist(me),picks=comparison(me);
 let tab=TABS[0],sheet;
 const status=h('p',{role:'status',class:'muted cap player-status'});
 const watchBtn=Button({label:'',onClick:()=>{watch.toggle(p.id);paint();status.textContent=watch.has(p.id)?'Added to your watchlist in this browser.':'Removed from your watchlist.';}});
 const compareBtn=Button({label:'',onClick:()=>{
  if(picks.has(p.id)){picks.remove(p.id);status.textContent='Removed from Compare.';}
  else status.textContent=picks.add(p.id)?'Added to Compare on the Players page.':'Compare holds '+COMPARE_LIMIT+' players. Remove one first.';
  paint();
 }});
 const paint=()=>{const w=watch.has(p.id),c=picks.has(p.id);watchBtn.textContent=w?'★ Watching':'☆ Watch';watchBtn.setAttribute('aria-pressed',String(w));compareBtn.textContent=c?'✓ In Compare':'+ Compare';compareBtn.setAttribute('aria-pressed',String(c));};
 const go=(label,href)=>h('a',{class:'ubtn',href,on:{click:()=>{sheet.close('go');if(location.hash===href){history.replaceState(null,'');dispatchEvent(new HashChangeEvent('hashchange'));}}}},label+' →');
 const {row:actionRow,note:actionLine}=actionsFor();
 function actionsFor(){
  const note=h('p',{class:'muted cap player-action-note',id:'player-action-note'},actionNote(me));let buttons=[];
  if(mine)buttons=ownActions(snapshot,me,p.id).map(x=>h('button',{type:'button',class:'ubtn','aria-label':x.label+': '+playerName(p),'aria-describedby':note.id,disabled:!canStart(me),on:{click:async e=>{
   const dialog=await startAction({id:x.id,args:x.args,estimate:x.estimate,opener:e.currentTarget});if(!dialog)return;
   const close=dialog.close;dialog.close=reason=>{close(reason);if(LOCAL_STANDINGS!==snapshot)sheet.close('go');};   // the league was read again, so what this panel shows is old
  }}},x.label));
  else if(!p.franchiseId){
   const b=AcquireButton({snapshot,franchiseId:me,player:p,describedBy:note.id,className:'ubtn pri'});buttons=[b.node];
   watchAdds(r=>{b.set(r);note.textContent=[actionNote(me),addsLine(r)].filter(Boolean).join(' ');});
  }
  const trade=p.franchiseId?go(mine?'Offer in a trade':'Offer a trade',tradeHref(p.franchiseId,p.id)):null;
  return {row:h('div',{class:'player-actions',role:'group','aria-label':'Actions for '+playerName(p)},buttons,trade),note:buttons.length?note:null};
 }
 const panel=h('section',{class:'player-panel'});
 const views={Overview:overview,Performance:performance,'Game log':gameLog,Contract:contract,History:history};
 const tabs=TABS.map(name=>h('button',{type:'button',class:'ubtn','aria-current':name===tab?'page':null,on:{click:()=>{tab=name;tabs.forEach((b,i)=>TABS[i]===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}}},name));
 const draw=()=>panel.replaceChildren(...[h('h3',{class:'sr-only'},tab),...views[tab](p,index)].filter(Boolean));
 paint();draw();
 sheet=openDialog({title:playerName(p),returnFocus:opener,size:'large',onClose,actions:[{label:'Close',variant:'pri'}],body:h('div',{class:'player-profile'},ownerLine(p,mine),
  h('div',{class:'player-actions'},watchBtn,compareBtn,mine?[go('Front Office','#/front-office'),go('Game Day','#/game-day')]:null),actionRow,actionLine,status,
  h('nav',{class:'fo-nav','aria-label':'Player profile sections'},tabs),panel)});
 // The shared dialog draws the title. This puts the initials, the position and NFL team, and a close button around it.
 const head=sheet.dialog.querySelector('.udlg-h'),title=head.firstElementChild;
 const who=h('p',{class:'player-who'},[positionText(p),p.team?nflTeam(p.team):p.noTeam?'No NFL team':p.franchiseId?'NFL team not listed':null,p.bye?'bye Week '+p.bye:null].filter(Boolean).join(' · '),' ',InjuryTag(p));
 head.replaceChildren(h('span',{class:'player-avatar','aria-hidden':'true'},initialsOf(playerName(p))),h('div',{class:'player-title'},title,who),h('button',{type:'button',class:'player-x','aria-label':'Close player profile',on:{click:()=>sheet.close('close')}},'×'));
 sheet.layer.classList.add('player-sheet-layer','player-real');
 return sheet;
}

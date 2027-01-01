import {followState} from '../core/view_state.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {VerifiedGameDay,GAME_DAY_SECTIONS,currentWeek} from '../components/standings/game_day_verified.js';
import {h} from '../lib/dom.js';
import {Head} from '../components/game_day/head.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {tabFor} from '../components/kit/own.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref,viewParts,keepView} from '../components/kit/kit.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {openDialog} from '../components/dialog/dialog.js';
import {dateTimeLabel,timeLabel,orNotAvailable} from '../format/index.js';
import {franchiseById} from '../data/sim_franchises.js';
import {gameModel,lineupRows,availablePlayers,projection} from '../data/sim_game_day.js';
import {halfUpText} from '../data/half_up.js';
const sampleSections=['My Matchup','Scoreboard','Playoffs'];
const drafts=new Map(),chosen=followState('game-day',new Map());   // staged sample lineups; the week and opponent picked during this visit
const fmt=n=>orNotAvailable(n,v=>halfUpText(v));
const player=p=>p?h('span',null,PlayerCell({name:p.name,pos:p.pos,team:p.team}),p.injury?h('small',{class:'state sample'},p.injury):null):'Empty slot';
const lock=p=>p?h('span',null,h('span',{class:'state '+(p.locked?'replay':'confirmed')},p.locked?'Locked':'Unlocked'),h('small',{class:'muted gd-block'},dateTimeLabel(p.kickoff))):'Not set';
// With league data in the build, every section is recorded data and the sample lineup is not offered at all.
function recordedGameDay(snapshot,franchise){
 const active=sectionFrom(GAME_DAY_SECTIONS);let state={week:currentWeek(snapshot),opponent:null,tab:'week',pos:'All',show:'both',view:'All teams',sort:'points',open:null,...chosen.get(franchise.id)};
 const asked=/^week-(\d+)$/.exec(viewParts()[0]??'')?.[1];if(asked)state.week=Number(asked);
 const against=/^vs-(\d{4})$/.exec(viewParts()[1]??'')?.[1];if(asked&&against)state.opponent=against;
 const pair=/^game-(\d{4})-(\d{4})$/.exec(viewParts()[1]??'');if(asked&&active==='Scoreboard'&&pair)state={...state,view:'By game',game:[pair[1],pair[2]]};
 if(asked&&active==='Prime Time'&&pair)state.primePair=pair[1]+'-'+pair[2];if(asked&&active==='Scoreboard'&&viewParts()[1]==='all-play')state.view='All-Play';
 state.replay=active==='Prime Time'&&viewParts()[0]==='replay';
 // an alert's link: fix goes to the first spot that needs fixing, ahead opens Weeks Ahead
 const part=active==='My Matchup'?viewParts()[0]:null;if(part==='fix'||part==='ahead'){state={...state,week:currentWeek(snapshot),later:null,tab:part==='ahead'?'ahead':'week',pos:'All',fix:part==='fix'};chosen.set(franchise.id,{...state,fix:false});}
 const heading=h('h2',{id:'gd-heading',tabindex:'-1',class:'sr-only'},tabFor(franchise.id)(active)),body=h('section',{class:'fo-panel',id:'gd-body','aria-labelledby':'gd-heading'});
 const set=(change,focus)=>{state={...state,...('week' in change?{game:null}:{}),...change};chosen.set(franchise.id,state);if('week' in change)keepView('game-day',active,'week-'+state.week);draw();if(focus)(find(focus)??document.getElementById('gd-week'))?.focus();};
 const find=key=>body.querySelector('[id="'+CSS.escape(key)+'"]:not([disabled]),[data-fk="'+CSS.escape(key)+'"]:not([disabled])');
 const head=Head();
 function draw(){body.replaceChildren(heading,VerifiedGameDay(snapshot,franchise.id,active,state,set,head));}
 draw();
 // a link to one game brings that game into view, once
 if(pair)requestAnimationFrame(()=>body.querySelector('.is-asked')?.scrollIntoView({block:'center'}));
 return h('div',{class:'pg research-page gd-page'},head.node,SectionTabs({area:'game-day',label:'Game Day sections',sections:GAME_DAY_SECTIONS,active,words:tabFor(franchise.id)}),body);
}
export const gameDayScreen=defineScreen({id:'game-day',title:'Game Day',destination:'Game Day',tier: 'simulated',render:({franchise,scenario})=>{
 if(LOCAL_STANDINGS?.playerScores?.lineups)return recordedGameDay(LOCAL_STANDINGS,franchise);
 const sections=sampleSections;
 const model=gameModel(franchise.id,scenario.id),key=franchise.id+':'+scenario.id;
 const active=sectionFrom(sections);let changes=drafts.get(key)||{}, filter='All', scoreboardView='All teams';
 const body=h('section',{class:'fo-panel',id:'gd-body','aria-labelledby':'gd-heading'});
 const title=h('h2',{id:'gd-heading',tabindex:'-1',class:'gd-section-heading'},active);
 const navigate=name=>{location.hash=sectionHref('game-day',name);};
 function setChange(slot,p){changes={...changes};if(p===slot.playerId)delete changes[slot.key];else changes[slot.key]=p;drafts.set(key,changes);draw();title.focus();}
 function matchCards(){return model.home.opponents.map(o=>h('section',{class:'gd-match','aria-label':'Sample matchup against '+franchiseById(o.franchiseId).name},
   h('div',{class:'gd-match-context'},h('strong',null,model.home.week),h('span',null,model.home.stakes),h('button',{type:'button',class:'ubtn sm',on:{click:()=>navigate('Playoffs')}},'Bracket and pick implications')),
   h('div',{class:'gd-kickoff'},'Next sample kickoff · ',dateTimeLabel(o.kickoff)),
   h('div',{class:'gd-score'},...[[franchise,model.home.myProjected],[franchiseById(o.franchiseId),o.projected]].map(([f,proj],i)=>h('div',{class:'gd-team'+(!i?' gd-own':'')},
     FranchiseCell({franchise:f,slot:'matchupBand'}),h('strong',{class:'gd-points'},fmt(model.scoreboard.find(r=>r.franchise.id===f.id)?.score)),
     h('span',{class:'gd-score-label muted'},'Sample score'),
     h('p',null,'Projected final ',h('strong',null,fmt(proj)),' ',h('span',{class:'state sample'},'Sample estimate')),
     h('p',{class:'muted cap'},'Pre-kickoff win chance: Not available'),h('p',{class:'muted cap'},'Live win chance: Not available'))))));}
 function kickoffContext(rows){
   const groups=new Map();
   for(const row of rows){
     const p=row.player;if(!p||p.locked)continue;
     const at=p.kickoff.getTime();
     if(!groups.has(at))groups.set(at,[]);
     groups.get(at).push(p);
   }
   return h('aside',{class:'gd-rail','aria-label':'Kickoff context'},
     h('h3',null,'Still to play, by kickoff'),
     ...[...groups.entries()].sort(([a],[b])=>a-b).map(([at,players])=>h('div',{class:'gd-kickoff-group'},
       h('strong',null,dateTimeLabel(new Date(at))),h('p',null,players.length+' of yours · opponent count not available'),
       h('p',{class:'muted cap'},players.map(p=>p.name).join(', ')))),
     Note('Opponent kickoff-by-kickoff scoring and projected swings: Not available.'),
     h('div',{class:'gd-prime'},h('h3',null,'Prime Time'),Note('Sample upcoming kickoff · '+dateTimeLabel(model.home.opponents[0].kickoff)),Note('Game-level scoring: Not available.')));
 }
 function pick(slot,opener){
   const candidates=availablePlayers(model,changes,slot.key);
   const rows=DataTable({caption:'Eligible sample candidates for '+slot.name,rows:candidates,columns:[{key:'name',label:'Player',id0:true,render:player},{key:'lock',label:'Game',render:lock},{key:'projection',label:'Projection',num:true,render:p=>fmt(p.projection)},{key:'ppg',label:'Season PPG',num:true,render:p=>fmt(p.ppg)},{key:'use',label:'Action',render:p=>Button({label:'Choose '+p.name,onClick:()=>{dlg.close('chosen');setChange(slot,p.id);}})}]});
   const dlg=openDialog({title:slot.name+' · choose a player',returnFocus:opener,size:'large',body:[Note('Only eligible sample bench players are shown. Locked starters cannot be changed. This is not live eligibility.'),candidates.length?rows:Note('No available sample candidates.')],actions:[{label:'Close'}]});
 }
 function review(opener){
   const changed=lineupRows(model,changes).filter(s=>s.changed);
   openDialog({title:'Review your sample lineup',returnFocus:opener,size:'large',body:[Note('Nothing is sent. Shared kickoff-order arrangement, authoritative eligibility and live lock revalidation are pending.'),h('ul',{class:'ulist'},changed.map(s=>h('li',null,h('span',null,s.name,': ',model.pool.find(p=>p.id===s.playerId)?.name||'Empty slot',' → ',s.player?.name||'Empty slot')))),Note('If staged: '+fmt(projection(lineupRows(model,changes)))+' sample projection. Win chance: Not available.'),Button({label:'Save lineup',disabled:true})],actions:[{label:'Back to editing'}]});
 }
 function lineup(){
   const rows=lineupRows(model,changes),filled=rows.filter(s=>s.player).length,changed=Object.keys(changes).length;
   const used=new Set(rows.flatMap(s=>s.player?[s.player.id]:[])),bench=model.pool.filter(p=>!used.has(p.id));
   const controls=h('div',{class:'gd-sticky'},h('div',null,h('strong',null,filled+' of '+rows.length+' slots filled'),h('span',{class:'muted gd-block'},'Submitted sample projection '+fmt(model.home.myProjected)+' · If staged '+fmt(projection(rows))),h('span',{class:'muted cap'},changed?changed+' unsaved change(s) · kept in this rehearsal':'No staged changes')),
   h('div',{class:'fo-controls'},Button({label:'Optimal Lineup',disabled:true}),Button({label:'Clear unlocked',disabled:!rows.some(s=>s.player&&!s.player.locked),onClick:()=>{for(const s of rows.filter(s=>s.player&&!s.player.locked)){if(s.playerId==null)delete changes[s.key];else changes[s.key]=null;}drafts.set(key,{...changes});draw();title.focus();}}),Button({label:'Discard',disabled:!changed,onClick:()=>{changes={};drafts.delete(key);draw();title.focus();}}),Button({label:'Review and save',variant:'pri',disabled:!changed,onClick:e=>review(e.currentTarget)})));
   const filtered=rows.filter(s=>filter==='All'||s.allowed.includes(filter));
   const cols=[{key:'name',label:'Slot',id0:true},{key:'player',label:franchise.name,render:s=>player(s.player)},{key:'lock',label:'Lock · kickoff',render:s=>lock(s.player)},{key:'projection',label:'Sample projection',num:true,render:s=>fmt(s.player?.projection)},{key:'ppg',label:'Season PPG',num:true,render:s=>fmt(s.player?.ppg)},{key:'action',label:'Action',render:s=>s.changed?Button({label:'Undo '+s.name,disabled:s.playerId!=null&&rows.some(other=>other.key!==s.key&&other.player?.id===s.playerId),onClick:()=>setChange(s,s.playerId)}):Button({label:(s.player?'Swap ':'Fill ')+s.name,disabled:!!s.player?.locked,onClick:e=>pick(s,e.currentTarget)})}];
   if(active==='My Matchup')cols.push({key:'opponent',label:franchiseById(model.home.opponents[0].franchiseId).name,render:()=> 'Not available'},{key:'opponentProjection',label:'Opponent points',num:true,render:()=> 'Not available'});
   const grouped={groups:['Offense','Kicker and punter','Defense'],key:s=>s.group,collapsed:new Set()};
   const benchCols=[{key:'name',label:'Player',id0:true,render:player},{key:'lock',label:'Lock · kickoff',render:lock},{key:'projection',label:'Sample projection',num:true,render:p=>fmt(p.projection)},{key:'ppg',label:'Season PPG',num:true,render:p=>fmt(p.ppg)}];
   const filters=h('div',{class:'research-presets',role:'group','aria-label':'Lineup position filter'},['All','QB','RB','WR','TE','PK','PN','DL','LB','DB'].map(pos=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(pos===filter),on:{click:()=>{filter=pos;draw();body.querySelector('[aria-pressed="true"]')?.focus();}}},pos)));
   const ledger=h('div',{class:'gd-ledger'},filters,
     h('p',{class:'muted cap gd-ledger-note'},'Slot order: illustrative · shared lineup engine not connected',active==='My Matchup'?' · Opponent starting lineup not available in sample data':''),
     DataTable({caption:'Sample starting lineup',tableClass:'gd-starters',columns:cols,rows:filtered,grouping:grouped,mineKey:s=>s.changed}),
     h('div',{class:'gd-total'},h('strong',null,'Submitted lineup projection · '+fmt(model.home.myProjected)),h('span',null,'If staged · '+fmt(projection(rows))),active==='My Matchup'?h('span',null,'Opponent projected final · '+fmt(model.home.opponents[0].projected)):null),
     h('h3',null,'Bench, taxi and IR'),
     DataTable({caption:'Sample non-starting players',tableClass:'gd-bench',columns:benchCols,rows:bench}),
     Note('Taxi and IR assignment is not available in the sample roster. Promotion never starts a player automatically.'));
   return [controls,h('p',{class:'muted cap gd-injury-note'},'Questionable starters are optional injury updates, not counted Alerts.'),h('div',{class:'gd-workspace'},ledger,kickoffContext(rows))];
 }
 function scoreboard(){
   const known=model.home.opponents.map(o=>[model.scoreboard.find(r=>r.franchise.id===franchise.id),model.scoreboard.find(r=>r.franchise.id===o.franchiseId)]);
   const opponents=r=>r.franchise.id===franchise.id?model.home.opponents.map(o=>franchiseById(o.franchiseId).name).join(', '):model.home.opponents.some(o=>o.franchiseId===r.franchise.id)?franchise.name:'Not available';
   const content=scoreboardView==='All teams'?DataTable({caption:model.home.week+' sample scoreboard',tableClass:'gd-board',rows:model.scoreboard,columns:[
     {key:'seed',label:'Seed',render:()=> 'Not available'},
     {key:'franchise',label:'Franchise',id0:true,render:r=>FranchiseCell({franchise:r.franchise})},
     {key:'opponent',label:'This week',render:opponents},
     {key:'score',label:'Score',num:true,render:r=>fmt(r.score)},
     {key:'remaining',label:'Players left',render:()=> 'Not available'},
     {key:'projection',label:'Projected final',num:true,render:r=>fmt(r.projection)},
     {key:'status',label:'Status',render:r=>r.score==null?'Not available':h('span',{class:'state sample'},'Sample')},
     {key:'chance',label:'Pre-kickoff win chance',render:()=> 'Not available'}],mineKey:r=>r.franchise.id===franchise.id}):
     h('div',{class:'gd-by-game'},known.map((pair,i)=>h('div',{class:'gd-game-pair'},h('strong',null,model.home.week+' · Sample matchup'),pair.map(r=>h('div',null,FranchiseCell({franchise:r.franchise}),h('strong',null,fmt(r.score)))),h('p',{class:'muted cap'},dateTimeLabel(model.home.opponents[i].kickoff)))),Note('Other matchups: Not available.'));
   return [h('div',{class:'gd-board-tools'},h('div',{class:'research-presets',role:'group','aria-label':'Scoreboard view'},['All teams','By game'].map(name=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(scoreboardView===name),on:{click:()=>{scoreboardView=name;draw();body.querySelector('[aria-pressed="true"]')?.focus();}}},name))),h('span',{class:'muted cap'},model.home.week+' · Sample scores')),content,Note('Only the selected matchup has sample scoring. Pre-kickoff and live win chance are not available.')];

 }
 function draw(){
   title.textContent=active;
   body.replaceChildren(title);
   if(active==='My Matchup'){
     body.append(h('div',{class:'gd-matches'},matchCards()));
     body.append(...lineup());
   }else if(active==='Scoreboard'){
     body.append(...scoreboard());
   }else body.append(Note('Playoff seeds, placement games and draft implications require the verified bracket. None is inferred from sample projections.'),h('a',{class:'ulink',href:'#/league/standings/playoff-picture'},'League › playoff picture'));
 }
 draw();
 return h('div',{class:'pg research-page gd-page'},PageTitle('Game Day',model.home.week+' · Sample'),SectionTabs({area:'game-day',label:'Game Day sections',sections,active}),body);
}});

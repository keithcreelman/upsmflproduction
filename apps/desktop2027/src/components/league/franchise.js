// One franchise's season on one page: standing, roster and contracts, next year's picks, scoring and recent moves. Read-only.
import {contractSeason} from '../../data/league_season.js';
import {weeksText} from '../standings/as_of.js';
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {CapLine} from '../kit/kit.js';
import {PlayerButton,SalaryCell,contractOf} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerIndex,ROSTER_STATUS} from '../../data/player_index.js';
import {capRoom} from '../../data/cap_room.js';
import {TIERS} from '../../core/tier.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {record,snapshotDateLabel,dateLabel,dateTimeLabel,plural,EN_DASH,amountOrUnknown} from '../../format/index.js';
import {moveTitle,moveLines,seenBy,pickLabel} from '../standings/transactions_verified.js';
import {picksHeld} from '../draft/draft_model.js';
import {placeLabel} from '../standings/standings_verified.js';
import {seasonRows,pathOf,fname,currentWeek,firstRoundHolder} from './season_model.js';
import {Mark,Ruled,Panel,pairs,go} from './parts.js';
import {FranchiseName,TaleOfTheTape,ownerNow,ownerSince,pastSeasons,thisWeek,share} from './preview.js';
import {people,hasNames} from './people.js';
import {teamLabel,yearsText,franchiseOwners} from './history_model.js';
import {forecastEnds,savedLabel,chance} from './forecast_history.js';
import {commitments} from '../../data/cap_adjustments.js';
import {contractYears} from '../../data/cap_room.js';
import {StarterScoring} from './starter_scoring.js';
import {hindsight} from '../../live/lineup_rules.js';
import {sectionHref} from '../kit/kit.js';
import {halfUpText} from '../../data/half_up.js';
export const PROFILE_VIEWS=Object.freeze(['Overview','Roster','Commitments','Performance','Transactions','Picks','History']);
/** Which view an address means. Weekly scores is Performance's earlier address. */
export const profileView=slug=>slug==='weekly-scores'?'Performance':PROFILE_VIEWS.find(v=>v.toLowerCase()===slug)??PROFILE_VIEWS[0];
const ORDER=['QB','RB','WR','TE','PK','PN','DL','LB','DB'];
const one=v=>v==null?'Not available':halfUpText(v),ord=n=>n+({1:'st',2:'nd',3:'rd'}[n]??'th'),cache=new WeakMap();
/** Every team's finished regular-season lineups: starters' points by position, and the best lineup each week's own roster allowed. A week that can't be settled is left out and counted. */
export function lineupFacts(snapshot){
 const key=snapshot.playerScores;if(!key)return null;
 if(!cache.has(key)){const index=playerIndex(snapshot),out=new Map(snapshot.rows.map(r=>[r.franchiseId,{weeks:[],by:Object.fromEntries(ORDER.map(p=>[p,0]))}]));
  for(const l of key.lineups){if(l.week>snapshot.throughWeek)continue;const team=out.get(l.franchiseId);if(!team)continue;const roster=l.players.map(p=>({id:p.playerId,pos:index.byId.get(p.playerId)?.pos??null,points:p.points,hadGame:p.points===null?null:true,starter:p.status==='starter'}));
   const best=hindsight({season:snapshot.season,week:l.week,final:true,source:'weekly_results',roster});team.weeks.push({week:l.week,actual:best.ok?best.actual.total:null,best:best.ok?best.best.total:null});
   for(const p of roster)if(p.starter&&p.points!==null&&p.pos in team.by)team.by[p.pos]+=p.points;}
  for(const t of out.values()){t.weeks.sort((a,b)=>a.week-b.week);const done=t.weeks.filter(w=>w.best!==null),sum=k=>done.reduce((n,w)=>n+w[k],0);t.counted=done.length;t.efficiency=done.length&&sum('best')>0?sum('actual')/sum('best'):null;}
  cache.set(key,out);}
 return cache.get(key);
}
/** "3rd of 12" among the teams whose efficiency is known. A team without one is left out and counted, never ranked as zero. */
export function efficiencyRank(facts,id){
 const known=[...facts.values()].filter(t=>t.efficiency!=null),mine=facts.get(id)?.efficiency,unknown=facts.size-known.length;if(mine==null)return null;
 return ord(1+known.filter(t=>t.efficiency>mine+1e-9).length)+' of '+known.length+(unknown?' · '+unknown+' unknown':'');
}
const pc=v=>v==null?'Not available':(v*100).toFixed(1)+'%';
const lines=rows=>h('dl',{class:'lg-facts'},rows.filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
const place=(rows,id,key)=>{const sorted=rows.slice().sort((a,b)=>b[key]-a[key]);return 1+sorted.filter(r=>r[key]>rows.find(x=>x.franchiseId===id)[key]).length;};
export function franchiseSummary(snapshot,id){
 const rows=seasonRows(snapshot),me=rows.find(r=>r.franchiseId===id),roster=playerIndex(snapshot).players.filter(p=>p.franchiseId===id),count=s=>roster.filter(p=>p.rosterStatus===s).length;
 const scores=me.weekly.map((points,i)=>({week:i+1,points})).filter(x=>x.points!=null),best=scores.reduce((a,b)=>b.points>a.points?b:a),worst=scores.reduce((a,b)=>b.points<a.points?b:a);
 return {rows,me,roster,active:count('ROSTER'),ir:count('INJURED_RESERVE'),taxi:count('TAXI_SQUAD'),ending:roster.filter(p=>p.contract?.endSeason===contractSeason(snapshot)).length,best,worst,highs:me.highWeeks.filter(Boolean).length,scoring:place(rows,id,'pointsFor'),
  held:snapshot.draft.inventory.filter(p=>p.holderFranchiseId===id&&p.year===snapshot.season+1),own:snapshot.draft.inventory.filter(p=>p.originalFranchiseId===id&&p.year===snapshot.season+1),
  moves:(snapshot.transactions?.rows??[]).filter(m=>(m.franchiseId===id||m.partnerId===id)&&m.kind!=='commissioner').map(m=>seenBy(m,id))};
}
// A moved player opens his profile; money and picks are words.
function moved(snapshot,ref){
 if(ref[0]==='m')return amountOrUnknown(Number(ref.slice(1)))+' in traded salary';
 if(ref[0]!=='p')return pickLabel(ref);
 const p=playerIndex(snapshot).byId.get(ref.slice(1)),name=p?.name??snapshot.transactions.players.find(x=>x.playerId===ref.slice(1))?.name??'MFL player '+ref.slice(1);
 return p?h('button',{type:'button',class:'fr-open fr-link',on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},name+(p.pos?' '+p.pos:'')):name;
}
const listed=nodes=>nodes.flatMap((n,i)=>i?[', ',n]:[n]);
/** The newest moves with the last three trades among them, newest first. */
export function recentMoves(moves,trades=3,size=5){
 const kept=moves.filter(m=>m.kind==='trade').slice(0,trades),rest=moves.filter(m=>!kept.includes(m)).slice(0,Math.max(0,size-kept.length));
 return [...kept,...rest].sort((a,b)=>b.at-a.at);
}
/** The short list on a franchise's front page: the date, the kind of move, and what changed hands. */
function recentList(snapshot,moves){
 return h('ul',{class:'lg-moves fr-moves'},moves.map(m=>h('li',null,h('span',{class:'muted'},dateLabel(m.at*1000)),h('div',null,moveTitle(m)),h('div',null,moveLines(m).map(([label,refs],i)=>h(i?'small':'span',{class:i?null:'fr-got'},label+' ',refs.length?listed(refs.map(r=>moved(snapshot,r))):'nothing recorded'))))));
}
function moveList(snapshot,moves){
 return h('ul',{class:'lg-moves'},moves.map(m=>h('li',null,h('span',{class:'muted'},dateLabel(m.at*1000)),h('div',null,h('b',null,moveTitle(m)),moveLines(m).map(([label,refs])=>h('small',null,label+' ',refs.length?listed(refs.map(r=>moved(snapshot,r))):'nothing recorded'))))));
}
export function FranchiseProfile(snapshot,id,view,set,{me:viewer=id,forecasts=null,history=pastSeasons()}={}){
 const s=franchiseSummary(snapshot,id),{me}=s,path=pathOf(snapshot,id),year=snapshot.season+1,week=currentWeek(snapshot);
 const game=path?.games.find(g=>g.week===week),against=game&&game.slots.find(x=>x.franchiseId!==id);
 const more=(label,to)=>h('button',{type:'button',class:'fr-open lg-go',on:{click:()=>set({view:to},'fr-view-'+PROFILE_VIEWS.indexOf(to))}},label,h('span',{'aria-hidden':'true'},' ›'));
 const panel=(title,to,label,...body)=>h('section',null,h('div',{class:'lg-panel-head'},h('h3',null,title),more(label,to)),body);
 const picks=()=>h('div',null,lines([['Picks held',picksHeld(s.held.length)],['Rounds 1 to 5',s.held.length?s.held.sort((a,b)=>a.round-b.round).map(p=>h('span',{class:'lg-pick'},'Round '+p.round+(p.originalFranchiseId===id?'':' from '+fname(p.originalFranchiseId)))):'None'],
   ...s.own.sort((a,b)=>a.round-b.round).filter(p=>p.holderFranchiseId!==id).map(p=>['Own round '+p.round,'Held by '+fname(p.holderFranchiseId)])]),h('p',{class:'muted cap'},'Draft slots are set once the order is recorded.'));
 const roster=()=>Object.entries(ROSTER_STATUS).map(([k,label])=>{const list=s.roster.filter(p=>p.rosterStatus===k).sort((a,b)=>ORDER.indexOf(a.pos)-ORDER.indexOf(b.pos)||(b.contract?.currentSalary??-1)-(a.contract?.currentSalary??-1));return list.length?[h('h3',null,label+' · '+list.length),DataTable({caption:fname(id)+' '+label.toLowerCase(),tableClass:'lg-roster',rows:list,columns:[
   {key:'pos',label:'Pos.',sortable:true,render:p=>PositionChip(p.pos)},{key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,(x,opener)=>openPlayerProfile(x.id,opener))},
   {key:'salary',label:contractSeason(snapshot)+' salary',num:true,sortable:true,sortValue:p=>p.contract?.currentSalary,render:p=>SalaryCell(p,false)},{key:'end',label:'Signed through',num:true,sortable:true,sortValue:p=>p.contract?.endSeason,render:p=>p.contract?.endSeason},{key:'contract',label:'Contract',render:contractOf},
   {key:'points',label:'Points',sub:weeksText(1,playerIndex(snapshot).regularThrough),num:true,sortable:true,render:p=>p.points===null?'No score':p.points.toFixed(1)}]})]:null;});
 const facts=lineupFacts(snapshot),mine=facts?.get(id),owner=ownerNow(history,id),names=hasNames(history),now=thisWeek(snapshot,id),opponent=id===viewer?against?.franchiseId:viewer;
 const effRank=facts&&efficiencyRank(facts,id),eff=()=>mine?.efficiency==null?'Not available':h('span',null,pc(mine.efficiency),h('small',null,' of the best lineups possible · '+effRank));
 const last=me.weekly.length,lastRank=1+s.rows.filter(r=>r.weekly[last-1]>me.weekly[last-1]).length,lastScore=me.weekly[last-1];
 const commitment=()=>{const cap=[0,1,2,3].map(k=>commitments(contractYears((snapshot.contracts?.rows??[]).filter(r=>r.franchiseId===id)),contractSeason(snapshot),[],4)[k]),signed=s.roster.filter(p=>p.contract).sort((a,b)=>(b.contract.currentSalary??-1)-(a.contract.currentSalary??-1)),rows=(snapshot.contracts?.rows??[]).filter(r=>r.franchiseId===id),blank=(snapshot.contracts?.unread??[]).some(u=>u.franchiseId===id&&u.rosterStatus!=='TAXI_SQUAD'),of=p=>rows.find(r=>r.playerId===p.id),pay=(p,k)=>{const r=of(p);return r&&k<r.remainingYears?r.salarySchedule?.[k]??null:undefined;};
  return h('div',{class:'lg-cols'},h('section',null,h('h3',null,'Salary by year'),DataTable({caption:fname(id)+' salary by year',tableClass:'lg-roster',rows:signed,columns:[{key:'pos',label:'Pos.',sortable:true,render:p=>PositionChip(p.pos)},{key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerButton(p,(x,opener)=>openPlayerProfile(x.id,opener))},{key:'status',label:'Where',sortable:true,sortValue:p=>p.rosterStatus,render:p=>ROSTER_STATUS[p.rosterStatus]},
     ...cap.slice(0,3).map((c,k)=>({key:'y'+k,label:String(c.year),num:true,sortable:true,sortValue:p=>pay(p,k)??-1,render:p=>{const v=pay(p,k);return v===undefined?EN_DASH:amountOrUnknown(v);}}))]}),h('p',{class:'muted cap'},'A dash means no contract runs into that season yet.')),
   h('aside',{class:'hs-side'},Panel('Committed so far',pairs(cap.map(c=>[String(c.year),c.missing?'Not available':(blank?'At least ':'')+amountOrUnknown(c.salary)+' · '+plural(c.count,'player')])),h('p',{class:'muted cap'},'Salaries under contract. Taxi players count nothing, and injured reserve counts half this season. Cut penalties and traded salary aren’t in these figures.')),Panel(contractSeason(snapshot)+' cap',CapLine({cap:capRoom({snapshot,franchiseId:id})})),Panel([(contractSeason(snapshot)+1)+' cap ',Mark('provisional')],h('p',null,'Until adjustments post. New rookies, new contracts and penalties aren’t in it.'))));};
 const performance=()=>{const best=new Map((mine?.weeks??[]).map(w=>[w.week,w]));
  return [pairsBox([['Points scored',ord(s.scoring)+' of 12',halfUpText(me.perWeek)+' a week'],['Lineup efficiency',pc(mine?.efficiency),mine?.efficiency==null?'Unknown, so not ranked':effRank+' · '+mine.counted+' weeks'],['Season high',one(s.best.points),'Week '+s.best.week],['Season low',one(s.worst.points),'Week '+s.worst.week],['High score of the week',s.highs?plural(s.highs,'time'):'None','Weeks 1 to '+last]]),
   StarterScoring(snapshot,id),
   h('section',null,h('h3',null,'Week by week'),DataTable({caption:fname(id)+' weekly scores',tableClass:'lg-season',rows:me.weekly.map((points,i)=>({week:i+1,points,rank:1+s.rows.filter(r=>r.weekly[i]>points).length,high:me.highWeeks[i],best:best.get(i+1)?.best??null})),columns:[{key:'week',label:'Week',id0:true,sortable:true,render:r=>'Week '+r.week},{key:'points',label:'Score',num:true,sortable:true,render:r=>r.points==null?null:[r.points.toFixed(1),r.high?h('small',null,' high score'):null]},{key:'rank',label:'Rank that week',num:true,sortable:true},
      {key:'best',label:'Best possible',num:true,sortable:true,render:r=>r.best==null?null:halfUpText(r.best)},{key:'eff',label:'Efficiency',num:true,sortable:true,sortValue:r=>r.best?r.points/r.best:null,render:r=>r.best?pc(r.points/r.best):null}]}),h('p',{class:'muted cap'},Mark('calculated'),' Best possible is the best legal lineup from that week’s own active roster, worked out afterwards from final scores. Nobody could know it before kickoff.'))];};
 const forecast=()=>{if(!forecasts)return h('p',{class:'muted'},'No saved forecasts.');
  const ends=forecastEnds(forecasts,id),have=new Set(forecasts.saved.map(x=>x.through)),gone=Array.from({length:14},(_,i)=>i+1).filter(w=>!have.has(w)),made=me.seed&&/^\d/.test(String(me.seed));
  return [h('ol',{class:'fr-fore'},ends.map(({saved,row})=>h('li',null,h('small',null,savedLabel(saved)+' forecast · calculated '+dateTimeLabel(Date.parse(saved.madeAt))),h('b',null,chance(row.playoffs)+' playoffs · '+chance(row.title)+' title'))),h('li',null,h('small',null,'What happened ',Mark('official')),h('b',null,!me.seed?'Not decided yet':made?'Made the playoffs · seed '+me.seed:'Hawktuah Bowl · '+me.seed),h('small',null,'Title decided in Week 17'))),
   h('p',{class:'muted cap'},'Past forecasts, not current chances. '+(gone.length?'None was saved for Weeks '+yearsText(gone)+'. ':'')+'Model version: not recorded.')];};
 const career=()=>owner?[h('ul',{class:'hs-names'},spans(owner.career,id,snapshot.season).map(n=>h('li',null,h('b',null,n.label),h('small',null,n.from+(n.now?'–present':n.to===n.from?'':'–'+n.to),n.from===2010?[' · 2010: ',Mark('redraft')]:null)))),h('p',{class:'muted cap'},'Accomplishments belong to the owner who earned them and follow that owner through renames and franchise changes. Owners come from the league’s ownership record, season by season.')]:h('p',{class:'muted'},'The ownership record has no owner for this franchise.');
 const seasonsBy=()=>owner?Ruled({caption:'Season by season',numeric:[2,3,4,5],head:['Season','Team name that year','Record','All-Play %','Points','Finish'],rows:owner.career.rows.slice().reverse().map(r=>({cls:r.finish===1?'hs-won':null,cells:[{node:h('a',{class:'rt-year',href:sectionHref('league','History')+'/season-archive/'+r.season},String(r.season)),head:true},[teamLabel(r),r.season===2010?[' ',Mark('redraft')]:null],record(...r.record),share(r.allPlayPct),r.points.toFixed(1),r.finish===1?h('b',null,'Champion'):ord(r.finish)]}))}):null;
 // who has had this franchise, newest first: each owner under their own seasons and team names. Only in a copy that may name them.
 const past=()=>{if(!names)return null;const runs=(franchiseOwners(history).find(f=>f.id===id)?.runs??[]).map(r=>({...r,labels:[...r.labels]})),last=runs.at(-1);
  if(owner){if(last?.owner===owner.career.owner.id&&last.to===history.through){last.now=true;if(!last.labels.includes(fname(id)))last.labels.push(fname(id));}else runs.push({owner:owner.career.owner.id,from:snapshot.season,to:snapshot.season,labels:[fname(id)],now:true});}
  return strip('Who has owned this franchise',null,h('ul',{class:'hs-names fr-owners'},runs.reverse().map(r=>h('li',null,h('b',null,people(history).get(r.owner).title),h('small',null,(r.now?r.from+'–present':r.from===r.to?String(r.from):r.from+'–'+r.to)+' · '+r.labels.join(', '))))),h('p',{class:'muted cap'},'Titles and records stay with the owner who earned them.'));};
 const strip=(title,link,...body)=>h('section',{class:'fr-strip'},h('div',{class:'lg-panel-head'},h('h3',null,title),link),body);
 const forecastStrip=()=>strip(['Forecast history ',Mark('simulated')],go('Forecast history','league/standings/forecast-history'),forecast()),careerStrip=()=>strip('This owner’s UPS career',go('Full career in History','league/history/owner-careers'),career());
 const body={
  Overview:()=>[h('div',{class:'lg-two'},h('div',null,panel('Roster and contracts','Roster','Roster',lines([['Players',s.roster.length+' · '+s.active+' active, '+s.ir+' IR, '+s.taxi+' taxi'],['Contracts expiring after '+contractSeason(snapshot),s.ending]]),CapLine({cap:capRoom({snapshot,franchiseId:id})}),lines([[year+' cap',h('span',null,Mark('provisional'),' until adjustments post')]])),
     panel('Performance','Performance','Starter scoring by position',lines([['Points scored',ord(s.scoring)+' of 12'],['Lineup efficiency',eff()],['Season high',s.best.points.toFixed(1)+' · Week '+s.best.week],['Season low',s.worst.points.toFixed(1)+' · Week '+s.worst.week],['Week '+last,lastScore==null?'Not available':lastScore.toFixed(1)+' · #'+lastRank+' of 12'],['High score of the week',s.highs?plural(s.highs,'time'):'None']]))),
    h('div',null,panel(year+' draft picks','Picks','Picks',picks()),panel('Recent transactions','Transactions','All',s.moves.length?recentList(snapshot,recentMoves(s.moves)):h('p',{class:'muted'},'No moves recorded this season.')))),forecastStrip(),careerStrip()],
  Roster:roster,Commitments:commitment,Performance:performance,Transactions:()=>s.moves.length?h('section',null,h('h3',null,plural(s.moves.length,'move')+' this season'),moveList(snapshot,s.moves)):h('p',{class:'muted'},'No moves recorded this season.'),Picks:()=>h('section',null,h('h3',null,year+' draft picks'),picks()),
  History:()=>[careerStrip(),past(),strip('Season by season',go('Season archive','league/history/season-archive'),seasonsBy()),forecastStrip()]}[view]();
 return h('section',{class:'lg-real fr',dataset:{tier:TIERS.verified.id},'aria-label':fname(id)},
  h('div',{class:'fr-head'},Identity({franchise:franchiseById(id),slot:'homeSpotlight'}),h('div',null,h('h3',{class:'fr-name'},fname(id)),h('p',{class:'muted'},[me.detail?'Division '+me.detail.division:null,placeLabel(me)?.toLowerCase(),me.seed?'seed '+me.seed:null,owner?(names?'owner '+owner.person.name+' ':'same owner ')+ownerSince(owner):null].filter(Boolean).join(' · '))),
   h('div',{class:'fr-do'},h('div',{class:'fr-pick'},h('label',{for:'lg-verified-franchise',class:'cap muted'},'Franchise'),h('select',{class:'field',id:'lg-verified-franchise',on:{change:e=>set({id:e.target.value,view:'Overview'},'lg-verified-franchise')}},SIM_FRANCHISES.map(f=>h('option',{value:f.id,selected:f.id===id},f.name)))),
    opponent?h('button',{type:'button',class:'ubtn',on:{click:e=>TaleOfTheTape(snapshot,viewer,id===viewer?opponent:id,e.currentTarget)}},'Tale of the Tape'):null,h('a',{class:'ubtn',href:id===viewer?'#/front-office':sectionHref('players','Contracts')+'/teams'},'Open in Front Office'))),
  h('div',{class:'lg-viewbar'},h('div',{class:'research-presets lg-views',role:'group','aria-label':'Franchise profile views'},PROFILE_VIEWS.map((v,i)=>h('button',{type:'button',class:'ubtn sm',id:'fr-view-'+i,'aria-pressed':String(v===view),on:{click:()=>set({view:v},'fr-view-'+i)}},v))),h('span',{class:'muted cap'},'Read-only here · actions open their workspace')),
  h('div',{class:'lg-stats'},[[[snapshot.season+' record ',Mark('official')],record(me.wins,me.losses,me.ties),me.detail?'Division '+record(me.detail.divisionWins,me.detail.divisionLosses,me.detail.divisionTies)+' · '+ord(me.detail.divisionRank)+' in Division '+me.detail.division:null],['All-Play',record(me.allPlayWins,me.allPlayLosses,me.allPlayTies)+' · '+share(me.allPlayPct),ord(me.allPlayRank)+' of 12 in '+snapshot.season],[['Points scored ',Mark('official')],me.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}),halfUpText(me.perWeek)+' a week, calculated'],
    [me.seed?['Playoffs ',Mark('official')]:'Playoffs',me.seed?'Seed '+me.seed:'Not available',now?'Week '+now.week+': '+now.text:path?path.side.name:null],owner?['Owner’s UPS career',plural(owner.career.seasons,'season')+' · '+plural(owner.career.titles.length,'title'),owner.career.rows.filter(r=>r.season>2010).length+' in the Dynasty era'+(owner.career.titles.length?(owner.career.titles.length===1?' · title ':' · titles ')+yearsText(owner.career.titles):'')]:null].filter(Boolean).map(([k,v,sub])=>h('div',null,h('small',null,k),h('strong',null,v),sub?h('span',{class:'muted cap'},sub):null))),
  body,h('p',{class:'muted cap'},'From MFL as of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate)+'. Actions are in ',h('a',{class:'ulink',href:'#/front-office'},'Front Office'),'.'));
}
/** The owner's team names in order, up to today: the last one runs to the present, and a name first used this season is added. */
export function spans(career,id,season){
 const list=career.names.map(n=>({...n})),last=list.at(-1);
 if(last.label===fname(id))last.now=true;else list.push({label:fname(id),from:season,to:season,now:true});
 return list;
}
const pairsBox=rows=>h('div',{class:'lg-stats'},rows.map(([k,v,sub])=>h('div',null,h('small',null,k),h('strong',null,v),sub?h('span',{class:'muted cap'},sub):null)));
/** All twelve on one table; choosing one opens its profile. */
export function FranchiseList(snapshot,viewingId,onOpen){
 return h('section',{class:'lg-real',dataset:{tier:TIERS.verified.id}},h('h3',{class:'sr-only'},'All franchises'),DataTable({caption:'All franchises',rows:seasonRows(snapshot).map(r=>({...r,sum:franchiseSummary(snapshot,r.franchiseId)})),mineKey:r=>r.franchiseId===viewingId,columns:[
  {key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>h('button',{type:'button',class:'fr-open',on:{click:()=>onOpen(r.franchiseId)}},FranchiseCell({franchise:franchiseById(r.franchiseId)}))},
  {key:'order',label:'Seed',sortable:true,render:r=>r.seed},{key:'recordPct',label:'Record',num:true,sortable:true,render:r=>record(r.wins,r.losses,r.ties)},{key:'pointsFor',label:'Points scored',num:true,sortable:true,render:r=>r.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})},
  {key:'players',label:'Active · IR · taxi',num:true,sortable:true,sortValue:r=>r.sum.active,render:r=>[r.sum.active,r.sum.ir,r.sum.taxi].join(' · ')},{key:'ending',label:'Contracts expiring',num:true,sortable:true,sortValue:r=>r.sum.ending,render:r=>String(r.sum.ending)},
  {key:'picks',label:(snapshot.season+1)+' picks, rounds 1 to 5',num:true,sortable:true,sortValue:r=>r.sum.held.length,render:r=>String(r.sum.held.length)},{key:'moves',label:'Moves',num:true,sortable:true,sortValue:r=>r.sum.moves.length,render:r=>String(r.sum.moves.length)}]}));
}

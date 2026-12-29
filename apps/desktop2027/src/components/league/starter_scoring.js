// Starter scoring by position: the one report, at League › Franchises › Performance. What each franchise's starters scored at all nine positions, per start,
// for the weeks chosen. Regular season and playoffs are never mixed. It describes what happened; it is not wins added and it recommends nothing.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {s} from '../../lib/svg.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {PlayerButton} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerIndex} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {snapshotDateLabel,plural,EN_DASH} from '../../format/index.js';
import {isFinal,fname} from './season_model.js';
import {Mark} from './parts.js';
import {csv} from '../../data/draft_class.js';
import {saveFile} from '../draft/bits.js';
export const POSITIONS=Object.freeze(['QB','RB','WR','TE','PK','PN','DL','LB','DB']);
const RECENT=4,MEASURES=Object.freeze({perStart:'Points per start',points:'Total points',starts:'Starts'});
/** The finished weeks each part of the season has, in order. */
export function weeksOf(snapshot){
 const regular=[...new Set((snapshot.playerScores?.lineups??[]).map(l=>l.week))].filter(w=>w<=snapshot.throughWeek).sort((a,b)=>a-b);
 return {regular,playoffs:[...new Set((snapshot.postseasonLineups?.rows??[]).map(l=>l.week))].filter(w=>w>snapshot.throughWeek&&isFinal(snapshot,w)).sort((a,b)=>a-b)};
}
/** cells: Map 'franchise|position' -> {starts, unscored, points, perStart, rank, tied}; average: position -> points per start over every franchise's starts.
 *  A starter MFL gave no score is still a start: he filled the spot and added nothing. unscored says how many of those there were. */
export function starterScoring(snapshot,weeks){
 const index=playerIndex(snapshot),want=new Set(weeks),cells=new Map(),unplaced=[];
 for(const r of snapshot.rows)for(const pos of POSITIONS)cells.set(r.franchiseId+'|'+pos,{franchiseId:r.franchiseId,pos,starts:0,unscored:0,points:0,players:new Map()});
 for(const l of [...(snapshot.playerScores?.lineups??[]),...(snapshot.postseasonLineups?.rows??[])]){if(!want.has(l.week))continue;
  for(const p of l.players){if(p.status!=='starter')continue;const who=index.byId.get(p.playerId),c=cells.get(l.franchiseId+'|'+who?.pos);if(!c){unplaced.push(p.playerId);continue;}
   c.starts++;if(p.points===null)c.unscored++;else c.points+=p.points;
   const mine=c.players.get(p.playerId)??{id:p.playerId,who,starts:[]};mine.starts.push({week:l.week,points:p.points});c.players.set(p.playerId,mine);}}
 const average={};
 for(const pos of POSITIONS){const at=[...cells.values()].filter(c=>c.pos===pos),starts=at.reduce((n,c)=>n+c.starts,0);average[pos]=starts?at.reduce((n,c)=>n+c.points,0)/starts:null;
  for(const c of at)c.perStart=c.starts?c.points/c.starts:null;
  for(const c of at){c.rank=c.perStart===null?null:1+at.filter(o=>o.perStart!==null&&o.perStart>c.perStart+1e-9).length;c.tied=c.perStart!==null&&at.some(o=>o!==c&&o.perStart!==null&&Math.abs(o.perStart-c.perStart)<=1e-9);}}
 return {cells,average,unplaced,unscored:[...cells.values()].reduce((n,c)=>n+c.unscored,0)};
}
export const rankText=c=>c.rank===null?null:(c.tied?'T-':'')+c.rank;
const tenth=v=>(Math.sign(v)*Math.floor(Math.abs(v)*10+.5+1e-7)/10).toFixed(1);   // a half rounds up, as MFL rounds it
const one=v=>v===null?'Not available':tenth(v),signed=v=>{const t=tenth(Math.abs(v));return t==='0.0'?'0.0':(v>0?'+':'−')+t;};
const run=w=>w.length===0?'':w.length===1?'Week '+w[0]:'Weeks '+w[0]+EN_DASH+w.at(-1);
const shown=(c,measure)=>measure==='perStart'?one(c.perStart):measure==='points'?c.points.toFixed(1):String(c.starts);
const team=id=>FranchiseCell({franchise:franchiseById(id)});
/** This team's bar above the league's, on one scale. */
const Bars=(mine,average,most)=>mine===null||average===null?null:s('svg',{class:'sp-bars',viewBox:'0 0 200 14',preserveAspectRatio:'none','aria-hidden':'true'},s('rect',{class:'sp-mine',x:0,y:1,width:(mine/most*200).toFixed(1),height:6}),s('rect',{class:'sp-avg',x:0,y:9,width:(average/most*200).toFixed(1),height:3}));
const kept=followState('starter-scoring',new Map());   // this visit's choices, by the franchise the page is about
export function StarterScoring(snapshot,id){
 const have=weeksOf(snapshot),index=playerIndex(snapshot),host=h('section',{class:'sp','aria-labelledby':'sp-title'});
 if(!have.regular.length)return null;
 const all=have.regular,first=all[0],last=all.at(-1),choice={part:'regular',from:first,to:last,measure:'perStart',compare:'recent',pos:null,...kept.get(id)};
 const set=(change,focus)=>{Object.assign(choice,change);kept.set(id,{...choice});draw();if(focus)host.querySelector('#'+focus)?.focus();};
 const pick=(name,label,options,value,on)=>h('label',{class:'fo-field',for:name},label,h('select',{class:'field',id:name,on:{change:e=>on(e.target.value)}},options.map(([v,t])=>h('option',{value:String(v),selected:String(v)===String(value)},t))));
 function draw(){
  const custom=choice.part==='custom',weeks=choice.part==='playoffs'?have.playoffs:custom?all.filter(w=>w>=choice.from&&w<=choice.to):all,canCompare=choice.part==='regular'&&all.length>RECENT,recent=canCompare&&choice.compare==='recent'?all.slice(-RECENT):null;
  const now=starterScoring(snapshot,weeks),late=recent&&starterScoring(snapshot,recent),cell=(r,p,from=now)=>from.cells.get(r+'|'+p),most=Math.max(...POSITIONS.flatMap(p=>[cell(id,p).perStart,now.average[p]]).filter(v=>v!==null))*1.05;
  const mine=POSITIONS.map(pos=>{const c=cell(id,pos),average=now.average[pos],gap=c.perStart===null||average===null?null:c.perStart-average;return {pos,c,average,gap,total:gap===null?null:gap*c.starts,late:late?cell(id,pos,late):null};});
  const title=choice.part==='playoffs'?'Playoffs, '+run(weeks):run(weeks);
  host.replaceChildren(
   h('div',{class:'lg-panel-head'},h('h3',{id:'sp-title'},'Starter scoring by position ',Mark('calculated')),h('div',{class:'sp-do'},h('button',{type:'button',class:'ubtn sm',id:'sp-players','aria-expanded':String(choice.pos!==null),on:{click:()=>set({pos:choice.pos===null?'QB':null},'sp-players')}},'Players and weeks'),
    h('button',{type:'button',class:'ubtn sm',id:'sp-save',on:{click:()=>saveFile('ups-starter-scoring-'+snapshot.season+'-'+(choice.part==='playoffs'?'playoffs-':'')+'weeks-'+weeks[0]+'-'+weeks.at(-1)+'.csv',csv(reportRows(snapshot,now,title)))}},'Save as CSV'))),
   h('div',{class:'fo-controls'},pick('sp-weeks','Weeks',[['regular','Regular season '+snapshot.season+' · '+run(all)],['custom','Choose weeks'],...(have.playoffs.length?[['playoffs','Playoffs · '+run(have.playoffs)]]:[])],choice.part,v=>set({part:v},'sp-weeks')),
    ...(custom?[pick('sp-from','From week',all.map(w=>[w,w]),choice.from,v=>set({from:Number(v),to:Math.max(Number(v),choice.to)},'sp-from')),pick('sp-to','To week',all.filter(w=>w>=choice.from).map(w=>[w,w]),choice.to,v=>set({to:Number(v)},'sp-to'))]:[]),
    ...(canCompare?[pick('sp-compare','Compare',[['recent','Recent: '+run(all.slice(-RECENT))],['none','Nothing']],choice.compare,v=>set({compare:v},'sp-compare'))]:[]),
    pick('sp-measure','Measure',Object.entries(MEASURES),choice.measure,v=>set({measure:v},'sp-measure'))),
   h('p',{class:'muted cap'},'Starters only, from MFL’s weekly results. A week counts once, however many opponents a team had. It describes what happened, no more.'),
   h('h4',null,fname(id)+' by position',h('small',{class:'muted'},' '+title+' · points per start · rank of '+snapshot.rows.length)),
   DataTable({caption:fname(id)+' by position',tableClass:'sp-mine-table',rows:mine,columns:[{key:'pos',label:'Position',id0:true,render:r=>PositionChip(r.pos)},{key:'starts',label:'Starts',num:true,render:r=>String(r.c.starts)},{key:'points',label:'Points',num:true,render:r=>r.c.points.toFixed(1)},{key:'per',label:'Per start',num:true,render:r=>h('b',null,one(r.c.perStart))},{key:'rank',label:'Rank',num:true,render:r=>rankText(r.c)},
     {key:'average',label:'League average',num:true,render:r=>one(r.average)},{key:'gap',label:'Gap per start',num:true,render:r=>r.gap===null?null:h('span',{class:signed(r.gap)==='0.0'?null:r.gap>0?'lg-up':'lg-down'},signed(r.gap))},{key:'total',label:'Gap × starts',num:true,render:r=>r.total===null?null:signed(r.total)},
     ...(late?[{key:'late',label:'Per start',sub:'Weeks '+recent[0]+EN_DASH+recent.at(-1),num:true,render:r=>one(r.late.perStart)},{key:'lateRank',label:'Rank',sub:'Weeks '+recent[0]+EN_DASH+recent.at(-1),num:true,render:r=>rankText(r.late)}]:[]),{key:'bars',label:'Per start and league average',render:r=>Bars(r.c.perStart,r.average,most)}]}),
   ...(choice.pos===null?[]:[Players(snapshot,cell(id,choice.pos),id,choice,set,pick)]),
   h('h4',null,'All '+snapshot.rows.length+' franchises',h('small',{class:'muted'},' '+title+' · '+MEASURES[choice.measure].toLowerCase()+' · rank by points per start · starts')),
   DataTable({caption:'All franchises by position',tableClass:'sp-all',rows:snapshot.rows.map(r=>({franchiseId:r.franchiseId})),mineKey:r=>r.franchiseId===id,foot:{franchiseId:'League average per start',...Object.fromEntries(POSITIONS.map(p=>[p,one(now.average[p])]))},columns:[{key:'franchiseId',label:'Franchise',sub:snapshot.season+' name',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>team(r.franchiseId)},
     ...POSITIONS.map(pos=>({key:pos,label:pos,num:true,sortable:true,sortValue:r=>cell(r.franchiseId,pos)[choice.measure],render:r=>{const c=cell(r.franchiseId,pos);return [h('b',null,shown(c,choice.measure)),h('small',{class:'muted gd-block'},(rankText(c)??'No rank')+' · '+c.starts+' st')];}}))]}),
   h('details',{class:'po-how'},h('summary',null,'How this is worked out'),h('ul',null,[
     'Per start is points divided by starts. The league average is every franchise’s points at the position divided by every franchise’s starts.',
     'Gap × starts is the gap per start times this team’s starts. It isn’t wins added.',
     now.unscored?plural(now.unscored,'start')+' in these weeks '+(now.unscored===1?'has':'have')+' no score from MFL. Each still counts as a start.':null,
     now.unplaced.length?plural(now.unplaced.length,'start')+' couldn’t be matched to a position and '+(now.unplaced.length===1?'is':'are')+' left out.':null,
     'A player counts at the position MFL lists for him now. IDP includes kickers and punters.',
     have.playoffs.length?'Playoff weeks are a separate choice and never added to the regular season. Teams with a bye count when MFL recorded their lineup.':'Playoff weeks will be a separate choice once one is final.'].filter(Boolean).map(t=>h('li',null,t)))),
   h('p',{class:'muted cap'},'MFL weekly results as of '+snapshotDateLabel(snapshot.playerScores.snapshotDate)+'.'));
 }
 draw();return host;
}
/** Every start one team made at a position: who, how many, and each week's score. */
function Players(snapshot,c,id,choice,set,pick){
 const rows=[...c.players.values()].map(p=>({...p,name:p.who.name,points:p.starts.reduce((n,x)=>n+(x.points===null?0:x.points),0),scored:p.starts.filter(x=>x.points!==null).length}));
 return h('div',{class:'sp-players'},h('h4',null,'Players and weeks'),h('div',{class:'fo-controls'},pick('sp-pos','Position',POSITIONS.map(p=>[p,p]),choice.pos,v=>set({pos:v},'sp-pos'))),
  rows.length?DataTable({caption:fname(id)+' starters at '+choice.pos,tableClass:'dt-text',sort:{key:'starts',dir:'desc'},rows,columns:[{key:'name',label:'Player',id0:true,sortable:true,render:r=>PlayerButton(r.who,(x,opener)=>openPlayerProfile(x.id,opener))},{key:'starts',label:'Starts',num:true,sortable:true,sortValue:r=>r.starts.length,render:r=>String(r.starts.length)},{key:'points',label:'Points',num:true,sortable:true,sortValue:r=>r.scored?r.points:null,render:r=>r.scored?r.points.toFixed(1):'No score'},
    {key:'per',label:'Per start',num:true,sortable:true,sortValue:r=>r.scored?r.points/r.starts.length:null,render:r=>r.scored?tenth(r.points/r.starts.length):'No score'},{key:'weeks',label:'Each start',render:r=>r.starts.map(x=>'Wk '+x.week+' '+(x.points===null?'no score':x.points.toFixed(1))).join(' · ')}]}):h('p',{class:'muted'},'No starters at this position in these weeks.'));
}
/** The saved file: one row per franchise and position. */
export function reportRows(snapshot,data,title){
 return [['Franchise','Position','Weeks','Starts','Starts with no score','Points','Points per start','Rank','League average per start'],...snapshot.rows.flatMap(r=>POSITIONS.map(pos=>{const c=data.cells.get(r.franchiseId+'|'+pos);return [fname(r.franchiseId),pos,title,c.starts,c.unscored,Number(c.points.toFixed(1)),c.perStart===null?null:Number(c.perStart.toFixed(2)),rankText(c),data.average[pos]===null?null:Number(data.average[pos].toFixed(2))];}))];
}

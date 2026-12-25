// Player stats by week: the approved heat map. Every box carries its meaning in words (points, finish, T12 or T24, BYE, a dash), so it reads without color.
import {h} from '../../lib/dom.js';
import {announce} from '../../core/announcer.js';
import {POSITIONS,plural} from '../../format/index.js';
import {playerName,matchesPlayer} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {PlayerButton,TeamMark} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {PAGE_SIZE} from '../player/browse.js';
import {note,archiveSource} from './parts.js';
import {filters,inPosition,periodLabel} from './state.js';
import {positionBar,choice,segment,controls,spring,help,about,freshness} from './ui.js';
import {PeriodMenu} from './period.js';
import {kindOf,weekWords} from './finishes.js';
import {ExportMenu,exportRows,csvText,download} from './saved.js';
import {statLine,sortLines} from './lines.js';
import {groupWords} from './player_table.js';
const view={cell:'both',rows:'top'},TOP=16,CELLS=[['both','Points + finish'],['points','Points'],['finish','Finish']];
const band=f=>f.place<=12?'T12':f.place<=24?'T24':null;
/** One box: what it says, in text. */
function Box(f,pos){
 const kind=kindOf(f),words=weekWords(f,pos),lines=kind==='bye'?['BYE']:kind==='none'?['—']:kind==='unsure'?[f.points.toFixed(1),'?']:kind==='zero'?['0.0','played']:kind==='minus'?['−'+Math.abs(f.points).toFixed(1),String(f.place)]:
  view.cell==='points'?[f.points.toFixed(1),band(f)]:view.cell==='finish'?[String(f.place),band(f)]:[f.points.toFixed(1),[f.place,band(f)].filter(Boolean).join(' · ')];
 return h('td',{class:'hm '+kind,title:words},h('span',{'aria-hidden':'true'},h('b',null,lines[0]),lines[1]?h('small',null,lines[1]):null),h('span',{class:'sr-only'},words));
}
const mark=(kind,top,low,words)=>h('span',{class:'st-key'},h('span',{class:'hm '+kind,'aria-hidden':'true'},h('b',null,top),low?h('small',null,low):null),words);
export function ByWeek({snapshot,index,full,book,franchiseId,stamp,redraw,table}){
 const pos=filters.pos,who=groupWords(pos),lines=index.players.filter(p=>inPosition(p.pos,pos)&&p.games).map(statLine),enough=lines.filter(r=>r.games>=index.ppgMinimum),mine=r=>r.p.franchiseId===franchiseId;
 const pool=sortLines((filters.minimum?enough:lines).filter(r=>matchesPlayer(r.p,filters.query)&&(filters.team==='all'||(filters.team==='free'?!r.p.franchiseId:r.p.franchiseId===filters.team))),{key:'points',dir:'desc'}),top=pool.slice(0,TOP),own=pool.slice(TOP).filter(mine);
 const rows=view.rows==='top'?[...top,...own]:view.rows==='mine'?pool.filter(mine):pool.slice(0,view.rows==='all'?Infinity:PAGE_SIZE),weeks=Array.from({length:index.to-index.from+1},(_,i)=>index.from+i),spot=POSITIONS.includes(pos);
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot}),set=(key,id)=>v=>{view[key]=v;redraw(id);};
 const name=r=>h('span',{class:'hm-who'},mine(r)?TeamMark(r.p):null,r.p.known===false?h('b',null,playerName(r.p)):PlayerButton({...r.p,bye:null,injury:null},open,{pos:!spot}));
 const save=ExportMenu(()=>{download('ups-statistics-by-week-weeks-'+index.from+'-'+index.to+'.csv',csvText(exportRows({title:['UPS Statistics','By week',index.season,periodLabel(index,filters.period),pos].join(' · '),asOf:index.past?archiveSource(book):stamp,rows:pool,
  columns:[{label:'Player',csv:r=>playerName(r.p)},{label:'Pos',csv:r=>r.p.pos},{label:'UPS',csv:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:null},{csvColumns:weeks.flatMap((w,i)=>[['W'+w+' points',r=>r.p.finishes[i].points],['W'+w+' finish',r=>r.p.finishes[i].bye?'Bye':r.p.finishes[i].place]])},{label:'G',csv:r=>r.games},{label:'PPG',csv:r=>Math.round(r.p.ppg*10)/10}]})));announce('stats-export:'+Date.now(),'Exported '+plural(pool.length,'player')+'.');});
 const hidden=lines.length-enough.length;
 return [positionBar(pos,v=>{filters.pos=v;redraw();},{all:true}),
  controls(PeriodMenu({index,book,change:redraw}),segment('Show',[['yes','Meets the '+index.ppgMinimum+'-week minimum ('+enough.length+')'],['no','All with an MFL score ('+lines.length+')']],filters.minimum?'yes':'no',v=>{filters.minimum=v==='yes';redraw();}),
   choice('stats-cell','Cell',CELLS,view.cell,set('cell','stats-cell')),choice('stats-rows','Rows',[['top','Top '+TOP+' + my players'],['mine','My players'],['page','Top '+PAGE_SIZE],['all','Everyone']],view.rows,set('rows','stats-rows')),spring(),h('button',{type:'button',class:'ubtn sm',on:{click:table}},'View as a table'),save),
  about('Each cell: UPS points for that MFL score week, then the finish among '+who+' that week; T12 and T24 repeat the color band in words',help('What each mark means',[['Points and place','UPS points that week, then the place among everyone at the position with an MFL score that week.'],['T12 and T24','Top 12 that week, with a heavy outline. 13th to 24th, with a thin one.'],['BYE','The player’s NFL team didn’t play.'],['—','No MFL score that week. It is never counted as a game, a zero or a bye. Why a player didn’t play isn’t in this copy.'],['0.0','Played and scored nothing. That counts as a game.']])),
  rows.length?h('div',{class:'dt-scroll hm-scroll',role:'region',tabindex:'0','aria-label':'Weekly scores, '+who},h('table',{class:'hm-table'},h('caption',{class:'sr-only'},'Weekly scores and finishes, '+who),h('thead',null,h('tr',null,h('th',{scope:'col'},h('span',{class:'sr-only'},'Player')),weeks.map(w=>h('th',{scope:'col'},'Wk '+w)),h('th',{scope:'col'},'MFL wks · PPG'))),
   h('tbody',null,rows.map(r=>h('tr',{class:mine(r)?'mine':null},h('th',{scope:'row'},name(r)),r.p.finishes.map(f=>Box(f,r.p.pos)),h('td',{class:'hm-sum'},r.games+' · '+r.p.ppg.toFixed(1))))))):h('p',{class:'muted'},'No players match.'),
  h('div',{class:'st-legend hm-legend'},h('b',null,'Marks, readable without color:'),mark('top','pts','rk · T12','Top 12 that week (heavy outline)'),mark('middle','pts','rk · T24','13–24 (thin outline)'),mark('lower','pts','rk','Below 24 (place only)'),mark('zero','0.0','played','Played, 0 points'),mark('minus','−pts',null,'Negative (minus sign)'),mark('bye','BYE',null,'Team bye'),mark('none','—',null,'No MFL score (not a bye, not a zero)'),mark('unsure','?',null,'Uncertain')),
  h('div',{class:'st-about st-count'},h('p',{class:'st-foot',role:'status',tabindex:'-1'},...[h('span',null,h('b',null,'Rows 1–'+rows.length+' of '+pool.length+' shown'),view.rows==='top'?' · the top '+Math.min(TOP,pool.length)+' by points'+(own.length?' plus my players':''):''),filters.minimum&&hidden?h('span',null,hidden+' below the '+index.ppgMinimum+'-week minimum hidden'):null].filter(Boolean)),filters.minimum&&hidden?h('button',{type:'button',class:'linklike',on:{click:()=>{filters.minimum=false;view.rows='all';redraw();}}},'Show all '+lines.length):null),
  about('“—” is a week with no MFL score: never counted as a game, a zero or a bye','Did-not-play reasons (inactive, reserve, practice squad): not available in this copy','MFL wks = weeks with an MFL score',filters.team!=='all'||filters.query?'The team and player filters from the table are still on':null),index.past?note(archiveSource(book)+' Teams are the ones that have each player now.'):null,freshness(full,book)].filter(Boolean);
}

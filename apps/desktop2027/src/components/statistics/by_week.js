// Player stats by week: the approved heat map. Every box carries its meaning in words (points, finish, T12 or T24, BYE, a dash), so it reads without color.
import {followState} from '../../core/view_state.js';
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
import {boxTotals,ranks} from '../../data/statistics_model.js';
import {USE} from '../../data/statistics_columns.js';
import {ExportMenu,exportRows,csvText,download} from './saved.js';
import {statLine,sortLines} from './lines.js';
import {groupWords} from './player_table.js';
import {halfUp,halfUpText} from '../../data/half_up.js';
const view={cell:'both',rows:'top'},TOP=16,CELLS=[['both','Points + finish'],['points','Points'],['finish','Finish']];
followState('statistics:by-week',view);
/** One week's figure in words: the season columns' short names are for a narrow table. */
const WEEK_WORDS={car:'rush att',tgt:'targets',att:'pass att',share:'% of the team’s targets',rec:'rec',yds:'rush + rec yds',td:'rush + rec TD',pyds:'pass yds',ptd:'pass TD',ryds:'rush yds',rtd:'rush TD',fgag:'FG att',fg:'FG made',fgp:'FG %',fifty:'FG 50+',xp:'XP made',pg:'punts',avg:'yards a punt',in20:'punts inside the 20',tb:'touchbacks',tkl:'tackles',solo:'solo tackles',sk:'sacks',qbh:'QB hits',tfl:'tackles for loss',ff:'forced fumbles',pd:'passes defended'};
const band=f=>f.place<=12?'T12':f.place<=24?'T24':null;
/** One box: what it says, in text. */
function Box(f,pos){
 const kind=kindOf(f),words=weekWords(f,pos),lines=kind==='bye'?['BYE']:kind==='none'?['—']:kind==='unsure'?[f.points.toFixed(1),'?']:kind==='zero'?['0.0','played']:kind==='minus'?['−'+halfUpText(Math.abs(f.points)),String(f.place)]:
  view.cell==='points'?[f.points.toFixed(1),band(f)]:view.cell==='finish'?[String(f.place),band(f)]:[f.points.toFixed(1),[f.place,band(f)].filter(Boolean).join(' · ')];
 return h('td',{class:'hm '+kind,title:words},h('span',{'aria-hidden':'true'},h('b',null,lines[0]),lines[1]?h('small',null,lines[1]):null),h('span',{class:'sr-only'},words));
}
/** One box for a football figure: the figure, then the place that week at the position. A game with none is 0; no game, or statistics that are missing, is a dash. */
function StatBox(f,line,measure,pos){
 const value=line?.value??null,place=line?.place??null,kind=f.bye?'bye':value===null?'none':value===0||place===null?'plain':place.rank<=12?'top':place.rank<=24?'middle':'lower',text=value===null?null:Number.isInteger(value)?value.toLocaleString('en-US'):halfUpText(value);
 const words='Week '+f.week+': '+(f.bye?'NFL bye':value===null?'no figure':text+' '+measure.words+(place&&value!==0?', '+place.rank+' of '+place.of+' '+pos:'')),low=value&&place?[place.rank,place.rank<=12?'T12':place.rank<=24?'T24':null].filter(Boolean).join(' · '):null;
 return h('td',{class:'hm '+kind,title:words},h('span',{'aria-hidden':'true'},h('b',null,f.bye?'BYE':text??'—'),low?h('small',null,low):null),h('span',{class:'sr-only'},words));
}
const mark=(kind,top,low,words)=>h('span',{class:'st-key'},h('span',{class:'hm '+kind,'aria-hidden':'true'},h('b',null,top),low?h('small',null,low):null),words);
export function ByWeek({snapshot,index,full,book,franchiseId,stamp,redraw,table}){
 const pos=filters.pos,who=groupWords(pos),lines=index.players.filter(p=>inPosition(p.pos,pos)&&p.games).map(statLine),enough=lines.filter(r=>r.games>=index.ppgMinimum),mine=r=>r.p.franchiseId===franchiseId;
 const pool=sortLines((filters.minimum?enough:lines).filter(r=>matchesPlayer(r.p,filters.query)&&(filters.team==='all'||(filters.team==='free'?!r.p.franchiseId:r.p.franchiseId===filters.team))),{key:'points',dir:'desc'}),top=pool.slice(0,TOP),own=pool.slice(TOP).filter(mine);
 const rows=view.rows==='top'?[...top,...own]:view.rows==='mine'?pool.filter(mine):pool.slice(0,view.rows==='all'?Infinity:PAGE_SIZE),weeks=Array.from({length:index.to-index.from+1},(_,i)=>index.from+i),spot=POSITIONS.includes(pos);
 // ---- another measure: this season's box scores, a week at a time. Places compare everyone at the position who had a game that week (games.js).
 const byWeek=book&&index.season===book.season?new Map(weeks.map(w=>[w,boxTotals(book,index,w,w)])):null,offered=pos==='all'?[]:USE[pos].filter(c=>!['u:fga','u:punts'].includes(c.key)).map(c=>({...c,words:WEEK_WORDS[c.key.slice(2)]??c.name.replace('/G','')})),measure=byWeek?offered.find(c=>c.key===view.cell)??null:null,cell=measure?measure.key:CELLS.some(c=>c[0]===view.cell)?view.cell:'both',lined=new Map();
 if(measure)for(const w of weeks)for(const spot of new Set(lines.map(r=>r.p.pos))){
  const group=index.players.filter(p=>p.pos===spot).map(p=>({id:p.id,value:(b=>b?measure.value(b):null)(byWeek.get(w)?.byId.get(p.id))}));
  ranks(group.map(g=>g.value)).forEach((r,i)=>lined.set(group[i].id+'|'+w,{value:group[i].value,place:r}));}
 const figure=(r,w)=>lined.get(r.p.id+'|'+w)??null;
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot}),set=(key,id)=>v=>{view[key]=v;redraw(id);};
 const name=r=>h('span',{class:'hm-who'},mine(r)?TeamMark(r.p):null,r.p.known===false?h('b',null,playerName(r.p)):PlayerButton({...r.p,bye:null,injury:null},open,{pos:!spot}));
 const save=ExportMenu(()=>{download('ups-statistics-by-week-weeks-'+index.from+'-'+index.to+'.csv',csvText(exportRows({title:['UPS Statistics','By week',index.season,periodLabel(index,filters.period),pos].join(' · '),asOf:index.past?archiveSource(book):stamp,rows:pool,
  columns:[{label:'Player',csv:r=>playerName(r.p)},{label:'Pos',csv:r=>r.p.pos},{label:'UPS',csv:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:null},{csvColumns:weeks.flatMap((w,i)=>[['W'+w+' points',r=>r.p.finishes[i].points],['W'+w+' finish',r=>r.p.finishes[i].bye?'Bye':r.p.finishes[i].place],...(measure?[['W'+w+' '+measure.words,r=>{const v=figure(r,w)?.value??null;return v===null?null:Math.round(v*10)/10;}]]:[])])},{label:'G',csv:r=>r.games},{label:'PPG',csv:r=>halfUp(r.p.ppg)}]})));announce('stats-export:'+Date.now(),'Exported '+plural(pool.length,'player')+'.');});
 const hidden=lines.length-enough.length;
 return [positionBar(pos,v=>{filters.pos=v;redraw();},{all:true}),
  controls(PeriodMenu({index,book,change:redraw}),segment('Show',[['yes','Meets the '+index.ppgMinimum+'-week minimum ('+enough.length+')'],['no','All with an MFL score ('+lines.length+')']],filters.minimum?'yes':'no',v=>{filters.minimum=v==='yes';redraw();}),
   choice('stats-cell','Cell',[...CELLS,...offered.map(c=>[c.key,c.words[0].toUpperCase()+c.words.slice(1)+(byWeek?'':' (this season only)'),!byWeek])],cell,set('cell','stats-cell')),choice('stats-rows','Rows',[['top','Top '+TOP+' + my players'],['mine','My players'],['page','Top '+PAGE_SIZE],['all','Everyone']],view.rows,set('rows','stats-rows')),spring(),h('button',{type:'button',class:'ubtn sm',on:{click:table}},'View as a table'),save),
  about(measure?'Each cell: '+measure.words+' in that week’s NFL box score, then the place among '+who+' that week; T12 and T24 repeat the color band in words':'Each cell: UPS points for that MFL score week, then the finish among '+who+' that week; T12 and T24 repeat the color band in words',measure?'0 is a game in which he had none. “—” is a week he had no game, or one whose statistics are missing':null,help('What each mark means',[['Points and place','UPS points that week, then the place among everyone at the position with an MFL score that week.'],['T12 and T24','Top 12 that week, with a heavy outline. 13th to 24th, with a thin one.'],['BYE','The player’s NFL team didn’t play.'],['—','No MFL score that week. It is never counted as a game, a zero or a bye. Why a player didn’t play isn’t available here.'],['0.0','Played and scored nothing. That counts as a game.']])),
  rows.length?h('div',{class:'dt-scroll hm-scroll',role:'region',tabindex:'0','aria-label':'Weekly scores, '+who},h('table',{class:'hm-table'},h('caption',{class:'sr-only'},'Weekly scores and finishes, '+who),h('thead',null,h('tr',null,h('th',{scope:'col'},h('span',{class:'sr-only'},'Player')),weeks.map(w=>h('th',{scope:'col'},'Wk '+w)),h('th',{scope:'col'},'MFL wks · PPG'))),
   h('tbody',null,rows.map(r=>h('tr',{class:mine(r)?'mine':null},h('th',{scope:'row'},name(r)),r.p.finishes.map(f=>measure?StatBox(f,figure(r,f.week),measure,r.p.pos):Box(f,r.p.pos)),h('td',{class:'hm-sum'},r.games+' · '+halfUpText(r.p.ppg))))))):h('p',{class:'muted'},'No players match.'),
  h('div',{class:'st-legend hm-legend'},h('b',null,'Marks, readable without color:'),mark('top','pts','rk · T12','Top 12 that week (heavy outline)'),mark('middle','pts','rk · T24','13–24 (thin outline)'),mark('lower','pts','rk','Below 24 (place only)'),mark('zero','0.0','played','Played, 0 points'),mark('minus','−pts',null,'Negative (minus sign)'),mark('bye','BYE',null,'Team bye'),mark('none','—',null,'No MFL score (not a bye, not a zero)'),mark('unsure','?',null,'Uncertain')),
  h('div',{class:'st-about st-count'},h('p',{class:'st-foot',role:'status',tabindex:'-1'},...[h('span',null,h('b',null,'Rows 1–'+rows.length+' of '+pool.length+' shown'),view.rows==='top'?' · the top '+Math.min(TOP,pool.length)+' by points'+(own.length?' plus my players':''):''),filters.minimum&&hidden?h('span',null,hidden+' below the '+index.ppgMinimum+'-week minimum hidden'):null].filter(Boolean)),filters.minimum&&hidden?h('button',{type:'button',class:'linklike',on:{click:()=>{filters.minimum=false;view.rows='all';redraw();}}},'Show all '+lines.length):null),
  about('“—” is a week with no MFL score: never counted as a game, a zero or a bye','Did-not-play reasons (inactive, reserve, practice squad): not available','MFL wks = weeks with an MFL score',filters.team!=='all'||filters.query?'The team and player filters from the table are still on':null),index.past?note(archiveSource(book)+' Teams are the ones that have each player now.'):null,freshness(full,book)].filter(Boolean);
}
